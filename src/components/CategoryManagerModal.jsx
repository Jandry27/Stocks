import React, { useState } from "react";
import { useInventoryStore } from "../store/inventoryStore";
import { useUIStore } from "../store/uiStore";
import { Trash2, Plus, Check, X, Edit2 } from "lucide-react";

export default function CategoryManagerModal({ onClose }) {
  const { categories, createCategory, updateCategory, deleteCategory } =
    useInventoryStore();
  const { showToast } = useUIStore();

  const [newCategoryName, setNewCategoryName] = useState("");
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;

    setLoading(true);
    try {
      await createCategory(newCategoryName.trim());
      showToast(`Categoría "${newCategoryName}" creada.`);
      setNewCategoryName("");
    } catch {
      showToast("Error al crear la categoría.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateCategory = async (id) => {
    if (!editName.trim()) return;
    setLoading(true);
    try {
      await updateCategory(id, editName.trim());
      setEditingId(null);
      showToast("Categoría actualizada.");
    } catch {
      showToast("Error al actualizar.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCategory = async (id) => {
    if (!confirm("¿Eliminar esta categoría?")) return;
    try {
      await deleteCategory(id);
      showToast("Categoría eliminada.");
    } catch {
      showToast("Error al eliminar.", "error");
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Gestión de Categorías</h2>
          <button
            onClick={onClose}
            className="mobile-close-btn"
            style={{ display: "block" }}
          >
            ×
          </button>
        </div>

        <div className="modal-body">
          <form
            onSubmit={handleAddCategory}
            className="form-group"
            style={{
              flexDirection: "row",
              gap: "0.5rem",
              alignItems: "center",
            }}
          >
            <input
              type="text"
              className="input"
              placeholder="Nueva categoría..."
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              required
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
              style={{ padding: "0.75rem" }}
            >
              <Plus size={20} />
            </button>
          </form>

          <div
            style={{
              marginTop: "1rem",
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-md)",
              overflow: "hidden",
            }}
          >
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {categories.map((cat, index) => (
                <li
                  key={cat.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "1rem",
                    borderBottom:
                      index < categories.length - 1
                        ? "1px solid var(--color-border)"
                        : "none",
                    backgroundColor: "var(--color-bg-card)",
                  }}
                >
                  {editingId === cat.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleUpdateCategory(cat.id);
                      }}
                      style={{ display: "flex", gap: "0.5rem", width: "100%" }}
                    >
                      <input
                        type="text"
                        className="input"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        autoFocus
                        style={{ padding: "0.5rem" }}
                      />
                      <button
                        type="submit"
                        className="btn btn-primary"
                        style={{ padding: "0.5rem" }}
                        disabled={loading}
                      >
                        <Check size={16} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ padding: "0.5rem" }}
                        onClick={() => setEditingId(null)}
                      >
                        <X size={16} />
                      </button>
                    </form>
                  ) : (
                    <>
                      <span style={{ fontWeight: "500" }}>{cat.name}</span>
                      <div className="flex gap-2">
                        <button
                          className="btn btn-outline"
                          style={{
                            padding: "0.4rem",
                            border: "none",
                            color: "var(--color-primary)",
                          }}
                          onClick={() => {
                            setEditingId(cat.id);
                            setEditName(cat.name);
                          }}
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          className="btn btn-outline"
                          style={{
                            padding: "0.4rem",
                            border: "none",
                            color: "var(--color-danger)",
                          }}
                          onClick={() => handleDeleteCategory(cat.id)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
              {categories.length === 0 && (
                <li
                  style={{
                    padding: "2rem",
                    textAlign: "center",
                    color: "var(--color-text-muted)",
                  }}
                >
                  No hay categorías
                </li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
