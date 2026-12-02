# 02 — Service worker i manifest amb Nuxt

Recerca per a la v0.25.0 (app instal·lable). Data: 2026-12-01. Fonts: MDN, web.dev i developer.chrome.com, les especificacions de Service Worker i Web App Manifest, el blog de WebKit, la documentació de Nuxt i Nitro, el codi de Chromium (`main`) i el codi instal·lat al repositori (`node_modules/nitropack` 2.13.6, `node_modules/nuxt` 4.6.4, `.output/` d'un build existent). Les versions i llicències de paquets surten del registre d'npm consultat avui. No s'ha executat ni mesurat res: tot surt de llegir fonts i codi. El que no s'ha pogut confirmar en una font primària porta la marca **UNVERIFIED**; les més rellevants són el cost real del worker en mòbil (cal mesurar-lo), l'actualització d'icones d'apps ja instal·lades a Chrome d'escriptori, el suport d'icones SVG a Android i iOS, i la compatibilitat de `@vite-pwa/nuxt` 2.x amb Nuxt 4.6.4.

## Resum

- **Per instal·lar n'hi ha prou amb el manifest.** Chromium ja no comprova cap service worker (els codis d'error corresponents són `DEPRECATED` al codi), Safari no en va demanar mai i des de la versió 26 no demana ni manifest. El worker és una decisió d'experiència, no un requisit.
- **Un worker no farà Whitespring més ràpid.** `/_nuxt/` ja surt amb `max-age=31536000, immutable`: la memòria cau HTTP ja evita la xarxa. L'HTML porta dades de l'usuari i l'API és `no-store`: cap dels dos es pot cachejar. L'únic que aporta un worker aquí és una pàgina «sense connexió» pròpia i la base per a notificacions futures.
- **Estratègia proposada:** el worker només respon navegacions (xarxa amb *navigation preload*; si la xarxa falla, pàgina `/offline` precachejada). No toca `/api/**`, `/_nuxt/**`, tipus de lletra ni fitxers.
- **Cost del worker:** arrencar-lo costa ~50 ms a l'escriptori i ~250 ms al mòbil (web.dev). El *preload* fa la petició en paral·lel, però el cost no desapareix del tot. Cal mesurar-lo abans de donar-lo per bo.
- **Actualitzacions:** com que el worker no desa res del build, no cal versionar-lo ni preguntar res a l'usuari (`skipWaiting` + `clients.claim` són segurs). L'avís de «versió nova» surt del mecanisme que Nuxt ja porta (`/_nuxt/builds/latest.json` → `app:manifest:update`).
- **Fitxer:** `public/sw.js` (se serveix a `/sw.js`, abast `/`, sense `Service-Worker-Allowed`). Registre en un plugin `.client.ts`, fora de `import.meta.dev` i després de la càrrega.
- **Manifest:** ruta Nitro `/manifest.webmanifest` construïda amb `getPublicSettings()`; `Content-Type: application/manifest+json`; pública (sense cookies).
- **Icones:** `logoUrl` no serveix d'icona (forma desconeguda). Tres opcions sòlides sense dependències: icones neutres de Whitespring a `public/`, icona pujada per l'administrador (PNG quadrat), o icona generada (SVG, o PNG llis amb `node:zlib`). `sharp` arrossega libvips (LGPL) i `@resvg/resvg-js` i `satori` són MPL-2.0: cap no encaixa amb la regla de llicències.
- **Dues apps al mateix origen (`/` i `/portal`)**: possible amb `id` diferents, però web.dev ho desaconsella i els abasts niats porten problemes. Proposta: una sola app; el `start_url` ja redirigeix cada audiència al seu lloc.
- **Escrit a mà, no `@vite-pwa/nuxt`.** El mòdul resol sobretot el *precache* dels assets del build i un manifest estàtic: justament el que aquí no cal o no encaixa (la marca és per instal·lació i viu a la BD).
- **Lighthouse ja no té categoria PWA** (des de la 12.0). La comprovació es fa al panell *Application* de DevTools; el rendiment es mesura amb `workerStart` i comparant amb i sense worker.
- **Troballa lateral:** el build no genera `.br`/`.gz` (`compressPublicAssets` no està activat). Si el proxy no comprimeix, activar-ho estalvia molt més que qualsevol worker.

## 1. Service worker mínim per a una app Nuxt 4 amb SSR

### Què serveix Nuxt avui i amb quines capçaleres

| Petició | Capçaleres | Font |
|---|---|---|
| `/_nuxt/*` (JS, CSS, `woff2`, amb hash) | `cache-control: public, max-age=31536000, immutable` + `ETag` + `Last-Modified` | `@nuxt/nitro-server/dist/index.mjs:1183-1187` (`maxAge: 31536e3`), `nitropack/dist/core/index.mjs:185-191`, [Nitro: assets](https://nitro.build/config/assets) |
| `/_nuxt/builds/latest.json` | `max-age=1` | `@nuxt/nitro-server/dist/index.mjs:1296-1299` |
| `public/*` (arrel) | cap `Cache-Control` (`maxAge` 0), `ETag` + `Last-Modified` → 304 | `nitropack/dist/core/index.mjs:185`, `nitropack/dist/runtime/internal/static.mjs` |
| HTML renderitzat | cap capçalera de memòria cau; porta el *payload* amb dades de l'usuari | `nuxt.config.ts` |
| `/api/**` | `Cache-Control: no-store` | `nuxt.config.ts` (`routeRules`) |

El build actual té 88 fitxers i 2,2 MB sense comprimir a `.output/public/_nuxt` (el tros més gran, 528 kB; el CSS, 200 kB). El tipus de lletra (DM Sans) i les icones de la UI ja van dins de `/_nuxt/`. `immutable` evita fins i tot la revalidació condicional mentre el recurs és fresc ([MDN: Cache-Control](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control)).

### Estratègia per tipus de petició

| Petició | Estratègia | Motiu |
|---|---|---|
| Navegacions (`request.mode === 'navigate'`) | Xarxa sempre, amb *navigation preload*; si la xarxa falla, `/offline` des de la memòria cau | L'HTML és per usuari i per sessió |
| `/api/**` | No interceptar | `no-store`; dades privades |
| `/_nuxt/**` i tipus de lletra | No interceptar (memòria cau HTTP) | Ja són immutables un any |
| Manifest, icones, `/feeds`, `/oauth`, `/mcp`, fitxers | No interceptar | Res a guanyar |

No interceptar és correcte: si el *handler* no crida `respondWith()`, el navegador fa la petició com si no hi hagués worker ([MDN: respondWith](https://developer.mozilla.org/en-US/docs/Web/API/FetchEvent/respondWith) diu que la crida «prevents the browser's default fetch handling»). El *handler* sí que s'executa per a cada petició de l'abast; l'[API d'encaminament estàtic](https://developer.chrome.com/blog/service-worker-static-routing) (Chrome 123+) permet declarar que tot el que no sigui navegació vagi directe a la xarxa sense despertar el worker. La sintaxi exacta d'una condició «no és navegació» és **UNVERIFIED**.

*Navigation preload* evita que la petició de navegació esperi l'arrencada del worker: s'envia en paral·lel. web.dev dona l'ordre de magnitud de l'arrencada: «around 50ms. On mobile it's more like 250ms», i més de 500 ms en casos extrems ([web.dev](https://web.dev/blog/navigation-preload)). Suport: Chrome 59, Edge 18, Firefox 99, Safari 15.4 (mateixa font). El servidor rep `Service-Worker-Navigation-Preload: true` i el pot ignorar.

### Què no s'ha de cachejar i per què

- **HTML amb dades de l'usuari.** Cache Storage és per origen, no per sessió, i no caduca: «they don't expire unless deleted» ([MDN: Cache](https://developer.mozilla.org/en-US/docs/Web/API/Cache)). Una pàgina desada sobreviu al tancament de sessió i la veuria la persona següent al mateix dispositiu. Trencaria els invariants del portal i de l'àrea personal.
- **Respostes de l'API.** Mateix motiu, i a més «The caching API doesn't honor HTTP caching headers» (mateixa pàgina): el `no-store` no protegeix si el worker hi fa `cache.put`.
- **Fitxers desats** (`private, no-store` a `server/utils/handler.ts`).
- **HTML en general**, encara que fos públic: un HTML vell apunta a trossos que el desplegament nou ja ha esborrat (secció 3).

Si mai es desés res per usuari caldria netejar-ho en tancar sessió. `Clear-Site-Data: "storage"` també dona de baixa els workers ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Clear-Site-Data)). Amb la proposta d'aquest document no hi ha res a netejar.

### El guany real, sense maquillar

- Cachejar `/_nuxt/` al worker no accelera res que la memòria cau HTTP no faci ja. Sí que afegeix l'arrencada del worker i el pas pel *handler*. web.dev en destaca fiabilitat i control, no velocitat sobre un encert de memòria cau HTTP ([web.dev](https://web.dev/articles/service-worker-caching-and-http-caching)). No he trobat cap font primària amb xifres comparatives: **UNVERIFIED**.
- Una «closca offline» tampoc és possible: amb SSR i sessió, sense xarxa no hi ha HTML ni dades. El que queda és una pàgina «sense connexió» autònoma, que no necessita `/_nuxt/`.
- Chrome ja mostra una pàgina offline per defecte a les apps que no en tenen ([Chrome: criteris d'instal·lació](https://developer.chrome.com/blog/update-install-criteria)). El worker només hi afegeix text propi, en català, i el mateix comportament a Safari i Firefox.

```js
// public/sw.js — sketch
const CACHE = 'ws-shell-v1', OFFLINE = '/offline'
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.add(new Request(OFFLINE, { cache: 'reload' }))))
  self.skipWaiting()
})
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  await self.registration.navigationPreload?.enable()
  for (const k of await caches.keys()) if (k.startsWith('ws-') && k !== CACHE) await caches.delete(k)
  await self.clients.claim()
})()))
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return // API, /_nuxt/, files: the browser handles them
  e.respondWith((async () => {
    try { return (await e.preloadResponse) ?? await fetch(e.request) }
    catch { return (await caches.match(OFFLINE)) ?? Response.error() }
  })())
})
```

## 2. Cal un service worker per instal·lar?

No, a cap navegador rellevant a finals de 2026.

| Navegador | Què demana | Service worker | Font |
|---|---|---|---|
| Chrome i Edge (escriptori, Android) | HTTPS; manifest amb `name` o `short_name`, icones, `start_url`, `display`; `prefer_related_applications` absent o `false`; un clic i 30 s de visita per oferir-ho | No | [web.dev](https://web.dev/articles/install-criteria), [MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable) |
| Samsung Internet | Els mateixos camps (MDN) | **UNVERIFIED** | MDN, mateixa pàgina |
| Safari iOS i iPadOS 26 | Res: «there are now zero requirements for "installability" in Safari» | No (mai) | [WebKit 26.0](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/) |
| Safari iOS 16.4–18 | Manifest amb `display: standalone` o `fullscreen` (si no, és un marcador) | No | [WebKit 16.4](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) |
| Safari macOS (Sonoma+) | Res: *Add to Dock* per a qualsevol web | No | MDN |
| Firefox escriptori | MDN: «does not support installing PWAs using a manifest file». Firefox 143 a Windows fixa webs a la barra de tasques (no a la versió de Microsoft Store) | No. Si llegeix el manifest: **UNVERIFIED** | MDN, [Firefox 143](https://www.firefox.com/en-US/firefox/143.0/releasenotes/) |
| Firefox i altres a Android | Drecera a la pantalla d'inici | No | MDN |

Matís de Chrome: el post oficial diu que es va treure el requisit per a la instal·lació des del menú (Chrome 108 mòbil, 112 escriptori) però que «the algorithm that displays the install prompt still requires the presence of a fetch() handler». El codi actual ja no ho fa: a `installable_logging.h` els codis `NO_MATCHING_SERVICE_WORKER` i `NOT_OFFLINE_CAPABLE` són `DEPRECATED`, i `installable_evaluator.cc` només mira origen segur, `start_url`, nom, `display` i icona ([Chromium](https://chromium.googlesource.com/chromium/src/+/main/components/webapps/browser/installable/installable_evaluator.cc), [codis](https://chromium.googlesource.com/chromium/src/+/main/components/webapps/browser/installable/installable_logging.h)). La versió exacta en què va canviar és **UNVERIFIED**. `beforeinstallprompt` només existeix a Chromium ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/How_to/Trigger_install_prompt)); a iOS s'instal·la des del menú de compartir.

## 3. Flux d'actualització

**Com es canvia un worker.** El navegador torna a demanar `/sw.js` en cada navegació dins l'abast i, com a molt tard, cada 24 h; si difereix en un sol byte, instal·la el nou. Per defecte la comprovació se salta la memòria cau HTTP (`updateViaCache` val `imports`). El nou worker espera fins que no queda cap pestanya amb el vell, tret que cridi `skipWaiting()`; `clients.claim()` li dona el control de les pestanyes obertes ([web.dev: cicle de vida](https://web.dev/articles/service-worker-lifecycle), [especificació](https://w3c.github.io/ServiceWorker/)). No s'ha de canviar mai la URL del worker (mateixa font).

**Memòries cau.** Es versionen pel nom i es netegen a `activate`, esborrant només les que portin el prefix propi ([MDN: Cache](https://developer.mozilla.org/en-US/docs/Web/API/Cache), web.dev).

**Aplicat aquí.** El worker proposat no desa cap fitxer del build, de manera que entre desplegaments no canvia i no cal actualitzar-lo. Quan canviï (rarament), `skipWaiting` + `clients.claim` no tenen risc: l'avís habitual de web.dev (un worker nou controlant pàgines carregades amb la versió vella) només importa quan el worker serveix assets o HTML d'una versió concreta.

**La fallada clàssica.** Amb Docker, cada desplegament substitueix `/_nuxt/`: una pestanya oberta amb el build vell demana un tros que ja no existeix. Nuxt ja ho resol sense worker:

- `experimental.emitRouteChunkError` (per defecte `automatic`): si un tros falla en navegar, recarrega la ruta nova ([Nuxt](https://nuxt.com/docs/4.x/guide/going-further/experimental-features)).
- `experimental.appManifest` (activat) i `checkOutdatedBuildInterval` (per defecte 3 600 000 ms): el client demana `/_nuxt/builds/latest.json` cada hora; si l'`id` canvia, emet `app:manifest:update` i la navegació següent és una recàrrega completa (`nuxt/dist/app/plugins/check-outdated-build.client.js`, `chunk-reload.client.js`).

Un worker que cachegés HTML ho empitjoraria: serviria per sempre un HTML que apunta a trossos esborrats. És un altre motiu per no fer-ho.

**Avisar l'usuari.** Una finestra instal·lada pot estar oberta dies. N'hi ha prou amb escoltar el *hook* de Nuxt; no cal el flux `registration.waiting` + `postMessage`.

```ts
// app/plugins/new-version.client.ts — sketch
export default defineNuxtPlugin((nuxtApp) => {
  const ready = useState('new-version', () => false)
  nuxtApp.hook('app:manifest:update', () => { ready.value = true }) // toast with a button → reloadNuxtApp()
})
```

**Variant amb `/_nuxt/` al worker (no proposada).** Caldria un nom de memòria cau per build i, per tant, un worker que canviï a cada desplegament: servit per una ruta Nitro que hi injecti `useRuntimeConfig().app.buildId` (present a `.output/server/chunks/nitro/nitro.mjs`). Aleshores sí que tocaria el flux complet (`updatefound` → `statechange` → `controllerchange`).

**Retirada.** Si mai es vol treure, es publica a la mateixa URL un worker que es dona de baixa i esborra les memòries cau `ws-*`. No s'ha de deixar `/sw.js` en 404 sense fer-ho abans.

## 4. On viu el worker, com es registra i com es manté fora de dev

- **`public/sw.js`.** Nuxt serveix `public/` a l'arrel sense processar-lo ([Nuxt: public](https://nuxt.com/docs/4.x/directory-structure/public)), i l'abast per defecte d'un worker és el directori del seu fitxer ([MDN: register](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register)): `/sw.js` controla tot l'origen. Nitro el serveix abans que el renderitzador (el *middleware* de sessió no hi intervé) amb `Content-Type` de JavaScript, com exigeix l'especificació.
- **Ruta Nitro** (`server/routes/sw.js.get.ts`): només si cal injectar-hi dades (identificador de build). Hauria d'enviar `Content-Type: text/javascript` i `Cache-Control: no-cache`. Que Nitro accepti aquest nom de fitxer: **UNVERIFIED**.
- **No sota `/_nuxt/` ni `/api/`**: l'abast quedaria limitat a aquell directori i caldria `Service-Worker-Allowed: /` ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Service-Worker-Allowed)).
- **Registre:** plugin només de client, després de la càrrega. web.dev: «delay registration until after the load event fires» ([web.dev](https://web.dev/articles/service-workers-registration)). Tornar a cridar `register()` amb la mateixa URL és segur (MDN).

```ts
// app/plugins/sw.client.ts — sketch
export default defineNuxtPlugin(() => {
  if (!('serviceWorker' in navigator)) return
  if (import.meta.dev) { // never in dev; also drop one left by a production preview on the same port
    navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister()))
    return
  }
  onNuxtReady(() => navigator.serviceWorker.register('/sw.js').catch(e => console.error('[sw] register failed', e?.name)))
})
```

- **Proves e2e:** s'executen contra el build de producció, de manera que el worker hi seria actiu. Playwright el bloqueja amb `use: { serviceWorkers: 'block' }` ([Playwright](https://playwright.dev/docs/service-workers)); només l'especificació de la PWA l'hauria de permetre.

## 5. Manifest dinàmic per instal·lació

### Ruta i capçaleres

L'especificació registra `application/manifest+json` i l'extensió `.webmanifest`, i recomana aquest tipus ([W3C](https://w3c.github.io/manifest/)). El manifest es demana sense credencials tret que l'enllaç porti `crossorigin="use-credentials"` ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest)): ha de ser públic, com ja ho és `/api/v1/settings/public`. No pot anar sota `/api/**` sense heretar el `no-store`.

```ts
// server/routes/manifest.webmanifest.get.ts — sketch
export default defineEventHandler(async (event) => {
  setHeader(event, 'Content-Type', 'application/manifest+json; charset=utf-8')
  setHeader(event, 'Cache-Control', 'public, max-age=600')
  return JSON.stringify(buildManifest(await getPublicSettings())) // server/services/pwa.ts, pure and tested
})
// buildManifest → { id: '/', start_url: '/today', scope: '/', display: 'standalone', name, short_name,
//   theme_color: primaryColor, background_color, icons, shortcuts, launch_handler }
```

`theme_color` es pot sobreescriure amb `<meta name="theme-color">` (útil per al mode fosc); `background_color` l'ignoren Safari a iOS i la majoria de navegadors d'escriptori; cap dels dos accepta transparència ni variables CSS ([web.dev](https://web.dev/learn/pwa/web-app-manifest)).

### Memòria cau i actualització del manifest

- Safari 15.4+ el demana a cada càrrega de pàgina ([WebKit 15.4](https://webkit.org/blog/12445/new-webkit-features-in-safari-15-4/)); l'especificació diu el mateix. Un `max-age` curt (minuts) estalvia consultes a la BD i un canvi de marca triga poc a veure's.
- App ja instal·lada a Chrome: revisa el manifest en obrir-la si no ho ha fet en 24 h; a Android pot allargar-ho fins a 30 dies. A l'escriptori aplica canvis de `name`, `short_name`, `display`, `scope`, `shortcuts`, `start_url` i `theme_color`; a Android també `icons` i `background_color` ([web.dev](https://web.dev/articles/manifest-updates)). El mateix article diu que l'escriptori «doesn't yet support changes to icons»; pot haver canviat: **UNVERIFIED**.
- Nom i icones són canvis sensibles: l'especificació demana permís de l'usuari. No s'ha de canviar la URL del manifest (web.dev).

### Icones

- **Mides.** La documentació de Chrome demana 192 px i 512 px. El codi és més laxe: una icona quadrada amb `purpose` `any`, de 144 px o més (o mida `any`), de tipus PNG, SVG o WebP ([Chromium](https://chromium.googlesource.com/chromium/src/+/main/components/webapps/browser/installable/installable_evaluator.cc), [tipus](https://chromium.googlesource.com/chromium/src/+/main/third_party/blink/common/manifest/manifest_icon_selector.cc)). Convé seguir la documentació: 192 i 512 en PNG.
- **`maskable`.** El contingut important ha de cabre en un cercle de radi 40 % de l'amplada. No s'ha de marcar la mateixa imatge com a `any maskable`: «adds unnecessary padding» ([web.dev](https://web.dev/articles/maskable-icon)). Cal una entrada pròpia.
- **SVG.** Chromium l'accepta amb `sizes: "any"`. Que el WebAPK d'Android i la pantalla d'inici d'iOS el facin servir: **UNVERIFIED** (Safari 26.0 anuncia «SVG icon support» sense detallar-ne l'abast).
- **iOS.** Des de Safari 15.4 es fan servir les icones del manifest «when there is no apple-touch-icon defined», i només les que no tenen `purpose` o el tenen a `any`; `apple-touch-icon` té prioritat (WebKit 15.4). Apple el documenta en PNG, 180×180 per a iPhone ([Apple](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariWebContent/ConfiguringWebApplications/ConfiguringWebApplications.html)). Convé afegir-lo igualment. Que iOS ompli de negre la transparència: **UNVERIFIED**.

### Si la instal·lació només té un `logoUrl`

`logoUrl` és una URL externa (`http` o `https`) de forma desconeguda i la UI la pinta com a logotip horitzontal (`h-7 w-auto`). No es pot donar per bona com a icona quadrada.

| Opció | Què cal | A favor | En contra |
|---|---|---|---|
| A. Icones neutres de Whitespring a `public/icons/` (192, 512, maskable 512, `apple-touch-icon` 180) | Quatre PNG al repositori | Zero cost en execució; funciona a tot arreu | Totes les instal·lacions tenen la mateixa icona |
| B. L'administrador puja una icona | Ruta a `/api/v1` que accepta PNG quadrats i en valida la signatura i l'`IHDR`; la UI pot generar les mides amb `canvas` i enviar-les; un agent les envia directament | Marca real; cap dependència al servidor | Una pantalla i una ruta més; cal on desar-les |
| C1. SVG generat (fons `primaryColor` + inicial) servit per una ruta | ~10 línies | Mínim; segueix la marca | La lletra depèn del tipus de lletra del dispositiu; suport SVG parcial (vegeu a dalt); iOS necessita PNG |
| C2. PNG llis generat amb `node:zlib` (`deflateSync` + `zlib.crc32`, Node ≥ 22.2) | ~40 línies, sense dependències | PNG real per a tot arreu, amb el color de marca | Sense lletra (caldria rasteritzar text); només formes geomètriques |

Biblioteques descartades per llicència: `sharp` 0.35.6 és Apache-2.0 però els binaris `@img/sharp-libvips-*` són LGPL-3.0-or-later (i pesen ~19 MB); `@resvg/resvg-js` 2.6.2 i `satori` 0.64.3 són MPL-2.0 (registre d'npm). Qualsevol d'elles caldria elevar-la al propietari.

### Dues apps instal·lables al mateix origen?

- **Regles.** Cada app s'identifica per `id`; un manifest amb un `id` que no coincideix amb cap app instal·lada és una app diferent, «even if it is served from the same URL». `id` es resol contra l'origen de `start_url` i, si falta, val `start_url` ([MDN: id](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/id)). `start_url` ha de ser dins de `scope`; la comparació és per prefix de camí i l'especificació recomana acabar `scope` en `/` (W3C).
- **Recomanació de web.dev.** Orígens separats; al mateix origen «this approach is discouraged», i amb camins niats «the browser won't fully consider these to be distinct» ([web.dev](https://web.dev/articles/building-multiple-pwas-on-the-same-domain)).
- **Problemes concrets aquí.** Les pàgines internes viuen a l'arrel (`/today`, `/tasks`…): l'abast intern ha de ser `/`, que conté `/portal/`. Segons web.dev: les URL del portal pertanyen a totes dues apps, Chrome no ofereix instal·lar la interior si l'exterior ja ho està, notificacions i insígnies es poden atribuir a l'exterior, i cookies, emmagatzematge, permisos i worker es comparteixen. A més, `/login` queda fora de l'abast `/portal/`: l'app del portal obriria l'inici de sessió fora de la finestra de l'app. I `/portal` (sense barra final) no és dins de l'abast `/portal/`.
- **Alternativa simple.** Una sola app (`id: "/"`, `scope: "/"`, `start_url: "/today"`): `app/middleware/auth.global.ts` ja envia els usuaris client a `/portal`. Cost: una redirecció en obrir l'app per als clients, i les dreceres del manifest són les internes.

## 6. Extres del manifest per a una app de temps i planificació

| Membre | Què cal | Suport i notes | Font |
|---|---|---|---|
| `shortcuts` | `name` i `url` dins l'abast; `icons` opcional | Nombre i presentació a criteri del navegador; convé posar-ne poques. No Baseline | [MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/shortcuts) |
| `display_override` | Llista ordenada abans de `display` | Chromium avalua la primera entrada per decidir si l'app és instal·lable. `window-controls-overlay` i `tabbed` demanen feina de CSS: no per ara | [MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/display_override), Chromium |
| `launch_handler` | `client_mode: "navigate-existing"` (o `focus-existing`) | Reutilitza la finestra oberta en lloc d'obrir-ne una altra: adequat per a un temporitzador. Experimental; qui no l'entén l'ignora. Navegadors concrets: **UNVERIFIED** | [MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/launch_handler) |
| `categories` | Llista de paraules (`business`, `productivity`) | Només orientatiu per a botigues: **UNVERIFIED** | [MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest) |
| `screenshots` + `description` | Almenys una captura per `form_factor` (`wide` escriptori, `narrow` mòbil); PNG o JPEG; 320–3840 px; costat llarg ≤ 2,3× el curt; mateixa proporció per `form_factor`; fins a 8 | Activa el diàleg d'instal·lació ric de Chrome (Android i escriptori) | [web.dev](https://web.dev/articles/web-apps/richer-install-ui), [MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/screenshots) |

Les dreceres són enllaços (GET): poden obrir «Avui», «Temps» o «Planificació», però no han d'engegar un temporitzador. `public/landing/app-planning-light.png` (2880×1640) compleix els límits de `wide`; `app-hours-light.png` (1720×656) no (proporció 2,62).

**Badging API.** `navigator.setAppBadge(n)` i `clearAppBadge()`, només en context segur i per a apps instal·lades; també des d'un worker ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Badging_API)). Chrome i Edge: Windows i macOS; a Android no existeix (el sistema posa un punt quan hi ha una notificació) ([Chrome](https://developer.chrome.com/docs/capabilities/web-apis/badging-api)). iOS i iPadOS 16.4+: el recompte es pot posar sempre, però només es veu quan l'usuari ha concedit permís de notificacions (WebKit 16.4). Posar-la des de la pàgina no demana worker; actualitzar-la amb l'app tancada demana Push (FUTUR). El número l'ha de donar el servidor.

## 7. Escrit a mà o `@vite-pwa/nuxt`

| | Escrit a mà | `@vite-pwa/nuxt` |
|---|---|---|
| Què és | Ruta de manifest + `public/sw.js` (~30 línies) + dos plugins de client | Mòdul que genera el worker amb Workbox, *precache* dels fitxers del build, components de manifest, `$pwa` (`needRefresh`, `offlineReady`, `updateServiceWorker`), generador d'icones, suport en dev |
| Manifest | Dinàmic, des de la BD | Configuració de build (`pwa.manifest`): estàtic. Per a marca per instal·lació caldria desactivar-lo i fer la ruta igualment |
| Encaix amb SSR i sessió | Només fa el que cal | El seu valor principal és el *precache* de `/_nuxt/` (2,2 MB aquí) i el flux d'actualització que se'n deriva: el que la secció 1 descarta |
| Cost | Worker < 1 kB; cap dependència | Workbox dins del worker i `workbox-window` al client. Mida real: **UNVERIFIED** (no mesurada) |
| Llicències | — | MIT: `@vite-pwa/nuxt`, `@unplugin-pwa/core`, `@vite-pwa/workbox-build`; Workbox de Google (`workbox-build` 7.4.1) també MIT |
| Manteniment | Propi, poc codi | 2.0.5 publicada el 2026-11-28; la línia 2.0 va néixer el 2026-11-13 (cinc versions en quinze dies) i canvia d'arquitectura: `@unplugin-pwa/core` 0.0.x i un *fork* de Workbox (`@vite-pwa/workbox-*` 8.x) en lloc de `vite-plugin-pwa`. La documentació avisa que «Some details might still be outdated» |
| Nuxt 4 | — | El README diu Nuxt 3/4/5, però la 2.0.5 depèn de `@nuxt/kit ^4.7.0` i el projecte fixa Nuxt 4.6.4: **UNVERIFIED**. La 1.1.1 (2026-02-06) depèn de `@nuxt/kit ^3.9.0` |

Fonts: [README](https://github.com/vite-pwa/nuxt), [documentació](https://unplugin-pwa.netlify.app/frameworks/nuxt), registre d'npm.

**Recomanació: escrit a mà.** El mòdul es guanya el lloc en una SPA o un lloc estàtic amb manifest fix i necessitat real d'offline. Aquí el manifest és dinàmic i no hi ha res del build per precachejar: aportaria dependències noves i joves a canvi de funcions que no es farien servir.

## 8. Rendiment i capçaleres de seguretat

### Com comprovar que la capa PWA no alenteix res

- **Lighthouse ja no audita PWA.** La 12.0 va treure la categoria i remet a la documentació de DevTools ([notes de la versió](https://github.com/GoogleChrome/lighthouse/releases/tag/v12.0.0)). El substitut és el panell *Application*: *Manifest* (errors d'instal·labilitat, zona segura de les icones *maskable*, dreceres, captures) i *Service workers* (*Offline*, *Bypass for network*) ([Chrome DevTools](https://developer.chrome.com/docs/devtools/progressive-web-apps)).
- **Lighthouse (rendiment) no veu el worker**: carrega en fred, sense worker actiu. Cal mesurar visites repetides.
- **Què mesurar**, amb worker i sense (Playwright `serviceWorkers: 'block'`), en build de producció i amb CPU limitada:
  - `PerformanceNavigationTiming`: `workerStart`, `fetchStart`, `responseStart`. `fetchStart - workerStart` és el temps gastat al worker ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceResourceTiming/workerStart)). És la xifra que decideix si el worker es queda.
  - `workerStart` dels recursos de `/_nuxt/` i `/api/`: ha de ser 0 o gairebé (no interceptats).
  - Primera visita: peticions i bytes afegits (`sw.js`, manifest, `/offline`, icones). El registre ha de sortir després de la càrrega.
  - Servidor: la ruta del manifest fa una consulta a la BD; amb `max-age` no s'ha de notar.
  - Mida del bundle de client abans i després (dos plugins petits).
- **Troballa lateral:** `.output/public/_nuxt` no té `.br` ni `.gz`. Nitro serveix variants precomprimides si existeixen (`static.mjs`) i `compressPublicAssets` les genera ([Nitro](https://nitro.build/config/assets)). El `Caddyfile` ja fa `encode zstd gzip`; si Traefik (Dokploy) comprimeix: **UNVERIFIED**.

### Capçaleres

- **`X-Frame-Options: DENY`, `Referrer-Policy`, `X-Content-Type-Options`**: s'apliquen també a `/sw.js` i al manifest per la regla `/**`; no hi interfereixen. `nosniff` obliga que `/sw.js` surti amb tipus JavaScript (Nitro ja ho fa).
- **`Permissions-Policy: camera=(), microphone=(), geolocation=()`**: cap d'aquestes funcions té a veure amb instal·lar, el worker o les insígnies.
- **CSP**: avui no n'hi ha cap de global. Si se n'afegeix una, `worker-src 'self'` (si falta, cau a `child-src`, `script-src` i `default-src`) ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/worker-src)) i `manifest-src 'self'`.
- **`Service-Worker-Allowed`**: no cal amb `/sw.js` a l'arrel.
- **CSRF** (`server/middleware/csrf.ts`): el worker no toca cap petició que no sigui navegació; `Origin` i `Sec-Fetch-Site` arriben igual.
- **Sessió a iOS**: l'app de la pantalla d'inici no comparteix cookies amb Safari, de manera que caldrà tornar a iniciar sessió després d'instal·lar: **UNVERIFIED**.

## Proposta INICIAL per a Whitespring

**Fitxers a afegir**

| Fitxer | Què fa |
|---|---|
| `server/services/pwa.ts` | `buildManifest(publicSettings)`: funció pura, amb proves |
| `server/routes/manifest.webmanifest.get.ts` | Manifest públic, `application/manifest+json`, `max-age` curt |
| `server/routes/offline.get.ts` | HTML autònom «sense connexió» (text de `i18n/locales/ca.json`, CSS en línia, botó de reintentar) |
| `public/sw.js` | Worker de la secció 1: només navegacions |
| `app/plugins/sw.client.ts` | Registre fora de dev, després de la càrrega |
| `app/plugins/new-version.client.ts` | Avís de versió nova amb `app:manifest:update` |
| `public/icons/*` i `public/apple-touch-icon.png` | Icones neutres per defecte (opció A) |
| `app/app.vue` | `<link rel="manifest">`, `apple-touch-icon`, `<meta name="theme-color">` |

**Estratègies.** Navegacions: xarxa amb *preload*, `/offline` si falla. Tota la resta: sense interceptar. Res d'HTML, d'API ni de `/_nuxt/` al worker.

**Flux d'actualització.** Worker estable entre desplegaments (`skipWaiting` + `clients.claim` quan canviï). L'app s'actualitza amb el mecanisme de Nuxt; un avís discret ofereix recarregar. Valorar baixar `checkOutdatedBuildInterval` d'una hora a uns minuts.

**Com arriba la marca al manifest.** `name` i `short_name` de `brandName`, `theme_color` de `primaryColor`, `background_color` del fons clar del tema. Icones: opció A a la v0.25.0; opció B (icona pujada) com a tall següent si el propietari vol marca pròpia a la icona. Si canvia la icona, la `src` porta un paràmetre de versió.

**Una app, no dues.** `id: "/"`, `scope: "/"`, `start_url: "/today"`. Separar el portal demanaria un inici de sessió sota `/portal/` o un subdomini.

**Extres.** `shortcuts` (Avui, Temps, Planificació, Tasques), `launch_handler: { client_mode: "navigate-existing" }`, `categories`. `screenshots` i la insígnia, en un tall posterior.

**Què mesurar abans de tancar.** `fetchStart - workerStart` en navegacions repetides (escriptori i mòbil limitat), peticions i bytes de la primera visita, mida del bundle, panell *Application* sense errors a Chrome, i instal·lació real a Chrome d'escriptori, Android i iOS. Si el worker afegeix un retard apreciable en obrir l'app al mòbil, la v0.25.0 pot sortir només amb manifest i icones: continua sent instal·lable a tot arreu.

**Decisions per al propietari (PENDENT).** Una app o dues; opció d'icona; si el worker «només offline» entra a la v0.25.0 o espera les notificacions; activar `compressPublicAssets`.
