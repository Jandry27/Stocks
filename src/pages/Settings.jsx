import { useState } from "react";
import { useAuthStore } from "../store/authStore";
import ProductImport from "../components/ProductImport";
import StaffManager from "../components/StaffManager";
import { errorMessage } from "../lib/domain";
export default function Settings() {
  const { storeSettings, updateStoreSettings } = useAuthStore();
  const [tab, setTab] = useState("store");
  const [form, setForm] = useState({
    store_name: storeSettings?.store_name || "",
    store_address: storeSettings?.store_address || "",
    store_ruc: storeSettings?.store_ruc || "",
    store_logo: storeSettings?.store_logo || null,
  });
  const [saving, setSaving] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await updateStoreSettings(form);
      setMessage("Datos de la tienda guardados.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }
  async function uploadLogo(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 2 * 1024 * 1024
    ) {
      setError("Selecciona una imagen PNG, JPG o WebP de hasta 2 MB.");
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const scale = Math.min(250 / img.width, 250 / img.height, 1);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      setForm((value) => ({
        ...value,
        store_logo: canvas.toDataURL("image/webp", 0.8),
      }));
      setError("");
    } catch {
      setError("No se pudo leer esa imagen.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return (
    <div className="page narrow">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Tu negocio / Configuración</p>
          <h1>Mi tienda</h1>
          <p>Estos datos aparecen en los comprobantes.</p>
        </div>
      </header>
      <div className="tab-bar" aria-label="Configuración">
        {[
          ["store", "Datos de tienda"],
          ["import", "Importar productos"],
          ["staff", "Cajeros"],
        ].map(([key, label]) => (
          <button
            key={key}
            className={`btn ${tab === key ? "btn-primary" : "btn-outline"}`}
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div hidden={tab !== "store"}>
        <form className="surface" onSubmit={save}>
          <fieldset disabled={saving}>
            <label className="field">
              Logo de la tienda
              {form.store_logo && (
                <img
                  src={form.store_logo}
                  alt="Logo actual"
                  width="72"
                  height="72"
                />
              )}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={uploadLogo}
              />
            </label>
            {[
              ["store_name", "Nombre comercial", 120],
              ["store_ruc", "Identificación del negocio", 30],
              ["store_address", "Dirección", 300],
            ].map(([key, label, max]) => (
              <label className="field" key={key}>
                {label}
                <input
                  className="input"
                  required={key === "store_name"}
                  maxLength={max}
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </label>
            ))}
            {error && (
              <p role="alert" className="error-message">
                {error}
              </p>
            )}
            {message && (
              <p role="status" className="success-message">
                {message}
              </p>
            )}
            <button className="btn btn-primary">
              {saving ? "Guardando…" : "Guardar cambios"}
            </button>
          </fieldset>
        </form>
        <section className="surface">
          <h2>Tu tienda, lista para empezar</h2>
          <ol>
            <li>Guarda los datos y logo que aparecerán en tus comprobantes.</li>
            <li>
              Importa tu catálogo o crea los productos en Inventario. Incluye
              costos para estimar el margen.
            </li>
            <li>
              Crea una cuenta para cada cajero y entrega su acceso de forma
              privada.
            </li>
            <li>
              Abre la caja con el efectivo inicial y realiza una venta de
              prueba.
            </li>
            <li>
              Revisa Ventas y cierra la caja contando el efectivo disponible.
            </li>
          </ol>
        </section>
      </div>
      <div hidden={tab !== "import"}>
        <ProductImport />
      </div>
      <div hidden={tab !== "staff"}>
        <StaffManager />
      </div>
    </div>
  );
}
