import test from "node:test";
import assert from "node:assert/strict";
import { createSalesStore } from "../src/store/salesCore.js";
import { cents, integer, dayRange } from "../src/lib/domain.js";
function setup(rpc = async () => ({ data: { id: "sale-1" }, error: null })) {
  const memory = new Map(),
    calls = [];
  const storage = {
    getItem: (k) => memory.get(k),
    setItem: (k, v) => memory.set(k, v),
    removeItem: (k) => memory.delete(k),
  };
  let user = "user-a",
    register = "register-a",
    id = 0;
  const client = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return rpc(name, args);
    },
  };
  const store = createSalesStore(client, {
    getUser: () => user,
    getRegister: () => register,
    storage,
    uuid: () => `request-${++id}`,
  });
  return {
    store,
    calls,
    memory,
    storage,
    client,
    setUser: (v) => (user = v),
    setRegister: (v) => (register = v),
  };
}
const product = { id: 1, name: "Arroz", barcode: "123", price: 0.1, stock: 3 };
test("bloquea cantidades inválidas y sobreventa", () => {
  const { store } = setup();
  store.getState().addToCart(product);
  for (const n of [4, -1, 1.5, NaN, Infinity])
    assert.ok(store.getState().updateQuantity(1, n).error);
  assert.equal(store.getState().cart[0].quantity, 1);
});
test("total monetario exacto en centavos", () => {
  const { store } = setup();
  store.getState().addToCart(product);
  store.getState().updateQuantity(1, 3);
  assert.equal(store.getState().getCartTotal(), 0.3);
});
test("intercambiar carrito conserva ambas ventas", () => {
  const { store } = setup();
  store.getState().addToCart(product);
  store.getState().holdCurrentCart();
  store.getState().addToCart({ ...product, id: 2 });
  store.getState().restoreCart(0);
  assert.equal(store.getState().cart[0].product_id, 1);
  assert.equal(store.getState().heldCarts[0].cart[0].product_id, 2);
});
test("exige caja y efectivo suficiente antes de enviar", async () => {
  const t = setup();
  t.store.getState().addToCart(product);
  assert.ok((await t.store.getState().completeSale("cash", 0)).error);
  t.setRegister(null);
  assert.ok((await t.store.getState().completeSale("card")).error);
  assert.equal(t.calls.length, 0);
});
test("usa una única RPC y vacía carrito solo tras confirmación", async () => {
  const t = setup();
  t.store.getState().addToCart(product);
  assert.ok((await t.store.getState().completeSale("cash", 1)).success);
  assert.equal(t.calls[0].name, "complete_sale");
  assert.equal(t.calls.length, 1);
  assert.equal(t.store.getState().cart.length, 0);
  assert.equal(t.memory.size, 0);
});
test("error de red conserva venta y reintenta la misma identidad", async () => {
  let attempts = 0;
  const t = setup(async () =>
    ++attempts === 1
      ? { error: { message: "network" } }
      : { data: { id: "s" } },
  );
  t.store.getState().addToCart(product);
  await t.store.getState().completeSale("cash", 1);
  assert.equal(t.store.getState().cart.length, 1);
  assert.ok(t.store.getState().pending);
  assert.ok(t.store.getState().updateQuantity(1, 2).error);
  assert.ok((await t.store.getState().completeSale()).success);
  assert.deepEqual(t.calls[0].args, t.calls[1].args);
});
test("rechazo transaccional permite corregir el carrito", async () => {
  const t = setup(async () => ({
    error: { code: "P0001", message: "Existencias insuficientes." },
  }));
  t.store.getState().addToCart(product);
  const result = await t.store.getState().completeSale("cash", 1);
  assert.equal(result.error, "Existencias insuficientes.");
  assert.equal(t.store.getState().pending, null);
  assert.equal(t.store.getState().cart.length, 1);
});
test("doble envío no dispara dos solicitudes concurrentes", async () => {
  let release;
  const t = setup(() => new Promise((r) => (release = r)));
  t.store.getState().addToCart(product);
  const first = t.store.getState().completeSale("cash", 1);
  assert.ok((await t.store.getState().completeSale("cash", 1)).error);
  release({ data: { id: "s" } });
  await first;
  assert.equal(t.calls.length, 1);
});
test("respuesta tardía no restaura datos después del cambio de sesión", async () => {
  let release;
  const t = setup(() => new Promise((r) => (release = r)));
  t.store.getState().addToCart(product);
  const first = t.store.getState().completeSale("cash", 1);
  t.store.getState().reset();
  t.setUser("user-b");
  release({ data: { id: "s" } });
  await first;
  assert.equal(t.store.getState().lastSale, null);
  assert.equal(t.store.getState().cart.length, 0);
});
test("venta pendiente sobrevive al reinicio y está separada por usuario", async () => {
  const t = setup(async () => ({ error: { message: "network" } }));
  t.store.getState().addToCart(product);
  await t.store.getState().completeSale("cash", 1);
  t.store.getState().reset();
  t.setUser("user-b");
  t.store.getState().restorePending();
  assert.equal(t.store.getState().pending, null);
  t.setUser("user-a");
  t.store.getState().restorePending();
  assert.equal(t.store.getState().cart[0].product_id, 1);
});
test("fechas Ecuador usan límite superior exclusivo", () => {
  assert.deepEqual(dayRange("2026-09-29"), {
    start: "2026-09-29T05:00:00.000Z",
    end: "2026-09-30T05:00:00.000Z",
  });
  assert.throws(() => dayRange("2026-02-30"));
});
test("valida importes y cantidades no finitos", () => {
  for (const v of [null, "", NaN, Infinity, -1]) assert.throws(() => cents(v));
  assert.throws(() => integer(1.5));
  assert.equal(cents(1.005), 101);
});

test("importes con coma y punto son equivalentes; formatos ambiguos se rechazan", () => {
  for (const value of ["1,50", "1.50", " 1,50 "])
    assert.equal(cents(value), 150);
  assert.equal(cents(",50"), 50);
  for (const value of [
    " ",
    "1,2,3",
    "1.234,56",
    "1,234.56",
    "1e2",
    "0x10",
    "-1",
    "1,005",
    "1,",
    "NaN",
  ])
    assert.throws(() => cents(value), value);
});

test("efectivo decimal con coma llega normalizado al servidor", async () => {
  const t = setup();
  t.store.getState().addToCart({ ...product, price: 1.25 });
  assert.ok((await t.store.getState().completeSale("cash", "1,50")).success);
  assert.equal(t.calls[0].args.p_amount_received, 1.5);
});

test("transferencia conserva referencia y archivo al recuperar un intento incierto", async () => {
  let attempts = 0;
  const t = setup(async () =>
    ++attempts === 1
      ? { error: { message: "network" } }
      : { data: { id: "transfer" } },
  );
  t.store.getState().addToCart(product);
  await t.store.getState().completeSale("transfer", null, {
    reference: " REF-123 ",
    receiptPath: "user-a/receipt.png",
  });
  t.store.getState().reset();
  t.store.getState().restorePending();
  assert.ok((await t.store.getState().completeSale()).success);
  assert.equal(t.calls[0].name, "complete_sale_with_transfer");
  assert.equal(t.calls[0].args.p_reference, "REF-123");
  assert.equal(t.calls[0].args.p_receipt_path, "user-a/receipt.png");
  assert.deepEqual(t.calls[0], t.calls[1]);
});

test("historial aplica el método de pago antes de paginar", async () => {
  const filters = [];
  const query = {
    select() {
      return this;
    },
    gte() {
      return this;
    },
    lt() {
      return this;
    },
    order() {
      return this;
    },
    eq(...args) {
      filters.push(args);
      return this;
    },
    range(start, end) {
      filters.push(["range", start, end]);
      return Promise.resolve({ data: [], count: 0 });
    },
  };
  const store = createSalesStore(
    { from: () => query },
    { getUser: () => "u", getRegister: () => "r" },
  );
  await store.getState().fetchSalesByDate("2026-09-29", 1, "transfer");
  assert.deepEqual(filters, [
    ["sale_payments.method", "transfer"],
    ["range", 50, 99],
  ]);
});

test("pago mixto solo envía repartos exactos y conserva efectivo recibido", async () => {
  const t = setup();
  t.store.getState().addToCart({ ...product, price: 2 });
  assert.ok(
    (
      await t.store.getState().completeSale("mixed", "5", {
        payments: [
          { method: "cash", amount: 1 },
          { method: "transfer", amount: 2 },
        ],
      })
    ).error,
  );
  assert.equal(t.calls.length, 0);
  assert.ok(
    (
      await t.store.getState().completeSale("mixed", "5", {
        payments: [
          { method: "cash", amount: 1 },
          { method: "transfer", amount: 1 },
        ],
        reference: "MIX",
      })
    ).success,
  );
  assert.equal(t.calls[0].name, "complete_sale_mixed");
  assert.equal(t.calls[0].args.p_amount_received, 5);
  assert.equal(t.calls[0].args.p_reference, "MIX");
});
test("venta gratuita en efectivo conserva importe recibido cero", async () => {
  const t = setup();
  t.store.getState().addToCart({ ...product, price: 0 });
  assert.ok((await t.store.getState().completeSale("cash", "0")).success);
  assert.equal(t.calls[0].args.p_amount_received, 0);
});
