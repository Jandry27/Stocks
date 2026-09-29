import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useInventoryStore } from "../store/inventoryStore";
import { useCashRegisterStore } from "../store/cashRegisterStore";
import {
  businessDate,
  dayRange,
  cents,
  integer,
  money,
  parseAmount,
  errorMessage,
} from "../lib/domain";
import { useRecordedOperation } from "../hooks/useRecordedOperation";
import OperationNotice from "../components/OperationNotice";
import Modal from "../components/Modal";
function SupplierForm({ onSaved }) {
  const [name, setName] = useState(""),
    [contact, setContact] = useState(""),
    [id, setId] = useState(() => crypto.randomUUID()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { data, error } = await supabase.rpc("save_supplier", {
        p_id: id,
        p_name: name,
        p_contact: contact,
      });
      if (error) throw error;
      onSaved(data);
      setName("");
      setContact("");
      setId(crypto.randomUUID());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <label className="field">
          Nombre del proveedor
          <input
            className="input"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="field">
          Contacto del proveedor
          <input
            className="input"
            maxLength={250}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="Teléfono, correo o persona de contacto"
          />
        </label>
        <button className="btn btn-secondary">
          {busy ? "Guardando…" : "Guardar proveedor"}
        </button>
      </fieldset>
      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
    </form>
  );
}
export default function Purchases() {
  const inventory = useInventoryStore(),
    register = useCashRegisterStore((s) => s.currentRegister),
    checkRegister = useCashRegisterStore((s) => s.checkCurrentRegister);
  const op = useRecordedOperation("purchase");
  const [suppliers, setSuppliers] = useState([]),
    [supplier, setSupplier] = useState(""),
    [reference, setReference] = useState(""),
    [source, setSource] = useState("external"),
    [lines, setLines] = useState([
      {
        key: crypto.randomUUID(),
        product_id: "",
        quantity: "1",
        unit_cost: "",
      },
    ]),
    [history, setHistory] = useState([]),
    [page, setPage] = useState(0),
    [revision, setRevision] = useState(0),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [tab, setTab] = useState("purchase"),
    [selected, setSelected] = useState(null),
    [detail, setDetail] = useState(null),
    [detailError, setDetailError] = useState("");
  const [date, setDate] = useState(businessDate()),
    [summary, setSummary] = useState(null),
    [costProduct, setCostProduct] = useState(""),
    [cost, setCost] = useState(""),
    [costReason, setCostReason] = useState(""),
    [costMessage, setCostMessage] = useState("");
  const costOp = useRecordedOperation("cost");
  const fetchProducts = inventory.fetchProducts;
  useEffect(() => {
    void fetchProducts();
    void checkRegister();
  }, [fetchProducts, checkRegister, revision]);
  useEffect(() => {
    let alive = true;
    Promise.all([
      supabase
        .from("suppliers")
        .select("*")
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("purchases")
        .select("*,suppliers(name)")
        .order("created_at", { ascending: false })
        .order("id")
        .range(page * 20, page * 20 + 19),
      supabase.rpc("cost_summary", {
        p_start: dayRange(date).start,
        p_end: dayRange(date).end,
      }),
    ])
      .then((results) => {
        if (!alive) return;
        const fail = results.find((r) => r.error);
        if (fail) {
          setError(errorMessage(fail.error));
          return;
        }
        setError("");
        setSuppliers(results[0].data);
        setHistory(results[1].data);
        setSummary(results[2].data);
      })
      .catch(() => {
        if (alive) setError("No se pudieron cargar las compras.");
      });
    return () => {
      alive = false;
    };
  }, [revision, page, date]);
  useEffect(() => {
    if (!selected) return;
    let alive = true;
    supabase
      .from("purchase_items")
      .select("*,products(name)")
      .eq("purchase_id", selected.id)
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) setDetailError(errorMessage(error));
        else setDetail(data);
      });
    return () => {
      alive = false;
    };
  }, [selected]);
  function change(key, values) {
    setLines((rows) =>
      rows.map((row) => (row.key === key ? { ...row, ...values } : row)),
    );
  }
  const total = lines.reduce(
    (sum, row) =>
      sum + (parseAmount(row.unit_cost) || 0) * (Number(row.quantity) || 0),
    0,
  );
  async function submit(e) {
    e.preventDefault();
    setMessage("");
    try {
      const args = op.pending
        ? undefined
        : {
            p_supplier_id: supplier,
            p_reference: reference,
            p_payment_source: source,
            p_register_id: source === "register" ? register?.id : null,
            p_items: lines.map((row) => ({
              product_id: Number(row.product_id),
              quantity: integer(row.quantity, 1),
              unit_cost: cents(row.unit_cost) / 100,
            })),
          };
      const result = await op.run("receive_purchase", args);
      if (result) {
        setMessage(
          `Compra registrada por ${money(result.total)}. El inventario y los costos se actualizaron.`,
        );
        setReference("");
        setLines([
          {
            key: crypto.randomUUID(),
            product_id: "",
            quantity: "1",
            unit_cost: "",
          },
        ]);
        setRevision((v) => v + 1);
        setPage(0);
      }
    } catch (e) {
      op.setError(e.message);
    }
  }
  async function saveCost(e) {
    e.preventDefault();
    setCostMessage("");
    try {
      const args = costOp.pending
        ? undefined
        : {
            p_product_id: Number(costProduct),
            p_cost: cents(cost) / 100,
            p_reason: costReason,
          };
      const result = await costOp.run("set_product_cost", args);
      if (result) {
        setCostMessage(
          "Costo actualizado. Las ventas anteriores conservan su costo histórico.",
        );
        setCost("");
        setCostReason("");
        setRevision((v) => v + 1);
      }
    } catch (e) {
      costOp.setError(e.message);
    }
  }
  return (
    <div className="page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Tu negocio / Abastecimiento</p>
          <h1>Compras y costos</h1>
          <p>Recibe mercadería, registra proveedores y conoce tu margen.</p>
        </div>
      </header>
      <div className="tab-bar" role="group" aria-label="Secciones de compras">
        {[
          ["purchase", "Recibir compra"],
          ["suppliers", "Proveedores"],
          ["costs", "Costos y margen"],
          ["history", "Historial de compras"],
        ].map(([key, label]) => (
          <button
            className={`btn ${tab === key ? "btn-primary" : "btn-outline"}`}
            aria-pressed={tab === key}
            key={key}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="error-message">
          {error}
          <button onClick={() => setRevision((v) => v + 1)}>Reintentar</button>
        </p>
      )}
      {message && (
        <p role="status" className="success-message">
          {message}
        </p>
      )}
      {inventory.error && <p className="error-message">{inventory.error}</p>}
      {tab === "purchase" && (
        <form className="surface" onSubmit={submit}>
          <h2>Compra recibida</h2>
          <fieldset disabled={op.locked}>
            <div className="form-grid">
              <label className="field">
                Proveedor
                <select
                  className="input"
                  value={supplier}
                  required
                  onChange={(e) => setSupplier(e.target.value)}
                >
                  <option value="">Selecciona un proveedor</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Factura o referencia de compra
                <input
                  className="input"
                  maxLength={120}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Opcional"
                />
              </label>
            </div>
            {!suppliers.length && (
              <p className="notice">
                Primero registra un proveedor en la pestaña Proveedores.
              </p>
            )}
            {lines.map((row, index) => (
              <div className="purchase-line" key={row.key}>
                <label className="field">
                  Producto {index + 1}
                  <select
                    className="input"
                    required
                    value={row.product_id}
                    onChange={(e) =>
                      change(row.key, { product_id: e.target.value })
                    }
                  >
                    <option value="">Selecciona un producto</option>
                    {inventory.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.barcode}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Cantidad
                  <input
                    className="input"
                    type="number"
                    min="1"
                    max="1000000"
                    step="1"
                    required
                    value={row.quantity}
                    onChange={(e) =>
                      change(row.key, { quantity: e.target.value })
                    }
                  />
                </label>
                <label className="field">
                  Costo por unidad
                  <input
                    className="input"
                    inputMode="decimal"
                    placeholder="0,00"
                    required
                    value={row.unit_cost}
                    onChange={(e) =>
                      change(row.key, { unit_cost: e.target.value })
                    }
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={lines.length === 1}
                  aria-label={`Quitar producto ${index + 1}`}
                  onClick={() =>
                    setLines((rows) => rows.filter((r) => r.key !== row.key))
                  }
                >
                  Quitar
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn btn-outline"
              disabled={lines.length >= 100}
              onClick={() =>
                setLines((rows) => [
                  ...rows,
                  {
                    key: crypto.randomUUID(),
                    product_id: "",
                    quantity: "1",
                    unit_cost: "",
                  },
                ])
              }
            >
              Agregar otro producto
            </button>
            <label className="field purchase-payment">
              Origen del pago
              <select
                className="input"
                value={source}
                onChange={(e) => setSource(e.target.value)}
              >
                <option value="external">Fuera de esta caja</option>
                <option value="register">Efectivo de mi caja abierta</option>
              </select>
            </label>
            <p className="muted">
              Elige la caja solo si el dinero salió físicamente de ella. Esta
              pantalla registra mercadería recibida; no gestiona deudas al
              proveedor.
            </p>
            <div className="total-line">
              <span>Total de compra</span>
              <strong>{money(total)}</strong>
            </div>
          </fieldset>
          <OperationNotice operation={op} />
          <button className="btn btn-primary" disabled={op.busy}>
            {op.busy
              ? "Registrando…"
              : op.pending
                ? "Verificar compra"
                : "Confirmar recepción de compra"}
          </button>
        </form>
      )}
      {tab === "suppliers" && (
        <div className="overview-grid">
          <section className="surface">
            <h2>Nuevo proveedor</h2>
            <SupplierForm
              onSaved={(s) => {
                setSupplier(s.id);
                setRevision((v) => v + 1);
                setMessage("Proveedor guardado.");
              }}
            />
          </section>
          <section className="surface">
            <h2>Proveedores registrados</h2>
            {suppliers.map((s) => (
              <div className="list-row" key={s.id}>
                <div>
                  <strong>{s.name}</strong>
                  <small>{s.contact || "Sin contacto registrado"}</small>
                </div>
              </div>
            ))}
            {!suppliers.length && (
              <p className="muted">Aún no hay proveedores.</p>
            )}
          </section>
        </div>
      )}
      {tab === "costs" && (
        <>
          <section className="surface">
            <label className="field">
              Fecha del margen
              <input
                className="input"
                type="date"
                required
                value={date}
                onChange={(e) => {
                  if (e.target.value) {
                    setDate(e.target.value);
                    setSummary(null);
                  }
                }}
              />
            </label>
            <div className="metric-grid">
              {[
                ["Margen bruto estimado", summary?.gross_margin],
                ["Costo de lo vendido con costo conocido", summary?.cost],
                ["Inventario valorado", summary?.inventory_value],
              ].map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{value == null ? "—" : money(value)}</strong>
                </div>
              ))}
            </div>
            <p className="muted">
              Margen de las ventas de esa fecha, descontando sus devoluciones
              registradas. No es utilidad neta: no incluye gastos generales.
            </p>
            {summary && (
              <p className="notice">
                {summary.unknown_units} unidades vendidas sin costo histórico ·{" "}
                {summary.unvalued_products} productos con existencias sin
                valorar. No se estiman sus ganancias.
              </p>
            )}
          </section>
          <section className="surface">
            <h2>Asignar o corregir costo del inventario actual</h2>
            <form onSubmit={saveCost}>
              <fieldset disabled={costOp.locked}>
                <label className="field">
                  Producto para costo
                  <select
                    className="input"
                    required
                    value={costProduct}
                    onChange={(e) => setCostProduct(e.target.value)}
                  >
                    <option value="">Selecciona un producto</option>
                    {inventory.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ·{" "}
                        {p.unit_cost == null ? "Sin costo" : money(p.unit_cost)}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="form-grid">
                  <label className="field">
                    Costo unitario actual
                    <input
                      className="input"
                      inputMode="decimal"
                      required
                      value={cost}
                      onChange={(e) => setCost(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    Motivo del costo
                    <input
                      className="input"
                      required
                      minLength={3}
                      maxLength={500}
                      value={costReason}
                      onChange={(e) => setCostReason(e.target.value)}
                    />
                  </label>
                </div>
              </fieldset>
              <OperationNotice operation={costOp} />
              {costMessage && (
                <p role="status" className="success-message">
                  {costMessage}
                </p>
              )}
              <button className="btn btn-primary" disabled={costOp.busy}>
                {costOp.busy
                  ? "Guardando…"
                  : costOp.pending
                    ? "Verificar costo"
                    : "Guardar costo"}
              </button>
            </form>
            <p className="muted">
              Las compras posteriores calculan un promedio ponderado. Las
              correcciones quedan registradas y no cambian el margen de ventas
              pasadas.
            </p>
          </section>
        </>
      )}
      {tab === "history" && (
        <section className="surface">
          <h2>Compras registradas</h2>
          {history.map((p) => (
            <button
              className="sale-row"
              key={p.id}
              onClick={() => {
                setDetail(null);
                setDetailError("");
                setSelected(p);
              }}
            >
              <span>
                <strong>{p.suppliers?.name}</strong>
                <small>
                  {new Date(p.created_at).toLocaleString("es-EC", {
                    timeZone: "America/Guayaquil",
                  })}{" "}
                  · {p.reference || "Sin referencia"}
                </small>
              </span>
              <b>{money(p.total)} →</b>
            </button>
          ))}
          {!history.length && (
            <p className="muted">Sin compras en esta página.</p>
          )}
          <div className="pagination">
            <button
              className="btn btn-outline"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              Anterior
            </button>
            <span>Página {page + 1}</span>
            <button
              className="btn btn-outline"
              disabled={history.length < 20}
              onClick={() => setPage((p) => p + 1)}
            >
              Siguiente
            </button>
          </div>
        </section>
      )}
      {selected && (
        <Modal title="Detalle de compra" onClose={() => setSelected(null)}>
          <h3>{selected.suppliers?.name}</h3>
          <p>
            {selected.reference || "Sin referencia"} ·{" "}
            {selected.payment_source === "register"
              ? "Pagada desde caja"
              : "Pago fuera de esta caja"}
          </p>
          {detailError ? (
            <p className="error-message">{detailError}</p>
          ) : detail ? (
            detail.map((i) => (
              <div className="list-row" key={i.product_id}>
                <span>
                  {i.products?.name}
                  <small>
                    {i.quantity} × {money(i.unit_cost)}
                  </small>
                </span>
                <b>{money(i.subtotal)}</b>
              </div>
            ))
          ) : (
            <p>Cargando compra…</p>
          )}
          <div className="total-line">
            <span>Total</span>
            <strong>{money(selected.total)}</strong>
          </div>
        </Modal>
      )}
    </div>
  );
}
