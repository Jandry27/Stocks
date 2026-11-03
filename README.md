# StockPOS · Una tienda por instalación

Aplicación web para ventas por código de barras, control de inventario y turnos de caja. React + Vite + Supabase/PostgreSQL. Cada cliente debe utilizar su propio proyecto Supabase y su propia configuración: esta versión no es multitienda.

## Desarrollo

1. Usar una versión de Node compatible con Vite (Node 22.12 o posterior).
2. `npm ci`.
3. Copiar `.env.example` a `.env` y configurar la URL y clave pública del proyecto correspondiente. Nunca usar una clave administrativa en variables `VITE_*`.
4. `npm run dev`. El servidor local usa HTTPS para cámara; el certificado de desarrollo es autofirmado. La cámara de un teléfono requiere un origen HTTPS confiable.
5. `npm run build` genera `dist`. No publica la aplicación. El hosting debe redirigir las rutas de la SPA a `index.html`.

## Base de datos

Las migraciones están en `supabase/migrations`. Desde el 2 de noviembre de 2026, la instalación actual utiliza el proyecto Tienda (`vowxylygqxaqklupxtxz`), creado sin copiar los datos de Tiendas. El vínculo de CLI no se versiona. Antes de replicar para un cliente, vincular explícitamente SU proyecto, verificar `supabase projects list`, ejecutar `supabase db push --dry-run` y después aplicar las migraciones. No copiar la `.env` de otra tienda. Ver `docs/CAMBIO_SUPABASE.md`.

Crear al primer propietario desde Authentication en Supabase. Las altas nuevas reciben perfil de cajero deshabilitado. Habilitar solamente al usuario autorizado desde el SQL Editor con su UUID verificado:

```sql
update public.profiles set role = 'owner', is_active = true
where id = 'UUID_DEL_USUARIO_AUTORIZADO';
```

Después, desplegar `supabase functions deploy manage-cashiers --use-api` en el proyecto correcto. La función valida la sesión y el rol en el servidor; no entrega claves administrativas al navegador. Los cajeros se crean y habilitan desde **Mi tienda → Cajeros**; cada usuario cambia su contraseña desde **Mi cuenta**.

Roles: `owner`, `admin`, `superadmin` gestionan catálogo, compras, correcciones, caja y reportes; `cashier` vende y consulta sus propias ventas y caja. No hay edición de roles desde el navegador. La interfaz no utiliza el antiguo bloqueo de suscripción: esta entrega es una instalación para una tienda.

## Reglas operativas

- Precios finales en USD; no se agrega una tasa de impuesto implícita. Los comprobantes son internos, no facturas electrónicas.
- Productos vendidos por unidades enteras. Peso, lotes, caducidad por lote y facturación fiscal requieren una siguiente implementación específica.
- Venta y descuento de existencias se guardan en una transacción. El servidor verifica precio, stock, caja y usuario.
- Los intentos pendientes se conservan por usuario en el navegador. Reintentar usa la misma identidad. No borrar el almacenamiento del navegador mientras exista una venta pendiente.
- La venta requiere conexión. Esta versión no ofrece ventas sin conexión ni sincronización offline.
- Entradas, mermas y caducidad se registran como movimientos. Para devolver una venta usar **Ventas → detalle → Devolver o anular**: conserva el original, registra motivo, responsable y reembolso y permite reponer únicamente productos vendibles. La anulación completa repone todos los productos y no admite devoluciones previas. Se requiere administrador con su caja abierta; tarjeta/transferencia se reembolsan externamente y se registran aquí.
- Archivar productos conserva el historial. Cambiar las existencias se hace mediante movimientos, no desde Editar producto.
- Caja esperada = fondo inicial + ventas en efectivo + ingresos adicionales − gastos − retiros − reembolsos en efectivo. Las ventas mixtas aportan solo su parte en efectivo. Las diferencias de cierre requieren observación. Gastos/retiros requieren administrador y no pueden dejar saldo negativo.
- Compras recibe stock, conserva costo unitario y calcula promedio ponderado. Si se paga con la caja, genera el gasto en la misma transacción. No gestiona cuentas por pagar. Una referencia no vacía no se repite para el mismo proveedor.
- Los costos desconocidos permanecen vacíos; no se inventa margen para ventas históricas. Cada venta conserva su costo al vender. El reporte muestra margen bruto estimado de las ventas de la fecha, menos sus devoluciones; no incluye gastos generales ni pérdidas por productos devueltos que no se repongan.
- Mi tienda importa hasta 500 productos nuevos por archivo Excel .xlsx (primera hoja) o CSV, máximo 2 MB. Primero valida y presenta una vista previa. La importación es atómica; no sobrescribe códigos existentes.
- Compras, correcciones, movimientos, importaciones y cambios de costo conservan el intento pendiente para repetirlo sin duplicarlo. No borrar el almacenamiento del navegador mientras haya operaciones pendientes.
- Los registros de demostración anteriores a la actualización se conservan. Las ventas antiguas sin usuario/turno no se atribuyen artificialmente a una caja; solo administradores pueden verlas. Los movimientos anteriores no se reconstruyen.
- Los carritos todavía no cobrados y las ventas en espera viven en memoria; se limpian al cerrar sesión. Los intentos ya enviados pendientes de confirmar sí se recuperan.

## Verificación

- `npm test`: regresiones de carrito, dinero, reintentos, sesiones e importación.
- `npm run lint`: análisis estático.
- `npm run build`: compilación.
- `npm run test:browser`: Chrome instalado, servidor local HTTPS y respuestas simuladas; no escribe ventas en Supabase.
- `tests/commercial-database.sql`: ejecutar entre `BEGIN;` y `ROLLBACK;` después de todas las migraciones; verifica caja, pagos mixtos, devoluciones, compras, costos, importación y permisos. Requiere dos usuarios existentes de prueba. Nunca ejecutar sin envolver en una transacción revertida y verificar el proyecto.
- `tests/db-bootstrap.sql`: exclusivamente para PostgreSQL local vacío; simula el esquema de autenticación.
- `tests/database.sql`: pruebas de funciones y permisos dentro de una transacción revertida, sobre la base local.
- `node tests/concurrency.mjs`: exclusivamente PostgreSQL local en `127.0.0.1:55439`; dos cajas compiten por la última unidad.
- `supabase db query --linked --file tests/remote-smoke.sql`: prueba con reversión explícita en el proyecto vinculado. Usa un propietario existente; no debe ejecutarse sin verificar el proyecto. Puede avanzar secuencias aunque los registros se reviertan.

La cámara física, la impresora del cliente, la restauración desde respaldos y el acceso real de cada cajero deben validarse durante el piloto. No se han publicado archivos a un hosting en esta entrega.
