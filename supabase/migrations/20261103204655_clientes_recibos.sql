BEGIN;

CREATE TABLE public.clientes_recibo (
  identificacion text PRIMARY KEY CHECK (identificacion ~ '^([0-9]{10}|[0-9]{13})$'),
  nombre text NOT NULL CHECK (char_length(btrim(nombre)) BETWEEN 1 AND 150),
  correo text NOT NULL DEFAULT '' CHECK (char_length(correo) <= 254),
  direccion text NOT NULL DEFAULT '' CHECK (char_length(direccion) <= 200)
);

CREATE TABLE public.datos_recibo_venta (
  venta_id uuid PRIMARY KEY REFERENCES public.sales(id) ON DELETE CASCADE,
  identificacion text NOT NULL REFERENCES public.clientes_recibo(identificacion),
  nombre text NOT NULL CHECK (char_length(btrim(nombre)) BETWEEN 1 AND 150),
  correo text NOT NULL DEFAULT '' CHECK (char_length(correo) <= 254),
  direccion text NOT NULL DEFAULT '' CHECK (char_length(direccion) <= 200)
);

CREATE INDEX datos_recibo_venta_identificacion_idx
  ON public.datos_recibo_venta(identificacion);

ALTER TABLE public.clientes_recibo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.datos_recibo_venta ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.clientes_recibo, public.datos_recibo_venta FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.clientes_recibo, public.datos_recibo_venta TO authenticated;
GRANT UPDATE (nombre, correo, direccion) ON public.clientes_recibo TO authenticated;
GRANT UPDATE (identificacion, nombre, correo, direccion) ON public.datos_recibo_venta TO authenticated;

CREATE POLICY clientes_recibo_personal ON public.clientes_recibo
  FOR ALL TO authenticated
  USING ((SELECT public.stock_role()) IN ('owner', 'admin', 'superadmin', 'cashier'))
  WITH CHECK ((SELECT public.stock_role()) IN ('owner', 'admin', 'superadmin', 'cashier'));

CREATE POLICY datos_recibo_venta_personal ON public.datos_recibo_venta
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.sales WHERE id = venta_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.sales WHERE id = venta_id));

CREATE FUNCTION public.guardar_cliente_recibo(
  p_venta_id uuid, p_identificacion text, p_nombre text, p_correo text, p_direccion text
) RETURNS public.datos_recibo_venta
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  cliente public.clientes_recibo;
  recibo public.datos_recibo_venta;
BEGIN
  INSERT INTO public.clientes_recibo (identificacion, nombre, correo, direccion)
  VALUES (btrim(p_identificacion), btrim(p_nombre), btrim(p_correo), btrim(p_direccion))
  ON CONFLICT (identificacion) DO UPDATE SET
    nombre = EXCLUDED.nombre, correo = EXCLUDED.correo, direccion = EXCLUDED.direccion
  RETURNING * INTO cliente;

  INSERT INTO public.datos_recibo_venta (venta_id, identificacion, nombre, correo, direccion)
  VALUES (p_venta_id, cliente.identificacion, cliente.nombre, cliente.correo, cliente.direccion)
  ON CONFLICT (venta_id) DO UPDATE SET
    identificacion = EXCLUDED.identificacion, nombre = EXCLUDED.nombre,
    correo = EXCLUDED.correo, direccion = EXCLUDED.direccion
  RETURNING * INTO recibo;

  RETURN recibo;
END;
$$;

REVOKE ALL ON FUNCTION public.guardar_cliente_recibo(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guardar_cliente_recibo(uuid, text, text, text, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
