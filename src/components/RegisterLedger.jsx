import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { money, errorMessage, PAYMENT_LABELS } from "../lib/domain";
const labels = {
  income: "Ingreso adicional",
  expense: "Gasto",
  withdrawal: "Retiro",
};
export default function RegisterLedger({ register, revision = 0, onSummary }) {
  const [summary, setSummary] = useState(null),
    [movements, setMovements] = useState([]),
    [returns, setReturns] = useState([]),
    [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    Promise.all([
      supabase.rpc("register_summary", { p_register_id: register.id }),
      supabase
        .from("cash_movements")
        .select("*")
        .eq("register_id", register.id)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("sale_returns")
        .select("*,return_payments(*)")
        .eq("register_id", register.id)
        .order("created_at", { ascending: false })
        .limit(100),
    ])
      .then((results) => {
        if (!alive) return;
        const failure = results.find((r) => r.error);
        if (failure) {
          setError(errorMessage(failure.error));
          return;
        }
        setError("");
        setSummary(results[0].data);
        setMovements(results[1].data);
        setReturns(results[2].data);
        onSummary?.(results[0].data);
      })
      .catch(() => {
        if (alive) setError("No se pudo cargar el detalle de caja.");
      });
    return () => {
      alive = false;
    };
  }, [register.id, revision, onSummary]);
  return (
    <section className="surface">
      <h2>Cómo cuadra esta caja</h2>
      {error ? (
        <p className="error-message" role="alert">
          {error}
        </p>
      ) : !summary ? (
        <p role="status">Calculando caja…</p>
      ) : (
        <>
          <dl className="ledger-lines">
            {[
              ["Fondo inicial", "initial"],
              ["Ventas en efectivo", "cash_sales"],
              ["Ingresos adicionales", "income"],
              ["Gastos (se restan)", "expense"],
              ["Retiros (se restan)", "withdrawal"],
              ["Devoluciones en efectivo (se restan)", "cash_refunds"],
            ].map(([label, key]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{money(summary[key])}</dd>
              </div>
            ))}
          </dl>
          <div className="total-line">
            <span>Efectivo esperado</span>
            <strong>{money(summary.expected)}</strong>
          </div>
          <p className="muted">
            Ventas por tarjeta: {money(summary.card_sales)} · Por transferencia:{" "}
            {money(summary.transfer_sales)}. No forman parte del efectivo.
          </p>
          {register.status === "closed" && (
            <p>
              Contado: {money(register.actual_balance)} · Diferencia:{" "}
              {money(register.difference)}
              <br />
              {register.notes}
            </p>
          )}
          <p className="muted">
            Reembolsos del turno por todos los medios: {money(summary.refunds)}.
          </p>
          <h3>Movimientos de caja</h3>
          {movements.length ? (
            movements.map((m) => (
              <div className="list-row" key={m.id}>
                <div>
                  <strong>{labels[m.kind]}</strong>
                  <small>{m.reason}</small>
                  <small>
                    {new Date(m.created_at).toLocaleString("es-EC", {
                      timeZone: "America/Guayaquil",
                    })}
                  </small>
                </div>
                <b>
                  {m.kind === "income" ? "+" : "−"}
                  {money(m.amount)}
                </b>
              </div>
            ))
          ) : (
            <p className="muted">
              Sin ingresos adicionales, gastos ni retiros.
            </p>
          )}
          {returns.length > 0 && (
            <>
              <h3>Reembolsos del turno</h3>
              {returns.map((r) => (
                <div className="list-row" key={r.id}>
                  <div>
                    <strong>
                      {r.kind === "void" ? "Anulación" : "Devolución"} · Venta{" "}
                      {r.sale_id.slice(0, 8)}
                    </strong>
                    <small>{r.reason}</small>
                    {r.return_payments?.map((p) => (
                      <small key={p.method}>
                        {PAYMENT_LABELS[p.method]}: {money(p.amount)}
                      </small>
                    ))}
                  </div>
                  <b>−{money(r.total)}</b>
                </div>
              ))}
              {returns.length === 100 && (
                <p className="muted">Se muestran los últimos 100 reembolsos.</p>
              )}
            </>
          )}
          {movements.length === 100 && (
            <p className="muted">Se muestran los últimos 100 movimientos.</p>
          )}
        </>
      )}
    </section>
  );
}
