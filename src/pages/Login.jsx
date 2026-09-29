import React, { useState } from "react";
import { useAuthStore } from "../store/authStore";
import { useUIStore } from "../store/uiStore";
import { ArrowUpRight } from "lucide-react";
import BrandMark from "../components/BrandMark";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuthStore();
  const { showToast } = useUIStore();

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      showToast("Por favor, ingresa correo y contraseña", "error");
      return;
    }

    setLoading(true);
    try {
      await login(email, password);
      showToast("Sesión iniciada correctamente");
    } catch (error) {
      console.error("Error al iniciar sesión:", error);
      showToast("Correo o contraseña incorrectos", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-story" aria-label="StockPOS">
        <div className="login-wordmark">
          <BrandMark />
          <span>
            StockPOS<span className="brand-period">.</span>
          </span>
        </div>
        <div className="login-intro">
          <p className="eyebrow">El día a día de tu negocio</p>
          <h1>
            Tu tienda.
            <br />
            <em>A tu manera.</em>
          </h1>
          <p>
            Ventas, inventario y caja.
            <br />
            Un solo lugar para tenerlo todo en orden.
          </p>
        </div>
        <div className="barcode-art" aria-hidden="true">
          <div className="barcode-lines" />
          <span>Una nueva forma de llevar tu tienda.</span>
        </div>
        <div className="login-story-footer">
          <span>Hecho para el mostrador.</span>
          <span>StockPOS</span>
        </div>
      </section>
      <section className="login-panel">
        <div className="login-container">
          <div className="login-header">
            <span className="section-index">01 / Acceso</span>
            <h2>Bienvenido a tu tienda</h2>
            <p>Ingresa tus datos para empezar.</p>
          </div>
          <form onSubmit={handleLogin} className="login-form">
            <div className="form-group">
              <label htmlFor="login-email">Correo electrónico</label>
              <input
                id="login-email"
                type="email"
                className="input"
                placeholder="nombre@correo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
                autoComplete="email"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="login-password">Contraseña</label>
              <input
                id="login-password"
                type="password"
                className="input"
                placeholder="Tu contraseña"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                autoComplete="current-password"
                required
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary login-submit"
              disabled={loading}
            >
              {loading ? "Iniciando…" : "Entrar"}
              <ArrowUpRight size={19} aria-hidden="true" />
            </button>
          </form>
          <p className="login-help">
            ¿Necesitas acceso? Contacta al administrador de tu tienda.
          </p>
        </div>
        <span className="login-signature">Menos pendientes. Más tienda.</span>
      </section>
    </main>
  );
}
