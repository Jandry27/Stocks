import { money, PAYMENT_LABELS } from "../lib/domain";
export default function Receipt({ sale, settings }) {
  return (
    <section
      className="print-section receipt"
      aria-label="Comprobante de venta"
    >
      <h2>{settings?.store_name || "StockPOS"}</h2>
      <p>{settings?.store_address}</p>
      {settings?.store_ruc && <p>Identificación: {settings.store_ruc}</p>}
      <p>Comprobante de venta · {sale.id?.slice(0, 8)}</p>
      <p>
        {new Date(sale.created_at).toLocaleString("es-EC", {
          timeZone: "America/Guayaquil",
        })}
      </p>
      <table>
        <thead>
          <tr>
            <th>Producto</th>
            <th>Cant.</th>
            <th>Subtotal</th>
          </tr>
        </thead>
        <tbody>
          {sale.items?.map((item) => (
            <tr key={item.product_id}>
              <td>
                {item.product_name}
                <small>{money(item.unit_price)} c/u</small>
              </td>
              <td>{item.quantity}</td>
              <td>{money(item.subtotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="total-line">
        <span>Total</span>
        <strong>{money(sale.total)}</strong>
      </div>
      <p>Pago: {PAYMENT_LABELS[sale.payment_method]}</p>
      {sale.amount_received != null && (
        <p>
          Recibido: {money(sale.amount_received)} · Cambio:{" "}
          {money(sale.change_due)}
        </p>
      )}
      {sale.payment_method === "mixed" &&
        sale.payments?.map((p) => (
          <p key={p.method}>
            {PAYMENT_LABELS[p.method]}: {money(p.amount)}
          </p>
        ))}
      {sale.status && sale.status !== "completed" && (
        <p>
          Estado:{" "}
          {
            {
              partially_refunded: "Devolución parcial",
              refunded: "Devuelta",
              voided: "Anulada",
            }[sale.status]
          }
        </p>
      )}
      <p className="muted">
        Gracias por tu compra. Comprobante interno; no es una factura
        electrónica.
      </p>
    </section>
  );
}
