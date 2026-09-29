import React, { useState } from 'react';
import { DollarSign, CreditCard, Smartphone, Printer, Check } from 'lucide-react';

const PAYMENT_METHODS = [
  { id: 'cash', label: 'Efectivo', icon: DollarSign, color: '#10B981' },
  { id: 'card', label: 'Tarjeta', icon: CreditCard, color: '#6366F1' },
  { id: 'transfer', label: 'Transferencia', icon: Smartphone, color: '#F59E0B' },
];

export default function CheckoutModal({ total, itemsCount, onConfirm, onClose, processing }) {
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [amountReceived, setAmountReceived] = useState('');
  const [saleComplete, setSaleComplete] = useState(false);
  
  // Store these in state so they freeze when the cart is cleared
  const [finalTotal, setFinalTotal] = useState(0);
  const [finalChange, setFinalChange] = useState(0);

  const change = paymentMethod === 'cash' && amountReceived 
    ? parseFloat(amountReceived) - total 
    : 0;

  const canConfirm = paymentMethod !== 'cash' || (parseFloat(amountReceived) >= total);

  const handleConfirm = async () => {
    // Freeze the final values before the cart clears
    setFinalTotal(total);
    setFinalChange(change);
    
    const result = await onConfirm(paymentMethod);
    if (result?.success) {
      setSaleComplete(true);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{saleComplete ? '¡Venta Completada!' : 'Completar Venta'}</h2>
          <button onClick={onClose} className="mobile-close-btn" style={{ display: 'block' }}>×</button>
        </div>

        <div className="modal-body">
          {saleComplete ? (
            <div className="checkout-success" style={{ textAlign: 'center', padding: '1rem 0' }}>
              <div className="checkout-success-icon" style={{ 
                margin: '0 auto 1rem', width: '60px', height: '60px', 
                backgroundColor: 'var(--color-success)', color: 'white', 
                borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' 
              }}>
                <Check size={32} />
              </div>
              <div className="checkout-success-total" style={{ fontSize: '2.5rem', fontWeight: 'bold', color: 'var(--color-primary)' }}>
                ${finalTotal.toFixed(2)}
              </div>
              <p style={{ color: 'var(--color-text-muted)', marginBottom: '1rem' }}>La venta ha sido registrada.</p>
              
              {paymentMethod === 'cash' && finalChange > 0 && (
                <div style={{ padding: '1rem', backgroundColor: 'rgba(16, 185, 129, 0.1)', borderRadius: 'var(--radius-md)', marginBottom: '1rem' }}>
                  <span style={{ fontSize: '1.1rem', color: 'var(--color-text-main)' }}>Cambio a entregar:</span><br/>
                  <strong style={{ fontSize: '1.5rem', color: 'var(--color-success)' }}>${finalChange.toFixed(2)}</strong>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="checkout-summary" style={{ backgroundColor: 'var(--color-bg-main)', padding: '1.25rem', borderRadius: 'var(--radius-lg)', marginBottom: '1.5rem' }}>
                <div className="flex justify-between" style={{ marginBottom: '0.5rem' }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>Productos:</span>
                  <span style={{ fontWeight: '600' }}>{itemsCount}</span>
                </div>
                <div className="checkout-total flex justify-between items-center" style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--color-border)' }}>
                  <span style={{ fontWeight: '700' }}>Total a Pagar</span>
                  <span style={{ fontSize: '1.5rem', fontWeight: '800', color: 'var(--color-primary)' }}>${total.toFixed(2)}</span>
                </div>
              </div>

              <div>
                <h3 style={{ marginBottom: '1rem', fontSize: '1rem' }}>Método de Pago</h3>
                <div className="payment-methods" style={{ display: 'flex', gap: '0.75rem' }}>
                  {PAYMENT_METHODS.map(method => {
                    const Icon = method.icon;
                    const isSelected = paymentMethod === method.id;
                    return (
                      <button
                        key={method.id}
                        className={`payment-method-btn ${isSelected ? 'selected' : ''}`}
                        onClick={() => setPaymentMethod(method.id)}
                        style={{
                          flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem',
                          padding: '1rem 0.5rem', border: '2px solid', 
                          borderColor: isSelected ? method.color : 'var(--color-border)',
                          borderRadius: 'var(--radius-lg)',
                          backgroundColor: isSelected ? `color-mix(in srgb, ${method.color} 10%, transparent)` : 'var(--color-bg-card)',
                          color: isSelected ? method.color : 'var(--color-text-muted)',
                          cursor: 'pointer', transition: 'all 0.2s', fontWeight: isSelected ? '700' : '500'
                        }}
                      >
                        <Icon size={24} />
                        <span style={{ fontSize: '0.85rem' }}>{method.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {paymentMethod === 'cash' && (
                <div style={{ marginTop: '1.5rem' }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '500', fontSize: '0.95rem' }}>
                    Efectivo Recibido:
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    className="input"
                    value={amountReceived}
                    onChange={(e) => setAmountReceived(e.target.value)}
                    placeholder="0.00"
                    style={{ fontSize: '1.25rem', padding: '1rem', textAlign: 'center', fontWeight: 'bold' }}
                    autoFocus
                  />
                  {amountReceived && parseFloat(amountReceived) >= total && (
                    <div style={{ textAlign: 'center', marginTop: '1rem', fontSize: '1.1rem', color: 'var(--color-success)' }}>
                      Cambio: <strong>${change.toFixed(2)}</strong>
                    </div>
                  )}
                  {amountReceived && parseFloat(amountReceived) > 0 && parseFloat(amountReceived) < total && (
                    <div style={{ textAlign: 'center', marginTop: '1rem', fontSize: '1.1rem', color: 'var(--color-danger)' }}>
                      Faltan: ${(total - parseFloat(amountReceived)).toFixed(2)}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="modal-footer">
          {saleComplete ? (
            <>
              <button className="btn btn-outline" onClick={() => window.print()} style={{ flex: 1 }}>
                <Printer size={18} /> Imprimir
              </button>
              <button className="btn btn-primary" onClick={onClose} style={{ flex: 1 }}>
                Cerrar
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-outline" onClick={onClose} style={{ flex: 1 }}>Cancelar</button>
              <button 
                className="btn btn-primary" 
                onClick={handleConfirm}
                disabled={processing || !canConfirm}
                style={{ flex: 2 }}
              >
                {processing ? 'Procesando...' : 'Confirmar Pago'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
