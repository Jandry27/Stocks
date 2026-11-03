# Cambio de Supabase · 2 de noviembre de 2026

Stocks utiliza el proyecto **Tienda**, referencia `vowxylygqxaqklupxtxz`, en la nueva cuenta. Se instaló desde cero: no se copiaron usuarios ni operaciones de Tiendas (`rkzsbietbaldwweygbvb`). El proyecto anterior no se modificó.

## Instalación

- Migraciones `202609290001` a `202609290006` aplicadas mediante `db push`, después de verificar el destino y ejecutar `--dry-run`.
- Función `manage-cashiers` desplegada con validación de sesión y permisos en el servidor.
- `.env` actualizado con la URL nueva y su clave pública; las claves administrativas no se incluyen en el frontend.
- Propietario inicial habilitado. La contraseña temporal se entrega en un archivo privado local, fuera del repositorio; debe cambiarse desde **Mi cuenta**.
- Ejecución directa de la función de infraestructura `public.rls_auto_enable()` revocada a `PUBLIC`, `anon` y `authenticated`. El resto de funciones conserva los permisos definidos por las migraciones de Stocks.

## Verificación de esta instalación

- Inicio de sesión real desde el navegador con el propietario de la nueva base, sin errores de JavaScript ni respuestas de error de Supabase.
- `tests/remote-smoke.sql`: venta atómica, descuento de existencias, reintento sin duplicados y rechazo de lectura anónima, dentro de una transacción revertida. Puede avanzar secuencias.
- Función `manage-cashiers`: una sesión válida llega a la validación de datos; no se creó un cajero de prueba.
- `npm run build`: compilación correcta con la nueva conexión. No se publicó en hosting.
- Asesores de seguridad: sin errores ni funciones privilegiadas ejecutables por anónimos. Persisten avisos sobre las funciones autenticadas que ejecutan las transacciones de Stocks con validaciones de usuario/rol, y sobre la protección de contraseñas filtradas desactivada en Auth.

Para operaciones de CLI en esta cuenta, utilizar explícitamente `supabase --profile supabase ...` y comprobar la referencia vinculada antes de cualquier escritura. `supabase init` no debe repetirse sobre la configuración existente.

La entrega del 29 de septiembre en `ENTREGA.md` documenta la instalación anterior y sus pruebas históricas.
