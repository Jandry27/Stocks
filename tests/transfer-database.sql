-- Ejecutar en una transacción y revertir al terminar. No conserva ventas ni archivos de prueba.
SELECT set_config('test.owner',(SELECT id::text FROM public.profiles WHERE is_active AND role IN ('owner','superadmin','admin') LIMIT 1),true);
SELECT set_config('test.other',(SELECT id::text FROM public.profiles WHERE id::text<>current_setting('test.owner') LIMIT 1),true);
UPDATE public.profiles SET role='cashier',is_active=true WHERE id::text=current_setting('test.other');
SELECT set_config('request.jwt.claim.sub',current_setting('test.owner'),true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE p bigint; r uuid; req uuid:=gen_random_uuid(); result jsonb; again jsonb; items jsonb;
 path text:=auth.uid()::text||'/'||gen_random_uuid()::text||'.png';
BEGIN
 p:=(public.create_product(jsonb_build_object('barcode','TRANSFER-TEST-'||req::text,'name','Prueba de transferencia','price',1.5,'stock',5,'min_stock',0))->>'id')::bigint;
 r:=(public.open_register(0)->>'id')::uuid;
 items:=jsonb_build_array(jsonb_build_object('product_id',p,'quantity',1,'unit_price',1.5));
 INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES('transfer-receipts',path,auth.uid()::text,'{"mimetype":"image/png","size":64}');
 result:=public.complete_sale_with_transfer(req,r,items,'transfer',null,1.5,'REF-TEST',path);
 again:=public.complete_sale_with_transfer(req,r,items,'transfer',null,1.5,'REF-TEST',path);
 IF result->>'id'<>again->>'id' OR (SELECT stock FROM public.products WHERE id=p)<>4 OR result->>'transfer_receipt_path'<>path THEN RAISE EXCEPTION 'Venta y adjunto no son idempotentes'; END IF;
 IF (SELECT count(*) FROM storage.objects WHERE name=path AND bucket_id='transfer-receipts')<>1 THEN RAISE EXCEPTION 'Adjunto no visible al propietario'; END IF;
 IF NOT public.transfer_receipt_is_linked(path) THEN RAISE EXCEPTION 'Adjunto sin protección de borrado'; END IF;
 -- Consulta la política de borrado mediante un rol sujeto a RLS. La Storage API realiza el borrado real.
 IF (SELECT count(*) FROM storage.objects WHERE bucket_id='transfer-receipts' AND name=path AND NOT public.transfer_receipt_is_linked(name))<>0 THEN RAISE EXCEPTION 'Adjunto confirmado descartable'; END IF;
 BEGIN
  PERFORM public.complete_sale_with_transfer(gen_random_uuid(),r,items,'transfer',null,1.5,'NO',auth.uid()::text||'/'||gen_random_uuid()::text||'.png');
  RAISE EXCEPTION 'Adjunto inexistente aceptado' USING ERRCODE='XX000';
 EXCEPTION WHEN raise_exception THEN NULL; END;
 IF (SELECT stock FROM public.products WHERE id=p)<>4 THEN RAISE EXCEPTION 'El fallo del adjunto descontó existencias'; END IF;
 BEGIN
  PERFORM public.complete_sale_with_transfer(req,r,items,'transfer',null,1.5,'CAMBIADA',path);
  RAISE EXCEPTION 'Reintento con referencia alterada aceptado' USING ERRCODE='XX000';
 EXCEPTION WHEN raise_exception THEN NULL; END;
 BEGIN
  PERFORM public.complete_sale_with_transfer(gen_random_uuid(),r,items,'transfer',null,1.5,'DUP',path);
  RAISE EXCEPTION 'Adjunto reutilizado en otra venta' USING ERRCODE='XX000';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 IF (SELECT stock FROM public.products WHERE id=p)<>4 THEN RAISE EXCEPTION 'Venta duplicada parcialmente confirmada'; END IF;
 PERFORM set_config('test.sale',result->>'id',true);
 PERFORM set_config('test.path',path,true);
 -- Venta sin adjunto y adición posterior, sin alterar el cobro.
 result:=public.complete_sale_with_transfer(gen_random_uuid(),r,items,'transfer',null,1.5,'',null);
 path:=auth.uid()::text||'/'||gen_random_uuid()::text||'.pdf';
 INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES('transfer-receipts',path,auth.uid()::text,'{"mimetype":"application/pdf","size":64}');
 PERFORM public.save_transfer_details((result->>'id')::uuid,'DESPUES',path);
 PERFORM public.save_transfer_details((result->>'id')::uuid,'DESPUES',path);
 IF (SELECT stock FROM public.products WHERE id=p)<>3 THEN RAISE EXCEPTION 'Adjuntar desde historial descontó existencias'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub',current_setting('test.other'),true);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='transfer-receipts' AND name=current_setting('test.path')) THEN RAISE EXCEPTION 'Cajero ve comprobante ajeno'; END IF;
 BEGIN
  PERFORM public.save_transfer_details(current_setting('test.sale')::uuid,'INTRUSO',null);
  RAISE EXCEPTION 'Cajero modifica transferencia ajena' USING ERRCODE='XX000';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES('transfer-receipts',current_setting('test.owner')||'/'||gen_random_uuid()::text||'.png',auth.uid()::text);
  RAISE EXCEPTION 'Cajero sube en carpeta ajena' USING ERRCODE='XX000';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='transfer-receipts') THEN RAISE EXCEPTION 'Adjuntos accesibles sin sesión'; END IF;
 BEGIN
  PERFORM public.save_transfer_details(current_setting('test.sale')::uuid,'',null);
  RAISE EXCEPTION 'Acceso anónimo al RPC' USING ERRCODE='XX000';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT 'PASS: asociación atómica, reintentos, carga posterior, privacidad y permisos' AS resultado;
