# 03 — Web Push sense serveis externs

Recerca feta l'1 de desembre de 2026 per al pla `installable-app` (v0.25.0). Fonts primàries: RFC 8030, 8291 i 8292, l'especificació Push API del W3C (esborrany de treball del 21-11-2026), documentació d'Apple, WebKit, Chrome/web.dev, Mozilla i Microsoft, el codi font de Chromium, MDN (i les seves dades de compatibilitat, BCD) i les fitxes npm/GitHub i fitxers `LICENSE` de les biblioteques. Cada afirmació porta la font al costat. El que no s'ha pogut confirmar en una font primària va marcat **NO VERIFICAT** (UNVERIFIED): el nombre exacte de notificacions silencioses que tolera Safari, la situació dels web apps d'iOS a la UE (el text original d'Apple ja no és a la seva pàgina), els límits de freqüència d'FCM i WNS per a Web Push, el servei de push d'Edge fora de Windows i dels navegadors Chromium menors, i si el servei de push coneix l'origen del web app. Les decisions es prenen als tiquets; aquí només hi ha fets i una proposta INICIAL.

## Resum

- **Web Push no necessita cap compte, clau d'API ni contracte** amb Apple, Google, Mozilla ni Microsoft: n'hi ha prou amb un parell de claus VAPID que genera la mateixa instal·lació. Apple i Google ho diuen explícitament.
- **El contingut va xifrat d'extrem a extrem** (RFC 8291, `aes128gcm`): el servei de push no el pot llegir. Sí que veu **metadades**: quin servidor envia, a quina subscripció (dispositiu/navegador), quan, la mida del xifrat, `TTL`, `Urgency` i `Topic` (aquest últim va en clar).
- **`web-push` (npm) és MPL-2.0** → no pot entrar al bundle. Hi ha alternatives MIT/ISC, però **no cal cap biblioteca**: amb `node:crypto` són unes 40–60 línies de criptografia; un prototip fet fora del repositori reprodueix byte a byte el vector de prova de l'RFC 8291.
- **iOS/iPadOS: només per a web apps afegits a la pantalla d'inici**, des d'iOS 16.4, i el permís s'ha de demanar des d'un gest de l'usuari. A Safari per a macOS, Chrome, Edge i Firefox d'escriptori i a Chrome per a Android funciona sense instal·lar.
- **No hi ha push silenciós**: Chrome, Edge i Safari exigeixen `userVisibleOnly: true`; Safari revoca la subscripció si el service worker no mostra la notificació. El **Declarative Web Push** (Safari 18.4+) ho evita: el navegador mostra la notificació a partir d'un JSON estàndard, sense executar JavaScript.
- **SSRF**: l'`endpoint` el dona el navegador, per tant és una URL triada pel client. Cal una **llista tancada d'amfitrions** (5 patrons oficials) abans de `safeFetch` de `server/services/net.ts`.
- **L'`endpoint` és una credencial** (URL de capacitat): no es registra als logs ni es retorna per l'API.
- **Lliurament de millor esforç**: `201` només vol dir «acceptat». Cua a PostgreSQL com la d'`email_outbox`, reintents amb espera, i esborrar la subscripció amb `404`/`410`.
- **Canviar les claus VAPID trenca totes les subscripcions**: cada dispositiu s'ha de tornar a subscriure.
- **Proposta**: fer-ho a la v0.25.0 com a darrers talls, opcional i desactivat per defecte (sense claus VAPID = sense push, i la UI ho diu), amb codi propi i sense dependència nova. El propietari ha d'acceptar que els avisos passen, xifrats, pels servidors d'Apple, Google, Mozilla o Microsoft segons el navegador de cada persona.

## 1. Com funciona, d'extrem a extrem

**Peces.** El navegador (*user agent*) manté una connexió amb el **servei de push** del seu fabricant. La nostra aplicació (*application server*) hi envia missatges amb un `POST` HTTPS a una URL per subscripció; el servei els lliura al navegador, que desperta el service worker [[RFC 8030 §2, §5](https://www.rfc-editor.org/rfc/rfc8030); [Push API §5](https://www.w3.org/TR/push-api/)].

**Subscripció.** La pàgina crida `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`. `applicationServerKey` és la clau pública VAPID (ECDSA P-256) del servidor; a Chrome i Edge és obligatòria [[MDN `subscribe()`](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe)]. El resultat és un `PushSubscription` amb `endpoint` (la URL on fer el `POST`), `expirationTime` i dues claus: `p256dh` (clau pública ECDH P-256 del navegador, 65 octets) i `auth` (secret de 16 octets) [[Push API](https://www.w3.org/TR/push-api/); [RFC 8291 §3.1–3.2](https://www.rfc-editor.org/rfc/rfc8291)]. La pàgina envia aquestes tres dades al nostre servidor.

**Enviament** [[RFC 8030 §5](https://www.rfc-editor.org/rfc/rfc8030)]: `POST <endpoint>` amb el cos xifrat i aquestes capçaleres:

| Capçalera | Què és | Font |
|---|---|---|
| `TTL` (obligatòria) | Segons que el servei guarda el missatge si el dispositiu no hi és. `0` = o ara o mai. Sense `TTL` → `400`. El servei el pot escurçar i ho diu a la resposta. | RFC 8030 §5.2 |
| `Urgency` | `very-low`, `low`, `normal` (per defecte) o `high`. El servei no la reenvia al navegador. | RFC 8030 §5.3 |
| `Topic` | Fins a 32 caràcters base64url. Un missatge nou amb el mateix `Topic` substitueix el que encara no s'ha lliurat. **No va xifrat ni autenticat.** | RFC 8030 §5.4 |
| `Content-Encoding: aes128gcm` | Únic valor permès. | RFC 8291 §4 |
| `Authorization: vapid t=<JWT>, k=<clau pública>` | Identificació voluntària del servidor. | RFC 8292 §3 |

**Resposta.** `201 Created` = acceptat, **no** lliurat [[RFC 8030 §5](https://www.rfc-editor.org/rfc/rfc8030)]. `404` = subscripció caducada (l'RFC l'exigeix, §7.3); a la pràctica els serveis també fan servir `410` [[web.dev, protocol](https://web.dev/articles/push-notifications-web-push-protocol); [Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers); [autopush](https://mozilla-services.github.io/autopush-rs/)]. `413` = massa gran (mai per sota de 4096 octets, RFC 8030 §7.2). `429` = massa peticions, amb `Retry-After`.

**VAPID (RFC 8292).** Un JWT signat amb ES256 (ECDSA P-256 + SHA-256) amb `aud` = origen de l'`endpoint` (p. ex. `https://fcm.googleapis.com`), `exp` com a màxim 24 h endavant i, opcionalment, `sub` = contacte (`mailto:` o `https:`) [[RFC 8292 §2](https://www.rfc-editor.org/rfc/rfc8292)]. Apple rebutja el JWT si `sub` no és una URL o un `mailto:` i demana no renovar-lo més d'un cop per hora [[Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)]; Mozilla exigeix `sub` si s'envia VAPID [[autopush](https://mozilla-services.github.io/autopush-rs/)]. L'RFC recomana reutilitzar el mateix JWT (§5). Una subscripció creada amb `applicationServerKey` queda **lligada a aquella clau**: només accepta missatges signats amb la privada corresponent (§4.2).

**Xifrat (RFC 8291).** Per missatge: parell ECDH efímer del servidor → secret compartit amb `p256dh` → HKDF-SHA-256 amb `auth` i la cadena `"WebPush: info"` → clau AES-128-GCM i *nonce* derivats amb una sal aleatòria de 16 octets → un sol registre `aes128gcm` amb una capçalera de 86 octets (sal, mida de registre, clau pública efímera) [[RFC 8291 §3.3–3.4, §4](https://www.rfc-editor.org/rfc/rfc8291)]. Màxim de **3993 octets de text en clar** dins dels 4096 que tot servei ha d'acceptar (§4).

**Sense comptes: confirmat per fabricant.**

| Fabricant | Amfitrió de l'`endpoint` | Cal compte o clau? | Font |
|---|---|---|---|
| Apple (Safari macOS, web apps d'iOS/iPadOS) | subdominis de `push.apple.com` (habitualment `web.push.apple.com`; el nom exacte, **NO VERIFICAT**) | No: «You don't need to join the Apple Developer Program». Fa servir APNs per sota. | [Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers), [WebKit 2022](https://webkit.org/blog/12945/meet-web-push/) |
| Google FCM (Chrome i derivats) | `fcm.googleapis.com` (`/fcm/send/…` o `/wp/…`) | No: amb VAPID no cal projecte de Firebase ni `gcm_sender_id`. | [Chrome](https://developer.chrome.com/blog/web-push-interop-wins), [web.dev FAQ](https://web.dev/articles/push-notifications-faq), [Chromium](https://chromium.googlesource.com/chromium/src/+/main/components/push_messaging/push_messaging_constants.cc) |
| Mozilla autopush (Firefox) | `updates.push.services.mozilla.com` (`/wpush/…`) | No: VAPID és fins i tot opcional. | [autopush](https://mozilla-services.github.io/autopush-rs/) |
| Microsoft WNS (Edge) | subdominis de `notify.windows.com` | La guia d'Edge només demana claus VAPID; no esmenta cap registre. | [Edge](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/push), [WNS](https://learn.microsoft.com/en-us/windows/apps/design/shell/tiles-and-notifications/firewall-allowlist-config) |

**Què veu l'operador del servei de push** [[RFC 8030 §8.1–8.2](https://www.rfc-editor.org/rfc/rfc8030); [RFC 8291 §7](https://www.rfc-editor.org/rfc/rfc8291)]:

| Veu | No veu |
|---|---|
| L'adreça IP del nostre servidor i el moment de cada enviament | El text de la notificació (títol, cos, URL, comptador): va xifrat i autenticat |
| La subscripció de destí, que ell sap a quin dispositiu/navegador correspon | Qui és la persona a Whitespring (l'`endpoint` no pot exposar identitat, RFC 8030 §8.2) |
| La mida del cos xifrat (es pot amagar amb farciment, RFC 8291 §7) | Les claus `p256dh`/`auth` privades (no surten mai del navegador) |
| `TTL`, `Urgency` i `Topic` (en clar) | |
| La clau pública VAPID (identitat estable de la instal·lació) i el `sub` que hi posem | |

Dues conseqüències: el `Topic` no ha de contenir mai noms ni ids llegibles (fer servir un resum opac), i el `sub` del JWT és una dada que enviem a un tercer (si hi posem `APP_URL`, el fabricant sap l'adreça de la instal·lació). Si el navegador comunica l'origen del web app al seu servei de push en subscriure's depèn de cada implementació: **NO VERIFICAT**; cal suposar que sí.

## 2. Suport per plataforma (finals de 2026)

| Plataforma | Push | Cal instal·lar? | Notes | Font |
|---|---|---|---|---|
| iOS / iPadOS (Safari i altres navegadors, tots WebKit) | Des de 16.4 | **Sí**: només web apps de la pantalla d'inici | Permís només des d'un gest; permisos i Focus per web app a Configuració | [WebKit 2023](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), [Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers) |
| Safari a macOS | Des de Safari 16 (macOS 13) | No | Arriba encara que Safari no estigui obert | [WebKit 2022](https://webkit.org/blog/12945/meet-web-push/) |
| Chrome a Android | Sí (BCD: des de Chrome 42) | No | El sistema desperta el navegador encara que estigui tancat | [web.dev FAQ](https://web.dev/articles/push-notifications-faq), [BCD](https://github.com/mdn/browser-compat-data) |
| Chrome / Edge d'escriptori | Sí | No | Només arriba si el navegador està en execució (pot ser en segon pla, sense finestres) | [web.dev FAQ](https://web.dev/articles/push-notifications-faq), [Edge](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/push) |
| Firefox d'escriptori i Android | Sí (44 / 48) | No | `subscribe()` només des d'un gest (Firefox 72+). Si cal tenir-lo obert a l'escriptori: **NO VERIFICAT** | [MDN](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe), [BCD](https://github.com/mdn/browser-compat-data) |

**UE.** Apple va anunciar el febrer de 2024 que retiraria els web apps de pantalla d'inici a la UE amb iOS 17.4 i ho va desfer l'1 de març de 2024: continuen funcionant, sobre WebKit. El text original d'Apple ja no és a la seva pàgina sobre la DMA (consultada avui: no en parla), de manera que la font és de premsa [[MacRumors](https://www.macrumors.com/2024/03/01/apple-walks-back-decision-to-disable-eu-web-apps/)] → **NO VERIFICAT** en font primària. Cal comprovar-ho amb un iPhone real abans de tancar la versió.

**Comportaments que fan mal:**

- **`userVisibleOnly`.** Chrome i Edge rebutgen la subscripció si no és `true` [[MDN](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe); [Edge](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/push)]; WebKit també l'exigeix [[WebKit 2022](https://webkit.org/blog/12945/meet-web-push/)].
- **Penalització per push silenciós.** Safari: si el service worker no mostra la notificació «per qualsevol motiu», revoca la subscripció [[WebKit 2025](https://webkit.org/blog/16535/meet-declarative-web-push/); [Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)]; el nombre de vegades tolerades (sovint se cita «tres») és **NO VERIFICAT**. Chrome: mostra un avís genèric («This site has been updated in the background») si el `push` acaba sense notificació [[web.dev](https://web.dev/articles/push-notifications-handling-messages)]. Firefox: quota de missatges sense notificació, que es renova en visitar el lloc [[MDN Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API)]. Regla pràctica: **cada push mostra sempre una notificació**, dins d'`event.waitUntil()`.
- **Caducitat i `pushsubscriptionchange`.** El navegador o el servei poden renovar o desactivar una subscripció en qualsevol moment i disparen `pushsubscriptionchange` al service worker [[Push API §3.4.2, §10.4](https://www.w3.org/TR/push-api/)]. El suport és desigual: Chrome només des de la 138, Firefox sense `oldSubscription`/`newSubscription`, Safari a macOS sí i **Safari a iOS no** [[BCD](https://github.com/mdn/browser-compat-data)]. No n'hi ha prou amb l'esdeveniment: en cada arrencada l'app ha de comparar `getSubscription()` amb el que té el servidor i tornar-la a registrar.
- **`404`/`410`.** Esborrar la subscripció i no tornar-hi. Mozilla avisa que qui continua enviant a subscripcions mortes pot acabar bloquejat per IP [[autopush](https://mozilla-services.github.io/autopush-rs/)].
- **Mida.** 4096 octets de cos xifrat garantits (3993 de text) [[RFC 8291 §4](https://www.rfc-editor.org/rfc/rfc8291)]; Apple: 4 KB [[Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)]. Mozilla adverteix que les connexions amb pont (Firefox a Android via FCM) poden quedar limitades a **2744 octets** [[autopush](https://mozilla-services.github.io/autopush-rs/)]. Els nostres missatges (un titular i un nom) fan menys d'1 KB; convé no farcir fins a 4096.
- **`TTL`.** Màxims: Apple 30 dies, Mozilla 2 592 000 s (30 dies), FCM 2 419 200 s (28 dies) [[Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers); [autopush](https://mozilla-services.github.io/autopush-rs/); [Firebase](https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-lifespan)].
- **`Topic`.** Mozilla només hi accepta `[A-Za-z0-9]` (sense `-` ni `_`) [[autopush](https://mozilla-services.github.io/autopush-rs/)] → fer servir hexadecimal. Si WNS el respecta: **NO VERIFICAT**.
- **`Urgency`.** Apple: `high` intenta lliurar de seguida; la resta deixa prioritzar la bateria [[Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)].

**Declarative Web Push.** El missatge és un JSON estàndard que el navegador entén i mostra sense service worker [[Push API §3.3](https://www.w3.org/TR/push-api/); [WebKit 2025](https://webkit.org/blog/16535/meet-declarative-web-push/)]:

```json
{ "web_push": 8030, "notification": { "title": "…", "body": "…", "navigate": "https://…", "tag": "…", "app_badge": "3" } }
```

- `web_push: 8030`, `notification.title` i `notification.navigate` són obligatoris; `navigate` és la URL que s'obre en tocar la notificació, sense JavaScript.
- Disponible a iOS/iPadOS 18.4 (web apps de pantalla d'inici) i a macOS amb Safari 18.5 [[Safari 18.4](https://webkit.org/blog/16574/webkit-features-in-safari-18-4/); [Safari 18.5](https://webkit.org/blog/16923/webkit-features-in-safari-18-5/)]. Chrome i Edge no el tenen [[BCD, `PushEvent.notification`](https://github.com/mdn/browser-compat-data)].
- **S'envia exactament igual** (mateix xifrat, mateix VAPID): «works exactly as before». Només canvia el format del text en clar.
- **No elimina el service worker**: els altres navegadors (i iOS 16.4–18.3) continuen necessitant el gestor de `push` i de `notificationclick`. El que elimina és la penalització: si el service worker falla, Safari mostra igualment la notificació declarada.
- Conclusió: enviar **sempre** aquest JSON i fer que el service worker el llegeixi i cridi `showNotification()`. Un sol format per a tots els navegadors.

## 3. Servidor a Node sense dependència MPL

**`web-push` és MPL-2.0.** El fitxer `LICENSE` del repositori diu «subject to the terms of the Mozilla Public License, v. 2.0» [[LICENSE](https://github.com/web-push-libs/web-push/blob/master/LICENSE)] i el `package.json` publicat declara `"license": "MPL-2.0"` a totes les versions consultades (3.4.0, 3.6.7 i 4.0.0, del 2026-11-06) [[npm](https://www.npmjs.com/package/web-push)]. Queda fora per la regla de llicències. A més, fa ell mateix la petició HTTPS, de manera que no passaria per `safeFetch`.

Dades del registre d'npm i de GitHub consultades l'1-12-2026. No s'ha descarregat ni auditat el codi de cap d'aquestes biblioteques.

| Paquet | Llicència | Darrera versió | Mida (desempaquetat) | Dependències | Notes |
|---|---|---|---|---|---|
| [`web-push`](https://www.npmjs.com/package/web-push) | **MPL-2.0** ✗ | 4.0.0 · 2026-11-06 | 48 kB | `jws`, `asn1.js`, `http_ece`, `https-proxy-agent` | Exclosa per llicència |
| [`web-push-neo`](https://www.npmjs.com/package/web-push-neo) | **MPL-2.0** ✗ | 0.1.2 · 2026-03-27 | 76 kB | `jose` | Exclosa per llicència |
| [`@remix-pwa/push`](https://www.npmjs.com/package/@remix-pwa/push) | MIT, però depèn de `web-push` ✗ | 2.10.3 · 2024-07-21 | 20 kB | `web-push`, `bcryptjs` | Exclosa (arrossega MPL) |
| [`@block65/webcrypto-web-push`](https://www.npmjs.com/package/@block65/webcrypto-web-push) | MIT (`LICENSE.md` dins del paquet) | 2.0.0 · 2026-09-03 | 17 kB (~9 kB de JS) | `uint8array-extras` (MIT, sense dependències) | WebCrypto; Node ≥ 22; **construeix la petició i no l'envia** (encaixa amb `safeFetch`); farceix sempre fins a 4096 octets |
| [`@pushforge/builder`](https://www.npmjs.com/package/@pushforge/builder) | MIT | 2.0.5 · 2026-04-23 | 62 kB | cap | WebCrypto; Node ≥ 20 |
| [`web-push-browser`](https://www.npmjs.com/package/web-push-browser) | ISC | 1.4.2 · 2025-08-18 | 26 kB | cap | WebCrypto |
| [`webpush-webcrypto`](https://www.npmjs.com/package/webpush-webcrypto) | MIT al `package.json`; **sense fitxer `LICENSE` al repositori** | 1.0.5 · 2025-04-22 | 21 kB | cap | Llicència poc clara |
| [`web-push-lite`](https://www.npmjs.com/package/web-push-lite) | MIT | 0.1.0 · 2026-07-18 | 25 kB | cap | Una sola versió publicada |
| [`http_ece`](https://www.npmjs.com/package/http_ece) | MIT | 1.2.1 · 2024-08-08 | 17 kB | cap | Només el xifrat `aes128gcm`; de l'autor de l'RFC 8291. Caldria afegir-hi VAPID |
| [`@negrel/webpush`](https://jsr.io/@negrel/webpush) | MIT | 0.5.0 (JSR, no npm) | — | — | Pensada per a Deno; darrer canvi al repositori 2025-06-29 |

**Implementació pròpia amb `node:crypto`.** Tot el que cal és a Node: `createECDH('prime256v1')`, `hkdfSync`, `createCipheriv('aes-128-gcm')`, `randomBytes` i `sign(..., { dsaEncoding: 'ieee-p1363' })` per a l'ES256 del JWT. Per mesurar-ho s'ha escrit un prototip fora del repositori (Node 25.6.1): **unes 40 línies** per a xifrat, capçalera VAPID, generació de claus i enviament. La sortida del xifrat coincideix byte a byte amb l'exemple de l'RFC 8291 §5 i la signatura VAPID es verifica amb la clau pública. Estimació honesta per al codi de producció:

| Peça | Línies |
|---|---|
| Xifrat RFC 8291 + JWT VAPID (amb memòria cau per `aud`) + generació de claus | 60–80 |
| Enviament: capçaleres, llista d'amfitrions, classificació de respostes | 50–70 |
| Proves unitàries (vectors dels RFC, claus invàlides, mides) | 80–120 |

**Riscos del codi propi i com es tanquen:**

- *Un error de criptografia passa desapercebut* (el servei accepta el `POST` i el navegador descarta el missatge en silenci). → Provar contra el vector de l'RFC 8291 §5 i els valors intermedis de l'Apèndix A (secret ECDH, PRK, IKM, CEK, *nonce*, capçalera de 86 octets), i un lliurament real per navegador abans de tancar la versió.
- *Reutilitzar sal o clau efímera.* → Sal i parell ECDH nous per missatge; a les proves s'injecten, a producció no hi ha manera de fixar-los.
- *Clau pública del client fora de la corba* (RFC 8291 §7 obliga a validar-la). → `computeSecret` de Node rebutja punts invàlids; a més, validar 65 octets amb prefix `0x04` i `auth` de 16 octets en registrar la subscripció.
- *Format de la signatura.* ES256 en JWT és `r||s` de 64 octets, no DER → `dsaEncoding: 'ieee-p1363'`.
- *JWT.* `exp` ≤ 24 h, `aud` = origen exacte de l'`endpoint`, `sub` vàlid; reutilitzar-lo (Apple: no renovar més d'un cop per hora).
- *Manteniment.* Els tres RFC són estables des de 2016–2017; `aes128gcm` és l'únic format vigent.

**Vectors de prova:** [RFC 8291 §5](https://www.rfc-editor.org/rfc/rfc8291#section-5) (missatge complet, amb les claus privades de les dues parts) i [Apèndix A](https://www.rfc-editor.org/rfc/rfc8291#appendix-A) (tots els valors intermedis). Per a VAPID, l'exemple de l'[RFC 8292 §2.4](https://www.rfc-editor.org/rfc/rfc8292#section-2.4) porta un JWT i la clau pública que el va signar: serveix per provar la verificació (les signatures ECDSA no són deterministes, no es poden comparar byte a byte).

## 4. Peticions sortints i SSRF

L'`endpoint` arriba del navegador: qualsevol persona amb sessió podria registrar `https://servei-intern/…` i fer que el servidor hi enviés peticions. Dues defenses, totes dues necessàries:

**a) Llista tancada d'amfitrions**, comprovada en registrar la subscripció i de nou abans de cada enviament:

| Patró | Tipus | Qui | Font |
|---|---|---|---|
| `fcm.googleapis.com` | exacte | Chrome estable i derivats de Chromium | [Chromium, constants](https://chromium.googlesource.com/chromium/src/+/main/components/push_messaging/push_messaging_constants.cc) |
| `jmt17.google.com` | exacte | Chrome Beta, Dev i Canary (qualsevol canal que no sigui l'estable) | [Chromium, `push_messaging_utils.cc`](https://chromium.googlesource.com/chromium/src/+/main/components/push_messaging/push_messaging_utils.cc) |
| `updates.push.services.mozilla.com` | exacte | Firefox | [autopush](https://mozilla-services.github.io/autopush-rs/) |
| `*.push.apple.com` | sufix | Safari, web apps d'iOS/iPadOS | [Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers) («allow access for `https://*.push.apple.com`») |
| `*.notify.windows.com` | sufix | Edge | [Microsoft, WNS](https://learn.microsoft.com/en-us/windows/apps/design/shell/tiles-and-notifications/firewall-allowlist-config) |

Regles: només `https:`, port per defecte, sense usuari ni contrasenya a la URL, nom d'amfitrió en minúscules; «sufix» vol dir que acaba en `.push.apple.com`, no que el conté. L'amfitrió antic `android.googleapis.com` no s'hi posa (GCM està retirat). Mozilla avisa que pot canviar la URL i que cal tractar-la com a opaca: guardar-la sencera. Edge fora de Windows i navegadors com Brave, Opera, Vivaldi o Samsung Internet: **NO VERIFICAT** quin servei fan servir; si en surt un de nou, el registre falla amb un codi clar (`push_endpoint_not_allowed`) i s'amplia la llista amb una variable d'entorn o una versió nova.

**b) `safeFetch` de `server/services/net.ts`.** Ja fa el que cal i s'hi encaixa sense canvis: només HTTPS públic, rebutja adreces privades i reservades, comprova l'adreça **en el moment de connectar** (sense *DNS rebinding*), segueix les redireccions a mà i té temps d'espera. Ús proposat: `safeFetch(endpoint, { method: 'POST', headers, body }, { maxRedirects: 0, timeoutMs: 10_000 })`, com fan els webhooks sortints (`server/services/automations/webhooks.ts`). `maxRedirects: 0` perquè una redirecció trauria la petició de la llista. La llista (a) és la restricció de negoci; `safeFetch` (b) és la defensa en profunditat. De la resposta només es llegeix l'estat, `Retry-After` i, com a màxim, un codi curt conegut (el `reason` d'Apple); mai es desa ni es registra el cos.

## 5. Model de dades i cicle de vida

**Per subscripció** (una fila per navegador o web app instal·lat):

| Camp | Per què |
|---|---|
| `id` | Id estable per a l'API (l'`endpoint` no surt mai) |
| `user_id` | A qui pertany; `ON DELETE CASCADE` |
| `endpoint` (únic) | On enviar. És una credencial: «knowledge of a push URI implies authorization to send» [[RFC 8030 §8.3](https://www.rfc-editor.org/rfc/rfc8030)] |
| `p256dh`, `auth` | Claus per xifrar |
| `label` | Etiqueta llegible derivada de l'agent d'usuari («Safari · iPhone»), per reconèixer el dispositiu a la llista |
| `created_at`, `last_success_at`, `last_error` (codi) | Diagnòstic i neteja |
| `session_id` (a decidir) | Per tallar el push quan es tanca aquella sessió |

- **Diversos dispositius**: diverses files per persona; `notify()` n'encua una per subscripció.
- **Mateix `endpoint`, una altra persona** (ordinador compartit): tenir l'`endpoint` demostra que es controla aquell navegador → la fila passa a la persona que té la sessió ara. Mai dues persones al mateix `endpoint`.
- **`404`/`410`**: esborrar la fila. **`403`** de manera sostinguda en tots els enviaments: claus VAPID mal configurades (error d'instal·lació, no de la subscripció) → no esborrar, avisar l'administrador.
- **Tancar sessió**: el client crida `subscription.unsubscribe()` i `DELETE` al servidor. Si la sessió es revoca des d'un altre lloc o caduca, el navegador ja no ho pot fer: per això convé lligar la fila a la sessió i esborrar-la quan la sessió desapareix. Com es comporta Better Auth amb les sessions caducades (si esborra la fila o no) és **PENDENT** de mirar en implementar.
- **Desactivar el compte**: esborrar totes les subscripcions de la persona en la mateixa transacció (`server/services/users.ts` ja hi esborra les sessions, revoca els tokens i treu la connexió de calendari). A més, `recipient()` de `notifications.ts` ja no crea avisos per a comptes desactivats.
- **Permís retirat al navegador**: no hi ha avís fiable cap al servidor; es detecta amb el `404`/`410` següent o quan l'app arrenca i veu `Notification.permission !== 'granted'`.

**Claus VAPID.** Un sol parell per instal·lació.

| Opció | A favor | En contra |
|---|---|---|
| Variables d'entorn (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`), generades amb una ordre de CLI | Mateix patró que `SMTP_*` i `CALENDAR_ENCRYPTION_KEY`; sense claus = funció apagada (activació explícita); la clau privada no és a la base de dades ni a les còpies | Un pas més per a l'operador; si es perd el `.env`, totes les subscripcions queden inservibles |
| Generades al primer ús i desades a la base de dades | Zero configuració; viatgen amb la còpia de seguretat | Un secret més a la base de dades i a les còpies; s'activa sense que ningú ho hagi decidit |

**Rotació.** La subscripció està lligada a la clau amb què es va crear; un servidor que canvia de clau ha de demanar una subscripció nova a cada navegador [[RFC 8292 §4.2](https://www.rfc-editor.org/rfc/rfc8292)]. Amb la clau nova, els enviaments a subscripcions velles fallen (`403`; Apple: `VapidPkHashMismatch`). I `subscribe()` amb una clau diferent mentre existeix la subscripció anterior falla amb `InvalidStateError` [[Push API](https://www.w3.org/TR/push-api/)]: el client ha de fer `unsubscribe()` abans. En resum: **rotar = tothom torna a activar les notificacions a cada dispositiu**. No rotar sense motiu; desar la clau pública a cada fila permet detectar-ho i demanar la reactivació.

## 6. Privadesa i contingut

- **Pantalla de bloqueig.** El que posem a `title` i `body` es veu sense desbloquejar el telèfon. La regla vigent (`notifications.ts`: nom del recurs, mai contingut) ja és la correcta per a això: el push porta el mateix que el correu d'avís (titular + nom del recurs), mai text de comentaris, imports ni missatges. Que el nom d'una tasca o d'un client sigui visible en una pantalla bloquejada és una decisió del propietari; l'alternativa és un text genèric («Tens un avís nou») per persona o per instal·lació.
- **Cap dada al `Topic`** (va en clar): un resum opac de `kind` + recurs, en hexadecimal.
- **Clic.** Amb Declarative Web Push, `navigate` obre la URL sense JavaScript. Als altres navegadors, `notificationclick` → `event.notification.close()`, buscar una finestra oberta amb `clients.matchAll()` i fer-hi `focus()` (i navegar-hi), o `clients.openWindow(url)` [[MDN](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/notificationclick_event)]. La URL és `APP_URL` + el `path` que la notificació ja desa, i el service worker ha de comprovar que és del mateix origen. Comportament d'`openWindow` als web apps d'iOS: **NO VERIFICAT** (amb `navigate` no cal).
- **Insígnia (Badging API).** `navigator.setAppBadge(n)` també es pot cridar des del service worker en gestionar un push [[MDN](https://developer.mozilla.org/en-US/docs/Web/API/Badging_API); [WebKit 2023](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/); [Edge](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/notifications-badges)], i el JSON declaratiu porta `app_badge`. Suport [[BCD](https://github.com/mdn/browser-compat-data)]: Chrome i Edge d'escriptori per a apps instal·lades (Windows i macOS des de la 81; no a Linux), Safari a iOS 16.4+ (pantalla d'inici) i Safari 17+ a macOS (web apps); **no** a Chrome per a Android ni a Firefox. El comptador (avisos no llegits) el calcula el servidor en enviar; el client el neteja en obrir la safata.
- **`tag`.** Dins del missatge xifrat: agrupa o substitueix notificacions al dispositiu (p. ex. un sol resum de venciments).

## 7. Fiabilitat

**Millor esforç.** `201` no és lliurament; el servei pot escurçar el `TTL` o descartar missatges abans d'hora [[RFC 8030 §5, §7.2](https://www.rfc-editor.org/rfc/rfc8030)]; Apple limita quants en guarda mentre el dispositiu és fora de línia [[Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)]; autopush no dona justificants de recepció [[autopush](https://mozilla-services.github.io/autopush-rs/)]. Per això el push és un **avís afegit**: la font de veritat continua sent la safata de l'app (`notifications`) i, si n'hi ha, el correu.

**Reutilitzar el patró d'`email_outbox`** (`server/services/mail.ts` + `server/plugins/outbox.ts`):

- `enqueueMail` escriu la fila **dins la transacció de qui avisa**; un error d'enviament no fa fallar l'acció. Per a push: `notify()` insereix una fila a `push_outbox` per cada subscripció de la persona, si el push està configurat i la persona el té activat per a aquell tipus.
- `processOutbox` agafa les files pendents amb `FOR UPDATE SKIP LOCKED` (diverses rèpliques no envien dos cops), comptador d'intents, `next_attempt_at` amb espera exponencial, `MAX_ATTEMPTS = 5`, i només desa un **codi** d'error. Per a push, igual, amb aquestes diferències:
  - El missatge es construeix **en el moment d'enviar** a partir de la fila de `notifications` (no es copia el títol a la cua). Si l'avís ja s'ha llegit, no s'envia.
  - Classificació: `201` → enviat; `404`/`410` → esborrar la subscripció i tancar la fila; `429`/`5xx`/error de xarxa → reintent respectant `Retry-After`; `400`/`403`/`413` → fallada sense reintent.
  - Caducitat: no reintentar passat el `TTL` de l'avís (un «t'han assignat una tasca» de fa dos dies no serveix).
  - Temps d'espera curt (10 s) i lots petits, perquè el patró manté la transacció oberta mentre envia.
- El treballador és un `setInterval` de 15 s que només arrenca si la funció està configurada; el mateix esquema serveix (o el mateix connector, afegint-hi la segona cua).

**Límits de freqüència documentats:**

- Apple: `429 TooManyRequests` si arriben massa peticions seguides al mateix dispositiu; no més de 100 peticions sense resposta per connexió HTTP/1.1; no renovar el JWT més d'un cop per hora [[Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)].
- Mozilla: `429` amb `Retry-After` (~120 s amb variació deliberada) quan el pont limita; cal respectar el valor rebut [[autopush](https://mozilla-services.github.io/autopush-rs/)].
- FCM i WNS per a Web Push: sense xifres publicades → **NO VERIFICAT**. Al volum d'una instal·lació (desenes d'avisos al dia) no és un risc.

## 8. Experiència d'usuari per plataforma

- **Mai demanar permís en carregar.** És el pitjor patró [[web.dev, UX de permisos](https://web.dev/articles/push-notifications-permissions-ux)] i, a més, Safari i Firefox exigeixen un gest. El lloc és la pàgina de preferències d'avisos, al costat de les columnes «a l'app» i «per correu»: un botó «Activa les notificacions en aquest dispositiu» que explica què rebrà abans que surti el diàleg del navegador.
- **Estats que la UI ha de distingir** (text, no només color): no configurat a la instal·lació · navegador sense suport · cal instal·lar (iOS) · permís per demanar · activat en aquest dispositiu · **blocat al navegador** (`Notification.permission === 'denied'`: l'app no pot tornar a preguntar; cal explicar on es canvia).
- **iOS/iPadOS: «instal·la primer».** A Safari la Push API no existeix fins que l'app és a la pantalla d'inici. Detectar-ho (iOS + no `display-mode: standalone`) i mostrar els passos: Compartir → «Afegeix a la pantalla d'inici» → obrir des de la icona → tornar a preferències i activar. Sense aquest text, a iOS el botó simplement no hi seria i ningú sabria per què.
- **Escriptori** (Chrome, Edge, Firefox): avisar que només arriben amb el navegador en execució. Safari a macOS: arriben sempre.
- **Desactivar per dispositiu.** A la mateixa pàgina, la llista «Dispositius amb notificacions» (etiqueta, data, darrer enviament correcte) amb «Treu» per a cadascun i «Desactiva en aquest dispositiu» per a l'actual (`unsubscribe()` + `DELETE`). Això permet treure un telèfon perdut des de l'ordinador. A més, cada tipus d'avís té el seu interruptor de push, com ja passa amb el correu.
- **Prova.** Un botó «Envia'm una notificació de prova» confirma tota la cadena i estalvia suport.
- **Accessibilitat.** Tot amb botons i text; cap estat només per color; el diàleg del navegador és natiu.

## Proposta INICIAL per a Whitespring

**Fer-ho a la v0.25.0? Sí, com a darrers talls i opcional.** Depèn del manifest i del service worker de la mateixa versió (sense web app instal·lable no hi ha push a iOS). Si la base de la PWA s'allarga, el push es pot moure sencer a la versió següent sense deixar res a mitges. Sense claus VAPID la funció està apagada, no es crea cap petició cap a tercers i la UI diu «Les notificacions push no estan configurades en aquesta instal·lació».

**Cost estimat** (3–4 talls OR): (1) servei de push amb `node:crypto`, llista d'amfitrions, cua i treballador, amb proves dels RFC; (2) subscripcions: taula, rutes, contractes, permisos i cicle de vida; (3) service worker (`push`, `notificationclick`, `pushsubscriptionchange`), preferències i textos; (4) documentació i verificació manual en dispositius reals (iPhone instal·lat, Android, i els quatre navegadors d'escriptori), perquè cap prova automàtica pot rebre un push real.

**Biblioteca o codi propi: codi propi.** 60–80 línies de criptografia verificables amb els vectors dels RFC, cap dependència nova, cap llicència a revisar i l'enviament passa per `safeFetch`. Alternativa si es prefereix no mantenir criptografia: `@block65/webcrypto-web-push` 2.0.0 (MIT, una dependència MIT, només construeix la petició). `web-push` queda descartada (MPL-2.0).

**Taules** (migració additiva; res d'això existeix avui):

| Taula | Columnes |
|---|---|
| `push_subscriptions` | `id`, `user_id` (FK, cascade), `endpoint` (únic), `p256dh`, `auth`, `vapid_public_key`, `label`, `session_id` (a decidir), `last_success_at`, `last_error`, `created_at`, `updated_at` |
| `push_outbox` | `id`, `notification_id` (FK, cascade), `subscription_id` (FK, cascade), `status` (`pending`/`sent`/`failed`/`gone`), `attempts`, `next_attempt_at`, `expires_at`, `last_error`, `sent_at`, marques de temps |
| `notification_preferences` | columna nova `push boolean` (per defecte `true`), al costat d'`email` |

**Rutes `/api/v1`** (cadascuna amb contracte a `server/contracts/routes.ts` i esquema de resposta):

| Ruta | Què fa |
|---|---|
| `GET /push/config` | `{ enabled, publicKey }`. La clau pública no és secreta |
| `GET /me/push-subscriptions` | Els meus dispositius: `id`, `label`, `createdAt`, `lastSuccessAt`. **Mai** `endpoint` ni claus |
| `POST /me/push-subscriptions` | Registra o actualitza per `endpoint` (idempotent). Errors: `push_not_configured`, `push_endpoint_not_allowed`, `invalid_subscription_keys` |
| `DELETE /me/push-subscriptions/{id}` | Treu un dispositiu meu. Cal valorar `confirm: 'destructive'` (regla de l'assistent) |
| `POST /me/push-subscriptions/{id}/test` | Encua una notificació de prova |
| `PUT /me/notification-preferences/{kind}` (existent) | Accepta també `push` (canvi additiu, compatible) |

Notes d'encaix: registrar una subscripció és cosa d'una persona amb navegador → `personOnly` (un agent no té dispositius), tot i que llistar i treure sí que ha de poder-se fer amb token (integrabilitat). Auditar alta i baixa de dispositius a `audit_events`. El portal de client (els avisos `update_published`, `version_published`, `request_reply`) pot fer servir el mateix mecanisme, però si entra a la v0.25.0 o més tard és **PENDENT** de decidir.

**Enviament.** JSON declaratiu sempre (`web_push: 8030`, `title` = titular traduït amb el nom del recurs, `navigate` = `APP_URL` + `path`, `tag`, `app_badge` = no llegits); `TTL` de 24 h (1 h per a `long_session`); `Urgency: normal`; `Topic` = resum hexadecimal opac; JWT VAPID amb `exp` de 12 h i memòria cau per origen; `sub` = `VAPID_SUBJECT` o, si no n'hi ha, `APP_URL`.

**Llista d'amfitrions:** `fcm.googleapis.com`, `jmt17.google.com`, `updates.push.services.mozilla.com`, `*.push.apple.com`, `*.notify.windows.com` (§4), més `safeFetch` amb `maxRedirects: 0`.

**Claus VAPID:** variables d'entorn generades amb una ordre nova de CLI (i disponible a la imatge, com `whitespring-bootstrap`), documentades a `.env.example` i `docs/deployment.md` amb l'avís «no les canviïs: tothom hauria de tornar a activar les notificacions».

**Logs:** mai l'`endpoint`, les claus, el JWT ni el text; només `id` de fila, tipus, intents i codi.

**Què ha d'acceptar el propietari** (va a `docs/integrations.md` i al text de la UI):

1. Amb el push activat, cada avís surt del servidor cap al servei de push del fabricant del navegador de cada persona: **Apple, Google, Mozilla o Microsoft**. És una dependència externa **opcional**; sense ella l'app funciona igual.
2. El contingut hi passa **xifrat d'extrem a extrem**; aquestes empreses no poden llegir el titular ni el nom del recurs.
3. Sí que veuen metadades: que aquesta instal·lació (IP, clau pública i contacte VAPID) envia un avís a un dispositiu concret, quan, i de quina mida aproximada.
4. No cal cap compte, contracte ni pagament amb cap d'elles.
5. El titular i el nom del recurs es veuran a la pantalla de bloqueig del dispositiu (o text genèric, si es decideix així).
6. El lliurament no està garantit; la safata de l'app continua sent la referència.

**Preguntes obertes per als tiquets:** (a) text amb nom del recurs o genèric a la pantalla de bloqueig; (b) claus VAPID per variable d'entorn o generades i desades; (c) lligar la subscripció a la sessió i què passa quan caduca; (d) portal de client dins o fora d'aquesta versió; (e) valor per defecte de `push` per tipus d'avís (tots activats, o només els urgents).
