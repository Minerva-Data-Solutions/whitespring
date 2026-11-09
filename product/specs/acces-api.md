# Accés per API i agents — spec

## Version & scope

**v0.2.0** · brief [features/acces-api.md](../features/acces-api.md) · mapa [acces-api](../plans/acces-api/map.md).

Dins: tokens personals, comptes d'agent, errors de validació estables, OpenAPI pública, pantalla Configuració → API.
Fora: servidor MCP, OAuth per a tercers, webhooks, límits de peticions per token (capçaleres `RateLimit-*`), política d'obsolescència de `/api/v1`.

## Decisions locked

- [Cicle de vida](../plans/acces-api/decisions/01-cicle-de-vida-dels-tokens.md) — 90 dies per defecte, 1–365; sense caducitat només per a agents; desactivar revoca; un token no gestiona tokens.
- [Abast](../plans/acces-api/decisions/02-abast-dels-tokens.md) — `read` / `write`, mai més que el propietari; rutes d'administració només amb sessió.
- [Comptes d'agent](../plans/acces-api/decisions/03-comptes-de-servei-per-a-agents.md) — `user.kind = 'agent'`, només token, gestionat per l'admin; opera, no imputa.
- [Taula pròpia](../plans/acces-api/decisions/04-encaix-del-plugin-apikey-de-better-auth.md) — `api_tokens`, sense el plugin de Better Auth.
- [OpenAPI](../plans/acces-api/decisions/05-generacio-de-l-openapi.md) — `zod-openapi` 6.0.2, un contracte per endpoint.
- [Documentació pública](../plans/acces-api/decisions/06-publicacio-de-la-documentacio-de-l-api.md) — `/api/v1/openapi.json` i `/api/docs` sense sessió.

INICIAL fixades en aquesta spec:
- Format del token: `ws_` + 8 caràcters de prefix + `_` + 32 bytes aleatoris en base64url. El prefix (`ws_xxxxxxxx`) es desa en clar per identificar-lo a la UI.
- `last_used_at` s'actualitza com a molt un cop per minut per token (sense escriure a cada petició).
- Un agent té `role = 'member'` i `kind = 'agent'`; mai `admin`, mai àrea personal, sense fila `account` de Better Auth. El seu email és sintètic (`agent-<id>@agents.invalid`) i no serveix per entrar.
- Rutes només amb sessió (403 `token_not_allowed` amb token): qualsevol mètode a `/me/tokens`, `/users/:id/tokens`, `/agents`, `/invitations`; mutacions a `/users`, `/settings`, `/legal-entities`.
- Les capçaleres `Authorization: Bearer` desactiven el CSRF (no hi ha cookie) i mai cauen a la cookie si el token és invàlid.
- `audit_events.token_id` registra el token de cada acció feta amb token.

### Desviacions trobades en implementar (2026-11-09)

- La política «què pot fer un token» viu al contracte de cada ruta (`auth: 'session'`, mètode) i s'aplica a `server/contracts/authorize.ts`, en lloc d'una llista de rutes per expressió regular.
- Repetir `POST /agents` amb la mateixa `Idempotency-Key` retorna el mateix agent amb `token: null`: el secret no es desa enlloc, tampoc al registre d'idempotència.
- Moltes respostes es documenten com a objecte obert amb `id` (`Resource`); només tokens, agents, `me`, `Ok` i errors tenen l'esquema complet. Pendent per a una versió posterior.
- La URL del feed de calendari (`POST`/`DELETE /calendar-feed`) també és només de sessió: és un altre secret.

## User stories & flows

1. **Token personal.** Configuració → API → «Nou token»: nom, abast (lectura / lectura i escriptura), caducitat (30, 90, 365 dies) → es mostra un cop amb botó de copiar → la llista mostra nom, prefix, abast, caducitat, últim ús i «Revocar».
2. **Agent.** Admin → Configuració → API → Agents → «Nou agent»: nom, abast i caducitat del primer token (inclou «sense caducitat») → es mostra el token un cop → l'agent apareix a la gestió de membres d'àrees i projectes amb l'etiqueta «agent» → «Desactivar» talla tots els seus tokens.
3. **Ús per API.** `curl -H "Authorization: Bearer ws_…" https://<app>/api/v1/tasks` → mateixa resposta que veuria el propietari.
4. **Contracte.** `GET /api/v1/openapi.json` o la pàgina `/api/docs`.

## Architecture touchpoints

- `server/services/access/tokens.ts` — emetre, llistar, revocar, resoldre un Bearer. `server/contracts/authorize.ts` — què pot fer un token segons el contracte (abast i rutes de sessió).
- `server/services/access/actor.ts` — `Actor` amb `kind`, `tokenId?`, `scope?`; `requireActor` accepta cookie **o** Bearer.
- `server/services/agents.ts` — crear, llistar, actualitzar i desactivar agents.
- `server/services/audit.ts` — rep l'actor i desa `token_id`.
- `server/middleware/csrf.ts` — no aplica a peticions amb Bearer.
- `server/utils/handler.ts` — `defineApi(contract, fn)`: actor, `authorize`, validació pel contracte, errors de validació → 400 `validation_error`.
- `server/contracts/routes.ts` (un contracte per ruta) + `server/contracts/openapi.ts` + `server/api/v1/openapi.json.get.ts` + `server/routes/api/docs.get.ts` — contractes i documentació.
- `app/pages/settings.vue` — secció API.

## API

| Ruta | Qui | Notes |
|---|---|---|
| `GET /api/v1/me/tokens` | sessió | tokens propis (sense valor) |
| `POST /api/v1/me/tokens` | sessió | `{ name, scope, expiresInDays }` → `{ token, … }` un cop; agents no |
| `DELETE /api/v1/me/tokens/:id` | sessió | revoca; idempotent |
| `GET /api/v1/users/:id/tokens` | admin, sessió | tokens d'una persona o agent (metadades) |
| `POST /api/v1/users/:id/tokens` | admin, sessió | només si `:id` és agent; `expiresInDays: null` permès |
| `DELETE /api/v1/users/:id/tokens/:tokenId` | admin, sessió | revoca, auditat |
| `GET /api/v1/agents` | admin, sessió | agents amb estat i permisos |
| `POST /api/v1/agents` | admin, sessió | `{ name, scope, expiresInDays }` → `{ agent, token }`; `Idempotency-Key` |
| `PATCH /api/v1/agents/:id` | admin, sessió | `{ name?, active?, canViewFinance?, canPublish?, canEditOthersTime? }` |
| `GET /api/v1/users?kind=person\|agent\|all` | sessió o token | per defecte `person` |
| `GET /api/v1/openapi.json`, `GET /api/docs` | públic | només contracte |

Errors nous: `invalid_token` (401), `insufficient_scope` (403), `token_not_allowed` (403), `agent_not_allowed` (403), `not_agent` (400), `validation_error` (400, `data.issues: [{ path, code }]`).

## Schema

| Taula / camp | Detall | Invariants |
|---|---|---|
| `user.kind` | `person` \| `agent`, per defecte `person` | agent ⇒ `role = 'member'` (CHECK) |
| `api_tokens` | `id uuid`, `user_id`, `name`, `prefix` únic, `token_hash` únic, `scope` (`read`/`write`), `expires_at?`, `last_used_at?`, `revoked_at?`, `revoked_by?`, `created_by`, timestamps | mai s'esborra; `expires_at` nul només si el propietari és agent (servei) |
| `audit_events.token_id` | `uuid?` → `api_tokens.id` | — |

## Behaviors

**Tokens (R1–R3)**
- B1 Un token vàlid autentica com el seu propietari i veu exactament el que veu ell (mateixos 404).
- B2 El valor es retorna un sol cop; la BD només guarda hash i prefix; cap llistat el retorna.
- B3 Token caducat, revocat, inexistent o mal format → 401 `invalid_token`, sense caure a la cookie.
- B4 Desactivar la persona o l'agent revoca tots els seus tokens; reactivar-lo no els recupera.
- B5 Token `read` en una mutació → 403 `insufficient_scope`; en un `GET` funciona.
- B6 Qualsevol token a una ruta només de sessió → 403 `token_not_allowed`, també `write` d'un admin.
- B7 Persona: caducitat 1–365 dies, per defecte 90; `null` refusat. Agent (admin): també `null`.
- B8 Una persona només llista i revoca els seus tokens; l'admin pot llistar i revocar els de qualsevol, auditat.
- B9 Una mutació feta amb token desa `audit_events.token_id`.
- B10 Petició amb Bearer i sense Origin passa el CSRF; una petició amb cookie de lloc creuat continua refusada.

**Agents (R4)**
- B11 Crear un agent retorna el compte i el primer token en una sola ordre; repetir amb la mateixa `Idempotency-Key` no en crea un altre.
- B12 Un agent no té àrea personal, no pot ser admin ni entrar per `/api/auth`.
- B13 Un agent membre d'una àrea veu i edita els seus projectes i tasques; sense pertinença, 404.
- B14 Un agent pot ser responsable de tasques; no pot ser responsable de projecte, propietari de blocs ni tenir temporitzador o entrades de temps (403 `agent_not_allowed` / 400 `invalid_user`).
- B15 Els permisos sensibles d'un agent són fals per defecte i només l'admin els canvia, auditat.
- B16 `GET /users` per defecte no retorna agents; `kind=agent` sí, amb `kind` a cada fila.

**Contracte (R5–R6)**
- B17 Un cos o query invàlid → 400 `validation_error` amb `issues[].path`.
- B18 `GET /api/v1/openapi.json` sense sessió retorna OpenAPI 3.1 amb esquema de seguretat Bearer i cookie, i sense cap dada de la instal·lació.
- B19 Cada fitxer de `server/api/v1` té contracte a l'OpenAPI (prova).
- B20 `/api/docs` es serveix sense scripts externs.

## Build tickets

### OR-1 — Errors de validació estables

- **Goal:** que un client automàtic pugui distingir un error de validació pel codi.
- **Scope:** errors de Zod a cos, query i paràmetres → 400 `validation_error` amb `issues`; traducció a la UI.
- **Deps:** none
- **Done means:** qualsevol entrada invàlida a `/api/v1` respon 400 amb `data.code = 'validation_error'` i els camps afectats.
- **Checklist:**
  - [x] B17

### OR-2 — Tokens personals

- **Goal:** una persona connecta un client per API sense navegador.
- **Scope:** taula `api_tokens`, `audit_events.token_id`, servei de tokens, Bearer a `requireActor`, política d'abast i rutes de sessió, CSRF, endpoints `/me/tokens` i `/users/:id/tokens` (llistar/revocar), desactivar revoca, UI Configuració → API (tokens propis).
- **Deps:** OR-1
- **Done means:** una persona crea un token de lectura o escriptura a la UI, el fa servir amb `curl` per llegir o modificar només el que pot, i en revocar-lo o desactivar-la deixa de funcionar.
- **Checklist:**
  - [x] B1–B10

### OR-3 — Comptes d'agent

- **Goal:** l'admin aixeca i retira agents fàcilment.
- **Scope:** `user.kind`, servei i endpoints `/agents`, emissió de tokens d'agent, restriccions de temps, blocs i propietat, `GET /users?kind`, etiqueta «agent» als selectors, UI d'agents.
- **Deps:** OR-2
- **Done means:** l'admin crea un agent amb token en una ordre, l'afegeix a una àrea, l'agent opera tasques per API i desactivar-lo talla l'accés a l'instant.
- **Checklist:**
  - [x] B11–B16

### OR-4 — OpenAPI i documentació

- **Goal:** el contracte de `/api/v1` es pot llegir per màquina.
- **Scope:** `zod-openapi` 6.0.2; contractes per ruta; `csvList` documentable; `/api/v1/openapi.json`; `/api/docs`; prova de cobertura de rutes.
- **Deps:** OR-1
- **Done means:** `/api/v1/openapi.json` és públic, valida com a OpenAPI 3.1 i una prova falla si una ruta de `server/api/v1` no hi és.
- **Checklist:**
  - [x] B18–B20

### OR-5 — Docs i verificació

- **Goal:** la veritat vigent reflecteix l'accés per API.
- **Scope:** `docs/permissions.md`, `docs/decisions.md`, `docs/verification.md`, `README.md` (ús per API), AGENTS.md (forats tancats), changelog v0.2.0.
- **Deps:** OR-2, OR-3, OR-4
- **Done means:** un lector nou pot crear un token i cridar l'API seguint el README, i els forats d'AGENTS.md ja no hi figuren.
