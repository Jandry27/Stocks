import { create } from "zustand";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "./authStore";
import { registerSessionReset, sessionRevision } from "../lib/sessionState";
import { cents, errorMessage } from "../lib/domain";
export const useCashRegisterStore = create((set, get) => ({
  currentRegister: null,
  loading: false,
  checked: false,
  error: null,
  checkCurrentRegister: async () => {
    const ticket = sessionRevision(),
      user = useAuthStore.getState().session?.user;
    if (!user) return;
    set({ loading: true, error: null });
    try {
      const { data, error } = await supabase
        .from("cash_registers")
        .select("*")
        .eq("user_id", user.id)
        .eq("status", "open")
        .maybeSingle();
      if (error) throw error;
      if (ticket === sessionRevision())
        set({ currentRegister: data, checked: true });
    } catch (error) {
      if (ticket === sessionRevision())
        set({ error: errorMessage(error), checked: false });
    } finally {
      if (ticket === sessionRevision()) set({ loading: false });
    }
  },
  openRegister: async (balance, notes = "") => {
    if (get().loading) return { error: "Espera a que termine la operación." };
    const ticket = sessionRevision();
    set({ loading: true });
    try {
      const { data, error } = await supabase.rpc("open_register", {
        p_initial_balance: cents(balance) / 100,
        p_notes: notes,
      });
      if (error) throw error;
      if (ticket === sessionRevision())
        set({ currentRegister: data, checked: true, error: null });
      return { success: true };
    } catch (error) {
      return { error: errorMessage(error) };
    } finally {
      if (ticket === sessionRevision()) set({ loading: false });
    }
  },
  closeRegister: async (actual, notes = "") => {
    if (get().loading) return { error: "Espera a que termine la operación." };
    const ticket = sessionRevision();
    set({ loading: true });
    try {
      const { data, error } = await supabase.rpc("close_register", {
        p_register_id: get().currentRegister?.id,
        p_actual_balance: cents(actual) / 100,
        p_notes: notes,
      });
      if (error) throw error;
      if (ticket === sessionRevision()) set({ currentRegister: null });
      return { success: true, register: data };
    } catch (error) {
      return { error: errorMessage(error) };
    } finally {
      if (ticket === sessionRevision()) set({ loading: false });
    }
  },
}));
registerSessionReset(() =>
  useCashRegisterStore.setState({
    currentRegister: null,
    loading: false,
    checked: false,
    error: null,
  }),
);
