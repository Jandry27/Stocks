BEGIN;
CREATE OR REPLACE FUNCTION public.top_products(p_start timestamptz,p_end timestamptz) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; BEGIN
 PERFORM public.require_staff(true);
 SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) INTO result FROM (
  SELECT i.product_id,coalesce(max(p.name),max(i.product_name)) AS name,sum(i.quantity) AS quantity,sum(i.subtotal) AS total
  FROM public.sale_items i JOIN public.sales s ON s.id=i.sale_id LEFT JOIN public.products p ON p.id=i.product_id
  WHERE s.created_at>=p_start AND s.created_at<p_end GROUP BY i.product_id ORDER BY sum(i.quantity) DESC,i.product_id LIMIT 5
 ) t;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.top_products(timestamptz,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.top_products(timestamptz,timestamptz) TO authenticated;
-- En una instalación nueva, las altas requieren habilitación explícita.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND tgfoid='public.handle_new_user()'::regprocedure AND NOT tgisinternal) THEN
  CREATE TRIGGER stocks_profile_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
 END IF;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
