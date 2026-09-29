import { create } from "zustand";
import {
  cents,
  integer,
  businessDate,
  dayRange,
  errorMessage,
  paymentParts,
} from "../lib/domain.js";
export function createSalesStore(
  client,
  { getUser, getRegister, storage, uuid = () => crypto.randomUUID() },
) {
  const initial = () => ({
    cart: [],
    heldCarts: [],
    processing: false,
    lastSale: null,
    pending: null,
  });
  const key = () => `stocks:pending:${getUser()}`;
  const mutable = (state) => !state.processing && !state.pending;
  let revision = 0;
  return create((set, get) => ({
    ...initial(),
    reset: () => {
      revision++;
      set(initial());
    },
    restorePending: () => {
      const raw = storage?.getItem(key());
      if (!raw) return;
      try {
        const pending = JSON.parse(raw);
        if (pending.user === getUser() && Array.isArray(pending.cart))
          set({ pending, cart: pending.cart });
      } catch {
        throw new Error(
          "No se pudo recuperar la venta pendiente. Contacta al administrador.",
        );
      }
    },
    searchProducts: async (term, exact = false) => {
      const fields =
        "id,barcode,name,price,stock,min_stock,category_id,categories(name)";
      const query = client
        .from("products")
        .select(fields)
        .eq("is_active", true);
      const { data, error } = await query.eq("barcode", term.trim()).limit(1);
      if (error) throw error;
      if (data.length || exact) return data;
      const { data: matches, error: searchError } = await client
        .from("products")
        .select(fields)
        .eq("is_active", true)
        .ilike("name", `%${term.trim().replace(/[\\%_]/g, "\\$&")}%`)
        .order("name")
        .limit(20);
      if (searchError) throw searchError;
      return matches;
    },
    addToCart: (product) => {
      if (!mutable(get()))
        return { error: "Primero resuelve la venta pendiente." };
      try {
        const stock = integer(product.stock),
          price = cents(product.price) / 100;
        const item = get().cart.find((row) => row.product_id === product.id);
        const quantity = (item?.quantity || 0) + 1;
        if (quantity > stock)
          return { error: "No hay suficientes existencias." };
        const row = {
          product_id: product.id,
          product_name: product.name,
          barcode: product.barcode,
          unit_price: price,
          quantity,
          subtotal: (cents(price) * quantity) / 100,
          max_stock: stock,
        };
        set({
          cart: item
            ? get().cart.map((old) =>
                old.product_id === product.id ? row : old,
              )
            : [...get().cart, row],
        });
        return { success: true };
      } catch {
        return { error: "El producto tiene precio o existencias inválidos." };
      }
    },
    updateQuantity: (id, value) => {
      if (!mutable(get()))
        return { error: "Primero resuelve la venta pendiente." };
      try {
        const quantity = integer(value),
          item = get().cart.find((row) => row.product_id === id);
        if (!item) return { error: "Producto no encontrado." };
        if (quantity > item.max_stock)
          return { error: "No hay suficientes existencias." };
        set({
          cart:
            quantity === 0
              ? get().cart.filter((row) => row.product_id !== id)
              : get().cart.map((row) =>
                  row.product_id === id
                    ? {
                        ...row,
                        quantity,
                        subtotal: (cents(row.unit_price) * quantity) / 100,
                      }
                    : row,
                ),
        });
        return { success: true };
      } catch {
        return { error: "La cantidad debe ser un número entero válido." };
      }
    },
    removeFromCart: (id) => get().updateQuantity(id, 0),
    clearCart: () => {
      if (mutable(get())) set({ cart: [] });
    },
    getCartTotal: () =>
      get().cart.reduce(
        (sum, item) => sum + cents(item.unit_price) * item.quantity,
        0,
      ) / 100,
    getCartItemsCount: () =>
      get().cart.reduce((sum, item) => sum + item.quantity, 0),
    holdCurrentCart: (note = "Venta en espera") => {
      if (!mutable(get()) || !get().cart.length) return;
      set({
        heldCarts: [
          ...get().heldCarts,
          {
            id: uuid(),
            cart: get().cart,
            note,
            timestamp: new Date().toISOString(),
          },
        ],
        cart: [],
      });
    },
    restoreCart: (index) => {
      if (!mutable(get())) return;
      const selected = get().heldCarts[index];
      if (!selected) return;
      const held = get().heldCarts.filter((_, i) => i !== index);
      if (get().cart.length)
        held.push({
          id: uuid(),
          cart: get().cart,
          note: "Venta intercambiada",
          timestamp: new Date().toISOString(),
        });
      set({ cart: selected.cart, heldCarts: held });
    },
    completeSale: async (
      paymentMethod = "cash",
      amountReceived = null,
      transfer = {},
    ) => {
      if (get().processing) return { error: "Ya se está procesando la venta." };
      if (!getUser()) return { error: "Inicia sesión nuevamente." };
      const ticket = revision;
      let pending = get().pending;
      try {
        if (!pending) {
          if (!get().cart.length) throw new Error("El carrito está vacío.");
          if (!getRegister()) throw new Error("Abre una caja antes de cobrar.");
          if (!["cash", "card", "transfer", "mixed"].includes(paymentMethod))
            throw new Error("Método de pago inválido.");
          const total = get().getCartTotal();
          const parts =
            paymentMethod === "mixed"
              ? paymentParts(
                  Object.fromEntries(
                    (transfer.payments || []).map((p) => [p.method, p.amount]),
                  ),
                  total,
                )
              : null;
          const cashPart =
            paymentMethod === "cash"
              ? total
              : parts?.find((p) => p.method === "cash")?.amount || 0;
          if (cashPart > 0 && cents(amountReceived) < cents(cashPart))
            throw new Error("El efectivo recibido es insuficiente.");
          pending = {
            rpc:
              paymentMethod === "mixed"
                ? "complete_sale_mixed"
                : paymentMethod === "transfer"
                  ? "complete_sale_with_transfer"
                  : "complete_sale",
            user: getUser(),
            cart: get().cart,
            args: {
              p_request_id: uuid(),
              p_register_id: getRegister(),
              p_items: get().cart.map((row) => ({
                product_id: row.product_id,
                quantity: row.quantity,
                unit_price: row.unit_price,
              })),
              ...(paymentMethod === "mixed"
                ? { p_payments: parts }
                : { p_payment_method: paymentMethod }),
              p_amount_received:
                paymentMethod === "cash" || cashPart > 0
                  ? cents(amountReceived) / 100
                  : null,
              p_expected_total: total,
              ...(["transfer", "mixed"].includes(paymentMethod)
                ? {
                    p_reference: (transfer.reference || "").trim(),
                    p_receipt_path: transfer.receiptPath || null,
                  }
                : {}),
            },
          };
          // Se conserva antes de enviar; un fallo de red se reintenta con la misma identidad.
          storage?.setItem(key(), JSON.stringify(pending));
          set({ pending });
        }
        set({ processing: true });
        const { data, error } = await client.rpc(
          pending.rpc || "complete_sale",
          pending.args,
        );
        if (ticket !== revision)
          return {
            error: "La sesión cambió. Revisa la venta al volver a ingresar.",
          };
        if (error) {
          if (
            /^(22|23)/.test(error.code || "") ||
            ["P0001", "42501", "PGRST202"].includes(error.code)
          ) {
            storage?.removeItem(key());
            set({ pending: null });
          }
          return { error: errorMessage(error) };
        }
        if (!data?.id)
          return {
            error: "No se recibió confirmación. Reintenta verificar la venta.",
          };
        storage?.removeItem(key());
        set({ cart: [], pending: null, lastSale: data });
        return { success: true, sale: data };
      } catch (error) {
        return {
          error: get().pending
            ? "No se pudo confirmar. Reintenta la misma venta para evitar duplicados."
            : error.message,
        };
      } finally {
        if (ticket === revision) set({ processing: false });
      }
    },
    fetchTodaySales: async () => get().fetchSalesByDate(businessDate()),
    fetchSalesByDate: async (date, page = 0, method = "all") => {
      const { start, end } = dayRange(date);
      if (!["all", "cash", "card", "transfer", "mixed"].includes(method))
        throw new Error("Método de pago inválido.");
      let query = client
        .from("sales")
        .select(
          method !== "all" && method !== "mixed"
            ? "*,sale_payments!inner(*)"
            : "*,sale_payments(*)",
          { count: "exact" },
        )
        .gte("created_at", start)
        .lt("created_at", end);
      if (method === "mixed") query = query.eq("payment_method", method);
      else if (method !== "all")
        query = query.eq("sale_payments.method", method);
      const { data, error, count } = await query
        .order("created_at", { ascending: false })
        .order("id")
        .range(page * 50, page * 50 + 49);
      if (error) throw error;
      return {
        sales: data.map((s) => ({ ...s, payments: s.sale_payments })),
        count,
      };
    },
    fetchSaleItems: async (id) => {
      const { data, error } = await client
        .from("sale_items")
        .select("*")
        .eq("sale_id", id)
        .order("id");
      if (error) throw error;
      return data;
    },
  }));
}
