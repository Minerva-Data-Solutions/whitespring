# 01 · Webhooks signats sortints — recerca

Recerca feta el 2026-11-16 per al [tiquet 01](../decisions/01-webhooks-signats-sortints.md). Fonts primàries (especificacions, documentació oficial, codi font). Cada afirmació porta la font; el que no s'ha pogut comprovar va marcat **NO VERIFICAT**. Les decisions es prenen als tiquets 03–06.

## 1. Standard Webhooks

Especificació: <https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md> (repositori Apache-2.0: <https://github.com/standard-webhooks/standard-webhooks>).

**Capçaleres** (totes amb prefix `webhook-`) [spec]:

| Capçalera | Contingut |
|---|---|
| `webhook-id` | Identificador únic del missatge; el mateix en cada reintent. Clau d'idempotència per a qui rep. |
| `webhook-timestamp` | Enter, segons Unix. |
| `webhook-signature` | Llista de signatures separades per espais, cadascuna `vN,<base64>`. |

**Cadena signada:** `${webhook-id}.${webhook-timestamp}.${body}`, sobre els bytes exactes enviats; no re-serialitzar el JSON. L'id i la marca de temps no poden ser controlats per l'usuari ni contenir `.` [spec].

**Simètrica (`v1`):** HMAC-SHA256, resultat en base64, prefix `v1,`. Secret aleatori de 24 a 64 bytes, codificat en base64 i amb prefix `whsec_`; un secret per destinació [spec]. La clau HMAC són els bytes descodificats (es treu `whsec_` i es descodifica el base64) [Svix, verificació manual: <https://docs.svix.com/receiving/verifying-payloads/how-manual>; codi de referència JS: <https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/libraries/javascript/src/index.ts>].

**Asimètrica (`v1a`):** ed25519; secret `whsk_`, pública `whpk_`, en base64; signatura `v1a,<base64>`. L'especificació la prefereix quan és pràctica; qui rep ha de tenir una llista de claus públiques de confiança i no acceptar mai la clau que porta la petició [spec].

**Rotació:** diverses signatures a la mateixa capçalera (p. ex. `v1,<antiga> v1,<nova>`); qui rep accepta si en coincideix una [spec].

**Verificació i repeticions:** comparació en temps constant; comprovar que `webhook-timestamp` és dins d'una tolerància (l'especificació no en fixa el valor); desar els `webhook-id` vistos [spec]. La llibreria JS de referència fa servir **5 minuts** i rebutja tant marques massa velles com massa futures (`WEBHOOK_TOLERANCE_IN_SECONDS = 5 * 60`) [index.ts].

**Cos recomanat:** JSON amb `type` (jeràrquic, separat per punts, `[a-zA-Z0-9_]`), `timestamp` (ISO 8601) i `data`; idealment < ~20 KB, enllaçar recursos grans en lloc d'incrustar-los [spec].

**Lliurament** [spec]:
- Èxit = qualsevol `2xx`; la resta, inclosos temps esgotats i connexions tallades, és fallada.
- `3xx` = fallada (no seguir redireccions; cal actualitzar la URL). `410 Gone` = desactivar la destinació. `429`, `502`, `504` = frenar. Respectar `retry-after`.
- Reintents durant dies amb espera exponencial i *jitter*. Exemple: immediat, 5 s, 5 min, 30 min, 2 h, 5 h, 10 h, 14 h, 20 h, 24 h (~75 h en total).
- Temps d'espera per petició: 15–30 s.
- Fallada prolongada: avisar per un altre canal i plantejar desactivar.
- Ordre: l'especificació no en parla.
- SSRF: passar per un *proxy* que bloquegi IP internes (cita Smokescreen d'Stripe) i aïllar els *workers* en una subxarxa sense accés a serveis interns (OWASP API7:2023).

**Llibreries de referència:** Python, JS/TS, Java/Kotlin, Rust, Go, Ruby, PHP, C#, Elixir [repo]. Paquet npm `standardwebhooks` 1.1.1, llicència **MIT** (el repositori és Apache-2.0), ~13 KB desempaquetat, dependències `fast-sha256` (**Unlicense**, darrera publicació 2022) i `@stablelib/base64` (MIT) [`npm view standardwebhooks`, `npm view fast-sha256`, consultat 2026-11-16]. Unlicense és de domini públic; no és a la llista blanca d'AGENTS.md (MIT/BSD/Apache/ISC) → caldria decidir-ho si s'adopta la llibreria.

## 2. Stripe, GitHub i Svix (comparació)

| | Stripe | GitHub | Svix |
|---|---|---|---|
| Capçalera de signatura | `Stripe-Signature: t=…,v1=…[,v1=…]` | `X-Hub-Signature-256: sha256=<hex>` | `svix-signature` (o `webhook-signature`) `v1,<base64>` |
| Què se signa | `t.body` | només el cos | `id.timestamp.body` (= Standard Webhooks) |
| Codificació | HMAC-SHA256 hex | HMAC-SHA256 hex | HMAC-SHA256 base64 |
| Marca de temps / repeticions | `t` dins la signatura; tolerància per defecte 5 min a les llibreries; signatura i `t` nous a cada reintent | cap; recomana comprovar `X-GitHub-Delivery` únic | `svix-timestamp`; tolerància no fixada a la doc |
| Id per a idempotència | `id` de l'esdeveniment al cos | `X-GitHub-Delivery` (es manté en reenviar) | `svix-id` |
| Rotació | diversos `v1` durant fins a 7 dies | NO VERIFICAT | diverses signatures separades per espai |
| Reintents | fins a 3 dies amb espera exponencial (live) | **no** reenvia automàticament | immediat, 5 s, 5 min, 30 min, 2 h, 5 h, 10 h, 10 h |
| Temps de resposta | "ràpid" (sense xifra a la doc) | 10 s | 30 s |
| Redireccions | `3xx` = fallada | NO VERIFICAT | `3xx` = fallada |
| Desactivació | NO VERIFICAT (aquesta pàgina no ho diu) | — | després de 5 dies fallant; envia `EndpointDisabledEvent` |
| Mida màxima | NO VERIFICAT | 25 MB | NO VERIFICAT |
| Ordre | no garantit | NO VERIFICAT | NO VERIFICAT |

Fonts: Stripe <https://docs.stripe.com/webhooks> (format de capçalera, *signed_payload*, tolerància 5 min, "no utilitzar tolerància 0", rotació fins a 7 dies, reintents 3 dies, `3xx` fallada, ordre no garantit, duplicats possibles, *thin* vs *snapshot*). GitHub <https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries>, <https://docs.github.com/en/webhooks/webhook-events-and-payloads> (25 MB, capçaleres), <https://docs.github.com/en/webhooks/using-webhooks/handling-failed-webhook-deliveries> ("does not automatically redeliver"), <https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks> (10 s, `X-GitHub-Delivery`). Svix <https://docs.svix.com/retries>, <https://docs.svix.com/receiving/verifying-payloads/how-manual>.

Detalls útils:
- Stripe envia entrades de depuració no signades a la capçalera (`secret` amb el secret enfosquit, `destination`, `payload` amb un sufix del SHA-256 del cos) i exigeix que qui rep ignori les entrades desconegudes [Stripe]. Idea aprofitable: un sufix del hash del cos ajuda a diagnosticar cossos modificats, sense revelar res.
- Stripe recomana ara cossos *thin* per a integracions noves i "recupera l'objecte per API" [Stripe].
- Svix permet que qui rep aturi els reintents amb `webhook-delivery: abort-message` [Svix retries].

## 3. Què poden verificar els receptors habituals

**n8n (node Webhook)** — <https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/>
- Autenticació: Basic, Header auth (capçalera amb valor fix), JWT, n8n User Auth, cap. **No hi ha verificació HMAC integrada** (la doc no en parla).
- Opció *Raw Body* (cos cru) i llista blanca d'IP. Mida màxima 16 MB (`N8N_PAYLOAD_SIZE_MAX`).
- Resposta immediata per defecte ("Workflow got started").
- Per verificar HMAC dins del flux: node Crypto, acció *Hmac*, tipus SHA256, codificació BASE64 o HEX [<https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.crypto/>]. Cal muntar `id.timestamp.body` a mà i comparar (no en temps constant). Factible però laboriós.

**Zapier (Webhooks by Zapier)** — <https://help.zapier.com/hc/en-us/articles/8496288690317-Trigger-Zaps-from-webhooks>
- *Catch Hook*: cos analitzat, fins a 10 MB, sense capçaleres. *Catch Raw Hook*: cos cru (màx. 2 MB) **amb** capçaleres.
- Sense autenticació ni verificació de signatura documentades: la seguretat és la URL secreta i única. Sempre respon 200 (no personalitzable).
- Verificar HMAC demanaria un pas de codi (Code by Zapier) sobre *Catch Raw Hook*: **NO VERIFICAT** que el cos arribi byte a byte (hi ha queixes a la comunitat sobre cossos binaris: <https://community.zapier.com/code-webhooks-52/problem-catch-raw-hook-in-zapier-seems-to-mangles-binary-gzipped-http-bodies-not-actually-raw-52079>, font no oficial).

**Make (Custom webhook)** — <https://apps.make.com/gateway>
- Autenticació opcional amb clau API a la capçalera `x-make-apikey` (ASCII, ≤ 512 caràcters), llista blanca d'IP/CIDR, opció *Get request headers*, opció *JSON pass-through* (cos com a text).
- Màxim 5 MB. Respon `200 Accepted` en encuar; `400 Queue is full` si la cua és plena.
- Sense verificació de signatura documentada.

**Servidor propi / agent:** pot fer servir qualsevol llibreria Standard Webhooks (9 llenguatges) o el codi de verificació manual de Svix [repo, Svix].

**Conclusió per al remitent:** la signatura només la verifica de veritat un servidor propi; n8n amb esforç. Perquè les tres eines funcionin d'entrada, a més de signar convé:
1. Enviar JSON (`Content-Type: application/json`) petit i pla, perquè l'analitzin sense configurar res.
2. Permetre **capçaleres personalitzades per destinació** (secretes, xifrades a la BD): així funcionen Header auth de n8n i `x-make-apikey` de Make. Per a Zapier, la URL secreta és l'única protecció → tractar la URL també com a secret (mai als registres).
3. Considerar `2xx` com a èxit (Zapier i Make sempre tornen 200 en acceptar) i `410` / `404` sostinguts com a senyal de destinació morta (Zapier torna 404 quan el Zap està aturat o esborrat).

## 4. Forma del cos, idempotència, ordre i versions

- **Prim vs complet.** Standard Webhooks descriu tots dos i permet barrejar-los [spec]; Stripe recomana *thin* per a integracions noves [Stripe]. Per a Whitespring, un cos prim (ids + tipus + pocs camps no sensibles) redueix el risc d'exposar dades (invariant "Portal = projeccions explícites") i obliga qui rep a llegir per `/api/v1` amb el seu token i els seus permisos. Contrapartida: Zapier i Make sense crides addicionals volen dades a dins → probablement cal un perfil "prim + camps segurs explícits" (decisió del tiquet 06).
- **Id d'esdeveniment.** `webhook-id` estable entre reintents; qui rep l'usa per desduplicar [spec; GitHub `X-GitHub-Delivery`; Stripe "Handle duplicate events"]. Stripe adverteix que de vegades es generen dos esdeveniments diferents per al mateix fet → desduplicar també per objecte + tipus [Stripe].
- **Ordre:** cap dels tres el garanteix; Stripe ho diu explícitament i desaconsella usar la marca de temps per ordenar [Stripe]. Recomanació habitual: incloure `occurredAt` i la `version` de l'objecte perquè qui rep descarti dades antigues (inferència pròpia, no font).
- **Versions dels tipus.** Standard Webhooks: tipus jeràrquics `project.updated` [spec]. Stripe congela la forma de l'esdeveniment a la versió d'API vigent quan es crea i no la canvia retroactivament [Stripe]. Per a Whitespring, encaixa amb la regla "`/api/v1` no es trenca": un camp `apiVersion: "v1"` o tipus nous per a canvis incompatibles (proposta, a decidir al tiquet 03).

## 5. Opcions d'implementació per a Whitespring

**A. Codi propi (~100 línies) sobre `node:crypto`** (`createHmac('sha256', key)`, `randomBytes`, `timingSafeEqual`; ed25519 amb `crypto.sign` si es vol `v1a`).
- Pro: cap dependència, cap revisió de llicència, el format és trivial (`v1,` + base64 de HMAC sobre `id.ts.body`). Es pot provar contra els vectors de la llibreria de referència.
- Contra: cal escriure bé la verificació per a les proves i la documentació (temps constant, tolerància a les dues bandes).

**B. `standardwebhooks` (npm, MIT, 13 KB).**
- Pro: implementació de referència, compatible per construcció.
- Contra: dependència transitiva `fast-sha256` amb llicència Unlicense (fora de la llista blanca, cal decisió) i sense publicacions des del 2022; implementa SHA-256 en JS quan Node ja el porta. Aporta poc a qui *envia*.

**C. `svix` (npm, MIT, ~1,7 MB)** — és el client del servei Svix; massa gran i orientat a un servei extern (dependència externa obligatòria: cal elevar-ho). No recomanat.

**Riscos i mitigacions** (independents de l'opció):
- **SSRF.** `server/services/net.ts` `safeFetch` ja exigeix HTTPS, sense credencials a la URL, rebutja IP privades després de resoldre el DNS i revisa cada salt. Però:
  - Standard Webhooks i Stripe tracten `3xx` com a fallada [spec; Stripe]. Per als webhooks convé `maxRedirects: 0` (més simple i evita salts cap a destinacions inesperades).
  - **DNS rebinding (TOCTOU):** `assertPublicHttps` resol el nom amb `lookup` i després `fetch` el torna a resoldre per connectar; un DNS hostil pot respondre una IP pública a la primera i privada a la segona (lectura del codi de `net.ts`). Mitigació habitual: connectar a la IP validada (p. ex. `Agent`/`dispatcher` d'undici amb un `lookup` que filtri) — **NO VERIFICAT** quina API exacta d'undici fa servir el `fetch` de la versió de Node del projecte.
  - `privateAddress` no cobreix tots els rangs reservats (p. ex. `198.18.0.0/15`, `192.0.0.0/24`, `::` mapejats en altres formes); revisar-ho a la implementació.
  - Opcional: llista blanca de dominis per instal·lació i aïllament de xarxa a Compose [spec, secció SSRF].
- **Receptors lents.** Temps d'espera curt (spec: 15–30 s; GitHub exigeix 10 s) i no llegir el cos de la resposta més enllà d'uns pocs KB. Desar només estat, durada i un tros curt de la resposta.
- **Tempestes de reintents.** Cua a PostgreSQL amb `SKIP LOCKED` (com `calendarJobs` i `emailOutbox`), espera exponencial + *jitter*, límit d'intents (~10 en ~3 dies com Stripe/spec), concurrència limitada per destinació, respectar `retry-after` i frenar amb `429`/`502`/`504` [spec]. Desactivar la destinació després d'un temps fallant (Svix: 5 dies) o en rebre `410` [spec, Svix] i avisar l'administrador per la UI/correu.
- **Rotació de secrets.** Secret nou + antic actius alhora amb data de caducitat (Stripe: fins a 7 dies) i dues signatures `v1` a la capçalera [Stripe; spec]. Secrets xifrats a la BD, mostrats una sola vegada, mai a registres, exportacions ni errors (AGENTS.md).
- **Signatura recalculada a cada intent** amb marca de temps nova (com Stripe), perquè un reintent tardà no caigui fora de la tolerància de 5 min de qui rep [Stripe]. El `webhook-id` es manté.
- **Contingut.** Els cossos poden portar dades de client: aplicar els mateixos permisos que l'actor que va crear la regla i evitar camps interns per defecte (tiquet 06).

## Recomanació

1. Adoptar **Standard Webhooks** tal qual: `webhook-id`, `webhook-timestamp`, `webhook-signature: v1,<base64(HMAC-SHA256(id.ts.body))>`, secrets `whsec_` de 32 bytes per destinació. És el format que ja usen Svix i Stripe en part (`whsec_`, diverses `v1`), i té verificadors en 9 llenguatges.
2. **Codi propi sobre `node:crypto`** (opció A), sense dependència nova; proves amb els vectors de la llibreria de referència. `v1a` (ed25519) queda com a FUTUR.
3. Cos JSON **prim per defecte** (`type`, `timestamp`, `data` amb ids i pocs camps segurs), `type` jeràrquic i versió explícita; `webhook-id` = id de lliurament estable entre reintents.
4. Lliurament per cua PostgreSQL `SKIP LOCKED`: `2xx` = èxit, `3xx` = fallada sense seguir redirecció, temps d'espera 15 s, ~10 intents amb espera exponencial + *jitter* en ~3 dies, `410` o fallada sostinguda → desactivar i avisar. Signatura nova a cada intent.
5. Capçaleres personalitzades secretes per destinació (per a Header auth de n8n i `x-make-apikey` de Make); la URL també es tracta com a secret (Zapier).
6. Abans d'activar-ho: tancar el forat de DNS rebinding de `safeFetch` (connectar a la IP validada) i ampliar els rangs de `privateAddress`.
7. Rotació amb dos secrets actius i caducitat (≤ 7 dies), secrets xifrats i mai als registres.
