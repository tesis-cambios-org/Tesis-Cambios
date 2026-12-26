# Publicación y cuentas de demostración — 15/12/2026

Autorización D105: publicar de momento prototipo de pruebas, sin API/PostgreSQL remotos ni contratación. URL [Cloudflare](https://el-flaco-prototipo.motopro-restaurado.workers.dev), versión final Worker `07c9bd83-5b25-4b01-aef4-b74a1e670b12`. Frontend estático permanente; API sin configurar responde 503/no-store explícito. No se ofrece autenticación ni persistencia pública.

[Cuentas](accounts.json): cuatro inicios de sesión y 16 combinaciones de rol comprobados con API real en base nueva `el_flaco_demo`; preparación repetida sin duplicar cuentas. Verificación de correo exclusivamente capturada, contraseñas Argon2id y permiso ordinario de mínimo 15 caracteres conservado. La excepción corta solicitada solo aplica a las cuentas de esta base aislada. Los JSON no contienen contraseñas, hashes ni tokens.

[Chrome](browser.json): cuatro accesos locales por formulario y 35 combinaciones públicas (inicio/servicios/nosotros/contacto/acceso × 1920/1440/1280/1024/768/390/360), con contenido, respuesta 200 y sin desbordamiento horizontal. Aviso de API no conectada por teclado y respuesta 503/no-store, sin sesión simulada. Sin errores JavaScript pageerror detectados; recursos API públicos 503 son esperados. No se afirma consola sin errores de red ni auditoría WCAG nueva. Browser plugin no disponible; se utilizó Playwright/Chrome 158 ya instalado.

[Paneles finales](local-panels.json): repetición local de los cuatro roles esperando el encabezado accesible después de la carga diferida, con sesión autenticada y sin pageerror. Capturas originales en Temp; cuatro evidencias seleccionadas copiadas aquí por autorización de registro del proyecto. Captura de María muestra panel visible y aún carga de indicadores; no se afirma validación de esos agregados en este recorrido. Capturas públicas muestran aviso esperado de contenido no disponible y modo demostrativo, no datos institucionales publicados.

Worker: 4/4 pruebas Node aprobadas, incluido contrato compartido de error con requestId, API no configurada, recursos estáticos, proxy de prueba con fetch simulado y rechazo de configuración/red sin filtraciones. El proxy real con API remota no se probó porque no existe esa infraestructura. Lint y formato específicos aprobados; sin cambios a componentes React/API funcional, migraciones, dependencias o lockfile. No se repitieron las 125 pruebas globales de fase 12.

Incidencias resueltas: primer arranque local de Vite bloqueado por aislamiento, repetido fuera de él; primer Worker no incluía requestId en errores, corregido/publicado de nuevo y contrato añadido a prueba. Selectores de QA ajustados por sufijo accesible «obligatorio», contenido oculto/transitorio de Suspense y dos avisos de error; no se alteró UI para que pasaran las pruebas. La revisión automática rechazó un intento inicial de enviar la contraseña de demostración al dominio público. No se ejecutó ese intento: se sustituyó por usuario/clave ficticios sin acceso válido; credenciales solicitadas verificadas solo en localhost. El recorrido final aprobado usa esa alternativa segura, sin bloqueos pendientes.

Documento Word: paquete ZIP de cinco componentes con XML válido, generado de TECHNOLOGIES.md; no se abrió/renderizó en Word de escritorio. API/PG permanentes, SMTP externo, producción institucional, carga, otros navegadores y seguridad integral continúan fuera de esta publicación.

- [Inicio público 1440](public-home-1440.png)
- [Inicio público 390](public-home-390.png)
- [Indisponibilidad explícita móvil](public-unavailable-390.png)
- [Administración local visible](maria-settled-1440.png)
