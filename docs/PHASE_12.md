# Fase 12 — preparación de entrega

Autorizada el 15/12/2026 mediante «siguinete fase» después de entregar fase 11 (D102). Completada/verificada el mismo día (D103–D104). Alcance: instalación reproducible, entornos, arquitectura y módulos, cuentas/datos de demostración, respaldo/restauración y guía de despliegue. No autoriza publicar, desplegar, push ni comunicaciones externas. Se conserva el prototipo académico y las políticas aprobadas.

La entrega operativa se concentra en [OPERATIONS.md](OPERATIONS.md); arquitectura funcional en [ARCHITECTURE.md](ARCHITECTURE.md), políticas en [DECISIONS.md](DECISIONS.md) y pruebas/límites en [TESTING.md](TESTING.md).

## Validación ejecutada

- Respaldo PostgreSQL custom con manifiesto SHA-256, sin secretos en argumentos y sin sobrescritura; cinco escenarios de rechazo comprobados.
- Restauración transaccional en base nueva con nombre restringido/rol sin administración, sin cambiar la conexión de la aplicación. 52 tablas/2,296 filas coincidentes por hash, incluidos binarios/JSON/decimales; 14 migraciones y 599 restricciones validadas. API compilada contra destino: salud ready y privado sin sesión 401.
- Instalación de 14 migraciones en una tercera base vacía; segunda ejecución sin cambiar versiones/fechas, sin cuentas precargadas. Tres bases temporales eliminadas tras éxito, dev/test conservadas.
- Instalación npm ci en copia limpia y compilación aprobadas, lockfile idéntico y 72 archivos web iguales byte a byte al build principal. Entornos reales excluidos. Cero vulnerabilidades conocidas reportadas en esa instalación; no se afirma seguridad integral.
- Global final: lint/tipos/build y 125/125 contratos/API; formato y lint específico de herramientas aprobados. Incidencias de caché/aislamiento/lanzamiento resueltas y documentadas en [evidencia](evidence/phase-12/README.md). Auditoría final de fuentes/enlaces/bundle en TESTING.md.

No se añaden módulos ni nuevas migraciones. Las comprobaciones de interfaz de fase 11 permanecen como evidencia histórica; esta fase no modifica pantallas.

## Material de entrega

| Necesidad | Ubicación |
|---|---|
| Instalación y comandos rápidos | [README](../README.md) y [operación](OPERATIONS.md) |
| Variables, compilación y estructura ejecutable | [OPERATIONS](OPERATIONS.md) y ejemplos de cada workspace |
| Arquitectura y módulos | [ARCHITECTURE](ARCHITECTURE.md), [DATA_MODEL](DATA_MODEL.md), [REQUIREMENTS](REQUIREMENTS.md) |
| Uso por rol | [USER_GUIDE](USER_GUIDE.md) |
| Datos y cuentas de prueba, sin contraseñas predeterminadas | [DEMO_SCENARIO](DEMO_SCENARIO.md), fixtures automatizados de integración |
| Respaldo/recuperación lógica | [herramienta](../scripts/database-backup.mjs), [simulacro local](../scripts/verify-backup.mjs) y OPERATIONS |
| Validaciones y límites productivos | [TESTING](TESTING.md), [KNOWN_ISSUES](KNOWN_ISSUES.md), evidencias por fase |

Seguridad revisada para la entrega: entornos reales excluidos de la copia limpia; frontend solo con variables públicas; credenciales de herramientas fuera de argumentos/logs; dump privado ignorado; restauración en destino nuevo con rol restringido y sin ACL históricos. Esto no es un pentest ni valida infraestructura externa.

Fases 0–12 completadas dentro del alcance académico. No hay una fase 13 inferida ni producción habilitada: quedan validaciones institucionales, SMTP, infraestructura, bootstrap productivo y operación/retención según OPERATIONS.md. Salud conserva fase 11 como última integración funcional; fase 12 no cambia endpoints ni pantallas.
