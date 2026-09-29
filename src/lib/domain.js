export const MANAGEMENT_ROLES = ["owner", "admin", "superadmin"];
export const STAFF_ROLES = [...MANAGEMENT_ROLES, "cashier"];
export const money = (value) =>
  new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(
    Number(value || 0),
  );
// Los teclados decimales de iOS usan coma según el idioma del dispositivo.
export function parseAmount(value) {
  const text = String(value ?? "").trim();
  if (!/^(?:\d+(?:[.,]\d{1,2})?|[.,]\d{1,2})$/.test(text)) return null;
  const amount = Number(text.replace(",", "."));
  return Number.isFinite(amount) && amount <= 99999999 ? amount : null;
}
export function cents(value) {
  const number =
    typeof value === "string" ? (parseAmount(value) ?? NaN) : Number(value);
  if (
    value === "" ||
    value === null ||
    !Number.isFinite(number) ||
    number < 0 ||
    number > 99999999
  )
    throw new Error("Importe inválido.");
  return Math.round((number + Number.EPSILON) * 100);
}
export function integer(value, minimum = 0) {
  const number = Number(value);
  if (
    value === "" ||
    value === null ||
    !Number.isSafeInteger(number) ||
    number < minimum ||
    number > 1000000
  )
    throw new Error("Ingresa una cantidad entera válida.");
  return number;
}
export function businessDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Guayaquil",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
export function dayRange(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Fecha inválida.");
  const start = new Date(`${date}T00:00:00-05:00`);
  if (!Number.isFinite(start.getTime()) || businessDate(start) !== date)
    throw new Error("Fecha inválida.");
  return {
    start: start.toISOString(),
    end: new Date(start.getTime() + 86400000).toISOString(),
  };
}
export function errorMessage(error) {
  if (error?.code === "PGRST202" || error?.code === "42P01")
    return "La base de datos necesita la actualización de Stocks. Contacta al administrador.";
  if (error?.code === "23505") return "Ya existe un registro con esos datos.";
  if (error?.code === "23503")
    return "El registro tiene movimientos asociados y no puede eliminarse.";
  if (error?.code === "42501")
    return "No tienes permiso para realizar esta operación.";
  if (error?.code === "P0001" || error?.code === "22023") return error.message;
  return "No se pudo completar la operación. Revisa la conexión e inténtalo nuevamente.";
}

export const PAYMENT_LABELS = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  mixed: "Mixto",
};
export function paymentParts(values, total) {
  const parts = Object.entries(values)
    .filter(([, v]) => String(v).trim() !== "")
    .map(([method, value]) => ({ method, amount: cents(value) / 100 }))
    .filter((p) => p.amount > 0);
  if (
    parts.length < 2 ||
    parts.some((p) => !["cash", "card", "transfer"].includes(p.method))
  )
    throw new Error("Usa al menos dos formas de pago.");
  if (parts.reduce((sum, p) => sum + cents(p.amount), 0) !== cents(total))
    throw new Error("Los pagos deben sumar exactamente el total.");
  return parts;
}
