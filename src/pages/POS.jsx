import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ScanBarcode,
  Search,
  Plus,
  Minus,
  Trash2,
  Pause,
  ArrowUpRight,
  ReceiptText,
} from "lucide-react";
import { useSalesStore } from "../store/salesStore";
import { useCashRegisterStore } from "../store/cashRegisterStore";
import { useUIStore } from "../store/uiStore";
import { money, errorMessage } from "../lib/domain";
import Scanner from "../components/Scanner";
import CheckoutModal from "../components/CheckoutModal";
export default function POS() {
  const sales = useSalesStore(),
    register = useCashRegisterStore(),
    toast = useUIStore((s) => s.showToast);
  const [term, setTerm] = useState(""),
    [matches, setMatches] = useState([]),
    [scanner, setScanner] = useState(false),
    [checkout, setCheckout] = useState(false),
    [searching, setSearching] = useState(false),
    [searchError, setSearchError] = useState("");
  const active = useRef(true),
    query = useRef(0);
  const checkRegister = register.checkCurrentRegister;
  useEffect(() => {
    active.current = true;
    void checkRegister();
    return () => {
      active.current = false;
    };
  }, [checkRegister]);
  const locked = sales.processing || Boolean(sales.pending);
  function add(product) {
    const result = sales.addToCart(product);
    if (result.error) toast(result.error, "error");
    else toast(`${product.name} agregado`);
    return { ...result, message: `${product.name} · ${money(product.price)}` };
  }
  async function search(value, exact = false) {
    if (!value.trim()) return { error: "Escribe un nombre o código." };
    const ticket = ++query.current;
    setSearching(true);
    setSearchError("");
    try {
      const products = await sales.searchProducts(value, exact);
      if (!active.current || ticket !== query.current)
        return { error: "Búsqueda reemplazada." };
      if (!products.length) {
        setMatches([]);
        setSearchError("Producto no encontrado. Regístralo desde Inventario.");
        return { error: "Producto no registrado." };
      }
      if (
        exact ||
        (products.length === 1 && products[0].barcode === value.trim())
      ) {
        setTerm("");
        setMatches([]);
        return add(products[0]);
      }
      setMatches(products);
      return { success: true };
    } catch (e) {
      const error = errorMessage(e);
      if (active.current) {
        setSearchError(error);
        toast(error, "error");
      }
      return { error };
    } finally {
      if (active.current && ticket === query.current) setSearching(false);
    }
  }
  function quantity(id, value) {
    const result = sales.updateQuantity(id, value);
    if (result?.error) toast(result.error, "error");
  }
  return (
    <div className="page pos-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Mostrador / Ventas</p>
          <h1>
            Punto de venta<span className="heading-dot">.</span>
          </h1>
          <p>Todo listo para tu próximo cliente.</p>
        </div>
        <Link
          className={`status-pill ${register.currentRegister ? "is-open" : ""}`}
          to="/cash"
        >
          {register.currentRegister ? "Caja abierta" : "Abrir caja"}
        </Link>
      </header>
      {register.error && (
        <p role="alert" className="error-message">
          {register.error}{" "}
          <button onClick={register.checkCurrentRegister}>Reintentar</button>
        </p>
      )}
      {sales.pending && (
        <div className="notice">
          Tienes una venta pendiente.{" "}
          <button onClick={() => setCheckout(true)}>Verificar ahora</button>
        </div>
      )}
      <div className="pos-grid">
        <section className="surface catalog-panel">
          <div className="section-heading">
            <span className="section-index">01</span>
            <h2>Agregar productos</h2>
          </div>
          <button
            className="scan-action"
            disabled={locked}
            onClick={() => setScanner(true)}
          >
            <span className="scan-target">
              <ScanBarcode size={38} strokeWidth={1.4} aria-hidden="true" />
            </span>
            <span className="scan-copy">
              Escanear con la cámara
              <small>Apunta al código de barras del producto</small>
            </span>
            <ArrowUpRight size={20} className="scan-arrow" aria-hidden="true" />
          </button>
          <form
            className="search-form"
            onSubmit={(e) => {
              e.preventDefault();
              void search(term);
            }}
          >
            <label className="sr-only" htmlFor="product-search">
              Nombre o código del producto
            </label>
            <input
              id="product-search"
              className="input"
              placeholder="Buscar por nombre o código"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              disabled={locked}
            />
            <button
              className="icon-button"
              aria-label="Buscar"
              disabled={searching || locked || !term.trim()}
            >
              <Search />
            </button>
          </form>
          {searchError && (
            <p role="alert" className="error-message">
              {searchError}
            </p>
          )}
          {searching ? (
            <p aria-live="polite">Buscando…</p>
          ) : matches.length ? (
            <div className="product-results">
              {matches.map((p) => (
                <button
                  key={p.id}
                  disabled={locked || p.stock < 1}
                  onClick={() => add(p)}
                >
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      {p.stock} disponibles · {p.barcode}
                    </small>
                  </span>
                  <b>{money(p.price)}</b>
                  <Plus size={18} />
                </button>
              ))}
            </div>
          ) : (
            <div
              className={`empty-state catalog-empty ${sales.cart.length ? "has-cart" : ""}`}
            >
              <div className="catalog-guide" aria-hidden="true">
                <span>
                  01
                  <i />
                </span>
                <span>
                  02
                  <i />
                </span>
                <span>
                  03
                  <i />
                </span>
              </div>
              <h3>Escanea. Revisa. Cobra.</h3>
              <p>
                Agrega productos para empezar la venta. También puedes conectar
                un lector de códigos.
              </p>
            </div>
          )}
          {sales.heldCarts.length > 0 && (
            <section className="held-sales">
              <h3>Ventas en espera</h3>
              {sales.heldCarts.map((held, i) => (
                <button
                  key={held.id}
                  className="btn btn-outline"
                  disabled={locked}
                  onClick={() => sales.restoreCart(i)}
                >
                  {held.note} · {held.cart.length} productos
                </button>
              ))}
            </section>
          )}
        </section>
        <section className="surface basket">
          <header>
            <h2>
              <ReceiptText size={18} strokeWidth={1.6} aria-hidden="true" />{" "}
              Venta actual{" "}
              <span className="count-badge">{sales.getCartItemsCount()}</span>
            </h2>
            <button
              className="icon-button"
              title="Dejar en espera"
              aria-label="Dejar venta en espera"
              disabled={locked || !sales.cart.length}
              onClick={() => sales.holdCurrentCart()}
            >
              <Pause size={18} />
            </button>
          </header>
          <div className="basket-items">
            {sales.cart.length ? (
              sales.cart.map((item) => (
                <article className="basket-item" key={item.product_id}>
                  <div>
                    <strong>{item.product_name}</strong>
                    <small>{money(item.unit_price)} por unidad</small>
                  </div>
                  <button
                    className="icon-button"
                    aria-label={`Quitar ${item.product_name}`}
                    disabled={locked}
                    onClick={() => quantity(item.product_id, 0)}
                  >
                    <Trash2 size={16} />
                  </button>
                  <div className="quantity">
                    <button
                      aria-label={`Restar ${item.product_name}`}
                      disabled={locked}
                      onClick={() =>
                        quantity(item.product_id, item.quantity - 1)
                      }
                    >
                      <Minus size={16} />
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      aria-label={`Sumar ${item.product_name}`}
                      disabled={locked || item.quantity >= item.max_stock}
                      onClick={() =>
                        quantity(item.product_id, item.quantity + 1)
                      }
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                  <b>{money(item.subtotal)}</b>
                </article>
              ))
            ) : (
              <div className="empty-state basket-empty">
                <ReceiptText size={32} strokeWidth={1.2} aria-hidden="true" />
                <h3>Una nueva venta</h3>
                <p>Los productos que agregues aparecerán aquí.</p>
              </div>
            )}
          </div>
          <footer>
            <div className="total-line">
              <span>Total a cobrar</span>
              <strong>{money(sales.getCartTotal())}</strong>
            </div>
            <button
              className="btn btn-primary full"
              disabled={
                !sales.cart.length ||
                (!register.currentRegister && !sales.pending) ||
                sales.processing
              }
              onClick={() => setCheckout(true)}
            >
              {sales.pending ? "Verificar venta" : "Cobrar venta"}
            </button>
            {!register.currentRegister && !sales.pending && (
              <p className="muted">Abre tu caja para registrar ventas.</p>
            )}
          </footer>
        </section>
      </div>
      {sales.cart.length > 0 && !checkout && (
        <div className="mobile-checkout">
          <div>
            <small>{sales.getCartItemsCount()} unidades</small>
            <strong>{money(sales.getCartTotal())}</strong>
          </div>
          <button
            className="btn btn-primary"
            disabled={
              (!register.currentRegister && !sales.pending) || sales.processing
            }
            onClick={() => setCheckout(true)}
          >
            {sales.pending ? "Verificar venta" : "Cobrar venta"}
          </button>
        </div>
      )}
      {scanner && (
        <Scanner
          continuous
          onScan={(code) => search(code, true)}
          onClose={() => setScanner(false)}
        />
      )}
      {checkout && (
        <CheckoutModal
          total={sales.getCartTotal()}
          itemsCount={sales.getCartItemsCount()}
          processing={sales.processing}
          pending={sales.pending}
          onConfirm={sales.completeSale}
          onClose={() => setCheckout(false)}
        />
      )}
    </div>
  );
}
