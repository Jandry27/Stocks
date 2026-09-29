-- Ejecutar dentro de BEGIN/ROLLBACK. Todas las pruebas quedan revertidas.
SELECT set_config('test.owner',(SELECT id::text FROM public.profiles WHERE is_active AND role IN ('owner','admin','superadmin') LIMIT 1),true);
SELECT set_config('test.other',(SELECT id::text FROM public.profiles WHERE id::text<>current_setting('test.owner') LIMIT 1),true);
UPDATE public.profiles SET role='cashier',is_active=true WHERE id::text=current_setting('test.other');
-- Aísla la caja del ensayo sin modificar permanentemente turnos existentes.
UPDATE public.cash_registers SET status='closed' WHERE user_id::text=current_setting('test.owner') AND status='open';
SELECT set_config('request.jwt.claim.sub',current_setting('test.owner'),true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE
 p bigint; r uuid; req uuid:=gen_random_uuid(); mov uuid:=gen_random_uuid(); ref uuid:=gen_random_uuid(); buy uuid:=gen_random_uuid(); supplier uuid:=gen_random_uuid(); imp uuid:=gen_random_uuid(); cost_req uuid:=gen_random_uuid();
 a jsonb; b jsonb; items jsonb; pay jsonb; returned jsonb; purchase_items jsonb; sale uuid; item uuid; init numeric;
BEGIN
 p:=(public.create_product(jsonb_build_object('barcode','QA-'||req,'name','Prueba comercial','price',2,'stock',10,'min_stock',0,'unit_cost',1))->>'id')::bigint;
 r:=(public.open_register(100)->>'id')::uuid;
 PERFORM set_config('test.register',r::text,true);
 a:=public.record_cash_movement(mov,r,'income',20,'Fondo adicional');
 b:=public.record_cash_movement(mov,r,'income',20,'Fondo adicional');
 IF a->>'id'<>b->>'id' THEN RAISE EXCEPTION 'Ingreso duplicado'; END IF;
 PERFORM public.record_cash_movement(gen_random_uuid(),r,'expense',5,'Compra de limpieza');
 PERFORM public.record_cash_movement(gen_random_uuid(),r,'withdrawal',10,'Retiro del dueño');
 IF (public.register_summary(r)->>'expected')::numeric<>105 THEN RAISE EXCEPTION 'Libro de caja incorrecto'; END IF;
 BEGIN PERFORM public.record_cash_movement(gen_random_uuid(),r,'withdrawal',106,'Retiro excesivo'); RAISE EXCEPTION 'Acepta retiro excesivo' USING ERRCODE='XX000'; EXCEPTION WHEN raise_exception THEN NULL; END;
 items:=jsonb_build_array(jsonb_build_object('product_id',p,'quantity',3,'unit_price',2));
 pay:='[{"method":"cash","amount":2},{"method":"transfer","amount":4}]';
 a:=public.complete_sale_mixed(req,r,items,pay,5,6,'MIX-QA',null);
 b:=public.complete_sale_mixed(req,r,items,pay,5,6,'MIX-QA',null);
 sale:=(a->>'id')::uuid;
 PERFORM set_config('test.sale',sale::text,true);
 IF a->>'id'<>b->>'id' OR (a->>'change_due')::numeric<>3 OR (SELECT stock FROM public.products WHERE id=p)<>7 THEN RAISE EXCEPTION 'Venta mixta o reintento incorrectos'; END IF;
 IF (public.register_summary(r)->>'expected')::numeric<>107 OR (SELECT sum(amount) FROM public.sale_payments WHERE sale_id=sale)<>6 THEN RAISE EXCEPTION 'Distribución mixta incorrecta'; END IF;
 IF (public.sale_details(sale)->'payments'->0->>'amount') IS NULL THEN RAISE EXCEPTION 'Detalle sin pagos'; END IF;
 SELECT id INTO item FROM public.sale_items WHERE sale_id=sale;
 IF (SELECT unit_cost FROM public.sale_items WHERE id=item)<>1 THEN RAISE EXCEPTION 'Costo no congelado'; END IF;
 BEGIN PERFORM public.complete_sale_mixed(req,r,items,'[{"method":"cash","amount":3},{"method":"transfer","amount":3}]',5,6,'MIX-QA',null); RAISE EXCEPTION 'Acepta pagos distintos en reintento' USING ERRCODE='XX000'; EXCEPTION WHEN raise_exception THEN NULL; END;
 returned:=jsonb_build_array(jsonb_build_object('sale_item_id',item,'quantity',1,'restock',true));
 a:=public.refund_sale(ref,sale,r,'return','Cliente devuelve producto',returned,'[{"method":"cash","amount":2}]');
 b:=public.refund_sale(ref,sale,r,'return','Cliente devuelve producto',returned,'[{"method":"cash","amount":2}]');
 IF a->>'id'<>b->>'id' OR (SELECT stock FROM public.products WHERE id=p)<>8 OR (SELECT status FROM public.sales WHERE id=sale)<>'partially_refunded' THEN RAISE EXCEPTION 'Devolución parcial incorrecta'; END IF;
 BEGIN PERFORM public.refund_sale(gen_random_uuid(),sale,r,'return','Reembolso excesivo',returned,'[{"method":"cash","amount":2}]'); RAISE EXCEPTION 'Reembolsa efectivo ya devuelto' USING ERRCODE='XX000'; EXCEPTION WHEN raise_exception THEN NULL; END;
 returned:=jsonb_build_array(jsonb_build_object('sale_item_id',item,'quantity',2,'restock',false));
 PERFORM public.refund_sale(gen_random_uuid(),sale,r,'return','Producto dañado',returned,'[{"method":"transfer","amount":4}]');
 IF (SELECT stock FROM public.products WHERE id=p)<>8 OR (SELECT status FROM public.sales WHERE id=sale)<>'refunded' THEN RAISE EXCEPTION 'Devolución sin reposición incorrecta'; END IF;
 BEGIN PERFORM public.refund_sale(gen_random_uuid(),sale,r,'return','Devolución repetida',returned,'[{"method":"transfer","amount":4}]'); RAISE EXCEPTION 'Devuelve dos veces' USING ERRCODE='XX000'; EXCEPTION WHEN raise_exception THEN NULL; END;
 -- Compra: 8 unidades a costo 1 + 2 a costo 3 = costo medio 1,4.
 PERFORM public.save_supplier(supplier,'Proveedor de prueba','');
 purchase_items:=jsonb_build_array(jsonb_build_object('product_id',p,'quantity',2,'unit_cost',3));
 a:=public.receive_purchase(buy,supplier,'QA-001',purchase_items,'register',r);
 b:=public.receive_purchase(buy,supplier,'QA-001',purchase_items,'register',r);
 IF a->>'id'<>b->>'id' OR (SELECT stock FROM public.products WHERE id=p)<>10 OR (SELECT unit_cost FROM public.products WHERE id=p)<>1.4 OR (public.register_summary(r)->>'expected')::numeric<>99 THEN RAISE EXCEPTION 'Compra, costo o caja incorrectos'; END IF;
 BEGIN PERFORM public.receive_purchase(gen_random_uuid(),supplier,'QA-001',purchase_items,'register',r); RAISE EXCEPTION 'Referencia duplicada aceptada' USING ERRCODE='XX000'; EXCEPTION WHEN unique_violation THEN NULL; END;
 -- Anulación conserva la venta y repone todo.
 items:=jsonb_build_array(jsonb_build_object('product_id',p,'quantity',1,'unit_price',2));
 a:=public.complete_sale(gen_random_uuid(),r,items,'card',null,2);
 sale:=(a->>'id')::uuid;
 SELECT id INTO item FROM public.sale_items WHERE sale_id=sale;
 returned:=jsonb_build_array(jsonb_build_object('sale_item_id',item,'quantity',1,'restock',true));
 PERFORM public.refund_sale(gen_random_uuid(),sale,r,'void','Error de registro',returned,'[{"method":"card","amount":2}]');
 IF (SELECT status FROM public.sales WHERE id=sale)<>'voided' OR (SELECT stock FROM public.products WHERE id=p)<>10 THEN RAISE EXCEPTION 'Anulación incorrecta'; END IF;
 -- Reintentar una corrección no sobrescribe una asignación posterior.
 PERFORM public.set_product_cost(cost_req,p,1.5,'Costo inicial verificado');
 PERFORM public.set_product_cost(gen_random_uuid(),p,1.75,'Corrección posterior');
 PERFORM public.set_product_cost(cost_req,p,1.5,'Costo inicial verificado');
 IF (SELECT unit_cost FROM public.products WHERE id=p)<>1.75 OR (SELECT count(*) FROM public.cost_changes WHERE request_id=cost_req)<>1 THEN RAISE EXCEPTION 'Reintento de costo sobrescribe cambios posteriores'; END IF;
 -- Importación sin duplicados al repetir, y rollback integral si falla una fila.
 items:=jsonb_build_array(jsonb_build_object('barcode','IMPORT-'||imp,'name','Importado','price',1.5,'stock',2,'min_stock',0,'unit_cost',0.5,'category','QA-import'));
 PERFORM public.import_products(imp,items); PERFORM public.import_products(imp,items);
 IF (SELECT count(*) FROM public.products WHERE barcode='IMPORT-'||imp)<>1 THEN RAISE EXCEPTION 'Importación duplicada'; END IF;
 BEGIN PERFORM public.import_products(gen_random_uuid(),jsonb_build_array(jsonb_build_object('barcode','ROLLBACK-'||imp,'name','Debe revertirse','price',1,'stock',0,'min_stock',0))||items); RAISE EXCEPTION 'Importación duplicada aceptada' USING ERRCODE='XX000'; EXCEPTION WHEN unique_violation THEN NULL; END;
 IF EXISTS(SELECT 1 FROM public.products WHERE barcode='ROLLBACK-'||imp) THEN RAISE EXCEPTION 'Importación parcial'; END IF;
 PERFORM public.cost_summary(now()-interval '1 day',now()+interval '1 day');
 PERFORM public.top_products(now()-interval '1 day',now()+interval '1 day');
 PERFORM public.sales_summary(now()-interval '1 day',now()+interval '1 day');
 BEGIN PERFORM public.close_register(r,98,''); RAISE EXCEPTION 'Cierre con diferencia sin explicación' USING ERRCODE='XX000'; EXCEPTION WHEN raise_exception THEN NULL; END;
 a:=public.close_register(r,98,'Faltante verificado');
 IF (a->>'difference')::numeric<>-1 OR (a->>'expected_balance')::numeric<>99 THEN RAISE EXCEPTION 'Cierre incorrecto'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub',current_setting('test.other'),true);
DO $$ BEGIN
 BEGIN PERFORM public.record_cash_movement(gen_random_uuid(),current_setting('test.register')::uuid,'income',1,'Acceso indebido'); RAISE EXCEPTION 'Cajero registra movimientos' USING ERRCODE='XX000'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.list_staff(); RAISE EXCEPTION 'Cajero lista accesos' USING ERRCODE='XX000'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.sale_details(current_setting('test.sale')::uuid); RAISE EXCEPTION 'Cajero ve venta ajena' USING ERRCODE='XX000'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.import_products(gen_random_uuid(),'[]'); RAISE EXCEPTION 'Cajero importa' USING ERRCODE='XX000'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.receive_purchase(gen_random_uuid(),gen_random_uuid(),'','[]','external',null); RAISE EXCEPTION 'Cajero compra' USING ERRCODE='XX000'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.refund_sale(gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'void','Prueba','[]','[]'); RAISE EXCEPTION 'Cajero anula' USING ERRCODE='XX000'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF EXISTS(SELECT 1 FROM public.suppliers) OR EXISTS(SELECT 1 FROM public.sale_payments WHERE sale_id=current_setting('test.sale')::uuid) THEN RAISE EXCEPTION 'Datos ajenos visibles'; END IF;
END $$;
RESET ROLE;
SELECT 'PASS: caja, pagos mixtos, devoluciones, anulaciones, compras, costos, importación y permisos' AS resultado;
