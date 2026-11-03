import { useId, useRef, useState } from "react";
import { Printer, CheckCircle2 } from "lucide-react";
import Modal from "./Modal";
import Receipt from "./Receipt";
import ClienteRecibo from "./ClienteRecibo";
import { guardarDatosRecibo } from "../lib/clienteRecibo";
import {
  money,
  cents,
  parseAmount,
  paymentParts,
  PAYMENT_LABELS,
} from "../lib/domain";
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
  const pagoId = useId();
  const [agregarRecibo, setAgregarRecibo] = useState(false);
  const [editandoCliente, setEditandoCliente] = useState(false);
  const [cliente, setCliente] = useState(null);
  const [ocupadoCliente, setOcupadoCliente] = useState(false);
  const [errorRecibo, setErrorRecibo] = useState("");
  const [method, setMethod] = useState(
    pending?.rpc === "complete_sale_mixed"
      ? "mixed"
      : pending?.args.p_payment_method || "cash",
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
  const [split, setSplit] = useState(() =>
    Object.fromEntries(
      ["cash", "card", "transfer"].map((method) => [
        method,
        String(
          pending?.args.p_payments?.find((p) => p.method === method)?.amount ||
            "",
        ),
      ]),
    ),
  );
  let parts = [],
    splitError = "";
  if (method === "mixed") {
    try {
      parts = paymentParts(split, total);
    } catch (e) {
      splitError = e.message;
    }
  }
  const cashPart =
    method === "cash"
      ? total
      : method === "mixed"
        ? parseAmount(split.cash) || 0
        : 0;
  const hasTransfer =
    method === "transfer" ||
    (method === "mixed" && (parseAmount(split.transfer) || 0) > 0);
  const amount = parseAmount(received);
  const valid =
    !splitError &&
    ((method !== "cash" && cashPart === 0) ||
      (amount !== null && cents(amount) >= cents(cashPart)));
  const busy = processing || uploading || ocupadoCliente;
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
    if (submitting.current || busy || (agregarRecibo && editandoCliente))
      return;
    submitting.current = true;
    setError("");
    try {
      let path = uploadedPath;
      if (!pending && hasTransfer && file && !path) {
        setUploading(true);
        path = await uploadReceipt(file, userId);
        setUploadedPath(path);
      }
      const result = await onConfirm(method, received, {
        reference: hasTransfer ? reference : "",
        receiptPath: hasTransfer ? path : null,
        payments: parts,
      });
      if (result.success) {
        let venta = result.sale;
        if (agregarRecibo && cliente) {
          setOcupadoCliente(true);
          try {
            const clienteRecibo = await guardarDatosRecibo(venta.id, cliente);
            venta = { ...venta, clienteRecibo };
          } catch {
            setErrorRecibo(
              "La venta se registró. Guarda de nuevo los datos del cliente antes de imprimir.",
            );
          } finally {
            setOcupadoCliente(false);
          }
        }
        setSale(venta);
        if (!hasTransfer && path) void discardReceipt(path);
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
          {errorRecibo && (
            <>
              <p role="alert" className="error-message">
                {errorRecibo}
              </p>
              <ClienteRecibo
                ventaId={sale.id}
                cliente={cliente}
                onBusy={setOcupadoCliente}
                onSaved={(clienteRecibo) => {
                  setSale((actual) => ({ ...actual, clienteRecibo }));
                  setErrorRecibo("");
                }}
              />
            </>
          )}
          {sale.transfer_receipt_path && (
            <p className="success-message">
              Comprobante de transferencia guardado. Puedes consultarlo en
              Ventas.
            </p>
          )}
          <div className="form-actions">
            <button
              className="btn btn-outline"
              disabled={Boolean(errorRecibo)}
              onClick={() => window.print()}
            >
              <Printer size={18} />
              Imprimir
            </button>
            <button className="btn btn-primary" disabled={busy} onClick={close}>
              Nueva venta
            </button>
          </div>
        </>
      ) : (
        <>
          <form id={pagoId} onSubmit={confirm}>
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
                  ["mixed", "Mixto"],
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
              {method === "mixed" && (
                <div className="split-fields">
                  <p>Distribuye {money(total)} entre las formas de pago.</p>
                  {["cash", "card", "transfer"].map((key) => (
                    <label className="field" key={key}>
                      Parte en {PAYMENT_LABELS[key].toLowerCase()}
                      <input
                        className="input"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={split[key]}
                        onChange={(e) =>
                          setSplit({ ...split, [key]: e.target.value })
                        }
                      />
                    </label>
                  ))}
                  {splitError && <p className="muted">{splitError}</p>}
                </div>
              )}
              {(method === "cash" || cashPart > 0) && (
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
                  {amount !== null && amount < cashPart && (
                    <small className="amount-shortfall">
                      Faltan {money((cents(cashPart) - cents(amount)) / 100)}{" "}
                      para completar el pago.
                    </small>
                  )}
                  <span>
                    Cambio:{" "}
                    {money(
                      valid && amount !== null
                        ? (cents(amount) - cents(cashPart)) / 100
                        : 0,
                    )}
                  </span>
                </label>
              )}
              {(method === "cash" || cashPart > 0) && (
                <button
                  type="button"
                  className="btn btn-outline exact-amount"
                  onClick={() =>
                    setReceived(cashPart.toFixed(2).replace(".", ","))
                  }
                >
                  Importe exacto
                </button>
              )}
              {hasTransfer && (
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
          </form>
          <div className="field">
            {agregarRecibo &&
              (editandoCliente ? (
                <ClienteRecibo
                  cliente={cliente}
                  onBusy={setOcupadoCliente}
                  onSaved={(datos) => {
                    setCliente(datos);
                    setEditandoCliente(false);
                  }}
                />
              ) : (
                <>
                  <p>
                    Recibo para <strong>{cliente.nombre}</strong> ·{" "}
                    {cliente.identificacion}
                  </p>
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={busy}
                    onClick={() => setEditandoCliente(true)}
                  >
                    Editar datos del cliente
                  </button>
                </>
              ))}
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy}
              onClick={() => {
                setAgregarRecibo(!agregarRecibo);
                setEditandoCliente(!agregarRecibo);
              }}
            >
              {agregarRecibo ? "Quitar datos del recibo" : "Agregar recibo"}
            </button>
          </div>
          <button
            type="submit"
            form={pagoId}
            className="btn btn-primary full"
            disabled={
              busy || (!pending && !valid) || (agregarRecibo && editandoCliente)
            }
          >
            {uploading
              ? "Guardando…"
              : processing
                ? "Confirmando…"
                : pending
                  ? "Verificar venta pendiente"
                  : "Confirmar pago"}
          </button>
        </>
      )}
    </Modal>
  );
}
