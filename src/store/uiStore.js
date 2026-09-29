import { create } from "zustand";
import { registerSessionReset } from "../lib/sessionState";
let timer;
export const useUIStore = create((set) => ({
  toast: null,
  showToast: (message, type = "success") => {
    clearTimeout(timer);
    set({ toast: { message, type } });
    timer = setTimeout(() => set({ toast: null }), 4000);
  },
  hideToast: () => {
    clearTimeout(timer);
    set({ toast: null });
  },
}));
registerSessionReset(() => useUIStore.getState().hideToast());
