import { create } from 'zustand';
import { supabase } from '../lib/supabase';

export const useInventoryStore = create((set, get) => ({
  products: [],
  categories: [],
  loading: false,

  fetchCategories: async () => {
    const { data, error } = await supabase.from('categories').select('*').order('name');
    if (!error && data) {
      set({ categories: data });
    }
  },

  createCategory: async (name) => {
    const { data, error } = await supabase.from('categories').insert([{ name }]).select();
    if (error) {
      console.error('Error creating category:', error);
      throw error;
    }
    await get().fetchCategories();
    return data[0];
  },

  fetchProducts: async () => {
    set({ loading: true });
    
    // Fetch products joining with categories
    const { data, error } = await supabase
      .from('products')
      .select(`
        id,
        barcode,
        name,
        price,
        stock,
        min_stock,
        category_id,
        categories (name)
      `)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching products:', error);
      set({ loading: false });
      return;
    }

    // Formatear los datos para que el componente los lea fácil
    const formattedProducts = data.map(p => ({
      ...p,
      category: p.categories?.name || 'Sin Categoría'
    }));

    set({ products: formattedProducts, loading: false });
  },

  addProduct: async (newProduct) => {
    const { data, error } = await supabase.from('products').insert([newProduct]).select();
    if (error) {
      console.error('Error adding product:', error);
      throw error;
    }
    // Refrescar productos después de añadir
    get().fetchProducts();
    return data;
  },

  updateProduct: async (id, updatedData) => {
    const { data, error } = await supabase
      .from('products')
      .update(updatedData)
      .eq('id', id)
      .select();
      
    if (error) {
      console.error('Error updating product:', error);
      throw error;
    }
    get().fetchProducts();
    return data;
  },

  deleteProduct: async (id) => {
    const { error } = await supabase
      .from('products')
      .delete()
      .eq('id', id);
      
    if (error) {
      console.error('Error deleting product:', error);
      throw error;
    }
    get().fetchProducts();
  }
}));
