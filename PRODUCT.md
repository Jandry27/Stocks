# StockPOS

Una instalación independiente para un minimarket. Cobro por unidades con escáner de cámara o lector externo, catálogo, entradas y salidas de inventario, caja y reportes. Prioriza exactitud de ventas, uso móvil y controles de acceso en PostgreSQL.

El precio del catálogo es el precio final en USD. El sistema no calcula utilidad ni genera facturas electrónicas. No se ofrece operación offline. Para otro negocio se replica el código con una base Supabase independiente.

Navegación: Vender, Caja, Resumen, Inventario, Ventas y Mi tienda. Los cajeros acceden únicamente a Vender, Caja y sus Ventas. Los administradores gestionan catálogo y reportes.

Antes de la primera venta real: verificar permisos, apertura/cierre, cámara y comprobantes en los equipos del cliente; configurar y probar recuperación de datos; capacitar al responsable.
