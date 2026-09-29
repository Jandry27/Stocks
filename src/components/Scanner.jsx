import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, CheckCircle2 } from 'lucide-react';

export default function Scanner({ onScan, onClose }) {
  const [error, setError] = useState(null);
  const [detectedCode, setDetectedCode] = useState(null);
  const scannerRef = useRef(null);
  const mountedRef = useRef(true);
  const isScanningRef = useRef(false);

  const stopAndClean = useCallback(async (scannerInstance) => {
    if (!scannerInstance) return;
    try {
      const state = scannerInstance.getState();
      // 2 = SCANNING, 3 = PAUSED
      if (state === 2 || state === 3) {
        await scannerInstance.stop();
      }
      scannerInstance.clear();
    } catch (err) {
      console.warn('Error limpiando scanner:', err);
    }
  }, []);

  const handleClose = useCallback(async () => {
    mountedRef.current = false;
    if (scannerRef.current) {
      await stopAndClean(scannerRef.current);
    }
    // Limpieza forzada del DOM
    const readerEl = document.getElementById('reader');
    if (readerEl) readerEl.innerHTML = '';
    onClose();
  }, [stopAndClean, onClose]);

  useEffect(() => {
    let ignore = false;
    let html5QrCode = null;

    const startScanning = async () => {
      // Limpiar DOM previo
      const readerEl = document.getElementById('reader');
      if (readerEl) readerEl.innerHTML = '';

      const formatsToSupport = [
        Html5QrcodeSupportedFormats.EAN_13,
        Html5QrcodeSupportedFormats.EAN_8,
        Html5QrcodeSupportedFormats.UPC_A,
        Html5QrcodeSupportedFormats.UPC_E,
        Html5QrcodeSupportedFormats.CODE_128,
      ];

      html5QrCode = new Html5Qrcode('reader', { formatsToSupport, verbose: false });
      scannerRef.current = html5QrCode;

      let cameraId = null;
      try {
        const cameras = await Html5Qrcode.getCameras();
        if (ignore) return; // Si se desmontó mientras pedía permisos

        if (cameras && cameras.length > 0) {
          const mainBack = cameras.find(c =>
            c.label.toLowerCase() === 'back camera' ||
            c.label.toLowerCase() === 'cámara trasera'
          );
          const anyBack = cameras.find(c =>
            c.label.toLowerCase().includes('back') ||
            c.label.toLowerCase().includes('trasera') ||
            c.label.toLowerCase().includes('rear')
          );
          const chosen = mainBack || anyBack || cameras[cameras.length - 1];
          cameraId = chosen.id;
        }
      } catch (e) {
        console.warn('No se pudo enumerar cámaras, usando facingMode:', e);
      }

      if (ignore) return;

      const cameraConfig = cameraId
        ? cameraId
        : { facingMode: 'environment' };

      try {
        await html5QrCode.start(
          cameraConfig,
          {
            fps: 10,
            qrbox: { width: 280, height: 180 },
            disableFlip: true,
          },
          async (decodedText) => {
            if (ignore || !isScanningRef.current) return;
            isScanningRef.current = false;

            if (navigator.vibrate) navigator.vibrate([80]);
            setDetectedCode(decodedText);

            await stopAndClean(html5QrCode);

            setTimeout(() => {
              if (!ignore) onScan(decodedText);
            }, 200);
          },
          () => {} // Ignorar callbacks de "no detectado"
        );

        if (!ignore) {
          isScanningRef.current = true;
        } else {
          // Si se desmontó JUSTO mientras hacíamos start(), debemos detenerlo
          stopAndClean(html5QrCode);
        }
      } catch (err) {
        if (!ignore) {
          console.error('Error al iniciar cámara:', err);
          setError('No se pudo iniciar la cámara. Verifica permisos.');
        }
      }
    };

    // Dar un pequeño delay para asegurar que el DOM del Modal está listo y limpio
    setTimeout(() => {
      if (!ignore) startScanning();
    }, 100);

    return () => {
      ignore = true;
      isScanningRef.current = false;
      if (html5QrCode) {
        stopAndClean(html5QrCode).then(() => {
          const el = document.getElementById('reader');
          if (el) el.innerHTML = '';
        });
      } else {
        const el = document.getElementById('reader');
        if (el) el.innerHTML = '';
      }
    };
  }, [stopAndClean, onScan]);

  return (
    <div className="scanner-overlay">
      <div className="scanner-container">
        <div className="scanner-header">
          <h3 style={{ margin: 0 }}>Escanear Producto</h3>
          <button onClick={handleClose} className="scanner-close-btn">×</button>
        </div>

        {error ? (
          <div className="scanner-error">
            <Camera size={48} style={{ color: 'var(--color-text-muted)', opacity: 0.5 }} />
            <p>{error}</p>
            <button className="btn btn-primary" onClick={handleClose}>Cerrar</button>
          </div>
        ) : (
          <div className="scanner-video-wrapper">
            <div
              id="reader"
              style={{ width: '100%', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}
            ></div>

            {detectedCode && (
              <div className="scanner-detected">
                <CheckCircle2 size={16} /> <span>{detectedCode}</span>
              </div>
            )}
          </div>
        )}

        <p className="scanner-hint">
          {detectedCode ? '¡Código detectado!' : 'Apunta la cámara al código de barras.'}
        </p>
      </div>

      <style>{`
        .scanner-overlay {
          position: fixed;
          top: 0; left: 0; right: 0; bottom: 0;
          background-color: rgba(0, 0, 0, 0.85);
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          z-index: 1000;
          padding: 1rem;
          animation: fadeIn 0.2s ease;
        }
        .scanner-container {
          background-color: var(--color-bg-card);
          padding: 1rem;
          border-radius: var(--radius-lg);
          width: 100%;
          max-width: 420px;
          box-shadow: 0 20px 60px rgba(0,0,0,0.5);
        }
        .scanner-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 1rem;
        }
        .scanner-close-btn {
          background: none;
          border: none;
          font-size: 1.5rem;
          cursor: pointer;
          color: var(--color-danger);
          width: 36px;
          height: 36px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          transition: background 0.2s;
        }
        .scanner-close-btn:hover { background: rgba(255,59,48,0.1); }
        .scanner-video-wrapper {
          position: relative;
          width: 100%;
          border-radius: var(--radius-md);
          overflow: hidden;
          background: #000;
          min-height: 280px;
        }
        .scanner-detected {
          position: absolute;
          bottom: 14px;
          left: 50%;
          transform: translateX(-50%);
          background: rgba(0,200,83,0.9);
          color: white;
          padding: 0.5rem 1.2rem;
          border-radius: 20px;
          font-weight: 600;
          font-size: 0.9rem;
          white-space: nowrap;
          animation: fadeIn 0.2s ease;
          z-index: 10;
          display: flex;
          align-items: center;
          gap: 0.4rem;
        }
        .scanner-error {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.75rem;
          padding: 2rem 1rem;
          text-align: center;
          color: var(--color-text-muted);
        }
        .scanner-hint {
          text-align: center;
          margin-top: 0.75rem;
          margin-bottom: 0;
          font-size: 0.875rem;
          color: var(--color-text-muted);
        }
        #reader a { display: none !important; }
        #reader video { object-fit: cover !important; }
        /* Ocultar el selector de cámaras que genera html5-qrcode */
        #reader__dashboard_section_csr,
        #reader__dashboard_section_swaplink { display: none !important; }
      `}</style>
    </div>
  );
}
