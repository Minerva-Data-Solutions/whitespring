# 01 · SDK i transport del servidor MCP

Recerca del 2026-11-09 per al tiquet [01-sdk-i-transport-del-servidor-mcp](../decisions/01-sdk-i-transport-del-servidor-mcp.md). Fonts primàries: especificació MCP a modelcontextprotocol.io (revisió 2026-07-28), registre npm (versions, llicències, dates, dependències), els paquets publicats descarregats amb `npm pack` i llegits (`@modelcontextprotocol/server@2.4.0`, `core@2.4.0`, `node@2.1.2`, `sdk@1.32.2`), la documentació oficial de Codex i el seu repo (`openai/codex`), la documentació de Claude Code, i el codi instal·lat a `node_modules` (h3 1.15.11). Tot el que no s'ha pogut comprovar porta la marca **UNVERIFIED**.

## Punt de partida al repo

- Cada ruta de `/api/v1` té un contracte a `server/contracts/routes.ts` (mètode, path, `auth`, `audience`, Zod de params/query/body, resposta, errors). Exemple: `routes.listTasks` → `server/api/v1/tasks/index.get.ts` fa `defineApi(routes.listTasks, ({ actor, query }) => listTasks(actor!, query))`.
- `defineApi` (`server/utils/handler.ts`) resol l'actor amb `requireActor(event)`, aplica `authorize(contract, actor)` i valida amb els esquemes del contracte. `authorize` (`server/contracts/authorize.ts`) ja fa: audiència, `token_not_allowed` per a rutes `session`, i `insufficient_scope` si un token `read` crida un mètode que no és GET.
- `requireActor` (`server/services/access/actor.ts`) accepta `Authorization: Bearer ws_…` via `actorFromBearer` (token viu + permisos actuals del propietari llegits de la BD) i no cau mai a la cookie si hi ha Bearer.
- Conclusió: una eina MCP pot ser "contracte + crida al servei" amb el mateix actor, sense cap via nova a la BD.

## 1. Especificació MCP vigent i transports

- **Revisió vigent: `2026-07-28`.** `https://modelcontextprotocol.io/specification/latest` remet a `schema/2026-07-28/schema.ts`. Base del protocol: "Stateless, self-contained requests" i negociació de capacitats per petició.
- **Transports estàndard: stdio i Streamable HTTP** (`/specification/2026-07-28/basic/transports`). Se'n poden definir de propis.
- **Streamable HTTP a la 2026-07-28** (`/basic/transports/streamable-http`):
  - Un sol endpoint (p. ex. `https://example.com/mcp`) que accepta **POST**. Cada missatge JSON-RPC és un POST; la resposta és un JSON o un **SSE limitat a aquella petició**.
  - **S'han eliminat les sessions de protocol (`Mcp-Session-Id`) i l'endpoint GET d'stream.** GET/DELETE → `405`. No hi ha `Last-Event-ID`.
  - Capçaleres obligatòries del client: `MCP-Protocol-Version`, `Mcp-Method`, `Mcp-Name` (per a `tools/call`); el servidor ha de comprovar que coincideixen amb el cos (`-32020 HeaderMismatch`).
  - El servidor **MUST** validar `Origin` (403 si hi és i no és vàlid) i **SHOULD** autenticar totes les connexions. Recomana `X-Accel-Buffering: no` en respondre SSE.
  - Sampling/elicitation passen a ser `InputRequiredResult` (MRTR), no peticions del servidor.
- **Compatibilitat:** les revisions `2025-03-26`…`2025-11-25` usaven Streamable HTTP amb sessions i `initialize`. Un servidor modern pot servir-les en mode compatible. **HTTP+SSE (2024-11-05) és Deprecated** (SEP-2596): "New implementations SHOULD NOT adopt it".

## 2. SDK oficial TypeScript

Hi ha **dues línies** al repo `modelcontextprotocol/typescript-sdk` (13.7k★, push 2026-11-09):

| | **v2 (estable): `@modelcontextprotocol/server`** | **v1: `@modelcontextprotocol/sdk`** |
|---|---|---|
| Versió (2026-11-09) | **2.4.0**, publicada 2026-10-23 (17 dies). 2.0.0 el 2026-07-27; 2.1→2.4 entre set. i oct. | 1.32.2, publicada 2026-10-23 |
| Llicència | **Apache-2.0** (`package.json`). El `LICENSE` explica la transició MIT→Apache-2.0: codi nou Apache-2.0, contribucions antigues sense consentiment segueixen MIT. Totes dues compatibles amb Apache-2.0 | MIT |
| Dependències | **Només `zod ^4.2.0` i `@modelcontextprotocol/core@2.4.0`** (que només importa `zod/v4`). Els imports externs del `dist` són `zod/v4`, `node:process` i el propi `core` (comprovat amb grep al tarball). Cap Express ni Hono | `express ^5`, `hono`, `@hono/node-server`, `cors`, `express-rate-limit`, `ajv`, `jose`, `eventsource`, `zod-to-json-schema`, `zod ^3.25 \|\| ^4`… |
| Protocol | Serveix **2026-07-28** (README: "implementing the 2026-07-28 MCP spec") i, per defecte, fallback **stateless** per a trànsit 2025 (`SUPPORTED_PROTOCOL_VERSIONS` a `core`: 2025-11-25, 2025-06-18, 2025-03-26, 2024-11-05) | Era 2025 (sessions, `initialize`) |
| Node | `engines.node >= 20` | `>= 18` |
| Mida al disc | server 7.0 MB + core 1.4 MB (inclou `.cjs`, `.d.ts` i sourcemaps) | 6.1 MB + dependències |

Encaix amb el nostre stack (v2):

- **Zod 4 natiu.** `registerTool(name, { title, description, inputSchema, outputSchema, annotations }, cb)` accepta qualsevol `StandardSchemaWithJSON` (un `z.object(...)` de Zod 4). La forma "raw shape" està `@deprecated` (`dist/mcp-*.d.mts`, l. 3373-3392). Quin `io` (input/output) fa servir per generar el JSON Schema de l'eina és **UNVERIFIED**; si és `output`, els esquemes amb `.transform` (`csvList`, `instant`) fallarien o perdrien informació, com ja vam veure a l'asset 05 d'acces-api.
- **Muntatge web-standard, sense Express.** `createMcpHandler(factory, options)` retorna `{ fetch(request, { authInfo, parsedBody }), close, notify, bus }` (`dist/createMcpHandler-*.d.mts`). `fetch` rep un `Request` i retorna un `Response`. "Node frameworks … wrap the handler once with `toNodeHandler(handler)` from `@modelcontextprotocol/node`" — **amb h3 no cal**: `toWebRequest(event)` (`node_modules/h3/dist/index.mjs:339`) construeix el `Request` amb el cos en stream, i si un handler retorna un `Response`, h3 el detecta (`isWebResponse`, l. 854) i el bolca amb `sendWebResponse` (l. 942), que fa `sendStream` del `body`. Per tant SSE funciona sense `@modelcontextprotocol/node` (que a més arrossega `hono` i `@hono/node-server`).
- **Stateless per disseny.** El `factory` es crida **un cop per petició HTTP** amb `{ era, authInfo, requestInfo }`. `legacy: 'stateless'` (per defecte) serveix clients 2025 amb una instància nova i transport sense sessió (`sessionIdGenerator: undefined`); GET/DELETE → 405. `legacy: 'reject'` només serveix 2026-07-28. Un sol procés Nitro, cap dimoni, cap estat entre peticions. Les subscripcions (`subscriptions/listen`) fan servir un `InMemoryServerEventBus` en procés: només cal si volem notificar canvis de llista, que no és el cas a v0.4.0.
- **Autenticació fora del SDK.** "The entry performs no token verification: `authInfo` … is passed through … and is never derived from request headers." `AuthInfo = { token, clientId, scopes, expiresAt?, resource?, extra? }`; el callback de l'eina el rep a `ctx.http.authInfo`. Hi ha helpers OAuth (`requireBearerAuth`, `verifyBearerToken`, metadades RFC 9728), però no els necessitem: verifiquem amb `actorFromBearer`.
- **Validació d'Origin a càrrec nostre.** "When mounting bare on a fetch-native runtime, put Origin/Host validation in front of the handler — the entry itself is deliberately validation-free". El SDK exporta `originValidationResponse` / `hostHeaderValidationResponse`.
- **`responseMode`:** `'auto'` (per defecte; JSON llevat que l'eina emeti progrés), `'sse'`, `'json'`. Amb `'json'` es perden les notificacions a mig camí.
- **TypeScript 6:** el README avisa que cal `"types": ["node"]` perquè el `.d.mts` referencia `Buffer`. Nuxt genera el `tsconfig` del servidor; si ja inclou els tipus de Node és **UNVERIFIED**.
- **stdio:** `serveStdio(factory)` a `@modelcontextprotocol/server/stdio`, mateix `factory`.

## 3. Alternatives

| Opció | Versió / llicència | Pros | Contres |
|---|---|---|---|
| **A. SDK oficial v2 (`@modelcontextprotocol/server`) dins de Nitro** | 2.4.0 · Apache-2.0 | Oficial; 2026-07-28 + fallback 2025; Zod 4; dues dependències; `fetch` encaixa amb h3 sense adaptador; stateless | Línia v2 jove (2.0.0 fa 3,5 mesos, 4 menors en 2 mesos): API pot moure's dins de 2.x (**UNVERIFIED** quant a estabilitat semver real) |
| B. SDK oficial v1 (`@modelcontextprotocol/sdk`) | 1.32.2 · MIT | Molt usat, molts exemples | Era 2025 (sessions); arrossega Express 5, Hono, cors, ajv…; té `WebStandardStreamableHTTPServerTransport` però la línia recomanada ja és v2 |
| C. `@nuxtjs/mcp-toolkit` | 0.24.3 (2026-10-27) · MIT | Mòdul Nuxt, eines per fitxer, peer `h3 >=1.15.11` | Versió 0.x; depèn del **SDK v1** (`^1.32.2`); peers `agents`, `secure-exec`, `vite-plugin-singlefile`, `@vitejs/plugin-vue` (pensat per a MCP Apps); una capa més entre l'eina i els nostres serveis |
| D. `fastmcp` | 4.25.0 (publicada avui, 2026-11-09) · MIT | Ergonomia | Servidor propi amb Hono, `mcp-proxy`, `execa`, `yargs`, swagger-parser…; segon procés/port; sobre SDK v1 |
| E. `mcp-handler` (Vercel) | 2.3.1 · Apache-2.0 | Sobre SDK v2 | Peer `next >=13`: no és per a Nitro |
| F. JSON-RPC a mà | — | Zero dependències | Cal implementar la 2026-07-28 (envelope `_meta`, capçaleres mirall i `HeaderMismatch`, negociació de versió, MRTR) **i** el fallback 2025 (`initialize`) que Codex encara pot usar. Massa superfície i risc d'incompatibilitat per estalviar dos paquets |

## 4. Clients: què admeten avui

- **Codex** (docs oficials `developers.openai.com/codex/mcp` → `learn.chatgpt.com/docs/extend/mcp?surface=cli`): **stdio i Streamable HTTP**; no esmenta SSE. HTTP remot a `~/.codex/config.toml`:
  ```toml
  [mcp_servers.whitespring]
  url = "https://whitespring.app/mcp"
  bearer_token_env_var = "WHITESPRING_TOKEN"   # → Authorization: Bearer <valor>
  ```
  Altres claus: `http_headers`, `env_http_headers`, `http_headers_helper`, `auth = "oauth" | "chatgpt"` (OAuth per defecte, amb CIMD i DCR; `codex mcp login`). Que `bearer_token_env_var` sol, sense OAuth, eviti qualsevol intent de login quan el servidor no anuncia metadades OAuth és **UNVERIFIED** (no provat).
  Client intern: `rmcp =3.5.1` (rust-sdk, rev `98a5478…`, a `codex-rs/Cargo.toml`); aquest rmcp coneix `V_2026_07_28` com a `LATEST` i `LATEST_WITH_INITIALIZE = V_2025_11_25` (`crates/rmcp/src/model.rs`). Darrera release: `rust-v0.167.0` (2026-11-06), llicència Apache-2.0. Quina era negocia Codex per defecte és **UNVERIFIED**; amb `legacy: 'stateless'` servim les dues.
- **Claude Code** (`code.claude.com/docs/en/mcp`): stdio, **HTTP (recomanat per a remots)**, SSE deprecated, WebSocket. `claude mcp add --transport http whitespring https://whitespring.app/mcp --header "Authorization: Bearer $WHITESPRING_TOKEN"`, o a `.mcp.json` `{"type":"http","url":…,"headers":{"Authorization":"Bearer ${WHITESPRING_TOKEN}"}}`.
- **Clients només stdio:** existeix el pont genèric `mcp-remote` (0.16.5, MIT), i el mateix SDK té `serveStdio`. **Cap dels dos clients objectiu necessita pont.**

## Recomanació

**`@modelcontextprotocol/server@2.4.0` (+ `@modelcontextprotocol/core@2.4.0`, versió exacta), transport Streamable HTTP a `POST /mcp` dins del mateix procés Nitro, stateless, autenticat només amb tokens `ws_…`. Sense pont stdio a v0.4.0.**

1. **Ruta:** `server/routes/mcp.ts` (fora de `/api/v1`, perquè no és un recurs REST ni entra a l'OpenAPI; URL estable `https://whitespring.app/mcp`). Un sol `createMcpHandler(buildServer, { legacy: 'stateless', responseMode: 'auto' })` creat un cop al mòdul.
2. **Auth:** només `Authorization: Bearer`. Sense Bearer → 401 amb `WWW-Authenticate: Bearer` abans de tocar el SDK. **No s'accepta la cookie de sessió** a `/mcp` (evita CSRF/DNS rebinding des del navegador i compleix "agents = actors amb identitat pròpia"). L'actor es resol amb `actorFromBearer` i viatja a `authInfo.extra.actor`.
3. **Origin:** si hi ha `Origin` i no és l'origen d'`APP_URL`, 403 (requisit MUST de l'spec). Els clients CLI no n'envien.
4. **Eines = contractes.** Cada eina reutilitza el contracte de la ruta equivalent (`routes.listTasks`, `routes.updateTask`, …): mateix `inputSchema`, `authorize(contract, actor)` (scope `read`/`write`, `token_not_allowed`, audiència) i la mateixa funció de `server/services`. Annotations: `readOnlyHint` per a GET, `destructiveHint` per a esborrats/arxivats, `idempotentHint` per a les que accepten `Idempotency-Key`. Errors de domini → resultat d'eina amb `isError: true` i el `data.code` estable.
5. **Auditoria:** l'actor del token ja porta `tokenId`; els serveis que auditen ho fan igual que via API. Com distingir `via: 'mcp'` a `audit_events` és per al tiquet d'auditoria/identitat.
6. **Traefik:** amb `responseMode: 'auto'` i eines sense progrés, les respostes són JSON simples. Si en algun moment emetem SSE, posar `X-Accel-Buffering: no`. Que Traefik no bufferitzi SSE per defecte és **UNVERIFIED** (no provat a whitespring.app).
7. **Pont stdio: FUTUR.** Codex i Claude Code parlen HTTP amb Bearer. Si un client només stdio ho necessita, documentar `mcp-remote` o afegir un binari `whitespring-mcp` amb `serveStdio` que reenviï a `/mcp`; no fa falta ara.
8. **Proves:** `InMemoryTransport` o crides a `handler.fetch(new Request(...))` des de Vitest, contra el Postgres de proves: token `read` no pot cridar eines d'escriptura; token revocat → 401; un agent no veu àrees privades alienes; `tools/list` coincideix amb els contractes registrats.

**Riscos:** v2 és jove i ha tret 4 menors en 2 mesos (fixar versió exacta, revisar changelog a cada pujada). Les dependències `zod ^4.2.0` es resolen al nostre `zod 4.6.7` (cap còpia de Zod 3), però cal confirmar-ho al `bun.lock` en instal·lar. `io` del JSON Schema de les eines (**UNVERIFIED**) pot obligar a esquemes d'entrada sense `transform` per a MCP. El canvi d'era 2025 → 2026-07-28 dels clients pot treure peticions del camí `legacy`; el mateix `factory` cobreix les dues.

## Patró mínim (només aquí, no és codi del repo)

```ts
// server/routes/mcp.ts — Streamable HTTP, stateless, dins de Nitro
import { createMcpHandler, McpServer, originValidationResponse } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { authorize } from '../contracts/authorize'
import { routes } from '../contracts/routes'
import { actorFromBearer, hasBearer, type Actor } from '../services/access/actor'
import { listTasks } from '../services/tasks'

function buildServer({ authInfo }: { authInfo?: { extra?: Record<string, unknown> } }) {
  const actor = authInfo?.extra?.actor as Actor // posat per la ruta; mai del client
  const server = new McpServer({ name: 'whitespring', version: '0.4.0' })

  const c = routes.listTasks
  server.registerTool('list_tasks', {
    title: 'Llista tasques visibles',
    description: c.summary,
    inputSchema: c.query!,                       // el mateix Zod que valida /api/v1/tasks
    annotations: { readOnlyHint: true },
  }, async (args) => {
    try {
      authorize(c, actor)                        // scope, token_not_allowed, audiència
      const rows = await listTasks(actor, c.query!.parse(args))
      return { content: [{ type: 'text', text: JSON.stringify(rows) }], structuredContent: { items: rows } }
    }
    catch (err: any) {
      const code = err?.data?.code ?? 'internal_error' // codi estable, sense dades privades
      return { isError: true, content: [{ type: 'text', text: code }] }
    }
  })
  return server
}

const mcp = createMcpHandler(buildServer, { legacy: 'stateless', responseMode: 'auto' })
const allowedHost = new URL(process.env.APP_URL!).hostname

export default defineEventHandler(async (event) => {
  const request = toWebRequest(event)
  const rejected = originValidationResponse(request, [allowedHost]) // 403 si Origin hi és i no quadra
  if (rejected) return rejected

  const authorization = getHeader(event, 'authorization')
  if (!hasBearer(authorization)) {
    setHeader(event, 'WWW-Authenticate', 'Bearer')
    throw createError({ statusCode: 401, data: { code: 'unauthenticated' } })
  }
  const actor = await actorFromBearer(authorization)  // 401 invalid_token si revocat/caducat
  return mcp.fetch(request, {
    authInfo: { token: 'redacted', clientId: actor.tokenId!, scopes: [actor.scope!], extra: { actor } },
  })                                                   // h3 bolca el Response (JSON o SSE)
})
```

`originValidationResponse(req: Request, allowedOriginHostnames: string[]): Response | undefined` compara **noms de host**, no orígens complets (`dist/*.d.mts` del paquet). Si es vol comprovar també l'esquema `https`, són tres línies pròpies sobre `getHeader(event, 'origin')`.

## Fonts

- Especificació MCP: `https://modelcontextprotocol.io/specification/latest`, `/specification/2026-07-28/basic/transports`, `/specification/2026-07-28/basic/transports/streamable-http` (consultats el 2026-11-09).
- npm registry: `@modelcontextprotocol/server`, `core`, `node`, `client`, `express`, `hono`, `sdk`, `inspector`, `@nuxtjs/mcp-toolkit`, `fastmcp`, `mcp-handler`, `@vercel/mcp-adapter`, `mcp-remote` (versions, llicències, dates, dependències).
- Tarballs llegits: `@modelcontextprotocol/server@2.4.0` (`README.md`, `LICENSE`, `package.json`, `dist/createMcpHandler-*.d.mts`, `dist/mcp-*.d.mts`, imports de `dist/*.mjs`), `@modelcontextprotocol/core@2.4.0` (`dist/schemas-*.mjs`: versions suportades), `@modelcontextprotocol/node@2.1.2` (exports `toNodeHandler`, `toWebRequest`).
- GitHub API: `modelcontextprotocol/typescript-sdk` (estat, llicència, push), `openai/codex` (`codex-rs/Cargo.toml`, release `rust-v0.167.0`, llicència), `modelcontextprotocol/rust-sdk@98a5478` (`crates/rmcp/src/model.rs`), `nuxt-modules/mcp-toolkit`.
- Docs de clients: `https://learn.chatgpt.com/docs/extend/mcp?surface=cli` (redirecció oficial de `developers.openai.com/codex/mcp`), `https://code.claude.com/docs/en/mcp`.
- Codi del repo: `server/utils/handler.ts`, `server/contracts/routes.ts`, `server/contracts/authorize.ts`, `server/services/access/actor.ts`, `server/services/tasks.ts`, `server/api/v1/tasks/index.get.ts`; `node_modules/h3/dist/index.mjs` (`toWebRequest` l. 339, `isWebResponse` l. 854, `sendWebResponse` l. 942).
