# AGENTS.md

Instrucciones para agentes que trabajan en este repo.

## Qué es

Una sola app **Nuxt 4 (SSR)** que sirve **Congreso** (landing), **Diputados** y **Senadores** según el `Host`. Misma codebase, tres sitios.

| Sitio | Host local | Host prod |
|--------|------------|-----------|
| Congreso (landing) | `congreso.localhost:3200` | `congreso.argentinadatos.com` |
| Diputados | `diputados.localhost:3200` | `diputados.argentinadatos.com` |
| Senadores | `senadores.localhost:3200` | `senadores.argentinadatos.com` |

`*.localhost` suele bastar (sin `/etc/hosts`). Alternativa: `*.localhost.test` (ver `vite.server.allowedHosts` en `nuxt.config.ts`).

En **congreso.** solo existe `/` (landing con CTAs a las dos cámaras). Cualquier otra ruta hace 302 a `/`.

## Arranque

```bash
pnpm install
pnpm dev          # :3200 --host
pnpm build        # SSR Node + hybrid SSG (Coolify / Docker)
pnpm start        # node .output/server/index.mjs
pnpm preview
pnpm lint
pnpm lint:fix
```

Package manager: **pnpm**.

## Deploy (Coolify / Docker / VPS) — recomendado

**Tres servicios Coolify** (misma imagen base, distinto tag y `NUXT_PUBLIC_DEFAULT_CHAMBER`):

| Servicio | Dominio | `IMAGE_TAG` | `NUXT_PUBLIC_DEFAULT_CHAMBER` |
|----------|---------|-------------|-------------------------------|
| Diputados | `diputados.argentinadatos.com` | `diputados-latest` | `diputados` |
| Senadores | `senadores.argentinadatos.com` | `senadores-latest` | `senadores` |
| Congreso | `congreso.argentinadatos.com` | `congreso-latest` | `congreso` |

**Opina (CSAT):** solo Diputados y Senadores (Congreso es landing). Trigger `manual`, cooldown 30d. Defaults en `nuxt.config.ts` por `DEFAULT_CHAMBER`; override Coolify con `NUXT_PUBLIC_OPINA_KEY`. Prompt tras 3+ paths / 30 días; footer “Dejanos tu opinión” → `Opina.show(undefined, { anchor: event })` (popover sobre el botón).

| Sitio | `pk_…` |
|-------|--------|
| Diputados | `pk_ycaun077rml3ysql` |
| Senadores | `pk_ecituqr2yvfq96oi` |

Runtime sigue resolviendo sitio por `Host`; el env fija el **manifiesto SSG** del build (hybrid). Congreso solo prerenderiza `/`.

### Hybrid SSG

En build (`app/lib/prerender-manifest.ts` + hook `prerender:routes`):

- **Congreso:** solo `/` (landing)
- **Cámaras:** índices (`/`, `/actas`, listados) + miembros **activos** (sin `/afinidad`) + actas `fecha >= buildDate − 4 años` (`ACTAS_SSG_YEARS`)

El resto: SSR + `Cache-Control` largo (`max-age=31536000`). Tras deploy, **purge Cloudflare** de esos paths si el CDN cacheó HTML viejo.

Datos en RAM (`*-data.ts`) + mini-API Nitro (`server/api/*`). El browser no baja dumps de `api.argentinadatos.com`. SQLite solo si hay varias réplicas sin RAM compartida.

### Coolify: zero-downtime (evitar `404 page not found`)

El texto plano **`404 page not found`** (sin UI de la app) es Traefik sin backend sano — no es un 404 de Nuxt. Con healthchecks ON y sin rolling, Coolify para el contenedor viejo antes de que el nuevo esté listo → minutos de 404 durante el pull.

En **cada** app (diputados / senadores / congreso):

1. **Rolling Updates: ON** (Advanced / General). Requiere healthcheck válido y **nombre de contenedor por defecto** (sin custom name). Sin port mapping al host.
2. **Healthcheck: ON**
   - Path: `/api/health`
   - Port: `80` (= `ports_exposes` de la app en Coolify; Traefik apunta ahí)
   - Start period: `40`, interval `10`, retries `3`
   - Sin healthcheck Coolify **no** hace rolling: para el viejo antes de levantar el nuevo → 503 de 10–40 s en cada deploy.
   - Expected status: `200`
   - Host: `localhost` (Coolify lo exige)
3. Build pack = **Dockerfile thin** de la raíz (solo pull), no `Dockerfile.build` en el VPS.
4. Tras deploy: el viejo sigue *running* hasta que el nuevo pase a *healthy*. Puede quedar un hueco corto (~segundos) por bugs conocidos Coolify/Traefik; no minutos.

La imagen runtime (`Dockerfile.build`) instala `curl` (la UI de Coolify lo usa) y declara `HEALTHCHECK` Docker contra `/api/health` (`interval=10s`, `start-period=40s`).

### Coolify: el VPS no debe compilar Nuxt

El `Dockerfile` de la raíz **solo hace** `FROM ghcr.io/...` (pull). El build pesado está en `Dockerfile.build` (GitHub Actions, matrix por cámara).

1. Push → Actions buildea **tres** imágenes (`diputados-latest` / `senadores-latest` / `congreso-latest` + `:<site>-<sha>`).
2. Coolify “build” del `Dockerfile` = pull de GHCR (segundos). **No** debe aparecer `RUN pnpm build` en los logs.
3. Si ves `Building docker image` + `pnpm build` + exit 137: todavía está usando el Dockerfile viejo multi-stage; redeployá con el `Dockerfile` thin.
4. Package GHCR privado → en Coolify, Docker Registry: `ghcr.io` + PAT `read:packages`.
5. Build arg `IMAGE_TAG` = `diputados-latest`, `senadores-latest` o `congreso-latest` (o `diputados-<sha>` puntual).
6. Evitá race Git vs Actions: desactivá auto-deploy al push. Secrets GHA: `COOLIFY_API_TOKEN`, `COOLIFY_APP_UUID_DIPUTADOS`, `COOLIFY_APP_UUID_SENADORES`, `COOLIFY_APP_UUID_CONGRESO`, `NUXT_OG_IMAGE_SECRET`.
7. **`NUXT_OG_IMAGE_SECRET`** (firma de URLs `/_og/*`): el repo y la imagen GHCR son públicos, así que **nunca** se commitea ni se hornea. Build: GHA secret → BuildKit `--mount=type=secret,id=og_secret` (el prerender firma el HTML). Runtime: env de Coolify (runtime-only) en las 3 apps, **mismo valor**. `nuxt.config.ts` borra el secret del runtimeConfig horneado; `server/plugins/og-secret-guard.ts` aborta el arranque si falta (sin secret el módulo no verifica firmas). Rotar: actualizar GHA secret + las 3 envs Coolify y correr el workflow con `force_rebuild` (el secret mount no invalida la cache de capas).

```bash
# Local (máquina con RAM) — una cámara
docker build -f Dockerfile.build \
  --build-arg NODE_MAX_OLD_SPACE_SIZE=6144 \
  --build-arg NUXT_PUBLIC_DEFAULT_CHAMBER=diputados \
  -t diputados-senadores:diputados .
```

Cuando haya movimiento en las cámaras (datos en RAM):

```bash
curl -X POST https://senadores.argentinadatos.com/api/revalidate \
  -H "Authorization: Bearer $NUXT_REVALIDATE_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"clearData":true}'
```

Eso vacía las caches en RAM; el próximo request vuelve a bajar datos de `api.argentinadatos.com`. **No** invalida HTML SSG ni CDN: hace falta redeploy (o purge CF de paths SSR largos).

Redirects SEO nombre→id: `server/middleware/legacy-seo.ts` (mapa en `assets/legacy-senador-redirects.json`).

## Reglas duras

1. **No unificar paths entre cámaras.** Conservar `/diputados`, `/diputados/bloques`, `/senadores`, `/senadores/partidos`, `/actas`. El middleware solo *reescribe* rutas de la cámara equivocada.
2. **Sitio = Host**, no un flag de usuario. Entrypoint: `app/lib/chamber.ts` + `useChamber()` + `middleware/chamber.global.ts`. `SiteId` = `diputados` | `senadores` | `congreso`; `ChamberId` sigue siendo solo las dos cámaras legislativas.
3. **Datos separados.** No mezclar tipos ni caches:
   - Diputados → `app/lib/diputados-data.ts` + `types-diputados.ts` → API `/v1/diputados/`
   - Senadores → `app/lib/senadores-data.ts` + `types.ts` → API `/v1/senado/`
4. **UI compartida sí; dominio no.** `HemicicloChart`, filtros, tablas genéricas: OK. Labels/rutas/agrupación: por cámara (`bloque` ≠ `partido`).
5. **Estado de filtros en la URL** (`useRouteQuery` / `useMultiQuery`). No inventar stores para vistas listado.
6. Cambios de UI: preferir **Nuxt UI v4** + Tailwind ya configurados (`app.config.ts`).

## Mapa del código

```
app/
  pages/                 # rutas (diputados/*, senadores/*, actas wrappers)
  components/
    chamber/             # homes por cámara
    actas/               # listado/detalle actas por cámara
    Diputado* Senador*   # dominio
    HemicicloChart.vue   # hemiciclo compartido
  composables/           # useChamber, useMultiQuery, useTableSorting, useApiFetch
  lib/                   # chamber, *-data, types, utils, prerender-manifest
  utils/                 # bloque, partido, group*, votoTipo, presentismo
  middleware/            # chamber.global.ts
  plugins/               # chamber-seo.ts
server/
  api/health.get.ts                # healthcheck Coolify
  api/revalidate.post.ts           # limpia caches en memoria (+ warm opcional)
  middleware/legacy-seo.ts         # redirects SEO + nombre→id
  assets/legacy-senador-redirects.json  # mapa generado en prepare/build
```

`nuxt.config.ts` usa `appDir: "app"`.

### Rutas

| Path | Notas |
|------|--------|
| `/`, `/actas`, `/actas/[id]` | Wrappers: eligen componente diputados vs senadores vía `useChamber()` |
| `/diputados`, `/diputados/[id]` | Solo host diputados (si no, redirect) |
| `/diputados/bloques`, `/diputados/bloques/[slug]` | Agrupación = **bloque** |
| `/senadores`, `/senadores/[id]` | Solo host senadores |
| `/senadores/partidos`, `/senadores/partidos/[slug]` | Agrupación = **partido** |
| `/senadores/comisiones`, `/senadores/comisiones/[id]` | Comisiones del Senado + integrantes |

### Dominio: diferencias que importan

| | Diputados | Senadores |
|---|-----------|-----------|
| Miembros | ~257 | ~72 |
| Grupo político | `bloque` | `partido` |
| Género en API | sí | no |
| Votos raw | afirmativo/negativo/… | `si`/`no` → normalizar en data layer |

Matching voto↔persona: slug + fuzzy (sin tildes, apellido+primer nombre) + aliases
locales en `app/data/senadores-alias-nombres.json` y `app/data/diputados-alias-nombres.json`
(mapa plano nombre-en-acta → id).

## Dónde tocar qué

| Quiero… | Empiezo en… |
|---------|-------------|
| Cambiar brand/nav/footer/SEO por sitio | `lib/chamber.ts`, `AppNavbar`, `AppFooter`, `plugins/chamber-seo.ts` |
| Landing Congreso | `components/chamber/CongresoHome.vue` + wrapper en `pages/index.vue` |
| Nueva página de miembros | `pages/diputados/*` o `pages/senadores/*` (no “genérica” que rompa URLs) |
| Home o actas distintas por cámara | `components/chamber/*`, `components/actas/*` + wrapper en `pages/` |
| Lógica de API / stats | `lib/*-data.ts` (solo server) + `server/utils/mini-api.ts` + `server/api/*` |
| Hemiciclo / hover grupos | `HemicicloChart.vue` (+ wrappers `DiputadosChart` / `SenadoresChart`) |
| Colores de voto/resultado | `utils/votoTipo.ts`, badges existentes |

**Regla:** páginas/composables del cliente consumen `/api/*` (Host → cámara). No importar `getActas` / `get*ConActas` en código que corra en el browser.

## Período legislativo (`?periodo=`)

Filtro global vía query param (multi, coma-separado; default = período vigente):

- **Diputados:** `acta.periodo` de la API (p. ej. `144`).
- **Senadores:** la API no manda período → se deriva por fecha (ordinario mar–feb; clave = año de inicio, label `2025–2026`).
- Vacío / clear en el select = todos los períodos. `sin` = sin período conocido.

UI: `FilterPeriodo` (`USelectMenu` multi + búsqueda) + chart temporal clickeable (`ChartsPeriodosTimelineChart`).
Catálogo: `GET /api/periodos`. Utils: `app/utils/periodoLegislativo.ts` + `usePeriodoFilter()`.


## Smoke rápido

```bash
curl -sI -H 'Host: congreso.localhost' http://127.0.0.1:3200/
curl -sI -H 'Host: diputados.localhost' http://127.0.0.1:3200/
curl -sI -H 'Host: senadores.localhost' http://127.0.0.1:3200/
# Cross-chamber debe 302:
curl -sI -H 'Host: diputados.localhost' http://127.0.0.1:3200/senadores
# Congreso deep path → home:
curl -sI -H 'Host: congreso.localhost' http://127.0.0.1:3200/actas
# Mini-API (slices, no dump). Pasá chamber en query si no hay Host (SSR interno):
curl -s -H 'Host: diputados.localhost' 'http://127.0.0.1:3200/api/search-catalog?chamber=diputados' | head -c 200
curl -s 'http://127.0.0.1:3200/api/members/HCDN3181?chamber=diputados' | head -c 200
```
