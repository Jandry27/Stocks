import { create } from "zustand";
import { supabase } from "../lib/supabase";
import { registerSessionReset, sessionRevision } from "../lib/sessionState";
import { cents, integer, errorMessage } from "../lib/domain";
export const useInventoryStore = create((set, get) => ({
  products: [],
  categories: [],
  loading: false,
  error: null,
  fetchCategories: async () => {
    const ticket = sessionRevision();
    const { data, error } = await supabase
      .from("categories")
      .select("*")
      .order("name");
    if (ticket !== sessionRevision()) return;
    if (error) {
      set({ error: errorMessage(error) });
      return;
    }
    set({ categories: data });
  },
  createCategory: async (name) => {
    if (!name.trim()) throw new Error("Escribe un nombre.");
    const { data, error } = await supabase
      .from("categories")
      .insert({ name: name.trim() })
      .select()
      .single();
    if (error) throw error;
    await get().fetchCategories();
    return data;
  },
  updateCategory: async (id, name) => {
    if (!name.trim()) throw new Error("Escribe un nombre.");
    const { error } = await supabase
      .from("categories")
      .update({ name: name.trim() })
      .eq("id", id);
    if (error) throw error;
    await Promise.all([get().fetchCategories(), get().fetchProducts()]);
  },
  deleteCategory: async (id) => {
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) throw error;
    await Promise.all([get().fetchCategories(), get().fetchProducts()]);
  },
  fetchProducts: async () => {
    const ticket = sessionRevision();
    set({ loading: true, error: null });
    try {
      const products = [];
      // Páginas estables para no truncar silenciosamente el catálogo.
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase
          .from("products")
          .select(
            "id,barcode,name,price,unit_cost,stock,min_stock,category_id,categories(name)",
          )
          .eq("is_active", true)
          .order("id")
          .range(offset, offset + 499);
        if (error) throw error;
        products.push(...data);
        if (ticket !== sessionRevision()) return;
        if (data.length < 500) break;
      }
      set({
        products: products.map((p) => ({
          ...p,
          price: Number(p.price),
          stock: Number(p.stock),
          category: p.categories?.name || "Sin categoría",
        })),
      });
    } catch (error) {
      if (ticket === sessionRevision())
        set({ error: errorMessage(error), products: [] });
    } finally {
      if (ticket === sessionRevision()) set({ loading: false });
    }
  },
  addProduct: async (product) => {
    const { data, error } = await supabase.rpc("create_product", {
      p_product: {
        ...product,
        name: product.name.trim(),
        barcode: product.barcode.trim(),
        price: cents(product.price) / 100,
        unit_cost:
          product.unit_cost == null || product.unit_cost === ""
            ? null
            : cents(product.unit_cost) / 100,
        stock: integer(product.stock),
        min_stock: integer(product.min_stock),
      },
    });
    if (error) throw error;
    await get().fetchProducts();
    return data;
  },
  updateProduct: async (id, product) => {
    const { error } = await supabase
      .from("products")
      .update({
        name: product.name.trim(),
        barcode: product.barcode.trim(),
        category_id: product.category_id,
        price: cents(product.price) / 100,
        min_stock: integer(product.min_stock),
      })
      .eq("id", id);
    if (error) throw error;
    await get().fetchProducts();
  },
  deleteProduct: async (id) => {
    const { error } = await supabase
      .from("products")
      .update({ is_active: false })
      .eq("id", id);
    if (error) throw error;
    await get().fetchProducts();
  },
}));
registerSessionReset(() =>
  useInventoryStore.setState({
    products: [],
    categories: [],
    loading: false,
    error: null,
  }),
);
