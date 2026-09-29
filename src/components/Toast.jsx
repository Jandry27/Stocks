import React from "react";
import { useUIStore } from "../store/uiStore";
import { CheckCircle2, AlertTriangle, Info } from "lucide-react";

export default function Toast() {
  const { toast } = useUIStore();

  if (!toast) return null;

  let Icon = CheckCircle2;
  if (toast.type === "error") Icon = AlertTriangle;
  if (toast.type === "warning") Icon = Info;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`toast toast-${toast.type || "success"}`}
    >
      <Icon size={20} />
      <span>{toast.message}</span>
    </div>
  );
}
