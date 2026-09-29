import React, { useState } from "react";
import { useInventoryStore } from "../store/inventoryStore";
import { errorMessage } from "../lib/domain";
import Scanner from "./Scanner";
import { Camera } from "lucide-react";
import { useUIStore } from "../store/uiStore";

export default function AddProductModal({ onClose, initialBarcode = "" }) {
  const { categories, addProduct, createCategory } = useInventoryStore();
  const { showToast } = useUIStore();
  const [showScanner, setShowScanner] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isNewCategory, setIsNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");

  const [formData, setFormData] = useState({
    barcode: initialBarcode,
    name: "",
    category_id: "",
    price: "",
    unit_cost: "",
    stock: "",
    min_stock: "",
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      let finalCategoryId = formData.category_id;

      // Si el usuario está creando una categoría nueva
      if (isNewCategory && newCategoryName.trim() !== "") {
        const newCat = await createCategory(newCategoryName.trim());
        finalCategoryId = newCat.id;
      }

      await addProduct({
        barcode: formData.barcode,
        name: formData.name,
        category_id: finalCategoryId || null,
        price: formData.price,
        unit_cost: formData.unit_cost,
        stock: parseInt(formData.stock, 10),
        min_stock: formData.min_stock ? parseInt(formData.min_stock, 10) : 10,
      });
      showToast("Producto guardado correctamente.");
      onClose();
    } catch (error) {
      showToast(errorMessage(error), "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      {showScanner && (
        <Scanner
          onScan={(code) => {
            setFormData({ ...formData, barcode: code });
            setShowScanner(false);
          }}
          onClose={() => setShowScanner(false)}
        />
      )}

      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Nuevo Producto</h2>
          <button
            onClick={onClose}
            className="mobile-close-btn"
            style={{ display: "block" }}
          >
            ×
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", flex: 1 }}
        >
          <div className="modal-body">
            <div className="form-group">
              <label>Código de Barras</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  className="input"
                  value={formData.barcode}
                  onChange={(e) =>
                    setFormData({ ...formData, barcode: e.target.value })
                  }
                />
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowScanner(true)}
                >
                  <Camera size={20} />
                </button>
              </div>
            </div>

            <div className="form-group">
              <label>Nombre del Producto</label>
              <input
                type="text"
                required
                className="input"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
              />
            </div>

            <div className="form-group">
              <div
                className="flex justify-between items-center"
                style={{ marginBottom: "0.25rem" }}
              >
                <label style={{ margin: 0 }}>Categoría</label>
                <button
                  type="button"
                  onClick={() => setIsNewCategory(!isNewCategory)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--color-primary)",
                    cursor: "pointer",
                    fontSize: "0.875rem",
                  }}
                >
                  {isNewCategory ? "Seleccionar existente" : "+ Crear nueva"}
                </button>
              </div>

              {isNewCategory ? (
                <input
                  type="text"
                  required
                  placeholder="Nombre de la nueva categoría"
                  className="input"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                />
              ) : (
                <select
                  className="input"
                  required
                  value={formData.category_id}
                  onChange={(e) =>
                    setFormData({ ...formData, category_id: e.target.value })
                  }
                >
                  <option value="">Seleccione una categoría</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="form-row">
              <div className="form-group" style={{ flex: 1 }}>
                <label>Precio de Venta ($)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  className="input"
                  value={formData.price}
                  onChange={(e) =>
                    setFormData({ ...formData, price: e.target.value })
                  }
                />
              </div>
              <div className="form-group" style={{ flex: 1 }}>
                <label>Stock Inicial</label>
                <input
                  type="number"
                  required
                  className="input"
                  value={formData.stock}
                  onChange={(e) =>
                    setFormData({ ...formData, stock: e.target.value })
                  }
                />
              </div>
            </div>

            <label className="field">
              Costo inicial por unidad (opcional)
              <input
                className="input"
                inputMode="decimal"
                value={formData.unit_cost}
                onChange={(e) =>
                  setFormData({ ...formData, unit_cost: e.target.value })
                }
              />
              <small>Déjalo vacío si todavía no conoces el costo.</small>
            </label>
            <div className="form-group">
              <label>Alerta de Stock Bajo (Mínimo)</label>
              <input
                type="number"
                className="input"
                placeholder="Ej. 10 (Avisará cuando queden menos)"
                value={formData.min_stock}
                onChange={(e) =>
                  setFormData({ ...formData, min_stock: e.target.value })
                }
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
            >
              {loading ? "Guardando..." : "Guardar Producto"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
