import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useCashRegisterStore } from "../store/cashRegisterStore";
import { useSalesStore } from "../store/salesStore";
import { useAuthStore } from "../store/authStore";
import { money, cents, parseAmount, MANAGEMENT_ROLES } from "../lib/domain";
import { supabase } from "../lib/supabase";
import { useRecordedOperation } from "../hooks/useRecordedOperation";
import OperationNotice from "../components/OperationNotice";
import RegisterLedger from "../components/RegisterLedger";
import Modal from "../components/Modal";
function CashMovement({ register, onSaved, onPending }) {
  const operation = useRecordedOperation(`cash:${register.id}`);
  useEffect(() => {
    onPending(operation.locked);
    return () => onPending(false);
  }, [operation.locked, onPending]);
  const [kind, setKind] = useState("expense"),
    [amount, setAmount] = useState(""),
    [reason, setReason] = useState("");
  async function submit(e) {
    e.preventDefault();
    try {
      const result = operation.pending
        ? await operation.run()
        : await operation.run("record_cash_movement", {
            p_register_id: register.id,
            p_kind: kind,
            p_amount: cents(amount) / 100,
            p_reason: reason,
          });
      if (result) {
        setAmount("");
        setReason("");
        onSaved();
      }
    } catch (e) {
      operation.setError(e.message);
    }
  }
  return (
    <section className="surface">
      <h2>Ingreso, gasto o retiro</h2>
      <form onSubmit={submit}>
        <fieldset disabled={operation.locked}>
          <label className="field">
            Movimiento
            <select
              className="input"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              <option value="expense">Gasto</option>
              <option value="withdrawal">Retiro</option>
              <option value="income">Ingreso adicional</option>
            </select>
          </label>
          <div className="form-grid">
            <label className="field">
              Importe
              <input
                className="input"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </label>
            <label className="field">
              Motivo
              <input
                className="input"
                minLength={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </label>
          </div>
        </fieldset>
        <OperationNotice operation={operation} />
        <button className="btn btn-primary" disabled={operation.busy}>
          {operation.busy
            ? "Registrando…"
            : operation.pending
              ? "Verificar movimiento"
              : "Registrar movimiento"}
        </button>
      </form>
    </section>
  );
}
export default function CashRegister() {
  const store = useCashRegisterStore(),
    pending = useSalesStore((s) => s.pending),
    manager = MANAGEMENT_ROLES.includes(useAuthStore((s) => s.profile?.role));
  const [balance, setBalance] = useState(""),
    [notes, setNotes] = useState(""),
    [error, setError] = useState(""),
    [closed, setClosed] = useState(null),
    [revision, setRevision] = useState(0),
    [history, setHistory] = useState([]),
    [historyError, setHistoryError] = useState(""),
    [selected, setSelected] = useState(null),
    [summary, setSummary] = useState(null),
    [movementPending, setMovementPending] = useState(false);
  const checkRegister = store.checkCurrentRegister;
  useEffect(() => {
    void checkRegister();
  }, [checkRegister]);
  useEffect(() => {
    let alive = true;
    supabase
      .from("cash_registers")
      .select("*")
      .eq("status", "closed")
      .order("closed_at", { ascending: false })
      .limit(20)
      .then(({ data, error }) => {
        if (alive) {
          setHistoryError(error ? "No se pudieron cargar los cierres." : "");
          if (!error) setHistory(Array.isArray(data) ? data : []);
        }
      });
    return () => {
      alive = false;
    };
  }, [revision, closed]);
  async function submit(e) {
    e.preventDefault();
    setError("");
    if (parseAmount(balance) === null) {
      setError("Ingresa un importe válido, por ejemplo 1,50.");
      return;
    }
    const result = store.currentRegister
      ? await store.closeRegister(balance, notes)
      : await store.openRegister(balance, notes);
    if (result.error) setError(result.error);
    else {
      setBalance("");
      setNotes("");
      setClosed(result.register || null);
      setRevision((v) => v + 1);
    }
  }
  return (
    <div className="page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Mostrador / Turno</p>
          <h1>Control de caja</h1>
          <p>Ventas, movimientos y cierre del turno.</p>
        </div>
      </header>
      {closed && (
        <p className="success-message" role="status">
          Caja cerrada. Esperado: {money(closed.expected_balance)} · Contado:{" "}
          {money(closed.actual_balance)} · Diferencia:{" "}
          {money(closed.difference)}
        </p>
      )}
      <div
        className={store.currentRegister ? "overview-grid cash-grid" : "narrow"}
      >
        {store.currentRegister && (
          <div>
            {store.currentRegister && (
              <RegisterLedger
                register={store.currentRegister}
                revision={revision}
                onSummary={setSummary}
              />
            )}
            {manager && store.currentRegister && (
              <CashMovement
                onPending={setMovementPending}
                key={store.currentRegister.id}
                register={store.currentRegister}
                onSaved={() => setRevision((v) => v + 1)}
              />
            )}
          </div>
        )}
        <section className="surface">
          <h2>{store.currentRegister ? "Cerrar caja" : "Abrir caja"}</h2>
          {store.error && (
            <p className="error-message" role="alert">
              {store.error}
              <button onClick={checkRegister}>Reintentar</button>
            </p>
          )}
          {store.currentRegister && (
            <p className="muted">
              Abierta el{" "}
              {new Date(store.currentRegister.opened_at).toLocaleString(
                "es-EC",
              )}{" "}
              con {money(store.currentRegister.initial_balance)}.
            </p>
          )}
          {pending && (
            <p className="notice">
              Verifica la venta pendiente antes de cerrar.{" "}
              <Link to="/pos">Ir a vender</Link>
            </p>
          )}
          {movementPending && (
            <p className="notice">
              Verifica el movimiento pendiente antes de cerrar la caja.
            </p>
          )}
          <form onSubmit={submit}>
            <fieldset
              disabled={
                store.loading ||
                Boolean(pending) ||
                movementPending ||
                !store.checked
              }
            >
              <label className="field">
                {store.currentRegister
                  ? "Efectivo contado al cierre"
                  : "Efectivo inicial"}
                <input
                  className="input"
                  type="text"
                  inputMode="decimal"
                  maxLength={12}
                  placeholder="0,00"
                  value={balance}
                  onChange={(e) => setBalance(e.target.value)}
                  required
                />
              </label>
              {store.currentRegister &&
                summary &&
                parseAmount(balance) !== null && (
                  <p
                    className={
                      cents(balance) === cents(Math.max(0, summary.expected))
                        ? "success-message"
                        : "notice"
                    }
                  >
                    Diferencia: {money(parseAmount(balance) - summary.expected)}
                  </p>
                )}
              <label className="field">
                Observaciones
                <input
                  className="input"
                  maxLength={1000}
                  placeholder="Explica cualquier diferencia de caja"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
              {error && (
                <p role="alert" className="error-message">
                  {error}
                </p>
              )}
              <button className="btn btn-primary full">
                {store.loading
                  ? "Procesando…"
                  : store.currentRegister
                    ? "Confirmar cierre"
                    : "Abrir mi caja"}
              </button>
            </fieldset>
          </form>
        </section>
      </div>
      <section className="surface">
        <h2>Últimos 20 cierres</h2>
        {historyError && (
          <p role="alert" className="error-message">
            {historyError}
            <button onClick={() => setRevision((v) => v + 1)}>
              Reintentar
            </button>
          </p>
        )}
        {history.length ? (
          history.map((r) => (
            <button
              className="sale-row"
              key={r.id}
              onClick={() => setSelected(r)}
            >
              <span>
                {new Date(r.closed_at).toLocaleString("es-EC", {
                  timeZone: "America/Guayaquil",
                })}
                <small>Diferencia: {money(r.difference)}</small>
              </span>
              <strong>{money(r.actual_balance)} →</strong>
            </button>
          ))
        ) : (
          <p className="muted">Todavía no hay cierres registrados.</p>
        )}
      </section>
      {selected && (
        <Modal title="Detalle del cierre" onClose={() => setSelected(null)}>
          <RegisterLedger register={selected} />
        </Modal>
      )}
    </div>
  );
}
