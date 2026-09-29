import React, { useState, useRef, useEffect } from 'react';
import { useSalesStore } from '../store/salesStore';
import { useUIStore } from '../store/uiStore';
import { useCashRegisterStore } from '../store/cashRegisterStore';
import { Camera, Search, ShoppingCart, Trash2, Receipt, X, ChevronRight, ChevronDown, ChevronUp, Banknote, CreditCard, Smartphone, Pause, Lock, Plus, Minus } from 'lucide-react';
import Scanner from '../components/Scanner';
import CheckoutModal from '../components/CheckoutModal';

export default function POS() {
  const { 
    cart, heldCarts, addToCart, updateQuantity, removeFromCart, clearCart,
    findProductByBarcode, completeSale, getCartTotals, getCartItemsCount,
    processing, fetchTodaySales, fetchSaleItems, holdCurrentCart, restoreCart
  } = useSalesStore();
  const { currentRegister, checkCurrentRegister, openRegister } = useCashRegisterStore();
  const { showToast } = useUIStore();
  
  const [showScanner, setShowScanner] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [todaySales, setTodaySales] = useState([]);
  const [selectedSale, setSelectedSale] = useState(null);
  const [saleItems, setSaleItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const barcodeRef = useRef(null);

  const [showHoldModal, setShowHoldModal] = useState(false);
  const [showCashModal, setShowCashModal] = useState(false);
  const [initialCash, setInitialCash] = useState('');
  const [showSalesPanel, setShowSalesPanel] = useState(false);

  const cartTotals = getCartTotals();
  const cartItemsCount = getCartItemsCount();

  useEffect(() => {
    loadTodaySales();
    checkCurrentRegister();
  }, []);
  
  useEffect(() => {
    if (currentRegister === null) {
      setShowCashModal(true);
    } else {
      setShowCashModal(false);
    }
  }, [currentRegister]);

  const loadTodaySales = async () => {
    const sales = await fetchTodaySales();
    setTodaySales(sales);
  };

  const handleBarcodeSearch = async (barcode) => {
    if (!barcode.trim()) return;
    setSearching(true);
    
    try {
      const product = await findProductByBarcode(barcode.trim());
      setSearching(false);

      if (product) {
        const result = addToCart(product);
        if (result.error) {
          showToast(result.error, 'error');
        } else {
          if (navigator.vibrate) navigator.vibrate(50);
        }
      } else {
        showToast('Producto no encontrado. Verifica el código.', 'error');
      }
    } catch (err) {
      setSearching(false);
      console.error('Error buscando producto:', err);
      showToast('Error de conexión al buscar producto.', 'error');
    }

    setBarcodeInput('');
    barcodeRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleBarcodeSearch(e.target.value);
  };

  const handleScan = (code) => {
    setShowScanner(false);
    handleBarcodeSearch(code);
  };

  const handleCompleteSale = async (paymentMethod) => {
    const result = await completeSale(paymentMethod);
    if (result.error) {
      showToast(result.error, 'error');
      return result;
    }
    showToast('¡Venta registrada exitosamente!');
    loadTodaySales();
    return result;
  };

  const handleOpenSaleDetail = async (sale) => {
    setSelectedSale(sale);
    setSaleItems([]);
    setLoadingItems(true);
    const items = await fetchSaleItems(sale.id);
    setSaleItems(items);
    setLoadingItems(false);
  };

  const todayTotal = todaySales.reduce((sum, sale) => sum + parseFloat(sale.total), 0);

  return (
    <div className="h-full font-sans flex flex-col xl:flex-row xl:p-4 gap-0 xl:gap-6">
      
      {/* ===== COLUMNA IZQUIERDA: Buscador y Ventas ===== */}
      <div className="flex flex-col xl:flex-1 xl:min-h-[500px] xl:h-full xl:overflow-hidden">
        
        {/* Header - compacto en móvil */}
        <header className="px-4 pt-3 pb-2 xl:px-0 xl:pt-0 xl:mb-8">
          <h1 className="text-xl xl:text-4xl font-extrabold tracking-tight text-slate-900">Punto de Venta</h1>
          <p className="text-slate-500 text-xs xl:text-base mt-0.5 xl:mt-1">Busca productos y registra ventas.</p>
        </header>

        {/* Buscador de Productos */}
        <div className="flex gap-2 xl:gap-4 px-3 xl:px-0 mb-3 xl:mb-8 animate-entry">
          <div className="flex-1 flex items-center bg-[var(--color-bg-card)] rounded-xl border border-[var(--color-border)] px-3 xl:px-6 py-1.5 xl:py-2 focus-within:ring-1 focus-within:ring-[var(--color-text-main)] focus-within:border-[var(--color-text-main)] transition-all">
            <Search className="w-5 h-5 xl:w-8 xl:h-8 text-[var(--color-text-muted)] mr-2 xl:mr-4 shrink-0" />
            <input
              ref={barcodeRef}
              type="text"
              className="w-full bg-transparent outline-none text-[var(--color-text-main)] placeholder-[var(--color-text-muted)] text-sm xl:text-xl font-medium h-9 xl:h-14"
              placeholder="Código o nombre..."
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              onKeyDown={handleKeyDown}
              autoFocus
            />
          </div>
          <button
            className="flex items-center justify-center w-10 xl:w-16 bg-[var(--color-bg-card)] border border-[var(--color-border)] hover:bg-[var(--color-bg-alt)] text-[var(--color-text-main)] rounded-xl transition-colors shrink-0"
            onClick={() => setShowScanner(true)}
            title="Escanear con cámara"
          >
            <Camera className="w-5 h-5 xl:w-7 xl:h-7" />
          </button>
          <button
            className="btn btn-primary rounded-xl px-4 xl:px-8 font-bold text-sm xl:text-lg flex items-center justify-center shrink-0"
            onClick={() => handleBarcodeSearch(barcodeInput)}
            disabled={searching || !barcodeInput.trim()}
          >
            {searching ? '...' : 'Buscar'}
          </button>
        </div>

        {/* Tarjetas de Resumen - compactas en móvil */}
        <div className="grid grid-cols-2 gap-2 xl:gap-6 px-3 xl:px-0 mb-3 xl:mb-8 animate-entry" style={{ animationDelay: '50ms' }}>
          <div className="bg-[var(--color-bg-card)] rounded-xl p-3 xl:p-6 border border-[var(--color-border)] flex items-center gap-3 xl:gap-5">
            <div className="bg-[var(--color-bg-alt)] p-2 xl:p-4 rounded-lg text-[var(--color-text-main)]">
              <Receipt className="w-4 h-4 xl:w-8 xl:h-8" />
            </div>
            <div>
              <p className="text-[10px] xl:text-sm font-semibold text-[var(--color-text-muted)] uppercase tracking-wider">Ventas</p>
              <p className="text-lg xl:text-3xl font-extrabold text-[var(--color-text-main)]">{todaySales.length}</p>
            </div>
          </div>
          <div className="bg-[var(--color-bg-card)] rounded-xl p-3 xl:p-6 border border-[var(--color-border)] flex items-center gap-3 xl:gap-5">
            <div className="bg-[var(--color-bg-alt)] p-2 xl:p-4 rounded-lg text-[var(--color-text-main)]">
              <Banknote className="w-4 h-4 xl:w-8 xl:h-8" />
            </div>
            <div>
              <p className="text-[10px] xl:text-sm font-semibold text-[var(--color-text-muted)] uppercase tracking-wider">Ingresos</p>
              <p className="text-lg xl:text-3xl font-extrabold text-[var(--color-text-main)]">${todayTotal.toFixed(2)}</p>
            </div>
          </div>
        </div>

        {/* Últimas Ventas — colapsable en móvil, siempre visible en desktop */}
        <div className="xl:flex-1 xl:flex xl:flex-col bg-[var(--color-bg-card)] rounded-xl border border-[var(--color-border)] overflow-hidden mx-3 xl:mx-0 mb-3 xl:mb-0 animate-entry" style={{ animationDelay: '100ms' }}>
          <button 
            className="xl:cursor-default w-full px-4 xl:px-6 py-3 xl:py-5 border-b border-[var(--color-border)] flex justify-between items-center"
            onClick={() => setShowSalesPanel(!showSalesPanel)}
          >
            <h3 className="font-bold text-[var(--color-text-main)] text-sm xl:text-lg">Últimas Ventas</h3>
            <span className="xl:hidden text-[var(--color-text-muted)]">
              {showSalesPanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          </button>
          <div className={`${showSalesPanel ? 'max-h-[200px]' : 'max-h-0 xl:max-h-none'} xl:flex-1 overflow-y-auto transition-all duration-300 ease-in-out`}>
            <div className="p-2 xl:p-3">
              {todaySales.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-[var(--color-text-muted)] py-6 xl:py-12 space-y-2">
                  <Receipt className="w-8 h-8 xl:w-12 xl:h-12 opacity-30" />
                  <p className="text-xs xl:text-base">No hay ventas registradas hoy.</p>
                </div>
              ) : (
                <div className="space-y-1 xl:space-y-2">
                  {todaySales.slice(0, 10).map(sale => (
                    <button
                      key={sale.id}
                      onClick={() => handleOpenSaleDetail(sale)}
                      className="w-full flex items-center justify-between p-2.5 xl:p-4 hover:bg-[var(--color-bg-alt)] rounded-lg transition-colors text-left group"
                    >
                      <div>
                        <div className="flex items-center gap-2 xl:gap-3">
                          <span className="font-extrabold text-[var(--color-text-main)] text-sm xl:text-xl">${parseFloat(sale.total).toFixed(2)}</span>
                          <div className="bg-[var(--color-bg-alt)] p-1 xl:p-1.5 rounded-md text-[var(--color-text-muted)]">
                            {sale.payment_method === 'cash' ? <Banknote className="w-3 h-3 xl:w-4 xl:h-4" /> : sale.payment_method === 'card' ? <CreditCard className="w-3 h-3 xl:w-4 xl:h-4" /> : <Smartphone className="w-3 h-3 xl:w-4 xl:h-4" />}
                          </div>
                        </div>
                        <div className="text-[11px] xl:text-sm font-medium text-[var(--color-text-muted)] mt-0.5">
                          {sale.items_count} prod. • {new Date(sale.created_at).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 xl:w-6 xl:h-6 text-[var(--color-border)]" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ===== COLUMNA DERECHA: Carrito de Compras ===== */}
      <div className="flex-1 xl:flex-none xl:w-[450px] bg-[var(--color-bg-card)] xl:rounded-xl border border-[var(--color-border)] flex flex-col min-h-0 xl:h-full z-10 overflow-hidden animate-entry" style={{ animationDelay: '150ms' }}>
        
        {/* Cabecera del Carrito */}
        <div className="px-3 py-2.5 xl:p-6 border-b border-[var(--color-border)] bg-[var(--color-bg-card)] flex justify-between items-center z-20 shrink-0">
          <h2 className="text-base xl:text-2xl font-extrabold text-[var(--color-text-main)] flex items-center gap-2 xl:gap-3">
            <ShoppingCart className="w-4 h-4 xl:w-6 xl:h-6 text-slate-400 xl:hidden" />
            Carrito
            {cartItemsCount > 0 && (
              <span className="bg-indigo-100 text-indigo-700 text-xs xl:text-sm font-bold px-2 xl:px-3 py-0.5 xl:py-1 rounded-full">
                {cartItemsCount}
              </span>
            )}
          </h2>
          <div className="flex gap-1 xl:gap-3">
            <button
              className="p-2 xl:p-3 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors relative"
              onClick={() => setShowHoldModal(true)}
              title="Ventas en espera"
            >
              <Pause className="w-4 h-4 xl:w-6 xl:h-6" />
              {heldCarts.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 xl:-top-1 xl:-right-1 w-4 h-4 xl:w-5 xl:h-5 bg-red-500 text-white text-[10px] xl:text-xs font-bold rounded-full flex items-center justify-center shadow-sm">
                  {heldCarts.length}
                </span>
              )}
            </button>
            {cart.length > 0 && (
              <>
                <button
                  className="p-2 xl:p-3 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors"
                  onClick={() => { holdCurrentCart(); showToast('Venta en espera'); }}
                  title="Pausar venta actual"
                >
                  <Pause className="w-4 h-4 xl:w-6 xl:h-6" />
                </button>
                <button
                  className="p-2 xl:p-3 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                  onClick={() => { clearCart(); showToast('Carrito vaciado'); }}
                  title="Vaciar carrito"
                >
                  <Trash2 className="w-4 h-4 xl:w-6 xl:h-6" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Lista de Productos del Carrito */}
        <div className="flex-1 overflow-y-auto p-2 xl:p-4 space-y-2 xl:space-y-3 bg-[var(--color-bg-alt)] min-h-0">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-[var(--color-text-muted)] space-y-2 xl:space-y-4 py-8">
              <div className="bg-[var(--color-bg-card)] p-4 xl:p-6 rounded-full shadow-sm">
                <ShoppingCart className="w-8 h-8 xl:w-16 xl:h-16 opacity-30" />
              </div>
              <p className="text-sm xl:text-lg font-medium text-[var(--color-text-muted)]">El carrito está vacío</p>
            </div>
          ) : (
            cart.map(item => (
              <div key={item.product_id} className="bg-[var(--color-bg-card)] border border-[var(--color-border)] rounded-xl p-2.5 xl:p-4 shadow-sm animate-entry">
                <div className="flex justify-between items-center gap-2">
                  <span className="font-bold text-slate-800 text-sm xl:text-lg leading-tight flex-1 truncate">{item.product_name}</span>
                  <button onClick={() => removeFromCart(item.product_id)} className="text-slate-300 hover:text-red-500 hover:bg-red-50 p-1 xl:p-2 rounded-lg transition-colors shrink-0">
                    <X className="w-4 h-4 xl:w-5 xl:h-5" />
                  </button>
                </div>
                <div className="flex justify-between items-center mt-1.5 xl:mt-4">
                  <div className="flex items-center gap-0.5 xl:gap-1 bg-slate-100/80 rounded-lg xl:rounded-xl p-1 xl:p-1.5">
                    <button onClick={() => updateQuantity(item.product_id, item.quantity - 1)} className="w-7 h-7 xl:w-8 xl:h-8 flex items-center justify-center text-slate-700 hover:bg-white hover:shadow-sm rounded-md xl:rounded-lg transition-all font-bold">
                      <Minus className="w-3 h-3 xl:w-4 xl:h-4" />
                    </button>
                    <span className="font-extrabold text-sm xl:text-lg w-8 xl:w-10 text-center text-indigo-700">{item.quantity}</span>
                    <button onClick={() => updateQuantity(item.product_id, item.quantity + 1)} className="w-7 h-7 xl:w-8 xl:h-8 flex items-center justify-center text-slate-700 hover:bg-white hover:shadow-sm rounded-md xl:rounded-lg transition-all font-bold">
                      <Plus className="w-3 h-3 xl:w-4 xl:h-4" />
                    </button>
                  </div>
                  <span className="font-extrabold text-[var(--color-text-main)] text-base xl:text-2xl">${parseFloat(item.subtotal).toFixed(2)}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Financiero */}
        <div className="bg-[var(--color-bg-card)] p-3 xl:p-6 border-t border-[var(--color-border)] z-20 shrink-0">
          <div className="flex justify-between items-end mb-3 xl:mb-6">
            <span className="font-bold text-[var(--color-text-muted)] text-sm xl:text-lg">Total</span>
            <span className="text-3xl xl:text-5xl font-black text-[var(--color-text-main)] tracking-tight">${cartTotals.total.toFixed(2)}</span>
          </div>
          
          <button
            className="btn btn-primary w-full py-3 xl:py-4 text-base xl:text-xl tracking-wide rounded-xl"
            disabled={cart.length === 0}
            onClick={() => setShowCheckout(true)}
          >
            Cobrar Venta
          </button>
        </div>
      </div>

      {/* ================= MODALES ================= */}
      
      {/* Scanner Modal */}
      {showScanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Scanner onScan={handleScan} onClose={() => setShowScanner(false)} />
        </div>
      )}

      {/* Checkout Modal */}
      {showCheckout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <CheckoutModal
            total={cartTotals.total}
            onConfirm={handleCompleteSale}
            onClose={() => setShowCheckout(false)}
            processing={processing}
          />
        </div>
      )}

      {/* Detalle Venta Modal */}
      {selectedSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
              <div>
                <h3 className="font-bold text-slate-800">Venta #{selectedSale.id?.substring(0, 8)}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {new Date(selectedSale.created_at).toLocaleString('es-EC')}
                </p>
              </div>
              <button onClick={() => setSelectedSale(null)} className="text-slate-400 hover:text-slate-700 bg-white hover:bg-slate-100 rounded-full p-1.5 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-0 max-h-[60vh] overflow-y-auto">
              {loadingItems ? (
                <div className="text-center text-slate-400 py-8 text-sm">Cargando ítems...</div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-500 text-left text-xs uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2 font-medium">Producto</th>
                      <th className="px-4 py-2 font-medium text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {saleItems.map(item => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-800">{item.product_name}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{item.quantity} x ${parseFloat(item.unit_price).toFixed(2)}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-slate-800">
                          ${parseFloat(item.subtotal).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Ventas en Espera Modal */}
      {showHoldModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-5 shadow-xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-slate-800">Ventas en Espera</h3>
              <button onClick={() => setShowHoldModal(false)} className="text-slate-400 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-full p-1.5 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            {heldCarts.length === 0 ? (
              <p className="text-center text-slate-500 py-8 text-sm">No hay ventas pausadas.</p>
            ) : (
              <div className="space-y-2 max-h-[50vh] overflow-y-auto">
                {heldCarts.map((held, i) => (
                  <div key={i} className="border border-slate-200 p-3 rounded-lg flex justify-between items-center hover:bg-slate-50 transition-colors">
                    <div>
                      <p className="font-semibold text-slate-800 text-sm">{held.note}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{held.cart.length} productos • {held.timestamp.toLocaleTimeString()}</p>
                    </div>
                    <button 
                      className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-3 py-1.5 rounded-md font-semibold text-sm transition-colors border border-indigo-100"
                      onClick={() => { restoreCart(i); setShowHoldModal(false); }}
                    >
                      Restaurar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Bloqueante Apertura de Caja */}
      {showCashModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 text-center shadow-2xl">
            <div className="w-14 h-14 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <Lock className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">Caja Cerrada</h2>
            <p className="text-sm text-slate-500 mb-6">
              Ingresa el efectivo inicial para comenzar tu turno.
            </p>
            <div className="text-left mb-6">
              <label className="block text-xs font-bold text-slate-500 uppercase mb-2 text-center">Efectivo Inicial ($)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="w-full bg-white border border-slate-300 rounded-xl text-center text-3xl font-bold text-slate-900 py-3 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 shadow-sm"
                placeholder="0.00"
                value={initialCash}
                onChange={(e) => setInitialCash(e.target.value)}
                autoFocus
              />
            </div>
            <button
              className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:bg-slate-300 text-white font-bold py-3.5 rounded-xl shadow-sm transition-colors"
              disabled={initialCash === '' || parseFloat(initialCash) < 0}
              onClick={async () => {
                const res = await openRegister(parseFloat(initialCash));
                if (res.success) {
                  showToast('Caja abierta exitosamente');
                  setShowCashModal(false);
                } else {
                  showToast('Error al abrir caja', 'error');
                }
              }}
            >
              Abrir Turno
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
