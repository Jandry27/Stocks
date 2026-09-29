import { supabase } from "./supabase";

export const RECEIPT_BUCKET = "transfer-receipts";
export const RECEIPT_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
const extensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
export function validateReceipt(file) {
  if (!extensions[file.type])
    throw new Error("Selecciona una imagen JPG, PNG o WebP, o un PDF.");
  if (file.size === 0 || file.size > 5 * 1024 * 1024)
    throw new Error("El comprobante debe pesar entre 1 byte y 5 MB.");
}
export async function uploadReceipt(file, userId) {
  validateReceipt(file);
  if (!userId) throw new Error("Inicia sesión nuevamente.");
  const path = `${userId}/${crypto.randomUUID()}.${extensions[file.type]}`;
  const { error } = await supabase.storage
    .from(RECEIPT_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error)
    throw new Error(
      "No se pudo subir el comprobante. Revisa la conexión y reintenta; la venta aún no se ha enviado.",
    );
  return path;
}
export async function discardReceipt(path) {
  if (!path) return;
  // La política impide borrar un comprobante ya asociado a una venta.
  await supabase.storage
    .from(RECEIPT_BUCKET)
    .remove([path])
    .catch(() => {});
}
export async function receiptUrl(path) {
  const { data, error } = await supabase.storage
    .from(RECEIPT_BUCKET)
    .createSignedUrl(path, 300);
  if (error)
    throw new Error(
      "No se pudo abrir el comprobante. Revisa la conexión e inténtalo nuevamente.",
    );
  return data.signedUrl;
}
