# Encaix del plugin `apiKey` de Better Auth (1.7.18)

Recerca del [tiquet 04](../decisions/04-encaix-del-plugin-apikey-de-better-auth.md). Data: 2026-11-09.

## Fonts i abast

- **El plugin no és a `better-auth` 1.7.18.** `node_modules/better-auth/dist/plugins/` no té `api-key`. Viu al paquet separat **`@better-auth/api-key`**, que no està instal·lat (ni a `package.json` ni a `bun.lock`). La versió `latest` a npm és `1.7.18`. Té com a peers `better-auth ^1.7.18`, `better-call 1.4.5`, `@better-auth/core` i `@better-auth/utils`, i com a dependència `zod ^4.5.4` (registre npm).
- He llegit el codi publicat de `@better-auth/api-key@1.7.18` (`dist/index.mjs`, obtingut de `unpkg.com` només per llegir-lo, sense instal·lar res). Les referències `index.mjs:N` apunten a aquest fitxer. Les referències `better-auth/...` i `@better-auth/core/...` apunten al codi instal·lat a `node_modules`.
- Documentació oficial: <https://www.better-auth.com/docs/plugins/api-key> i <https://www.better-auth.com/docs/plugins/api-key/advanced>.
- No he executat res. Tot surt de llegir el codi. Les afirmacions sobre comportament en execució que no he pogut seguir fins al final porten la marca **UNVERIFIED**.

## Matriu de capacitats

| Capacitat | Estat | Com | Font |
|---|---|---|---|
| Format i prefix | Sí | Prefix opcional (`defaultPrefix`, o `prefix` per petició, `[a-zA-Z0-9_-]` d'1 a 32 caràcters) + 64 caràcters `a-zA-Z`. Entropia de ~365 bits, sense dígits. Desa en clar `prefix` i `start` (els 6 primers caràcters) | `index.mjs:583`, `:2325-2349`, `:2360-2363`, `:810` |
| Hash en repòs | Sí | SHA-256 → base64url, sense sal. La cerca es fa pel hash. `disableKeyHashing` (per defecte `false`) el desactiva | `index.mjs:2312-2315`, `:808`, `:1625` |
| Es mostra un sol cop | Sí | Només la resposta de `create` porta `key`. `get`, `list`, `update` i `verify` en treuen el camp | `index.mjs:855-860`, `:1096`, `:1320`, `:1568` |
| Caducitat | Sí | `expiresIn` en segons. `defaultExpiresIn` per defecte és `null`: **la clau no caduca mai** | `index.mjs:822`, `:2340-2345`, docs advanced |
| Caducitat màxima | Parcial | `maxExpiresIn` val 365 dies per defecte i es comprova a `create`. **A `update`, `expiresIn: null` se salta el límit i posa `expiresAt = null`**: el mateix propietari pot fer que la clau no caduqui mai. Només `disableCustomExpiresTime: true` ho impedeix, però llavors també bloqueja tota caducitat triada per l'usuari | `index.mjs:781-794`, `:1504-1511` |
| Revocació | Parcial | `/api-key/delete` fa un **esborrat físic** de la fila. No hi ha `revoked_at`. Les claus caducades també s'esborren soles (a cada crida del plugin, amb un refredament de 10 s, i en verificar-les). Es perd l'historial i una FK des de `audit_events` quedaria penjada | `index.mjs:928-946`, `:1638-1661`, `:2062-2081` |
| Activar i desactivar | Parcial | Camp `enabled`. **El propietari el pot canviar per HTTP** (`/api-key/update` amb `enabled`). Un administrador no pot deixar-ne cap desactivada de manera ferma | `index.mjs:1503`, `:1636` |
| Metadades | Sí | `metadata` (JSON en text). Desactivades per defecte (`enableMetadata: false`). Si s'activen, el client les pot escriure: no s'hi pot guardar cap autorització | `index.mjs:769-772`, `:2333`, `:2295-2308` |
| Permisos o àmbits | Parcial | `permissions: Record<string, string[]>` (estil `access`). Des d'HTTP només es poden posar al servidor (`SERVER_ONLY_PROPERTY`). **Només es comproven si qui verifica passa `permissions` a `verifyApiKey`.** El ganxo de sessió no els comprova: amb `getSession` la clau val pel 100% de l'usuari | `index.mjs:733-736`, `:1487`, `:1664-1669`, `:2395-2445` |
| Límit de peticions per clau | Sí, amb un defecte perillós | Comptador a la mateixa fila (`requestCount` i `lastRequest`), amb un increment atòmic guardat. També pot anar a `secondary-storage`. No es guarda en memòria. **Per defecte: activat, 10 peticions cada 24 h** | `index.mjs:1583-1621`, `:1719-1741`, `:2335-2339` |
| Últim ús | Parcial | `lastRequest` només s'actualitza dins la lògica del límit de peticions. Si el límit és `null`, no s'actualitza | `index.mjs:1590-1598` |
| Resolució de sessió | Sí, si es configura | Cal `enableSessionForAPIKeys: true`. Per defecte llegeix la capçalera **`x-api-key`**. `Authorization: Bearer` no funciona sense `apiKeyHeaders` o `customAPIKeyGetter`. Un ganxo `before` construeix una sessió **sintètica del propietari** (`session.id = apiKey.id`) i, per a `/get-session`, la retorna. `auth.api.getSession({ headers })` també passa pels ganxos, així que `requireActor` rebria el propietari | `index.mjs:2351`, `:2365-2385`, `:2395-2445`; `better-auth/dist/api/to-auth-endpoints.mjs:35-53`, `api/dispatch.mjs:141-213` |
| Usuari desactivat (`banned`) | No | El ganxo fa `findUserById` i no mira `banned`. El nostre `databaseHooks.session.create` no s'executa perquè la sessió no es desa. `loadActor` sí que el bloqueja, però els endpoints de Better Auth no | `index.mjs:2423-2427`; `server/services/auth.ts:33-37`; `server/services/access/actor.ts:30` |
| Altres plugins | No en calen | `organization` només fa falta amb `references: "organization"` | `index.mjs:502-560` |
| Taula | `apikey` | `id`, `configId`, `name`, `start`, `referenceId`, `prefix`, `key` (hash), `refillInterval`, `refillAmount`, `lastRefillAt`, `enabled`, `rateLimitEnabled`, `rateLimitTimeWindow`, `rateLimitMax`, `requestCount`, `remaining`, `lastRequest`, `expiresAt`, `createdAt`, `updatedAt`, `permissions` (text JSON), `metadata` (text JSON). `referenceId` no té FK: és un id polimòrfic d'usuari o d'organització | `index.mjs:2120-2310` |
| Drizzle | Encaixa amb feina | Cal escriure a mà `apikey` a `server/database/schema/auth.ts`, amb claus de camp idèntiques. La FK a `user` i la cascada les hauríem d'afegir nosaltres. L'esborrat automàtic de caducades topa amb qualsevol FK entrant | inferència del punt anterior |

## Endpoints HTTP que exposa (sota `/api/auth`)

| Endpoint | Auth | Risc per a Whitespring |
|---|---|---|
| `POST /api-key/create` | sessió (cookie **o una altra clau**) | Amb `enableSessionForAPIKeys`, **una clau filtrada pot crear-ne de noves** sense caducitat (persistència). Rebutja `userId` si arriba per HTTP i no comprova `banned` (`index.mjs:737`, `:752-756`) |
| `GET /api-key/get?id=` | `sessionMiddleware` | Només claus pròpies; per a les alienes retorna `NOT_FOUND` (`:1093`). Risc baix |
| `GET /api-key/list` | `sessionMiddleware` | Només les pròpies (filtra per `referenceId` de la sessió). Risc baix |
| `POST /api-key/update` | sessió | El propietari pot **reactivar** una clau desactivada i **treure-li la caducitat** (`:1503`, `:1511`). Permisos i límits queden bloquejats des del client (`:1487`) |
| `POST /api-key/delete` | `sessionMiddleware` | Només les pròpies. Esborrat físic. Un administrador **no pot revocar la clau d'un altre** per aquesta via; la documentació diu que cal fer-ho directament a la BD |
| `verifyApiKey` i `deleteAllExpiredApiKeys` | `serverOnly` | No es registren a l'HTTP (`@better-auth/core/dist/api/index.mjs:84-106`) |

**Accions sobre claus d'altres usuaris:** cap endpoint HTTP ho permet. Les comprovacions són a `index.mjs:737`, `:926`, `:1093`, `:1484-1496`. **Escalada de privilegis:** no es poden posar `permissions` des del client. El risc real ve de la sessió sintètica. Amb `enableSessionForAPIKeys`, la clau satisfà `sessionMiddleware` i `freshSessionMiddleware` (la seva `createdAt` és "ara"). Això li obre `/update-user`, `/list-sessions` (que exposa la IP i l'agent d'usuari de les sessions del navegador de la persona), `/api-key/*` i `/list-accounts`. Els endpoints amb `sensitiveSessionMiddleware` (`/change-password`, `/change-email`, `/revoke-*`, `/delete-user`) tornen a demanar la sessió al magatzem amb `getAuthoritativeSessionFromCtx`, i el més probable és que la rebutgin (**UNVERIFIED** en execució; `better-auth/dist/api/routes/session.mjs:284-343`). La documentació ho avisa: *"A leaked api key can be used to impersonate a user."*

**Mitigació possible:** `disabledPaths` amb les 5 rutes HTTP. Només afecta el router HTTP, no `auth.api.*` (`better-auth/dist/api/index.mjs:167-170`). El plugin quedaria com una llibreria de servidor (`auth.api.createApiKey`, `auth.api.verifyApiKey`).

## Comptes de servei (`user` amb rol `agent`)

- El plugin no mira el rol: el propietari és `referenceId`, que és un `user.id` (`index.mjs:2423`). Una clau d'un `user` `agent` resoldria aquest usuari.
- Un agent no té contrasenya i no pot obrir cap sessió, així que les seves claus s'haurien de crear des del servidor amb `auth.api.createApiKey({ body: { userId } })` i sense capçaleres (`index.mjs:757-768`). Per revocar-les cal accés directe a la BD.
- `loadActor` avui rebutja qualsevol rol que no sigui `admin` o `member` (`actor.ts:31`) i `ensureInternalProfile` crearia una àrea personal. Els agents necessiten codi propi a `requireActor` igualment, tant amb el plugin com sense.
- `user.email` és `NOT NULL UNIQUE` (`schema/auth.ts:9`): un agent necessitaria un correu fictici. Aquest punt va al tiquet 03.

## Comparació amb una implementació pròpia

Proposta: taula `api_tokens` (`id`, `owner_user_id` FK, `kind` persona/agent, `name`, `prefix`, `token_hash` sha256 únic, `scopes text[]`, `expires_at` NOT NULL, `revoked_at`, `revoked_by`, `last_used_at`, `created_by`, `created_at`), resolta a `requireActor` amb `Authorization: Bearer`.

| Criteri | Plugin | Pròpia |
|---|---|---|
| Superfície HTTP nova | 5 rutes a `/api/auth/api-key/*`, o cap si es fa servir `disabledPaths` | Cap fora de `/api/v1`, amb Zod, `data.code` i auditoria |
| Àmbits obligatoris | Opcionals. El camí de `getSession` no els aplica | `requireActor` els aplica sempre |
| Caducitat màxima obligatòria | Es pot saltar amb `update` | `CHECK` a la BD i al servei |
| Revocació auditable | Esborrat físic, sense historial | `revoked_at` i `revoked_by`, compatible amb FK des de `audit_events` |
| Administrador revoca la clau d'un altre | No per HTTP | Servei `/api/v1` amb `requireAdmin` |
| `banned` | No el comprova | `loadActor` ja ho fa |
| Dependència | Paquet nou per instal·lar i fixar | Cap: SHA-256 de `node:crypto` |
| Límit de peticions | Ja fet, a la fila (10 cada 24 h per defecte) | Es pot reaprofitar la taula `rate_limit` de Better Auth o afegir-ne una de pròpia. Feina petita |
| Cost | Esquema a mà + configuració defensiva + codi d'agents | ~1 taula + 1 servei + ampliar `requireActor` |

## Recomanació: taula pròpia

1. **Privacitat i superfície mínima.** El valor del plugin és la sessió automàtica. Precisament aquesta sessió converteix una clau en una persona completa davant de Better Auth: pot crear més claus, veure les sessions del navegador i editar el perfil, i no aplica àmbits. És el mateix tipus de problema que va fer descartar `admin`. Desactivar-ho tot (sense sessió i amb `disabledPaths`) deixa el plugin com una utilitat de hash amb defectes que caldria revertir.
2. **C17 (agents com a actors).** Cal una identitat d'agent amb àmbits obligatoris, caducitat màxima no saltable i revocació per part d'un administrador que quedi a `audit_events`. El plugin no garanteix cap d'aquestes tres coses tal com ve. Amb una taula pròpia, tot passa per `server/services` i `/api/v1`, tal com demana l'invariant.
3. **Coherència amb el que ja hi ha.** Better Auth continua sense plugins. Comptes i invitacions ja es fan amb codi propi. `requireActor` és el punt únic on resoldre la cookie o el `Bearer`.

Si mai es tria el plugin, aquesta configuració és el mínim: `enableSessionForAPIKeys: false`, `disabledPaths` amb les 5 rutes, `keyExpiration.disableCustomExpiresTime: true` amb `defaultExpiresIn` fixat, `rateLimit` explícit, `verifyApiKey({ permissions })` sempre, la comprovació de `banned` i una FK manual. Cap d'aquestes peces aporta més que la taula pròpia.
