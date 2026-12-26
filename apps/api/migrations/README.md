# PostgreSQL

Fase 3 conecta PostgreSQL. `001_auth_core.sql` contiene las tablas generadas por Better Auth;
`002_auth_guards.sql` agrega restricciones, verificación de un solo uso, auditoría y límites;
`003_auth_access_revocation.sql` revoca sesiones cuando cambia la identidad o su autorización.
`004_owner_portal.sql` incorpora mascotas, fotografías privadas, notificaciones y auditoría del propietario, y versión de perfil para evitar sobrescrituras.

Ejecutar `npm.cmd run db:migrate -w @el-flaco/api` y, para la base aislada,
`npm.cmd run db:migrate -w @el-flaco/api -- --test`. `setup:local` ejecuta ambos pasos.
El ejecutor usa transacciones, bloqueo asesor y checksum; no editar migraciones ya aplicadas.
Los cambios posteriores requieren otro archivo numerado. No se crean tablas clínicas/comerciales.
El endpoint de salud consulta `SELECT 1`: `ready`, `unavailable` o `not_configured` según el caso.
