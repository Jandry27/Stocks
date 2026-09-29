import { useEffect, useId, useRef, useState } from "react";
import Modal from "./Modal";
export default function Scanner({ onScan, onClose, continuous = false }) {
  const id = useId().replace(/:/g, ""),
    callback = useRef(onScan),
    last = useRef(""),
    busy = useRef(false);
  const [message, setMessage] = useState("Apunta al código de barras."),
    [error, setError] = useState("");
  useEffect(() => {
    callback.current = onScan;
  }, [onScan]);
  useEffect(() => {
    let cancelled = false,
      scanner;
    async function start() {
      try {
        if (!window.isSecureContext)
          throw new Error("La cámara necesita una conexión HTTPS.");
        const { Html5Qrcode, Html5QrcodeSupportedFormats: F } =
          await import("html5-qrcode");
        if (cancelled) return;
        scanner = new Html5Qrcode(id, {
          formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128],
          verbose: false,
        });
        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 10,
            qrbox: (w, h) => ({
              width: Math.floor(Math.min(w * 0.85, 300)),
              height: Math.floor(Math.min(h * 0.6, 160)),
            }),
          },
          async (code) => {
            if (cancelled || busy.current || last.current === code) return;
            busy.current = true;
            last.current = code;
            try {
              const result = await callback.current(code);
              if (cancelled) return;
              if (result?.error) setMessage(result.error);
              else {
                setMessage(result?.message || `Detectado: ${code}`);
                navigator.vibrate?.(60);
              }
            } catch {
              if (!cancelled)
                setMessage("No se pudo consultar el producto. Reintenta.");
            } finally {
              if (continuous) busy.current = false;
            }
          },
          () => {},
        );
        if (cancelled) {
          await scanner.stop();
          scanner.clear();
        }
      } catch (err) {
        if (!cancelled)
          setError(
            err?.message?.includes("HTTPS")
              ? err.message
              : "No se pudo abrir la cámara. Revisa los permisos o busca por nombre o código.",
          );
      }
    }
    const timer = setTimeout(start, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (scanner?.isScanning)
        void scanner
          .stop()
          .then(() => scanner.clear())
          .catch(() => {});
    };
  }, [id, continuous]);
  return (
    <Modal
      title={continuous ? "Escanear compra" : "Escanear producto"}
      onClose={onClose}
    >
      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
      <div id={id} className="camera-reader" />
      <p aria-live="polite" className="notice">
        {message}
      </p>
      {continuous && (
        <>
          <p className="muted">
            Escanea un código distinto para continuar. Para otra unidad del
            mismo producto, pulsa el botón.
          </p>
          <button
            className="btn btn-outline full"
            onClick={() => {
              last.current = "";
              setMessage("Listo para repetir el producto.");
            }}
          >
            Escanear otra unidad igual
          </button>
        </>
      )}
      <button className="btn btn-primary full" onClick={onClose}>
        Cerrar escáner
      </button>
    </Modal>
  );
}
