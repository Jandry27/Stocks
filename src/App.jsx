import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation, Navigate } from 'react-router-dom';
import { LayoutDashboard, ShoppingCart, Package, Settings, LogOut, Menu, Loader2, AlertTriangle, Clock, X } from 'lucide-react';
import Inventory from './pages/Inventory';
import POS from './pages/POS';
import Dashboard from './pages/Dashboard';
import SalesHistory from './pages/SalesHistory';
import SettingsPage from './pages/Settings';
import Login from './pages/Login';
import Toast from './components/Toast';
import { useAuthStore } from './store/authStore';
import { useUIStore } from './store/uiStore';

const Sidebar = ({ isOpen, toggleSidebar }) => {
  const location = useLocation();
  const { logout, profile, storeSettings } = useAuthStore();
  const isActive = (path) => location.pathname === path;

  return (
    <>
      {isOpen && (
        <div 
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden" 
          onClick={toggleSidebar} 
        />
      )}

      <aside 
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 lg:m-4 lg:rounded-3xl bg-white/95 backdrop-blur-xl shadow-2xl lg:shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 flex flex-col p-5 transition-transform duration-300 ease-in-out h-screen lg:h-[calc(100vh-2rem)] ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex justify-between items-center mb-8 px-2 mt-2">
          <div className="flex items-center gap-3">
            {storeSettings?.store_logo ? (
              <img src={storeSettings.store_logo} alt="Logo" className="w-8 h-8 rounded object-cover" />
            ) : (
              <div className="w-8 h-8 rounded bg-indigo-600 flex items-center justify-center text-white font-bold text-xs">
                {storeSettings?.store_name ? storeSettings.store_name.substring(0, 2).toUpperCase() : 'ST'}
              </div>
            )}
            <h2 className="text-slate-900 font-bold text-lg truncate max-w-[140px]">
              {storeSettings?.store_name || 'StockPOS'}
            </h2>
          </div>
          <button className="lg:hidden text-slate-400 hover:text-slate-900" onClick={toggleSidebar}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex flex-col gap-1 flex-1">
          {[
            { path: '/', icon: LayoutDashboard, label: 'Panel' },
            { path: '/pos', icon: ShoppingCart, label: 'Caja (POS)' },
            { path: '/inventory', icon: Package, label: 'Inventario' },
            { path: '/history', icon: Clock, label: 'Historial' },
            { path: '/settings', icon: Settings, label: 'Configuración' }
          ].map((item) => (
            <Link key={item.path} to={item.path} onClick={() => window.innerWidth < 1024 && toggleSidebar()}>
              <div
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 ${
                  isActive(item.path) 
                  ? 'bg-[var(--color-bg-alt)] text-[var(--color-text-main)] font-semibold border border-[var(--color-border)]' 
                  : 'text-[var(--color-text-muted)] hover:bg-[var(--color-bg-alt)] hover:text-[var(--color-text-main)] font-medium border border-transparent'
                }`}
              >
                <item.icon className={`w-5 h-5 ${isActive(item.path) ? 'text-[var(--color-text-main)]' : 'text-[var(--color-text-muted)]'}`} /> {item.label}
              </div>
            </Link>
          ))}
        </nav>

        <button 
          className="mt-auto w-full flex items-center justify-center gap-2 px-4 py-3 bg-[var(--color-bg-alt)] hover:bg-[var(--color-border)] text-[var(--color-text-main)] rounded-xl font-semibold transition-colors border border-[var(--color-border)]" 
          onClick={logout}
        >
          <LogOut className="w-5 h-5" /> Salir
        </button>
      </aside>
    </>
  );
};

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { session, profile, loading } = useAuthStore();

  if (loading) {
    return (
      <div className="h-screen w-full bg-slate-50 flex items-center justify-center">
        <Loader2 className="animate-spin w-8 h-8 text-indigo-600" />
      </div>
    );
  }

  if (!session) return <Navigate to="/login" replace />;
  if (allowedRoles && profile && !allowedRoles.includes(profile.role)) return <Navigate to="/" replace />;

  return children;
};

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { session, profile, storeSettings, initialize, loading, logout } = useAuthStore();
  const { showToast } = useUIStore();
  const warningShownRef = React.useRef(false);

  let daysLeft = null;
  let isExpired = false;
  const isOwner = profile?.role === 'owner';

  if (storeSettings?.subscription_end_date) {
    const end = new Date(storeSettings.subscription_end_date);
    const now = new Date();
    const diffTime = end - now;
    daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (daysLeft <= 0 || storeSettings.is_active === false) {
      isExpired = true;
    }
  }

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => {
    if (!loading && session && isOwner && daysLeft !== null && !isExpired && !warningShownRef.current) {
      if (daysLeft >= 2 && daysLeft <= 5) {
        setTimeout(() => {
          showToast(`Tu suscripción vence en ${daysLeft} días. Recuerda renovarla pronto.`, 'warning');
        }, 1000);
        warningShownRef.current = true;
      }
    }
  }, [loading, session, isOwner, daysLeft, isExpired, showToast]);

  if (loading) {
    return (
      <div className="h-screen w-full bg-slate-50 flex items-center justify-center">
        <Loader2 className="animate-spin w-8 h-8 text-indigo-600" />
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <Login />
        <Toast />
      </>
    );
  }

  if (isOwner && isExpired) {
    return (
      <div className="h-screen w-full bg-slate-50 flex flex-col items-center justify-center p-8 text-center text-slate-900">
        <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mb-6">
          <Settings className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 mb-2">Suscripción Expirada</h1>
        <p className="text-slate-500 max-w-md mx-auto mb-8">
          El periodo de tu suscripción ha finalizado o tu cuenta ha sido suspendida. Por favor, contacta a soporte para reactivar el sistema.
        </p>
        <button 
          className="bg-white border border-slate-300 shadow-sm hover:bg-slate-50 px-6 py-2 rounded-lg flex items-center gap-2 font-medium text-slate-700"
          onClick={logout}
        >
          <LogOut className="w-4 h-4" /> Cerrar Sesión
        </button>
      </div>
    );
  }

  return (
    <Router>
      {isOwner && daysLeft === 1 && (
        <div className="bg-red-500 text-white p-2 text-center text-sm font-medium flex items-center justify-center gap-2">
          <AlertTriangle className="w-4 h-4" /> URGENTE: Tu suscripción vence MAÑANA. Contacta a soporte para renovar y evitar el bloqueo.
        </div>
      )}

      <div className="flex h-screen bg-slate-50 text-slate-900 overflow-hidden font-sans bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJncmFkIiB4MT0iMCIgeTE9IjAiIHgyPSI0MCIgeTI9IjQwIiBncmFkaWVudFVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+PHN0b3Agb2Zmc2V0PSIwJSIgc3RvcC1jb2xvcj0iI2Y4ZmFmYyIgc3RvcC1vcGFjaXR5PSIxIi8+PHN0b3Agb2Zmc2V0PSIxMDAlIiBzdG9wLWNvbG9yPSIjZjFmNWY5IiBzdG9wLW9wYWNpdHk9IjEiLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIGZpbGw9InVybCgjZ3JhZCkiLz48Y2lyY2xlIGN4PSIyMCIgY3k9IjIwIiByPSIxIiBmaWxsPSIjZTE1ZDRkIi8+PC9zdmc+')] bg-repeat">
        <Sidebar isOpen={sidebarOpen} toggleSidebar={() => setSidebarOpen(false)} />
        
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative lg:my-4 lg:mr-4 bg-white/70 backdrop-blur-3xl rounded-none lg:rounded-[2rem] shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-white/50">
          {/* Mobile Header */}
          <div className="lg:hidden flex justify-between items-center px-6 py-4 bg-white/80 backdrop-blur-md border-b border-slate-100 absolute top-0 w-full z-30 shadow-sm">
            <div className="flex items-center gap-3">
              {storeSettings?.store_logo ? (
                <img src={storeSettings.store_logo} alt="Logo" className="w-8 h-8 rounded object-cover" />
              ) : (
                <div className="w-8 h-8 rounded bg-indigo-600 flex items-center justify-center text-white font-bold text-xs">
                  {storeSettings?.store_name ? storeSettings.store_name.substring(0, 2).toUpperCase() : 'ST'}
                </div>
              )}
              <h2 className="text-slate-900 font-bold text-lg truncate max-w-[150px]">
                {storeSettings?.store_name || 'StockPOS'}
              </h2>
            </div>
            <button className="text-slate-500 hover:text-slate-900" onClick={() => setSidebarOpen(true)}>
              <Menu className="w-6 h-6" />
            </button>
          </div>

          <div className="flex-1 h-full pt-[60px] lg:pt-0 overflow-y-auto">
            <Routes>
              <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
              <Route path="/pos" element={<ProtectedRoute><POS /></ProtectedRoute>} />
              <Route path="/inventory" element={<ProtectedRoute><Inventory /></ProtectedRoute>} />
              <Route path="/history" element={<ProtectedRoute><SalesHistory /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </main>
      </div>
      <Toast />
    </Router>
  );
}

export default App;
