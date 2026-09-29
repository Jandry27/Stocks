BEGIN;
ALTER TABLE public.sales ADD COLUMN payment_details_payload jsonb, ADD COLUMN status text NOT NULL DEFAULT 'completed' CHECK(status IN ('completed','partially_refunded','refunded','voided'));
ALTER TABLE public.products ADD COLUMN unit_cost numeric(14,4) CHECK(unit_cost>=0 AND unit_cost<=99999999);
ALTER TABLE public.sale_items ADD COLUMN unit_cost numeric(14,4);
CREATE TABLE public.sale_payments (
 sale_id uuid NOT NULL REFERENCES public.sales(id), method text NOT NULL CHECK(method IN ('cash','card','transfer')), amount numeric(12,2) NOT NULL CHECK(amount>=0), PRIMARY KEY(sale_id,method)
);
INSERT INTO public.sale_payments SELECT id,payment_method,total FROM public.sales WHERE payment_method IN ('cash','card','transfer');
CREATE FUNCTION public.capture_sale_payment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 INSERT INTO public.sale_payments(sale_id,method,amount) VALUES(NEW.id,NEW.payment_method,NEW.total); RETURN NEW;
END $$;
CREATE TRIGGER capture_sale_payment AFTER INSERT ON public.sales FOR EACH ROW EXECUTE FUNCTION public.capture_sale_payment();
CREATE FUNCTION public.capture_sale_cost() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 SELECT unit_cost INTO NEW.unit_cost FROM public.products WHERE id=NEW.product_id; RETURN NEW;
END $$;
CREATE TRIGGER capture_sale_cost BEFORE INSERT ON public.sale_items FOR EACH ROW EXECUTE FUNCTION public.capture_sale_cost();

CREATE TABLE public.cash_movements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_id uuid NOT NULL UNIQUE, register_id uuid NOT NULL REFERENCES public.cash_registers(id), user_id uuid NOT NULL REFERENCES auth.users(id),
 kind text NOT NULL CHECK(kind IN ('income','expense','withdrawal')), amount numeric(12,2) NOT NULL CHECK(amount>0), reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 3 AND 500), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cash_movements_register_idx ON public.cash_movements(register_id,created_at);
CREATE TABLE public.sale_returns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_id uuid NOT NULL UNIQUE, request_payload jsonb NOT NULL, sale_id uuid NOT NULL REFERENCES public.sales(id), user_id uuid NOT NULL REFERENCES auth.users(id), register_id uuid NOT NULL REFERENCES public.cash_registers(id),
 kind text NOT NULL CHECK(kind IN ('return','void')), reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 3 AND 500), total numeric(12,2) NOT NULL CHECK(total>=0), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sale_returns_sale_idx ON public.sale_returns(sale_id);
CREATE INDEX sale_returns_register_idx ON public.sale_returns(register_id);
CREATE INDEX sale_returns_date_idx ON public.sale_returns(created_at);
CREATE TABLE public.sale_return_items (
 return_id uuid NOT NULL REFERENCES public.sale_returns(id), sale_item_id uuid NOT NULL REFERENCES public.sale_items(id), quantity integer NOT NULL CHECK(quantity>0), restock boolean NOT NULL, subtotal numeric(12,2) NOT NULL, PRIMARY KEY(return_id,sale_item_id)
);
CREATE TABLE public.return_payments (
 return_id uuid NOT NULL REFERENCES public.sale_returns(id), method text NOT NULL CHECK(method IN ('cash','card','transfer')), amount numeric(12,2) NOT NULL CHECK(amount>0), PRIMARY KEY(return_id,method)
);

CREATE FUNCTION public.register_summary(p_register_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.cash_registers; sales_cash numeric; sales_card numeric; sales_transfer numeric; refund_cash numeric; refunds numeric; income numeric; expense numeric; withdrawal numeric; BEGIN
 PERFORM public.require_staff();
 SELECT * INTO r FROM public.cash_registers WHERE id=p_register_id;
 IF NOT FOUND OR (public.stock_role()='cashier' AND r.user_id<>auth.uid()) THEN RAISE EXCEPTION 'Caja no disponible.' USING ERRCODE='42501'; END IF;
 SELECT coalesce(sum(p.amount) FILTER(WHERE method='cash'),0),coalesce(sum(p.amount) FILTER(WHERE method='card'),0),coalesce(sum(p.amount) FILTER(WHERE method='transfer'),0) INTO sales_cash,sales_card,sales_transfer FROM public.sale_payments p JOIN public.sales s ON s.id=p.sale_id WHERE s.register_id=r.id;
 SELECT coalesce(sum(p.amount) FILTER(WHERE method='cash'),0),coalesce(sum(p.amount),0) INTO refund_cash,refunds FROM public.return_payments p JOIN public.sale_returns t ON t.id=p.return_id WHERE t.register_id=r.id;
 SELECT coalesce(sum(amount) FILTER(WHERE kind='income'),0),coalesce(sum(amount) FILTER(WHERE kind='expense'),0),coalesce(sum(amount) FILTER(WHERE kind='withdrawal'),0) INTO income,expense,withdrawal FROM public.cash_movements WHERE register_id=r.id;
 RETURN jsonb_build_object('initial',r.initial_balance,'cash_sales',sales_cash,'card_sales',sales_card,'transfer_sales',sales_transfer,'cash_refunds',refund_cash,'refunds',refunds,'income',income,'expense',expense,'withdrawal',withdrawal,'expected',r.initial_balance+sales_cash+income-expense-withdrawal-refund_cash);
END $$;
CREATE FUNCTION public.record_cash_movement(p_request_id uuid,p_register_id uuid,p_kind text,p_amount numeric,p_reason text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE m public.cash_movements; r public.cash_registers; BEGIN
 PERFORM public.require_staff(true);
 IF p_request_id IS NULL OR p_kind IS NULL OR p_kind NOT IN ('income','expense','withdrawal') OR p_amount IS NULL OR p_amount<=0 OR p_amount>99999999 OR p_amount<>round(p_amount,2) OR length(trim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'Revisa el tipo, importe y motivo del movimiento.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,4));
 SELECT * INTO m FROM public.cash_movements WHERE request_id=p_request_id;
 IF FOUND THEN
  IF m.user_id<>auth.uid() OR m.register_id<>p_register_id OR m.kind<>p_kind OR m.amount<>p_amount OR m.reason<>trim(p_reason) THEN RAISE EXCEPTION 'El intento no coincide con el movimiento original.'; END IF;
  RETURN to_jsonb(m);
 END IF;
 SELECT * INTO r FROM public.cash_registers WHERE id=p_register_id AND user_id=auth.uid() AND status='open' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Abre tu caja antes de registrar el movimiento.'; END IF;
 IF p_kind<>'income' AND (public.register_summary(r.id)->>'expected')::numeric<p_amount THEN RAISE EXCEPTION 'La caja no tiene suficiente efectivo.'; END IF;
 INSERT INTO public.cash_movements(request_id,register_id,user_id,kind,amount,reason) VALUES(p_request_id,r.id,auth.uid(),p_kind,p_amount,trim(p_reason)) RETURNING * INTO m;
 RETURN to_jsonb(m);
END $$;
CREATE OR REPLACE FUNCTION public.close_register(p_register_id uuid,p_actual_balance numeric,p_notes text DEFAULT '') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.cash_registers; expected numeric; BEGIN
 PERFORM public.require_staff();
 IF p_actual_balance IS NULL OR p_actual_balance<0 OR p_actual_balance>99999999 OR p_actual_balance<>round(p_actual_balance,2) THEN RAISE EXCEPTION 'Efectivo contado inválido.'; END IF;
 SELECT * INTO r FROM public.cash_registers WHERE id=p_register_id AND user_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'No se encontró tu caja.'; END IF;
 IF r.status='closed' THEN RETURN to_jsonb(r); END IF;
 expected:=(public.register_summary(r.id)->>'expected')::numeric;
 IF expected<>p_actual_balance AND length(trim(coalesce(p_notes,'')))<3 THEN RAISE EXCEPTION 'Explica la diferencia de caja en las observaciones.'; END IF;
 UPDATE public.cash_registers SET status='closed',closed_at=now(),expected_balance=expected,actual_balance=p_actual_balance,difference=p_actual_balance-expected,notes=left(coalesce(p_notes,''),1000) WHERE id=r.id RETURNING * INTO r;
 RETURN to_jsonb(r);
END $$;

CREATE FUNCTION public.complete_sale_mixed(p_request_id uuid,p_register_id uuid,p_items jsonb,p_payments jsonb,p_amount_received numeric,p_expected_total numeric,p_reference text DEFAULT '',p_receipt_path text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; s public.sales; allocation numeric; cash numeric; transfer numeric; payload jsonb; existed boolean; BEGIN
 PERFORM public.require_staff();
 IF p_request_id IS NULL OR jsonb_typeof(p_payments) IS DISTINCT FROM 'array' OR jsonb_array_length(p_payments) NOT BETWEEN 2 AND 3 THEN RAISE EXCEPTION 'Divide el pago entre dos o tres métodos.'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p_payments) AS x(method text,amount numeric) WHERE method IS NULL OR method NOT IN ('cash','card','transfer') OR amount IS NULL OR amount<=0 OR amount>99999999 OR amount<>round(amount,2)) OR (SELECT count(*)<>count(DISTINCT method) FROM jsonb_to_recordset(p_payments) AS x(method text)) THEN RAISE EXCEPTION 'Distribución del pago inválida.'; END IF;
 SELECT sum(amount),coalesce(sum(amount) FILTER(WHERE method='cash'),0),coalesce(sum(amount) FILTER(WHERE method='transfer'),0) INTO allocation,cash,transfer FROM jsonb_to_recordset(p_payments) AS x(method text,amount numeric);
 IF allocation IS DISTINCT FROM p_expected_total THEN RAISE EXCEPTION 'Los pagos deben sumar el total de la venta.'; END IF;
 IF cash>0 AND (p_amount_received IS NULL OR p_amount_received<cash OR p_amount_received>99999999 OR p_amount_received<>round(p_amount_received,2)) THEN RAISE EXCEPTION 'Efectivo recibido insuficiente o inválido.'; END IF;
 IF transfer=0 AND (nullif(trim(p_reference),'') IS NOT NULL OR nullif(p_receipt_path,'') IS NOT NULL) THEN RAISE EXCEPTION 'No hay un pago por transferencia al que asociar el comprobante.'; END IF;
 payload:=jsonb_build_object('payments',p_payments,'received',p_amount_received,'reference',nullif(trim(p_reference),''),'receipt',nullif(p_receipt_path,''));
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,1));
 SELECT * INTO s FROM public.sales WHERE request_id=p_request_id; existed:=FOUND;
 IF existed AND s.payment_details_payload IS DISTINCT FROM payload THEN RAISE EXCEPTION 'Los pagos no coinciden con el intento original.'; END IF;
 result:=public.complete_sale(p_request_id,p_register_id,p_items,'transfer',NULL,p_expected_total);
 IF NOT existed THEN
  IF transfer>0 THEN PERFORM public.save_transfer_details((result->>'id')::uuid,p_reference,p_receipt_path); END IF;
  DELETE FROM public.sale_payments WHERE sale_id=(result->>'id')::uuid;
  INSERT INTO public.sale_payments(sale_id,method,amount) SELECT (result->>'id')::uuid,method,amount FROM jsonb_to_recordset(p_payments) AS x(method text,amount numeric);
  UPDATE public.sales SET payment_method='mixed',payment_details_payload=payload,amount_received=CASE WHEN cash>0 THEN p_amount_received END,change_due=CASE WHEN cash>0 THEN p_amount_received-cash ELSE 0 END WHERE id=(result->>'id')::uuid;
 END IF;
 SELECT * INTO s FROM public.sales WHERE id=(result->>'id')::uuid;
 RETURN result||to_jsonb(s)||jsonb_build_object('payments',(SELECT jsonb_agg(to_jsonb(p)) FROM public.sale_payments p WHERE sale_id=s.id));
END $$;

CREATE FUNCTION public.refund_sale(p_request_id uuid,p_sale_id uuid,p_register_id uuid,p_kind text,p_reason text,p_items jsonb,p_payments jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.sales; r public.cash_registers; ret public.sale_returns; row record; item public.sale_items; product public.products; returned integer; total numeric:=0; cash numeric; payload jsonb; BEGIN
 PERFORM public.require_staff(true);
 IF p_request_id IS NULL OR p_kind IS NULL OR p_kind NOT IN ('return','void') OR length(trim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'Indica el tipo de corrección y su motivo.'; END IF;
 payload:=jsonb_build_object('sale',p_sale_id,'register',p_register_id,'kind',p_kind,'reason',trim(p_reason),'items',p_items,'payments',p_payments);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,5));
 SELECT * INTO ret FROM public.sale_returns WHERE request_id=p_request_id;
 IF FOUND THEN
  IF ret.user_id<>auth.uid() OR ret.request_payload IS DISTINCT FROM payload THEN RAISE EXCEPTION 'La corrección no coincide con el intento original.'; END IF; RETURN to_jsonb(ret);
 END IF;
 SELECT * INTO r FROM public.cash_registers WHERE id=p_register_id AND user_id=auth.uid() AND status='open' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Abre tu caja para registrar la devolución.'; END IF;
 SELECT * INTO s FROM public.sales WHERE id=p_sale_id FOR UPDATE;
 IF NOT FOUND OR s.status IN ('refunded','voided') THEN RAISE EXCEPTION 'La venta ya fue devuelta o anulada.'; END IF;
 IF p_kind='void' AND s.status<>'completed' THEN RAISE EXCEPTION 'Una venta con devoluciones previas no puede anularse.'; END IF;
 IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Selecciona los productos a devolver.'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p_items) AS x(sale_item_id uuid,quantity numeric,restock boolean) WHERE sale_item_id IS NULL OR quantity IS NULL OR quantity<1 OR quantity>1000000 OR quantity<>trunc(quantity) OR restock IS NULL) OR (SELECT count(*)<>count(DISTINCT sale_item_id) FROM jsonb_to_recordset(p_items) AS x(sale_item_id uuid)) THEN RAISE EXCEPTION 'Cantidades de devolución inválidas.'; END IF;
 FOR row IN SELECT * FROM jsonb_to_recordset(p_items) AS x(sale_item_id uuid,quantity integer,restock boolean) LOOP
  SELECT * INTO item FROM public.sale_items WHERE id=row.sale_item_id AND sale_id=s.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'El producto no pertenece a esta venta.'; END IF;
  SELECT coalesce(sum(quantity),0) INTO returned FROM public.sale_return_items WHERE sale_item_id=item.id;
  IF row.quantity>item.quantity-returned THEN RAISE EXCEPTION 'La cantidad supera lo que falta devolver de %.',item.product_name; END IF;
  IF row.restock AND item.product_id IS NULL THEN RAISE EXCEPTION 'El producto no está disponible para reponer existencias.'; END IF;
  IF p_kind='void' AND (row.quantity<>item.quantity OR NOT row.restock) THEN RAISE EXCEPTION 'La anulación debe restituir toda la venta.'; END IF;
  total:=total+item.unit_price*row.quantity;
 END LOOP;
 IF p_kind='void' AND jsonb_array_length(p_items)<>(SELECT count(*) FROM public.sale_items WHERE sale_id=s.id) THEN RAISE EXCEPTION 'La anulación debe incluir todos los productos.'; END IF;
 IF jsonb_typeof(p_payments) IS DISTINCT FROM 'array' OR jsonb_array_length(p_payments)>3 THEN RAISE EXCEPTION 'Distribución del reembolso inválida.'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p_payments) AS x(method text,amount numeric) WHERE method IS NULL OR method NOT IN ('cash','card','transfer') OR amount IS NULL OR amount<=0 OR amount<>round(amount,2)) OR (SELECT count(*)<>count(DISTINCT method) FROM jsonb_to_recordset(p_payments) AS x(method text)) THEN RAISE EXCEPTION 'Distribución del reembolso inválida.'; END IF;
 IF total<>(SELECT coalesce(sum(amount),0) FROM jsonb_to_recordset(p_payments) AS x(amount numeric)) THEN RAISE EXCEPTION 'El reembolso debe coincidir con los productos devueltos.'; END IF;
 FOR row IN SELECT * FROM jsonb_to_recordset(p_payments) AS x(method text,amount numeric) LOOP
  IF row.amount>coalesce((SELECT amount FROM public.sale_payments WHERE sale_id=s.id AND method=row.method),0)-coalesce((SELECT sum(p.amount) FROM public.return_payments p JOIN public.sale_returns t ON t.id=p.return_id WHERE t.sale_id=s.id AND p.method=row.method),0) THEN RAISE EXCEPTION 'El reembolso supera el pago pendiente de devolver por ese método.'; END IF;
 END LOOP;
 SELECT coalesce(sum(amount) FILTER(WHERE method='cash'),0) INTO cash FROM jsonb_to_recordset(p_payments) AS x(method text,amount numeric);
 IF cash>(public.register_summary(r.id)->>'expected')::numeric THEN RAISE EXCEPTION 'No hay suficiente efectivo en esta caja para devolver.'; END IF;
 INSERT INTO public.sale_returns(request_id,request_payload,sale_id,user_id,register_id,kind,reason,total) VALUES(p_request_id,payload,s.id,auth.uid(),r.id,p_kind,trim(p_reason),total) RETURNING * INTO ret;
 FOR row IN SELECT x.*,i.product_id FROM jsonb_to_recordset(p_items) AS x(sale_item_id uuid,quantity integer,restock boolean) JOIN public.sale_items i ON i.id=x.sale_item_id ORDER BY i.product_id LOOP
  SELECT * INTO item FROM public.sale_items WHERE id=row.sale_item_id;
  INSERT INTO public.sale_return_items VALUES(ret.id,item.id,row.quantity,row.restock,item.unit_price*row.quantity);
  IF row.restock THEN
   SELECT * INTO product FROM public.products WHERE id=item.product_id FOR UPDATE;
   UPDATE public.products SET unit_cost=CASE WHEN stock=0 THEN item.unit_cost WHEN unit_cost IS NULL OR item.unit_cost IS NULL THEN NULL ELSE round((stock*unit_cost+row.quantity*item.unit_cost)/(stock+row.quantity),4) END,stock=stock+row.quantity WHERE id=product.id RETURNING * INTO product;
   INSERT INTO public.inventory_movements(product_id,user_id,sale_id,quantity,stock_after,reason,notes) VALUES(product.id,auth.uid(),s.id,row.quantity,product.stock,CASE WHEN p_kind='void' THEN 'Anulación' ELSE 'Devolución de venta' END,trim(p_reason));
  END IF;
 END LOOP;
 INSERT INTO public.return_payments SELECT ret.id,method,amount FROM jsonb_to_recordset(p_payments) AS x(method text,amount numeric);
 UPDATE public.sales SET status=CASE WHEN p_kind='void' THEN 'voided' WHEN NOT EXISTS(SELECT 1 FROM public.sale_items i WHERE i.sale_id=s.id AND i.quantity>coalesce((SELECT sum(quantity) FROM public.sale_return_items WHERE sale_item_id=i.id),0)) THEN 'refunded' ELSE 'partially_refunded' END WHERE id=s.id;
 RETURN to_jsonb(ret);
END $$;

CREATE OR REPLACE FUNCTION public.sales_summary(p_start timestamptz,p_end timestamptz) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; gross numeric; refunds numeric; n bigint; BEGIN
 PERFORM public.require_staff();
 SELECT count(*),coalesce(sum(total),0) INTO n,gross FROM public.sales WHERE created_at>=p_start AND created_at<p_end AND (public.stock_role()<>'cashier' OR user_id=auth.uid());
 SELECT coalesce(sum(t.total),0) INTO refunds FROM public.sale_returns t JOIN public.sales s ON s.id=t.sale_id WHERE t.created_at>=p_start AND t.created_at<p_end AND (public.stock_role()<>'cashier' OR s.user_id=auth.uid());
 SELECT jsonb_build_object('cash',coalesce(sum(amount) FILTER(WHERE method='cash'),0),'card',coalesce(sum(amount) FILTER(WHERE method='card'),0),'transfer',coalesce(sum(amount) FILTER(WHERE method='transfer'),0)) INTO result FROM (
  SELECT p.method,p.amount FROM public.sale_payments p JOIN public.sales s ON s.id=p.sale_id WHERE s.created_at>=p_start AND s.created_at<p_end AND (public.stock_role()<>'cashier' OR s.user_id=auth.uid())
  UNION ALL
  SELECT p.method,-p.amount FROM public.return_payments p JOIN public.sale_returns t ON t.id=p.return_id JOIN public.sales s ON s.id=t.sale_id WHERE t.created_at>=p_start AND t.created_at<p_end AND (public.stock_role()<>'cashier' OR s.user_id=auth.uid())
 ) payments;
 RETURN result||jsonb_build_object('count',n,'total',gross-refunds,'gross',gross,'refunds',refunds);
END $$;

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['sale_payments','cash_movements','sale_returns','sale_return_items','return_payments'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM anon,authenticated',t);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
 END LOOP;
END $$;
CREATE POLICY payment_read ON public.sale_payments FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.sales WHERE id=sale_id));
CREATE POLICY cash_movement_read ON public.cash_movements FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.cash_registers WHERE id=register_id));
CREATE POLICY returns_read ON public.sale_returns FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.sales WHERE id=sale_id));
CREATE POLICY return_item_read ON public.sale_return_items FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.sale_returns WHERE id=return_id));
CREATE POLICY return_payment_read ON public.return_payments FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.sale_returns WHERE id=return_id));
DO $$ DECLARE fn record; BEGIN
 FOR fn IN SELECT p.oid::regprocedure sig,p.proname name FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('capture_sale_payment','capture_sale_cost','register_summary','record_cash_movement','complete_sale_mixed','refund_sale') LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',fn.sig);
  IF fn.name NOT IN ('capture_sale_payment','capture_sale_cost') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',fn.sig); END IF;
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.save_transfer_details(p_sale_id uuid,p_reference text DEFAULT '',p_receipt_path text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.sales; reference text:=nullif(trim(p_reference),''); receipt text:=nullif(p_receipt_path,'');
BEGIN
  PERFORM public.require_staff();
  SELECT * INTO s FROM public.sales WHERE id=p_sale_id FOR UPDATE;
  IF NOT FOUND OR (public.stock_role()='cashier' AND s.user_id IS DISTINCT FROM auth.uid()) THEN
    RAISE EXCEPTION 'No tienes permiso para modificar esta venta.' USING ERRCODE='42501';
  END IF;
  IF s.payment_method<>'transfer' AND (s.payment_method<>'mixed' OR NOT EXISTS(SELECT 1 FROM public.sale_payments WHERE sale_id=s.id AND method='transfer' AND amount>0)) THEN RAISE EXCEPTION 'La venta no es una transferencia.'; END IF;
  IF length(reference)>120 THEN RAISE EXCEPTION 'La referencia admite hasta 120 caracteres.'; END IF;
  IF s.transfer_reference IS NOT NULL AND reference IS NOT NULL AND s.transfer_reference<>reference THEN
    RAISE EXCEPTION 'La referencia ya está registrada y no puede reemplazarse.';
  END IF;
  IF s.transfer_receipt_path IS NOT NULL AND receipt IS NOT NULL AND s.transfer_receipt_path<>receipt THEN
    RAISE EXCEPTION 'El comprobante ya está registrado y no puede reemplazarse.';
  END IF;
  IF receipt IS NOT NULL AND s.transfer_receipt_path IS DISTINCT FROM receipt THEN
    IF receipt !~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$') OR NOT EXISTS (
      SELECT 1 FROM storage.objects WHERE bucket_id='transfer-receipts' AND name=receipt
    ) THEN RAISE EXCEPTION 'El comprobante no está disponible o pertenece a otro usuario.'; END IF;
  END IF;
  UPDATE public.sales SET transfer_reference=coalesce(s.transfer_reference,reference),transfer_receipt_path=coalesce(s.transfer_receipt_path,receipt)
  WHERE id=s.id RETURNING * INTO s;
  RETURN to_jsonb(s);
END $$;



CREATE FUNCTION public.sale_details(p_sale_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.sales; BEGIN
 PERFORM public.require_staff();
 SELECT * INTO s FROM public.sales WHERE id=p_sale_id;
 IF NOT FOUND OR (public.stock_role()='cashier' AND s.user_id IS DISTINCT FROM auth.uid()) THEN RAISE EXCEPTION 'Venta no disponible.' USING ERRCODE='42501'; END IF;
 RETURN to_jsonb(s)||jsonb_build_object(
 'items',(SELECT coalesce(jsonb_agg(to_jsonb(i)||jsonb_build_object('returned_quantity',coalesce((SELECT sum(quantity) FROM public.sale_return_items WHERE sale_item_id=i.id),0)) ORDER BY i.id),'[]') FROM public.sale_items i WHERE i.sale_id=s.id),
 'payments',(SELECT coalesce(jsonb_agg(to_jsonb(p)||jsonb_build_object('refunded_amount',coalesce((SELECT sum(rp.amount) FROM public.return_payments rp JOIN public.sale_returns t ON t.id=rp.return_id WHERE t.sale_id=s.id AND rp.method=p.method),0))),'[]') FROM public.sale_payments p WHERE p.sale_id=s.id),
 'returns',(SELECT coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('actor',(SELECT email FROM auth.users WHERE id=t.user_id),'payments',(SELECT jsonb_agg(to_jsonb(rp)) FROM public.return_payments rp WHERE rp.return_id=t.id),'items',(SELECT jsonb_agg(to_jsonb(ri)) FROM public.sale_return_items ri WHERE ri.return_id=t.id)) ORDER BY t.created_at DESC),'[]') FROM public.sale_returns t WHERE t.sale_id=s.id)
 );
END $$;
REVOKE ALL ON FUNCTION public.sale_details(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sale_details(uuid) TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
