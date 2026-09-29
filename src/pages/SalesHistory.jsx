import { useEffect, useState } from "react";
import { useSalesStore } from "../store/salesStore";
import { useAuthStore } from "../store/authStore";
import { supabase } from "../lib/supabase";
import { businessDate, dayRange, money, errorMessage } from "../lib/domain";
import Modal from "../components/Modal";
import Receipt from "../components/Receipt";
export default function SalesHistory() {
  const fetchSales = useSalesStore((s) => s.fetchSalesByDate),
    fetchItems = useSalesStore((s) => s.fetchSaleItems),
    settings = useAuthStore((s) => s.storeSettings);
  const [date, setDate] = useState(businessDate()),
    [page, setPage] = useState(0),
    [rows, setRows] = useState([]),
    [count, setCount] = useState(0),
    [total, setTotal] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [selected, setSelected] = useState(null),
    [items, setItems] = useState(null),
    [detailError, setDetailError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    Promise.all([
      fetchSales(date, page),
      supabase.rpc("sales_summary", {
        p_start: dayRange(date).start,
        p_end: dayRange(date).end,
      }),
    ])
      .then(([result, summary]) => {
        if (!alive) return;
        if (summary.error) throw summary.error;
        setRows(result.sales);
        setCount(result.count);
        setTotal(summary.data.total);
      })
      .catch((e) => {
        if (alive) {
          setError(errorMessage(e));
          setRows([]);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [date, page, fetchSales, retry]);
  useEffect(() => {
    if (!selected) return;
    let alive = true;
    fetchItems(selected.id)
      .then((data) => {
        if (alive) setItems(data);
      })
      .catch((e) => {
        if (alive) setDetailError(errorMessage(e));
      });
    return () => {
      alive = false;
    };
  }, [selected, fetchItems]);
  return (
    <div className="page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Tu negocio / Registro</p>
          <h1>Historial de ventas</h1>
          <p>Consulta el detalle y vuelve a imprimir un comprobante.</p>
        </div>
      </header>
      <section className="surface">
        <div className="history-toolbar">
          <label className="field">
            Fecha
            <input
              className="input"
              type="date"
              value={date}
              required
              onChange={(e) => {
                if (e.target.value) {
                  setLoading(true);
                  setError("");
                  setTotal(null);
                  setDate(e.target.value);
                  setPage(0);
                }
              }}
            />
          </label>
          <div className="total-line">
            <span>Total del día</span>
            <strong>{total === null ? "—" : money(total)}</strong>
          </div>
        </div>
        {error && (
          <p role="alert" className="error-message">
            {error}
            <button
              onClick={() => {
                setLoading(true);
                setError("");
                setRetry((v) => v + 1);
              }}
            >
              Reintentar
            </button>
          </p>
        )}
        {loading ? (
          <p role="status">Cargando ventas…</p>
        ) : rows.length ? (
          rows.map((s) => (
            <button
              className="sale-row"
              key={s.id}
              onClick={() => {
                setItems(null);
                setDetailError("");
                setSelected(s);
              }}
            >
              <span>
                <strong>{money(s.total)}</strong>
                <small>
                  {new Date(s.created_at).toLocaleTimeString("es-EC", {
                    timeZone: "America/Guayaquil",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}{" "}
                  · {s.items_count} unidades
                </small>
              </span>
              <span>
                {
                  {
                    cash: "Efectivo",
                    card: "Tarjeta",
                    transfer: "Transferencia",
                  }[s.payment_method]
                }{" "}
                →
              </span>
            </button>
          ))
        ) : (
          !error && (
            <div className="empty-state">No hay ventas para esta fecha.</div>
          )
        )}
        <div className="pagination">
          <button
            className="btn btn-outline"
            disabled={page === 0 || loading}
            onClick={() => {
              setLoading(true);
              setPage((p) => p - 1);
            }}
          >
            Anterior
          </button>
          <span>
            {count} ventas · página {page + 1}
          </span>
          <button
            className="btn btn-outline"
            disabled={(page + 1) * 50 >= count || loading}
            onClick={() => {
              setLoading(true);
              setPage((p) => p + 1);
            }}
          >
            Siguiente
          </button>
        </div>
      </section>
      {selected && (
        <Modal title="Comprobante de venta" onClose={() => setSelected(null)}>
          {detailError ? (
            <p role="alert" className="error-message">
              {detailError}
            </p>
          ) : items ? (
            <>
              <Receipt sale={{ ...selected, items }} settings={settings} />
              <button
                className="btn btn-primary full"
                onClick={() => window.print()}
              >
                Imprimir comprobante
              </button>
            </>
          ) : (
            <p>Cargando detalle…</p>
          )}
        </Modal>
      )}
    </div>
  );
}
