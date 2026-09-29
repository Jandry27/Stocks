import React from "react";
import { AlertTriangle } from "lucide-react";

export default function ConfirmDialog({
  title,
  message,
  onConfirm,
  onClose,
  type = "danger",
}) {
  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "rgba(0,0,0,0.5)",
        zIndex: 100,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        padding: "1rem",
        animation: "fadeIn 0.2s ease",
      }}
    >
      <div
        className="card"
        style={{ width: "100%", maxWidth: "400px", textAlign: "center" }}
      >
        <div
          style={{
            width: "60px",
            height: "60px",
            borderRadius: "50%",
            backgroundColor:
              type === "danger"
                ? "rgba(239, 68, 68, 0.1)"
                : "rgba(245, 158, 11, 0.1)",
            color:
              type === "danger"
                ? "var(--color-danger)"
                : "var(--color-warning)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            margin: "0 auto 1.5rem auto",
          }}
        >
          <AlertTriangle size={32} />
        </div>

        <h2 style={{ marginBottom: "1rem" }}>{title}</h2>
        <p style={{ color: "var(--color-text-muted)", marginBottom: "2rem" }}>
          {message}
        </p>

        <div className="flex gap-2">
          <button className="btn btn-outline w-full" onClick={onClose}>
            Cancelar
          </button>
          <button
            className={`btn w-full ${type === "danger" ? "btn-danger" : "btn-primary"}`}
            onClick={onConfirm}
          >
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
}
