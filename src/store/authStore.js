import { create } from 'zustand';
import { supabase } from '../lib/supabase';

export const useAuthStore = create((set, get) => ({
  session: null,
  profile: null,
  storeSettings: null,
  loading: true,

  initialize: async () => {
    // Escuchar cambios en la autenticación
    supabase.auth.onAuthStateChange(async (_event, session) => {
      set({ session });
      
      if (session?.user) {
        // Obtener el perfil (rol) del usuario
        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .single();
          
        if (profileData) {
          set({ profile: profileData });
        } else {
           console.error('Error fetching profile:', profileError);
           set({ profile: null });
        }

        // Obtener la configuración de suscripción de la tienda
        // Asumimos que solo hay una fila en esta tabla (id = 1)
        const { data: storeData, error: storeError } = await supabase
          .from('store_settings')
          .select('*')
          .eq('id', 1)
          .single();

        if (storeData) {
          set({ storeSettings: storeData });
        } else {
          console.error('Error fetching store settings:', storeError);
          set({ storeSettings: null });
        }

      } else {
        set({ profile: null, storeSettings: null });
      }
      set({ loading: false });
    });
  },

  updateStoreSettings: async (updates) => {
    const { data, error } = await supabase
      .from('store_settings')
      .update(updates)
      .eq('id', 1)
      .select()
      .single();
      
    if (error) {
      console.error('Error updating store settings:', error);
      throw error;
    }
    
    set({ storeSettings: data });
    return data;
  },

  login: async (email, password) => {
    set({ loading: true });
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    set({ loading: false });
    if (error) throw error;
    return data;
  },

  logout: async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }
}));
