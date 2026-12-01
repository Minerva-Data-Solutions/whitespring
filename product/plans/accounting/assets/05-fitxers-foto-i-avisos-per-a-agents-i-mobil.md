# 05 — Fitxers, foto i avisos per a agents i mòbil

> Recerca per al pla `accounting`, tiquet 05. Data: 2026-12-01. Fonts primàries: l'especificació MCP 2025-11-25 (la que el SDK instal·lat declara com a `LATEST_PROTOCOL_VERSION`), la documentació de Claude per a qui construeix connectors, la referència de l'Apps SDK i de l'API d'OpenAI, MDN, WebKit, Apple, W3C, els RFC 8291/8292, el registre d'npm i el codi del repositori (citat com a `fitxer:línia`). El que no s'ha pogut comprovar contra una font primària porta **UNVERIFIED**; sobretot, el que fa cada client MCP concret amb els adjunts al mòbil. No s'ha provat res en dispositius reals. La guia de *Structured Outputs* d'OpenAI i la referència de la CLI de Codex són més llargues del que s'ha pogut llegir (només els primers 100.000 caràcters). L'article de web.dev sobre el protocol Web Push descriu l'esborrany antic (`aesgcm`); per al format vigent manen els RFC.
>
> **Correcció a una premissa del tiquet:** `nuxt.config.ts` fixa `Permissions-Policy`, `Referrer-Policy`, `X-Frame-Options` i `nosniff`, però **no** una CSP per a l'aplicació (`nuxt.config.ts:36-41`). Només hi ha CSP a les baixades de fitxers (`server/utils/handler.ts:80`) i a `/api/docs` (`server/routes/api/docs.get.ts:39`).

## Resum

- **MCP no té entrada binària.** Els arguments d'una eina són JSON (`inputSchema`); imatges, àudio, `resource_link` i recursos incrustats només existeixen en el **resultat**. Els recursos van de servidor a client. L'elicitació en mode formulari només admet tipus primitius; el mode URL (nou a 2025-11-25) serveix per enviar la persona a una pàgina del servidor.
- **Un connector personalitzat de Claude no rep fitxers.** Claude té una extensió experimental (`io.modelcontextprotocol/files`, beta) que envia els bytes fora de la crida, però només per a connectors del directori amb *hosts* aprovats per Anthropic i una URL única. L'ajuda de Claude ho diu sense matisos: amb connectors personalitzats «Claude can't use file transfers». Whitespring (una instal·lació per empresa, cadascuna amb la seva URL) hi queda fora avui.
- **ChatGPT sí que pot passar fitxers**, amb una extensió pròpia (`_meta["openai/fileParams"]`): l'eina rep `{ download_url, file_id }` i el servidor baixa el fitxer. No és MCP estàndard.
- **El camí que funciona avui amb qualsevol client:** l'agent extern llegeix el tiquet amb la seva visió, crida `createExpense` amb camps estructurats i sense adjunt, i Whitespring li torna un **enllaç de pujada d'un sol ús** que la persona obre al telèfon per afegir-hi la foto.
- **«Foto → despesa amb comprovant» en un sol pas només és possible a l'assistent intern**, perquè allà Whitespring és el client i els bytes viatgen per la seva API. Cal obrir `ChatMessage` a parts de contingut (`image_url` amb una URL `data:`), una ruta de pujada i un botó al xat. `camera=()` no s'ha de tocar per a `<input type="file" capture>` (inferència de dues fonts, sense prova en dispositiu).
- **Baixar el PDF:** el mínim és un enllaç autenticat (la sessió del telèfon). Un enllaç signat amb caducitat reutilitza `newToken()`/`hashToken()` i el patró del feed ICS, però és una URL preautenticada que passa pel model: decisió del propietari.
- **Web Push és viable sense dependències de pagament**, però `web-push` 4.0.0 és **MPL-2.0** (fora de les llicències admeses al bundle). Hi ha alternatives MIT/ISC o una implementació pròpia amb `node:crypto`. A l'iPhone només funciona amb l'app afegida a la pantalla d'inici (iOS 16.4+).
- **Correu amb adjunt:** `email_outbox` ha de desar una referència al fitxer i el worker l'ha de llegir del disc (`attachments: [{ path }]` de nodemailer). Sense SMTP no s'encua res, i la UI ho ha de dir.

## 1. Pujar un fitxer a través de MCP

### Què diu l'especificació

- **Entrada d'una eina:** `inputSchema` és un JSON Schema i `tools/call` porta `arguments` en JSON. L'especificació no defineix cap tipus de fitxer d'entrada ni cap límit de mida ([tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)). Un fitxer com a argument només pot ser una cadena base64 que algú ha d'omplir.
- **Resultat d'una eina:** `text`, `image` (base64 + `mimeType`), `audio`, `resource_link` (una URI que el client pot llegir) i `resource` incrustat (`text` o `blob` en base64). Tot això va de servidor a client (mateixa font).
- **Recursos:** `resources/list`, `resources/read`, plantilles i subscripcions. No hi ha cap operació perquè el client pugi un recurs ([resources](https://modelcontextprotocol.io/specification/2025-11-25/server/resources)).
- **Elicitació, mode formulari:** «flat objects with primitive properties only» (cadena, nombre, booleà, enumeració). Cap camp de fitxer ([elicitation](https://modelcontextprotocol.io/specification/2025-11-25/client/elicitation)).
- **Elicitació, mode URL** (nou a 2025-11-25, «may change»): el servidor demana al client que obri una URL «for out-of-band interactions that must not pass through the MCP client». El client ha d'ensenyar la URL sencera i demanar consentiment. El servidor ha de comprovar qui obre la pàgina i **no** pot donar «a URL which is pre-authenticated to access a protected resource» (mateixa font). Encaixa amb una pàgina de pujada, però demana que el client declari `elicitation.url` i que el servidor mantingui estat.
- **Seguretat (MUST del servidor):** validar totes les entrades, controlar l'accés, limitar la freqüència i sanejar les sortides ([tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)).

### Què fan els clients

- **Claude (claude.ai, Desktop, mòbil, Cowork, Claude Code).** Admet eines, *prompts*, recursos, resultats de text i d'imatge, i recursos de text i binaris. No admet subscripcions ni *sampling*. Límits: ~150.000 caràcters per resultat i 240 s per crida a claude.ai i Desktop ([Build an MCP server for Claude](https://claude.com/docs/connectors/building)). Les connexions surten del núvol d'Anthropic «across every Claude client, including claude.ai, Claude Desktop, Cowork, and the mobile apps» ([ajuda](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)).
- **Transferència de fitxers de Claude (beta).** Extensió experimental `io.modelcontextprotocol/files`: l'eina marca un argument amb `x-mcp-file`; Claude la crida primer només amb nom, tipus, mida i *digest*; el servidor respon `resultType: "upload_required"` amb una URL de destí; els servidors d'Anthropic hi fan un `PUT` amb el fitxer sencer; Claude torna a cridar l'eina amb `requestState`. Les baixades van al revés: el resultat porta un destí a `_meta` i Anthropic fa el `GET`. Límits: 10 fitxers per crida, 60 s per resposta, URL de fins a 8.192 bytes ([Support file uploads and downloads](https://claude.com/docs/connectors/building/files.md)).
  - Requisits que Whitespring **no** compleix: connector afegit des del directori (afegit per URL, «Claude sends it no files and removes any files from its tools' results. Your server receives no error»), una URL única per a tots els usuaris («If each customer enters their own URL… Claude doesn't transfer files») i *hosts* aprovats per correu per Anthropic (mateixa font).
  - L'ajuda ho confirma: «With custom connectors, Claude can't use file transfers» ([ajuda](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)).
  - L'extensió «is not part of the MCP specification and has not been proposed as a SEP» ([repositori](https://github.com/modelcontextprotocol/experimental-ext-file-uploads)). L'esborrany també preveu un camp `data` en base64 dins la crida, fins a un `maxInlineBytes` que anuncia el servidor ([esborrany](https://github.com/modelcontextprotocol/experimental-ext-file-uploads/blob/main/specification/draft/file-uploads.md)).
  - La documentació demana servir la revisió MCP 2026-07-28 i diu que les mostres s'han provat amb `@modelcontextprotocol/server` 2.4.0 i `createMcpHandler`, que és el que Whitespring té (`package.json:26`, `server/routes/mcp.ts:10`). El SDK instal·lat declara `LATEST_PROTOCOL_VERSION = "2025-11-25"`; què serveix exactament de la 2026-07-28: **UNVERIFIED**.
- **Pot el model copiar els bytes d'una foto adjunta a un argument base64?** L'única afirmació primària trobada és de la documentació de Claude: «A client without the extension can't reliably fill a file argument». Que Claude al mòbil no pugui escriure el base64 d'una imatge que només «veu»: **UNVERIFIED** (és el comportament esperat, no una frase documentada). Encara que pogués, un resultat o una crida de centenars de milers de caràcters xoca amb els límits de sobre.
- **ChatGPT.** L'eina declara els camps de fitxer a `_meta["openai/fileParams"]` i cada camp rep `{ download_url, file_id, mime_type?, file_name? }`; «ChatGPT always includes `download_url` and `file_id`». La URL és «temporary», sense durada documentada ([referència de l'Apps SDK](https://developers.openai.com/plugins/reference)). És una extensió d'OpenAI. Disponibilitat al mòbil, durada i *hosts* de `download_url`: **UNVERIFIED**.
- **Agents amb terminal** (Claude Code, scripts): no necessiten MCP per pujar; poden cridar les rutes multipart de `/api/v1` amb un token `ws_…` (`server/contracts/routes.ts:381`, `:424`).

### Què té Whitespring avui

- Les eines MCP surten dels contractes i exclouen les rutes `multipart` i `produces` (`server/mcp/tools.ts:27-30`). Cada crida es reenvia a la ruta HTTP amb JSON (`server/mcp/server.ts:52-56`). El servidor MCP és sense estat, un per petició (`server/routes/mcp.ts:10`).
- Emmagatzematge: disc privat, 50 MB, tipus per contingut (PDF, PNG, JPEG, GIF, WEBP, office/ZIP, text), macros rebutjades, ClamAV opcional i *fail-closed*, SHA-256 (`server/services/files.ts:15`, `:38-55`, `:102-169`). HEIC no hi és.
- `files.owner_type` només admet `deliverable_version` i `client_document` al tipus de Drizzle (`server/database/schema/portal.ts:88`). A la BD és un `text` sense `CHECK` (`server/database/migrations/0008_deliverables.sql:36`): afegir-hi tipus no toca dades.
- Quota i límit de pujades per hora només per a clients (`server/services/client-quota.ts:28-38`). Comprovació d'espai de disc abans d'escriure (`server/services/files.ts:86-95`).

### Opcions realistes

| Opció | Funciona amb | Cost | Riscos i controls |
|---|---|---|---|
| **A. Enllaç de pujada d'un sol ús** (l'eina crea la despesa i torna una URL; la persona hi puja la foto) | Qualsevol client, també el mòbil | Una taula, una ruta pública, una pàgina mínima | Token com a credencial d'escriptura: caducitat curta, un sol ús, un sol destí, mida i tipus limitats, `storeStream` (tipus, antivirus, disc), límit per IP, auditoria. Sense SSRF |
| **B. Argument base64 petit** (`{ name, dataBase64 }`, per exemple ≤ 1 MB) | Clients que tenen els bytes (scripts). No el xat de Claude | Baix | Cossos JSON grans, consum de tokens; cal el mateix `storeStream`. Poc útil: aquests clients ja tenen el multipart |
| **C. Extensió `io.modelcontextprotocol/files`** | Claude, només connectors del directori | Alt (dues crides, `requestState`, revisió 2026-07-28) | Inaccessible per a instal·lacions pròpies avui. Esborrany amb canvis incompatibles anunciats |
| **D. `openai/fileParams`** (el servidor baixa `download_url`) | ChatGPT | Mitjà | SSRF: `safeFetch` (`server/services/net.ts:79`), llista tancada de *hosts*, límit de mida en streaming. No estàndard |
| **E. `attachmentUrl` genèric** | Ningú al mòbil (la foto no té URL pública) | Baix | SSRF i fitxers d'origen desconegut. No recomanat |
| **F. Elicitació en mode URL** cap a la pàgina de A | Clients que declarin `elicitation.url` | Mitjà (estat al servidor) | És A amb consentiment explícit del client. Suport a Claude mòbil: **UNVERIFIED** |

La forma de A coincideix amb el destí de pujada de C («accept a whole file in one `PUT` or `POST` request»): si la ruta de A accepta un `PUT` amb el cos en cru a més del formulari, C s'hi pot afegir més endavant sense refer l'emmagatzematge.

## 2. Si els bytes no arriben: visió de l'agent i enllaç de pujada

1. L'agent extern llegeix la foto amb la seva visió i crida `createExpense` amb data, proveïdor, import (cadena decimal), moneda, impostos i categoria. El que no es llegeix queda absent, no a zero. La despesa neix amb `receipt: null` i un estat visible «sense comprovant».
2. La resposta (o una eina `createUploadLink` amb `{ target: { type: 'expense', id } }`) porta `uploadUrl` i `expiresAt`. L'agent ensenya l'enllaç i la persona l'obre al telèfon.
3. La pàgina `/u/<token>` té un sol `<input type="file" accept="image/*,application/pdf">`, sense cap dada de la despesa (qui té l'enllaç pot no ser la persona). En pujar, el fitxer queda lligat a la despesa.

**Disseny mínim, amb els patrons que ja hi ha:**

- **Token:** `newToken()` dona 256 bits en base64url i només se'n desa el SHA-256 (`server/services/tokens.ts:3-9`). És el que fan les invitacions (`server/services/invitations.ts:19-28`, d'un sol ús amb `usedAt`, `:86-90`), el restabliment de contrasenya (`server/database/schema/core.ts:138-146`, 1 h) i el feed ICS (`server/services/calendar.ts:69-77`, `:91-97`).
- **Taula `upload_links`:** `id`, `token_hash` únic, `owner_type`, `owner_id`, `created_by`, `token_id` (el token d'API o d'agent que l'ha demanat), `expires_at` (15–30 min), `used_at`, `revoked_at`.
- **Ruta pública** `server/routes/u/[token].put.ts` (i `.post.ts` per al formulari), com `server/routes/feeds/[file].get.ts:4-12`: `rateLimit(event, 'upload-link', …)` (`server/utils/rate-limit.ts:7`), token desconegut, caducat o usat → el mateix 404. Marca `used_at` amb un `UPDATE … WHERE used_at IS NULL` abans d'escriure i l'allibera si la pujada falla, com les invitacions.
- **Emmagatzematge:** `storeStream` amb un límit propi (10–15 MB) i només imatge o PDF; `assertDiskSpace`; `scan_unavailable` si l'antivirus és obligatori i no respon. Nou `owner_type` (`expense_receipt`).
- **Auditoria:** `audit_events` amb l'actor que va crear l'enllaç i `via: 'upload_link'`. No es desa la IP ni el nom del fitxer als logs.
- **Idempotència:** la creació de l'enllaç accepta `Idempotency-Key` (`server/services/idempotency.ts:10-25`); la pujada és d'un sol ús per construcció.
- **Qui pot obrir l'enllaç.** L'especificació MCP demana, per a les URL d'elicitació, verificar la identitat de qui l'obre. Dues variants:
  - *Només token* (INICIAL proposat): capacitat d'escriptura sobre un sol comprovant, sense lectura. Si algú altre el fa servir, el pitjor cas és una imatge equivocada en una despesa, visible i substituïble.
  - *Token + sessió*: més estricte, però al navegador intern de l'app de Claude la persona pot no tenir sessió (**UNVERIFIED**) i hauria d'entrar abans.
- **A la UI de Whitespring:** la mateixa despesa ofereix «Afegeix el comprovant» amb la pujada multipart normal; l'enllaç és només la drecera per a l'agent.

## 3. Enllaç per baixar el PDF generat

**Què hi ha:** les baixades demanen sessió o `Bearer` (`requireActor` a `server/utils/handler.ts:31`) i surten sempre com a adjunt, `Cache-Control: private, no-store` i CSP `sandbox` (`server/utils/handler.ts:73-83`). `Referrer-Policy: same-origin` ja és global (`nuxt.config.ts:38`). L'únic token en URL és el feed ICS (`server/routes/feeds/[file].get.ts:3`). Les rutes `produces` no són eines MCP (`server/mcp/tools.ts:29`).

| Opció | Com | A favor | En contra |
|---|---|---|---|
| **1. URL autenticada** | La resposta JSON de la factura porta `pdfUrl` (ruta de `/api/v1`) i `path` (pàgina de l'app, com `notifications.path`, `server/database/schema/core.ts:160-161`). L'agent ensenya l'enllaç | Cap superfície nova; «un UUID no és autorització» es manté; la URL no val res per al model ni per a tercers | Si el navegador del telèfon no té sessió, cal entrar abans (i tornar a la factura després) |
| **2. URL signada amb caducitat** | Taula `download_links` (`token_hash`, `file_id`, `created_by`, `expires_at`, `used_count`/`max_uses`, `revoked_at`); ruta `server/routes/d/[token].get.ts` amb `rateLimit` i `sendStoredFile` | Un toc i es baixa, sense sessió | És una URL preautenticada que passa pel client MCP i pel model (la documentació de Claude sobre destins: «Anyone who has the URL can use it until it expires, so make each URL work for one file») |
| **3. PDF incrustat en el resultat MCP** (`resource` amb `blob`) | — | Sense enllaços | ~150.000 caràcters de límit a Claude (≈110 KB de PDF), gasta context, i el mòbil no té on desar-lo. Suport de recursos incrustats a Claude: **UNVERIFIED** |

**Si es fa l'opció 2:** caducitat curta (15 min per defecte, màxim 24 h), un sol fitxer, pocs usos (el telèfon pot demanar la URL dues vegades), revocable, token mostrat una vegada i desat com a hash; capçaleres `X-Robots-Tag: noindex, nofollow` i `Referrer-Policy: no-referrer` a més de les de `sendStoredFile`; mateix 404 per a desconegut, caducat i revocat; auditoria de la creació i de cada baixada; mai el token als logs. Crear l'enllaç demana permís de finances sobre la factura. Si un agent el pot crear sol o cal una persona (`approval`): **PENDENT** del propietari, perquè és exposar un import fora de la sessió. Enviar el PDF **al client** és una altra cosa: acció cap enfora, amb `approval`.

## 4. Visió a l'assistent intern

**Què demana Chat Completions:**

- El `content` d'un missatge d'usuari pot ser una llista de parts. La d'imatge és `{ "type": "image_url", "image_url": { "url": …, "detail": … } }`, on `url` és «Either a URL of the image or the base64 encoded image data» i `detail` és `auto` (per defecte), `low`, `high` o `original`. També hi ha una part `file` (`file_data` en base64, `file_id`, `filename`) ([referència](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)).
- Tipus admesos: PNG, JPEG, WEBP i GIF no animat. Límits d'OpenAI: «Up to 512 MB total payload per request» i «Up to 1,500 images per request». Les imatges compten com a tokens (per mosaics o per *patches*, segons el model) ([Images and vision](https://developers.openai.com/api/docs/guides/images-vision)).
- **Structured Outputs amb imatge:** `response_format: json_schema` és un paràmetre de la mateixa crida que accepta parts d'imatge, però no s'ha trobat cap frase oficial que confirmi la combinació (a la part llegida de la guia tots els exemples són de text): **UNVERIFIED**. Cal una prova amb el model configurat.
- Altres proveïdors «compatibles amb OpenAI»: suport de visió i límits **UNVERIFIED**; cal un interruptor (`AI_VISION`) o tractar el rebuig com a «aquest model no llegeix imatges».

**Què cal canviar:**

- **`provider.ts`:** `ChatMessage` d'usuari té `content: string` (`server/services/assistant/provider.ts:10-13`). Cal `string | ContentPart[]`. La imatge ha d'anar com a URL `data:` perquè el proveïdor no pot llegir fitxers privats de Whitespring. Les estimacions de tokens fan `JSON.stringify(body).length / 4` (`provider.ts:94`, `:100`, `:122`): amb base64 dins el cos donarien xifres absurdes; les parts d'imatge s'han de comptar a part. `extract()` (`provider.ts:110-138`) serveix igual un cop el tipus admet parts.
- **Pujada:** ruta multipart nova (`POST /assistant/threads/{id}/attachments`) amb Busboy i `storeStream`, com `server/api/v1/deliverables/[id]/versions.post.ts:1-25`, límit de 10–15 MB i només imatges (PDF més endavant). Torna un `fileId` amb `owner_type` nou (`assistant_attachment`), privat de la persona com el fil.
- **Missatge:** `sendAssistantMessage` continua sent JSON i hi afegeix `attachments: [fileId]` al cos (`server/contracts/routes.ts:606`); la idempotència no canvia.
- **Bucle:** `history()` torna a enviar cada missatge a cada torn (`server/services/assistant/loop.ts:82`, `:187`). La imatge només s'ha d'enviar al torn en què s'adjunta; després, un text de substitució amb l'id del fitxer.
- **De la imatge a la despesa:** el patró de les transcripcions (una crida amb esquema tancat i res no s'aplica fins que la persona ho revisa, `server/services/assistant/transcripts.ts:1-5`) encaixa: `extract()` torna un esborrany amb camps anul·lables i la persona el confirma. `createExpense` accepta `receiptFileId` i el servei passa el fitxer a `expense_receipt`.
- **Avís de dades:** el text actual parla de «noms, imports, notes» (`i18n/locales/ca.json:1287`); ha de dir que les imatges adjuntes també s'envien al proveïdor. `store: false` ja s'envia a OpenAI (`provider.ts:41`).
- **UI:** el redactor és a `app/components/AssistantConversation.vue:268-276`. Cal un `<input type="file" accept="image/*" capture="environment">` i un altre sense `capture` per triar de la galeria.
- **`Permissions-Policy: camera=()`** (`nuxt.config.ts:40`): la directiva `camera` governa `MediaDevices.getUserMedia()` ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy/camera)). `capture` demana la càmera «from within a file upload control», en un element «entirely controlled by the user agent» ([HTML Media Capture](https://www.w3.org/TR/html-media-capture/)). Conclusió: no cal obrir `camera`. És una inferència; cap de les dues fonts ho diu amb aquestes paraules i no s'ha provat a iOS ni a Android: **UNVERIFIED**.
- **HEIC:** `detectType` no el reconeix (`server/services/files.ts:38-55`). Que iOS converteixi a JPEG quan l'`accept` és `image/*`: **UNVERIFIED**; cal provar-ho abans de decidir si s'afegeix.
- **Via Codex:** `codex exec` té `--image, -i path[,path...]` ([referència de la CLI](https://learn.chatgpt.com/docs/developer-commands?surface=cli)). Whitespring el crida amb `view_image = false`, sandbox de només lectura i el *prompt* per stdin (`server/services/assistant/codex.ts:41-48`, `:185`). Que `-i` funcioni a la versió fixada (0.172.0), amb `view_image = false` i amb el *prompt* per stdin: **UNVERIFIED**. Proposta: visió només per la via d'API al principi; per Codex, la UI diu que no està disponible.

## 5. Web Push

**Requisits, de punta a punta:**

- **Navegador:** cal un *service worker* actiu i `PushManager.subscribe()` en context segur (HTTPS). La subscripció porta un `endpoint` i les claus de xifratge. L'`endpoint` és una «capability URL» que «needs to be kept secret» ([MDN, Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API)). `userVisibleOnly: true` és obligatori a Chrome i Edge; `applicationServerKey` és la clau pública VAPID (ECDSA P-256); la crida ha de sortir d'un gest de la persona ([MDN, subscribe](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe)).
- **Servidor:** una petició HTTPS a l'`endpoint` amb la capçalera `Authorization: vapid t=<JWT>, k=<clau pública>`; JWT signat amb ES256, `aud` = origen del servei de push, `exp` a menys de 24 h ([RFC 8292](https://www.rfc-editor.org/rfc/rfc8292.html)). Cos xifrat amb `aes128gcm`: ECDH P-256, secret d'autenticació de 16 octets, HKDF amb SHA-256; el servei de push no pot llegir el contingut i només ha d'admetre 4.096 octets ([RFC 8291](https://www.rfc-editor.org/rfc/rfc8291.html)). Respostes: 201 acceptat; 404 i 410 = subscripció morta, s'esborra; 413; 429 amb `Retry-After` ([web.dev](https://web.dev/articles/push-notifications-web-push-protocol)).
- **iOS i iPadOS:** «Home Screen web apps in iOS 16.4 or later»; el manifest ha de tenir `display` `standalone` o `fullscreen`; permís només després d'un gest; no cal compte de desenvolupador d'Apple ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). «Safari doesn't support invisible push notifications… If you don't, Safari revokes the push notification permission»; càrrega màxima de 4 KB; el servidor ha de poder arribar a `https://*.push.apple.com` ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)).
- **Declarative Web Push** (provat a iOS/iPadOS 18.4): un JSON amb `"web_push": 8030`, `notification.title` i `navigate` que el navegador mostra sense executar el *service worker*; en un navegador que no l'entén, el tracta el `push` de sempre ([WebKit](https://webkit.org/blog/16535/meet-declarative-web-push/)). Si a l'iPhone encara cal la pantalla d'inici amb aquest format: **UNVERIFIED** (l'article no ho diu).
- **Android i escriptori:** la Push API és «Baseline: Widely available… since March 2023» (MDN). Que a Chrome d'Android no calgui instal·lar l'app: **UNVERIFIED** en aquesta recerca.

**Biblioteca** (registre d'npm, 2026-12-01):

| Paquet | Versió | Llicència | Notes |
|---|---|---|---|
| `web-push` | 4.0.0 (2026-11-06) | **MPL-2.0** | 4 dependències, Node ≥ 16, repositori actiu. Fora de les llicències admeses al bundle; caldria una excepció del propietari |
| `@pushforge/builder` | 2.0.5 (2026-04-23) | MIT | Sense dependències, Node ≥ 20 |
| `@block65/webcrypto-web-push` | 2.0.0 (2026-09-03) | MIT | 1 dependència, Node ≥ 22 |
| `web-push-browser` | 1.4.2 (2025-08-18) | ISC | Sense dependències |

Qualitat i manteniment de les tres alternatives: **UNVERIFIED** (només s'han mirat les metadades). Una implementació pròpia amb `node:crypto` (ECDH, HKDF, AES-128-GCM, ES256) és petita i segueix el costum del repositori (client propi de Chat Completions, de ClamAV i de Google Calendar).

**Què cal a Whitespring:**

- **Manifest:** avui no n'hi ha, ni *service worker* (`public/` només té `landing`). La marca és configurable sense fork, així que el manifest ha de ser una ruta del servidor que llegeix la configuració (nom, colors, icones de 192 i 512 px), no un fitxer estàtic. `<link rel="manifest">` a `app.head` (`nuxt.config.ts:21-23`).
- ***Service worker*:** `public/sw.js` amb `push` i `notificationclick` i prou. Sense `fetch` ni memòria cau: `/api/**` és `no-store` (`nuxt.config.ts:43`) i no s'han de desar pàgines privades en un dispositiu.
- **Claus VAPID** a l'entorn (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`), opcionals com l'SMTP: sense claus no hi ha push i la UI ho explica.
- **API:** `GET /me/push` (clau pública i dispositius), `POST /me/push-subscriptions`, `DELETE /me/push-subscriptions/{id}`; `personOnly`. Taula `push_subscriptions` (`user_id`, `endpoint` únic, `p256dh`, `auth`, etiqueta del dispositiu, `last_success_at`, `disabled_at`). L'`endpoint` es tracta com un secret: ni logs ni exportacions.
- **Enviament:** l'`endpoint` és una URL que dona el navegador i on el servidor fa un POST: ha de passar per `safeFetch` (`server/services/net.ts:79`). Una llista tancada de serveis de push a més a més és possible, però només s'ha verificat el domini d'Apple; la resta de *hosts*: **UNVERIFIED**.
- **Encaix amb `notify()`:** `notify()` insereix la notificació i encua el correu segons `notification_preferences.email` (`server/services/notifications.ts:41-57`, `server/database/schema/core.ts:172-177`). El push s'hi afegeix igual: columna `push` a les preferències, una fila a `push_outbox` dins la mateixa transacció i un worker amb reintents com el del correu (`server/plugins/outbox.ts:4-16`, `server/services/mail.ts:50-77`). La càrrega porta el que la notificació ja desa (el nom del recurs, mai contingut, `notifications.ts:1-3`) i el `path`.
- **Avís de renovació:** un `runSubscriptionRenewalNotices()` al planificador (`server/plugins/scheduler.ts:22-32`), amb `dedupeKey` (`renewal:<id>:<data>`) perquè diverses execucions no repeteixin l'avís (`core.ts:162-163`, `:168`), i un tipus nou a `TEAM_NOTIFICATION_KINDS` (`core.ts:150`).
- **Capçaleres:** no cal canviar `Permissions-Policy`. Si mai s'afegeix una CSP global, haurà de permetre `worker-src 'self'`, `manifest-src 'self'` i `connect-src 'self'`.

**L'opció de no fer push:** el mateix avís de renovació, per `notify()`, ja arriba a la safata de l'app i per correu si hi ha SMTP, i el correu ja fa sonar el telèfon. El cost és zero i no depèn d'instal·lar res a l'iPhone. Sense SMTP només queda la safata.

## 6. Adjunts al correu

- **Avui:** `enqueueMail` desa `to`, `subject`, `text` i `kind` (`server/services/mail.ts:27-38`); el worker envia només text (`mail.ts:61`) i la interfície `MailTransport` no té adjunts (`mail.ts:40`). `email_outbox.html` existeix i no es fa servir (`server/database/schema/core.ts:127`).
- **Què cal:** una referència, no els bytes. O una columna `attachments jsonb` (`[{ fileId, filename }]`) o una taula `email_outbox_attachments (outbox_id, file_id)` amb clau forana, que impedeix esborrar un fitxer amb un correu pendent. El worker resol `filePath(storageKey)` (`server/services/files.ts:20-23`) i passa `attachments: [{ filename, path, contentType }]`. Nodemailer llegeix els camins de disc en streaming: «stream the data incrementally rather than loading the entire file into memory» ([nodemailer](https://nodemailer.com/message/attachments)).
- **Regles:** el permís sobre el fitxer es comprova en encuar, no en enviar. Si el fitxer falta en un reintent, la fila falla amb un codi propi (`attachment_missing`) sense reintentar. Límit de mida propi (els servidors SMTP en tenen; xifres: **UNVERIFIED**). Enviar una factura al client és una acció cap enfora: `approval`.
- **Sense SMTP:** `enqueueMail` torna `false` i no encua res (`mail.ts:28`); el worker no arrenca (`server/plugins/outbox.ts:5`). La ruta ha de respondre `emailed: false`, com les invitacions (`server/services/invitations.ts:26-28`), i la UI ha d'oferir baixar el PDF i enviar-lo a mà. Mai un correu simulat.
- Versió: el repositori fixa `nodemailer` 10.2.1 (`package.json:32`); l'última al registre és 10.6.2 (MIT-0).

## Proposta per a Whitespring

Tot INICIAL, tret del que es marca PENDENT.

**(a) Foto d'un tiquet → despesa amb comprovant**

- *Assistent intern (un sol pas):* botó de càmera al xat → pujada multipart → `extract()` amb la imatge → esborrany que la persona confirma → `createExpense` amb `receiptFileId`. Només per la via d'API; depèn d'un model amb visió.
- *Agent extern (Claude amb el connector):* l'agent llegeix la foto, crida `createExpense` sense adjunt i rep `uploadUrl`; la persona obre l'enllaç i hi puja la foto (secció 2). La despesa mostra «sense comprovant» fins llavors.
- *No fer ara:* base64 com a argument, `attachmentUrl`, l'extensió `io.modelcontextprotocol/files` (C) i `openai/fileParams` (D). Deixar la ruta de pujada preparada per a `PUT` en cru, que és el que demanaria C.

**(b) Document de proposta → desat al client i convertit en pressupost o factura**

- El mateix patró: l'agent llegeix el document, crida `createQuote` amb les línies (ruta amb `approval: 'finance'`, la persona l'aprova) i el document original entra per l'enllaç de pujada, amb destí el client o el pressupost.
- A l'assistent intern, primer només imatges; el PDF com a part `file` de Chat Completions depèn del proveïdor (**UNVERIFIED**) i va després.
- Nous `owner_type`: `expense_receipt`, `client_file` (o el del pressupost) i `assistant_attachment`.

**(c) Enllaç per baixar el PDF al telèfon**

- Mínim: `pdfUrl` autenticat i `path` a la resposta de la factura; l'agent ensenya l'enllaç i el telèfon baixa amb la sessió.
- Opcional: enllaç signat (15 min, pocs usos, auditat). Qui el pot crear sense una persona: **PENDENT** del propietari.

**(d) Avisos push**

- Fase 1: tipus de notificació nous (renovació d'aquí a 3 dies, factura vençuda…) per `notify()` i el planificador: safata i correu, sense res nou.
- Fase 2, opcional i configurable: Web Push amb manifest generat, `public/sw.js` mínim, claus VAPID a l'entorn, `push_subscriptions`, `push_outbox` i una implementació pròpia o una biblioteca MIT. `web-push` (MPL-2.0) demanaria una excepció: **PENDENT**. A la UI, dir que a l'iPhone cal afegir l'app a la pantalla d'inici.

**Peça compartida:** tots quatre recorreguts passen per `server/services/files.ts`. Convé que les rutes de domini rebin sempre un `fileId` (o un destí d'enllaç) i que hi hagi una sola manera d'entrar bytes per cada canal: multipart amb sessió o token, enllaç d'un sol ús, i adjunt de l'assistent.

## Fonts

- MCP 2025-11-25: [tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools), [resources](https://modelcontextprotocol.io/specification/2025-11-25/server/resources), [elicitation](https://modelcontextprotocol.io/specification/2025-11-25/client/elicitation)
- Claude: [Build an MCP server for Claude](https://claude.com/docs/connectors/building), [Support file uploads and downloads](https://claude.com/docs/connectors/building/files.md), [Get started with custom connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp), [anunci del 2026-11-24](https://claude.com/resources/articles/skills-over-mcp-tasks-and-more)
- Extensió de fitxers: [repositori](https://github.com/modelcontextprotocol/experimental-ext-file-uploads), [esborrany](https://github.com/modelcontextprotocol/experimental-ext-file-uploads/blob/main/specification/draft/file-uploads.md)
- OpenAI: [referència de l'Apps SDK](https://developers.openai.com/plugins/reference), [Create chat completion](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create), [Images and vision](https://developers.openai.com/api/docs/guides/images-vision), [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [CLI de Codex](https://learn.chatgpt.com/docs/developer-commands?surface=cli)
- Web Push: [MDN Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API), [MDN PushManager.subscribe](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe), [WebKit, iOS 16.4](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), [WebKit, Declarative Web Push](https://webkit.org/blog/16535/meet-declarative-web-push/), [Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers), [RFC 8291](https://www.rfc-editor.org/rfc/rfc8291.html), [RFC 8292](https://www.rfc-editor.org/rfc/rfc8292.html), [web.dev](https://web.dev/articles/push-notifications-web-push-protocol)
- Càmera: [MDN Permissions-Policy: camera](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy/camera), [HTML Media Capture (W3C)](https://www.w3.org/TR/html-media-capture/)
- Correu: [nodemailer, attachments](https://nodemailer.com/message/attachments)
- Registre d'npm (2026-12-01): `web-push`, `@pushforge/builder`, `@block65/webcrypto-web-push`, `web-push-browser`, `nodemailer`, `@modelcontextprotocol/server`
- Codi: `server/mcp/tools.ts`, `server/mcp/server.ts`, `server/routes/mcp.ts`, `server/services/files.ts`, `server/utils/handler.ts`, `server/routes/feeds/[file].get.ts`, `server/services/tokens.ts`, `server/services/access/tokens.ts`, `server/services/calendar.ts`, `server/services/invitations.ts`, `server/services/idempotency.ts`, `server/services/assistant/provider.ts`, `server/services/assistant/loop.ts`, `server/services/assistant/codex.ts`, `server/services/notifications.ts`, `server/services/mail.ts`, `server/plugins/scheduler.ts`, `server/plugins/outbox.ts`, `server/database/schema/core.ts`, `server/database/schema/portal.ts`, `nuxt.config.ts`
