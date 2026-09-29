import React, { useState } from 'react';
import { Store, Camera, FileText, MapPin, Database, ChevronRight, Check, CreditCard, Power } from 'lucide-react';
import { useUIStore } from '../store/uiStore';
import { useAuthStore } from '../store/authStore';
import CategoryManagerModal from '../components/CategoryManagerModal';

export default function Settings() {
  const { showToast } = useUIStore();
  const { profile, storeSettings, updateStoreSettings } = useAuthStore();
  
  const [showCategories, setShowCategories] = useState(false);
  const fileInputRef = React.useRef(null);

  // Estados para configuración local (Dueño)
  const [storeName, setStoreName] = useState(storeSettings?.store_name || '');
  const [storeLogo, setStoreLogo] = useState(storeSettings?.store_logo || null);
  const [storeRuc, setStoreRuc] = useState(storeSettings?.store_ruc || '');
  const [storeAddress, setStoreAddress] = useState(storeSettings?.store_address || '');
  const [savedOwner, setSavedOwner] = useState(false);

  // Estados para panel de suscripción (Admin)
  const [subDate, setSubDate] = useState(
    storeSettings?.subscription_end_date 
      ? new Date(storeSettings.subscription_end_date).toISOString().split('T')[0]
      : ''
  );
  const [isActive, setIsActive] = useState(storeSettings?.is_active ?? true);
  const [savingAdmin, setSavingAdmin] = useState(false);

  const isOwner = profile?.role === 'owner';
  const isAdmin = profile?.role === 'superadmin';

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      showToast('La imagen es muy grande (máximo 2MB)', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        // Comprimir imagen usando canvas
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 250;
        const MAX_HEIGHT = 250;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        
        // Guardar como JPEG con calidad 0.7 para que pese muy poco
        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7);
        setStoreLogo(compressedBase64);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSaveOwnerProfile = async () => {
    try {
      await updateStoreSettings({
        store_name: storeName,
        store_logo: storeLogo,
        store_ruc: storeRuc,
        store_address: storeAddress
      });
      setSavedOwner(true);
      showToast('Perfil de tienda actualizado ✅');
      setTimeout(() => setSavedOwner(false), 2000);
    } catch (error) {
      showToast('Error al actualizar perfil. ¿Ejecutaste el SQL?', 'error');
    }
  };

  const handleSaveSubscription = async () => {
    if (!subDate) {
      showToast('Selecciona una fecha', 'error');
      return;
    }
    
    setSavingAdmin(true);
    try {
      await updateStoreSettings({
        subscription_end_date: `${subDate}T23:59:59Z`,
        is_active: isActive
      });
      showToast('Suscripción actualizada exitosamente');
    } catch (error) {
      showToast('Error al actualizar la suscripción', 'error');
    } finally {
      setSavingAdmin(false);
    }
  };

  // ==========================================
  // VISTA PREMIUM PARA EL DUEÑO (Perfil de Tienda)
  // ==========================================
  if (isOwner) {
    return (
      <div className="settings-page premium-bg">
        <div className="premium-header">
          <h1>Perfil del Negocio</h1>
          <p>Configura la identidad de tu empresa para recibos y reportes.</p>
        </div>

        <div className="premium-card">
          <div className="premium-card-body">
            {/* Logo Upload */}
            <div className="logo-upload-section">
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleImageUpload} 
                accept="image/*" 
                style={{ display: 'none' }} 
              />
              <div className="logo-circle" onClick={() => fileInputRef.current?.click()}>
                {storeLogo ? (
                  <img src={storeLogo} alt="Logo de la Empresa" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <Store size={32} style={{ color: 'var(--color-primary)' }} />
                )}
                <div className="logo-overlay">
                  <Camera size={20} />
                </div>
              </div>
              <div className="logo-info">
                <h3>Logo de la Empresa</h3>
                <p>Formatos recomendados: PNG, JPG. Tamaño ideal: 250x250px.</p>
                <button className="btn btn-outline btn-sm" onClick={() => fileInputRef.current?.click()}>
                  Subir Imagen
                </button>
              </div>
            </div>

            <hr className="premium-divider" />

            {/* Formulario de Perfil */}
            <div className="premium-form">
              <div className="form-group">
                <label><Store size={16} /> Nombre Comercial</label>
                <input
                  type="text"
                  className="input premium-input"
                  placeholder="Ej. Mi Supermercado S.A."
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                />
              </div>

              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label><FileText size={16} /> Documento (RUC/NIT)</label>
                  <input
                    type="text"
                    className="input premium-input"
                    placeholder="Ej. 1790000000001"
                    value={storeRuc}
                    onChange={(e) => setStoreRuc(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label><MapPin size={16} /> Dirección Principal</label>
                <textarea
                  className="input premium-input"
                  placeholder="Ej. Av. Principal 123 y Calle Secundaria, Ciudad"
                  rows="2"
                  value={storeAddress}
                  onChange={(e) => setStoreAddress(e.target.value)}
                ></textarea>
              </div>
            </div>
            
            <div className="premium-actions">
              <button 
                className="btn btn-primary premium-save-btn" 
                onClick={handleSaveOwnerProfile}
              >
                {savedOwner ? <><Check size={20} /> Guardado</> : 'Guardar Perfil'}
              </button>
            </div>
          </div>
        </div>

        {/* Categorías (Mantenido porque es esencial para el inventario) */}
        <div className="premium-card" style={{ marginTop: '1.5rem' }}>
          <button className="premium-list-item" onClick={() => setShowCategories(true)}>
            <div className="premium-list-content">
              <div className="icon-box"><Database size={20} /></div>
              <div>
                <h4>Categorías de Productos</h4>
                <p>Gestiona las familias y clasificaciones de tu inventario.</p>
              </div>
            </div>
            <ChevronRight size={20} className="arrow-icon" />
          </button>
        </div>

        {showCategories && <CategoryManagerModal onClose={() => setShowCategories(false)} />}
        
        <SettingsStyles />
      </div>
    );
  }

  // ==========================================
  // VISTA PARA SUPER ADMIN (Suscripción)
  // ==========================================
  if (isAdmin) {
    return (
      <div className="settings-page">
        <div className="settings-header">
          <h1>Suscripción de Tienda</h1>
          <p style={{ color: 'var(--color-text-muted)', margin: 0 }}>Panel de control administrativo (SaaS)</p>
        </div>

        <div className="settings-section">
          <div className="settings-section-title" style={{ color: 'var(--color-primary)' }}>
            <CreditCard size={18} /> Cobro y Fechas
          </div>
          
          <div className="settings-card" style={{ border: '2px solid var(--color-primary)' }}>
            <div className="settings-field">
              <label className="settings-label">Fecha de Vencimiento del Pago</label>
              <input
                type="date"
                className="input"
                value={subDate}
                onChange={e => setSubDate(e.target.value)}
                style={{ fontSize: '1.1rem', padding: '0.75rem' }}
              />
              <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', margin: '0.25rem 0 0' }}>
                Si faltan 5 días o menos para esta fecha, el cliente verá un aviso. Si la fecha pasa, se bloqueará la app.
              </p>
            </div>

            <div className="settings-toggle-row" style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--color-border)' }}>
              <div>
                <div className="settings-toggle-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Power size={18} style={{ color: isActive ? '#10B981' : '#EF4444' }} />
                  Estado de la Cuenta
                </div>
                <div style={{ fontSize: '0.85rem', color: isActive ? '#10B981' : '#EF4444', fontWeight: '600', marginTop: '0.2rem' }}>
                  {isActive ? 'Activa y funcionando' : 'Suspendida (Bloqueada)'}
                </div>
              </div>
              <button
                className={`settings-toggle-btn ${isActive ? 'on' : 'off'}`}
                onClick={() => setIsActive(!isActive)}
                style={{ background: isActive ? '#10B981' : '#EF4444' }}
              >
                <span className="settings-toggle-knob"></span>
              </button>
            </div>

            <button 
              className="btn btn-primary" 
              style={{ marginTop: '1rem', padding: '1rem', fontSize: '1.1rem' }}
              onClick={handleSaveSubscription}
              disabled={savingAdmin}
            >
              {savingAdmin ? 'Guardando...' : 'Aplicar Cambios'}
            </button>
          </div>
        </div>

        <SettingsStyles />
      </div>
    );
  }

  return null;
}

// Estilos compartidos y premium
const SettingsStyles = () => (
  <style>{`
    .settings-page {
      padding: 1rem;
      max-width: 720px;
      margin: 0 auto;
    }

    /* === PREMIUM OWNER STYLES === */
    .premium-bg {
      min-height: 100%;
    }

    .premium-header {
      margin-bottom: 1.25rem;
    }
    
    .premium-header h1 {
      font-size: 1.3rem;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: var(--color-text-main);
      margin: 0 0 0.25rem;
    }

    .premium-header p {
      color: var(--color-text-muted);
      font-size: 0.8rem;
      margin: 0;
    }

    .premium-card {
      background: var(--color-bg-card);
      border: 1px solid var(--color-border);
      border-radius: 12px;
      box-shadow: none;
      overflow: hidden;
    }

    .premium-card-body {
      padding: 1rem;
    }

    .logo-upload-section {
      display: flex;
      align-items: center;
      gap: 1rem;
      margin-bottom: 1.25rem;
    }

    .logo-circle {
      width: 60px;
      height: 60px;
      border-radius: 50%;
      background: var(--color-bg-main);
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      overflow: hidden;
      border: 2px dashed var(--color-border);
      cursor: pointer;
      transition: all 0.2s;
      flex-shrink: 0;
    }

    .logo-circle:hover {
      border-color: var(--color-text-main);
    }

    .logo-overlay {
      position: absolute;
      bottom: 0; left: 0; right: 0;
      background: var(--color-text-main);
      color: var(--color-bg-main);
      height: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0;
      transition: opacity 0.2s;
    }

    .logo-circle:hover .logo-overlay {
      opacity: 1;
    }

    .logo-info h3 { margin: 0 0 0.15rem; font-size: 0.9rem; }
    .logo-info p { margin: 0 0 0.5rem; color: var(--color-text-muted); font-size: 0.7rem; }
    .btn-sm { padding: 0.3rem 0.6rem; font-size: 0.75rem; }

    .premium-divider {
      border: 0;
      height: 1px;
      background: linear-gradient(to right, transparent, var(--color-border), transparent);
      margin: 1.25rem 0;
    }

    .premium-form {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .form-row {
      display: flex;
      gap: 0.75rem;
    }

    .premium-form label {
      display: flex;
      align-items: center;
      gap: 0.3rem;
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--color-text-main);
      margin-bottom: 0.35rem;
    }

    .premium-form label svg { width: 14px; height: 14px; }

    .premium-input {
      background: var(--color-bg-main);
      border: 1px solid var(--color-border);
      transition: all 0.2s;
      font-size: 0.85rem;
      padding: 0.6rem 0.75rem;
    }

    .premium-input:focus {
      background: var(--color-bg-card);
      border-color: var(--color-text-main);
    }

    .premium-actions {
      margin-top: 1.25rem;
      display: flex;
      justify-content: flex-end;
    }

    .premium-save-btn {
      padding: 0.6rem 1.5rem;
      font-size: 0.85rem;
      border-radius: 10px;
      display: flex;
      align-items: center;
      gap: 0.4rem;
      width: 100%;
      justify-content: center;
    }

    .premium-list-item {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 1rem;
      background: transparent;
      border: none;
      cursor: pointer;
      transition: background 0.2s;
    }

    .premium-list-item:hover {
      background: var(--color-bg-alt);
    }

    .premium-list-item:hover .arrow-icon {
      transform: translateX(4px);
      color: var(--color-text-main);
    }

    .premium-list-content {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      text-align: left;
    }

    .icon-box {
      width: 36px; height: 36px;
      border-radius: 10px;
      background: var(--color-bg-alt);
      color: var(--color-text-main);
      border: 1px solid var(--color-border);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .icon-box svg { width: 16px; height: 16px; }

    .premium-list-content h4 { margin: 0 0 0.1rem; font-size: 0.9rem; }
    .premium-list-content p { margin: 0; color: var(--color-text-muted); font-size: 0.75rem; }
    .arrow-icon { color: var(--color-text-muted); transition: all 0.2s; }


    /* === ADMIN & SHARED STYLES === */
    .settings-header { margin-bottom: 1rem; }
    .settings-header h1 { margin: 0 0 0.25rem; font-size: 1.3rem; }
    .settings-header p { font-size: 0.8rem; }
    .settings-section { margin-bottom: 1rem; }
    .settings-section-title {
      display: flex; align-items: center; gap: 0.5rem;
      font-size: 0.7rem; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.08em; color: var(--color-text-muted);
      margin-bottom: 0.5rem; padding: 0 0.25rem;
    }
    .settings-card {
      background: var(--color-bg-card);
      border: 1px solid var(--color-border);
      border-radius: 12px;
      padding: 1rem;
      box-shadow: var(--shadow-sm);
      display: flex; flex-direction: column; gap: 0.75rem;
    }
    .settings-field { display: flex; flex-direction: column; gap: 0.35rem; }
    .settings-label { font-size: 0.8rem; font-weight: 600; color: var(--color-text-main); }
    .settings-toggle-row { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; }
    .settings-toggle-label { font-weight: 600; font-size: 0.85rem; }
    .settings-toggle-btn {
      position: relative; width: 44px; height: 24px; border-radius: 12px;
      border: none; cursor: pointer; transition: background 0.25s;
      display: flex; align-items: center; padding: 0 3px; flex-shrink: 0;
    }
    .settings-toggle-btn.on { background: var(--color-primary); justify-content: flex-end; }
    .settings-toggle-btn.off { background: var(--color-border); justify-content: flex-start; }
    .settings-toggle-knob {
      width: 18px; height: 18px; background: white; border-radius: 50%;
      box-shadow: 0 1px 3px rgba(0,0,0,0.2);
    }

    /* ===== DESKTOP ===== */
    @media (min-width: 768px) {
      .settings-page { padding: 1.5rem; }
      .premium-header { margin-bottom: 2rem; }
      .premium-header h1 { font-size: 2rem; margin: 0 0 0.5rem; }
      .premium-header p { font-size: 1.05rem; }
      .premium-card { border-radius: 20px; }
      .premium-card-body { padding: 2rem; }
      .logo-upload-section { gap: 1.5rem; margin-bottom: 2rem; }
      .logo-circle { width: 80px; height: 80px; }
      .logo-overlay { height: 30px; }
      .logo-info h3 { font-size: 1.1rem; margin: 0 0 0.25rem; }
      .logo-info p { font-size: 0.85rem; margin: 0 0 0.75rem; }
      .btn-sm { padding: 0.4rem 0.8rem; font-size: 0.85rem; }
      .premium-divider { margin: 2rem 0; }
      .premium-form { gap: 1.25rem; }
      .form-row { gap: 1rem; }
      .premium-form label { font-size: 0.9rem; gap: 0.4rem; margin-bottom: 0.5rem; }
      .premium-form label svg { width: 16px; height: 16px; }
      .premium-input { font-size: 1rem; padding: 0.75rem 1rem; }
      .premium-actions { margin-top: 2rem; }
      .premium-save-btn { padding: 0.8rem 2rem; font-size: 1rem; border-radius: 12px; width: auto; }
      .premium-list-item { padding: 1.5rem 2rem; }
      .premium-list-content { gap: 1.25rem; }
      .icon-box { width: 44px; height: 44px; border-radius: 12px; }
      .icon-box svg { width: 20px; height: 20px; }
      .premium-list-content h4 { font-size: 1.1rem; margin: 0 0 0.2rem; }
      .premium-list-content p { font-size: 0.9rem; }
      .settings-header { margin-bottom: 1.5rem; }
      .settings-header h1 { font-size: 1.6rem; }
      .settings-header p { font-size: 0.9rem; }
      .settings-section { margin-bottom: 1.5rem; }
      .settings-section-title { font-size: 0.8rem; margin-bottom: 0.75rem; }
      .settings-card { border-radius: var(--radius-lg); padding: 1.25rem; gap: 1rem; }
      .settings-label { font-size: 0.9rem; }
      .settings-toggle-label { font-size: 0.95rem; }
      .settings-toggle-btn { width: 52px; height: 28px; border-radius: 14px; padding: 0 4px; }
      .settings-toggle-knob { width: 20px; height: 20px; }
    }
  `}</style>
);
