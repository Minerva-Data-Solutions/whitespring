# Recerca 03 — Inici de sessió de l'app de Mac

Tiquet: [03 — Inici de sessió i connexió amb la instal·lació](../decisions/03-inici-de-sessio.md). Data: 2026-12-04.
Codi llegit a la branca `feature/desktop-app` (sense modificar). Fonts primàries citades al costat de cada afirmació.

## Resum

- **El servidor OAuth que ja tenim serveix gairebé tal com és.** Un token OAuth és una fila normal d'`api_tokens`
  (`server/services/access/tokens.ts:51-56`) i `resolveToken` no mira cap audiència (`tokens.ts:139-156`): el token
  obtingut amb `resource=APP_URL/mcp` ja funciona a `GET /timer`, `POST /timer/start`, `POST /quick-items`,
  `GET /today` i `GET /assist/next-task`. El mateix MCP ho fa: reenvia cada eina a `/api/v1` amb el mateix Bearer
  (`server/mcp/server.ts:54,63`).
- **Dos obstacles reals:** (1) el `client_id` ha de ser un document CIMD en una URL HTTPS que el servidor va a buscar
  per xarxa (`oauth.ts:69-112`), i (2) `redirectAllowed` només accepta `https:` o loopback `http:` (`oauth.ts:123`), de
  manera que `ASWebAuthenticationSession` amb un esquema propi no és possible avui.
- **Recomanació:** OAuth amb PKCE i `ASWebAuthenticationSession` amb esquema privat (`app.whitespring.desktop:`), un
  **client integrat a cada instal·lació** (document servit per la mateixa instal·lació i resolt sense anar a la
  xarxa), i `resource` ampliat a `APP_URL/api/v1`. Quatre canvis petits al servidor (secció 7). El token personal
  enganxat queda com a pla B sense canvis, no com a camí principal.
- **«Client OAuth = assistent»** no afecta la primera versió (temporitzador, llista ràpida, què toca, avui): cap
  d'aquestes rutes porta `approval` ni `personOnly`. No cal un tipus de client nou ara.

## 1. Pot l'app fer servir el servidor OAuth tal com és?

Recorregut exacte avui (amb `MCP_OAUTH=on`, actiu a producció segons el mapa):

1. **Adreça.** La persona escriu `whitespring.minerva-ds.com`; l'app la normalitza a `https://…` (sense camí).
2. **Descobriment.** `GET /.well-known/oauth-authorization-server` (RFC 8414) → `authorization_endpoint`,
   `token_endpoint`, `revocation_endpoint`, `code_challenge_methods_supported: ["S256"]`,
   `client_id_metadata_document_supported: true` (`oauth.ts:45-61`, servit a `server/middleware/well-known.ts:12`).
   Amb OAuth apagat respon 404 (`well-known.ts:14`): l'app sap que ha d'explicar-ho o oferir el pla B. L'app ha de
   comprovar que `issuer` és exactament l'origen que ha escrit la persona (RFC 8414 §3.3).
3. **Autorització.** L'app genera `code_verifier`, `state` i obre
   `/oauth/authorize?response_type=code&client_id=…&redirect_uri=…&code_challenge=…&code_challenge_method=S256&resource=<APP_URL>/mcp&scope=read%20write&state=…`.
   Validació a `validateAuthorize` (`oauth.ts:143-160`): client vàlid, redirecció registrada, PKCE S256 obligatori
   (línia 150), `resource` exacte (línia 151), abasts `read`/`write`. Després, pàgina de consentiment amb sessió de
   navegador (`server/routes/oauth/authorize.get.ts:11`, `app/pages/oauth/consent.vue`): si la persona ja té sessió
   al navegador, és un sol clic; si no, inicia sessió primer.
4. **Retorn.** `consent` crea o reutilitza el *grant* i torna a `redirect_uri` amb `code`, `state` i `iss`
   (`oauth.ts:170-188`, RFC 9207). L'app ha de comprovar `state` i que `iss` = l'emissor descobert (defensa de
   *mix-up*; important perquè l'app parla amb instal·lacions diferents).
5. **Token.** `POST /oauth/token` (form) amb `grant_type=authorization_code`, `code`, `code_verifier`,
   `redirect_uri`, `client_id` (`oauth.ts:224-245`). Resposta: `access_token` (`ws_…`, **1 h**, `ACCESS_TTL_MS`,
   línia 19), `refresh_token` (**30 dies**, `REFRESH_TTL_MS`, línia 20), `scope`.
6. **Ús.** `Authorization: Bearer ws_…` a `/api/v1`. `defineApi` → `requireActor` → `actorFromBearer`
   (`server/utils/handler.ts:31`, `actor.ts:94-98`): l'actor és la persona (`kind: 'person'`) amb `oauth` marcat.
   `startTimer`/`stopTimer`/`switchTimer` (`server/contracts/routes.ts:771-773`) no porten `approval` ni
   `personOnly`; el `requirePerson` del servei passa perquè `kind` és `person`. `createQuickItem` (línia 344),
   `today` (784) i `nextTask` (270) tampoc. Abast `read` = només GET (`authorize.ts:19`): l'app ha de demanar `write`.
7. **Renovació.** `grant_type=refresh_token` rota el refresh a cada ús i en dona un de nou amb 30 dies més
   (`oauth.ts:246-265`, `197`): és una finestra lliscant; sense obrir l'app 30 dies, cal tornar a entrar.
   **Risc per a un portàtil:** reutilitzar un refresh ja rotat revoca tot el grant (`oauth.ts:253-256`). Si el
   servidor rota però la resposta es perd (Wi-Fi que cau, repòs), el reintent amb el refresh vell desconnecta l'app.
   Mitigació a l'app: un sol refresc en curs, fet per un sol procés (no pas per un futur widget), i refrescar abans
   que caduqui quan hi ha xarxa. Un període de gràcia al servidor seria un canvi a part (no proposat ara).

**Redireccions.** `redirectAllowed` (`oauth.ts:118-130`): coincidència exacta amb una URI declarada al CIMD, excepte
loopback (`http://127.0.0.1`, `localhost`, `[::1]`) a qualsevol port (OAuth 2.1 draft-17 §2.3.1; RFC 8252 §7.3
«MUST allow any port»). Un esquema propi (`app.whitespring.desktop:/oauth/callback`) **es rebutja** a la línia 123.

- *Loopback* (sense canvis): l'app obre el navegador per defecte amb `NSWorkspace` i escolta a `127.0.0.1:<port>`.
  Funciona avui, però la pestanya queda oberta («ja pots tancar aquesta finestra») i
  `ASWebAuthenticationSession` no hi serveix: només sap capturar un esquema propi o una URL `https` (classe
  `ASWebAuthenticationSession.Callback`, `customScheme(_:)` i `https(host:path:)`, macOS 14.4+, documentació
  d'Apple). RFC 8252 §8.3 recomana `127.0.0.1` en lloc de `localhost`.
- *Esquema privat* (canvi petit): RFC 8252 §7.1 i OAuth 2.1 draft-17 §8.4.3 el permeten si és un domini invers amb
  punt (un esquema sense punt «SHOULD be rejected», RFC 8252 §8.4). Amb `ASWebAuthenticationSession` el sistema
  mostra a la persona amb quin domini s'autentica, obre el navegador per defecte si el suporta (si no, Safari) i
  garanteix que «only the calling app's session receives the authentication callback» (documentació d'Apple de
  `ASWebAuthenticationSession`). El full es tanca sol. Que comparteixi la sessió amb Chrome o Firefox com a navegador
  per defecte: UNVERIFIED.
- *`https` reclamat* (RFC 8252 §7.2, el preferit): demanaria un domini associat únic (p. ex. whitespring.app) i el seu
  `apple-app-site-association` (requisit UNVERIFIED a la pàgina primària). Fa dependre cada instal·lació d'aquest
  domini: descartat.

## 2. El problema del CIMD

El draft CIMD (draft-ietf-oauth-client-id-metadata-document-03, 2026-11-02) demana que `client_id` sigui una URL
`https` amb camí (§3), que el document tingui el mateix `client_id` (§4) i que l'AS no segueixi redireccions (§6).
Avui `clientMetadata` el baixa amb `safeFetch` (5 s, 64 KB, sense redireccions, mai a adreces privades ni loopback:
`oauth.ts:69-84`, `server/services/net.ts:26-47`) i el desa 24 h.

| Opció | Dependència externa | Funciona a tota instal·lació | Què veu la persona al consentiment |
|---|---|---|---|
| **A. La instal·lació serveix el document del client oficial** (p. ex. `APP_URL/oauth/clients/mac`) | Cap | Sí, també sense sortida a internet | `clientHost` = la seva pròpia adreça (`request.get.ts:13`): «Whitespring per a Mac, de whitespring.minerva-ds.com» |
| B. whitespring.app el serveix | whitespring.app ha d'estar en línia (cau 24 h) i la instal·lació hi ha de poder sortir | No, si hi ha tallafocs de sortida | `whitespring.app`: marca reconeixible |
| C. URL pública de GitHub | GitHub; el repositori és **privat** (caldria un repo o Pages públic) | Igual que B | `raw.githubusercontent.com` o `*.github.io`: confiança feble, qualsevol hi pot publicar |

- A compleix «l'app funciona sense serveis externs» (AGENTS.md, invariants) i no afegeix cap sortida de xarxa. B i C
  converteixen un domini extern en un actiu de seguretat de *totes* les instal·lacions: qui el controli pot canviar
  les `redirect_uris` del client oficial a tot arreu (CIMD §10.2, §10.5).
- **Canvi mínim per a A:** no n'hi ha prou de servir el JSON; si el servidor el baixés de si mateix per xarxa, `safeFetch`
  fallaria quan `APP_URL` resol a una IP privada (Dokploy, xarxa interna, `localhost` en desenvolupament, on a més
  no és `https`). Per tant: un client integrat que `clientMetadata` resol **en memòria** quan
  `clientId === ${issuer()}/oauth/clients/mac`, abans de `validClientIdUrl` i del `fetcher` (`oauth.ts:98-104`),
  i la mateixa constant servida a `GET /oauth/clients/mac` perquè sigui inspeccionable i conforme al draft. El draft
  deixa a l'AS les seves pròpies polítiques i llistes de confiança (§10.8, §10.10). La URL és diferent a cada
  instal·lació; l'app la construeix a partir de l'emissor descobert. No és igual a l'emissor (§10.1).
- Contingut proposat: `client_id`, `client_name: "Whitespring per a Mac"`,
  `redirect_uris: ["app.whitespring.desktop:/oauth/callback", "http://127.0.0.1/oauth/callback"]`,
  `token_endpoint_auth_method: "none"`, `grant_types: ["authorization_code","refresh_token"]`,
  `response_types: ["code"]`.
- Límit inherent a qualsevol opció: un client natiu públic es pot suplantar (qualsevol programa local pot fer servir
  el mateix `client_id`). RFC 8252 §8.6: l'AS no ha d'aprovar sense interacció. La pàgina de consentiment ja ho fa
  sempre, i ja avisa del retorn local (`ca.json`, `oauth.loopback`). Cal un text equivalent per a l'esquema privat.

## 3. `resource` = `/mcp`

- Avui no és un problema funcional: l'audiència no es comprova en fer servir el token (`tokens.ts:139-156`,
  `handler.ts:31-33`). Però és semànticament fals (RFC 8707: el `resource` diu on s'usarà el token) i el draft
  OAuth 2.1 §3.2.3 diu que el refresh token queda lligat als servidors de recursos consentits. Si algun dia
  s'imposa l'audiència a `/mcp`, l'app deixaria de funcionar.
- **Canvi mínim i net:** acceptar dos recursos, `APP_URL/mcp` i `APP_URL/api/v1`.
  - `oauth.ts:28`: `resourceUrl()` → `resourceUrls()` (llista) més el `/mcp` per defecte on ja s'anuncia.
  - `oauth.ts:151`: `!resourceUrls().includes(q.resource)`; `validateAuthorize` retorna el `resource` triat.
  - `oauth.ts:184`: desar `req.resource` a `oauth_codes.resource` (la columna ja existeix,
    `server/database/schema/agents.ts:182`; cap migració).
  - `oauth.ts:226`: comparar amb `c.resource` del codi, no amb la constant; `oauth.ts:248`: acceptar qualsevol dels
    dos (o desar-lo al grant, si es vol estricte: aleshores sí, una columna i una migració; no cal ara).
  - `well-known.ts:11`: servir també `/.well-known/oauth-protected-resource/api/v1` (RFC 9728 §3.1) amb
    `resource: APP_URL/api/v1`.
  - Sense imposar l'audiència en l'ús (seria un canvi més gran i trencaria el reenviament de l'MCP a `/api/v1`).

## 4. «Client OAuth = assistent»

`actsAsAssistant` (`actor.ts:104`) val `true` per a qualsevol token OAuth. Conseqüències (`authorize.ts:14-30`):

- **`403 approval_required`** a les rutes amb `approval` (es proposen i la persona les confirma a la web). Classes a
  `routes.ts`: `publish` (15 rutes: portal, publicar actualitzacions i versions, comentaris i sol·licituds de client,
  canviar nom o àrea d'un projecte, fites compartides), `finance` (24: pressupostos, tarifes, costos, tancaments de
  mes, projectes plantejats, crear projecte amb import, plantilles), `accounting` (10: emetre, enviar i cobrar
  factures, decidir pressupostos, enllaços públics), `automation` (3: crear, editar i activar regles).
- **`403 assistant_not_allowed`** a les rutes `personOnly`: aprovar, editar o rebutjar propostes, `PATCH
  /me/preferences`, tancar o arrossegar objectius (`/goals/{id}/close|carry`), acceptar o rebutjar suggeriments de
  descripció, arxivar fils, revisar despeses, configuració de comptabilitat, l'assistent intern.
- **`403 token_not_allowed`** a les rutes `auth: 'session'` (com per a qualsevol token): tokens, persones,
  configuració, calendari, dispositius de push (`Actor.sessionId` només existeix amb sessió).
- Les despeses que crea un assistent neixen «per revisar» (`docs/permissions.md:440-442`). `confirm: 'destructive'`
  només afecta l'assistent intern (`server/services/assistant/hold.ts:22`), no els clients OAuth.

**Per a la primera versió no importa:** temporitzador, llista ràpida (inclòs esborrar, completar, moure i convertir en
tasca, `routes.ts:343-350`), `today` i `next-task` no porten cap d'aquestes marques. Sí que afectaria funcions
futures com tancar objectius o canviar preferències des del Mac.

**Tipus de client propi?** No ara. Fer que l'app no sigui «assistent» (p. ex. una marca `firstParty` al grant que posi
`actsAsAssistant` a `false`) li donaria tot el poder d'una sessió: un token robat del Mac podria publicar al client o
tocar imports sense confirmació. Avui no hi guanyem res. Es pot reobrir quan l'app necessiti una ruta `personOnly`;
aleshores, millor treure-la de la llista cas per cas que no pas fer el client privilegiat. Cosmètic: l'app sortirà a
Configuració → API → «Assistents connectats» i el consentiment parla d'assistents (`oauth.outward`); es pot ajustar
el text quan el client és l'integrat.

## 5. Alternativa: token personal enganxat

El crea la persona a Configuració → Accés per API (`POST /me/tokens`, `auth: 'session'`, `routes.ts:376`), l'enganxa
a l'app i l'app el desa.

- **A favor:** zero canvis al servidor; funciona amb `MCP_OAUTH` apagat; no depèn del navegador.
- **Seguretat, en contra:** dura 1–365 dies (90 per defecte, `tokens.ts:16-23`) i no rota; passa pel porta-retalls
  (gestors d'historial del porta-retalls); amb abast `write` actua com la persona **sense** la xarxa de l'assistent
  (`authorize.ts:23-29`: els tokens personals no passen per propostes), o sigui, amb més poder que OAuth.
- **Revocació, en contra:** l'app no el pot revocar ella mateixa (`DELETE /me/tokens/{id}` és `auth: 'session'`,
  `routes.ts:379`): tancar sessió a l'app només l'esborra del Mac; la persona l'ha de revocar a la web.
- **UX, en contra:** sis passos (obrir la web, Configuració, crear, triar abast i caducitat, copiar, enganxar) i
  repetir-ho quan caduca, sense avís previ.

Conclusió: pla B per a instal·lacions amb OAuth apagat (l'app ho detecta pel 404 del pas 2), no camí principal.

## 6. Clauer, tancar sessió i revocació

- **Desar** el refresh token (i l'access token, o només en memòria) com a `kSecClassGenericPassword`, servei
  `app.whitespring.desktop`, compte = emissor de la instal·lació. Amb `kSecUseDataProtectionKeychain = true` (Apple
  el recomana «for all keychain operations», macOS 10.15+) i `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`
  (accessible en segon pla després del primer desbloqueig, no migra a un altre dispositiu ni via còpia; documentació
  d'Apple). Sense `kSecAttrSynchronizable` (cap còpia a iCloud). Desar també l'emissor i el `client_id` amb què es va
  obtenir, per refrescar contra el mateix.
- **Tancar sessió a l'app:** `POST /oauth/revoke` amb el refresh token i el `client_id` (RFC 7009) revoca **tot el
  grant**: el grant, els access tokens i els refresh tokens (`oauth.ts:202-209`, `270-282`); respon sempre 200.
  Després, esborrar l'element del Clauer.
- **Des del servidor:** la persona el desconnecta a Configuració → API (`DELETE /me/oauth-grants/{id}`,
  `routes.ts:378`); desactivar la persona revoca els seus tokens (`revokeAllTokens`, `tokens.ts:133-136`) i
  `liveGrant` refusa una persona inactiva (`oauth.ts:216-217`); apagar `MCP_OAUTH` mata tots els tokens OAuth a la
  petició següent (`tokens.ts:146`). L'app rep `401 invalid_token` o `invalid_grant` i torna a la pantalla d'entrada.
- Hi ha límit per token (600 lectures i 120 escriptures per minut per defecte, `rate-limit.ts:20`); cada access token
  és una fila nova, de manera que el comptador es reinicia a cada renovació. Rellevant per al tiquet 04.

## 7. Recomanació

**Recorregut:** adreça → descobriment RFC 8414 → `ASWebAuthenticationSession` amb
`Callback.customScheme("app.whitespring.desktop")` (macOS 14.4+; amb l'inicialitzador antic `callbackURLScheme`, ja
desaconsellat, a partir de 10.15) → consentiment amb abast `write` → token → Clauer. Sense OAuth a la instal·lació:
missatge clar i token personal com a pla B.

**Canvis mínims al servidor** (tots dins de `MCP_OAUTH=on`; cap migració):

1. **Client integrat** — `server/services/oauth.ts`: constant `desktopClient()` amb el document de la secció 2 i
   `clientId = ${issuer()}/oauth/clients/mac`; `clientMetadata()` (línia 98) la retorna sense xarxa quan el
   `client_id` coincideix. Ruta nova `server/routes/oauth/clients/mac.get.ts` que serveix el mateix JSON
   (`Cache-Control: public`).
2. **Esquema privat a `redirectAllowed`** (`oauth.ts:118-130`): acceptar una URI no `https` ni loopback només si és
   **exactament** una de les declarades i l'esquema té un punt (RFC 8252 §7.1, §8.4). `isLoopback` no canvia. Ajustar
   el que en depèn: `redirectHost` de `validateAuthorize` (línia 158, avui `new URL(...).host` és buit per a
   `app.whitespring.desktop:/…`), el SQL de `listGrants` (línia 290, la regex `^[a-z]+://` no hi encaixa) i un text
   de consentiment per a «l'app de Mac d'aquest ordinador» al costat d'`oauth.loopback`.
3. **Segon recurs `APP_URL/api/v1`** — com a la secció 3 (`oauth.ts:28,151,184,226,248`,
   `well-known.ts:11`). L'app envia `resource=APP_URL/api/v1`.
4. **Documentació** — `docs/permissions.md` (secció OAuth: client integrat, esquema privat, segon recurs) i
   `docs/deployment.md` (*Optional OAuth for MCP clients*: el Mac també necessita `MCP_OAUTH=on`), més proves a
   `tests/` del client integrat, de l'esquema amb i sense punt i del segon recurs.

**No canviar:** el tracte d'assistent (secció 4), les durades (1 h / 30 dies) i el tractament de reutilització del
refresh. **A decidir pel propietari:** si n'hi ha prou que el Mac depengui de `MCP_OAUTH=on` o si cal separar
l'interruptor (p. ex. `OAUTH_CLIENTS=mac|all`) per a operadors que vulguin l'app però no clients MCP de tercers.
Fora d'aquest tiquet: una finestra web dins l'app tindria la seva pròpia sessió de navegador; el Bearer no en crea
cap.
