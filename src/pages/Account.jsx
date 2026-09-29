import { useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../store/authStore";
import { errorMessage } from "../lib/domain";
export default function Account() {
  const session = useAuthStore((s) => s.session);
  const [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  async function save(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (password !== confirm) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword("");
      setConfirm("");
      setMessage("Contraseña actualizada. Usa la nueva en tu próximo acceso.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page narrow">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Tu acceso</p>
          <h1>Mi cuenta</h1>
          <p>{session?.user?.email}</p>
        </div>
      </header>
      <form className="surface" onSubmit={save}>
        <h2>Cambiar contraseña</h2>
        <fieldset disabled={busy}>
          <label className="field">
            Nueva contraseña
            <input
              className="input"
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              aria-label="Nueva contraseña"
              aria-describedby="password-help"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <small id="password-help">Utiliza al menos 12 caracteres.</small>
          </label>
          <label className="field">
            Repetir nueva contraseña
            <input
              className="input"
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </label>
          {error && (
            <p role="alert" className="error-message">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="success-message">
              {message}
            </p>
          )}
          <button className="btn btn-primary">
            {busy ? "Guardando…" : "Actualizar contraseña"}
          </button>
        </fieldset>
      </form>
    </div>
  );
}
