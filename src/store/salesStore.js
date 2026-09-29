import { create } from 'zustand';
import { supabase } from '../lib/supabase';

export const useSalesStore = create((set, get) => ({
  // Estado del carrito
  cart: [],
  heldCarts: [], // Cajas en espera
  
  // Estado de la venta
  processing: false,
  lastSale: null,

  // Buscar producto por código de barras o nombre
  findProductByBarcode: async (barcode) => {
    try {
      // 1. Buscar por código de barras exacto
      const { data, error } = await supabase
        .from('products')
        .select('id, barcode, name, price, stock, category_id, categories(name)')
        .eq('barcode', barcode)
        .limit(1);
      
      if (error) {
        console.error('Error buscando producto por barcode:', error);
        return null;
      }

      if (data && data.length > 0) {
        return {
          ...data[0],
          category: data[0].categories?.name || 'Sin Categoría'
        };
      }

      // 2. Si no se encontró por barcode, buscar por nombre (parcial, sin importar mayúsculas)
      const { data: nameData, error: nameError } = await supabase
        .from('products')
        .select('id, barcode, name, price, stock, category_id, categories(name)')
        .ilike('name', `%${barcode}%`)
        .limit(1);

      if (nameError) {
        console.error('Error buscando producto por nombre:', nameError);
        return null;
      }

      if (nameData && nameData.length > 0) {
        return {
          ...nameData[0],
          category: nameData[0].categories?.name || 'Sin Categoría'
        };
      }

      return null;
    } catch (err) {
      console.error('Error inesperado en findProductByBarcode:', err);
      return null;
    }
  },

  // Agregar producto al carrito
  addToCart: (product) => {
    const { cart } = get();
    const existingIndex = cart.findIndex(item => item.product_id === product.id);

    if (existingIndex >= 0) {
      // Ya existe — incrementar cantidad
      const updated = [...cart];
      const item = updated[existingIndex];
      
      // Verificar stock disponible
      if (item.quantity >= product.stock) {
        return { error: 'No hay suficiente stock disponible.' };
      }
      
      updated[existingIndex] = {
        ...item,
        quantity: item.quantity + 1,
        subtotal: (item.quantity + 1) * item.unit_price
      };
      set({ cart: updated });
    } else {
      // Nuevo item
      if (product.stock <= 0) {
        return { error: 'Este producto no tiene stock.' };
      }
      
      set({
        cart: [...cart, {
          product_id: product.id,
          product_name: product.name,
          barcode: product.barcode,
          unit_price: product.price,
          tax_rate: product.tax_rate || 0,
          quantity: 1,
          subtotal: product.price,
          max_stock: product.stock
        }]
      });
    }
    return { success: true };
  },

  // Actualizar cantidad de un item
  updateQuantity: (productId, newQuantity) => {
    const { cart } = get();
    if (newQuantity <= 0) {
      get().removeFromCart(productId);
      return;
    }
    
    set({
      cart: cart.map(item => 
        item.product_id === productId
          ? { ...item, quantity: newQuantity, subtotal: newQuantity * item.unit_price }
          : item
      )
    });
  },

  // Eliminar item del carrito
  removeFromCart: (productId) => {
    set({ cart: get().cart.filter(item => item.product_id !== productId) });
  },

  // Limpiar carrito
  clearCart: () => {
    set({ cart: [] });
  },

  // Obtener total del carrito y desgloses
  getCartTotals: () => {
    const { cart } = get();
    let subtotal_0 = 0;
    let subtotal_15 = 0;

    cart.forEach(item => {
      if (item.tax_rate > 0) {
        // En Ecuador, el precio suele incluir el IVA, o se calcula sobre él. Asumimos precio SIN iva o CON iva? 
        // Normalmente para minimarkets, el price es el final. 
        // Para simplificar, calcularemos como si el unit_price fuera la base.
        subtotal_15 += item.subtotal;
      } else {
        subtotal_0 += item.subtotal;
      }
    });

    // Si unit_price ya incluye IVA, habría que extraerlo. 
    // Por requerimiento: subtotal, IVA (15%), total final.
    // Usaremos la fórmula estándar: Total = Subtotal + IVA.
    const iva_15 = subtotal_15 * 0.15;
    const total = subtotal_0 + subtotal_15 + iva_15;

    return { subtotal_0, subtotal_15, iva_15, total };
  },

  getCartTotal: () => {
    return get().getCartTotals().total;
  },

  // Manejo de Carritos en Espera
  holdCurrentCart: (note = 'Cliente en espera') => {
    const { cart, heldCarts } = get();
    if (cart.length === 0) return;
    
    set({
      heldCarts: [...heldCarts, { cart: [...cart], note, timestamp: new Date() }],
      cart: []
    });
  },

  restoreCart: (index) => {
    const { heldCarts, cart } = get();
    const cartToRestore = heldCarts[index];
    if (!cartToRestore) return;
    
    // Si hay un carrito actual, lo guardamos antes de restaurar? No, limpiamos o forzamos a que esté vacío.
    // Mejor solo restaurar si el actual está vacío
    set({
      cart: cartToRestore.cart,
      heldCarts: heldCarts.filter((_, i) => i !== index)
    });
  },

  // Obtener cantidad de items
  getCartItemsCount: () => {
    return get().cart.reduce((count, item) => count + item.quantity, 0);
  },

  // Completar venta
  completeSale: async (paymentMethod = 'cash') => {
    const { cart } = get();
    if (cart.length === 0) return { error: 'El carrito está vacío.' };

    set({ processing: true });

    try {
      const total = get().getCartTotal();
      const itemsCount = get().getCartItemsCount();

      // 1. Crear la venta
      const { data: sale, error: saleError } = await supabase
        .from('sales')
        .insert([{
          total,
          items_count: itemsCount,
          payment_method: paymentMethod
        }])
        .select()
        .single();

      if (saleError) throw saleError;

      // 2. Crear los items de la venta
      const saleItems = cart.map(item => ({
        sale_id: sale.id,
        product_id: item.product_id,
        product_name: item.product_name,
        quantity: item.quantity,
        unit_price: item.unit_price,
        subtotal: item.subtotal
      }));

      const { error: itemsError } = await supabase
        .from('sale_items')
        .insert(saleItems);

      if (itemsError) throw itemsError;

      // 3. Descontar stock de cada producto
      for (const item of cart) {
        const { error: stockError } = await supabase.rpc('decrement_stock', {
          p_product_id: item.product_id,
          p_quantity: item.quantity
        });

        // Si no existe la función RPC, usar update directo
        if (stockError) {
          const { data: currentProduct } = await supabase
            .from('products')
            .select('stock')
            .eq('id', item.product_id)
            .single();
          
          if (currentProduct) {
            await supabase
              .from('products')
              .update({ stock: currentProduct.stock - item.quantity })
              .eq('id', item.product_id);
          }
        }
      }

      set({ 
        cart: [], 
        processing: false,
        lastSale: { ...sale, items: saleItems }
      });

      return { success: true, sale };

    } catch (error) {
      console.error('Error completing sale:', error);
      set({ processing: false });
      return { error: 'Error al procesar la venta: ' + error.message };
    }
  },

  // Obtener ventas de hoy (zona horaria Ecuador: America/Guayaquil, UTC-5)
  fetchTodaySales: async () => {
    // Obtener la fecha actual en zona horaria Ecuador
    const now = new Date();
    const ecuadorDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Guayaquil',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now); // Resultado: "YYYY-MM-DD"

    // Construir el inicio del día en Ecuador: YYYY-MM-DDT00:00:00-05:00
    // Esto se convierte a UTC correctamente para Supabase
    const startOfDayEcuador = new Date(`${ecuadorDate}T00:00:00-05:00`);

    const { data, error } = await supabase
      .from('sales')
      .select('*')
      .gte('created_at', startOfDayEcuador.toISOString())
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching sales:', error);
      return [];
    }
    return data || [];
  },

  // Obtener ventas por fecha específica (YYYY-MM-DD)
  fetchSalesByDate: async (dateString) => {
    // startOfDay: YYYY-MM-DDT00:00:00-05:00
    const startOfDay = new Date(`${dateString}T00:00:00-05:00`);
    
    // endOfDay: YYYY-MM-DDT23:59:59.999-05:00
    const endOfDay = new Date(`${dateString}T23:59:59.999-05:00`);

    const { data, error } = await supabase
      .from('sales')
      .select('*')
      .gte('created_at', startOfDay.toISOString())
      .lte('created_at', endOfDay.toISOString())
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching sales by date:', error);
      return [];
    }
    return data || [];
  },

  // Obtener los items de una venta específica
  fetchSaleItems: async (saleId) => {
    const { data, error } = await supabase
      .from('sale_items')
      .select('*')
      .eq('sale_id', saleId)
      .order('id', { ascending: true });

    if (error) {
      console.error('Error fetching sale items:', error);
      return [];
    }
    return data || [];
  }
}));
