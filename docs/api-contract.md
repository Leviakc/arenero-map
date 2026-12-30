# Contrato de API, Sesiones y Reverse Geocoding — AreneroMap

Base URL: `/api` (mismo origen que la SPA en producción; en desarrollo Vite hace proxy de `/api` hacia `http://localhost:8080`).

---

## 1. Estrategia de sesiones (PWA + Safari/iOS friendly)

Para una PWA con un backend monolítico en Go, **cookies `HttpOnly` con token opaco + tabla `sessions`** ofrece sesiones largas, revocación instantánea y protección contra XSS:

- **Cookie de sesión:** `arenero_session`
  - Atributos: `HttpOnly`, `Secure` (en HTTPS), `SameSite=Lax`, `Path=/`.
  - **Sliding Session (sin cierres inesperados):** duración de **60 a 90 días**. Si un usuario abre la app y `last_seen_at` tiene más de 24 horas, el backend extiende `expires_at` automáticamente y renueva la cookie.
  - **Almacenamiento seguro:** en `sessions` solo se guarda el **SHA-256** del token (`token_hash`), nunca el token plano. Si se pierde un teléfono, se revoca al instante marcando `revoked_at = now()`.
- **Protección CSRF:** en métodos mutantes (`POST`, `PUT`, `PATCH`, `DELETE`) se valida `Origin`/`Sec-Fetch-Site` + patrón Double-Submit Cookie (`arenero_csrf` + header `X-CSRF-Token`).
- **Mismo origen en producción (clave para Safari/iOS):** el binario de Go sirve el build estático de SolidJS (`frontend/dist/client`) en `/*` y expone la API en `/api/*` bajo un único dominio (cero problemas de CORS ni bloqueos de cookies de terceros en iOS).
- **Ceremonias temporales de `go-webauthn`:** el `SessionData` (challenge) vive únicamente en memoria dentro del proceso de Go con TTL de 5 minutos (no se persiste en PostgreSQL).

---

## 2. Convenciones de respuesta y errores

- Todas las fechas usan **RFC 3339 en UTC** (`2026-12-29T22:00:00Z`).
- Formato estándar de error:

```json
{
  "error": {
    "code": "INVALID_INPUT",
    "message": "rating must be between 1 and 5"
  }
}
```

Códigos HTTP: `200 OK`, `201 Created`, `204 No Content`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `422 Unprocessable Entity`.

---

## 3. Endpoints por dominio

### 3.1 Salud
| Método | Ruta | Fase | Descripción |
| :--- | :--- | :---: | :--- |
| `GET` | `/health` | 1 | Verifica que el API responde. |

---

### 3.2 Autenticación y sesiones
| Método | Ruta | Fase | Descripción |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/auth/login` | 1 *(cierre)* | Login con `email` + `password`. Emite cookies `arenero_session` y `arenero_csrf`. |
| `POST` | `/api/auth/logout` | 1 *(cierre)* | Revoca la sesión actual (`revoked_at = now()`) y limpia cookies. |
| `GET` | `/api/auth/me` | 1 *(cierre)* | Devuelve usuario actual, su mapa por default y configuración básica. |
| `POST` | `/api/auth/passkeys/register/begin` | 2 | Inicia registro de Passkey (usuario autenticado o vía token de invitación). |
| `POST` | `/api/auth/passkeys/register/finish` | 2 | Guarda credencial en `webauthn_credentials` y crea sesión si venía de invitación. |
| `POST` | `/api/auth/passkeys/login/begin` | 2 | Inicia login con Passkey (*discoverable credentials* / autofill). |
| `POST` | `/api/auth/passkeys/login/finish` | 2 | Verifica firma WebAuthn, actualiza `sign_count` y `last_used_at`, emite sesión. |
| `GET` | `/api/auth/passkeys` | 2 | Lista los dispositivos/passkeys registrados del usuario. |
| `DELETE` | `/api/auth/passkeys/{id}` | 2 | Elimina una credencial/dispositivo. |

**Ejemplo `GET /api/auth/me`:**
```json
{
  "user": {
    "id": "0195c1e0-...",
    "email": "yo@example.com",
    "nickname": "Gomen",
    "avatar_url": null,
    "notifications_enabled": false
  },
  "default_map_id": "0195c1e1-..."
}
```

---

### 3.3 Mapas e invitaciones
| Método | Ruta | Fase | Descripción |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/maps` | 1 | Lista los mapas a los que pertenece el usuario (en MVP devuelve el mapa por default). |
| `POST` | `/api/maps` | 2 | Crea un nuevo mapa colaborativo (`name`, `slug`, `description`, `visibility`). |
| `GET` | `/api/maps/by-slug/{slug}` | 2 | Resuelve metadatos de un mapa desde `/m/:slug`. |
| `POST` | `/api/maps/{mapId}/invites` | 2 | Crea link de invitación de un solo uso (`role`, `expires_in_hours`). Solo `owner`. |
| `GET` | `/api/invites/{token}` | 2 | Valida si el token sigue vigente y devuelve info del mapa para `/invite/:token`. |
| `POST` | `/api/invites/{token}/accept` | 2 | Acepta la invitación y agrega al usuario en `map_members`. |

---

### 3.4 Sincronización offline-first

| Método | Ruta | Fase | Descripción |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/maps/{mapId}/sync?since=<RFC3339>` | 1 | Devuelve todos los registros modificados o borrados (`updated_at > since`), o snapshot completo si `since` se omite. |

**Respuesta `GET /api/maps/{mapId}/sync?since=2026-12-29T20:00:00Z`:**
```json
{
  "server_time": "2026-12-29T22:15:03.124Z",
  "bathrooms": [
    {
      "id": "0195c200-...",
      "map_id": "0195c1e1-...",
      "created_by": "0195c1e0-...",
      "name": "Café Nin",
      "type": "cafeteria",
      "status": "active",
      "is_free": true,
      "cost_mxn": 0,
      "address": "Havre 73, Juárez, Cuauhtémoc, CDMX",
      "latitude": 19.42712,
      "longitude": -99.16045,
      "entry_tips": "Sin clave, al fondo a la izquierda",
      "created_at": "2026-12-29T19:00:00Z",
      "updated_at": "2026-12-29T22:10:00Z",
      "deleted_at": null
    }
  ],
  "reviews": [
    {
      "id": "0195c205-...",
      "bathroom_id": "0195c200-...",
      "user_id": "0195c1e0-...",
      "section": "hombres",
      "rating": 5,
      "has_paper": true,
      "has_soap": true,
      "comment": "Súper limpio y huele bien",
      "created_at": "2026-12-29T19:02:00Z",
      "updated_at": "2026-12-29T19:02:00Z",
      "deleted_at": null
    }
  ],
  "photos": []
}
```

> **Regla crítica de `server_time`:** el backend captura `server_time := time.Now().UTC()` **antes** de ejecutar las queries y lo devuelve al cliente. El frontend persiste ese `server_time` como su nuevo `lastSyncAt` en Dexie (nunca usa el reloj local del dispositivo).

---

### 3.5 Baños y reseñas (Escrituras idempotentes)

| Método | Ruta | Fase | Descripción |
| :--- | :--- | :---: | :--- |
| `PUT` | `/api/maps/{mapId}/bathrooms/{id}` | 1 | Crea o actualiza un baño (idempotente por UUID generado en cliente; *Last-Write-Wins* con `updated_at`). |
| `PATCH` | `/api/maps/{mapId}/bathrooms/{id}/status` | 1 | Cambia estado entre `active` y `closed`. |
| `DELETE` | `/api/maps/{mapId}/bathrooms/{id}` | 1 | Soft-delete (`deleted_at = now(), updated_at = now()`). Permitido a `created_by` si no hay reseñas ajenas, o al `owner`. |
| `PUT` | `/api/maps/{mapId}/bathrooms/{bathroomId}/reviews/{id}` | 1 | Crea o actualiza la reseña del usuario actual (idempotente por UUID). |
| `DELETE` | `/api/maps/{mapId}/bathrooms/{bathroomId}/reviews/{id}` | 1 | Soft-delete de la propia reseña. |

**Request `PUT /api/maps/{mapId}/bathrooms/{id}`:**
```json
{
  "name": "Mercado 20 de Noviembre",
  "type": "mercado",
  "status": "active",
  "is_free": false,
  "cost_mxn": 6.00,
  "address": null,
  "latitude": 17.05891,
  "longitude": -96.72634,
  "entry_tips": "Llevar monedas exactas, dan papel en la entrada",
  "updated_at": "2026-12-29T21:40:00Z"
}
```

- Si `address` llega `null`, el backend guarda inmediatamente y encola el **reverse geocoding** en segundo plano (Fase 3).
- Si ya existe una versión más reciente en Postgres (`db.updated_at > req.updated_at`), responde `200 OK` con la versión ganadora para que el cliente actualice Dexie sin atascar `sync_queue`.

---

### 3.6 Fotos en Cloudflare R2 (Fase 3)

| Método | Ruta | Fase | Descripción |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/maps/{mapId}/bathrooms/{bathroomId}/photos/presign` | 3 | Genera una *presigned PUT URL* a Cloudflare R2 (válida 5 min, `image/webp`, máx 500 KB). |
| `POST` | `/api/maps/{mapId}/bathrooms/{bathroomId}/photos/{photoId}/confirm` | 3 | Verifica con `HeadObject` en R2 y registra la fila en `bathroom_photos`. |
| `DELETE` | `/api/maps/{mapId}/bathrooms/{bathroomId}/photos/{photoId}` | 3 | Soft-delete en `bathroom_photos` (actualizando `updated_at`) y elimina el objeto en R2. |

**Request `.../photos/presign`:**
```json
{
  "content_type": "image/webp",
  "size_bytes": 184320
}
```

**Response `.../photos/presign`:**
```json
{
  "photo_id": "0195c300-...",
  "r2_key": "maps/0195c1e1-.../bathrooms/0195c200-.../0195c300-....webp",
  "upload_url": "https://<account>.r2.cloudflarestorage.com/...",
  "expires_in_seconds": 300
}
```

---

### 3.7 Web Push Notifications (Fase 3)

| Método | Ruta | Fase | Descripción |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/push/vapid-public-key` | 3 | Devuelve la clave pública VAPID para `pushManager.subscribe()`. |
| `POST` | `/api/push/subscriptions` | 3 | Registra o actualiza (`endpoint`, `p256dh`, `auth`, `device_name`) en `push_subscriptions`. |
| `DELETE` | `/api/push/subscriptions` | 3 | Elimina la suscripción por `endpoint`. |

---

## 4. Proveedor de Reverse Geocoding (Patrón Adapter)

Se abstrae detrás de una interfaz simple en `internal/service` (patrón **Adapter**):

```go
type ReverseGeocoder interface {
    Lookup(ctx context.Context, lat, lng float64) (string, error)
}
```

- **Proveedor principal:** **Nominatim (OpenStreetMap)** — gratis, muy buena precisión de calles y colonias en CDMX y Oaxaca (`Accept-Language: es`).
  - Requiere enviar `User-Agent` propio (ej. `AreneroMap/1.0 (contacto@...)`).
  - Respetar el límite de **1 request/segundo** mediante una goroutine worker con canal bufferizado y `time.Ticker(1100 * time.Millisecond)`.
  - Formatear una dirección corta y legible (`Calle + Número, Colonia, Ciudad`).
- **Proveedor intercambiable:** **Photon (Komoot)** u otro proveedor futuro implementando la misma interfaz `ReverseGeocoder` sin tocar el resto del código.
