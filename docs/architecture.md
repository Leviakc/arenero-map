# Arquitectura — AreneroMap

PWA *offline-first* y colaborativa para mapear, calificar y reseñar baños en CDMX, Oaxaca y mapas compartidos, con estética *Michi-Cómic* y modos claro y oscuro.

## 1. Estructura del monorepo

```text
areneromap/
├── backend/                # API REST en Go + Chi
│   ├── cmd/api/main.go
│   ├── config/             # koanf / env
│   ├── db/                 # Migraciones dbmate, schema.sql, query.sql y sqlc
│   └── internal/           # handlers, service, repository, models y middleware
├── frontend/               # PWA en SolidJS + Vite + MapLibre GL
├── docs/                   # Arquitectura, DBML y diseños
└── Makefile
```

## 2. Stack tecnológico

### Frontend (PWA offline-first)

- **Core:** SolidJS, Vite y TypeScript. SPA para mantener el mapa montado sin recargas.
- **Mapas:** MapLibre GL JS, con mapas vectoriales, clustering nativo y estilos JSON propios para los modos claro y oscuro.
- **Routing:** `@solidjs/router`, con rutas como `/m/:slug`, `/invite/:token` y perfil.
- **Estilos:** Tailwind CSS v4, con tokens de color, bordes de tinta y sombras duras.
- **PWA y push:** `vite-plugin-pwa`, con estrategia `injectManifest` para gestionar Web Push y la caché de tiles.
- **Persistencia local:** Dexie.js (IndexedDB) para copias locales de baños y reseñas, y la cola de sincronización `sync_queue`.
- **Autenticación y medios:** `@simplewebauthn/browser` para passkeys; compresión de imágenes a WebP en el cliente antes de subirlas a R2.

### Backend e infraestructura

- **API:** Go y Chi, con middleware de logging, CORS y autenticación.
- **Base de datos:** PostgreSQL, pgx, sqlc y dbmate.
- **Autenticación:** correo y contraseña, además de passkeys mediante `go-webauthn`.
- **Almacenamiento:** Cloudflare R2. Go firma las presigned URLs de escritura; el Service Worker puede almacenar en caché los recursos de lectura pública.
- **Notificaciones:** Web Push API con VAPID para notificar cuando se registran baños nuevos en un mapa compartido.

## 3. Estrategia offline y sincronización

- **IDs en el cliente:** Los baños y las reseñas nuevos reciben su UUID en el navegador para evitar colisiones al sincronizar.
- **Lectura local primero:** La UI lee desde IndexedDB mediante Dexie.js para abrirse al instante incluso sin conexión.
- **Sincronización incremental:** El cliente consulta `GET /api/maps/:id/sync?since=<timestamp>` para obtener solo los registros modificados o eliminados mediante `deleted_at` (soft delete).
- **Geocodificación diferida:** Si un baño se crea sin conexión, `address` se guarda como `NULL` y el backend la completa mediante geocodificación inversa al recibir la sincronización.
- **Mapas offline:** El Service Worker intercepta y almacena en caché tiles vectoriales, sprites y fuentes de MapLibre. Como opción futura, se contempla usar `.pmtiles` en Cloudflare R2.
