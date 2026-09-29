import React, { useState, useEffect } from 'react';
import { useSalesStore } from '../store/salesStore';
import { useUIStore } from '../store/uiStore';
import { Calendar, Search, Receipt, Clock, ChevronRight, X, Package } from 'lucide-react';

export default function SalesHistory() {
  const { fetchSalesByDate, fetchSaleItems } = useSalesStore();
  const { showToast } = useUIStore();

  const [date, setDate] = useState(() => {
    // Inicializar con la fecha de hoy en formato YYYY-MM-DD
    const now = new Date();
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Guayaquil',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now);
  });

  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedSale, setSelectedSale] = useState(null);
  const [saleItems, setSaleItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);

  useEffect(() => {
    loadSales(date);
  }, [date]);

  const loadSales = async (selectedDate) => {
    if (!selectedDate) return;
    setLoading(true);
    try {
      const data = await fetchSalesByDate(selectedDate);
      setSales(data);
    } catch (error) {
      console.error(error);
      showToast('Error al cargar el historial', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDateChange = (e) => {
    setDate(e.target.value);
  };

  const openSaleDetails = async (sale) => {
    setSelectedSale(sale);
    setLoadingItems(true);
    try {
      const items = await fetchSaleItems(sale.id);
      setSaleItems(items);
    } catch (error) {
      console.error(error);
      showToast('Error al cargar detalles de la venta', 'error');
    } finally {
      setLoadingItems(false);
    }
  };

  const closeSaleDetails = () => {
    setSelectedSale(null);
    setSaleItems([]);
  };

  const totalDelDia = sales.reduce((sum, sale) => sum + parseFloat(sale.total), 0);

  return (
    <div className="p-3 md:p-6 max-w-[1000px] mx-auto">
      {/* Header */}
      <div className="mb-4 md:mb-8 animate-entry">
        <h1 className="text-xl md:text-2xl font-extrabold tracking-tight text-[var(--color-text-main)] flex items-center gap-2">
          <Clock size={20} className="text-[var(--color-text-muted)] md:w-7 md:h-7" /> Historial de Ventas
        </h1>
        <p className="text-xs md:text-sm text-[var(--color-text-muted)] mt-0.5">Consulta las ventas realizadas por fecha</p>
      </div>

      {/* Filtro de fecha + Total */}
      <div className="bg-[var(--color-bg-card)] rounded-xl border border-[var(--color-border)] p-3 md:p-5 mb-3 md:mb-6 animate-entry" style={{ animationDelay: '50ms' }}>
        <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1">
            <label className="block text-xs md:text-sm font-semibold text-[var(--color-text-main)] mb-1.5">Selecciona una fecha</label>
            <div className="relative">
              <Calendar size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <input 
                type="date" 
                className="w-full bg-[var(--color-bg-alt)] border border-[var(--color-border)] rounded-lg py-2 md:py-2.5 pl-9 pr-3 text-sm md:text-base font-medium text-[var(--color-text-main)] focus:outline-none focus:ring-1 focus:ring-[var(--color-text-main)] focus:border-[var(--color-text-main)] transition-all"
                value={date} 
                onChange={handleDateChange}
              />
            </div>
          </div>
          
          <div className="bg-[var(--color-bg-alt)] border border-[var(--color-border)] rounded-lg px-4 py-2.5 md:py-3 flex sm:flex-col items-center sm:items-start justify-between sm:min-w-[160px]">
            <span className="text-[11px] md:text-xs text-[var(--color-text-muted)] font-bold uppercase">Total del Día</span>
            <span className="text-lg md:text-xl font-extrabold text-[var(--color-text-main)]">${totalDelDia.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* Lista de ventas */}
      <div className="bg-[var(--color-bg-card)] rounded-xl border border-[var(--color-border)] overflow-hidden animate-entry" style={{ animationDelay: '100ms' }}>
        <div className="px-3 md:px-5 py-2.5 md:py-3 border-b border-[var(--color-border)] bg-[var(--color-bg-alt)]">
          <h3 className="text-xs md:text-sm font-bold text-[var(--color-text-muted)]">Ventas encontradas: {sales.length}</h3>
        </div>
        
        {loading ? (
          <div className="py-12 text-center text-[var(--color-text-muted)] text-sm">Cargando historial...</div>
        ) : sales.length === 0 ? (
          <div className="py-10 md:py-16 text-center px-4">
            <Receipt size={36} className="mx-auto mb-3 text-[var(--color-text-muted)] md:w-12 md:h-12 opacity-50" />
            <h3 className="text-sm md:text-base font-bold text-[var(--color-text-main)] mb-1">No hay ventas en esta fecha</h3>
            <p className="text-xs md:text-sm text-[var(--color-text-muted)]">Intenta buscar en otro día usando el calendario.</p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[var(--color-border)]">
                    <th className="px-5 py-3 text-[var(--color-text-muted)] font-semibold text-xs uppercase">Hora</th>
                    <th className="px-5 py-3 text-[var(--color-text-muted)] font-semibold text-xs uppercase">Método de Pago</th>
                    <th className="px-5 py-3 text-[var(--color-text-muted)] font-semibold text-xs uppercase">Ítems</th>
                    <th className="px-5 py-3 text-[var(--color-text-muted)] font-semibold text-xs uppercase">Total</th>
                    <th className="px-5 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {sales.map((sale) => {
                    const saleTime = new Date(sale.created_at).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
                    return (
                      <tr key={sale.id} className="border-b border-[var(--color-border)] hover:bg-[var(--color-bg-alt)] cursor-pointer transition-colors" onClick={() => openSaleDetails(sale)}>
                        <td className="px-5 py-3 font-medium text-[var(--color-text-main)] text-sm">{saleTime}</td>
                        <td className="px-5 py-3">
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold"
                            style={sale.payment_method === 'cash' ? { backgroundColor: 'var(--color-green-bg)', color: 'var(--color-green-text)' } : 
                                   sale.payment_method === 'transfer' ? { backgroundColor: 'var(--color-blue-bg)', color: 'var(--color-blue-text)' } : 
                                   { backgroundColor: 'var(--color-yellow-bg)', color: 'var(--color-yellow-text)' }}>
                            {sale.payment_method === 'cash' ? 'Efectivo' : sale.payment_method === 'transfer' ? 'Transferencia' : 'Tarjeta'}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-[var(--color-text-muted)] text-sm">{sale.items_count} productos</td>
                        <td className="px-5 py-3 font-bold text-[var(--color-text-main)]">${parseFloat(sale.total).toFixed(2)}</td>
                        <td className="px-5 py-3 text-right">
                          <button className="text-[var(--color-text-muted)] hover:text-[var(--color-text-main)] transition-colors" onClick={(e) => { e.stopPropagation(); openSaleDetails(sale); }}>
                            <ChevronRight size={18} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile List */}
            <div className="md:hidden divide-y divide-[var(--color-border)]">
              {sales.map((sale) => {
                const saleTime = new Date(sale.created_at).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
                return (
                  <button
                    key={sale.id}
                    onClick={() => openSaleDetails(sale)}
                    className="w-full flex items-center justify-between px-3 py-3 hover:bg-[var(--color-bg-alt)] transition-colors text-left"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[var(--color-text-main)] text-sm">${parseFloat(sale.total).toFixed(2)}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                          style={sale.payment_method === 'cash' ? { backgroundColor: 'var(--color-green-bg)', color: 'var(--color-green-text)' } : 
                                 sale.payment_method === 'transfer' ? { backgroundColor: 'var(--color-blue-bg)', color: 'var(--color-blue-text)' } : 
                                 { backgroundColor: 'var(--color-yellow-bg)', color: 'var(--color-yellow-text)' }}>
                          {sale.payment_method === 'cash' ? 'Efectivo' : sale.payment_method === 'transfer' ? 'Transfer.' : 'Tarjeta'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">{sale.items_count} prod. • {saleTime}</p>
                    </div>
                    <ChevronRight size={16} className="text-[var(--color-text-muted)] opacity-50" />
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Modal de Detalles de la Venta */}
      {selectedSale && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40 backdrop-blur-sm p-0 md:p-4 animate-fadeIn">
          <div className="bg-[var(--color-bg-card)] rounded-t-xl md:rounded-xl w-full max-w-md max-h-[85vh] md:max-h-[90vh] flex flex-col border border-[var(--color-border)] shadow-xl animate-scaleIn">
            <div className="px-4 py-3 md:py-4 border-b border-[var(--color-border)] flex justify-between items-center shrink-0">
              <div>
                <h3 className="font-bold text-[var(--color-text-main)] text-sm md:text-base">Detalle de Venta</h3>
                <p className="text-[11px] md:text-xs text-[var(--color-text-muted)] mt-0.5">
                  {new Date(selectedSale.created_at).toLocaleString('es-EC')}
                </p>
              </div>
              <button onClick={closeSaleDetails} className="text-[var(--color-text-muted)] hover:text-[var(--color-text-main)] bg-[var(--color-bg-alt)] rounded-full p-1.5 transition-colors">
                <X size={18} />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-3 md:p-5">
              {loadingItems ? (
                <div className="text-center text-[var(--color-text-muted)] py-8 text-sm">Cargando productos...</div>
              ) : (
                <div className="space-y-3">
                  {saleItems.map(item => (
                    <div key={item.id} className="flex justify-between items-center pb-3 border-b border-[var(--color-border)]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 md:w-9 md:h-9 rounded-lg bg-[var(--color-bg-alt)] text-[var(--color-text-muted)] flex items-center justify-center shrink-0 border border-[var(--color-border)]">
                          <Package size={14} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-[var(--color-text-main)] truncate">{item.product_name}</div>
                          <div className="text-[11px] text-[var(--color-text-muted)]">
                            {item.quantity} x ${parseFloat(item.unit_price).toFixed(2)}
                          </div>
                        </div>
                      </div>
                      <div className="font-bold text-sm text-[var(--color-text-main)] shrink-0 ml-2">
                        ${parseFloat(item.subtotal).toFixed(2)}
                      </div>
                    </div>
                  ))}
                  
                  <div className="mt-3 bg-[var(--color-bg-alt)] rounded-xl p-3 flex justify-between items-center border border-[var(--color-border)]">
                    <span className="font-semibold text-sm text-[var(--color-text-main)]">Total</span>
                    <span className="text-lg font-extrabold text-[var(--color-text-main)]">${parseFloat(selectedSale.total).toFixed(2)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
