export default function OperationNotice({ operation }) {
  return (
    <>
      {operation.pending && (
        <p className="notice">
          Hay un intento pendiente. Verifícalo antes de registrar otro
          movimiento.
        </p>
      )}
      {operation.error && (
        <p className="error-message" role="alert">
          {operation.error}
        </p>
      )}
    </>
  );
}
