import { money, PAYMENT_LABELS } from "../lib/domain";

const estados = {
  partially_refunded: "Devolución parcial",
  refunded: "Devuelta",
  voided: "Anulada",
};

export default function Receipt({ sale, settings }) {
  const cliente = sale.clienteRecibo;
  const estado = estados[sale.status];
  const fecha = new Date(sale.created_at);

  return (
    <section className="print-section receipt" aria-label="Recibo de compra">
      <header className="receipt-header">
        {settings?.store_logo && <img src={settings.store_logo} alt="" />}
        <p className="receipt-business">{settings?.store_name || "StockPOS"}</p>
        {settings?.store_ruc && <p>Identificación: {settings.store_ruc}</p>}
        {settings?.store_address && <p>{settings.store_address}</p>}
        <h3>Recibo de compra</h3>
        <p className="receipt-reference">
          N.º {sale.id.slice(0, 8).toUpperCase()}
          <span aria-hidden="true"> · </span>
          <time dateTime={sale.created_at}>
            {fecha.toLocaleString("es-EC", {
              timeZone: "America/Guayaquil",
              dateStyle: "short",
              timeStyle: "short",
              hourCycle: "h23",
            })}
          </time>
        </p>
        {estado && (
          <p className="receipt-status">Venta {estado.toLowerCase()}</p>
        )}
      </header>

      {cliente && (
        <div className="receipt-customer">
          <h4>Cliente</h4>
          <p>
            <strong>{cliente.nombre}</strong>
          </p>
          <p>
            {cliente.identificacion.length === 13 ? "RUC" : "Cédula"}:{" "}
            {cliente.identificacion}
          </p>
          {cliente.correo && <p>{cliente.correo}</p>}
          {cliente.direccion && <p>{cliente.direccion}</p>}
        </div>
      )}

      <table aria-label="Detalle de la compra">
        <thead>
          <tr>
            <th scope="col">Producto</th>
            <th scope="col" abbr="Cantidad">
              Cant.
            </th>
            <th scope="col">Importe</th>
          </tr>
        </thead>
        <tbody>
          {sale.items?.map((item) => (
            <tr key={item.product_id}>
              <td>
                {item.product_name}
                <small>{money(item.unit_price)} por unidad</small>
              </td>
              <td>{item.quantity}</td>
              <td>{money(item.subtotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="receipt-summary">
        <div className="receipt-total">
          <span>
            {estado ? "Total original (USD)" : "Total de la compra (USD)"}
          </span>
          <strong>{money(sale.total)}</strong>
        </div>
        <dl className="receipt-payment">
          <div>
            <dt>Forma de pago</dt>
            <dd>{PAYMENT_LABELS[sale.payment_method]}</dd>
          </div>
          {sale.payment_method === "mixed" &&
            sale.payments?.map((p) => (
              <div key={p.method}>
                <dt>{PAYMENT_LABELS[p.method]}</dt>
                <dd>{money(p.amount)}</dd>
              </div>
            ))}
          {sale.amount_received != null && (
            <>
              <div>
                <dt>Efectivo recibido</dt>
                <dd>{money(sale.amount_received)}</dd>
              </div>
              <div>
                <dt>Cambio</dt>
                <dd>{money(sale.change_due)}</dd>
              </div>
            </>
          )}
        </dl>
      </div>

      <footer className="receipt-footer">
        <p>Gracias por su compra</p>
        <p>Comprobante interno de venta · Sin validez tributaria</p>
      </footer>
    </section>
  );
}
