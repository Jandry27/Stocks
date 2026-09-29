import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useInventoryStore } from "../store/inventoryStore";
import { businessDate, dayRange, money, errorMessage } from "../lib/domain";
export default function Dashboard() {
  const inventory = useInventoryStore(),
    [summary, setSummary] = useState(null),
    [error, setError] = useState(""),
    [reload, setReload] = useState(0);
  const fetchProducts = inventory.fetchProducts;
  useEffect(() => {
    let alive = true;
    void fetchProducts();
    const { start, end } = dayRange(businessDate());
    supabase
      .rpc("sales_summary", { p_start: start, p_end: end })
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) setError(errorMessage(error));
        else {
          setError("");
          setSummary(data);
        }
      });
    return () => {
      alive = false;
    };
  }, [fetchProducts, reload]);
  const [periods, setPeriods] = useState(null),
    [top, setTop] = useState([]);
  useEffect(() => {
    let alive = true;
    const today = businessDate(),
      { end } = dayRange(today),
      monthStart = dayRange(today.slice(0, 7) + "-01").start;
    const utcDate = new Date(today + "T12:00:00Z");
    const day = utcDate.getUTCDay();
    utcDate.setUTCDate(utcDate.getUTCDate() - ((day + 6) % 7));
    const weekStart = dayRange(utcDate.toISOString().slice(0, 10)).start;
    Promise.all([
      supabase.rpc("sales_summary", { p_start: weekStart, p_end: end }),
      supabase.rpc("sales_summary", { p_start: monthStart, p_end: end }),
      supabase.rpc("top_products", { p_start: monthStart, p_end: end }),
    ])
      .then((results) => {
        if (!alive) return;
        const failure = results.find((r) => r.error);
        if (failure) {
          setError(errorMessage(failure.error));
          return;
        }
        setPeriods({
          week: results[0].data.total,
          month: results[1].data.total,
        });
        setTop(results[2].data);
      })
      .catch(() => {
        if (alive) setError("No se pudieron cargar los reportes.");
      });
    return () => {
      alive = false;
    };
  }, [reload]);
  const low = inventory.products.filter((p) => p.stock <= (p.min_stock ?? 10));
  return (
    <div className="page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">ASÍ VA TU NEGOCIO</p>
          <h1>Un vistazo a tu día.</h1>
          <p>
            {new Date().toLocaleDateString("es-EC", {
              timeZone: "America/Guayaquil",
              dateStyle: "full",
            })}
          </p>
        </div>
        <Link to="/pos" className="btn btn-primary">
          Nueva venta
        </Link>
      </header>
      {(error || inventory.error) && (
        <p className="error-message" role="alert">
          {error || inventory.error}
          <button onClick={() => setReload((v) => v + 1)}>Reintentar</button>
        </p>
      )}
      <div className="stat-grid">
        {[
          ["Ventas de hoy", summary?.count],
          ["Ingresos de hoy", summary ? money(summary.total) : null],
          [
            "Productos activos",
            inventory.loading ? "…" : inventory.products.length,
          ],
          ["Necesitan reposición", inventory.loading ? "…" : low.length],
        ].map(([label, value]) => (
          <section className="surface stat-card" key={label}>
            <span>{label}</span>
            <strong>{value ?? "—"}</strong>
          </section>
        ))}
      </div>
      <div className="stat-grid period-stats">
        <section className="surface stat-card">
          <span>Ingresos de la semana</span>
          <strong>{periods ? money(periods.week) : "—"}</strong>
        </section>
        <section className="surface stat-card">
          <span>Ingresos del mes</span>
          <strong>{periods ? money(periods.month) : "—"}</strong>
        </section>
      </div>
      <div className="overview-grid">
        <section className="surface">
          <h2>Atiende lo importante</h2>
          <p className="muted">
            Productos que alcanzaron su mínimo de existencias.
          </p>
          {inventory.loading ? (
            <p>Cargando inventario…</p>
          ) : inventory.error ? (
            <p>No se pudo verificar el inventario.</p>
          ) : low.length ? (
            low.slice(0, 10).map((p) => (
              <div key={p.id} className="list-row">
                <div>
                  <strong>{p.name}</strong>
                  <small>Mínimo: {p.min_stock ?? 10}</small>
                </div>
                <span className="stock-alert">{p.stock} disponibles</span>
              </div>
            ))
          ) : (
            <div className="empty-state">No hay alertas de reposición.</div>
          )}
          <Link to="/inventory" className="text-link">
            Gestionar inventario →
          </Link>
        </section>
        <section className="surface">
          <h2>Cómo te pagaron</h2>
          {[
            ["Efectivo", "cash"],
            ["Tarjeta", "card"],
            ["Transferencia", "transfer"],
          ].map(([name, key]) => (
            <div className="list-row" key={key}>
              <span>{name}</span>
              <strong>{summary ? money(summary[key]) : "—"}</strong>
            </div>
          ))}
          <p className="muted">
            Ingresos registrados, no utilidad. No incluyen una estimación de
            costos.
          </p>
          <Link to="/history" className="text-link">
            Consultar ventas →
          </Link>
        </section>
      </div>
      <section className="surface">
        <h2>Los más vendidos del mes</h2>
        {top.length ? (
          top.map((p) => (
            <div key={p.product_id} className="list-row">
              <strong>{p.name}</strong>
              <span>
                {p.quantity} unidades · {money(p.total)}
              </span>
            </div>
          ))
        ) : (
          <p className="muted">Aún no hay ventas en este período.</p>
        )}
      </section>
    </div>
  );
}
