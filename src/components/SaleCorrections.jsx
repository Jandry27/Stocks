import { useEffect, useState } from "react";
import { useAuthStore } from "../store/authStore";
import { useCashRegisterStore } from "../store/cashRegisterStore";
import {
  MANAGEMENT_ROLES,
  PAYMENT_LABELS,
  cents,
  integer,
  money,
} from "../lib/domain";
import { useRecordedOperation } from "../hooks/useRecordedOperation";
import OperationNotice from "./OperationNotice";
export default function SaleCorrections({ sale, onSaved, onBusy }) {
  const manager = MANAGEMENT_ROLES.includes(
    useAuthStore((s) => s.profile?.role),
  );
  const register = useCashRegisterStore((s) => s.currentRegister),
    checkRegister = useCashRegisterStore((s) => s.checkCurrentRegister);
  const op = useRecordedOperation(`refund:${sale.id}`);
  const [expanded, setExpanded] = useState(Boolean(op.pending)),
    [kind, setKind] = useState("return"),
    [reason, setReason] = useState(""),
    [selected, setSelected] = useState({}),
    [paymentValues, setPaymentValues] = useState(null);
  useEffect(() => {
    if (expanded) void checkRegister();
  }, [expanded, checkRegister]);
  useEffect(() => {
    onBusy(op.busy);
    return () => onBusy(false);
  }, [op.busy, onBusy]);
  const items = sale.items || [],
    totalCents = items.reduce(
      (sum, i) =>
        sum + cents(i.unit_price) * (Number(selected[i.id]?.quantity) || 0),
      0,
    );
  let rest = totalCents;
  const suggested = Object.fromEntries(
    (sale.payments || []).map((p) => {
      const value = Math.min(
        rest,
        cents(p.amount) - cents(p.refunded_amount || 0),
      );
      rest -= value;
      return [p.method, (value / 100).toFixed(2)];
    }),
  );
  const values = paymentValues || suggested;
  function changeItem(id, updates) {
    setSelected((v) => ({
      ...v,
      [id]: { quantity: 0, restock: true, ...v[id], ...updates },
    }));
    setPaymentValues(null);
  }
  async function submit(e) {
    e.preventDefault();
    try {
      let args;
      if (!op.pending) {
        const lines = items
          .filter((i) => Number(selected[i.id]?.quantity) > 0)
          .map((i) => ({
            sale_item_id: i.id,
            quantity: integer(selected[i.id].quantity, 1),
            restock: selected[i.id].restock,
          }));
        const payments = Object.entries(values)
          .map(([method, value]) => ({
            method,
            amount: cents(value || "0") / 100,
          }))
          .filter((p) => p.amount > 0);
        if (!lines.length)
          throw new Error("Selecciona los productos a devolver.");
        if (
          payments.reduce((sum, p) => sum + cents(p.amount), 0) !== totalCents
        )
          throw new Error("El reembolso debe sumar el total seleccionado.");
        args = {
          p_sale_id: sale.id,
          p_register_id: register?.id,
          p_kind: kind,
          p_reason: reason,
          p_items: lines,
          p_payments: payments,
        };
      }
      const result = await op.run("refund_sale", args);
      if (result) {
        setSelected({});
        setReason("");
        setExpanded(false);
        setPaymentValues(null);
        onSaved();
      }
    } catch (e) {
      op.setError(e.message);
    }
  }
  return (
    <section className="transfer-details">
      <h3>Correcciones de la venta</h3>
      {(sale.returns || []).map((r) => (
        <div className="correction-record" key={r.id}>
          <strong>
            {r.kind === "void" ? "Anulación" : "Devolución"} · {money(r.total)}
          </strong>
          <p>{r.reason}</p>
          <small>
            {new Date(r.created_at).toLocaleString("es-EC", {
              timeZone: "America/Guayaquil",
            })}{" "}
            · Responsable: {r.actor || r.user_id?.slice(0, 8)}
          </small>
          {r.payments?.map((p) => (
            <small key={p.method}>
              {PAYMENT_LABELS[p.method]}: {money(p.amount)}
            </small>
          ))}
        </div>
      ))}
      {!sale.returns?.length && (
        <p className="muted">Sin correcciones registradas.</p>
      )}
      {manager &&
        !expanded &&
        !["refunded", "voided"].includes(sale.status) && (
          <button className="btn btn-outline" onClick={() => setExpanded(true)}>
            Devolver o anular venta
          </button>
        )}
      {manager && expanded && (
        <form onSubmit={submit}>
          <fieldset disabled={op.locked}>
            <label className="field">
              Tipo de corrección
              <select
                className="input"
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value);
                  setSelected(
                    e.target.value === "void"
                      ? Object.fromEntries(
                          items.map((i) => [
                            i.id,
                            { quantity: i.quantity, restock: true },
                          ]),
                        )
                      : {},
                  );
                  setPaymentValues(null);
                }}
              >
                <option value="return">Devolución de productos</option>
                <option
                  value="void"
                  disabled={sale.status !== "completed" && Boolean(sale.status)}
                >
                  Anular toda la venta
                </option>
              </select>
            </label>
            {items.map((i) => (
              <div className="return-item" key={i.id}>
                <strong>{i.product_name}</strong>
                <small>
                  Disponibles para devolver:{" "}
                  {i.quantity - (i.returned_quantity || 0)} ·{" "}
                  {money(i.unit_price)} c/u
                </small>
                <label className="field">
                  Cantidad a devolver de {i.product_name}
                  <input
                    className="input"
                    type="number"
                    min="0"
                    max={i.quantity - (i.returned_quantity || 0)}
                    step="1"
                    value={selected[i.id]?.quantity || 0}
                    disabled={kind === "void"}
                    onChange={(e) =>
                      changeItem(i.id, { quantity: e.target.value })
                    }
                  />
                </label>
                <label className="checkbox-field">
                  <input
                    type="checkbox"
                    checked={selected[i.id]?.restock ?? true}
                    disabled={kind === "void"}
                    onChange={(e) =>
                      changeItem(i.id, { restock: e.target.checked })
                    }
                  />
                  Reponer en inventario (producto vendible)
                </label>
              </div>
            ))}
            <div className="total-line">
              <span>Total a devolver</span>
              <strong>{money(totalCents / 100)}</strong>
            </div>
            {(sale.payments || []).map((p) => (
              <label className="field" key={p.method}>
                Devolver por {PAYMENT_LABELS[p.method].toLowerCase()}
                <input
                  className="input"
                  inputMode="decimal"
                  value={values[p.method] || ""}
                  onChange={(e) =>
                    setPaymentValues({ ...values, [p.method]: e.target.value })
                  }
                />
                <small>
                  Máximo pendiente: {money(p.amount - (p.refunded_amount || 0))}
                </small>
              </label>
            ))}
            <label className="field">
              Motivo de la corrección
              <input
                className="input"
                minLength={3}
                maxLength={500}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <label className="checkbox-field">
              <input type="checkbox" required />
              Confirmo la devolución del dinero por los medios indicados. El
              sistema registra el reembolso; no lo ejecuta en el banco.
            </label>
          </fieldset>
          <OperationNotice operation={op} />
          {!register && (
            <p className="notice">
              Abre tu caja desde Caja antes de continuar.
            </p>
          )}
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-outline"
              disabled={op.locked}
              onClick={() => setExpanded(false)}
            >
              Cancelar
            </button>
            <button
              className="btn btn-danger"
              disabled={op.busy || (!register && !op.pending)}
            >
              {op.busy
                ? "Registrando…"
                : op.pending
                  ? "Verificar corrección"
                  : "Confirmar corrección"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
