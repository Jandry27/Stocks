import { useState } from "react";
import { supabase } from "../lib/supabase";
import { errorMessage } from "../lib/domain";
import { guardarDatosRecibo } from "../lib/clienteRecibo";

const datosVacios = {
  identificacion: "",
  nombre: "",
  correo: "",
  direccion: "",
};
const documentoValido = /^(?:[0-9]{10}|[0-9]{13})$/;

export default function ClienteRecibo({ ventaId, cliente, onSaved, onBusy }) {
  const [datos, setDatos] = useState(cliente ?? datosVacios);
  const [documentoBuscado, setDocumentoBuscado] = useState(
    cliente?.identificacion,
  );
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const documento = datos.identificacion.trim();

  async function ejecutar(operacion) {
    setOcupado(true);
    onBusy(true);
    setError("");
    setMensaje("");
    try {
      await operacion();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setOcupado(false);
      onBusy(false);
    }
  }

  function buscar() {
    if (!documentoValido.test(documento)) {
      setError("Ingresa una cédula de 10 dígitos o un RUC de 13 dígitos.");
      return;
    }
    void ejecutar(async () => {
      const { data, error } = await supabase
        .from("clientes_recibo")
        .select("identificacion,nombre,correo,direccion")
        .eq("identificacion", documento)
        .maybeSingle();
      if (error) throw error;
      setDatos(data ?? { ...datosVacios, identificacion: documento });
      setDocumentoBuscado(documento);
      if (!data)
        setMensaje("Cliente nuevo. Completa sus datos para guardarlo.");
    });
  }

  function guardar(event) {
    event.preventDefault();
    if (!documentoBuscado || documento !== documentoBuscado) {
      buscar();
      return;
    }
    if (!datos.nombre.trim()) {
      setError("Ingresa el nombre o la razón social.");
      return;
    }
    const datosCliente = {
      ...datos,
      identificacion: documento,
      nombre: datos.nombre.trim(),
    };
    if (!ventaId) {
      onSaved(datosCliente);
      return;
    }
    void ejecutar(async () => {
      const data = await guardarDatosRecibo(ventaId, datosCliente);
      setDatos(data);
      onSaved(data);
      setMensaje("Datos guardados en el recibo.");
    });
  }

  return (
    <form onSubmit={guardar}>
      <fieldset disabled={ocupado}>
        <legend>Datos del cliente (opcional)</legend>
        <label className="field">
          Cédula o RUC
          <input
            className="input"
            inputMode="numeric"
            placeholder="10 dígitos de cédula o 13 de RUC"
            maxLength={13}
            value={datos.identificacion}
            onChange={(event) => {
              setDatos({ ...datosVacios, identificacion: event.target.value });
              setDocumentoBuscado(undefined);
              setMensaje("");
              setError("");
            }}
          />
        </label>
        {documentoBuscado && documento === documentoBuscado ? (
          <>
            <label className="field">
              Nombre o razón social
              <input
                className="input"
                required
                maxLength={150}
                value={datos.nombre}
                onChange={(event) =>
                  setDatos({ ...datos, nombre: event.target.value })
                }
              />
            </label>
            <label className="field">
              Correo
              <input
                className="input"
                type="email"
                maxLength={254}
                value={datos.correo}
                onChange={(event) =>
                  setDatos({ ...datos, correo: event.target.value })
                }
              />
            </label>
            <label className="field">
              Dirección
              <input
                className="input"
                maxLength={200}
                value={datos.direccion}
                onChange={(event) =>
                  setDatos({ ...datos, direccion: event.target.value })
                }
              />
            </label>
            <button className="btn btn-outline" type="submit">
              {ventaId ? "Guardar datos del recibo" : "Usar datos en el recibo"}
            </button>
          </>
        ) : (
          <button className="btn btn-outline" type="submit">
            Buscar cliente
          </button>
        )}
      </fieldset>
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {mensaje && <p role="status">{mensaje}</p>}
    </form>
  );
}
