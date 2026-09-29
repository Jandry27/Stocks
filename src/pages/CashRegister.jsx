import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useCashRegisterStore } from "../store/cashRegisterStore";
import { useSalesStore } from "../store/salesStore";
import { money, parseAmount } from "../lib/domain";
export default function CashRegister() {
  const store = useCashRegisterStore(),
    pending = useSalesStore((s) => s.pending);
  const [balance, setBalance] = useState(""),
    [notes, setNotes] = useState(""),
    [error, setError] = useState(""),
    [closed, setClosed] = useState(null);
  const checkRegister = store.checkCurrentRegister;
  useEffect(() => {
    void checkRegister();
  }, [checkRegister]);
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
    }
  }
  return (
    <div className="page narrow">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Mostrador / Turno</p>
          <h1>Control de caja</h1>
          <p>
            Registra el efectivo inicial y verifica el cierre de tu jornada.
          </p>
        </div>
      </header>
      {closed && (
        <section className="surface">
          <h2>Caja cerrada</h2>
          <p>Esperado: {money(closed.expected_balance)}</p>
          <p>Contado: {money(closed.actual_balance)}</p>
          <p
            className={
              Number(closed.difference) !== 0
                ? "error-message"
                : "success-message"
            }
          >
            Diferencia: {money(closed.difference)}
          </p>
        </section>
      )}
      <section className="surface">
        <h2>{store.currentRegister ? "Cerrar caja" : "Abrir caja"}</h2>
        {store.error && (
          <p role="alert" className="error-message">
            {store.error}
            <button onClick={store.checkCurrentRegister}>Reintentar</button>
          </p>
        )}
        {store.currentRegister && (
          <p>
            Abierta el{" "}
            {new Date(store.currentRegister.opened_at).toLocaleString("es-EC", {
              timeZone: "America/Guayaquil",
            })}{" "}
            con {money(store.currentRegister.initial_balance)}.
          </p>
        )}
        {pending && (
          <p className="notice">
            Verifica la venta pendiente antes de cerrar.{" "}
            <Link to="/pos">Ir a vender</Link>
          </p>
        )}
        <form onSubmit={submit}>
          <fieldset
            disabled={store.loading || Boolean(pending) || !store.checked}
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
                required
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
              />
            </label>
            <label className="field">
              Observaciones
              <input
                className="input"
                maxLength="1000"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
            {error && (
              <p className="error-message" role="alert">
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
      <p className="muted">
        El cierre suma únicamente las ventas en efectivo de este turno. Tarjetas
        y transferencias se registran por separado en el historial.
      </p>
    </div>
  );
}
