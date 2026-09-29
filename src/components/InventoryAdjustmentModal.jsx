import { useState, useRef } from "react";
import { supabase } from "../lib/supabase";
import { useUIStore } from "../store/uiStore";
import { integer, errorMessage } from "../lib/domain";
import Modal from "./Modal";
import Scanner from "./Scanner";
import { useAuthStore } from "../store/authStore";
export default function InventoryAdjustmentModal({
  products,
  onClose,
  onRefresh,
}) {
  const storageKey = `stocks:inventory-pending:${useAuthStore((s) => s.session?.user.id)}`;
  const [scanning, setScanning] = useState(false);
  const [selected, setSelected] = useState(""),
    [quantity, setQuantity] = useState(""),
    [reason, setReason] = useState("Entrada"),
    [notes, setNotes] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [pending, setPending] = useState(() => {
      try {
        return JSON.parse(localStorage.getItem(storageKey) || "null");
      } catch {
        return null;
      }
    });
  const request = useRef(crypto.randomUUID()),
    toast = useUIStore((s) => s.showToast);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const amount = pending
        ? Math.abs(pending.p_quantity)
        : integer(quantity, 1);
      const args = pending || {
        p_request_id: request.current,
        p_product_id: Number(selected),
        p_quantity: ["Merma", "Caducidad"].includes(reason) ? -amount : amount,
        p_reason: reason,
        p_notes: notes,
      };
      localStorage.setItem(storageKey, JSON.stringify(args));
      setPending(args);
      const { error } = await supabase.rpc("adjust_inventory", args);
      if (error) {
        if (["P0001", "42501", "PGRST202"].includes(error.code)) {
          localStorage.removeItem(storageKey);
          setPending(null);
        }
        throw error;
      }
      localStorage.removeItem(storageKey);
      setPending(null);
      toast("Movimiento registrado.");
      onRefresh();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title="Entrada o ajuste de inventario"
      onClose={onClose}
      busy={busy || Boolean(pending)}
    >
      {scanning && (
        <Scanner
          onClose={() => setScanning(false)}
          onScan={(code) => {
            const product = products.find((p) => p.barcode === code);
            setScanning(false);
            if (product) {
              setSelected(String(product.id));
              setError("");
            } else setError("Producto no registrado. Créalo desde Inventario.");
          }}
        />
      )}
      <form onSubmit={submit}>
        <fieldset disabled={busy || Boolean(pending)}>
          <button
            type="button"
            className="btn btn-outline full"
            onClick={() => setScanning(true)}
          >
            Escanear producto con cámara
          </button>
          <label className="field">
            Producto
            <select
              className="input"
              required
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              <option value="">Selecciona un producto</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.stock} disponibles
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Movimiento
            <select
              className="input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            >
              {["Entrada", "Merma", "Caducidad", "Devolución"].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Unidades
            <input
              className="input"
              type="number"
              min="1"
              max="1000000"
              step="1"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </label>
          <label className="field">
            Observación
            <input
              className="input"
              maxLength="1000"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
        </fieldset>
        {pending && (
          <p className="notice">
            Verifica este movimiento antes de cerrar. El reintento no duplicará
            las unidades.
          </p>
        )}
        {error && (
          <p role="alert" className="error-message">
            {error}
          </p>
        )}
        <button className="btn btn-primary full" disabled={busy}>
          {busy
            ? "Guardando…"
            : pending
              ? "Verificar movimiento"
              : "Guardar movimiento"}
        </button>
      </form>
    </Modal>
  );
}
