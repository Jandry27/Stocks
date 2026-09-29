\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.check_that(ok boolean,label text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'TEST FAILED: %',label; END IF; RAISE NOTICE 'PASS: %',label; END $$;
INSERT INTO public.profiles(id,role) VALUES('00000000-0000-0000-0000-000000000001','owner'),('00000000-0000-0000-0000-000000000002','cashier');
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
SET LOCAL ROLE authenticated;
SELECT (public.create_product('{"barcode":"TEST-001","name":"Prueba","price":1.25,"stock":3,"min_stock":1}') ->> 'id') AS product_id \gset
SELECT (public.open_register(10)->>'id') AS register_id \gset
SELECT (public.open_register(10)->>'id') AS same_register \gset
SELECT pg_temp.check_that(:'register_id'=:'same_register','apertura idempotente');
SELECT public.complete_sale('10000000-0000-0000-0000-000000000001',:'register_id',jsonb_build_array(jsonb_build_object('product_id',:product_id,'quantity',2,'unit_price',1.25)),'cash',5,2.5)->>'id' AS sale_id \gset
SELECT public.complete_sale('10000000-0000-0000-0000-000000000001',:'register_id',jsonb_build_array(jsonb_build_object('product_id',:product_id,'quantity',2,'unit_price',1.25)),'cash',5,2.5)->>'id' AS same_sale \gset
SELECT pg_temp.check_that(:'sale_id'=:'same_sale','reintento no duplica venta');
SELECT pg_temp.check_that((SELECT stock=1 FROM public.products WHERE id=:product_id),'descuento único');
SELECT pg_temp.check_that((SELECT count(*)=1 FROM public.sales),'una venta');
SELECT pg_temp.check_that((SELECT change_due=2.5 FROM public.sales WHERE id=:'sale_id'),'cambio calculado en servidor');
SELECT set_config('test.product',:'product_id',true),set_config('test.register',:'register_id',true);
DO $$ BEGIN
 BEGIN PERFORM public.complete_sale('10000000-0000-0000-0000-000000000002',current_setting('test.register')::uuid,jsonb_build_array(jsonb_build_object('product_id',current_setting('test.product')::bigint,'quantity',2,'unit_price',1.25)),'cash',5,2.5); RAISE EXCEPTION 'TEST FAILED: sobreventa aceptada' USING ERRCODE='XX000'; EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN UPDATE public.products SET stock=999; RAISE EXCEPTION 'TEST FAILED: escritura directa' USING ERRCODE='XX000'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT pg_temp.check_that((SELECT count(*)=1 FROM public.sales),'rechazo no deja venta parcial');
SELECT public.adjust_inventory('20000000-0000-0000-0000-000000000001',:product_id,3,'Entrada','Prueba');
SELECT public.adjust_inventory('20000000-0000-0000-0000-000000000001',:product_id,3,'Entrada','Prueba');
SELECT pg_temp.check_that((SELECT stock=4 FROM public.products WHERE id=:product_id),'entrada idempotente');
SELECT public.close_register(:'register_id',12.5)->>'difference' AS difference \gset
SELECT pg_temp.check_that(:'difference'::numeric=0,'cierre calcula efectivo esperado');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.check_that((SELECT count(*)=0 FROM public.sales),'cajero no ve ventas ajenas');
DO $$ BEGIN BEGIN PERFORM public.create_product('{"barcode":"NO","name":"No","price":1,"stock":1,"min_stock":0}'); RAISE EXCEPTION 'TEST FAILED: cajero crea producto' USING ERRCODE='XX000'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN BEGIN PERFORM * FROM public.sales; RAISE EXCEPTION 'TEST FAILED: lectura anónima' USING ERRCODE='XX000'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; BEGIN PERFORM public.open_register(0); RAISE EXCEPTION 'TEST FAILED: RPC anónima' USING ERRCODE='XX000'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
RESET ROLE;
ROLLBACK;
