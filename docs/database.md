# Diseño de Base de Datos — AreneroMap

El diagrama completo en formato DBML está en [`schema.dbml`](./schema.dbml) (se puede pegar directo en [dbdiagram.io](https://dbdiagram.io/) para visualizar las relaciones).

Este documento resume las reglas, constraints y decisiones que se aplicarán al pasarlo a migraciones SQL en PostgreSQL.

---

## 1. Constraints y reglas que van en SQL (más allá de DBML)

### `CHECK` constraints
- `bathrooms`: `CHECK ((is_free AND cost_mxn = 0) OR (NOT is_free AND cost_mxn > 0))` (evita inconsistencias como gratis con costo > 0 o de pago con costo 0)
- `bathrooms.latitude BETWEEN -90 AND 90`
- `bathrooms.longitude BETWEEN -180 AND 180`
- `reviews.rating BETWEEN 1 AND 5`

### Índice único parcial en `reviews`
Para permitir que un usuario pueda volver a reseñar un baño si antes hizo soft-delete de su reseña:

```sql
CREATE UNIQUE INDEX reviews_bathroom_user_active_idx
  ON reviews (bathroom_id, user_id)
  WHERE deleted_at IS NULL;
```

### Políticas `ON DELETE`
| Relación | Política | Motivo |
| :--- | :--- | :--- |
| `webauthn_credentials.user_id` | `ON DELETE CASCADE` | Si se elimina la cuenta, sus credenciales también se borran. |
| `sessions.user_id` | `ON DELETE CASCADE` | Revoca y limpia sesiones activas al eliminar la cuenta. |
| `push_subscriptions.user_id` | `ON DELETE CASCADE` | Las suscripciones push no tienen sentido sin el usuario. |
| `map_members.(map_id, user_id)` | `ON DELETE CASCADE` | Limpia membresías automáticamente. |
| `invites.map_id` | `ON DELETE CASCADE` | Limpia invitaciones del mapa eliminado. |
| `bathroom_photos.bathroom_id` | `ON DELETE CASCADE` | Las fotos pertenecen al baño. |
| `bathrooms.created_by` | `ON DELETE RESTRICT` | Evita borrar los baños del mapa si un usuario borra su cuenta. |

---

## 2. Reglas de borrado y estado (`active` vs `closed`)

- **Borrado físico:** nunca en `bathrooms` ni `reviews` (siempre `deleted_at` para que los dispositivos offline puedan sincronizar eliminaciones).
- **Quién puede hacer soft-delete de un baño:**
  - El creador (`created_by`), **siempre que no existan reseñas activas de otros usuarios**.
  - El `owner` del mapa (para limpiar duplicados o errores).
- **Si el baño ya tiene reseñas de otra persona y cerró o dejó de existir:**
  - En lugar de borrarlo y destruir reseñas ajenas, se marca con `status = 'closed'`.

---

## 3. Sincronización offline y dirección automática

1. **IDs generados en cliente:** Al crear un baño o reseña sin señal, el frontend genera un UUID (v4/v7) y lo guarda en IndexedDB (Dexie) + cola de sync. El backend acepta `PUT /api/maps/{mapId}/bathrooms/{id}` de forma idempotente.
2. **Sync incremental:** El cliente pide cambios desde su último timestamp usando el mismo patrón (`updated_at` + `deleted_at`) en las 3 tablas sincronizables: `bathrooms` (`(map_id, updated_at)`), `reviews` (`updated_at`) y `bathroom_photos` (`updated_at`). Al hacer soft-delete, siempre se actualiza `updated_at = now()` junto con `deleted_at = now()`.
3. **Resolución de conflictos:** *Last-Write-Wins* basado en `updated_at`.
4. **Reverse geocoding diferido:**
   - Offline, el celular guarda `latitude` y `longitude` del GPS y deja `address = NULL`.
   - Al sincronizar, si `address IS NULL`, el backend consulta en segundo plano un servicio gratuito (ej. Nominatim de OpenStreetMap o Photon) para rellenar `address` y actualizar `updated_at`.
   - Si el usuario editó manualmente la dirección, el backend nunca la sobrescribe.

---

## 4. Invitaciones, Passkeys, Sesiones y mapas compartidos

- **Ceremonias temporales de `go-webauthn` (en memoria, NO en Postgres):**
  - El `SessionData` (challenge) entre `BeginRegistration`/`BeginLogin` y `Finish...` vive solo en memoria dentro del binario de Go con un TTL de 5 minutos (un `sync.Map` o caché ligero con limpieza periódica), evitando ensuciar PostgreSQL.
- **Sesiones persistentes en PWA (`sessions`):**
  - Una vez completado el login con Passkey, el backend emite una cookie HttpOnly con un token opaco largo y guarda solo su hash SHA-256 en `sessions`. Así la PWA puede mantener sesiones largas y revocables por dispositivo sin cerrarles la sesión a cada rato.
- **Flujo de invitación:**
  1. Un `owner` crea un registro en `invites` ligado a un `map_id` y comparte `https://<dominio>/invite/<token>`.
  2. La persona invitada abre el link, elige su `nickname` y registra su Passkey (FaceID / TouchID / huella).
  3. El backend guarda `users` + `webauthn_credentials`, marca `invites.used_by` / `used_at`, y agrega la fila correspondiente en `map_members`.
- **MVP (2 personas):** Se crea un único mapa inicial por default; el frontend puede abrirlo directo sin selector de mapas hasta que decidan crear más mapas con amigos (`/m/<slug>`).
