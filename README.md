# StockPOS · Una tienda por instalación

Aplicación web para ventas por código de barras, control de inventario y turnos de caja. React + Vite + Supabase/PostgreSQL. Cada cliente debe utilizar su propio proyecto Supabase y su propia configuración: esta versión no es multitienda.

## Desarrollo

1. Usar una versión de Node compatible con Vite (Node 22.12 o posterior).
2. `npm ci`.
3. Copiar `.env.example` a `.env` y configurar la URL y clave pública del proyecto correspondiente. Nunca usar una clave administrativa en variables `VITE_*`.
4. `npm run dev`. El servidor local usa HTTPS para cámara; el certificado de desarrollo es autofirmado. La cámara de un teléfono requiere un origen HTTPS confiable.
5. `npm run build` genera `dist`. No publica la aplicación. El hosting debe redirigir las rutas de la SPA a `index.html`.

## Base de datos

Las migraciones están en `supabase/migrations`. La instalación actual está vinculada al proyecto Tiendas; el vínculo de CLI no se versiona. Antes de replicar para un cliente, vincular explícitamente SU proyecto, verificar `supabase projects list`, ejecutar `supabase db push --dry-run` y después aplicar las migraciones. No copiar la `.env` de otra tienda.

Crear al usuario desde Authentication en Supabase. Las altas nuevas reciben perfil de cajero deshabilitado. Habilitar solamente al usuario autorizado desde el SQL Editor con su UUID verificado:

```sql
update public.profiles set role = 'owner', is_active = true
where id = 'UUID_DEL_USUARIO_AUTORIZADO';
```

Roles: `owner`, `admin`, `superadmin` gestionan catálogo y reportes; `cashier` vende y consulta sus propias ventas y caja. No hay edición de roles desde el navegador. La interfaz no utiliza el antiguo bloqueo de suscripción: esta entrega es una instalación para una tienda.

## Reglas operativas

- Precios finales en USD; no se agrega una tasa de impuesto implícita. Los comprobantes son internos, no facturas electrónicas.
- Productos vendidos por unidades enteras. Peso, lotes, caducidad por lote, costos y facturación fiscal requieren una siguiente implementación específica.
- Venta y descuento de existencias se guardan en una transacción. El servidor verifica precio, stock, caja y usuario.
- Los intentos pendientes se conservan por usuario en el navegador. Reintentar usa la misma identidad. No borrar el almacenamiento del navegador mientras exista una venta pendiente.
- La venta requiere conexión. Esta versión no ofrece ventas sin conexión ni sincronización offline.
- Entradas, mermas, caducidad y devolución física se registran como movimientos. La devolución de existencias no emite un reembolso ni anula una venta.
- Archivar productos conserva el historial. Cambiar las existencias se hace mediante movimientos, no desde Editar producto.
- El cierre suma saldo inicial y ventas en efectivo del turno. Tarjeta y transferencia quedan fuera del efectivo esperado. No hay módulo de gastos o retiros de caja.
- Los registros de demostración anteriores a la actualización se conservan. Las ventas antiguas sin usuario/turno no se atribuyen artificialmente a una caja; solo administradores pueden verlas. Los movimientos anteriores no se reconstruyen.
- Los carritos todavía no cobrados y las ventas en espera viven en memoria; se limpian al cerrar sesión. Los intentos ya enviados pendientes de confirmar sí se recuperan.

## Verificación

- `npm test`: regresiones de carrito, dinero, reintentos y sesiones.
- `npm run lint`: análisis estático.
- `npm run build`: compilación.
- `npm run test:browser`: Chrome instalado, servidor local HTTPS y respuestas simuladas; no escribe ventas en Supabase.
- `tests/db-bootstrap.sql`: exclusivamente para PostgreSQL local vacío; simula el esquema de autenticación.
- `tests/database.sql`: pruebas de funciones y permisos dentro de una transacción revertida, sobre la base local.
- `node tests/concurrency.mjs`: exclusivamente PostgreSQL local en `127.0.0.1:55439`; dos cajas compiten por la última unidad.
- `supabase db query --linked --file tests/remote-smoke.sql`: prueba con reversión explícita en Tiendas. Usa un propietario existente; no debe ejecutarse sin verificar el proyecto vinculado. Puede avanzar secuencias aunque los registros se reviertan.

La cámara física, la impresora del cliente, la restauración desde respaldos y el acceso real de cada cajero deben validarse durante el piloto. No se han publicado archivos a un hosting en esta entrega.
