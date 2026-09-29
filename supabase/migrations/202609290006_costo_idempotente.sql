BEGIN;
ALTER TABLE public.cost_changes ADD COLUMN request_id uuid UNIQUE;
DROP FUNCTION public.set_product_cost(bigint,numeric,text);
CREATE FUNCTION public.set_product_cost(p_request_id uuid,p_product_id bigint,p_cost numeric,p_reason text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.products; change public.cost_changes;
BEGIN
 PERFORM public.require_staff(true);
 IF p_request_id IS NULL OR p_cost IS NULL OR p_cost<0 OR p_cost>99999999 OR p_cost<>round(p_cost,2) OR length(trim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'Indica un costo válido y el motivo.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,8));
 SELECT * INTO change FROM public.cost_changes WHERE request_id=p_request_id;
 IF FOUND THEN
  IF change.user_id<>auth.uid() OR change.product_id IS DISTINCT FROM p_product_id OR change.new_cost<>p_cost OR change.reason<>trim(p_reason) THEN RAISE EXCEPTION 'El costo no coincide con el intento original.'; END IF;
  RETURN to_jsonb(change);
 END IF;
 SELECT * INTO p FROM public.products WHERE id=p_product_id AND is_active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Producto no disponible.'; END IF;
 INSERT INTO public.cost_changes(request_id,product_id,user_id,old_cost,new_cost,reason) VALUES(p_request_id,p.id,auth.uid(),p.unit_cost,p_cost,trim(p_reason)) RETURNING * INTO change;
 UPDATE public.products SET unit_cost=p_cost WHERE id=p.id;
 RETURN to_jsonb(change);
END $$;
REVOKE ALL ON FUNCTION public.set_product_cost(uuid,bigint,numeric,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_product_cost(uuid,bigint,numeric,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
