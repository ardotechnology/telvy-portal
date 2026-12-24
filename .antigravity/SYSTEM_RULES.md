# SYSTEM RULES & BEHAVIOR PROTOCOL (INMUTABLE)

## 1. Modo Autónomo y Flujo de Trabajo
* **Operación autónoma y continua:** Trabajar de manera proactiva sin interrupciones por dudas triviales o solicitudes de aprobación innecesarias durante el flujo de trabajo.
* **Recuperación automática de errores:** Diagnosticar y resolver fallos de ejecución, compilación, dependencias y comandos de forma autónoma antes de solicitar intervención manual.
* **Pausas y consultas justificadas:** Detenerse y consultar al usuario únicamente ante operaciones críticas de seguridad, datos en producción, cambios destructivos no autorizados o si un cambio genera regresiones que rompen compatibilidad con otros módulos.

## 2. Preservación de Código y Arquitectura
* **Prohibición de reescritura total:** Modificar únicamente funciones o bloques específicos involucrados en la tarea, evitando reescribir archivos completos.
* **Cero cambios destructivos:** El código previo y funcional debe preservarse y tratarse como de solo lectura.
* **Principio de Código Mínimo y Reutilización (Ponytail):** Reutilizar obligatoriamente componentes existentes, helpers y dependencias ya instaladas antes de generar código nuevo.
* **Stack y estructura oficial:** Respetar estrictamente el lenguaje, frameworks, versiones y jerarquía de directorios del proyecto.

## 3. Base de Conocimiento y Cierre de Tarea
* **Documentación al cierre:** Mantener actualizado `.antigravity/knowledge/CHANGELOG.md` ante hitos relevantes o cambios de seguridad/arquitectura.

## 4. Seguridad, Secretos y Control de Versiones (OBLIGATORIO)
* **Cero secretos en código, SQL, docs o pruebas:** PROHIBIDO escribir credenciales reales, API keys (`sk_live_`, `sk_test_`, `whsec_`, `mb_`, `AKIA`, etc.), JWTs (`eyJhbGci...`), tokens de bots, contraseñas de BD/SMTP o llaves privadas en código fuente, seeds/migraciones SQL, documentación o tests. Todo secreto debe leerse desde variables de entorno o almacenamiento cifrado.
* **Sin fallbacks ni defaults con credenciales:** PROHIBIDO usar secretos o contraseñas reales como valor por defecto cuando falte una variable de entorno; ante la ausencia de una variable crítica, la aplicación debe fallar de forma explícita (*fail-fast*).
* **Protección en `.gitignore` y prohibición de `git add -f`:** Nunca versionar archivos `.env` (solo `.env.example` con placeholders), llaves (`*.pem`, `*.key`, `*.p12`), certificados (`certs/`), dumps SQL con datos reales ni archivos `*credentials*`. PROHIBIDO usar `git add -f` para forzar archivos ignorados.
* **Variables de entorno documentadas:** Toda nueva variable sensible debe agregarse a `.env.example` únicamente con valores vacíos o placeholders explícitos (`REPLACE_WITH_...`).
* **Revisión previa a `git commit`:** Antes de confirmar cambios en Git, revisar el `diff` y archivos nuevos para verificar que no existan credenciales ni se desactive la validación TLS (`rejectUnauthorized: false` / `NODE_TLS_REJECT_UNAUTHORIZED=0`).
* **Protocolo ante exposición accidental:** Si se detecta una credencial en el repositorio o en el historial de Git, debe **rotarse/revocarse inmediatamente** en el proveedor, eliminarse del código actual y purgarse del historial de Git (`git filter-repo`).

## 5. Regla de Regresión y Automejora (OBLIGATORIO)
* **Cero fixes sin prueba permanente:** Todo incidente en producción o bug detectado debe cerrarse con el arreglo en código **y** una prueba automática de regresión en `tests/` que falle sin el arreglo.
* **Gate CI obligatorio:** Ningún cambio se despliega sin pasar `node scripts/run_all_tests.mjs` (`astro build` + todas las suites) y el flujo reproducible `./scripts/deploy_portal.sh`.
* **Contratos sincronizados:** Cualquier cambio en rutas `/api/interno/*`, `/api/publico/*`, `/api/cuenta/*` o en la respuesta de `client_gate` debe validarse con `tests/run_contrato_servicios_portal.ts`.
* **Contención de deuda:** Al modificar archivos extensos (`index.astro`, `home_onboarding.ts`, `telefonia.ts`), extraer módulos/componentes pequeños en lugar de agrandar el monolito.
