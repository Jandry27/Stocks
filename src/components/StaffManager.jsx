import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { errorMessage } from "../lib/domain";
export default function StaffManager() {
  const [staff, setStaff] = useState([]),
    [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [created, setCreated] = useState(null),
    [revision, setRevision] = useState(0),
    [pending, setPending] = useState(null);
  const lock = useRef(false);
  useEffect(() => {
    let alive = true;
    supabase.rpc("list_staff").then(({ data, error }) => {
      if (!alive) return;
      if (error) setError(errorMessage(error));
      else setStaff(data);
    });
    return () => {
      alive = false;
    };
  }, [revision]);
  async function create(e) {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setCreated(null);
    const payload = pending || {
      request_id: crypto.randomUUID(),
      name,
      email,
      password,
    };
    setPending(payload);
    try {
      const { data, error } = await supabase.functions.invoke(
        "manage-cashiers",
        { body: payload },
      );
      if (error) {
        let detail;
        try {
          detail = await error.context?.json();
        } catch {}
        if ([400, 401, 403, 409].includes(error.context?.status))
          setPending(null);
        throw new Error(
          detail?.error ||
            "No se pudo confirmar el alta. Reintenta con los mismos datos.",
        );
      }
      if (data?.error) throw new Error(data.error);
      setCreated({ ...data, password: payload.password });
      setPending(null);
      setName("");
      setEmail("");
      setPassword("");
      setRevision((v) => v + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function toggle(user) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.rpc("set_cashier_active", {
        p_user_id: user.id,
        p_active: !user.is_active,
      });
      if (error) throw error;
      setRevision((v) => v + 1);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="surface">
      <h2>Cajeros y accesos</h2>
      <p className="muted">
        Cada cajero usa su propia cuenta. Puede vender, abrir y cerrar su caja y
        consultar sus ventas. Las compras y correcciones quedan reservadas a
        administradores.
      </p>
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {created && (
        <div className="notice">
          <strong>Cuenta creada: {created.email}</strong>
          <p>
            Contraseña inicial: <code>{created.password}</code>
          </p>
          <p>
            Compártela directamente con el cajero. Puede cambiarla desde Mi
            cuenta.
          </p>
          <button className="btn btn-outline" onClick={() => setCreated(null)}>
            Ocultar contraseña
          </button>
        </div>
      )}
      <form onSubmit={create}>
        <fieldset disabled={busy || Boolean(pending)}>
          <div className="form-grid">
            <label className="field">
              Nombre del cajero
              <input
                className="input"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="field">
              Correo del cajero
              <input
                className="input"
                type="email"
                required
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          </div>
          <label className="field">
            Contraseña inicial del cajero
            <input
              className="input"
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <small>
              Al menos 12 caracteres. No se envían correos automáticos.
            </small>
          </label>
        </fieldset>
        {pending && (
          <p className="notice">
            El alta conserva los mismos datos hasta confirmar el resultado.
          </p>
        )}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Procesando…" : pending ? "Verificar alta" : "Crear cajero"}
        </button>
      </form>
      <div className="staff-list">
        {staff.map((user) => (
          <div className="list-row" key={user.id}>
            <div>
              <strong>{user.name || user.email}</strong>
              <small>
                {user.email} ·{" "}
                {user.role === "cashier" ? "Cajero" : "Administrador"} ·{" "}
                {user.is_active ? "Activo" : "Desactivado"}
              </small>
              {user.open_register && <small>Caja abierta</small>}
            </div>
            {user.role === "cashier" && (
              <button
                className="btn btn-outline"
                disabled={busy || (user.is_active && user.open_register)}
                onClick={() => toggle(user)}
              >
                {user.is_active ? "Desactivar" : "Activar"}
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
