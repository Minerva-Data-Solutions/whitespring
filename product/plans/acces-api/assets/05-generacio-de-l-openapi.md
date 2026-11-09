# 05 · Generació de l'OpenAPI 3.1 de `/api/v1`

Recerca del 2026-11-09 per al tiquet [05-generacio-de-l-openapi](../decisions/05-generacio-de-l-openapi.md). Fonts primàries: registre npm, API de GitHub, READMEs publicats a unpkg i el codi instal·lat a `node_modules` (nitropack 2.13.6, h3 1.15.11, zod 4.6.7). Tot el que no s'ha pogut comprovar porta la marca **UNVERIFIED**.

## Punt de partida al repo

- 69 handlers a `server/api/v1`. Validen amb `readValidatedBody(event, X.parse)`, `getValidatedQuery(event, Q.parse)` i `id.parse(getRouterParam(...))`. Els esquemes comuns són a `server/utils/schemas.ts`, però molts es defineixen dins del handler (`timer/start.post.ts`, `time-entries/totals.get.ts`, `tasks/[id].patch.ts` amb `TaskBody.partial().extend(version.shape)`).
- **No hi ha esquemes de resposta.** Els handlers retornen files o projeccions de Drizzle tal com surten del servei.
- **Errors de domini:** `fail()` crida `createError({ statusCode, statusMessage: code, message: code, data: { code, ...extra } })`. Quan la petició és JSON, el gestor d'errors de Nuxt (`@nuxt/nitro-server/.../handlers/error.mjs`) delega al de Nitro (`nitropack/dist/runtime/internal/error/prod.mjs`). Aquest retorna `{ error: true, url, statusCode, statusMessage, message, data }`. En els errors no controlats (5xx) amaga `data` i `message` passa a ser `"Server Error"`.
- **Forat detectat:** si la validació Zod falla, h3 llança `createValidationError` (`h3/dist/index.mjs:236`): 400, `statusMessage: "Validation Error"` i `data` = el `ZodError`. **No porta `data.code`**, cosa que trenca la regla de l'AGENTS.md segons la qual tot error té un `data.code` estable. La forma serialitzada de `ZodError` dins de `data` és **UNVERIFIED**.
- **Autenticació:** avui només hi ha la cookie de sessió de better-auth 1.7.18 (`requireActor`, que respon 401 `unauthenticated` o 403 `forbidden`). El Bearer per a tokens d'API encara no existeix. A l'especificació es pot declarar ja.

## Prova feta amb `z.toJSONSchema` (Zod 4.6.7, Node 25 local)

Esquema de prova amb la mateixa forma que `schemas.ts` (uuid, `instant` amb `.transform`, `optText` nullish, `.default(true)`, `csvList`):

- `io: 'input'` funciona. `instant` surt com a `string` amb `format: date-time`, `nullish` surt com a `anyOf [string, null]` i `default` es manté. **Però `csvList` surt com a `{type: "string"}` i perd l'enum**, perquè l'enum és a la sortida del `pipe`. Cal afegir-hi `.meta({ description, examples })` o un `override`.
- `io: 'output'` **llança l'error "Transforms cannot be represented in JSON Schema"** quan hi ha un `.transform`. Amb `unrepresentable: 'any'` el camp queda com a `{}`. Conclusió: els esquemes de petició es documenten amb `io: 'input'` i les respostes han de ser esquemes propis sense transforms.

## Comparativa

| Opció | Versions (2026-11-09) | Llicència | Manteniment | Encaixa amb Nitro 2.13 + Zod 4? | Petició (body/query/path) | Resposta | Errors / auth | Sincronia |
|---|---|---|---|---|---|---|---|---|
| **1. `z.toJSONSchema` natiu + registre propi** | zod 4.6.7 (2026-10-12), ja instal·lat | MIT | colinhacks/zod, push 2026-11-06, 44k★ | Sí. No hi ha cap dependència nova | Cal escriure el codi que construeix `requestBody`, els `parameters` (query i path, propietat a propietat) i els `$ref` dels components (`.meta({ id })` + `reused: 'ref'`) | Només si hi ha esquemes de resposta. Amb transforms falla en `output` | Tot a mà: `components.responses`, `securitySchemes` | Bona si el contracte és l'objecte que valida. Cal un test que comprovi que cada fitxer de ruta té contracte |
| **2. Nitro `experimental.openAPI` + `defineRouteMeta`** | nitropack 2.13.6 (2026-11-02). `nitro@3.0.261103-rc` a `latest` del paquet `nitro` | MIT | nitrojs/nitro, push 2026-11-09 | Funciona, però **no llegeix Zod** | `defineRouteMeta` s'extreu de l'AST en temps de build i `astToObject` només accepta literals d'objecte, d'array i escalars (`dist/rollup/index.mjs:1167-1203`). Si s'hi referencia un esquema Zod, el valor queda `undefined`. Per defecte només genera els paràmetres de path com a `string` | Per defecte `200: { description: "OK" }`. La resta s'ha d'escriure a mà dins de `defineRouteMeta` | `$global` permet definir `components`/`securitySchemes`, però tot a mà. L'etiqueta és "API Routes" | **Dolenta.** És una segona còpia literal del contracte. Per defecte només s'activa en dev. A producció cal `openAPI.production: 'runtime' \| 'prerender'`. Serveix `/_openapi.json`, `/_scalar` i `/_swagger`, amb `servers[0].description` fixat a "Local Development Server" |
| **3a. `zod-openapi`** | 6.0.2 (2026-08-31). Cadència: 6.0.0 al juny, 6.0.1 a l'agost | MIT | samchungy/zod-openapi, 655★, 12 issues obertes, cap dependència, Node ≥22.14 | **Sí.** peer `zod ^4`. Fa servir `.meta()` natiu i **per dins crida `toJSONSchema` de `zod/v4`** amb un registre (comprovat al `lib/components-*.mjs`). És agnòstic de framework | `requestParams: { path, query, header, cookie }` amb objectes Zod, i `requestBody.content[...].schema` | `responses[status].content[...].schema`. Distingeix `io` entrada/sortida i, si un esquema s'usa en tots dos llocs, crea `…Output` (`outputIdSuffix`) | `components.securitySchemes` i `responses` amb Zod; `override` global | Bona amb un contracte per ruta: el mateix objecte Zod valida i documenta. Només OpenAPI 3.1.x |
| **3b. `@asteasolutions/zod-to-openapi`** | 9.1.0 (2026-07-19) | MIT | 1.6k★, 45 issues, push 2026-10-02. Depèn d'`openapi3-ts` | Sí (peer `zod ^4`), però **té un recorregut propi de l'esquema** i no fa servir `toJSONSchema` (no apareix al `dist/index.mjs`, de 78 kB). Hi pot haver diferències amb el que Zod valida | `registry.registerPath({ request: { params, query, body } })` | `responses` amb Zod. Generadors V3, V31 i V32 | `registry.registerComponent('securitySchemes', ...)` | Correcta, però per a alguns casos demana `extendZodWithOpenApi(z)`, que fa *monkey‑patch* de Zod |
| **3c. `hono-openapi` / `@standard-community/standard-openapi`** | 1.5.0 / 0.2.11 (2026-10-18) | MIT | rhinobase, 793★ | **No.** `hono-openapi` té com a peer `hono ^4.11`. `standard-openapi` té com a peer `zod-openapi ^4`, que no és la 6.x actual | — | — | — | Si s'hi posa un *adapter* h3, s'afegeix una capa sense cap guany |
| **Helper específic per a h3 v1** | `h3-openapi` 0.0.0 (buit, 2025) | — | — | No n'hi ha cap de madur. Cap paquet amb nom `nitro-openapi` o `nuxt-zod-openapi` al registre | — | — | — | — |

Per a la interfície es pot usar `@scalar/nuxt` 0.6.88 (MIT, 2026-11-05), o bé n'hi ha prou amb servir el JSON.

## Recomanació

**Opció 3a, `zod-openapi` 6.x, sobre un contracte per ruta definit una sola vegada.** No s'ha d'usar `experimental.openAPI`.

1. **Una sola font.** Cada endpoint exporta un objecte `contract` (mètode, path, `params`, `query`, `body`, `responses`, `errors`, `auth`) en un fitxer `server/contracts/<domini>.ts`. El handler valida amb `contract.body.parse` i la resta, i el document s'obté del mateix objecte. `zod-openapi` tradueix Zod a JSON Schema amb `z.toJSONSchema`, és a dir, amb el mateix motor que valida. Hi aporta només el que falta: paràmetres, components, la separació entrada/sortida i 3.1.
2. **Registre i deriva.** Un `server/contracts/index.ts` reuneix tots els contractes. Un test enumera `server/api/v1/**` i falla si hi ha una ruta sense contracte o un contracte sense ruta (mètode + path normalitzat `[id]` → `{id}`).
3. **Servir.** `GET /api/v1/openapi.json` genera el document la primera vegada que es demana i el memoritza. Cost: un sol càlcul de pocs mil·lisegons per instància (**UNVERIFIED**, no s'ha mesurat), i després cap. A més, al CI un script amb Bun l'escriu a disc i el compara amb la versió desada per detectar canvis incompatibles a `/api/v1`. Impacte al bundle: només al servidor, `zod-openapi` ~38 kB sense minificar i cap dependència (Zod ja hi és).
4. **Errors.** Un component `Error` = `{ error: true, url, statusCode, statusMessage, message, data: { code, ... } }`, i per a cada contracte una llista de codis (`not_found`, `stale`, `forbidden`, …) que es publiquen com a `enum` a `data.code` i com a respostes 4xx. **Decisió prèvia:** cal convertir els errors de validació en `fail(400, 'validation_error', { issues })`, amb un helper que substitueixi `readValidatedBody`/`getValidatedQuery`. Així també tindran `data.code`.
5. **Auth.** `securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' }, cookieAuth: { type: 'apiKey', in: 'cookie', name: <cookie de better-auth> } }`, amb `security` global. El nom de la cookie és **UNVERIFIED**. `public/*` declara `security: []`.
6. **Respostes.** Esquemes Zod de sortida escrits a mà per recurs (`Project`, `Task`, `TimeEntry`, …) a `server/contracts/`, amb la forma JSON real: instants com a `z.iso.datetime()` (string, no `Date`), dates civils com a `z.iso.date()`, imports com a `money`. Són el contracte públic i estable, i van separats de les taules. `drizzle-zod` 0.8.3 (Apache‑2.0, peer `zod ^3.25 || ^4`, darrera publicació el 2025-08-06) podria derivar-los de les taules, però acoblaria el contracte a l'esquema de la BD, i les columnes `Date` donarien una forma que no és la del JSON. No es recomana per a l'API pública. A les proves de servei i d'API es valida la resposta amb `contract.responses[200].parse(...)`. A producció no es fa, per evitar el cost a cada petició (opcional darrere d'un flag).
7. **Alternativa sense dependència:** l'opció 1 amb ~150 línies pròpies (construir `parameters` a partir de `shape`, `components` amb `.meta({ id })`). Té sentit si es vol evitar el risc d'un mantenidor únic. El patró de contracte és idèntic, i passar d'una opció a l'altra només afecta el generador.

**Riscos:** `zod-openapi` té un sol mantenidor principal i treu versions majors cada any (5 → 6 el 2026-06). `io: 'input'` perd informació en `pipe`/`transform` (`csvList`), cosa que obliga a afegir `.meta`. Els handlers que avui construeixen esquemes inline s'han de moure als contractes, i és una migració de 69 fitxers que es pot fer per dominis. Nitro 3 (RC) pot canviar `defineRouteMeta` (**UNVERIFIED**). Aquesta proposta no en depèn.

## Esbós mínim (només aquí, no és codi del repo)

```ts
// server/contracts/tasks.ts — contracte únic
import { z } from 'zod'
import 'zod-openapi' // tipus de .meta({ id, param, ... })
import { id, version, TaskBody, dateOnly, minutes } from '../utils/schemas'

export const Task = z.object({
  id, projectId: id, title: z.string(), status: z.enum(['pending', 'ready', 'in_progress', 'blocked', 'in_review', 'done', 'cancelled']),
  dueDate: dateOnly.nullable(), estimateMinutes: minutes.nullable(), version: z.number().int(),
  updatedAt: z.iso.datetime(),
}).meta({ id: 'Task' })

export const updateTask = defineContract({
  method: 'patch', path: '/api/v1/tasks/{id}', summary: 'Edita una tasca', tags: ['tasks'],
  params: z.object({ id }),
  body: TaskBody.partial().extend(version.shape),
  responses: { 200: Task },
  errors: ['validation_error', 'not_found', 'forbidden', 'stale'],
})

// server/api/v1/tasks/[id].patch.ts — valida amb el mateix objecte
import { updateTask as c } from '../../../contracts/tasks'
import { updateTask } from '../../../services/tasks'
export default defineActorHandler(async (event, actor) => {
  const { id } = parseParams(event, c)          // fail(400,'validation_error',{issues}) si falla
  const { version: v, ...patch } = await parseBody(event, c)
  return updateTask(actor, id, v, patch)
})

// server/utils/contract.ts — defineContract + document
import { createDocument, type ZodOpenApiOperationObject } from 'zod-openapi'
export const defineContract = <C extends Contract>(c: C) => c
const ErrorBody = (codes: string[]) => z.object({
  error: z.literal(true), url: z.string(), statusCode: z.number().int(), statusMessage: z.string(), message: z.string(),
  data: z.object({ code: z.enum(codes as [string, ...string[]]) }).loose(),
})
export function buildDocument(contracts: Contract[]) {
  const paths: Record<string, Record<string, ZodOpenApiOperationObject>> = {}
  for (const c of contracts) {
    (paths[c.path] ??= {})[c.method] = {
      summary: c.summary, tags: c.tags,
      requestParams: { path: c.params, query: c.query },
      requestBody: c.body && { content: { 'application/json': { schema: c.body } } },
      responses: {
        ...Object.fromEntries(Object.entries(c.responses).map(([s, schema]) => [s, { description: 'OK', content: { 'application/json': { schema } } }])),
        '4XX': { description: 'Error', content: { 'application/json': { schema: ErrorBody(c.errors) } } },
      },
      ...(c.public ? { security: [] } : {}),
    }
  }
  return createDocument({
    openapi: '3.1.0', info: { title: 'Whitespring API', version: '1' }, paths,
    components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } },
    security: [{ bearerAuth: [] }],
  })
}

// server/api/v1/openapi.json.get.ts — servit en runtime, memoritzat
let doc: unknown
export default defineEventHandler(() => (doc ??= buildDocument(allContracts)))
```

## Fonts

- npm registry: `zod-openapi`, `@asteasolutions/zod-to-openapi`, `hono-openapi`, `@standard-community/standard-openapi`, `nitropack`, `nitro`, `zod`, `drizzle-zod`, `@scalar/nuxt`, `h3-openapi` (consultats el 2026-11-09).
- GitHub API: `samchungy/zod-openapi`, `asteasolutions/zod-to-openapi`, `rhinobase/hono-openapi`, `nitrojs/nitro`, `colinhacks/zod` (estat, llicència, darrer push, releases).
- READMEs: `unpkg.com/zod-openapi@6.0.2/README.md` (`createDocument`, `requestParams`, `outputIdSuffix`, versions 3.1.0 i 3.1.1), `unpkg.com/@asteasolutions/zod-to-openapi@9.1.0/README.md` (`registerPath`, `OpenApiGeneratorV31`, `extendZodWithOpenApi`).
- Codi instal·lat: `node_modules/nitropack/dist/runtime/internal/routes/openapi.mjs`, `dist/rollup/index.mjs` (extracció de `defineRouteMeta`), `dist/core/index.mjs` (`resolveOpenAPIOptions`), `dist/runtime/internal/error/prod.mjs`, `node_modules/h3/dist/index.mjs` (`createValidationError`), `node_modules/zod/v4/core/to-json-schema.d.ts`.
