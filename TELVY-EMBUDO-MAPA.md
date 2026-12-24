# Telvy — El recorrido de compra: mapa verificado

*Medido el 3-dic-2026 contra `beta.telvy.net` en vivo (página, su `js/main.js` y sus respuestas), contra el repositorio del sitio, contra el motor y contra Sentinel. Lo no comprobado va marcado aparte, al final.*

---

## 1. La máquina ya existe — y está completa

### El motor ya expone TODO el recorrido público
En `src/lib/voip/gate/client_gate.ts`, detrás de una **llave interna compartida** (pensada para el servidor del sitio o el portal, nunca para el navegador del visitante):

| Ruta | Qué hace |
|---|---|
| `GET /v1/publico/paquetes` | Los planes vivos |
| `GET /v1/publico/dids/locations` | Ciudades y LADA |
| **`GET /v1/publico/dids`** | **Búsqueda de números disponibles** (`lada`, `localidad`, `n`) |
| **`POST /v1/publico/dids/reservar`** | **Reserva del número** |
| `POST /v1/publico/alta` | Alta: valida datos fiscales, correo único y **que el DID sea el de la sesión**; extiende la reserva a 24 h |
| `POST /v1/publico/alta/vincular-auth` | Asocia la identidad (auth) al alta |
| `POST /v1/publico/alta/confirmar` | Marca confirmada y encola `alta_cuenta` |

**Y ya está abierto en el dominio del sitio:** `POST /api/publico/alta` en `beta.telvy.net` responde con la validación del motor (`400 — "La contraseña debe tener al menos 8 caracteres"`). No es un 404: está cableado y vivo. El beta ya consume además `/api/publico/dids/locations` y `/api/publico/paquetes` (la sección de precios se pinta con datos vivos del motor: `code`, `dids_incluidos`, `did_spec_label`).

### El alta es del motor; Sentinel recibe el aviso
`alta pública (motor) → reserva el DID → aprovisiona en Magnus → avisa a Sentinel`
- `src/lib/voip/alta/sentinel_aviso_service.ts` → `https://sentinel.ardo.group/api/integracion/alta-cliente`, llave `SENTINEL_INTEGRACION_KEY`, **best-effort y sin reintento en 4xx**.
- Sentinel responde con `cliente_id`, `vinculo_id`, `recurrencia_id`, `tipo_cobro`, `estado_pago_alta`, `plan_slug`, `paquete_*`, `proforma` y **`existente`** (adopta a un cliente que ya estaba). Errores tipificados: `400` · `409` RFC contra razón social · `422` · `503`.

### Contrato del alta pública (motor)
- **Campos:** `nombre`, `correo`, `telefono`, `plan_slug`, `rfc`, `razon_social`, `regimen_fiscal`, `cp`, `correo_factura`, `did_reservado`, `session_id`, `idempotency_key`, `terms_timestamp`, `servidor`.
- **Acepta los alias que el sitio ya usa:** `full_name`, `email`, `phone`, `plan`, `terms_client_timestamp`. El formulario actual se reaprovecha casi literal.
- **Devuelve:** `id`, `estado` (`pendiente` · `confirmada` · `expirada` · `fallida` · `cerrada_por_baja`), `did_reservado`, `reserva_expira_at`, `plan_slug`, `auth_vinculado`.
- Reglas ya implementadas: el DID **se libera** si el alta se bloquea o falla, por cualquier camino; correo de cuenta viva → `409` ofreciendo iniciar sesión; cuenta cerrada → `409` ofreciendo reactivar.

---

## 2. Lo que hoy hace el sitio — y la costura, confirmada

| Pieza | Qué hace hoy |
|---|---|
| Paso 1 · buscador | Catálogo local de ciudades/LADA + `/api/publico/dids/locations`; los números reales vienen de `/dashboard/api/dids/available` (legacy) |
| Reserva del número | `DidReservationService` → `DidInventory::reserve()` → **PDO sobre MySQL** (`telvy_portal`, `127.0.0.1:3306`), tabla **`did_inventory`**, TTL **15 minutos** |
| Estado en el cliente | `selectedDidId`, `selectedDidRaw`, `reservedSessionToken`, `reservedUntil` + `localStorage["telvy_did_session_token"]` |
| Prospecto | `new/api/prospect-save.php` |
| Paso 2 · bifurcación | «Solo para mí» · «Ya tengo conmutador (PBX)» = **venta del DID + creación de troncal** · «Conmutador Telvy Cloud» |
| Paso 3 · destino | `POST /dashboard/register` (**Perfex**), con los `reserved_*` + datos + términos |
| Tarjetas de plan | Se pintan con datos vivos del motor, pero su botón apunta a `https://telvy.net/dashboard/register?plan=<code>` — **absoluto a producción y sin número** |

```
                    SITIO (legacy)                      MOTOR
base                MySQL telvy_portal                  PostgreSQL (Supabase)
tabla               did_inventory                       did_inventario
estado              status = available / reserved       estado = reservado
dueño de la reserva reserved_session_token              reservado_para
vence               reserved_until                      reserva_expira_at
el número           did_number                          did
pertenencia         (no la valida)                      bloques_numeracion
```

**La costura, sin rodeos:** el paso 1 reserva en una tabla; el alta pregunta por otra, en otro motor de base de datos. Tal como están hoy las cosas, **el paso 3 no puede funcionar con los números del paso 1** — el motor respondería `409, ese número no está reservado`.

**La desconexión, en una frase: la puerta nueva está abierta y el tráfico sigue entrando por la vieja.**

---

## 3. Catálogo real

- **Planes:** $199 Solo 100 · $299 Team 300 · $499 Team 500 · $699 TBX — **los cuatro en el mismo grupo**. Ciclo mensual / anual (−15%).
- **Solo DID:** **$50/mes**, con precio propio. Es la rama «Ya tengo conmutador (PBX)».
- **Tarificación / prepago:** ya existe como módulo en Sentinel (`api/recargas/*`: vender, canjear, voucher, denominaciones). **Su precio no aparece en el sitio.**
- **La troncal no se vende:** es infraestructura inherente. El paso 2 ya lo formula bien («creación de troncales»).
- **El paso 2 es la bifurcación del catálogo**, no una pregunta de uso: «Solo para mí» → plan individual · «Ya tengo conmutador» → Solo DID + troncal · «Telvy Cloud» → plan con PBX incluido.

---

## 4. La fase funcional, en orden (nada de esto es diseño)

1. **Un solo estado de compra:** número · plan (o「solo DID」) · ciclo · uso (la respuesta del paso 2).
2. **Mover el pozo del paso 1 al motor:** la búsqueda a `GET /v1/publico/dids` y la reserva a `POST /v1/publico/dids/reservar`. Eso es lo que hace desaparecer `did_inventory` del legacy y su reloj de 15 minutos.
3. **Cambiar el destino del paso 3:** de `/dashboard/register` (Perfex) a `/api/publico/alta`, mandando `did_reservado` + `session_id` + los datos fiscales que el motor ya valida.
4. **Que las dos puertas llenen el mismo estado**, en cualquier orden, sin perder lo ya elegido.
5. **Mostrar el estado real del alta** al terminar —`pendiente`/`confirmada`— con su `reserva_expira_at`, en lugar de un «listo» genérico.
6. **Precio visible en las tres ramas**, incluida la del cliente técnico (hoy es la única sin precio).
7. **Criterio de terminado:** recorrer el camino y comprobar que número, plan y uso llegan juntos al motor, y que el alta queda `pendiente` con su reserva y su vencimiento.

**No hay nada que construir en el motor.** La única pieza que se dudaba —una búsqueda pública de números— existe desde antes: `GET /v1/publico/dids`. El trabajo es reapuntar y retirar, no crear.

---

## 5. Pendiente y riesgos declarados

- **La llave interna compartida no puede llegar al navegador.** El sitio debe llamar al motor desde su servidor (PHP), como ya lo hace hoy para paquetes y ubicaciones.
- **No probado:** un alta real de punta a punta. Lo único probado es que la puerta responde con su validación. **El primer paso de la fase funcional debe ser un alta de prueba en el ambiente que corresponda**, no en producción.
- **El aviso a Sentinel es best-effort:** un alta puede existir en el motor y no en Sentinel. Falta confirmar que el reconciliador del motor cubra el alta pública.
- **Dos relojes:** 15 minutos en el legacy, 24 h en el alta del motor. Se alinea al del motor, una sola fuente.
- **Residuo de credencial en el legacy:** `dashboard/app/Core/Database.php` trae una contraseña por defecto escrita en el código (`ServBay.dev`) si falta `DB_PASS`. Vale revisarlo con la misma regla que se aplicó al motor.
- **Decisión abierta:** qué se hace con `/dashboard/register` de Perfex — retirarlo, dejarlo como respaldo o redirigirlo.
- **Dato faltante:** el precio de la tarificación (recargas).
- **Por decidir:** los tres extras del registro legacy que el camino nuevo no tiene tal cual —Google, telemetría de dispositivo para KYC y CSRF—. El camino nuevo trae `vincular-auth` para la identidad; el resto es decisión del dueño.
