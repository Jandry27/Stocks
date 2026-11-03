import { useEffect, useState } from "react";
import { useSalesStore } from "../store/salesStore";
import { useAuthStore } from "../store/authStore";
import { supabase } from "../lib/supabase";
import {
  businessDate,
  dayRange,
  money,
  errorMessage,
  PAYMENT_LABELS,
} from "../lib/domain";
import Modal from "../components/Modal";
import Receipt from "../components/Receipt";
import ClienteRecibo from "../components/ClienteRecibo";
import SaleCorrections from "../components/SaleCorrections";
import TransferDetails from "../components/TransferDetails";
export default function SalesHistory() {
  const fetchSales = useSalesStore((s) => s.fetchSalesByDate),
    settings = useAuthStore((s) => s.storeSettings);
  const [date, setDate] = useState(businessDate()),
    [page, setPage] = useState(0),
    [rows, setRows] = useState([]),
    [count, setCount] = useState(0),
    [summary, setSummary] = useState(null),
    [method, setMethod] = useState("all"),
    [savingTransfer, setSavingTransfer] = useState(false),
    [guardandoCliente, setGuardandoCliente] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [selected, setSelected] = useState(null),
    [items, setItems] = useState(null),
    [detailError, setDetailError] = useState(""),
    [retry, setRetry] = useState(0),
    [detailRevision, setDetailRevision] = useState(0);
  useEffect(() => {
    let alive = true;
    Promise.all([
      fetchSales(date, page, method),
      supabase.rpc("sales_summary", {
        p_start: dayRange(date).start,
        p_end: dayRange(date).end,
      }),
    ])
      .then(([result, summary]) => {
        if (!alive) return;
        if (summary.error) throw summary.error;
        setRows(result.sales);
        setCount(result.count ?? 0);
        setSummary(summary.data);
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
  }, [date, page, method, fetchSales, retry]);
  const selectedId = selected?.id;
  useEffect(() => {
    if (!selectedId) return;
    let alive = true;
    Promise.all([
      supabase.rpc("sale_details", { p_sale_id: selectedId }),
      supabase
        .from("datos_recibo_venta")
        .select("*")
        .eq("venta_id", selectedId)
        .maybeSingle(),
    ])
      .then(([detalle, recibo]) => {
        if (detalle.error) throw detalle.error;
        if (recibo.error) throw recibo.error;
        const data = { ...detalle.data, clienteRecibo: recibo.data };
        if (alive) {
          setItems(data.items);
          setSelected(data);
        }
      })
      .catch((e) => {
        if (alive) setDetailError(errorMessage(e));
      });
    return () => {
      alive = false;
    };
  }, [selectedId, detailRevision]);
  return (
    <div className="page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Tu negocio / Registro</p>
          <h1>Historial de ventas</h1>
          <p>Revisa los cobros del día y los comprobantes de tus clientes.</p>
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
                  setSummary(null);
                  setDate(e.target.value);
                  setPage(0);
                }
              }}
            />
          </label>
          <div className="total-line">
            <span>Cobros netos del día</span>
            <strong>{summary === null ? "—" : money(summary.total)}</strong>
          </div>
        </div>
        <div
          className="daily-payments"
          aria-label="Totales del día por forma de pago"
        >
          {[
            ["cash", "Efectivo"],
            ["card", "Tarjeta"],
            ["transfer", "Transferencia"],
          ].map(([key, label]) => (
            <div key={key}>
              <span>{label}</span>
              <strong>{summary ? money(summary[key]) : "—"}</strong>
            </div>
          ))}
        </div>
        {summary?.refunds > 0 && (
          <p className="muted">
            Ventas: {money(summary.gross)} · Reembolsos registrados hoy:{" "}
            {money(summary.refunds)}. Los totales descuentan esos reembolsos.
          </p>
        )}
        <fieldset className="history-filters" disabled={loading}>
          <legend>Filtrar ventas</legend>
          {[
            ["all", "Todas"],
            ["mixed", "Mixtos"],
            ["cash", "Efectivo"],
            ["card", "Tarjeta"],
            ["transfer", "Transferencia"],
          ].map(([key, label]) => (
            <button
              type="button"
              key={key}
              aria-pressed={method === key}
              className={method === key ? "selected" : ""}
              onClick={() => {
                if (method === key) return;
                setMethod(key);
                setPage(0);
                setLoading(true);
                setError("");
              }}
            >
              {label}
            </button>
          ))}
        </fieldset>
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
                  {s.status && s.status !== "completed" && (
                    <span>
                      {" "}
                      ·{" "}
                      {
                        {
                          partially_refunded: "Devolución parcial",
                          refunded: "Devuelta",
                          voided: "Anulada",
                        }[s.status]
                      }
                    </span>
                  )}
                </small>
              </span>
              <span>
                {PAYMENT_LABELS[s.payment_method]} →
                {["transfer", "mixed"].includes(s.payment_method) && (
                  <small>
                    {s.transfer_receipt_path
                      ? "Con comprobante"
                      : "Sin comprobante"}
                  </small>
                )}
              </span>
            </button>
          ))
        ) : (
          !error && (
            <div className="empty-state">
              No hay ventas para esta fecha y forma de pago.
            </div>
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
        <Modal
          title="Comprobante de venta"
          onClose={() => setSelected(null)}
          busy={savingTransfer || guardandoCliente}
        >
          {detailError ? (
            <p role="alert" className="error-message">
              {detailError}
            </p>
          ) : items ? (
            <>
              <Receipt sale={{ ...selected, items }} settings={settings} />
              <ClienteRecibo
                key={selected.id}
                ventaId={selected.id}
                cliente={selected.clienteRecibo}
                onBusy={setGuardandoCliente}
                onSaved={(clienteRecibo) =>
                  setSelected((actual) => ({ ...actual, clienteRecibo }))
                }
              />
              {(selected.payment_method === "transfer" ||
                selected.payments?.some((p) => p.method === "transfer")) && (
                <TransferDetails
                  key={selected.id}
                  sale={selected}
                  onBusy={setSavingTransfer}
                  onSaved={(updated) => {
                    setSelected((current) => ({ ...current, ...updated }));
                    setRows((all) =>
                      all.map((row) => (row.id === updated.id ? updated : row)),
                    );
                  }}
                />
              )}
              <SaleCorrections
                sale={{ ...selected, items }}
                onBusy={setSavingTransfer}
                onSaved={() => {
                  setDetailRevision((v) => v + 1);
                  setRetry((v) => v + 1);
                }}
              />
              <button
                className="btn btn-primary full"
                disabled={guardandoCliente}
                onClick={() => window.print()}
              >
                Imprimir recibo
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
