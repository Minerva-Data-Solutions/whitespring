# Autenticació dels clients MCP

Recerca del [tiquet 02](../decisions/02-autenticacio-dels-clients-mcp.md). Data: 2026-11-09.

## Fonts i abast

- **Especificació MCP.** La revisió vigent és la **2026-07-28** (<https://modelcontextprotocol.io/specification/latest> apunta a `schema/2026-07-28`). L'anterior és la **2025-11-25**. També he llegit la 2025-06-18 perquè molts clients encara la segueixen. Pàgines d'autorització:
  - <https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization>
  - <https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization>
  - <https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization>
- **Clients.** Documentació oficial de Codex (`developers.openai.com/codex/mcp` → <https://learn.chatgpt.com/docs/extend/mcp?surface=cli> i <https://learn.chatgpt.com/docs/config-file/config-reference>), Claude Code (<https://code.claude.com/docs/en/mcp>), claude.ai i Claude Desktop (<https://claude.com/docs/connectors/custom/add-unlisted>), Cursor (<https://cursor.com/docs/context/mcp>) i VS Code (<https://code.visualstudio.com/docs/agents/reference/mcp-configuration>).
- **SDK i Better Auth.** He llegit el codi publicat de `@modelcontextprotocol/server@2.4.0`, `@modelcontextprotocol/express@2.0.2`, `@modelcontextprotocol/sdk@1.32.2`, `@better-auth/mcp@1.7.18` i `@better-auth/oauth-provider@1.7.18`. Els he baixat del registre npm a la carpeta temporal, només per llegir-los, sense instal·lar res al repositori. Les referències `server:N` apunten a `@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs`.
- **Codi propi.** `server/services/access/actor.ts`, `server/services/access/tokens.ts`, `server/contracts/authorize.ts` i `server/database/schema/core.ts`.
- No he executat cap client contra cap servidor. El que diu la documentació d'un client sense prova pròpia es dona per bo. El que no he pogut confirmar porta la marca **UNVERIFIED**.

## Què diu l'especificació

### Opcional, però amb un camí estàndard si s'implementa

Les tres revisions diuen el mateix al principi: *"Authorization is OPTIONAL for MCP implementations."* Quan s'implementa, un transport HTTP **SHOULD** seguir l'especificació, i STDIO **SHOULD NOT** (agafa les credencials de l'entorn) (2026-07-28 §Protocol Requirements; idèntic a 2025-11-25 i 2025-06-18).

Conseqüència: un servidor HTTP que demana un token estàtic propi **no incompleix cap MUST**. Es desvia d'un SHOULD. Cap client està obligat a saber obtenir aquest token: l'usuari l'ha de configurar a mà.

### Què és obligatori si es fa el flux OAuth

| Requisit | 2025-06-18 | 2025-11-25 | 2026-07-28 |
|---|---|---|---|
| L'AS implementa OAuth 2.1 (draft-13) per a clients públics i confidencials | MUST | MUST | MUST |
| El servidor MCP publica Protected Resource Metadata (RFC 9728) amb `authorization_servers` no buit | MUST | MUST | MUST |
| Com es troba el PRM | MUST `WWW-Authenticate` amb `resource_metadata` al 401 | MUST una de dues: `resource_metadata` al 401 **o** `/.well-known/oauth-protected-resource[/<camí>]`. Els clients MUST provar totes dues | Igual que 2025-11-25 (el detall viu a una subpàgina `authorization-server-discovery`) |
| `scope` al `WWW-Authenticate` | — | SHOULD | SHOULD |
| Metadades de l'AS | MUST RFC 8414 | MUST RFC 8414 **o** OIDC Discovery; el client MUST provar-les totes dues | Igual |
| Registre de client | DCR (RFC 7591) SHOULD | Client ID Metadata Documents (CIMD) SHOULD; DCR MAY; prerregistre SHOULD al client | CIMD SHOULD; **DCR MAY i *deprecated***; el client MUST obtenir un `client_id` per CIMD, prerregistre o DCR |
| PKCE | MUST al client | MUST, `S256`; si l'AS no publica `code_challenge_methods_supported`, el client MUST aturar-se | Igual |
| `resource` (RFC 8707) a l'autorització i al token | MUST al client | MUST | MUST |
| Validar l'audiència: el token s'ha emès per a aquest servidor | MUST | MUST | MUST |
| No acceptar ni reenviar tokens d'altres (*token passthrough*) | MUST NOT | MUST NOT | MUST NOT |
| `iss` a la resposta d'autorització (RFC 9207) | — | — | SHOULD a l'AS; el client MUST validar-lo si hi és o si l'AS l'anuncia |
| Rotar els refresh tokens dels clients públics | MUST | MUST | MUST |
| Tots els endpoints de l'AS en HTTPS; redireccions `localhost` o HTTPS | MUST | MUST | MUST |

Fonts: taula "Overview", seccions "Authorization Server Discovery", "Client Registration", "Resource Parameter Implementation", "Token Handling", "Security Considerations" i "Authorization Response Validation" de cada revisió.

### Ús del token (aplica també a un token estàtic)

- `Authorization: Bearer <token>` **a cada petició HTTP**, encara que siguin de la mateixa sessió lògica. Mai a la *query string* (MUST, OAuth 2.1 §5.1.1; les tres revisions).
- Token invàlid o caducat → **401** (MUST). Àmbits insuficients → **403**. Petició d'autorització mal formada → **400** (taula "Error Handling").
- Àmbit insuficient en temps d'execució: el servidor **SHOULD** respondre `403` amb `WWW-Authenticate: Bearer error="insufficient_scope", scope="…", resource_metadata="…"` (2025-11-25 i 2026-07-28 §Scope Challenge Handling). La 2026-07-28 hi afegeix que el servidor MUST tenir en compte les jerarquies d'àmbits (un àmbit ampli implica els estrets).

## Què fan els clients avui

| Client | Token estàtic | Variables d'entorn o secret desat | OAuth | Font |
|---|---|---|---|---|
| **Codex** (CLI, `~/.codex/config.toml`) | **Sí.** `bearer_token_env_var` envia `Authorization: Bearer <valor de la variable>`. També hi ha `http_headers` (capçaleres fixes) | `bearer_token_env_var`, `env_http_headers`. `http_headers_helper` executa una ordre local que retorna les capçaleres en JSON i es torna a cridar un cop després d'un 401 o 403 | Sí: `codex mcp login <nom>`, amb `--oauth-client-registration cimd\|dcr\|auto`, `scopes`, `oauth_resource`, `oauth.client_id`/`client_secret` i port o URL de retorn. Credencials a `mcp_oauth_credentials_store` (`auto\|file\|keyring`) | learn.chatgpt.com/docs/extend/mcp; config-reference |
| **Claude Code** | **Sí.** `claude mcp add --transport http <nom> <url> --header "Authorization: Bearer …"` o `headers` a `.mcp.json` | `${VAR}` i `${VAR:-defecte}` a `url` i `headers`. `headersHelper` per a tokens de curta durada | Sí: `/mcp` o `claude mcp login`. Descobreix DCR i CIMD; accepta `--client-id`, `--client-secret` i `--callback-port`. **Si `headers.Authorization` falla, no recorre a OAuth** | code.claude.com/docs/en/mcp |
| **claude.ai / Claude Desktop** (connector personalitzat) | **Parcial.** "No sign-in" + **Request headers** (`authorization`, `x-api-key`…), fins a 4 capçaleres. Està en **beta i només per a algunes organitzacions** | Claude desa el valor i no el torna a mostrar | Sí, el camí principal: CIMD publicat per Anthropic ("Use Claude's published identity", recomanat), DCR ("Register automatically") o client propi. Retorn: `https://claude.ai/api/mcp/auth_callback` (cerca; **UNVERIFIED** a la pàgina primària) | claude.com/docs/connectors/custom/add-unlisted |
| **Cursor** | **Sí.** `headers` a `mcp.json` | `"Authorization": "Bearer ${env:MY_SERVICE_TOKEN}"` | Sí; bloc `auth` amb `CLIENT_ID`, `CLIENT_SECRET` i `scopes` per a clients prerregistrats | cursor.com/docs/context/mcp |
| **VS Code (Copilot)** | **Sí.** `headers` als servidors HTTP | `${input:api-token}` amb `password: true` (secret desat per VS Code). Als fitxers portables, `${NOM}` de l'entorn | Sí; bloc `oauth` amb `clientId` (secret via CodeLens). La pàgina no parla de DCR ni de CIMD: **UNVERIFIED** si els fa automàticament | code.visualstudio.com/docs/agents/reference/mcp-configuration |

**Lectura:** tots els clients de desenvolupament (Codex, Claude Code, Cursor i VS Code) accepten avui un `Bearer` estàtic llegit de l'entorn o d'un magatzem de secrets. L'únic que depèn d'OAuth per a la majoria d'usuaris és **claude.ai i Claude Desktop**: les capçaleres estàtiques hi són en beta i limitades. ChatGPT (connectors a l'app web) no l'he investigat: **UNVERIFIED**.

## Què ofereixen les llibreries

### SDK oficial de TypeScript

- **v2 (`@modelcontextprotocol/server@2.4.0`, Apache-2.0).** Només fa de **servidor de recursos**, no d'AS. Exporta `requireBearerAuth`, `verifyBearerToken`, `bearerAuthChallengeResponse`, `buildWwwAuthenticateHeader`, `buildOAuthProtectedResourceMetadata`, `getOAuthProtectedResourceMetadataUrl`, `mcpAuthMetadataRouter` i `OAuthError`. Treballa amb `Request` i `Response` web, així que encaixa amb Nitro sense Express (`server:322-431`, `:450-480`). `@modelcontextprotocol/express@2.0.2` n'és l'adaptador per a Express.
- `verifyBearerToken` crida un `verifier.verifyAccessToken(token)` que escrivim nosaltres i que retorna `AuthInfo`. Compara `authInfo.resource` amb `expectedResource` i comprova `requiredScopes`. **Rebutja els tokens sense `expiresAt`** amb `invalid_token` (`server:347-352`). Els tokens d'agent sense caducitat que permet `api_tokens` (`expiresInDays: null`, `tokens.ts:22`) no passarien per aquest camí si no els donem una caducitat sintètica. Millor fer el control a `requireActor` i reaprofitar només `buildWwwAuthenticateHeader`.
- El 401 que genera és `WWW-Authenticate: Bearer error="invalid_token", error_description="…"[, scope="…"][, resource_metadata="…"]`, amb un cos JSON d'error OAuth. El 403 porta `error="insufficient_scope"` (`server:370-394`).
- **v1 (`@modelcontextprotocol/sdk@1.32.2`, MIT)** encara porta un AS mínim (`mcpAuthRouter`, `OAuthServerProvider`, `ProxyOAuthServerProvider`) lligat a Express. La v2 no l'inclou.

### Better Auth

- `better-auth@1.7.18` instal·lat **no porta cap plugin MCP ni OIDC provider**. A `node_modules/better-auth/dist/plugins/` hi ha `jwt`, `bearer`, `device-authorization`, `generic-oauth`, etc., però ni `mcp` ni `oidc-provider`.
- Existeix el paquet separat **`@better-auth/mcp@1.7.18`** (MIT). Depèn de `@better-auth/oauth-provider@1.7.18` i `jose`, i fa servir el plugin `jwt()`. És un AS OAuth 2.1/OIDC complet: lliga els tokens al `resource` MCP, serveix el PRM (RFC 9728) i ofereix registre per CIMD (plugin `@better-auth/cimd`, perfil `mcp-2026-07-28`) o DCR (opció `allowDynamicClientRegistration` d'`oauth-provider`). Necessita pàgines de login i consentiment pròpies. Fonts: `@better-auth/mcp/dist/index.mjs:125-200`, `package.json`.
- Fer-lo servir trenca la decisió de mantenir Better Auth **sense plugins** ([primer-llancament, tiquet 03](../../primer-llancament/decisions/03-encaix-de-better-auth-amb-acces-per-invitacio.md)). També afegeix les seves pròpies taules de clients i tokens, separades d'`api_tokens`, i per tant un segon lloc on revocar i auditar. És el mateix problema que va fer descartar `apiKey` ([acces-api, asset 04](../../acces-api/assets/04-encaix-del-plugin-apikey-de-better-auth.md)).

## Opcions

### (A) Només tokens `ws_…` estàtics

El servidor `/mcp` resol l'actor amb el `requireActor` actual (`actor.ts:69-86`): `Authorization: Bearer ws_…` → `resolveToken` → `loadActor`. El permís de cada eina el decideixen els mateixos serveis. La cookie no s'accepta a `/mcp`.

- **Clients:** Codex, Claude Code, Cursor i VS Code funcionen avui. claude.ai i Claude Desktop només amb la beta de capçaleres.
- **Seguretat:**
  - El token queda a la configuració del client. Codex el llegeix d'una variable (`bearer_token_env_var`); VS Code el desa al magatzem de secrets. A Claude Code i Cursor pot acabar escrit en clar a `.mcp.json` si l'usuari no fa servir `${VAR}`. La documentació de Whitespring ha de mostrar sempre la variant amb variable.
  - La caducitat i la revocació ja existeixen (`revoked_at`, màxim 365 dies per a persones). No hi ha rotació automàtica: és manual.
  - Àmbits: el `read`/`write` actual. Un token `read` no ha de poder cridar eines que muten.
  - **Audiència:** el token l'emet aquesta instal·lació i només val per a aquesta instal·lació (`/api/v1` i `/mcp` són el mateix servidor de recursos). No hi ha cap altre servei que l'accepti ni cap reenviament. Això compleix l'esperit del MUST d'audiència: el servidor només accepta tokens emesos per a ell mateix.
  - "Un token mai té més poder que el seu propietari" es manté: `loadActor` llegeix els permisos actuals a cada petició.
- **Esforç:** mínim. Una ruta nova i la capçalera `WWW-Authenticate` (vegeu més avall).
- **Desviació de l'especificació:** no segueix el SHOULD del flux OAuth. No incompleix cap MUST.

### (B) Servidor d'autorització OAuth 2.1 complet dins de Whitespring

PRM, metadades RFC 8414, `/authorize` amb login i consentiment, `/token` amb PKCE S256, `resource` i rotació de refresh, registre per CIMD (cal anar a buscar URL externes, amb protecció contra SSRF) i, potser, DCR. Tot això amb codi propi o amb `@better-auth/mcp`.

- **Clients:** tots, inclòs claude.ai sense beta. És l'experiència "enganxa la URL i inicia sessió".
- **Seguretat:** tokens de curta durada i rotats, lligats a l'audiència `https://whitespring.app/mcp`, i cap secret copiat a mà. A canvi, molta més superfície: pàgines de consentiment, *open redirect*, SSRF del CIMD, *mix-up* (RFC 9207), atacs de suplantació amb redireccions `localhost` (2025-11-25 §Localhost Redirect URI Risks) i rotació de refresh. Els agents sense persona (`kind='agent'`, només token) no poden fer un flux interactiu. Continuarien necessitant tokens estàtics o un `client_credentials` que l'especificació MCP no defineix al nucli.
- **Esforç:** alt (setmanes), i una gran part és crítica per a la seguretat. Amb `@better-auth/mcp` l'esforç baixa, però llavors s'incompleix la decisió "sense plugins" i hi ha dues taules de tokens.

### (C) Bearer ara, OAuth després sobre la mateixa taula

Es fa (A) a la v0.4.0, però s'hi deixen les costures perquè l'OAuth hi encaixi més endavant sense canviar cap client existent:

- Una sola via de resolució (`requireActor`). Un futur token d'accés OAuth seria una fila més d'`api_tokens` (o d'una taula germana amb FK al mateix propietari) amb `kind` (`static`/`oauth`), `client_id`, `audience` i caducitat curta. El mateix `revoked_at`, la mateixa auditoria (`audit_events.token_id`) i el mateix `loadActor`.
- El 401 ja segueix RFC 6750. Quan hi hagi AS, només cal afegir-hi `resource_metadata` i publicar el PRM.
- L'OAuth s'activa quan un client sense capçaleres estàtiques es torna imprescindible (claude.ai sense beta). L'AS el decidiria un tiquet propi amb la pregunta "codi propi vs `@better-auth/mcp`".

## Comportament 401 / `WWW-Authenticate`

### Què espera l'especificació

- 2025-06-18: el 401 MUST portar `WWW-Authenticate` amb `resource_metadata`. A partir de la 2025-11-25 n'hi ha prou amb el *well-known*, però la capçalera continua sent el camí preferent.
- El PRM MUST tenir `authorization_servers` amb un AS com a mínim. **Per tant, sense AS no es pot publicar un PRM vàlid.**
- Els clients que reben un 401 **sense** `resource_metadata` proven `/.well-known/oauth-protected-resource/mcp` i després `/.well-known/oauth-protected-resource`. Si no hi ha res, *"Abort or use pre-configured values"* (diagrama de 2025-11-25).

### Què ha de retornar Whitespring a la v0.4.0 (opció A/C)

| Cas | Resposta |
|---|---|
| Cap `Authorization` | `401` + `WWW-Authenticate: Bearer realm="whitespring"` (RFC 6750 §3.1: sense `error` quan no hi ha cap credencial). Cos JSON-RPC o d'error amb `data.code: "unauthenticated"` |
| `Bearer` mal format, desconegut, revocat, caducat o amb el propietari desactivat | `401` + `WWW-Authenticate: Bearer realm="whitespring", error="invalid_token", error_description="…"`. `data.code: "invalid_token"` (el mateix codi que avui) |
| Token `read` crida una eina que muta | Les eines d'escriptura no s'han d'anunciar a `tools/list` per a un token `read`. Si n'hi arriba una igualment, resultat d'eina amb `isError` i `data.code: "insufficient_scope"`, **no** un 403 HTTP. Motiu: amb tokens estàtics no hi ha *step-up* possible, i el 403 de l'especificació (SHOULD) convida el client a reautoritzar per OAuth. Com reacciona cada client a un 403 dins d'una sessió: **UNVERIFIED** |
| Sessió de navegador (cookie) sense `Bearer` | `401` com el primer cas. `/mcp` no accepta cookies (evita CSRF des del navegador) |
| `/.well-known/oauth-protected-resource*` | `404` mentre no hi hagi AS. Un PRM sense `authorization_servers` seria invàlid |

- **Mai `resource_metadata` sense AS.** Amb aquesta capçalera, Codex i Claude Code intentarien un flux OAuth que no existeix. Si l'usuari no ha configurat cap capçalera, Codex intenta OAuth per defecte (`auth = "oauth"`): amb el 401 i el 404 al *well-known*, el client ha d'aturar-se i mostrar l'error. Missatge exacte que en surt: **UNVERIFIED**.
- Els valors de `WWW-Authenticate` es poden construir amb `buildWwwAuthenticateHeader` de l'SDK v2. Cal evitar-ne `verifyBearerToken` per la restricció d'`expiresAt`.
- Recordatori del MUST: el client envia el `Bearer` a **cada** petició. El servidor no pot lligar l'actor a la sessió MCP (`Mcp-Session-Id`) i saltar-se la validació a les peticions següents. Ha de resoldre `requireActor` cada vegada. Una revocació talla la petició següent, com a `/api/v1`.

## Comparació

| Criteri | (A) Bearer | (B) OAuth complet | (C) Bearer + costures |
|---|---|---|---|
| Codex | Sí (`bearer_token_env_var`) | Sí (`codex mcp login`) | Sí |
| Claude Code, Cursor, VS Code | Sí | Sí | Sí |
| claude.ai / Claude Desktop | Només amb la beta de capçaleres | Sí | Beta ara, sí quan hi hagi AS |
| Agents sense persona (`kind='agent'`) | Sí | Necessiten igualment tokens estàtics | Sí |
| Compliment de l'especificació | Cap MUST trencat; es desvia d'un SHOULD | Complet | Com (A), i complet quan arribi l'AS |
| Secret a la configuració del client | Sí (millor per variable o magatzem) | No; tokens curts i rotats | Com (A) fins que hi hagi AS |
| Audiència | Implícita: la instal·lació | `resource` explícit | Columna `audience` preparada |
| Revocació i auditoria | `api_tokens` actual | Taula nova si és plugin | Una sola taula |
| Dependència nova | Cap | AS propi o `@better-auth/mcp` (+ `oauth-provider`, `jwt`, `cimd`) | Cap ara |
| Esforç v0.4.0 | Baix | Alt | Baix |

## Recomanació per a la v0.4.0: (C)

1. **Fer servir `api_tokens` tal com és.** `/mcp` passa pel mateix `requireActor`: ni cookie ni via pròpia a la BD, l'actor es resol a cada petició i té els àmbits `read`/`write`. Un token `read` no veu les eines d'escriptura. Compleix C17 i "un token mai té més poder que el seu propietari" sense codi nou d'autorització.
2. **Cobreix l'objectiu del mapa.** Codex, que és el client objectiu, ho suporta de manera nativa amb `bearer_token_env_var`. Claude Code, Cursor i VS Code també, amb el token llegit de l'entorn o d'un magatzem de secrets. Per als agents interns, que són comptes només de token, l'OAuth interactiu no aporta res.
3. **És legal segons l'especificació.** L'autorització MCP és OPTIONAL i el flux OAuth és un SHOULD per a HTTP. Totes les regles d'ús del token que són MUST es compleixen: `Bearer` a cada petició, mai a la URL, 401 per a tokens invàlids, cap reenviament a tercers i només tokens emesos per a aquesta instal·lació.
4. **Deixa l'OAuth per a un tiquet posterior** (`FUTUR`, fora de la v0.4.0, d'acord amb l'"Out of scope" del mapa), que s'obre quan calgui claude.ai sense beta. Llavors cal decidir entre un AS propi i `@better-auth/mcp`, que trencaria "sense plugins". La resposta 401 ja estarà preparada i només caldrà afegir-hi `resource_metadata` i el PRM.
5. **Documentació d'usuari:** exemples per a Codex (`bearer_token_env_var = "WHITESPRING_TOKEN"`), Claude Code (`"Authorization": "Bearer ${WHITESPRING_TOKEN}"`), Cursor (`${env:…}`) i VS Code (`${input:…}` amb `password: true`). Mai el token en clar en un fitxer versionat. Recomanar un token d'agent per a cada client i una caducitat curta per als tokens personals.

**Punts oberts que no bloquegen:**
- Reacció de cada client a un 403 o a un error d'eina `insufficient_scope`: **UNVERIFIED**.
- Si la beta de capçaleres de claude.ai està disponible per a l'organització de Minerva: **UNVERIFIED**.
- Si ChatGPT accepta connectors amb token estàtic: **UNVERIFIED**.
