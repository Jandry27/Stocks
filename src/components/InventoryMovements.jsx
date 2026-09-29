import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { errorMessage } from "../lib/domain";
import Modal from "./Modal";
export default function InventoryMovements({ onClose }) {
  const [page, setPage] = useState(0),
    [result, setResult] = useState(null);
  useEffect(() => {
    let alive = true;
    supabase
      .from("inventory_movements")
      .select(
        "id,quantity,stock_after,reason,notes,created_at,products(name)",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .order("id")
      .range(page * 30, page * 30 + 29)
      .then((data) => {
        if (alive) setResult(data);
      });
    return () => {
      alive = false;
    };
  }, [page]);
  return (
    <Modal title="Movimientos de inventario" onClose={onClose}>
      {!result ? (
        <p>Cargando…</p>
      ) : result.error ? (
        <p className="error-message" role="alert">
          {errorMessage(result.error)}
        </p>
      ) : (
        <>
          {!result.data.length && (
            <p>No hay movimientos registrados desde la actualización.</p>
          )}
          {result.data.map((m) => (
            <div key={m.id} className="list-row">
              <div>
                <strong>{m.products?.name}</strong>
                <small>
                  {m.reason} ·{" "}
                  {new Date(m.created_at).toLocaleString("es-EC", {
                    timeZone: "America/Guayaquil",
                  })}
                </small>
                {m.notes && <small>{m.notes}</small>}
              </div>
              <div>
                <strong>
                  {m.quantity > 0 ? "+" : ""}
                  {m.quantity}
                </strong>
                <small>Saldo: {m.stock_after}</small>
              </div>
            </div>
          ))}
          <div className="pagination">
            <button
              className="btn btn-outline"
              disabled={page === 0}
              onClick={() => {
                setResult(null);
                setPage((p) => p - 1);
              }}
            >
              Anterior
            </button>
            <span>Página {page + 1}</span>
            <button
              className="btn btn-outline"
              disabled={(page + 1) * 30 >= result.count}
              onClick={() => {
                setResult(null);
                setPage((p) => p + 1);
              }}
            >
              Siguiente
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
