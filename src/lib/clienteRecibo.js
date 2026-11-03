import { supabase } from "./supabase";

export async function guardarDatosRecibo(ventaId, cliente) {
  const { data, error } = await supabase.rpc("guardar_cliente_recibo", {
    p_venta_id: ventaId,
    p_identificacion: cliente.identificacion,
    p_nombre: cliente.nombre,
    p_correo: cliente.correo,
    p_direccion: cliente.direccion,
  });
  if (error) throw error;
  return data;
}
