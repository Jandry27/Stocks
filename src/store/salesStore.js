import { supabase } from "../lib/supabase";
import { createSalesStore } from "./salesCore";
import { useAuthStore } from "./authStore";
import { useCashRegisterStore } from "./cashRegisterStore";
import { registerSessionReset } from "../lib/sessionState";
export const useSalesStore = createSalesStore(supabase, {
  getUser: () => useAuthStore.getState().session?.user.id,
  getRegister: () => useCashRegisterStore.getState().currentRegister?.id,
  storage: {
    getItem: (key) => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
    removeItem: (key) => localStorage.removeItem(key),
  },
});
registerSessionReset(() => useSalesStore.getState().reset());
