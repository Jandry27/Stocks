import { useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../store/authStore";
import { errorMessage } from "../lib/domain";

// Conserva el intento completo antes de enviarlo. Un reintento nunca cambia sus datos.
export function useRecordedOperation(scope) {
  const user = useAuthStore((s) => s.session?.user.id);
  const key = `stocks:operation:${user}:${scope}`;
  const [pending, setPending] = useState(() => {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return { invalid: true };
    }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function run(name, args) {
    if (lock.current || !user) return null;
    if (pending?.invalid) {
      setError(
        "No se pudo recuperar el intento. Contacta al administrador antes de repetirlo.",
      );
      return null;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const attempt = pending || {
        name,
        args: { ...args, p_request_id: crypto.randomUUID() },
      };
      if (!pending) {
        localStorage.setItem(key, JSON.stringify(attempt));
        setPending(attempt);
      }
      const { data, error } = await supabase.rpc(attempt.name, attempt.args);
      if (error) {
        if (
          /^(22|23)/.test(error.code || "") ||
          ["P0001", "42501", "PGRST202"].includes(error.code)
        ) {
          localStorage.removeItem(key);
          setPending(null);
        }
        throw new Error(errorMessage(error));
      }
      if (!data)
        throw new Error(
          "No recibimos confirmación. Verifica el mismo intento.",
        );
      localStorage.removeItem(key);
      setPending(null);
      if (useAuthStore.getState().session?.user.id !== user) return null;
      return data;
    } catch (e) {
      setError(e.message || "Revisa la conexión y verifica el mismo intento.");
      return null;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return {
    run,
    pending,
    busy,
    error,
    setError,
    locked: busy || Boolean(pending),
  };
}
