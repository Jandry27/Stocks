import { useRef, useState } from "react";
import { Printer, CheckCircle2 } from "lucide-react";
import Modal from "./Modal";
import Receipt from "./Receipt";
import { money, cents, parseAmount } from "../lib/domain";
import { useAuthStore } from "../store/authStore";
import TransferFields from "./TransferFields";
import { uploadReceipt, discardReceipt } from "../lib/transferReceipts";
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
  const userId = useAuthStore((s) => s.session?.user.id);
  const [reference, setReference] = useState(pending?.args.p_reference || "");
  const [file, setFile] = useState(null);
  const [uploadedPath, setUploadedPath] = useState(
    pending?.args.p_receipt_path || null,
  );
  const [uploading, setUploading] = useState(false);
  const submitting = useRef(false);
  const amount = parseAmount(received);
  const valid =
    method !== "cash" || (amount !== null && cents(amount) >= cents(total));
  const busy = processing || uploading;
  function chooseFile(next) {
    if (uploadedPath) void discardReceipt(uploadedPath);
    setUploadedPath(null);
    setFile(next);
  }
  function close() {
    if (submitting.current || busy) return;
    if (uploadedPath && !pending && !sale) void discardReceipt(uploadedPath);
    onClose();
  }
  async function confirm(e) {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setError("");
    try {
      let path = uploadedPath;
      if (!pending && method === "transfer" && file && !path) {
        setUploading(true);
        path = await uploadReceipt(file, userId);
        setUploadedPath(path);
      }
      const result = await onConfirm(method, received, {
        reference,
        receiptPath: path,
      });
      if (result.success) {
        setSale(result.sale);
        if (method !== "transfer" && path) void discardReceipt(path);
      } else setError(result.error);
    } catch (error) {
      setError(error.message);
    } finally {
      setUploading(false);
      submitting.current = false;
    }
  }
  return (
    <Modal
      title={sale ? "Venta confirmada" : "Cobrar venta"}
      onClose={close}
      busy={busy}
    >
      {sale ? (
        <>
          <div className="success-message">
            <CheckCircle2 /> Venta e inventario registrados
          </div>
          <Receipt sale={sale} settings={settings} />
          {sale.transfer_receipt_path && (
            <p className="success-message">
              Comprobante de transferencia guardado. Puedes consultarlo en
              Ventas.
            </p>
          )}
          <div className="form-actions">
            <button className="btn btn-outline" onClick={() => window.print()}>
              <Printer size={18} />
              Imprimir
            </button>
            <button className="btn btn-primary" onClick={close}>
              Nueva venta
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={confirm}>
          <div className="checkout-amount">
            <span>
              {itemsCount} {itemsCount === 1 ? "unidad" : "unidades"}
            </span>
            <strong>{money(total)}</strong>
            <small>Precio final de los productos</small>
          </div>
          {pending && (
            <p className="notice">
              Hay una venta pendiente de confirmación. Verificaremos el mismo
              intento para evitar duplicados.
            </p>
          )}
          <fieldset disabled={busy || Boolean(pending)}>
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
                  type="text"
                  maxLength={12}
                  placeholder="0,00"
                  autoComplete="off"
                  inputMode="decimal"
                  value={received}
                  onChange={(e) => setReceived(e.target.value)}
                  required
                />
                <small>Puedes escribir coma o punto: 1,50 o 1.50.</small>
                {amount !== null && !valid && (
                  <small className="amount-shortfall">
                    Faltan {money((cents(total) - cents(amount)) / 100)} para
                    completar el pago.
                  </small>
                )}
                <span>
                  Cambio:{" "}
                  {money(
                    valid && amount !== null
                      ? (cents(amount) - cents(total)) / 100
                      : 0,
                  )}
                </span>
              </label>
            )}
            {method === "cash" && (
              <button
                type="button"
                className="btn btn-outline exact-amount"
                onClick={() => setReceived(total.toFixed(2).replace(".", ","))}
              >
                Importe exacto
              </button>
            )}
            {method === "transfer" && (
              <TransferFields
                reference={reference}
                onReference={setReference}
                file={file}
                onFile={chooseFile}
                onError={setError}
                stored={Boolean(uploadedPath)}
              />
            )}
          </fieldset>
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
          <button
            className="btn btn-primary full"
            disabled={busy || (!pending && !valid)}
          >
            {uploading
              ? "Guardando…"
              : processing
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
