import React, { useEffect, useState } from "react";
import { useInventoryStore } from "../store/inventoryStore";
import { useUIStore } from "../store/uiStore";
import {
  Plus,
  Search,
  Edit,
  Trash2,
  Camera,
  Tags,
  AlertTriangle,
  Settings2,
} from "lucide-react";
import Scanner from "../components/Scanner";
import AddProductModal from "../components/AddProductModal";
import EditProductModal from "../components/EditProductModal";
import CategoryManagerModal from "../components/CategoryManagerModal";
import ConfirmDialog from "../components/ConfirmDialog";
import InventoryMovements from "../components/InventoryMovements";
import InventoryAdjustmentModal from "../components/InventoryAdjustmentModal";

export default function Inventory() {
  const {
    products,
    fetchProducts,
    fetchCategories,
    loading,
    error,
    deleteProduct,
  } = useInventoryStore();
  const { showToast } = useUIStore();
  const [showMovements, setShowMovements] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [showScanner, setShowScanner] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);

  // Estados para Edición y Eliminación
  const [editingProduct, setEditingProduct] = useState(null);
  const [deletingProduct, setDeletingProduct] = useState(null);

  useEffect(() => {
    fetchProducts();
    fetchCategories();
  }, [fetchProducts, fetchCategories]);

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.barcode || "").includes(searchTerm),
  );

  const handleDeleteConfirm = async () => {
    if (!deletingProduct) return;
    try {
      await deleteProduct(deletingProduct.id);
      showToast("Producto archivado.");
    } catch {
      showToast("Error al eliminar producto", "error");
    } finally {
      setDeletingProduct(null);
    }
  };

  return (
    <div className="page flex flex-col">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 xl:mb-8 animate-entry">
        <div>
          <h1 className="text-xl xl:text-4xl font-extrabold tracking-tight text-[var(--color-text-main)]">
            Inventario
          </h1>
          <p className="text-[var(--color-text-muted)] text-xs xl:text-base mt-0.5">
            Administra tus productos y categorías
          </p>
        </div>
        <div className="flex gap-2 xl:gap-3 flex-wrap">
          <button
            className="btn btn-outline"
            onClick={() => setShowMovements(true)}
          >
            Movimientos
          </button>
          <button
            className="btn btn-outline"
            onClick={() => setShowAdjustmentModal(true)}
          >
            <Settings2 size={16} /> Ajustar
          </button>
          <button
            className="btn btn-outline"
            onClick={() => setShowCategoryModal(true)}
          >
            <Tags size={16} /> Categorías
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => setShowScanner(true)}
          >
            <Camera size={16} /> Escanear
          </button>
          <button
            className="btn btn-primary"
            onClick={() => setShowAddModal(true)}
          >
            <Plus size={16} /> Nuevo
          </button>
        </div>
      </div>

      {showMovements && (
        <InventoryMovements onClose={() => setShowMovements(false)} />
      )}
      {showAddModal && (
        <AddProductModal
          onClose={() => setShowAddModal(false)}
          initialBarcode={searchTerm}
        />
      )}
      {showCategoryModal && (
        <CategoryManagerModal onClose={() => setShowCategoryModal(false)} />
      )}
      {showAdjustmentModal && (
        <InventoryAdjustmentModal
          products={products}
          onClose={() => setShowAdjustmentModal(false)}
          onRefresh={fetchProducts}
        />
      )}
      {editingProduct && (
        <EditProductModal
          product={editingProduct}
          onClose={() => setEditingProduct(null)}
        />
      )}
      {deletingProduct && (
        <ConfirmDialog
          title="Archivar producto"
          message={`¿Deseas archivar "${deletingProduct.name}"? El historial de ventas se conservará.`}
          onConfirm={handleDeleteConfirm}
          onClose={() => setDeletingProduct(null)}
        />
      )}

      {showScanner && (
        <Scanner
          onScan={(barcode) => {
            setSearchTerm(barcode);
            setShowScanner(false);
          }}
          onClose={() => setShowScanner(false)}
        />
      )}

      {/* Buscador */}
      <div
        className="mb-3 xl:mb-6 animate-entry"
        style={{ animationDelay: "50ms" }}
      >
        <div className="flex items-center bg-[var(--color-bg-card)] rounded-xl px-3 xl:px-6 py-2 xl:py-3 border border-[var(--color-border)] focus-within:ring-1 focus-within:ring-[var(--color-text-main)] focus-within:border-[var(--color-text-main)] transition-all">
          <Search
            size={18}
            className="text-[var(--color-text-muted)] mr-2 xl:mr-4 xl:w-6 xl:h-6"
          />
          <input
            type="text"
            className="w-full bg-transparent outline-none text-[var(--color-text-main)] placeholder-[var(--color-text-muted)] text-sm xl:text-lg font-medium"
            placeholder="Buscar por nombre o código..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="error-message">
          {error} <button onClick={fetchProducts}>Reintentar</button>
        </p>
      )}
      {/* Tabla de productos - Desktop */}
      <div
        className="flex-1 bg-[var(--color-bg-card)] rounded-xl border border-[var(--color-border)] overflow-hidden flex-col hidden xl:flex animate-entry"
        style={{ animationDelay: "100ms" }}
      >
        <div className="table-responsive flex-1 overflow-y-auto">
          <table className="w-full border-collapse min-w-[800px]">
            <thead className="bg-[var(--color-bg-alt)] sticky top-0 z-10">
              <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-text-muted)] text-xs font-bold uppercase tracking-wider">
                <th className="px-6 py-4">Código de Barras</th>
                <th className="px-6 py-4">Producto</th>
                <th className="px-6 py-4">Categoría</th>
                <th className="px-6 py-4">Precio</th>
                <th className="px-6 py-4">Stock</th>
                <th className="px-6 py-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan="6"
                    style={{ padding: "2rem", textAlign: "center" }}
                  >
                    Cargando...
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td
                    colSpan="6"
                    style={{ padding: "3rem", textAlign: "center" }}
                  >
                    <p
                      style={{
                        color: "var(--color-text-muted)",
                        marginBottom: "1rem",
                      }}
                    >
                      No se encontraron productos.
                    </p>
                    {searchTerm && (
                      <button
                        className="btn btn-primary"
                        onClick={() => setShowAddModal(true)}
                      >
                        <Plus size={18} /> Agregar "{searchTerm}" como nuevo
                        producto
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => {
                  const minStock =
                    product.min_stock !== null ? product.min_stock : 10;
                  const isLowStock = product.stock <= minStock;
                  return (
                    <tr
                      key={product.id}
                      className="border-b border-[var(--color-border)] hover:bg-[var(--color-bg-alt)] transition-colors group"
                    >
                      <td className="px-6 py-4 text-[var(--color-text-muted)] font-medium text-sm">
                        {product.barcode}
                      </td>
                      <td className="px-6 py-4 font-bold text-[var(--color-text-main)] text-base">
                        <div className="flex items-center gap-2">
                          {product.name}
                          {isLowStock && (
                            <AlertTriangle
                              size={16}
                              style={{ color: "var(--color-red-text)" }}
                              title={`Stock bajo (Mínimo: ${minStock})`}
                            />
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className="px-3 py-1 rounded-full text-xs font-bold tracking-wide"
                          style={{
                            backgroundColor: "var(--color-blue-bg)",
                            color: "var(--color-blue-text)",
                          }}
                        >
                          {product.category}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-extrabold text-[var(--color-text-main)]">
                        ${product.price.toFixed(2)}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className="px-3 py-1 rounded-full text-xs font-bold tracking-wide"
                          style={
                            isLowStock
                              ? {
                                  backgroundColor: "var(--color-red-bg)",
                                  color: "var(--color-red-text)",
                                }
                              : {
                                  backgroundColor: "var(--color-green-bg)",
                                  color: "var(--color-green-text)",
                                }
                          }
                          title={
                            isLowStock
                              ? `Advertencia: El stock está por debajo del mínimo de ${minStock}`
                              : "Stock adecuado"
                          }
                        >
                          {product.stock}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex gap-2 justify-end opacity-100 transition-opacity">
                          <button
                            className="p-2 bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-main)] hover:bg-[var(--color-border)] rounded-lg transition-all"
                            onClick={() => setEditingProduct(product)}
                            title="Editar producto"
                          >
                            <Edit size={16} />
                          </button>
                          <button
                            className="p-2 bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-red-text)] hover:bg-[var(--color-red-bg)] rounded-lg transition-all"
                            onClick={() => setDeletingProduct(product)}
                            title="Eliminar producto"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Lista de productos - Mobile */}
      <div
        className="flex-1 overflow-y-auto xl:hidden space-y-2 animate-entry"
        style={{ animationDelay: "100ms" }}
      >
        {loading ? (
          <div className="text-center text-[var(--color-text-muted)] py-8 text-sm">
            Cargando...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-[var(--color-text-muted)] text-sm mb-3">
              No se encontraron productos.
            </p>
            {searchTerm && (
              <button
                className="btn btn-primary"
                onClick={() => setShowAddModal(true)}
              >
                <Plus size={14} className="inline mr-1" /> Agregar "{searchTerm}
                "
              </button>
            )}
          </div>
        ) : (
          filteredProducts.map((product) => {
            const minStock =
              product.min_stock !== null ? product.min_stock : 10;
            const isLowStock = product.stock <= minStock;
            return (
              <div
                key={product.id}
                className="bg-[var(--color-bg-card)] border border-[var(--color-border)] rounded-xl p-3"
              >
                <div className="flex justify-between items-start mb-1.5">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-[var(--color-text-main)] text-sm truncate">
                        {product.name}
                      </span>
                      {isLowStock && (
                        <AlertTriangle
                          size={12}
                          style={{ color: "var(--color-red-text)" }}
                          className="shrink-0"
                        />
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5 truncate">
                      {product.barcode}
                    </p>
                  </div>
                  <div className="flex gap-1.5 shrink-0 ml-2">
                    <button
                      className="p-1.5 text-[var(--color-text-muted)] hover:text-[var(--color-text-main)] hover:bg-[var(--color-border)] rounded-lg transition-all"
                      onClick={() => setEditingProduct(product)}
                    >
                      <Edit size={14} />
                    </button>
                    <button
                      className="p-1.5 text-[var(--color-text-muted)] hover:text-[var(--color-red-text)] hover:bg-[var(--color-red-bg)] rounded-lg transition-all"
                      onClick={() => setDeletingProduct(product)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                      style={{
                        backgroundColor: "var(--color-blue-bg)",
                        color: "var(--color-blue-text)",
                      }}
                    >
                      {product.category}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                      style={
                        isLowStock
                          ? {
                              backgroundColor: "var(--color-red-bg)",
                              color: "var(--color-red-text)",
                            }
                          : {
                              backgroundColor: "var(--color-green-bg)",
                              color: "var(--color-green-text)",
                            }
                      }
                    >
                      Stock: {product.stock}
                    </span>
                  </div>
                  <span className="font-extrabold text-[var(--color-text-main)] text-base">
                    ${product.price.toFixed(2)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
