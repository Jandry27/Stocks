import { useEffect, useState } from "react";
import { useInventoryStore } from "../store/inventoryStore";
import { readProductFile, normalizeImportRows } from "../lib/productImport";
import { money } from "../lib/domain";
import { useRecordedOperation } from "../hooks/useRecordedOperation";
import OperationNotice from "./OperationNotice";
export default function ProductImport() {
  const inventory = useInventoryStore(),
    op = useRecordedOperation("import");
  const [preview, setPreview] = useState(null),
    [reading, setReading] = useState(false),
    [message, setMessage] = useState("");
  const fetchProducts = inventory.fetchProducts;
  useEffect(() => {
    void fetchProducts();
  }, [fetchProducts]);
  async function choose(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setReading(true);
    op.setError("");
    setMessage("");
    setPreview(null);
    try {
      setPreview(
        normalizeImportRows(await readProductFile(file), inventory.products),
      );
    } catch (e) {
      op.setError(e.message);
    } finally {
      setReading(false);
      e.target.value = "";
    }
  }
  function template() {
    const blob = new Blob(
      [
        "\uFEFFcodigo;nombre;precio;stock;minimo;costo;categoria\n7891234567890;Producto de ejemplo;1,50;10;3;1,00;Abarrotes\n",
      ],
      { type: "text/csv;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = "plantilla-productos.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function confirm() {
    const result = await op.run("import_products", { p_rows: preview?.rows });
    if (result) {
      setMessage(`${result.count} productos importados.`);
      setPreview(null);
      await fetchProducts();
    }
  }
  return (
    <section className="surface">
      <h2>Importar catálogo</h2>
      <p className="muted">
        Carga productos nuevos desde Excel (.xlsx, primera hoja) o CSV. Hasta
        500 por archivo. Los códigos existentes no se sobrescriben.
      </p>
      <button className="btn btn-outline" onClick={template}>
        Descargar plantilla CSV
      </button>
      <label className="field purchase-payment">
        Archivo de productos
        <input
          className="receipt-input"
          type="file"
          accept=".xlsx,.csv"
          disabled={
            op.locked ||
            reading ||
            inventory.loading ||
            Boolean(inventory.error)
          }
          onChange={choose}
        />
      </label>
      <p className="muted">
        Columnas: codigo, nombre, precio, stock, minimo, costo y categoria. En
        Excel, configura codigo como Texto para conservar ceros iniciales. Deja
        costo vacío si no lo conoces.
      </p>
      {inventory.error && <p className="error-message">{inventory.error}</p>}
      {reading && <p role="status">Leyendo archivo…</p>}
      {preview && (
        <>
          <h3>Vista previa · {preview.rows.length} productos válidos</h3>
          {preview.errors.length > 0 && (
            <div role="alert" className="error-message">
              <strong>
                Corrige {preview.errors.length} errores antes de importar.
              </strong>
              {preview.errors.slice(0, 20).map((e) => (
                <p key={e}>{e}</p>
              ))}
            </div>
          )}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Producto</th>
                  <th>Precio</th>
                  <th>Stock</th>
                  <th>Costo</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.slice(0, 20).map((r) => (
                  <tr key={r.barcode}>
                    <td>{r.barcode}</td>
                    <td>{r.name}</td>
                    <td>{money(r.price)}</td>
                    <td>{r.stock}</td>
                    <td>
                      {r.unit_cost == null ? "Sin costo" : money(r.unit_cost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.rows.length > 20 && (
            <p className="muted">Se muestran los primeros 20 productos.</p>
          )}
        </>
      )}
      <OperationNotice operation={op} />
      {message && (
        <p className="success-message" role="status">
          {message}
        </p>
      )}
      <button
        className="btn btn-primary full"
        disabled={
          op.busy ||
          reading ||
          (!op.pending && (!preview?.rows.length || preview.errors.length > 0))
        }
        onClick={confirm}
      >
        {op.busy
          ? "Importando…"
          : op.pending
            ? "Verificar importación"
            : "Confirmar importación"}
      </button>
    </section>
  );
}
