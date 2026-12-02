# 01 — Què pot fer una PWA a cada plataforma

Recerca feta l'1 de desembre de 2026 només amb fonts primàries: MDN (i les seves dades de compatibilitat, `mdn/browser-compat-data`, que també alimenten caniuse), web.dev i developer.chrome.com, chromestatus.com, el blog de WebKit i la documentació d'Apple, Microsoft Learn, l'esborrany del W3C i developer.android.com. Cada afirmació porta l'enllaç de la font que la sosté. **UNVERIFIED** vol dir que no s'ha pogut confirmar amb una font primària; **(fragment)** vol dir que només s'ha vist en un resultat de cerca. No s'ha provat res en dispositius reals. Queden sense verificar, sobretot: si un widget de Windows funciona en una PWA instal·lada des del navegador sense paquet de la Microsoft Store, si una PWA de Chromium comparteix sessió amb el navegador (cap frase explícita trobada), com s'actualitza el manifest a les web apps de Safari a macOS, i l'estat a la UE després del març de 2024 (Apple ja no en parla a la seva pàgina actual).

## Resum

- **Instal·lar no demana service worker.** Cal HTTPS i, als navegadors Chromium, un manifest amb `name` o `short_name`, icones de 192 i 512 px, `start_url` i `display`. Safari no demana res: des d'iOS 26 qualsevol web afegida a la pantalla d'inici s'obre com a web app, i a macOS «Add to Dock» sempre ha funcionat sense manifest.
- **Només Chromium té instal·lació programàtica** (`beforeinstallprompt`, i des de Chrome/Edge 158 `navigator.install()` i `<install>`). A iOS, iPadOS i Safari de macOS la instal·lació és sempre manual: cal explicar-la a la pantalla.
- **Widgets: no a iOS, iPadOS, macOS ni Android.** L'única via documentada és el Widgets Board de Windows 11 amb Edge (membre `widgets` del manifest), marcada com a experimental des d'Edge 108, feta amb Adaptive Cards (no HTML) i descrita per Microsoft com a distribuïda amb un paquet de la Microsoft Store. No encaixa amb una instal·lació per empresa a la seva pròpia URL.
- **Les alternatives als widgets no són uniformes.** `shortcuts`: sí a Android, Windows, macOS i Linux amb Chromium i a Safari de macOS; no a iOS. Insígnia (Badging API): sí a iOS, macOS i Windows; no a Android (el sistema hi posa un punt quan hi ha una notificació) ni a Linux. Web Push: a tot arreu, però a iOS només si la web app és a la pantalla d'inici.
- **A iOS la web app instal·lada no comparteix sessió amb Safari**: cal tornar a iniciar sessió. A macOS, Safari copia les galetes en el moment de crear la web app i després ja no comparteix res.
- **La regla dels 7 dies de Safari no afecta la sessió de Whitespring.** Esborra emmagatzematge escrit per script, no galetes posades pel servidor, i les web apps de la pantalla d'inici en queden exemptes.
- **Els enllaços fora de l'àmbit (`scope`) s'obren en un navegador intern** a mòbil; a iOS aquest navegador té la sessió de Safari, no la de la web app. `window.open()` retorna `null` a iOS.
- **Sense feina en segon pla a Safari**: ni Background Sync ni Periodic Background Sync. El comptador ha de seguir pintant marques del servidor, com ara.
- **Actualitzacions**: el service worker es comprova a cada navegació; a Chrome 144+ els canvis de manifest s'apliquen de seguida excepte nom i icona, que l'usuari ha d'acceptar; a iOS, el manifest nou només arriba reinstal·lant.
- **UE**: Apple va retirar i va restaurar les web apps a iOS 17.4 (març de 2024). Segueixen existint, sempre sobre WebKit. No s'ha trobat cap canvi posterior a fonts primàries.

## Taula comparativa

Llegenda: **sí** · **no** · **parcial** · **?** = no verificat. «Chromium» = Chrome i Edge.

| Capacitat | iOS / iPadOS (Safari i altres) | Android (Chrome) | macOS Safari (Add to Dock) | macOS Chromium | Windows Chromium | Linux Chromium |
|---|---|---|---|---|---|---|
| Instal·lació | manual (Compartir → Afegir a la pantalla d'inici) | avís del navegador o menú; WebAPK | manual (Fitxer → Add to Dock) | icona a la barra d'adreces | icona a la barra d'adreces | icona a la barra d'adreces |
| Avís programàtic | no | sí (`beforeinstallprompt`) | no | sí | sí | sí |
| Finestra pròpia i icona | sí (`standalone`) | sí | sí | sí | sí | sí |
| `shortcuts` | no | sí (3 visibles) | sí (17.4+) | sí | sí (fins a 10) | sí |
| Insígnia (Badging API) | sí (16.4+) | no (punt automàtic) | sí (Sonoma+) | sí | sí | no |
| Web Push | sí, només instal·lada (16.4+) | sí | sí | sí | sí | sí |
| `display_override` / window-controls-overlay | no | no | no | sí (105+) | sí (105+) | sí (105+) |
| `share_target` | no | sí (76+) | no | sí (89+) | sí (89+) | sí (89+) |
| `protocol_handlers` | no | no | no | sí (96+) | sí (96+) | sí (96+) |
| `file_handlers` | no | no | no | sí (102+) | sí (102+) | sí (102+) |
| `launch_handler` | no | ? | no | sí (110+) | sí (110+) | sí (110+) |
| Background Sync / Periodic Sync | no | sí | no | sí | sí | sí |
| Widgets | no | no | no | no | parcial (només Edge, experimental) | no |
| Sessió compartida amb el navegador | no | ? (s'espera que sí) | només la còpia inicial de galetes | ? (s'espera que sí) | ? (s'espera que sí) | ? (s'espera que sí) |

Fonts de la taula: dades de compatibilitat d'MDN per als membres del manifest ([`manifests/webapp`](https://github.com/mdn/browser-compat-data/tree/main/manifests/webapp)) i per a les API ([`api/Navigator.json`](https://github.com/mdn/browser-compat-data/blob/main/api/Navigator.json), `BeforeInstallPromptEvent`, `PushManager`, `WindowControlsOverlay`, `SyncManager`, `PeriodicSyncManager`), consultades l'1/12/2026; les mateixes dades es veuen a [caniuse: web-app-manifest](https://caniuse.com/web-app-manifest) i [caniuse: BeforeInstallPromptEvent](https://caniuse.com/mdn-api_beforeinstallpromptevent). Les dades d'MDN marquen Chrome per a Android com a «igual que l'escriptori» per a `launch_handler` i `display_override`; no s'ha comprovat en un dispositiu, per això el «?».

## 1. Instal·lació

**Requisits comuns.** HTTPS (o `localhost`). El service worker no és requisit: «While not a requirement for a PWA to be installable…» ([MDN, Making PWAs installable](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable), modificada el 6/10/2026). Als navegadors Chromium el manifest ha de tenir `name` o `short_name`, `icons` amb 192 px i 512 px, `start_url`, `display` o `display_override`, i `prefer_related_applications` absent o `false` (mateixa pàgina). Chrome, a més, només ofereix la instal·lació si l'usuari ha fet clic a la pàgina i hi ha passat 30 segons ([web.dev, install criteria](https://web.dev/articles/install-criteria)).

**iOS i iPadOS.**
- Manual: menú Compartir → «Afegir a la pantalla d'inici». No hi ha avís del navegador ([web.dev, Installation](https://web.dev/learn/pwa/installation)); `beforeinstallprompt` «is not supported on iOS» ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)).
- Des d'iOS 16.4 es pot fer des de Safari, Chrome, Edge, Firefox i Orion (MDN, mateixa pàgina; [WebKit, 16.4](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)).
- Des d'iOS 26, tota web afegida a la pantalla d'inici s'obre com a web app per defecte, amb manifest o sense; l'usuari pot desactivar «Open as Web App». Si hi ha manifest, les seves icones es fan servir ([WebKit, Safari 26.0](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)).
- Només hi ha el mode `standalone`; `minimal-ui` cau a drecera de navegador i `fullscreen` cau a `standalone` ([web.dev, Installation](https://web.dev/learn/pwa/installation)).
- La mateixa web es pot instal·lar diverses vegades, cada còpia amb emmagatzematge propi (web.dev, mateixa pàgina).

**Android.** Chrome en dispositius amb Google Mobile Services i Samsung Internet en dispositius Samsung instal·len la PWA com a WebAPK (paquet generat per un servidor de confiança, amb icona al llançador i a Configuració → Aplicacions). Firefox, Edge, Opera i Chrome sense GMS només creen una drecera que obre el navegador ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable); [web.dev](https://web.dev/learn/pwa/installation)). Hi ha `beforeinstallprompt` (dades d'MDN).

**macOS.**
- Safari: Fitxer → «Add to Dock» (o Compartir → «Add to Dock»), a macOS Sonoma 14 o posterior, amb manifest o sense ([Apple Support](https://support.apple.com/en-us/104996); [WebKit, Safari 17.0](https://webkit.org/blog/14445/webkit-features-in-safari-17-0/)). Sense avís programàtic.
- Chrome i Edge: instal·len PWA amb manifest a tots els sistemes d'escriptori suportats, amb una icona d'instal·lació a la barra d'adreces ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable); [web.dev](https://web.dev/learn/pwa/installation)).

**Windows i Linux.** Chrome i Edge, igual que a macOS. Firefox «does not support installing PWAs using a manifest file» (MDN). Firefox per a Windows té «web apps» a la barra de tasques des de la versió 143 ([Mozilla Support](https://support.mozilla.org/en-US/kb/web-apps-firefox-windows)) **(fragment)**: la pàgina no s'ha pogut llegir sencera.

**Instal·lació programàtica (només Chromium).**
- `beforeinstallprompt`: Chrome, Edge i Samsung Internet; no a Safari ni a Firefox (dades d'MDN, [caniuse](https://caniuse.com/mdn-api_beforeinstallpromptevent)).
- Web Install API: `navigator.install()` i l'element `<install>` arriben a Chrome 158 ([notes de Chrome 158](https://chromestatus.com/release-notes/158)) i a Edge 158 ([notes d'Edge 158](https://learn.microsoft.com/en-us/microsoft-edge/web-platform/release-notes/158)). L'usuari sempre ha de confirmar-ho i `navigator.install()` s'ha de cridar des d'un clic ([guia de Chrome](https://developer.chrome.com/docs/modern-web-guidance/guides/pwa/install-web-app), actualitzada el 8/11/2026). No existeix a Safari ni a Firefox (dades d'MDN). Si funciona a Chrome per a Android: **UNVERIFIED**.

## 2. Què obté una PWA instal·lada

- **Finestra pròpia i icona**: a totes les plataformes. A iOS apareix a la pantalla d'inici, a Spotlight i a la Biblioteca d'apps ([web.dev](https://web.dev/learn/pwa/installation)); a macOS amb Safari, al Dock, al Launchpad i a Spotlight ([WebKit, Safari 17.0](https://webkit.org/blog/14445/webkit-features-in-safari-17-0/)); a Android amb WebAPK, al llançador.
- **`shortcuts`** ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/shortcuts)): Chrome per a Android 84+, Chrome i Edge d'escriptori 96+ (a Windows des de la 85), Safari de macOS 17.4+; **no** a Safari d'iOS ni a Firefox (dades d'MDN). A Safari de macOS surten al menú Fitxer i al menú contextual del Dock ([WebKit, Safari 17.4](https://webkit.org/blog/15063/webkit-features-in-safari-17-4/)). A Windows són Jumplists (clic dret a la icona de la barra de tasques o de l'Inici) ([Microsoft Learn](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/shortcuts)). Windows en mostra fins a 10 i Chrome per a Android només 3: cal ordenar-les per prioritat ([web.dev, app shortcuts](https://web.dev/articles/app-shortcuts)).
- **Insígnia a la icona** ([MDN, Badging API](https://developer.mozilla.org/en-US/docs/Web/API/Badging_API)):
  - Chrome i Edge: Windows i macOS des de la 81; Linux no («Linux offers no universal badging API on the operating system level», dades d'MDN).
  - Android: «the Badging API is not supported»; el sistema mostra un punt a la icona quan hi ha una notificació sense llegir ([Chrome, Badging API](https://developer.chrome.com/docs/capabilities/web-apis/badging-api)).
  - iOS i iPadOS 16.4+, només per a web apps de la pantalla d'inici; la insígnia es veu quan l'usuari ha donat permís de notificacions ([WebKit, 16.4](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)).
  - Safari de macOS: web apps a Sonoma o posterior; el permís de notificacions s'ha de donar dins la web app, no a Safari ([Apple Support](https://support.apple.com/en-us/104996)).
- **Web Push**: Chrome, Edge i Firefox a escriptori i Android; Safari de macOS 16+ (Ventura); a iOS i iPadOS 16.4+ **només** per a web apps afegides a la pantalla d'inici, i el permís s'ha de demanar en resposta a una acció de l'usuari (dades d'MDN; [WebKit, 16.4](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). Safari 18.4 afegeix Declarative Web Push, que no necessita service worker, per a web apps de la pantalla d'inici ([WebKit, Safari 18.4](https://webkit.org/blog/16574/webkit-features-in-safari-18-4/)).
- **`display_override` i window-controls-overlay** ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/display_override)): només Chrome i Edge d'escriptori (105+). Safari no suporta `display_override`; el seu `display` només admet `standalone` i `browser` (dades d'MDN).
- **`share_target`** ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target)): Chrome per a Android 76+ i Chrome d'escriptori 89+; la web app ha d'estar instal·lada ([Chrome, Web Share Target](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target)). No a Safari. Les fonts diuen «desktop» sense desglossar per sistema: que funcioni igual a Windows, macOS i Linux queda **UNVERIFIED**.
- **`protocol_handlers`** (Chrome/Edge d'escriptori 96+) i **`file_handlers`** (102+): no a Android ni a Safari (dades d'MDN; [protocol_handlers](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/protocol_handlers), [file_handlers](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/file_handlers)).
- **`launch_handler`** ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/launch_handler)): Chrome/Edge 110+, experimental; no a Safari ni a Firefox.
- **Enllaços cap a la web app des d'altres apps (macOS Sequoia, Safari 18)**: un enllaç que coincideix amb el `scope` s'obre a la web app en lloc del navegador per defecte; sense `scope`, compta l'amfitrió de la pàgina amb què es va crear ([WebKit, Safari 18.0](https://webkit.org/blog/15865/webkit-features-in-safari-18-0/)).

## 3. Widgets

**iOS, iPadOS i macOS: no.** Els widgets, les Live Activities i els controls es fan amb WidgetKit i ActivityKit, que són marcs per a apps natives: «Extend the reach of your app by creating widgets, watch complications, Live Activities, and controls» ([Apple, WidgetKit](https://developer.apple.com/documentation/widgetkit)). Cap de les notes de WebKit de Safari 26.0 a 27.2 esmenta widgets ni Live Activities per a web apps ([Safari 26.0](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/), [Safari 27.0](https://webkit.org/blog/18325/webkit-features-for-safari-27-0/), [Safari 27.2](https://webkit.org/blog/18515/webkit-features-for-safari-27-2/)). És una conclusió per absència: no hi ha cap frase d'Apple que digui «les web apps no poden tenir widgets».

**Android: no.** Un widget d'Android necessita un `AppWidgetProviderInfo` i una classe `AppWidgetProvider` declarats al manifest de l'aplicació nativa ([Android Developers](https://developer.android.com/develop/ui/views/appwidgets)). El manifest web no té cap membre per a això a Chrome: `widgets` no surt ni a l'[esborrany del W3C](https://www.w3.org/TR/appmanifest/) (versió de l'1/12/2026) ni a les [dades d'MDN](https://github.com/mdn/browser-compat-data/tree/main/manifests/webapp). Que un WebAPK no pugui portar un widget és una deducció d'aquestes fonts, no una frase literal: **UNVERIFIED**. Fer-ne un exigiria una app Android nativa que embolcalli la web, cosa que ja no és una PWA.

**Windows 11: sí, amb condicions.**
- Què és: una PWA defineix widgets per al Widgets Board amb el membre `widgets` del manifest; el service worker els pinta i en rep les accions (`widgetinstall`, `widgetclick`, `self.widgets.updateByTag`) i es refresquen amb Periodic Background Sync ([Microsoft Learn, PWA widgets](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/widgets), actualitzada el 2/9/2026).
- No és la web: «The Windows 11 Widgets Board requires widgets to be built by using Adaptive Card templates instead of HTML and JavaScript». Cal dissenyar-lo a part.
- Estat: Microsoft el va presentar com a «experimental support» a Edge 108 ([What's new in PWAs](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/whats-new/pwa)) i no s'ha trobat cap nota que el tregui d'experimental. Segueix documentat i sense avís de retirada: la guia general de widgets de Windows (data 23/10/2026) encara llista «Add a widget for an existing Progressive Web App (PWA)» com a camí propi ([Microsoft Learn, Windows widgets](https://learn.microsoft.com/en-us/windows/apps/develop/widgets/)). L'[explainer d'Edge](https://github.com/MicrosoftEdge/MSEdgeExplainers/blob/main/PWAWidgets/README.md) diu «Active». No és un estàndard: no és al W3C ni a MDN.
- Distribució: la documentació parla de lliurar-lo «via the Microsoft Store» empaquetant amb PWABuilder, i per provar-lo en local demana instal·lar WinAppSDK 1.2 i activar el mode de desenvolupador. Si un usuari normal veu els widgets d'una PWA instal·lada directament des d'Edge, sense paquet de la Store: **UNVERIFIED**. Un informe no primari d'octubre de 2026 diu que no ([incidència a GitHub](https://github.com/dhammagift/dg-apps/issues/65)).
- Només Edge: la documentació és d'Edge; no s'ha trobat suport a Chrome.

**Conclusió per a Whitespring.** Cada empresa té la seva instal·lació a la seva URL; un paquet de la Microsoft Store per instal·lació no és raonable. Els widgets queden fora.

## 4. Límits per a una app autenticada

**Sessió: compartida o no.**
- iOS i iPadOS: «When a user opens the installed icon, no storage is shared with Safari. If your PWA needs a login, the user will need to log in again» ([web.dev, Detection](https://web.dev/learn/pwa/detection)). Apple descriu el mateix com a «isolation of storage» ([pàgina d'Apple sobre la DMA, còpia arxivada del 16/3/2024](https://web.archive.org/web/20240316062414/https://developer.apple.com/support/dma-and-apps-in-the-eu)).
- macOS amb Safari: en crear la web app, Safari hi copia les galetes, de manera que qui tenia sessió a Safari la conserva; no copia cap altre emmagatzematge i després ja no es comparteix res ([WebKit, Safari 17.0](https://webkit.org/blog/14445/webkit-features-in-safari-17-0/); [Apple Support](https://support.apple.com/en-us/104996)).
- Chrome i Edge (escriptori i Android): la PWA queda lligada al navegador que la va instal·lar, i instal·lar-la des d'un altre navegador dona dues instàncies que no comparteixen dades ([MDN, Installing](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing)). Que la PWA comparteixi galetes amb el perfil del navegador que la va instal·lar és el comportament esperat, però no s'ha trobat cap frase primària que ho digui: **UNVERIFIED**.

**Regla dels 7 dies (ITP) i caducitat de galetes.**
- Safari esborra l'emmagatzematge escrit per script (IndexedDB, LocalStorage, registres i memòries cau de service worker, galetes creades amb JavaScript) després de 7 dies d'ús de Safari sense interacció amb el lloc ([WebKit, 2020](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)).
- Les web apps de la pantalla d'inici en queden exemptes: «The first-party domain of home screen web applications is exempt from ITP's 7-day cap on all script-writeable storage» ([WebKit, Tracking Prevention](https://webkit.org/tracking-prevention/)). Si l'exempció val igual per a les web apps del Dock de macOS: **UNVERIFIED**.
- «Cookies set by server are exempt from this eviction» ([MDN, Storage quotas and eviction criteria](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)). ITP només limita a 7 dies les galetes de servidor en casos de CNAME o adreça IP de tercers ([WebKit, Tracking Prevention](https://webkit.org/tracking-prevention/)). La galeta de sessió de Whitespring la posa el servidor: no hi entra.

**Quotes i desallotjament.**
- WebKit (Safari 17+): fins al 60 % del disc per origen i 80 % en total; una web app de la pantalla d'inici té la mateixa quota que al navegador. Quan falta espai, s'esborren orígens sencers per ordre de menys ús recent. `navigator.storage.persist()` es concedeix amb heurístiques, entre elles que el lloc sigui una web app de la pantalla d'inici ([WebKit, Updates to Storage Policy](https://webkit.org/blog/14403/updates-to-storage-policy/)).
- Chromium: fins al 60 % del disc per origen. Firefox: el 10 % del disc o 10 GiB ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)).

**Segon pla.** Background Sync i Periodic Background Sync només existeixen a Chromium; Safari i Firefox no els tenen (dades d'MDN; [MDN, Periodic Background Sync](https://developer.mozilla.org/en-US/docs/Web/API/Web_Periodic_Background_Synchronization_API)). A iOS, l'única manera documentada de despertar la web app tancada és una notificació push. Altres límits d'execució en segon pla d'iOS: **UNVERIFIED**.

**Enllaços fora del `scope`.** S'obren en un navegador intern sobre la finestra, amb barra d'adreces fixa i opció d'obrir-ho al navegador. A iOS és SafariViewController, aïllat de l'emmagatzematge de la web app: hi surt la sessió de Safari, no la de la web app. A escriptori, `target="_blank"` obre el navegador; a mòbil no hi ha manera de forçar-ho. `window.open()` dins una web app d'iOS retorna `null` ([web.dev, Window management](https://web.dev/learn/pwa/windows)).

**OAuth i redireccions.** Quan el flux surt del `scope`, s'obre el navegador intern; quan el proveïdor redirigeix de tornada a una URL dins el `scope`, el navegador intern es tanca i la finestra principal navega a aquella URL (web.dev, mateixa pàgina). Afecta la connexió amb Google Calendar; l'inici de sessió propi de Whitespring no surt del `scope`.

## 5. Actualitzacions

- **Service worker.** El navegador en busca una versió nova a cada navegació dins l'àmbit, i en esdeveniments com `push` si fa més de 24 hores de l'última comprovació. Es considera nou si canvia un sol byte. El nou espera fins que l'antic deixa de controlar pàgines, tret que cridi `skipWaiting()` ([web.dev, service worker lifecycle](https://web.dev/articles/service-worker-lifecycle)).
- **Manifest a Chrome 144 o posterior.** Els canvis s'apliquen de seguida excepte el nom i la icona, que es desen a part i l'usuari revisa des del menú de tres punts («Review app update»); els pot ignorar. Chrome ja no descarrega les icones per comparar-les: per canviar una icona cal canviar-ne la URL o les metadades al manifest ([Chrome, 21/1/2026](https://developer.chrome.com/blog/improvements-to-web-app-updates)).
- **Manifest a Chrome per a Android (WebAPK).** Chrome compara el manifest com a màxim un cop cada 24 hores i demana un WebAPK nou quan les finestres de la PWA són tancades i el dispositiu està endollat i amb Wi-Fi. Si no pot obtenir el manifest, pot esperar 30 dies ([web.dev, manifest updates](https://web.dev/articles/manifest-updates)). Aquesta pàgina és anterior a Chrome 144 i la part d'escriptori ha quedat superada pel punt anterior.
- **Identitat.** No s'ha de canviar el nom ni la ubicació del fitxer de manifest. Canviar `start_url` exigeix tenir `id` definit ([web.dev, manifest updates](https://web.dev/articles/manifest-updates)).
- **iOS i iPadOS.** «The only way to get the new manifest metadata is to re-install the app from the browser» ([web.dev, Update](https://web.dev/learn/pwa/update)). El contingut i el service worker sí que s'actualitzen com a qualsevol web.
- **Safari a macOS.** Com arriben els canvis de manifest a una web app del Dock: **UNVERIFIED** (cap font consultada en parla).

## 6. iOS a la UE

- A les betes d'iOS 17.4 (principis de 2024), Apple va retirar les web apps de la pantalla d'inici a la UE i ho va justificar amb la DMA: donar-hi suport amb motors alternatius exigia una arquitectura d'integració que no existia.
- Abans de publicar iOS 17.4 ho va desfer: «we will continue to offer the existing Home Screen web apps capability in the EU. This support means Home Screen web apps continue to be built directly on WebKit and its security architecture», amb retorn de la funció a iOS 17.4 ([pàgina d'Apple, còpia arxivada del 16/3/2024](https://web.archive.org/web/20240316062414/https://developer.apple.com/support/dma-and-apps-in-the-eu)).
- Conseqüència: a la UE les web apps funcionen com a la resta del món, i sempre amb WebKit, encara que s'hagin afegit des d'un altre navegador.
- Estat a finals de 2026: la [pàgina actual d'Apple](https://developer.apple.com/support/dma-and-apps-in-the-eu/) ja no conté aquest apartat, i la de [motors alternatius](https://developer.apple.com/support/alternative-browser-engines/) no parla de web apps. Les notes de Safari 26.0 («every site can be a web app on iOS and iPadOS») no fan cap excepció regional ([WebKit](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)). No s'ha trobat cap declaració primària posterior al març de 2024: que no hi hagi cap diferència a la UE amb iOS 27 és el més probable però queda **UNVERIFIED**.

## Proposta INICIAL per a Whitespring

**Què hauria de declarar el manifest** (servit pel servidor a partir de la configuració de marca, no un fitxer fix):
- `id` estable, `name`, `short_name`, `lang`, `start_url` i `scope` dins la mateixa instal·lació, `display: "standalone"`.
- `icons` de 192 i 512 px (PNG) amb la icona configurada, `theme_color` i `background_color` de la marca.
- `shortcuts` cap a les pantalles d'ús diari, ordenades per prioritat (Android només en mostra 3).
- Una URL de manifest que no canviï mai. Si canvia la icona, ha de canviar la URL de la icona.

**Què no hauria de declarar ara:** `widgets`, `display_override` amb window-controls-overlay, `share_target`, `file_handlers`, `protocol_handlers`, `launch_handler`. Cap té un cas d'ús al MVP i cap funciona a Safari.

**Service worker.** No cal per instal·lar. Si se n'hi posa un, no ha de desar a la memòria cau HTML ni respostes de l'API d'un usuari autenticat. Les notificacions push són una decisió a part: passen pel servei de push del fabricant del navegador (no comprovat en aquesta recerca) i, per tant, cal elevar-la al propietari com a dependència externa.

**Instal·lació a la UI.** Un botó «Instal·la» on hi ha `beforeinstallprompt` o `navigator.install()`; a iOS, iPadOS i Safari de macOS, una explicació dels passos manuals. Tot amb i18n i accessible amb teclat.

**Què es pot prometre per plataforma.**

| Plataforma | Es pot prometre | Cal avisar |
|---|---|---|
| iPhone i iPad | Icona a la pantalla d'inici, finestra pròpia sense barra del navegador | Instal·lació manual; cal iniciar sessió de nou dins l'app; sense dreceres a la icona |
| Android (Chrome) | Instal·lació amb un toc, icona al llançador, dreceres en mantenir premuda la icona | Sense insígnia numèrica |
| macOS (Safari) | App al Dock, dreceres al Dock i al menú Fitxer, sessió conservada en crear-la | Instal·lació manual |
| macOS, Windows i Linux (Chrome o Edge) | Instal·lació amb un clic, finestra pròpia, dreceres a la icona | A Linux, sense insígnia |

**Què NO s'ha de prometre.**
- Widgets a la pantalla d'inici o a l'escriptori, a cap plataforma.
- Live Activities ni cap comptador viu fora de l'app.
- Funcionament sense connexió.
- Que la icona o el nom s'actualitzin sols: a iOS cal reinstal·lar i a Chrome l'usuari ho ha d'acceptar.
- Insígnia o notificacions push: no formen part d'aquesta versió si no es decideix expressament.

**Per provar abans de tancar la versió:** inici de sessió dins la web app instal·lada a iOS; la connexió OAuth de Google Calendar des de la web app a iOS i Android; la còpia de sessió en fer «Add to Dock»; si la PWA de Chrome comparteix sessió amb el navegador.
