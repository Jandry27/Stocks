import { cents, integer } from "./domain.js";
const aliases = {
  codigo: "barcode",
  codigodebarras: "barcode",
  barcode: "barcode",
  nombre: "name",
  name: "name",
  precio: "price",
  price: "price",
  stock: "stock",
  existencias: "stock",
  minimo: "min_stock",
  minstock: "min_stock",
  costo: "unit_cost",
  unitcost: "unit_cost",
  categoria: "category",
  category: "category",
};
export function normalizeImportRows(matrix, existing = []) {
  if (matrix.length < 2 || matrix.length > 501)
    throw new Error(
      "El archivo debe contener entre 1 y 500 productos y una fila de encabezados.",
    );
  const headers = matrix[0].map(
    (v) =>
      aliases[
        String(v ?? "")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/[^a-z]/g, "")
      ],
  );
  for (const key of ["barcode", "name", "price"])
    if (!headers.includes(key))
      throw new Error("Faltan columnas obligatorias: codigo, nombre y precio.");
  if (headers.filter(Boolean).length !== new Set(headers.filter(Boolean)).size)
    throw new Error("Hay columnas repetidas.");
  const seen = new Set(existing.map((p) => String(p.barcode))),
    rows = [],
    errors = [];
  matrix.slice(1).forEach((cells, index) => {
    try {
      const raw = Object.fromEntries(
        headers.map((key, i) => [key, cells[i] ?? ""]),
      );
      const barcode = String(raw.barcode).trim(),
        name = String(raw.name).trim();
      if (!barcode || barcode.length > 100 || !name || name.length > 160)
        throw new Error("Revisa el código y nombre.");
      if (seen.has(barcode))
        throw new Error(`El código ${barcode} está repetido o ya existe.`);
      if (typeof raw.barcode === "number" && !Number.isSafeInteger(raw.barcode))
        throw new Error("El código debe guardarse como texto en Excel.");
      const row = {
        barcode,
        name,
        price: cents(String(raw.price)) / 100,
        stock: integer(raw.stock === "" || raw.stock == null ? 0 : raw.stock),
        min_stock: integer(
          raw.min_stock === "" || raw.min_stock == null ? 10 : raw.min_stock,
        ),
        unit_cost:
          raw.unit_cost === "" || raw.unit_cost == null
            ? null
            : cents(String(raw.unit_cost)) / 100,
        category: String(raw.category ?? "").trim(),
      };
      if (row.category.length > 120)
        throw new Error("La categoría supera 120 caracteres.");
      seen.add(barcode);
      rows.push(row);
    } catch (e) {
      errors.push(`Fila ${index + 2}: ${e.message}`);
    }
  });
  return { rows, errors };
}
export async function readProductFile(file) {
  if (file.size > 2 * 1024 * 1024)
    throw new Error(
      "El archivo supera 2 MB. Divide el catálogo en archivos de hasta 500 productos.",
    );
  if (file.name.toLowerCase().endsWith(".xlsx")) {
    const { readSheet: read } = await import("read-excel-file/browser");
    return read(file);
  }
  if (file.name.toLowerCase().endsWith(".csv")) {
    const { default: Papa } = await import("papaparse");
    const result = Papa.parse(await file.text(), { skipEmptyLines: "greedy" });
    if (result.errors.some((e) => e.code !== "UndetectableDelimiter"))
      throw new Error("No se pudo leer el CSV. Revisa comillas y columnas.");
    return result.data;
  }
  throw new Error("Selecciona un archivo Excel .xlsx o CSV.");
}
