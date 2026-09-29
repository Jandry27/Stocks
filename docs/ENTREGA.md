# Entrega de desarrollo · 29 de septiembre de 2026

Alcance: una tienda por instalación. Rama `desarrollo/tienda-unica`. Se conserva el diseño aprobado y el cobro con coma o punto decimal. No se contrató dominio ni se publicó el frontend en un hosting.

## Los cuatro bloques

1. **Caja completa:** ingresos adicionales, gastos y retiros con motivo; pagos mixtos; explicación del saldo esperado; historial de cierres, diferencias y reembolsos. Los movimientos administrativos no pueden dejar la caja en negativo.
2. **Correcciones controladas:** devoluciones parciales y anulaciones completas desde Ventas. Original conservado, motivo y responsable, límites de cantidad y reembolso, reposición opcional de productos vendibles. Administrador y caja propia abierta obligatorios. Los reembolsos bancarios se hacen fuera del sistema y se registran aquí.
3. **Compras y costos:** proveedores, recepción por producto, costo unitario, referencias sin duplicados por proveedor e historial. Pagar desde caja genera gasto atómico. Costo promedio ponderado, asignación inicial/corrección auditada y margen bruto estimado. Los reintentos de costos tampoco sobrescriben cambios posteriores.
4. **Instalación sencilla:** datos/logo, guía inicial, plantilla CSV, importación Excel/CSV con vista previa y validación (500 productos, 2 MB, sin sobrescribir códigos), alta/activación/desactivación de cajeros y cambio de contraseña propia. El alta se audita y solo un administrador puede completarla.

## Backend

Migraciones 202609290001 a 202609290006 aplicadas a Tiendas (`rkzsbietbaldwweygbvb`). Función `manage-cashiers` desplegada y validada con sesión y rol en el servidor. La clave administrativa permanece únicamente en Supabase. El primer propietario sigue requiriendo configuración inicial de infraestructura; la administración cotidiana de cajeros se hace en la aplicación.

Las pruebas SQL ejecutadas en Tiendas estuvieron contenidas en transacciones revertidas. Se conservaron los registros del negocio. Las cuentas temporales de la prueba de altas fueron eliminadas al finalizar. SuColor no fue modificado.

## Verificación

- 21 pruebas de negocio aprobadas: importes, inventario, reintentos, pago mixto y normalización de importaciones.
- 19 pruebas de navegador aprobadas: ventas, transferencias privadas, navegación móvil y escritorio; gasto y costo pendientes recuperados tras recargar; compra; importación de un Excel real; devolución parcial; alta de cajero y cambio de contraseña. Backend simulado para estas pruebas.
- SQL real: saldo/cierre, reparto mixto, reembolsos limitados, no doble reposición, anulación, compra con gasto atómico, promedio ponderado, importación integral y restricciones por rol.
- Alta real: acceso anónimo rechazado, alta/reintento sin duplicado, sesión de cajero, bloqueo de administración, desactivación, auditoría única y protección de administradores.
- Compilación, formato y análisis estático aprobados; auditoría completa de dependencias sin vulnerabilidades reportadas.
- Túnel HTTPS comprobado: entrega la compilación actual y sus archivos.

## Límites del piloto

El margen es bruto estimado: excluye costos desconocidos, gastos generales y pérdidas por devoluciones sin reposición. Los costos anteriores no se reconstruyen. Las compras registran mercadería recibida y pagos externos o de caja; no llevan cuentas por pagar. No hay facturación electrónica, ventas por peso, inventario por lotes ni ventas sin conexión.

La vista previa depende de este Mac encendido. Falta validar en los equipos reales del cliente la cámara, lector e impresora, además de probar recuperación de respaldos y realizar capacitación. Para otra tienda, usar su propio Supabase y seguir README.md.
