import { create } from "zustand";
import { supabase, configured } from "../lib/supabase";
import { resetSessionStores } from "../lib/sessionState";
import { STAFF_ROLES, MANAGEMENT_ROLES } from "../lib/domain";
let subscription;
let version = 0;
let currentUser;
export const useAuthStore = create((set, get) => ({
  session: null,
  profile: null,
  storeSettings: null,
  loading: true,
  error: null,
  initialize: () => {
    if (!configured) {
      set({ loading: false, error: "Falta configurar la conexión de Stocks." });
      return () => {};
    }
    subscription?.unsubscribe();
    let alive = true;
    const load = async (session) => {
      const ticket = ++version;
      if (currentUser !== session?.user?.id) {
        resetSessionStores();
        currentUser = session?.user?.id;
      }
      set({
        session,
        profile: null,
        storeSettings: null,
        loading: Boolean(session),
        error: null,
      });
      if (!session) return;
      try {
        const [profileResult, settingsResult] = await Promise.all([
          supabase
            .from("profiles")
            .select("*")
            .eq("id", session.user.id)
            .single(),
          supabase.from("store_settings").select("*").eq("id", 1).single(),
        ]);
        if (ticket !== version) return;
        if (
          profileResult.error ||
          !STAFF_ROLES.includes(profileResult.data?.role) ||
          profileResult.data?.is_active === false
        )
          throw new Error(
            "Tu usuario no tiene un perfil habilitado. Contacta al administrador.",
          );
        if (settingsResult.error)
          throw new Error(
            "No se pudo cargar la tienda. Revisa la conexión y la configuración de la base de datos.",
          );
        set({
          profile: profileResult.data,
          storeSettings: settingsResult.data,
          loading: false,
        });
      } catch (error) {
        if (ticket === version)
          set({
            loading: false,
            profile: null,
            storeSettings: null,
            error: error.message,
          });
      }
    };
    // La consulta se agenda fuera del callback para no bloquear el cliente de autenticación.
    const result = supabase.auth.onAuthStateChange((event, session) => {
      if (
        ["TOKEN_REFRESHED", "USER_UPDATED"].includes(event) &&
        session?.user?.id === currentUser
      ) {
        set({ session });
        return;
      }
      setTimeout(() => {
        if (alive) void load(session);
      }, 0);
    });
    subscription = result.data.subscription;
    return () => {
      alive = false;
      ++version;
      subscription?.unsubscribe();
      subscription = null;
    };
  },
  updateStoreSettings: async (updates) => {
    const ticket = version;
    if (!MANAGEMENT_ROLES.includes(get().profile?.role))
      throw new Error("Sin permiso.");
    const allowed = Object.fromEntries(
      ["store_name", "store_logo", "store_ruc", "store_address"]
        .filter((key) => key in updates)
        .map((key) => [key, updates[key]]),
    );
    const { data, error } = await supabase.rpc("update_store_settings", {
      p_settings: allowed,
    });
    if (error) throw error;
    if (ticket === version) set({ storeSettings: data });
    return data;
  },
  login: async (email, password) => {
    if (!configured) throw new Error("Falta configurar la conexión.");
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;
    return data;
  },
  logout: async () => {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw error;
    ++version;
    currentUser = undefined;
    resetSessionStores();
    set({
      session: null,
      profile: null,
      storeSettings: null,
      loading: false,
      error: null,
    });
  },
}));
