import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useInventoryStore } from '../store/inventoryStore';
import { 
  TrendingUp, 
  DollarSign, 
  Package, 
  AlertTriangle, 
  BarChart2, 
  Clock, 
  CheckCircle2,
  Banknote,
  CreditCard,
  Smartphone,
  ShoppingCart
} from 'lucide-react';

function getEcuadorTodayStart() {
  const now = new Date();
  const ecuadorDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(now);
  return new Date(`${ecuadorDate}T00:00:00-05:00`);
}

export default function Dashboard() {
  const { products, fetchProducts } = useInventoryStore();
  const [stats, setStats] = useState({
    todaySales: 0, todayTotal: 0,
    weekTotal: 0, monthTotal: 0,
    lowStockCount: 0,
    topProducts: [],
    recentSales: []
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchProducts();
    loadStats();
  }, []);

  const loadStats = async () => {
    setLoading(true);
    try {
      const todayStart = getEcuadorTodayStart();

      // Inicio de semana (lunes) en Ecuador
      const now = new Date();
      const dayOfWeek = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Guayaquil', weekday: 'short' }).format(now);
      const weekStart = new Date(todayStart);
      const daysMap = { Sun: 6, Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5 };
      weekStart.setDate(weekStart.getDate() - (daysMap[dayOfWeek] || 0));

      // Inicio del mes en Ecuador
      const ecuadorDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit' }).format(now);
      const monthStart = new Date(`${ecuadorDate}-01T00:00:00-05:00`);

      // Ventas de hoy
      const { data: todaySalesData } = await supabase
        .from('sales')
        .select('total, payment_method, created_at')
        .gte('created_at', todayStart.toISOString());

      // Ventas de la semana
      const { data: weekSalesData } = await supabase
        .from('sales')
        .select('total')
        .gte('created_at', weekStart.toISOString());

      // Ventas del mes
      const { data: monthSalesData } = await supabase
        .from('sales')
        .select('total')
        .gte('created_at', monthStart.toISOString());

      // Top productos más vendidos (últimos 30 días)
      const { data: topItemsData } = await supabase
        .from('sale_items')
        .select('product_name, quantity, subtotal')
        .gte('created_at', monthStart.toISOString());

      // Últimas 5 ventas
      const { data: recentData } = await supabase
        .from('sales')
        .select('id, total, items_count, payment_method, created_at')
        .order('created_at', { ascending: false })
        .limit(5);

      // Calcular top productos agrupando
      const productMap = {};
      (topItemsData || []).forEach(item => {
        if (!productMap[item.product_name]) {
          productMap[item.product_name] = { name: item.product_name, qty: 0, total: 0 };
        }
        productMap[item.product_name].qty += item.quantity;
        productMap[item.product_name].total += parseFloat(item.subtotal);
      });
      const topProducts = Object.values(productMap)
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 5);

      setStats({
        todaySales: todaySalesData?.length || 0,
        todayTotal: (todaySalesData || []).reduce((s, r) => s + parseFloat(r.total), 0),
        weekTotal: (weekSalesData || []).reduce((s, r) => s + parseFloat(r.total), 0),
        monthTotal: (monthSalesData || []).reduce((s, r) => s + parseFloat(r.total), 0),
        topProducts,
        recentSales: recentData || []
      });
    } catch (e) {
      console.error('Error loading dashboard stats:', e);
    }
    setLoading(false);
  };

  const lowStockProducts = products.filter(p => p.stock <= (p.min_stock || 5));
  const totalProducts = products.length;

  const statCards = [
    { label: 'Ventas Hoy', value: stats.todaySales, unit: 'ventas', icon: ShoppingCart, color: 'var(--color-text-main)', bg: 'var(--color-bg-alt)' },
    { label: 'Ingresos Hoy', value: `$${stats.todayTotal.toFixed(2)}`, unit: '', icon: DollarSign, color: 'var(--color-text-main)', bg: 'var(--color-bg-alt)' },
    { label: 'Esta Semana', value: `$${stats.weekTotal.toFixed(2)}`, unit: '', icon: TrendingUp, color: 'var(--color-text-main)', bg: 'var(--color-bg-alt)' },
    { label: 'Este Mes', value: `$${stats.monthTotal.toFixed(2)}`, unit: '', icon: BarChart2, color: 'var(--color-text-main)', bg: 'var(--color-bg-alt)' },
    { label: 'Total Productos', value: totalProducts, unit: 'productos', icon: Package, color: 'var(--color-text-main)', bg: 'var(--color-bg-alt)' },
    { label: 'Stock Bajo', value: lowStockProducts.length, unit: 'alertas', icon: AlertTriangle, color: 'var(--color-red-text)', bg: 'var(--color-red-bg)' },
  ];

  return (
    <div className="dashboard-page">
      <div className="dashboard-header">
        <h1>Panel General</h1>
        <p style={{ color: 'var(--color-text-muted)', margin: 0 }}>
          {new Intl.DateTimeFormat('es-EC', {
            timeZone: 'America/Guayaquil',
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
          }).format(new Date())}
        </p>
      </div>

      {/* Tarjetas de estadísticas */}
      <div className="dashboard-stats-grid">
        {statCards.map((card, i) => {
          const Icon = card.icon;
          return (
            <div key={i} className="dashboard-stat-card">
              <div className="dashboard-stat-icon" style={{ backgroundColor: card.bg, color: card.color }}>
                <Icon size={22} />
              </div>
              <div>
                <div className="dashboard-stat-label">{card.label}</div>
                <div className="dashboard-stat-value" style={{ color: card.color }}>
                  {loading ? '—' : card.value}
                </div>
                {card.unit && <div className="dashboard-stat-unit">{card.unit}</div>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="dashboard-grid-2">
        {/* Top Productos del Mes */}
        <div className="dashboard-card">
          <h3 className="dashboard-card-title">
            <TrendingUp size={18} /> Top Productos del Mes
          </h3>
          {loading ? (
            <div className="dashboard-empty">Cargando...</div>
          ) : stats.topProducts.length === 0 ? (
            <div className="dashboard-empty">No hay ventas este mes.</div>
          ) : (
            <div className="dashboard-top-list">
              {stats.topProducts.map((p, i) => (
                <div key={i} className="dashboard-top-item">
                  <div className="dashboard-rank">#{i + 1}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="dashboard-top-name">{p.name}</div>
                    <div className="dashboard-top-bar-wrap">
                      <div
                        className="dashboard-top-bar"
                        style={{
                          width: `${Math.round((p.qty / stats.topProducts[0].qty) * 100)}%`
                        }}
                      ></div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div className="dashboard-top-qty">{p.qty} uds.</div>
                    <div className="dashboard-top-total">${p.total.toFixed(2)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Alertas de Stock Bajo */}
        <div className="dashboard-card animate-entry" style={{ animationDelay: '150ms' }}>
          <h3 className="dashboard-card-title">
            <AlertTriangle size={18} style={{ color: 'var(--color-text-muted)' }} /> Alertas de Stock Bajo
          </h3>
          {lowStockProducts.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-text-muted)' }}>
              <CheckCircle2 size={32} style={{ margin: '0 auto 1rem', color: '#10B981', opacity: 0.8 }} />
              <p>Todo el inventario está en orden.</p>
            </div>
          ) : (
            <div className="dashboard-alert-list">
              {lowStockProducts.slice(0, 8).map(p => (
                <div key={p.id} className="dashboard-alert-item">
                  <div style={{ minWidth: 0 }}>
                    <div className="dashboard-alert-name">{p.name}</div>
                    <div className="dashboard-alert-cat">{p.category}</div>
                  </div>
                  <div className={`dashboard-stock-badge ${p.stock === 0 ? 'empty' : 'low'}`}>
                    {p.stock === 0 ? 'Sin stock' : `${p.stock} uds.`}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Últimas Ventas */}
      <div className="dashboard-card">
        <h3 className="dashboard-card-title">
          <Clock size={18} /> Últimas Ventas
        </h3>
        {loading ? (
          <div className="dashboard-empty">Cargando...</div>
        ) : stats.recentSales.length === 0 ? (
          <div className="dashboard-empty">No hay ventas registradas.</div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="dashboard-recent-table">
              <div className="dashboard-table-header">
                <span>Hora</span>
                <span>Items</span>
                <span>Método</span>
                <span style={{ textAlign: 'right' }}>Total</span>
              </div>
              {stats.recentSales.map(sale => (
                <div key={sale.id} className="dashboard-table-row">
                  <span style={{ color: 'var(--color-text-muted)' }}>
                    {new Intl.DateTimeFormat('es-EC', {
                      timeZone: 'America/Guayaquil',
                      hour: '2-digit', minute: '2-digit'
                    }).format(new Date(sale.created_at))}
                  </span>
                  <span>{sale.items_count} item{sale.items_count !== 1 ? 's' : ''}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--color-text-muted)' }}>
                    {sale.payment_method === 'cash' ? <><Banknote size={14} /> Efectivo</> : sale.payment_method === 'card' ? <><CreditCard size={14} /> Tarjeta</> : <><Smartphone size={14} /> Transfer</>}
                  </div>
                  <span style={{ fontWeight: '700', textAlign: 'right', color: 'var(--color-primary)' }}>
                    ${parseFloat(sale.total).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
            {/* Mobile list */}
            <div className="dashboard-recent-mobile">
              {stats.recentSales.map(sale => (
                <div key={sale.id} className="dashboard-mobile-sale">
                  <div className="dashboard-mobile-sale-left">
                    <span className="dashboard-mobile-sale-total">${parseFloat(sale.total).toFixed(2)}</span>
                    <span className="dashboard-mobile-sale-meta">
                      {sale.items_count} prod. • {new Intl.DateTimeFormat('es-EC', {
                        timeZone: 'America/Guayaquil',
                        hour: '2-digit', minute: '2-digit'
                      }).format(new Date(sale.created_at))}
                    </span>
                  </div>
                  <span className="dashboard-mobile-sale-method">
                    {sale.payment_method === 'cash' ? 'Efectivo' : sale.payment_method === 'card' ? 'Tarjeta' : 'Transfer.'}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <style>{`
        .dashboard-page {
          padding: 1rem;
          max-width: 1100px;
          margin: 0 auto;
        }
        .dashboard-header {
          margin-bottom: 1rem;
        }
        .dashboard-header h1 {
          margin: 0 0 0.25rem;
          font-size: 1.3rem;
        }
        .dashboard-header p {
          font-size: 0.8rem;
        }
        .dashboard-stats-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 0.6rem;
          margin-bottom: 1rem;
        }
        .dashboard-stat-card {
          background: var(--color-bg-card);
          border: 1px solid var(--color-border);
          border-radius: 12px;
          padding: 0.75rem;
          display: flex;
          align-items: center;
          gap: 0.6rem;
          box-shadow: var(--shadow-sm);
        }
        .dashboard-stat-icon {
          width: 36px; height: 36px;
          border-radius: 8px;
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0;
        }
        .dashboard-stat-icon svg { width: 16px; height: 16px; }
        .dashboard-stat-label {
          font-size: 0.7rem;
          font-weight: 700;
          color: var(--color-text-muted);
          text-transform: uppercase;
          letter-spacing: 0.05em;
          margin-bottom: 0.1rem;
        }
        .dashboard-stat-value {
          font-size: 1.1rem;
          font-weight: 800;
          line-height: 1.1;
        }
        .dashboard-stat-unit {
          font-size: 0.7rem;
          color: var(--color-text-muted);
        }
        .dashboard-grid-2 {
          display: grid;
          grid-template-columns: 1fr;
          gap: 0.75rem;
          margin-bottom: 0.75rem;
        }
        .dashboard-card {
          background: var(--color-bg-card);
          border: 1px solid var(--color-border);
          border-radius: 12px;
          padding: 0.75rem;
          box-shadow: var(--shadow-sm);
          margin-bottom: 0.75rem;
        }
        .dashboard-card-title {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          font-size: 0.85rem;
          font-weight: 700;
          margin: 0 0 0.75rem;
          color: var(--color-text-main);
        }
        .dashboard-card-title svg { width: 16px; height: 16px; }
        .dashboard-empty {
          text-align: center;
          padding: 1.5rem;
          color: var(--color-text-muted);
          font-size: 0.8rem;
        }
        /* Top Products */
        .dashboard-top-list { display: flex; flex-direction: column; gap: 0.6rem; }
        .dashboard-top-item { display: flex; align-items: center; gap: 0.5rem; }
        .dashboard-rank {
          width: 24px; height: 24px;
          background: var(--color-bg-main);
          border-radius: 6px;
          display: flex; align-items: center; justify-content: center;
          font-weight: 700; font-size: 0.7rem;
          color: var(--color-text-muted);
          flex-shrink: 0;
        }
        .dashboard-top-name { font-weight: 600; font-size: 0.75rem; margin-bottom: 0.2rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .dashboard-top-bar-wrap {
          height: 4px; background: var(--color-border);
          border-radius: 2px; overflow: hidden;
        }
        .dashboard-top-bar {
          height: 100%;
          background: var(--color-text-main);
          border-radius: 2px;
          transition: width 0.5s ease;
        }
        .dashboard-top-qty { font-weight: 700; font-size: 0.75rem; }
        .dashboard-top-total { font-size: 0.75rem; color: var(--color-text-muted); }
        /* Alerts */
        .dashboard-alert-list { display: flex; flex-direction: column; gap: 0.4rem; }
        .dashboard-alert-item {
          display: flex; justify-content: space-between; align-items: center;
          padding: 0.5rem 0.6rem;
          background: var(--color-bg-main);
          border-radius: 8px;
          gap: 0.5rem;
        }
        .dashboard-alert-name { font-weight: 600; font-size: 0.75rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .dashboard-alert-cat { font-size: 0.7rem; color: var(--color-text-muted); }
        .dashboard-stock-badge {
          font-size: 0.7rem; font-weight: 700;
          padding: 0.2rem 0.5rem; border-radius: 20px;
          white-space: nowrap; flex-shrink: 0;
        }
        .dashboard-stock-badge.empty { background: var(--color-red-bg); color: var(--color-red-text); }
        .dashboard-stock-badge.low { background: var(--color-yellow-bg); color: var(--color-yellow-text); }
        /* Recent Table - hidden on mobile */
        .dashboard-recent-table { display: none; }
        .dashboard-recent-mobile { display: flex; flex-direction: column; gap: 0.4rem; }
        .dashboard-mobile-sale {
          display: flex; justify-content: space-between; align-items: center;
          padding: 0.5rem 0.6rem;
          background: var(--color-bg-main);
          border-radius: 8px;
        }
        .dashboard-mobile-sale-total { font-weight: 700; font-size: 0.85rem; color: var(--color-primary); }
        .dashboard-mobile-sale-meta { font-size: 0.65rem; color: var(--color-text-muted); display: block; margin-top: 0.1rem; }
        .dashboard-mobile-sale-method { font-size: 0.7rem; font-weight: 600; color: var(--color-text-muted); flex-shrink: 0; }

        /* ===== DESKTOP ===== */
        @media (min-width: 768px) {
          .dashboard-page { padding: 1.5rem; }
          .dashboard-header h1 { font-size: 1.6rem; }
          .dashboard-header p { font-size: 0.9rem; }
          .dashboard-stats-grid {
            grid-template-columns: repeat(3, 1fr);
            gap: 1rem;
            margin-bottom: 1.5rem;
          }
          .dashboard-stat-card { padding: 1.25rem; gap: 1rem; border-radius: var(--radius-lg); }
          .dashboard-stat-icon { width: 48px; height: 48px; border-radius: var(--radius-md); }
          .dashboard-stat-icon svg { width: 22px; height: 22px; }
          .dashboard-stat-label { font-size: 0.75rem; }
          .dashboard-stat-value { font-size: 1.5rem; }
          .dashboard-stat-unit { font-size: 0.75rem; }
          .dashboard-grid-2 {
            grid-template-columns: 1fr 1fr;
            gap: 1rem;
            margin-bottom: 1rem;
          }
          .dashboard-card { padding: 1.25rem; border-radius: var(--radius-lg); margin-bottom: 1rem; }
          .dashboard-card-title { font-size: 1rem; margin: 0 0 1.25rem; }
          .dashboard-card-title svg { width: 18px; height: 18px; }
          .dashboard-empty { padding: 2rem; font-size: 0.9rem; }
          .dashboard-rank { width: 28px; height: 28px; font-size: 0.8rem; }
          .dashboard-top-name { font-size: 0.9rem; }
          .dashboard-top-bar-wrap { height: 6px; }
          .dashboard-top-qty { font-size: 0.9rem; }
          .dashboard-top-total { font-size: 0.75rem; }
          .dashboard-top-list { gap: 1rem; }
          .dashboard-alert-list { gap: 0.6rem; }
          .dashboard-alert-item { padding: 0.65rem 0.75rem; }
          .dashboard-alert-name { font-size: 0.9rem; }
          .dashboard-alert-cat { font-size: 0.75rem; }
          .dashboard-stock-badge { font-size: 0.8rem; padding: 0.25rem 0.6rem; }
          /* Show table, hide mobile list */
          .dashboard-recent-table { display: flex; flex-direction: column; gap: 0; }
          .dashboard-recent-mobile { display: none; }
          .dashboard-table-header {
            display: grid; grid-template-columns: 1fr 1fr 1fr 1fr;
            padding: 0.5rem 0.75rem;
            font-size: 0.75rem; font-weight: 600;
            color: var(--color-text-muted);
            text-transform: uppercase; letter-spacing: 0.05em;
            border-bottom: 1px solid var(--color-border);
          }
          .dashboard-table-row {
            display: grid; grid-template-columns: 1fr 1fr 1fr 1fr;
            padding: 0.75rem;
            border-bottom: 1px solid var(--color-border);
            font-size: 0.9rem;
            transition: background 0.15s;
          }
          .dashboard-table-row:last-child { border-bottom: none; }
          .dashboard-table-row:hover { background: var(--color-bg-main); }
        }
      `}</style>
    </div>
  );
}
