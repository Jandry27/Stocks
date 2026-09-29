# Entrega de desarrollo · 29 de septiembre de 2026

Alcance: una tienda por instalación. Rama `desarrollo/tienda-unica`. Base inicial preservada en el commit `6d29f6d`.

## Cambios

- Ventas atómicas con validación de precio, existencias, caja y usuario en PostgreSQL.
- Identidad persistente por intento para reintentar ventas sin duplicarlas.
- Apertura y cierre de caja; cálculo de efectivo esperado en el servidor.
- Entradas y salidas atómicas de inventario, historial de movimientos y archivo de productos.
- Edición y eliminación de categorías implementadas; existencias fuera de la edición directa de productos.
- Roles aplicados en interfaz y base de datos; limpieza de estados al cambiar de sesión.
- Altas nuevas deshabilitadas hasta su autorización administrativa.
- Escaneo continuo con protección de repetición del mismo código y escaneo para recibir mercadería.
- Selección explícita de coincidencias al buscar por nombre.
- Comprobantes imprimibles con detalle y recuperación desde historial.
- Resumen diario, semanal y mensual; productos más vendidos agrupados en el servidor.
- Interfaz móvil, cobro fijo visible, carga diferida de pantallas y mensajes de error accionables.

## Base de datos

Migraciones 202609290001 y 202609290002 aplicadas al proyecto Tiendas (`rkzsbietbaldwweygbvb`). Se conservaron los 31 productos, 11 ventas y 2 perfiles existentes. Se eliminaron permisos de acceso anónimo de las tablas funcionales de Stocks. SuColor no fue modificado.

## Evidencia

- 12 pruebas de negocio en Node aprobadas.
- 4 pruebas de navegador Chrome aprobadas; tamaños 1440 px y 390 px. El backend de estas pruebas está simulado.
- Pruebas SQL locales aprobadas: idempotencia, saldo, atomicidad y permisos de cajero/anónimo.
- Concurrencia real en PostgreSQL local: dos cajas compiten por una unidad; solo una venta aprobada.
- Prueba de venta y reintento en Tiendas, dentro de una transacción revertida: aprobada.
- Lint sin advertencias y compilación de producción verificados.
- npm audit sin vulnerabilidades tras retirar la herramienta de prueba obsoleta.

## Antes de atender clientes reales

Validar cámara en iPhone y Android, lector e impresora del cliente, sesión real de cada rol y recuperación de respaldos. Esta entrega no incluye publicación en un hosting, facturación electrónica, ventas por peso, reembolsos financieros, gastos/retiros de caja ni operación offline. La devolución física de existencias no modifica la venta ni devuelve dinero.

La vista previa depende de este Mac encendido. Para replicar a otro cliente, utilizar un proyecto Supabase independiente y seguir README.md.


## Actualización: cobros decimales y transferencias

- Efectivo y apertura/cierre de caja aceptan coma o punto decimal. Se rechazan importes ambiguos, separadores de miles y más de dos decimales. El cobro ofrece importe exacto y muestra cuánto falta cuando el efectivo es insuficiente.
- Al cobrar una transferencia se puede introducir una referencia y adjuntar JPG, PNG, WebP o PDF de hasta 5 MB. Ambos son opcionales. También se puede añadir el archivo desde el detalle de una venta anterior.
- El archivo se sube antes de enviar el cobro. La venta y su asociación se confirman en la misma transacción. Los reintentos conservan la referencia, la ruta y la identidad del intento.
- El historial permite elegir fecha, filtrar por efectivo/tarjeta/transferencia y consultar los totales del día. El filtro se aplica en el servidor antes de paginar.
- El bucket `transfer-receipts` es privado. Se generan enlaces de lectura de cinco minutos. Los archivos confirmados no pueden sustituirse ni borrarse desde el cliente; la referencia registrada tampoco puede reemplazarse. Adjuntar un comprobante no confirma el ingreso bancario.
- Migración `202609290003_comprobantes_transferencia.sql` aplicada en Tiendas. No modifica importes ni existencias de ventas anteriores.

Verificación: 16 pruebas de negocio y 12 de navegador aprobadas. Las pruebas del navegador simulan Supabase; incluyen coma decimal, carga fallida, reintento, adjunto posterior y filtros. Se verificaron atomicidad y permisos con `tests/transfer-database.sql` dentro de una transacción revertida. Además, una prueba real de Storage comprobó carga, descarga autorizada, rechazo de acceso público, formato y carpeta ajena. El usuario y archivo temporales se eliminaron. Falta la comprobación física del teclado en el iPhone del usuario.
