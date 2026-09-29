import React from 'react';
import { useUIStore } from '../store/uiStore';
import { CheckCircle2, AlertTriangle, Info } from 'lucide-react';

export default function Toast() {
  const { toast } = useUIStore();

  if (!toast) return null;

  const bgColor = toast.type === 'error' ? 'var(--color-danger)' : toast.type === 'warning' ? '#F59E0B' : 'var(--color-success)';
  
  let Icon = CheckCircle2;
  if (toast.type === 'error') Icon = AlertTriangle;
  if (toast.type === 'warning') Icon = Info;

  return (
    <div style={{
      position: 'fixed',
      bottom: '2rem',
      right: '2rem',
      backgroundColor: bgColor,
      color: 'white',
      padding: '1rem 1.5rem',
      borderRadius: 'var(--radius-md)',
      boxShadow: 'var(--shadow-lg)',
      zIndex: 9999,
      fontWeight: '500',
      animation: 'slideUp 0.3s ease-out',
      display: 'flex',
      alignItems: 'center',
      gap: '0.75rem'
    }}>
      <Icon size={20} />
      <span>{toast.message}</span>
    </div>
  );
}
