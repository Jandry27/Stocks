BEGIN;
CREATE TABLE public.suppliers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 120),contact text NOT NULL DEFAULT '',is_active boolean NOT NULL DEFAULT true,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.purchases(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),request_id uuid NOT NULL UNIQUE,request_payload jsonb NOT NULL,supplier_id uuid NOT NULL REFERENCES public.suppliers(id),user_id uuid NOT NULL REFERENCES auth.users(id),reference text NOT NULL DEFAULT '',total numeric(12,2) NOT NULL CHECK(total>=0),payment_source text NOT NULL CHECK(payment_source IN ('register','external')),register_id uuid REFERENCES public.cash_registers(id),created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX supplier_purchase_reference_unique ON public.purchases(supplier_id,lower(reference)) WHERE reference<>'';
CREATE TABLE public.purchase_items(purchase_id uuid NOT NULL REFERENCES public.purchases(id),product_id bigint NOT NULL REFERENCES public.products(id),quantity integer NOT NULL CHECK(quantity>0),unit_cost numeric(12,2) NOT NULL CHECK(unit_cost>=0),subtotal numeric(12,2) NOT NULL,PRIMARY KEY(purchase_id,product_id));
CREATE TABLE public.cost_changes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),product_id bigint NOT NULL REFERENCES public.products(id),user_id uuid NOT NULL REFERENCES auth.users(id),old_cost numeric(14,4),new_cost numeric(14,4),reason text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.product_imports(request_id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),payload jsonb NOT NULL,product_count integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.staff_audit(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),actor_id uuid NOT NULL REFERENCES auth.users(id),target_id uuid NOT NULL REFERENCES auth.users(id),action text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.profiles ADD COLUMN display_name text NOT NULL DEFAULT '',ADD COLUMN email text;
UPDATE public.profiles p SET email=u.email FROM auth.users u WHERE u.id=p.id;
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN INSERT INTO public.profiles(id,role,is_active,email) VALUES(NEW.id,'cashier',false,NEW.email); RETURN NEW; END $$;
CREATE FUNCTION public.save_supplier(p_id uuid,p_name text,p_contact text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.suppliers; BEGIN PERFORM public.require_staff(true);
 IF length(trim(coalesce(p_name,''))) NOT BETWEEN 1 AND 120 OR length(coalesce(p_contact,''))>250 THEN RAISE EXCEPTION 'Revisa el nombre y contacto del proveedor.'; END IF;
 INSERT INTO public.suppliers(id,name,contact) VALUES(coalesce(p_id,gen_random_uuid()),trim(p_name),coalesce(p_contact,'')) ON CONFLICT(id) DO UPDATE SET name=excluded.name,contact=excluded.contact RETURNING * INTO s; RETURN to_jsonb(s);
END $$;
CREATE FUNCTION public.set_product_cost(p_product_id bigint,p_cost numeric,p_reason text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.products; BEGIN PERFORM public.require_staff(true);
 IF p_cost IS NULL OR p_cost<0 OR p_cost>99999999 OR p_cost<>round(p_cost,2) OR length(trim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'Indica un costo válido y el motivo.'; END IF;
 SELECT * INTO p FROM public.products WHERE id=p_product_id AND is_active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Producto no disponible.'; END IF;
 INSERT INTO public.cost_changes(product_id,user_id,old_cost,new_cost,reason) VALUES(p.id,auth.uid(),p.unit_cost,p_cost,trim(p_reason));
 UPDATE public.products SET unit_cost=p_cost WHERE id=p.id RETURNING * INTO p; RETURN to_jsonb(p);
END $$;
CREATE FUNCTION public.receive_purchase(p_request_id uuid,p_supplier_id uuid,p_reference text,p_items jsonb,p_payment_source text,p_register_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE purchase public.purchases; product public.products; row record; total numeric; payload jsonb; new_cost numeric; BEGIN
 PERFORM public.require_staff(true);
 IF p_request_id IS NULL OR p_payment_source IS NULL OR p_payment_source NOT IN ('register','external') OR length(coalesce(p_reference,''))>120 OR jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Datos de compra inválidos.'; END IF;
 payload:=jsonb_build_object('supplier',p_supplier_id,'reference',trim(coalesce(p_reference,'')),'items',p_items,'source',p_payment_source,'register',p_register_id);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,6));
 SELECT * INTO purchase FROM public.purchases WHERE request_id=p_request_id;
 IF FOUND THEN
  IF purchase.user_id<>auth.uid() OR purchase.request_payload IS DISTINCT FROM payload THEN RAISE EXCEPTION 'La compra no coincide con el intento original.'; END IF; RETURN to_jsonb(purchase);
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.suppliers WHERE id=p_supplier_id AND is_active) THEN RAISE EXCEPTION 'Selecciona un proveedor activo.'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p_items) AS x(product_id bigint,quantity numeric,unit_cost numeric) WHERE product_id IS NULL OR quantity IS NULL OR quantity<1 OR quantity>1000000 OR quantity<>trunc(quantity) OR unit_cost IS NULL OR unit_cost<0 OR unit_cost>99999999 OR unit_cost<>round(unit_cost,2)) OR (SELECT count(*)<>count(DISTINCT product_id) FROM jsonb_to_recordset(p_items) AS x(product_id bigint)) THEN RAISE EXCEPTION 'Productos, cantidades o costos inválidos.'; END IF;
 SELECT sum(quantity*unit_cost) INTO total FROM jsonb_to_recordset(p_items) AS x(quantity numeric,unit_cost numeric);
 IF total>99999999 THEN RAISE EXCEPTION 'El total de la compra supera el máximo permitido.'; END IF;
 IF p_payment_source='register' THEN
  PERFORM 1 FROM public.cash_registers WHERE id=p_register_id AND user_id=auth.uid() AND status='open' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Abre tu caja para pagar desde ella.'; END IF;
  IF (public.register_summary(p_register_id)->>'expected')::numeric<total THEN RAISE EXCEPTION 'La caja no tiene efectivo suficiente para esta compra.'; END IF;
 END IF;
 INSERT INTO public.purchases(request_id,request_payload,supplier_id,user_id,reference,total,payment_source,register_id) VALUES(p_request_id,payload,p_supplier_id,auth.uid(),trim(coalesce(p_reference,'')),total,p_payment_source,CASE WHEN p_payment_source='register' THEN p_register_id END) RETURNING * INTO purchase;
 FOR row IN SELECT * FROM jsonb_to_recordset(p_items) AS x(product_id bigint,quantity integer,unit_cost numeric) ORDER BY product_id LOOP
  SELECT * INTO product FROM public.products WHERE id=row.product_id AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Un producto ya no está disponible.'; END IF;
  -- Un saldo previo sin costo no se convierte artificialmente en inventario valorado.
  new_cost:=CASE WHEN product.stock=0 THEN row.unit_cost WHEN product.unit_cost IS NULL THEN NULL ELSE round((product.stock*product.unit_cost+row.quantity*row.unit_cost)/(product.stock+row.quantity),4) END;
  INSERT INTO public.cost_changes(product_id,user_id,old_cost,new_cost,reason) VALUES(product.id,auth.uid(),product.unit_cost,new_cost,'Compra '||purchase.id::text);
  UPDATE public.products SET stock=stock+row.quantity,unit_cost=new_cost WHERE id=product.id RETURNING * INTO product;
  INSERT INTO public.purchase_items VALUES(purchase.id,product.id,row.quantity,row.unit_cost,row.quantity*row.unit_cost);
  INSERT INTO public.inventory_movements(product_id,user_id,quantity,stock_after,reason,notes) VALUES(product.id,auth.uid(),row.quantity,product.stock,'Compra','Compra '||purchase.id::text);
 END LOOP;
 IF p_payment_source='register' AND total>0 THEN
  INSERT INTO public.cash_movements(request_id,register_id,user_id,kind,amount,reason) VALUES(p_request_id,p_register_id,auth.uid(),'expense',total,'Compra '||purchase.id::text||CASE WHEN purchase.reference<>'' THEN ' · '||purchase.reference ELSE '' END);
 END IF;
 RETURN to_jsonb(purchase);
END $$;

CREATE OR REPLACE FUNCTION public.create_product(p_product jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.products; BEGIN
 PERFORM public.require_staff(true);
 IF nullif(p_product->>'unit_cost','') IS NOT NULL AND ((p_product->>'unit_cost')::numeric<0 OR (p_product->>'unit_cost')::numeric>99999999 OR (p_product->>'unit_cost')::numeric<>round((p_product->>'unit_cost')::numeric,2)) THEN RAISE EXCEPTION 'Costo inicial inválido.'; END IF;
 IF length(trim(coalesce(p_product->>'name',''))) NOT BETWEEN 1 AND 160 OR length(trim(coalesce(p_product->>'barcode',''))) NOT BETWEEN 1 AND 100 OR (p_product->>'price')::numeric IS NULL OR (p_product->>'price')::numeric<>round((p_product->>'price')::numeric,2) THEN RAISE EXCEPTION 'Nombre, código o precio inválidos.'; END IF;

 IF (p_product->>'stock')::numeric<>trunc((p_product->>'stock')::numeric) OR (p_product->>'min_stock')::numeric<>trunc((p_product->>'min_stock')::numeric) THEN RAISE EXCEPTION 'Las existencias deben ser enteras.'; END IF;
 INSERT INTO public.products(barcode,name,category_id,price,stock,min_stock,unit_cost) VALUES(trim(p_product->>'barcode'),trim(p_product->>'name'),nullif(p_product->>'category_id','')::bigint,(p_product->>'price')::numeric,(p_product->>'stock')::integer,(p_product->>'min_stock')::integer,nullif(p_product->>'unit_cost','')::numeric) RETURNING * INTO p;
 IF p.stock>0 THEN INSERT INTO public.inventory_movements(product_id,user_id,quantity,stock_after,reason) VALUES(p.id,auth.uid(),p.stock,p.stock,'Inventario inicial'); END IF;
 RETURN to_jsonb(p); END $$;

CREATE FUNCTION public.import_products(p_request_id uuid,p_rows jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE previous public.product_imports; row jsonb; category bigint; BEGIN
 PERFORM public.require_staff(true);
 IF p_request_id IS NULL OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Importa entre 1 y 500 productos por archivo.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,7));
 SELECT * INTO previous FROM public.product_imports WHERE request_id=p_request_id;
 IF FOUND THEN
  IF previous.user_id<>auth.uid() OR previous.payload IS DISTINCT FROM p_rows THEN RAISE EXCEPTION 'La importación no coincide con el intento original.'; END IF; RETURN jsonb_build_object('count',previous.product_count);
 END IF;
 FOR row IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  category:=NULL;
  IF nullif(trim(row->>'category'),'') IS NOT NULL THEN
   INSERT INTO public.categories(name) VALUES(left(trim(row->>'category'),120)) ON CONFLICT(name) DO UPDATE SET name=excluded.name RETURNING id INTO category;
  END IF;
  PERFORM public.create_product(row||jsonb_build_object('category_id',category));
 END LOOP;
 INSERT INTO public.product_imports VALUES(p_request_id,auth.uid(),p_rows,jsonb_array_length(p_rows),now());
 RETURN jsonb_build_object('count',jsonb_array_length(p_rows));
END $$;
CREATE FUNCTION public.list_staff() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ BEGIN
 PERFORM public.require_staff(true);
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'email',u.email,'role',p.role,'is_active',p.is_active,'open_register',EXISTS(SELECT 1 FROM public.cash_registers WHERE user_id=p.id AND status='open')) ORDER BY p.created_at),'[]') FROM public.profiles p JOIN auth.users u ON u.id=p.id);
END $$;
CREATE FUNCTION public.set_cashier_active(p_user_id uuid,p_active boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 PERFORM public.require_staff(true);
 IF p_active IS NULL THEN RAISE EXCEPTION 'Estado inválido.'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=p_user_id AND role='cashier' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solo puedes gestionar cajeros desde esta pantalla.'; END IF;
 -- Serializa con la apertura de turno y evita desactivar una caja que queda abierta.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
 IF NOT p_active AND EXISTS(SELECT 1 FROM public.cash_registers WHERE user_id=p_user_id AND status='open') THEN RAISE EXCEPTION 'El cajero debe cerrar su caja antes de desactivarlo.'; END IF;
 UPDATE public.profiles SET is_active=p_active WHERE id=p_user_id;
 INSERT INTO public.staff_audit(actor_id,target_id,action) VALUES(auth.uid(),p_user_id,CASE WHEN p_active THEN 'Activar cajero' ELSE 'Desactivar cajero' END);
END $$;
CREATE FUNCTION public.cost_summary(p_start timestamptz,p_end timestamptz) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; BEGIN PERFORM public.require_staff(true);
 SELECT jsonb_build_object('known_revenue',coalesce(sum(qty*unit_price) FILTER(WHERE unit_cost IS NOT NULL),0),'cost',coalesce(sum(qty*unit_cost),0),'gross_margin',coalesce(sum(qty*(unit_price-unit_cost)) FILTER(WHERE unit_cost IS NOT NULL),0),'unknown_units',coalesce(sum(qty) FILTER(WHERE unit_cost IS NULL),0)) INTO result FROM (
 SELECT i.unit_cost,i.unit_price,i.quantity-coalesce((SELECT sum(quantity) FROM public.sale_return_items WHERE sale_item_id=i.id),0) qty FROM public.sale_items i JOIN public.sales s ON s.id=i.sale_id WHERE s.created_at>=p_start AND s.created_at<p_end
 ) items;
 RETURN result||jsonb_build_object('inventory_value',(SELECT coalesce(sum(stock*unit_cost),0) FROM public.products WHERE is_active),'unvalued_products',(SELECT count(*) FROM public.products WHERE is_active AND stock>0 AND unit_cost IS NULL));
END $$;
CREATE OR REPLACE FUNCTION public.top_products(p_start timestamptz,p_end timestamptz) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ DECLARE result jsonb; BEGIN
 PERFORM public.require_staff(true);
 SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') INTO result FROM (
 SELECT i.product_id,max(i.product_name) name,sum(i.quantity-coalesce(r.qty,0)) quantity,sum((i.quantity-coalesce(r.qty,0))*i.unit_price) total
 FROM public.sale_items i JOIN public.sales s ON s.id=i.sale_id LEFT JOIN (SELECT sale_item_id,sum(quantity) qty FROM public.sale_return_items GROUP BY sale_item_id) r ON r.sale_item_id=i.id
 WHERE s.created_at>=p_start AND s.created_at<p_end GROUP BY i.product_id HAVING sum(i.quantity-coalesce(r.qty,0))>0 ORDER BY quantity DESC,i.product_id LIMIT 5
 ) t; RETURN result;
END $$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['suppliers','purchases','purchase_items','cost_changes','product_imports','staff_audit'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM anon,authenticated',t);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
  EXECUTE format('CREATE POLICY manager_read ON public.%I FOR SELECT TO authenticated USING(public.stock_role() IN (''owner'',''admin'',''superadmin''))',t);
 END LOOP;
END $$;
DO $$ DECLARE fn record; BEGIN
 FOR fn IN SELECT p.oid::regprocedure sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('save_supplier','set_product_cost','receive_purchase','import_products','list_staff','set_cashier_active','cost_summary') LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',fn.sig);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',fn.sig);
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.open_register(p_initial_balance numeric,p_notes text DEFAULT '') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.cash_registers; BEGIN
 PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 PERFORM public.require_staff();
 IF p_initial_balance IS NULL OR p_initial_balance<0 OR p_initial_balance>99999999 OR p_initial_balance<>round(p_initial_balance,2) THEN RAISE EXCEPTION 'Saldo inicial inválido.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 SELECT * INTO r FROM public.cash_registers WHERE user_id=auth.uid() AND status='open';
 IF FOUND THEN RETURN to_jsonb(r); END IF;
 INSERT INTO public.cash_registers(user_id,initial_balance,notes) VALUES(auth.uid(),p_initial_balance,left(coalesce(p_notes,''),1000)) RETURNING * INTO r;
 RETURN to_jsonb(r); END $$;


-- Solo el servicio autenticado puede finalizar un alta. Habilitación y auditoría son atómicas.
CREATE FUNCTION public.finish_cashier_creation(p_user_id uuid,p_actor_id uuid,p_request_id uuid,p_name text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.profiles; u auth.users; BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_actor_id AND is_active AND role IN ('owner','admin','superadmin')) THEN RAISE EXCEPTION 'Administrador no autorizado.' USING ERRCODE='42501'; END IF;
 SELECT * INTO u FROM auth.users WHERE id=p_user_id;
 IF u.raw_app_meta_data->>'stocks_creation_request' IS DISTINCT FROM p_request_id::text OR u.raw_app_meta_data->>'stocks_created_by' IS DISTINCT FROM p_actor_id::text OR p_request_id IS NULL THEN RAISE EXCEPTION 'El alta no corresponde al intento autorizado.' USING ERRCODE='42501'; END IF;
 SELECT * INTO p FROM public.profiles WHERE id=p_user_id AND role='cashier' FOR UPDATE;
 IF NOT FOUND OR length(trim(coalesce(p_name,''))) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Datos de alta inválidos.'; END IF;
 IF p.display_name='' THEN
  UPDATE public.profiles SET display_name=trim(p_name),is_active=true WHERE id=p.id RETURNING * INTO p;
  INSERT INTO public.staff_audit(id,actor_id,target_id,action) VALUES(p_request_id,p_actor_id,p.id,'Crear cajero');
 END IF;
 RETURN jsonb_build_object('id',p.id,'email',u.email,'name',p.display_name);
END $$;
REVOKE ALL ON FUNCTION public.finish_cashier_creation(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_cashier_creation(uuid,uuid,uuid,text) TO service_role;

NOTIFY pgrst,'reload schema';
COMMIT;
