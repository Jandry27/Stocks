import { useEffect, useState, lazy, Suspense } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Navigate,
} from "react-router-dom";
import {
  LayoutDashboard,
  ScanBarcode,
  Package,
  History,
  Settings,
  LogOut,
  Wallet,
  ShoppingBasket,
  UserRound,
} from "lucide-react";
import { useAuthStore } from "./store/authStore";
import { useSalesStore } from "./store/salesStore";
import { useUIStore } from "./store/uiStore";
import { MANAGEMENT_ROLES } from "./lib/domain";
const POS = lazy(() => import("./pages/POS"));
const Inventory = lazy(() => import("./pages/Inventory"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const SalesHistory = lazy(() => import("./pages/SalesHistory"));
const SettingsPage = lazy(() => import("./pages/Settings"));
const Purchases = lazy(() => import("./pages/Purchases"));
const Account = lazy(() => import("./pages/Account"));
const CashRegister = lazy(() => import("./pages/CashRegister"));
import Login from "./pages/Login";
import Toast from "./components/Toast";
import BrandMark from "./components/BrandMark";
const links = [
  ["/pos", "Vender", ScanBarcode, false],
  ["/cash", "Caja", Wallet, false],
  ["/", "Resumen", LayoutDashboard, true],
  ["/inventory", "Inventario", Package, true],
  ["/purchases", "Compras", ShoppingBasket, true],
  ["/history", "Ventas", History, false],
  ["/settings", "Mi tienda", Settings, true],
];
function Manager({ children }) {
  return MANAGEMENT_ROLES.includes(useAuthStore((s) => s.profile?.role)) ? (
    children
  ) : (
    <Navigate to="/pos" replace />
  );
}
export default function App() {
  const auth = useAuthStore(),
    toast = useUIStore((s) => s.showToast),
    [online, setOnline] = useState(navigator.onLine);
  const initialize = auth.initialize;
  useEffect(() => initialize(), [initialize]);
  useEffect(() => {
    if (auth.profile) {
      try {
        useSalesStore.getState().restorePending();
      } catch (e) {
        toast(e.message, "error");
      }
    }
  }, [auth.profile, toast]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  async function logout() {
    try {
      await auth.logout();
    } catch {
      toast("No se pudo cerrar la sesión. Reintenta.", "error");
    }
  }
  if (auth.loading)
    return (
      <div className="app-loading" role="status">
        Preparando tu tienda…
      </div>
    );
  if (auth.error)
    return (
      <div className="app-loading">
        <h1>No pudimos abrir la tienda</h1>
        <p role="alert">{auth.error}</p>
        <button
          className="btn btn-primary"
          onClick={() => window.location.reload()}
        >
          Reintentar
        </button>
        {auth.session && (
          <button className="btn btn-outline" onClick={logout}>
            Cerrar sesión
          </button>
        )}
      </div>
    );
  if (!auth.session)
    return (
      <>
        <Login />
        <Toast />
      </>
    );
  const manager = MANAGEMENT_ROLES.includes(auth.profile?.role);
  return (
    <BrowserRouter>
      <div className="app-shell">
        <a className="skip-link" href="#contenido">
          Ir al contenido
        </a>
        <header className="app-header">
          <div className="brand">
            <span className="brand-symbol">
              {auth.storeSettings?.store_logo ? (
                <img
                  src={auth.storeSettings.store_logo}
                  alt=""
                  className="store-logo"
                />
              ) : (
                <BrandMark />
              )}
            </span>
            <div>
              <strong>{auth.storeSettings?.store_name || "StockPOS"}</strong>
              <small>StockPOS / Mostrador</small>
            </div>
          </div>
          <nav aria-label="Navegación principal">
            {links
              .filter((link) => !link[3] || manager)
              .map(([path, label, Icon]) => (
                <NavLink key={path} to={path} end>
                  <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
          </nav>
          <NavLink className="logout" to="/account" aria-label="Mi cuenta">
            <UserRound size={18} />
            <span>Mi cuenta</span>
          </NavLink>
          <button
            className="logout"
            onClick={logout}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
          >
            <LogOut size={18} />
            <span>Salir</span>
          </button>
        </header>
        <main className="app-main" id="contenido" tabIndex={-1}>
          {!online && (
            <div className="offline-banner" role="alert">
              Sin conexión. Las ventas necesitan confirmación del servidor; no
              cierres una venta pendiente.
            </div>
          )}
          <Suspense
            fallback={
              <div className="app-loading" role="status">
                Cargando pantalla…
              </div>
            }
          >
            <Routes>
              <Route path="/pos" element={<POS />} />
              <Route path="/cash" element={<CashRegister />} />
              <Route
                path="/"
                element={
                  <Manager>
                    <Dashboard />
                  </Manager>
                }
              />
              <Route
                path="/inventory"
                element={
                  <Manager>
                    <Inventory />
                  </Manager>
                }
              />
              <Route path="/account" element={<Account />} />
              <Route
                path="/purchases"
                element={
                  <Manager>
                    <Purchases />
                  </Manager>
                }
              />
              <Route path="/history" element={<SalesHistory />} />
              <Route
                path="/settings"
                element={
                  <Manager>
                    <SettingsPage key={auth.storeSettings?.id} />
                  </Manager>
                }
              />
              <Route path="*" element={<Navigate to="/pos" replace />} />
            </Routes>
          </Suspense>
        </main>
      </div>
      <Toast />
    </BrowserRouter>
  );
}
