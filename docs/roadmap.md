# Roadmap, Historias de Usuario y Estrategia de Deploy — AreneroMap

Plan dividido en **3 fases incrementales** pensado para un ritmo sostenible de ~1 a 2 horas diarias, priorizando ver la app viva y usable desde temprano antes de meter complejidad de auth o extras.

> **Nota de producto:** al terminar la **Fase 1**, la app ya es usable en sus teléfonos. Así se pueden hacer las ~2 semanas de mapeo real de baños en CDMX y Oaxaca mientras se construye la Fase 2 en paralelo.

---

## Fase 1 — MVP Usable (UI + Mapa → Backend + Sync → Auth al cierre)
**Estimación:** **3 a 4 semanas** (~25–35 horas efectivas)

### Orden de ejecución dentro de Fase 1
1. **Paso 1 — Mapa + UI *Michi-Cómic* (local):** MapLibre GL corriendo en Solid 2.0 con pines diferenciados, clustering, modo claro/oscuro, *BottomSheet*, `RollosRating` y filtros leyendo desde Dexie.js con datos de prueba.
2. **Paso 2 — Backend CRUD + Sync:** Migraciones `dbmate` + `sqlc` + pool `pgx` + endpoints de baños, reseñas y `GET /api/maps/{id}/sync` (temporalmente usando un `dev_user_id` fijo en desarrollo).
3. **Paso 3 — Integración Offline-First:** Conectar el frontend con Dexie.js + `sync_queue` + los endpoints reales de Go (reconexión automática y resolución *Last-Write-Wins*).
4. **Paso 4 — Auth al cierre de Fase 1:** Activar cookies `HttpOnly` + tabla `sessions` (con *sliding expiration*) + login por email/password (o pasar directo a Passkeys si para entonces ya se completó el curso de WebAuthn).

### Historias de usuario
- **US-1.1 — Explorar el mapa:** Como usuario quiero ver un mapa interactivo (MapLibre GL) centrado en mi ubicación con pines por estado/calificación (`limpio`, `normal`, `sucio`, `vip`, `closed`) y modo claro/oscuro.
  - *Criterios:* Clustering nativo; tocar un pin abre el *BottomSheet* con detalles, costo y `entry_tips`.
- **US-1.2 — Filtros de urgencia:** Como usuario quiero filtrar en milisegundos por baños gratis, con papel o mejor calificados.
  - *Criterios:* Filtrado 100% local sobre Dexie.js.
- **US-1.3 — Crear, editar y cerrar un baño:** Como usuario quiero marcar un baño en mi ubicación GPS (o moviendo el pin), poner costo/gratis, tipo y tips de entrada; poder borrarlo si me equivoqué (sin reseñas ajenas) o marcarlo como `closed`.
  - *Criterios:* UUID generado en cliente, guardado inmediato en IndexedDB y envío idempotente `PUT /api/maps/{mapId}/bathrooms/{id}`.
- **US-1.4 — Calificar por sección:** Como usuario quiero calificar un baño del 1 al 5 (rollos) eligiendo sección (`hombres`, `mujeres`, `mixto`), si hay papel/jabón y un comentario corto.
  - *Criterios:* Una reseña activa editable por usuario/baño; el *BottomSheet* muestra las secciones diferenciadas.
- **US-1.5 — Funcionar offline y sincronizar:** Como usuario quiero consultar baños y guardar nuevos sin señal, ver un indicador de cambios pendientes y que se sincronicen solos al volver la conexión.
  - *Criterios:* Lectura local-first, drenado de `sync_queue` en evento `online` y sync incremental con `server_time`.
- **US-1.6 — Sesión persistente (cierre de Fase 1):** Como usuario quiero iniciar sesión una sola vez en mi teléfono y mantenerla abierta por meses (cookie `HttpOnly` + `sessions`).

---

## Fase 2 — Nivel Nativo y Colaborativo
**Estimación:** **2 a 3 semanas** (~18–25 horas efectivas)

### Historias de usuario
- **US-2.1 — Passkeys (FaceID / Huella):** Como usuario quiero registrar mi dispositivo con biometría y entrar con un toque sin contraseña.
  - *Criterios:* `go-webauthn` (ceremonias en memoria TTL 5 min) + `@simplewebauthn/browser`, gestión de dispositivos en perfil.
- **US-2.2 — Invitaciones por link:** Como dueño de un mapa quiero generar un link de un solo uso (`/invite/:token`) para invitar a mi compañera o amigos por WhatsApp y que entren directo al mapa.
- **US-2.3 — Múltiples mapas (`/m/:slug`):** Como usuario quiero poder crear otro mapa (ej. *"Oaxaca con amigos"*) y cambiar entre mapas sin mezclar pines.
- **US-2.4 — Mapa visual offline (Service Worker):** Como usuario quiero que los tiles vectoriales, sprites y fuentes de MapLibre de mis zonas frecuentes carguen incluso sin datos móviles.
  - *Criterios:* `vite-plugin-pwa` (`injectManifest`) + `src/sw.ts`.

---

## Fase 3 — Extras y Pulido
**Estimación:** **~2 semanas** (~15–20 horas efectivas)

### Historias de usuario
- **US-3.1 — Dirección automática:** Como usuario que marcó un baño sin señal (`address = NULL`), quiero que al sincronizarse el servidor complete la calle/colonia automáticamente usando las coordenadas GPS.
  - *Criterios:* `ReverseGeocoder` (Adapter) con Nominatim (1 req/s, `User-Agent` propio).
- **US-3.2 — Fotos gratis en Cloudflare R2:** Como usuario quiero subir fotos comprimidas a WebP (~150–250 KB en el navegador) directo a R2 con *presigned URLs*.
- **US-3.3 — Notificaciones Push (VAPID):** Como miembro de un mapa quiero recibir una notificación cuando alguien agregue/califique un baño nuevo o marque uno cerrado/sin papel.

---

## Estrategia de Deploy y CI/CD

### Infraestructura contemplada
- **Desarrollo local:** Podman (`compose.yaml` con PostgreSQL 17).
- **Producción (VPS compartido):** **Hetzner Cloud** en Europa (plan de 4 GB RAM / 2 vCPU / 40 GB SSD, ~€7.09/mes con IPv4, cancelable mes a mes).
  - Un solo binario Go sirve el API (`/api/*`) y el build estático de SolidJS (`frontend/dist/client` en `/*`) bajo el mismo dominio.
  - Al compartir el VPS con otros proyectos (`trading-app`, `files-uploader`, `url_shorter`), se consolida **1 solo contenedor de PostgreSQL** (con varias BDs lógicas) y **1 solo Redis**, manteniendo apps y BD siempre en el mismo servidor/continente para evitar latencia cruzada.
  - Si en el futuro se separa en 2 servidores, ambos vivirán en el mismo continente/región (nunca BD en USA y apps en Europa).
  - Configurar **2 GB de Swap** en SSD como colchón de seguridad.

### Flujo de build en 2 etapas (ahorro de CI)
1. **Etapa inicial (desarrollo / primeros deploys):** compilar y verificar las imágenes de contenedor localmente en desarrollo para validar que no haya errores y evitar gastar minutos innecesarios en GitHub Actions.
2. **Etapa estable:** una vez estabilizado el Dockerfile y el stack, automatizar build + push + deploy desde **GitHub Actions** hacia el VPS (evitando además picos de RAM compilando dentro del VPS).

---

## Resumen de tiempos (ritmo ~1–2h/día)

| Etapa | Duración estimada | Resultado |
| :--- | :---: | :--- |
| **Fase 1 (MVP)** | 3–4 semanas | **App usable en sus celulares** (mapa, baños, reseñas, offline + sync, auth) |
| **Mapeo en campo** *(en paralelo)* | ~2 semanas (1h/día) | Baños reales de CDMX y Oaxaca cargados en la app |
| **Fase 2 (Passkeys + Mapas + SW)** | 2–3 semanas | Biometría, invitaciones `/invite/:token`, `/m/:slug` y tiles offline |
| **Fase 3 (Geocoding + R2 + Push)** | ~2 semanas | Direcciones automáticas, fotos WebP en R2 y Push Notifications |
| **Total aproximado** | **~7–9 semanas** | App completa en producción |
