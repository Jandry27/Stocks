import React, { useState } from "react";
import { useAuthStore } from "../store/authStore";
import { useUIStore } from "../store/uiStore";
import { LogIn } from "lucide-react";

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
    <div className="login-page">
      <div className="login-container">
        <div className="login-header">
          <div className="login-logo">ST</div>
          <h2>StockPOS</h2>
          <p>Inicia sesión para continuar</p>
        </div>

        <form onSubmit={handleLogin} className="login-form">
          <div className="form-group">
            <label>Correo Electrónico</label>
            <input
              type="email"
              className="input"
              placeholder="admin@tienda.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              autoComplete="email"
            />
          </div>

          <div className="form-group">
            <label>Contraseña</label>
            <input
              type="password"
              className="input"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              autoComplete="current-password"
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{
              width: "100%",
              marginTop: "1rem",
              padding: "1rem",
              fontSize: "1.1rem",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: "0.5rem",
            }}
            disabled={loading}
          >
            {loading ? (
              "Iniciando..."
            ) : (
              <>
                <LogIn size={20} /> Entrar
              </>
            )}
          </button>
        </form>
      </div>

      <style>{`
        .login-page {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, var(--color-bg-main) 0%, #eef2ff 100%);
          padding: 1rem;
        }
        
        [data-theme="dark"] .login-page {
          background: linear-gradient(135deg, var(--color-bg-main) 0%, #1e1e2d 100%);
        }

        .login-container {
          background: var(--color-bg-card);
          padding: 2.5rem;
          border-radius: var(--radius-xl);
          box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.1);
          width: 100%;
          max-width: 400px;
          border: 1px solid var(--color-border);
        }

        .login-header {
          text-align: center;
          margin-bottom: 2rem;
        }

        .login-logo {
          width: 60px;
          height: 60px;
          border-radius: var(--radius-lg);
          background-color: var(--color-primary);
          display: flex;
          align-items: center;
          justify-content: center;
          color: white;
          font-weight: 800;
          font-size: 1.5rem;
          margin: 0 auto 1rem;
          box-shadow: 0 10px 15px -3px rgba(99, 102, 241, 0.3);
        }

        .login-header h2 {
          margin: 0 0 0.5rem;
          color: var(--color-text-main);
          font-size: 1.8rem;
        }

        .login-header p {
          margin: 0;
          color: var(--color-text-muted);
        }

        .login-form {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }

        .form-group {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }

        .form-group label {
          font-size: 0.9rem;
          font-weight: 600;
          color: var(--color-text-main);
        }
      `}</style>
    </div>
  );
}
