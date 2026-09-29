import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { errorMessage } from "../lib/domain";
import { useAuthStore } from "../store/authStore";
import {
  uploadReceipt,
  receiptUrl,
  discardReceipt,
} from "../lib/transferReceipts";
import TransferFields from "./TransferFields";

export default function TransferDetails({ sale, onSaved, onBusy }) {
  const userId = useAuthStore((s) => s.session?.user.id);
  const [reference, setReference] = useState(sale.transfer_reference || "");
  const [file, setFile] = useState(null);
  const [uploadedPath, setUploadedPath] = useState(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const stagedPath = useRef(null);
  const submitting = useRef(false);
  useEffect(
    () => () => {
      if (stagedPath.current) void discardReceipt(stagedPath.current);
    },
    [],
  );
  useEffect(() => {
    let alive = true;
    if (sale.transfer_receipt_path) {
      receiptUrl(sale.transfer_receipt_path)
        .then((link) => {
          if (alive) setUrl(link);
        })
        .catch((e) => {
          if (alive) setError(e.message);
        });
    }
    return () => {
      alive = false;
    };
  }, [sale.transfer_receipt_path, retry]);
  async function save(e) {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true);
    onBusy(true);
    setError("");
    try {
      const path =
        uploadedPath || (file ? await uploadReceipt(file, userId) : null);
      stagedPath.current = path;
      setUploadedPath(path);
      const { data, error } = await supabase.rpc("save_transfer_details", {
        p_sale_id: sale.id,
        p_reference: reference,
        p_receipt_path: path,
      });
      if (error) throw new Error(errorMessage(error));
      stagedPath.current = null;
      onSaved(data);
      setFile(null);
      setUploadedPath(null);
    } catch (e) {
      setError(e.message);
    } finally {
      submitting.current = false;
      setSaving(false);
      onBusy(false);
    }
  }
  return (
    <section className="transfer-details">
      <h3>Transferencia del cliente</h3>
      {sale.transfer_reference && (
        <p>
          Referencia: <strong>{sale.transfer_reference}</strong>
        </p>
      )}
      {sale.transfer_receipt_path ? (
        <>
          {url ? (
            <a
              className="btn btn-secondary full"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir comprobante del cliente ↗
            </a>
          ) : (
            !error && <p role="status">Preparando comprobante…</p>
          )}
          <button
            className="text-link"
            onClick={() => {
              setError("");
              setUrl("");
              setRetry((v) => v + 1);
            }}
          >
            Renovar enlace del archivo
          </button>
        </>
      ) : (
        <form onSubmit={save}>
          <fieldset disabled={saving}>
            <TransferFields
              reference={reference}
              referenceLocked={Boolean(sale.transfer_reference)}
              onReference={setReference}
              file={file}
              onFile={(next) => {
                if (uploadedPath) void discardReceipt(uploadedPath);
                stagedPath.current = null;
                setFile(next);
                setUploadedPath(null);
              }}
              onError={setError}
            />
            <button
              className="btn btn-secondary full"
              disabled={
                !file &&
                (!reference.trim() ||
                  reference.trim() === sale.transfer_reference)
              }
            >
              {saving ? "Guardando…" : "Guardar datos de transferencia"}
            </button>
          </fieldset>
        </form>
      )}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
