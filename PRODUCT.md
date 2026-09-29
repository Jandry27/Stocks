# StockPOS

Una instalación para un minimarket: ventas por unidades con cámara o lector externo, inventario, caja, compras y controles por usuario. Para otro negocio se replica el código con una base Supabase independiente.

Precios finales en USD. Efectivo, tarjeta, transferencia y pagos mixtos; comprobantes internos imprimibles y archivos privados para transferencias. No genera facturas electrónicas ni procesa dinero con el banco. Requiere conexión.

Navegación: Vender, Caja, Resumen, Inventario, Compras, Ventas, Mi tienda y Mi cuenta. Los cajeros venden, gestionan su propio turno, consultan sus ventas y cambian su contraseña. Administradores registran ingresos/gastos/retiros, autorizan devoluciones/anulaciones, reciben compras, corrigen costos, importan productos y crean o desactivan cajeros.

Los cierres explican el efectivo esperado y exigen observación si hay diferencias. Las correcciones conservan la venta original y registran motivo, responsable, cantidades y medios del reembolso. Cada operación que altera dinero o existencias tiene protección frente a reintentos.

Compras calcula costo promedio ponderado. El margen bruto estimado utiliza los costos guardados al vender y excluye unidades sin costo conocido. No representa utilidad neta ni incluye gastos generales o pérdidas por devoluciones sin reposición.

Instalación operativa: configurar datos/logo, importar hasta 500 productos nuevos por archivo Excel/CSV, crear cajeros, abrir caja y realizar un ensayo de venta y cierre. El primer propietario y la infraestructura se configuran una vez siguiendo README.md.

Dominio y hosting público quedan para una fase posterior. La vista previa actual depende del Mac encendido. Antes de atender clientes reales se debe validar cámara, lector, impresora, recuperación de respaldos y capacitación del responsable.
