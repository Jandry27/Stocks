import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { useAuthStore } from './authStore';

export const useCashRegisterStore = create((set, get) => ({
  currentRegister: null,
  loading: false,

  // Verifica si hay un turno abierto para el usuario actual
  checkCurrentRegister: async () => {
    set({ loading: true });
    try {
      const user = useAuthStore.getState().profile;
      if (!user) return;

      const { data, error } = await supabase
        .from('cash_registers')
        .select('*')
        .eq('user_id', user.id)
        .eq('status', 'open')
        .order('opened_at', { ascending: false })
        .limit(1)
        .single();

      if (error && error.code !== 'PGRST116') {
        throw error;
      }

      set({ currentRegister: data || null });
    } catch (error) {
      console.error('Error verificando caja:', error);
    } finally {
      set({ loading: false });
    }
  },

  // Abrir caja
  openRegister: async (initialBalance, notes = '') => {
    set({ loading: true });
    try {
      const user = useAuthStore.getState().session?.user;
      if (!user) throw new Error("No autenticado");

      const { data, error } = await supabase
        .from('cash_registers')
        .insert([{
          user_id: user.id,
          initial_balance: initialBalance,
          notes: notes,
          status: 'open'
        }])
        .select()
        .single();

      if (error) throw error;
      set({ currentRegister: data });
      return { success: true, data };
    } catch (error) {
      console.error('Error abriendo caja:', error);
      return { error: error.message };
    } finally {
      set({ loading: false });
    }
  },

  // Cerrar caja
  closeRegister: async (actualBalance, expectedBalance, notes = '') => {
    set({ loading: true });
    try {
      const register = get().currentRegister;
      if (!register) throw new Error("No hay caja abierta");

      const difference = actualBalance - expectedBalance;

      const { data, error } = await supabase
        .from('cash_registers')
        .update({
          closed_at: new Date().toISOString(),
          expected_balance: expectedBalance,
          actual_balance: actualBalance,
          difference: difference,
          status: 'closed',
          notes: notes
        })
        .eq('id', register.id)
        .select()
        .single();

      if (error) throw error;
      set({ currentRegister: null });
      return { success: true, data };
    } catch (error) {
      console.error('Error cerrando caja:', error);
      return { error: error.message };
    } finally {
      set({ loading: false });
    }
  }
}));
