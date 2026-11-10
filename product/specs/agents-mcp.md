# Agents i MCP — spec

## Version & scope

**v0.4.0** · brief [features/agents-mcp.md](../features/agents-mcp.md) · mapa [agents-mcp](../plans/agents-mcp/map.md).

Dins: límits per token, esquemes de resposta complets, servidor MCP a `/mcp`, instruccions de connexió.
Fora: OAuth 2.1 per a clients MCP (FUTUR, sobre `api_tokens`), pont stdio, eines curades orientades a tasques, cua de propostes amb aprovació humana, executar models dins de Whitespring.

## Decisions locked

- [SDK i transport](../plans/agents-mcp/decisions/01-sdk-i-transport-del-servidor-mcp.md) — `@modelcontextprotocol/server` + `core` 2.4.0 (Apache-2.0), Streamable HTTP sense estat a `/mcp` dins de Nitro.
- [Autenticació](../plans/agents-mcp/decisions/02-autenticacio-dels-clients-mcp.md) — Bearer `ws_…` amb `actorFromBearer`; 401 + `WWW-Authenticate: Bearer realm="whitespring"`; sense metadades OAuth.
- [Eines](../plans/agents-mcp/decisions/03-quines-eines-exposa-l-mcp.md) — generades des dels contractes; grups per etiqueta; per defecte Projects, Tasks, Planning, Time.
- [Proposar i executar](../plans/agents-mcp/decisions/04-proposar-i-executar.md) — execució directa amb permisos; `dryRun`.
- [Límits](../plans/agents-mcp/decisions/05-limits-de-peticions-per-token.md) — 600 lectures / 120 escriptures per minut i token.

INICIAL fixades aquí:
- Nom de l'eina = `operationId` del contracte; descripció = `summary` + notes del contracte (sessió, admin, idempotència, codis d'error).
- Entrada de l'eina = un objecte amb els camps de `params`, `query` i `body` del contracte al mateix nivell (sense col·lisions avui; una prova ho comprova), més `version` on el cos ja el porta, `idempotencyKey` opcional quan el contracte en declara i `dryRun` opcional a les eines amb efectes.
- Resultat de l'eina = el JSON de la resposta (contingut `text` + `structuredContent`). Errors de domini → resultat d'error de l'eina amb el `data.code` estable i, si n'hi ha, `issues`; mai detalls interns.
- Grups per URL: `/mcp?toolsets=Projects,Tasks` (noms d'etiqueta, sense distingir majúscules) o `toolsets=all`. Grup desconegut → 400 `validation_error`.
- `Origin` present i diferent de l'origen d'`APP_URL` → 403 (requisit de l'especificació MCP).
- Comptador de límits: taula `api_rate_windows (token_id, window_start, kind, count)` amb `UPSERT` atòmic; es netegen finestres de més d'una hora en passar.

### Fixades en implementar (2026-11-10)

- OR-2: els esquemes de resposta viuen a `server/contracts/responses.ts` i descriuen el JSON tal com viatja (instants ISO, dates civils, imports com a text). Els camps que depenen de permisos són opcionals (imports, motius, dades d'admin a `/users`). `openapi.json` i `exports/data.json` queden oberts a propòsit (documents autodescrits). `tests/contracts.test.ts` crida el servei de cada ruta JSON i falla si el resultat no encaixa o porta camps no documentats; ja ha trobat dos errors del contracte anterior (`/settings` amb `id` numèric i `/tasks/bulk`, que retorna `{id, title}`).

- OR-3: cada eina reenvia la crida a la seva pròpia ruta de `/api/v1` amb el fetch intern de Nitro i el mateix Bearer (en lloc d'un registre d'implementacions): validació, `authorize`, límits, serveis i auditoria són exactament els de l'HTTP, i les crides MCP compten als límits per aquesta via. L'esquema d'entrada valida amb els esquemes del contracte però passa els valors tal com arriben (l'SDK genera el JSON Schema en direcció d'entrada, així que `csvList` i `instant` funcionen).
- OR-3, desviació de M8: per a un token `read` les eines d'escriptura no existeixen, així que cridar-ne una dona «tool not found» del protocol en lloc d'un error d'eina `insufficient_scope`. Les rutes d'administració tampoc s'ofereixen a qui no és admin.
- OR-3: `/.well-known/oauth-*` i `openid-configuration` responen 404 (abans redirigien al login), perquè cap client intenti un OAuth inexistent. Provat amb un client JSON-RPC de l'era 2025-11-25 (sense estat); l'era 2026-07-28 l'atén el mateix `createMcpHandler` i queda per provar amb Codex a l'OR-4.

- OR-4: «Connecta un model» a Configuració → API genera els blocs de Codex (`config.toml` amb `bearer_token_env_var`) i Claude Code (`claude mcp add --transport http … --header`) amb l'URL real i els grups triats; el token mai apareix a la pàgina (va en una variable d'entorn). Verificat amb el client oficial `@modelcontextprotocol/client` 2.4.0 (negocia 2025-11-25): connexió, 33 eines, `today`, `dryRun` i error `not_found`. Falta provar-ho amb Codex i Claude Code reals (configuració de l'usuari).

## User stories & flows

1. **Connectar Codex.** Configuració → API → crea un token → secció «Connecta un model» mostra el bloc per a `~/.codex/config.toml` (`url`, `bearer_token_env_var`) i per a Claude Code (`claude mcp add --transport http … --header`), amb l'URL de la instal·lació.
2. **Operar.** El model llista eines del grup triat, en crida de lectura i, amb un token `write`, d'escriptura; pot provar-les amb `dryRun`.
3. **Límit.** Massa peticions → 429 amb `Retry-After`; el client reintenta.

## Architecture touchpoints

- `server/services/access/rate-limit.ts` — comptador per token i classe (lectura/escriptura).
- `server/utils/handler.ts` (`defineApi`) — aplica el límit i afegeix `RateLimit-*` quan l'actor ve d'un token.
- `server/contracts/routes.ts` — esquemes de resposta reals (substitueixen `Resource(...)` i `looseObject`).
- `server/mcp/` — `tools.ts` (generació d'eines des dels contractes), `server.ts` (fàbrica de servidor MCP per petició), `invoke.ts` (crida una ruta: contracte → `authorize` → validació → handler de servei).
- `server/routes/mcp.ts` — punt d'entrada HTTP (auth, Origin, límit, `toWebRequest` → SDK → `Response`).
- Mapa ruta → servei: cada handler de `server/api/v1` exporta avui `defineApi(routes.X, fn)`. Per reutilitzar exactament el mateix `fn` sense HTTP, `defineApi` registra `fn` en un registre `apiImplementations[operationId]` que l'MCP crida amb `{ actor, params, query, body, key }`.
- `app/pages/settings.vue` (secció API) — instruccions de connexió.

## API

| Ruta | Notes |
|---|---|
| totes les de `/api/v1` amb token | + `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`; 429 `rate_limited` + `Retry-After` |
| `POST /mcp` | Streamable HTTP (JSON-RPC). Bearer obligatori. `?toolsets=` opcional |
| `GET /mcp`, `DELETE /mcp` | 405 (sense sessions ni flux GET, especificació 2026-07-28) |

Errors nous: `rate_limited` (429; ja existeix el codi per a invitacions).

## Schema

| Taula | Camps | Invariants |
|---|---|---|
| `api_rate_windows` | `token_id uuid`, `window_start timestamptz`, `kind text` (`read`/`write`), `count int` | PK `(token_id, window_start, kind)` |

## Behaviors

**Límits (R1)**
- M1 El token número 121 d'escriptura dins d'un minut rep 429 `rate_limited` amb `Retry-After`; les lectures del mateix token continuen fins a 600.
- M2 Les respostes amb token porten `RateLimit-*` coherents; les de sessió de navegador no es limiten per aquest mecanisme.
- M3 Dues peticions concurrents no superen el límit (comptador atòmic).

**Contracte (R2)**
- M4 Cap ruta JSON de `/api/v1` respon amb un esquema genèric `looseObject` als recursos principals; una prova compara cada resposta de servei de les proves amb el seu esquema.

**MCP (R3–R5)**
- M5 `/mcp` sense Bearer → 401 amb `WWW-Authenticate: Bearer realm="whitespring"`; amb token invàlid → afegeix `error="invalid_token"`; cookie sola → 401; `Origin` aliè → 403; cap `/.well-known/oauth-protected-resource`.
- M6 `tools/list` d'un token `write` amb el grup per defecte conté exactament les rutes de Projects, Tasks, Planning i Time no de sessió, ni portal, ni binàries; amb un token `read`, només les de lectura.
- M7 Cada eina coincideix amb la seva ruta: mateix esquema d'entrada que el contracte (prova sobre totes) i mateix resultat que l'endpoint HTTP per a la mateixa entrada.
- M8 Una eina d'escriptura cridada amb un token `read` → error d'eina `insufficient_scope`; una ruta d'administració o de sessió no existeix com a eina.
- M9 Una eina feta amb un token d'agent queda a `audit_events` amb el `token_id`; un agent sense permís de publicació rep `forbidden` igual que per HTTP.
- M10 `dryRun: true` valida i autoritza, retorna l'operació i l'entrada normalitzada, i no canvia res (comptadors de taules iguals).
- M11 Les crides MCP compten als límits del token.

**Connexió (R6)**
- M12 Configuració → API mostra el bloc de configuració per a Codex i Claude Code amb l'URL real; un client real (Claude Code o Codex) es connecta i llista eines contra la instal·lació local.

## Build tickets

### OR-1 — Límits de peticions per token

- **Goal:** cap token pot saturar la instal·lació.
- **Scope:** taula `api_rate_windows`, servei de comptador, aplicació a `defineApi` per a actors amb token, capçaleres, 429.
- **Deps:** none
- **Done means:** un token que supera 120 escriptures o 600 lectures en un minut rep 429 amb `Retry-After`, i les respostes amb token porten `RateLimit-*`.
- **Checklist:**
  - [x] M1–M3

### OR-2 — Esquemes de resposta complets

- **Goal:** clients i models poden confiar en la forma de cada resposta.
- **Scope:** esquemes Zod reals per a Project, Task, TimeEntry, PlannedBlock, Client, Contact, Area, Milestone, Settings, LegalEntity, Deliverable, DeliverableVersion, ProjectUpdate, CostRate, DirectCost, Comment, User, Invitation, BudgetRevision, ExternalRef, Timer, Today, HoursSummary i la resta de `looseObject`; prova de conformitat.
- **Deps:** none
- **Done means:** l'OpenAPI descriu els camps de totes les respostes JSON principals i una prova falla si un servei retorna una forma que no hi encaixa.
- **Checklist:**
  - [x] M4

### OR-3 — Servidor MCP

- **Goal:** Codex i altres models operen Whitespring.
- **Scope:** dependències fixades; registre d'implementacions a `defineApi`; generació d'eines; `/mcp` amb auth, Origin, grups, límits; `dryRun`; errors d'eina.
- **Deps:** OR-1 (límits), OR-2 (esquemes de sortida)
- **Done means:** un client MCP real es connecta a `/mcp` amb un token, llista les eines del grup triat, en crida una de lectura i una d'escriptura amb el mateix resultat i auditoria que per HTTP.
- **Checklist:**
  - [x] M5–M11

### OR-4 — Connexió i documentació

- **Goal:** connectar un model és copiar i enganxar.
- **Scope:** secció «Connecta un model» a Configuració → API; README; `docs/permissions.md`, `docs/decisions.md`, `docs/verification.md`; changelog v0.4.0.
- **Deps:** OR-3
- **Done means:** seguint la UI o el README, una persona connecta Claude Code o Codex a la instal·lació i fa una crida.
- **Checklist:**
  - [x] M12 (client MCP oficial; Codex i Claude Code reals, pendents de provar pel propietari)
