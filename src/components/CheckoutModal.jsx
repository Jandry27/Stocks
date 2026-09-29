import { useState } from "react";
import { Printer, CheckCircle2 } from "lucide-react";
import Modal from "./Modal";
import Receipt from "./Receipt";
import { money, cents } from "../lib/domain";
import { useAuthStore } from "../store/authStore";
export default function CheckoutModal({
  total,
  itemsCount,
  onConfirm,
  onClose,
  processing,
  pending,
}) {
  const [method, setMethod] = useState(
    pending?.args.p_payment_method || "cash",
  );
  const [received, setReceived] = useState(
    pending?.args.p_amount_received ?? "",
  );
  const [sale, setSale] = useState(null),
    [error, setError] = useState("");
  const settings = useAuthStore((s) => s.storeSettings);
  const valid =
    method !== "cash" ||
    (received !== "" &&
      Number.isFinite(Number(received)) &&
      Number(received) >= total &&
      Number(received) <= 99999999);
  async function confirm(e) {
    e.preventDefault();
    setError("");
    const result = await onConfirm(method, received);
    if (result.success) setSale(result.sale);
    else setError(result.error);
  }
  return (
    <Modal
      title={sale ? "Venta confirmada" : "Cobrar venta"}
      onClose={onClose}
      busy={processing}
    >
      {sale ? (
        <>
          <div className="success-message">
            <CheckCircle2 /> Venta e inventario registrados
          </div>
          <Receipt sale={sale} settings={settings} />
          <div className="form-actions">
            <button className="btn btn-outline" onClick={() => window.print()}>
              <Printer size={18} />
              Imprimir
            </button>
            <button className="btn btn-primary" onClick={onClose}>
              Nueva venta
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={confirm}>
          <div className="checkout-amount">
            <span>{itemsCount} unidades</span>
            <strong>{money(total)}</strong>
            <small>Precio final de los productos</small>
          </div>
          {pending && (
            <p className="notice">
              Hay una venta pendiente de confirmación. Verificaremos el mismo
              intento para evitar duplicados.
            </p>
          )}
          <fieldset disabled={processing || Boolean(pending)}>
            <legend>Método de pago</legend>
            <div className="payment-options">
              {[
                ["cash", "Efectivo"],
                ["card", "Tarjeta"],
                ["transfer", "Transferencia"],
              ].map(([id, label]) => (
                <button
                  type="button"
                  key={id}
                  className={method === id ? "selected" : ""}
                  aria-pressed={method === id}
                  onClick={() => setMethod(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            {method === "cash" && (
              <label className="field">
                Efectivo recibido
                <input
                  className="input"
                  type="number"
                  min={total}
                  step="0.01"
                  inputMode="decimal"
                  value={received}
                  onChange={(e) => setReceived(e.target.value)}
                  required
                />
                <span>
                  Cambio:{" "}
                  {money(
                    valid ? (cents(received || 0) - cents(total)) / 100 : 0,
                  )}
                </span>
              </label>
            )}
          </fieldset>
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
          <button
            className="btn btn-primary full"
            disabled={processing || (!pending && !valid)}
          >
            {processing
              ? "Confirmando…"
              : pending
                ? "Verificar venta pendiente"
                : "Confirmar pago"}
          </button>
        </form>
      )}
    </Modal>
  );
}
