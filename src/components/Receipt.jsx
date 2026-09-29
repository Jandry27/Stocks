import { money } from "../lib/domain";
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
      <p>
        Pago:{" "}
        {
          { cash: "Efectivo", card: "Tarjeta", transfer: "Transferencia" }[
            sale.payment_method
          ]
        }
      </p>
      {sale.payment_method === "cash" && sale.amount_received != null && (
        <p>
          Recibido: {money(sale.amount_received)} · Cambio:{" "}
          {money(sale.change_due)}
        </p>
      )}
      <p className="muted">
        Gracias por tu compra. Comprobante interno; no es una factura
        electrónica.
      </p>
    </section>
  );
}
