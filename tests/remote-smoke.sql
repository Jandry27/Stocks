-- Prueba transaccional: no conserva productos, ventas ni movimientos de prueba.
BEGIN;
SELECT set_config('request.jwt.claim.sub',(SELECT id::text FROM public.profiles WHERE role IN ('owner','superadmin') AND is_active LIMIT 1),true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE p bigint; r uuid; request uuid:=gen_random_uuid(); a jsonb; b jsonb; payload jsonb; BEGIN
 p:=(public.create_product(jsonb_build_object('barcode','SMOKE-'||request::text,'name','Prueba transaccional','price',1.25,'stock',2,'min_stock',0))->>'id')::bigint;
 r:=(public.open_register(0)->>'id')::uuid;
 payload:=jsonb_build_array(jsonb_build_object('product_id',p,'quantity',1,'unit_price',1.25));
 a:=public.complete_sale(request,r,payload,'cash',2,1.25);
 b:=public.complete_sale(request,r,payload,'cash',2,1.25);
 IF a->>'id' IS DISTINCT FROM b->>'id' OR (SELECT stock FROM public.products WHERE id=p)<>1 THEN RAISE EXCEPTION 'La prueba de idempotencia falló'; END IF;
 IF (a->>'change_due')::numeric<>0.75 THEN RAISE EXCEPTION 'Cambio incorrecto'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN BEGIN PERFORM * FROM public.sales; RAISE EXCEPTION 'Acceso anónimo indebido' USING ERRCODE='XX000'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
ROLLBACK;
SELECT 'Venta atómica, reintento y rechazo anónimo verificados; cambios de prueba revertidos' AS resultado;
