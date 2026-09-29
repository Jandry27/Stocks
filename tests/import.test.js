import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeImportRows,
  readProductFile,
} from "../src/lib/productImport.js";
test("importación conserva ceros, coma decimal y costo desconocido", () => {
  const result = normalizeImportRows([
    ["Código", "Nombre", "Precio", "Stock", "Costo"],
    ["00123", "Arroz", "1,50", 2, ""],
  ]);
  assert.deepEqual(result.errors, []);
  assert.equal(result.rows[0].barcode, "00123");
  assert.equal(result.rows[0].price, 1.5);
  assert.equal(result.rows[0].unit_cost, null);
});
test("importación bloquea duplicados, decimales adicionales y cantidades fraccionarias", () => {
  const h = ["codigo", "nombre", "precio", "stock"];
  for (const row of [
    ["EXISTE", "a", 1, 1],
    ["nuevo", "a", 1.005, 1],
    ["nuevo", "a", 1, 1.5],
  ])
    assert.equal(
      normalizeImportRows([h, row], [{ barcode: "EXISTE" }]).errors.length,
      1,
    );
  assert.equal(
    normalizeImportRows([h, ["A", "a", 1, 1], ["A", "b", 1, 1]]).errors.length,
    1,
  );
  assert.throws(() =>
    normalizeImportRows([
      ["nombre", "precio"],
      ["a", 1],
    ]),
  );
});
test("CSV con punto y coma respeta nombres entre comillas y coma decimal", async () => {
  const file = {
    name: "catalogo.csv",
    size: 100,
    text: async () => 'codigo;nombre;precio\n001;"Arroz; especial";1,50\n',
  };
  const data = normalizeImportRows(await readProductFile(file));
  assert.equal(data.rows[0].name, "Arroz; especial");
  assert.equal(data.rows[0].price, 1.5);
});
