BEGIN;
ALTER TABLE public.sales
  ADD COLUMN transfer_reference text CHECK (length(transfer_reference) <= 120),
  ADD COLUMN transfer_receipt_path text,
  ADD COLUMN transfer_request_payload jsonb;
CREATE UNIQUE INDEX sales_transfer_receipt_unique ON public.sales(transfer_receipt_path) WHERE transfer_receipt_path IS NOT NULL;
CREATE INDEX sales_method_date_idx ON public.sales(payment_method, created_at DESC);

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('transfer-receipts','transfer-receipts',false,5242880,ARRAY['image/jpeg','image/png','image/webp','application/pdf']);

-- Consulta global: la RLS de ventas no debe permitir borrar un adjunto oculto al cajero.
CREATE FUNCTION public.transfer_receipt_is_linked(p_path text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS(SELECT 1 FROM public.sales WHERE transfer_receipt_path=p_path)
$$;
REVOKE ALL ON FUNCTION public.transfer_receipt_is_linked(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_receipt_is_linked(text) TO authenticated;

CREATE POLICY transfer_receipt_insert ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id='transfer-receipts' AND public.stock_role() IS NOT NULL
  AND name ~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$')
);
CREATE POLICY transfer_receipt_read ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id='transfer-receipts' AND public.stock_role() IS NOT NULL
  AND ((split_part(name,'/',1)=auth.uid()::text AND NOT public.transfer_receipt_is_linked(name)) OR EXISTS (
    SELECT 1 FROM public.sales s WHERE s.transfer_receipt_path=name
  ))
);
-- Un adjunto confirmado no puede sustituirse ni borrarse desde el cliente.
CREATE POLICY transfer_receipt_discard ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id='transfer-receipts' AND public.stock_role() IS NOT NULL
  AND split_part(name,'/',1)=auth.uid()::text
  AND NOT public.transfer_receipt_is_linked(name)
);

CREATE FUNCTION public.save_transfer_details(p_sale_id uuid,p_reference text DEFAULT '',p_receipt_path text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.sales; reference text:=nullif(trim(p_reference),''); receipt text:=nullif(p_receipt_path,'');
BEGIN
  PERFORM public.require_staff();
  SELECT * INTO s FROM public.sales WHERE id=p_sale_id FOR UPDATE;
  IF NOT FOUND OR (public.stock_role()='cashier' AND s.user_id IS DISTINCT FROM auth.uid()) THEN
    RAISE EXCEPTION 'No tienes permiso para modificar esta venta.' USING ERRCODE='42501';
  END IF;
  IF s.payment_method<>'transfer' THEN RAISE EXCEPTION 'La venta no es una transferencia.'; END IF;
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

-- La venta y la asociación del comprobante se confirman en una sola transacción.
-- Se mantiene el RPC anterior para los clientes que ya tenían una venta pendiente.
CREATE FUNCTION public.complete_sale_with_transfer(
  p_request_id uuid,p_register_id uuid,p_items jsonb,p_payment_method text,
  p_amount_received numeric,p_expected_total numeric,p_reference text DEFAULT '',p_receipt_path text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; s public.sales; details jsonb:=jsonb_build_object('reference',nullif(trim(p_reference),''),'receipt',nullif(p_receipt_path,''));
BEGIN
  PERFORM public.require_staff();
  IF p_payment_method IS DISTINCT FROM 'transfer' THEN RAISE EXCEPTION 'Método de pago inválido.'; END IF;
  result:=public.complete_sale(p_request_id,p_register_id,p_items,p_payment_method,p_amount_received,p_expected_total);
  SELECT * INTO s FROM public.sales WHERE id=(result->>'id')::uuid FOR UPDATE;
  IF s.transfer_request_payload IS NOT NULL THEN
    IF s.transfer_request_payload IS DISTINCT FROM details THEN RAISE EXCEPTION 'Los datos de la transferencia no coinciden con el intento original.'; END IF;
  ELSE
    PERFORM public.save_transfer_details(s.id,p_reference,p_receipt_path);
    UPDATE public.sales SET transfer_request_payload=details WHERE id=s.id;
  END IF;
  SELECT * INTO s FROM public.sales WHERE id=s.id;
  RETURN result || to_jsonb(s);
END $$;
REVOKE ALL ON FUNCTION public.save_transfer_details(uuid,text,text),public.complete_sale_with_transfer(uuid,uuid,jsonb,text,numeric,numeric,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_transfer_details(uuid,text,text),public.complete_sale_with_transfer(uuid,uuid,jsonb,text,numeric,numeric,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
