import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../store/authStore';
import { useUIStore } from '../store/uiStore';
import { X, Search } from 'lucide-react';

export default function InventoryAdjustmentModal({ products, onClose, onRefresh }) {
  const { session } = useAuthStore();
  const { showToast } = useUIStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('Merma');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    (p.barcode && p.barcode.includes(searchTerm))
  );

  const handleAdjust = async (e) => {
    e.preventDefault();
    if (!selectedProduct || !quantity || quantity === '0') {
      showToast('Por favor completa todos los campos correctamente.', 'error');
      return;
    }

    setLoading(true);
    try {
      const qty = parseInt(quantity, 10);

      // 1. Registrar el ajuste
      const { error: adjustmentError } = await supabase
        .from('inventory_adjustments')
        .insert([{
          product_id: selectedProduct.id,
          user_id: session.user.id,
          quantity: qty,
          reason,
          notes
        }]);

      if (adjustmentError) throw adjustmentError;

      // 2. Actualizar el stock
      const { error: stockError } = await supabase
        .from('products')
        .update({ stock: selectedProduct.stock + qty })
        .eq('id', selectedProduct.id);

      if (stockError) throw stockError;

      showToast('Ajuste de inventario guardado correctamente.');
      onRefresh();
      onClose();
    } catch (error) {
      console.error('Error al registrar ajuste:', error);
      showToast('Error al registrar el ajuste', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-modal-overlay">
      <div className="glass-panel" style={{ width: '100%', maxWidth: '500px', borderRadius: 'var(--radius-xl)', padding: '1.5rem', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <h3 style={{ margin: 0 }}>Ajuste de Inventario</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)' }}>
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleAdjust} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', overflowY: 'auto', paddingRight: '0.5rem' }}>
          
          {!selectedProduct ? (
            <div>
              <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 600, marginBottom: '0.5rem' }}>Buscar Producto</label>
              <div style={{ position: 'relative', marginBottom: '1rem' }}>
                <Search size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
                <input 
                  type="text" 
                  className="input" 
                  placeholder="Nombre o código de barras..." 
                  value={searchTerm} 
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{ width: '100%', paddingLeft: '2.5rem' }}
                />
              </div>
              <div style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', maxHeight: '200px', overflowY: 'auto' }}>
                {filteredProducts.slice(0, 20).map(p => (
                  <div 
                    key={p.id} 
                    onClick={() => setSelectedProduct(p)}
                    style={{ padding: '0.75rem 1rem', cursor: 'pointer', borderBottom: '1px solid var(--color-border)' }}
                    className="hover:bg-gray-50"
                  >
                    <div style={{ fontWeight: 600 }}>{p.name}</div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>Stock actual: {p.stock}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div style={{ background: 'rgba(79, 70, 229, 0.1)', padding: '1rem', borderRadius: 'var(--radius-md)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{selectedProduct.name}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>Stock actual: {selectedProduct.stock}</div>
                </div>
                <button type="button" onClick={() => setSelectedProduct(null)} style={{ background: 'none', border: 'none', color: 'var(--color-primary)', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>Cambiar</button>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 600, marginBottom: '0.5rem' }}>Motivo del Ajuste</label>
                <select className="input" value={reason} onChange={(e) => setReason(e.target.value)} style={{ width: '100%' }}>
                  <option value="Merma">Merma (Pérdida/Rotura)</option>
                  <option value="Caducidad">Caducidad</option>
                  <option value="Devolución">Devolución</option>
                  <option value="Corrección">Corrección de Inventario</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 600, marginBottom: '0.5rem' }}>Cantidad (Usa negativo - para restar)</label>
                <input 
                  type="number" 
                  className="input" 
                  placeholder="-1" 
                  value={quantity} 
                  onChange={(e) => setQuantity(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 600, marginBottom: '0.5rem' }}>Notas (Opcional)</label>
                <textarea 
                  className="input" 
                  rows="2"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  style={{ width: '100%', resize: 'vertical' }}
                />
              </div>
            </>
          )}

          <div style={{ marginTop: '1rem', display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-outline" onClick={onClose} disabled={loading}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={!selectedProduct || !quantity || loading}>
              {loading ? 'Guardando...' : 'Guardar Ajuste'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
