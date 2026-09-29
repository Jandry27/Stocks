import React from 'react';
import { Minus, Plus, X } from 'lucide-react';

export default function CartItem({ item, onUpdateQuantity, onRemove }) {
  return (
    <div className="cart-item">
      <div className="cart-item-info">
        <span className="cart-item-name">{item.product_name}</span>
        <span className="cart-item-price">${item.unit_price.toFixed(2)} c/u</span>
      </div>
      
      <div className="cart-item-controls">
        <div className="cart-qty-controls">
          <button 
            className="cart-qty-btn"
            onClick={() => onUpdateQuantity(item.product_id, item.quantity - 1)}
          >
            <Minus size={14} />
          </button>
          <span className="cart-qty-value">{item.quantity}</span>
          <button 
            className="cart-qty-btn"
            onClick={() => {
              if (item.quantity < item.max_stock) {
                onUpdateQuantity(item.product_id, item.quantity + 1);
              }
            }}
            disabled={item.quantity >= item.max_stock}
          >
            <Plus size={14} />
          </button>
        </div>
        
        <span className="cart-item-subtotal">${item.subtotal.toFixed(2)}</span>
        
        <button 
          className="cart-remove-btn"
          onClick={() => onRemove(item.product_id)}
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
