import { RECEIPT_ACCEPT, validateReceipt } from "../lib/transferReceipts";
export default function TransferFields({
  reference,
  onReference,
  file,
  onFile,
  onError,
  stored = false,
  referenceLocked = false,
}) {
  return (
    <div className="transfer-fields">
      <label className="field">
        Referencia de transferencia (opcional)
        <input
          className="input"
          type="text"
          maxLength={120}
          readOnly={referenceLocked}
          placeholder="Número de operación o referencia"
          value={reference}
          onChange={(e) => onReference(e.target.value)}
        />
      </label>
      <label className="field">
        Comprobante del cliente (opcional)
        <input
          className="receipt-input"
          type="file"
          accept={RECEIPT_ACCEPT}
          onChange={(e) => {
            const selected = e.target.files?.[0];
            if (!selected) return;
            try {
              validateReceipt(selected);
              onError("");
              onFile(selected);
            } catch (error) {
              onError(error.message);
            }
            e.target.value = "";
          }}
        />
        <small>Foto o archivo JPG, PNG, WebP o PDF. Hasta 5 MB.</small>
      </label>
      {(file || stored) && (
        <div className="receipt-selected">
          <span>{file?.name || "Comprobante cargado"}</span>
          {file && (
            <button
              type="button"
              className="text-link"
              onClick={() => onFile(null)}
            >
              Quitar archivo
            </button>
          )}
        </div>
      )}
      <p className="muted">
        Comprueba el ingreso en tu cuenta antes de confirmar. Adjuntar una
        imagen no verifica el pago.
      </p>
    </div>
  );
}
