# 04 — Widgets i apps natives

> **Nota.** Recerca feta l'1 de desembre de 2026 contra fonts primàries: documentació d'Apple (developer.apple.com, App Store Review Guidelines), Android Developers i ajuda de Play Console, Microsoft Learn, documentació i repositoris oficials de Tauri, Capacitor, Bubblewrap i Electron, i la documentació pròpia de projectes autoallotjats comparables (Nextcloud, Mattermost, Bitwarden, Home Assistant, ntfy). Els textos normatius estan **parafrasejats en català**, amb l'enllaç al costat. Els **fets documentats** porten enllaç; les **estimacions** (esforç, risc, recomanacions) són meves i ho diuen. El que no he pogut confirmar en una font primària està marcat **UNVERIFIED** i recollit al final (§7). No hi ha cap dada treta només d'un fragment de cercador.

## Resum

- **Cap plataforma mòbil deixa que un PWA posi un widget.** A iOS/iPadOS un widget és una extensió WidgetKit escrita en SwiftUI dins d'una app nativa; a Android és un `AppWidgetProvider`/Glance en Kotlin dins d'un APK. L'única excepció documentada és **Windows 11**, on un PWA pot definir widgets al manifest.
- **El comptador no necessita refrescos**: iOS (`Text(timerInterval:)`), Android (`Chronometer` a `RemoteViews` i a les notificacions) pinten el temps que corre a partir d'un instant inicial. El que sí que necessita dades fresques és **saber si el temporitzador s'ha aturat o canviat des d'un altre lloc**.
- **Sense push, el widget pot quedar desfasat**: iOS dona normalment 40–70 recàrregues al dia (cada 15–60 min); Android no baixa de 30 min (`updatePeriodMillis`) o 15 min (WorkManager). Prémer un botó del widget sempre el recarrega.
- **El push natiu és del publicador, no de cada instal·lació**: APNs i FCM s'autentiquen amb claus lligades a l'app publicada. Un producte autoallotjat necessita un **relay del publicador** (com fan Nextcloud, Bitwarden, Mattermost i Home Assistant), UnifiedPush (només Android/Linux) o renunciar al push.
- **Els shells amb web view no estalvien el codi natiu del widget** i hi afegeixen risc: Capacitor diu que `server.url` no és per a producció; Tauri diu que no suporta SSR; un Trusted Web Activity exigeix Digital Asset Links al domini de cada empresa.
- **Botigues**: Apple demana que l'app sigui més que un lloc web empaquetat (4.2) i un compte de demostració amb el servidor engegat (2.1); Google no admet web views d'un lloc sense permís del propietari i demana credencials per revisar. Les apps «escriu la URL del teu servidor» existeixen a l'App Store (Nextcloud, Home Assistant), però són apps amb funció nativa.
- **Costos fixos**: Apple 99 USD/any (organització: entitat legal + D-U-N-S gratuït); Google Play 25 USD un sol cop (organització: D-U-N-S; compte personal nou: 12 provadors durant 14 dies); Microsoft Store sense quota i amb signatura gratuïta per a MSIX; fora de la Store, signatura de codi de pagament.
- **Camí creïble més barat cap a un widget de temporitzador (estimació)**: una **app companya petita** (inici de sessió + temporitzador + widget) que parla amb `/api/v1`, amb el PWA com a app principal. Primera plataforma proposada: **iOS** si l'equip fa servir iPhone (el mateix codi Swift serveix per a iPad, widget d'escriptori de Mac i barra de menús); **Android** si no.
- **Abans de res natiu**: esprémer el PWA (dreceres, insígnia, Web Push) i decidir amb el propietari el relay de push, la instància de demostració i el compte de desenvolupador.

## Què necessita un widget de temporitzador a cada plataforma

| Plataforma | Superfície | Què cal (documentat) | Codi natiu inevitable | Dades fresques |
|---|---|---|---|---|
| iOS / iPadOS | Pantalla d'inici, pantalla de bloqueig, StandBy | App nativa + extensió WidgetKit (SwiftUI); botons amb App Intents (iOS 17) | Swift: vistes, `TimelineProvider`, intents, client HTTP, clauer compartit | Pressupost 40–70/dia; recàrrega garantida després d'un botó; push de WidgetKit (iOS 26) via APNs |
| iOS | Live Activity / Dynamic Island | ActivityKit a la mateixa extensió; s'inicia amb l'app en primer pla, amb un `LiveActivityIntent` o per push | Swift | Des de l'app o per APNs; màxim 8 h actives (+4 h a la pantalla de bloqueig) |
| iOS | Centre de control, botó d'acció | Control (`ControlWidget`, iOS 18) a l'extensió | Swift | En interactuar, a petició de l'app o per APNs |
| Android | Pantalla d'inici | `AppWidgetProvider` o Jetpack Glance | Kotlin: widget, receptor d'accions, worker, client HTTP | ≥30 min (`updatePeriodMillis`) o ≥15 min (WorkManager); en tocar; FCM |
| Android | Notificació en curs, Live Update (Android 16), tile de Quick Settings | Notificació `ongoing` amb fins a 3 accions i cronòmetre; `TileService` | Kotlin | Quan l'app la torna a publicar |
| macOS | Escriptori / Centre de notificacions | WidgetKit (macOS 11; botons a macOS 14) en una app de Mac; o el widget de l'iPhone via Continuïtat | Swift (o cap, si n'hi ha prou amb el widget de l'iPhone) | Com iOS |
| macOS | Barra de menús | App nativa: `MenuBarExtra` (macOS 13) o icona de safata de Tauri amb títol | Swift, o Rust/JS amb Tauri | La pròpia app (pot fer polling o SSE) |
| Windows 11 | Widgets Board | PWA: membre `widgets` del manifest + Adaptive Cards + service worker. Natiu: app empaquetada amb `IWidgetProvider` | Cap (PWA) / C# o C++ (natiu) | Service worker (`periodicsync`, push, clic) |
| Windows | Safata del sistema | App nativa (Tauri o Electron en donen l'API) | Rust/JS amb Tauri | La pròpia app |

## 1. Widgets per plataforma

### 1.1 iOS i iPadOS

**WidgetKit.** Un widget es construeix amb SwiftUI dins d'una *widget extension* que s'afegeix com a *target* a una app a Xcode; el codi corre en un procés separat de l'app i no està actiu contínuament ([Creating a widget extension](https://developer.apple.com/documentation/widgetkit/creating-a-widget-extension), [Keeping a widget up to date](https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date)). WidgetKit existeix des d'iOS 14 i macOS 11; les famílies de pantalla de bloqueig (`accessoryRectangular`, etc.) des d'iOS 16 ([WidgetKit](https://developer.apple.com/documentation/widgetkit), [accessoryRectangular](https://developer.apple.com/documentation/widgetkit/widgetfamily/accessoryrectangular)).

**Pressupost de recàrregues.** Per a un widget que l'usuari mira sovint, el pressupost diari és típicament de 40 a 70 recàrregues, és a dir, una cada 15–60 minuts; les entrades de la línia de temps han d'estar separades uns 5 minuts com a mínim. No compten contra el pressupost, entre d'altres: les recàrregues amb l'app en primer pla i les que segueixen un App Intent executat des del widget. A StandBy el sistema refresca a un ritme propi que tampoc compta ([Keeping a widget up to date](https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date)).

**Temps que corre sense recarregar.** Un widget pot mostrar un comptador que continua avançant encara que l'extensió no s'executi ([Displaying dynamic dates](https://developer.apple.com/documentation/widgetkit/displaying-dynamic-dates); `Text(timerInterval:…)` des d'iOS 16, [referència](https://developer.apple.com/documentation/swiftui/text/init%28timerinterval:pausetime:countsdown:showshours:%29)). Per a Whitespring: n'hi ha prou amb l'instant d'inici que retorna `GET /api/v1/timer`.

**Dades d'un servidor remot.** L'extensió pot fer peticions de xarxa mentre està activa (en generar la línia de temps), però amb recursos limitats; Apple recomana sessions `URLSession` en segon pla ([Making network requests in a widget extension](https://developer.apple.com/documentation/widgetkit/making-network-requests-in-a-widget-extension)). Des d'iOS 26 hi ha **push de WidgetKit**: el servidor envia per APNs una notificació de tipus `widgets` que fa recarregar la línia de temps; el sistema també la pressuposta i l'entrega de manera oportunista ([Updating widgets with WidgetKit push notifications](https://developer.apple.com/documentation/widgetkit/updating-widgets-with-widgetkit-push-notifications), [WidgetPushHandler](https://developer.apple.com/documentation/widgetkit/widgetpushhandler)).

**Widgets interactius (iOS 17, macOS 14).** Botons i interruptors executen un App Intent sense obrir l'app; per defecte l'intent corre al procés de l'extensió i, quan `perform()` acaba, el sistema recarrega sempre la línia de temps. En un dispositiu bloquejat els botons no actuen fins que la persona es desbloqueja ([Adding interactivity to widgets and Live Activities](https://developer.apple.com/documentation/widgetkit/adding-interactivity-to-widgets-and-live-activities), [`Button(intent:)`](https://developer.apple.com/documentation/swiftui/button/init%28intent:label:%29)). Per a Whitespring: «Atura» seria un intent que fa `POST /api/v1/timer/stop` amb `Idempotency-Key`.

**Live Activities i Dynamic Island (ActivityKit, iOS 16.1).** Es defineixen a la mateixa extensió però no són widgets: no tenen línia de temps. Fets documentats ([Displaying live data with Live Activities](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities)):
- S'inicien des de l'app **en primer pla**; es poden actualitzar o acabar en segon pla; també es poden iniciar en segon pla des d'un intent `LiveActivityIntent` (per exemple, un control del Centre de control).
- **Durada**: fins a 8 hores activa; després el sistema l'acaba i la treu de la Dynamic Island, i pot quedar fins a 4 hores més a la pantalla de bloqueig (12 h en total).
- No poden accedir a la xarxa; les dades (estàtiques + dinàmiques) no poden passar de 4 KB.
- Poden portar botons a la presentació expandida i a la de pantalla de bloqueig.
- **Per push**: ActivityKit dona *push tokens* per actualitzar i acabar una activitat per APNs, i un *push-to-start token* (iOS 17.2) per iniciar-la remotament; hi ha un pressupost horari de notificacions d'alta prioritat ([Starting and updating Live Activities with ActivityKit push notifications](https://developer.apple.com/documentation/activitykit/starting-and-updating-live-activities-with-activitykit-push-notifications), [pushToStartTokenUpdates](https://developer.apple.com/documentation/activitykit/activity/pushtostarttokenupdates)).

Conseqüència (anàlisi): una jornada de més de 8 hores amb el mateix temporitzador supera el límit; i si el temporitzador s'atura des del web, la Live Activity només se n'assabenta per push o quan l'app torna a executar-se.

**Controls (iOS 18).** Un control és un botó o interruptor al Centre de control, a la pantalla de bloqueig o al botó d'acció; viu a la mateixa extensió, executa un App Intent i es refresca en interactuar-hi, a petició de l'app o per APNs ([Creating controls to perform actions across the system](https://developer.apple.com/documentation/widgetkit/creating-controls-to-perform-actions-across-the-system); `ControlWidget`: iOS 18, macOS 26, [referència](https://developer.apple.com/documentation/swiftui/controlwidget)).

**Compartir el token amb l'extensió.** Un *app group* dona a l'app i a les seves extensions un contenidor i unes `UserDefaults` compartits, i es pot fer servir també com a grup d'accés al clauer; alternativament, un *keychain access group* comú entre apps del mateix equip ([Configuring app groups](https://developer.apple.com/documentation/xcode/configuring-app-groups), [Sharing access to keychain items](https://developer.apple.com/documentation/security/sharing-access-to-keychain-items-among-a-collection-of-apps)). Per a Whitespring (anàlisi): el token d'accés aniria al clauer compartit i la URL del servidor al contenidor compartit.

**App amfitriona amb web view (Capacitor/Tauri).** L'extensió és un *target* més del projecte Xcode i és independent de què pinta l'app; tant Capacitor com Tauri generen un projecte Xcode real ([Capacitor iOS](https://capacitorjs.com/docs/ios), [Tauri: App Store](https://v2.tauri.app/distribute/app-store/)). Ni Capacitor ni Tauri documenten oficialment com afegir-hi extensions de widget ni tenen cap plugin oficial de widgets o Live Activities ([plugins de Capacitor](https://capacitorjs.com/docs/plugins), [plugins mòbils de Tauri](https://v2.tauri.app/develop/plugins/develop-mobile/)) — que les seves eines conservin el *target* afegit a mà és **UNVERIFIED**. Un detall d'anàlisi important: la galeta de sessió viu dins del web view i l'extensió no la pot llegir, de manera que el costat natiu necessita **el seu propi token** (OAuth amb PKCE a través d'un navegador extern, com recomana l'[RFC 8252](https://www.rfc-editor.org/rfc/rfc8252.txt); a Apple, [`ASWebAuthenticationSession`](https://developer.apple.com/documentation/authenticationservices/aswebauthenticationsession)).

**Swift inevitable**: vistes del widget, `TimelineProvider`, App Intents, atributs de la Live Activity, client HTTP mínim de `/api/v1/timer*` i accés al clauer compartit.

### 1.2 Android

**App Widgets i Jetpack Glance.** Glance és un marc sobre el *runtime* de Compose per escriure widgets en Kotlin; tradueix a `RemoteViews` ([Jetpack Glance](https://developer.android.com/develop/ui/compose/glance), [Manage and update GlanceAppWidget](https://developer.android.com/develop/ui/compose/glance/glance-app-widget)). Les accions es fan amb `actionRunCallback`, `actionSendBroadcast` o `actionStartActivity` ([Handle user interaction](https://developer.android.com/develop/ui/compose/glance/user-interaction)). `RemoteViews` admet `Chronometer` (`setChronometer`), que compta sol ([RemoteViews](https://developer.android.com/reference/android/widget/RemoteViews)); si Glance l'exposa directament o cal interoperar amb `RemoteViews` és **UNVERIFIED**.

**Límits d'actualització.** `updatePeriodMillis` no admet menys de 30 minuts; per a altres freqüències es recomana WorkManager, amb les mateixes restriccions d'energia i un interval periòdic mínim de 15 minuts; un receptor de difusió té uns 10 segons abans que el sistema el consideri bloquejat ([Create an advanced widget](https://developer.android.com/develop/ui/views/appwidgets/advanced), [Define work requests](https://developer.android.com/develop/background-work/background-tasks/persistent/getting-started/define-work)). El widget es pot actualitzar en resposta a un toc de l'usuari sense aquests límits.

**Notificació en curs.** Una notificació pot portar fins a tres botons d'acció i controlar què es veu a la pantalla de bloqueig; des d'Android 13 cal el permís `POST_NOTIFICATIONS` ([Create a notification](https://developer.android.com/develop/ui/views/notifications/build-notification)). Amb cronòmetre (`setUsesChronometer`) el temps avança sol.

**Live Updates (Android 16).** Una notificació promocionada apareix a dalt del calaix, a la pantalla de bloqueig i com a xip a la barra d'estat; el xip pot mostrar un cronòmetre. Requisits: estil estàndard, `BigTextStyle`, `CallStyle`, `ProgressStyle` o `MetricStyle`; permís de manifest `POST_PROMOTED_NOTIFICATIONS`; demanar la promoció; ser `ongoing`; tenir títol; sense `RemoteViews` personalitzades. Criteri d'ús: activitats en curs, iniciades per l'usuari i sensibles al temps; **no** per donar accés ràpid a funcions de l'app — per a això la mateixa pàgina remet a un widget o a un tile ([Live Updates](https://developer.android.com/develop/ui/views/notifications/live-update), [Android 16: progress-centric notifications](https://developer.android.com/about/versions/16/features)). Que un temporitzador de feina compleixi «sensible al temps» és discutible (risc, estimació).

**Tile de Quick Settings.** Un `TileService` amb estats actiu/inactiu; la documentació posa com a exemple un tile que inicia una sessió cronometrada. Des d'Android 13 l'app pot proposar afegir-lo (`requestAddTileService`). Sobre un dispositiu bloquejat, les accions no segures han de demanar desbloqueig ([Custom Quick Settings tiles](https://developer.android.com/develop/ui/views/quicksettings-tiles)).

**TWA o shell amb widget?** Un Trusted Web Activity és una app Android en què cada pantalla és web o nativa, de manera que el projecte pot incloure components natius ([Trusted Web Activity](https://developer.chrome.com/docs/android/trusted-web-activity)); però exigeix Digital Asset Links per a cada origen (§2.3). Capacitor i Tauri generen projectes Android estàndard als quals es pot afegir un `AppWidgetProvider`; cap dels dos ho documenta oficialment (**UNVERIFIED** com a camí suportat).

**Kotlin inevitable**: el widget (Glance o `AppWidgetProvider`), el receptor d'accions, el worker de refresc, la notificació, el client HTTP i el desat segur del token.

### 1.3 macOS

- **Widgets d'escriptori i del Centre de notificacions**: WidgetKit des de macOS 11; botons amb App Intents des de macOS 14 ([WidgetKit](https://developer.apple.com/documentation/widgetkit), [`Button(intent:)`](https://developer.apple.com/documentation/swiftui/button/init%28intent:label:%29)). Cal una app de Mac amb l'extensió.
- **Widgets de l'iPhone al Mac**: amb iOS 17 o posterior, el mateix Apple Account i l'iPhone a prop o a la mateixa Wi-Fi, els widgets de l'iPhone es poden posar a l'escriptori del Mac **sense tenir l'app instal·lada al Mac**; per interactuar-hi pot caldre obrir l'app a l'iPhone ([Apple Support 108996](https://support.apple.com/en-us/108996)).
- **Barra de menús**: cal una app nativa. Amb SwiftUI, `MenuBarExtra` (macOS 13) ([referència](https://developer.apple.com/documentation/swiftui/menubarextra)). Amb Tauri, la icona de safata admet un **títol de text**, pensat per a informació numèrica que canvia sovint; a Windows el títol no està suportat ([Tauri: System Tray](https://v2.tauri.app/learn/system-tray/), [`TrayIcon::set_title`](https://docs.rs/tauri/latest/tauri/tray/struct.TrayIcon.html)).
- **Live Activities al Mac**: la documentació d'ActivityKit ja cita la barra de menús com a lloc on es mostren, però l'API nativa a macOS consta com a **beta** (macOS 27.3) ([Displaying live data with Live Activities](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities), [Activity](https://developer.apple.com/documentation/activitykit/activity)).

### 1.4 Windows 11

- **Widgets d'un PWA**: es declaren al membre `widgets` del manifest (nom, `tag`, plantilla `ms_ac_template`, URL de dades, `update` en segons, `auth`). La interfície **no és HTML**: és una plantilla d'Adaptive Cards, amb botons `Action.Execute`. El service worker rep `widgetinstall`, `widgetresume`, `widgetclick` i `widgetuninstall`, i pinta amb `widgets.updateByTag`; l'actualització periòdica la fa el mateix service worker amb Periodic Background Sync ([Display a PWA widget in the Windows Widgets Board](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/widgets)).
- **Distribució**: la guia descriu el lliurament per la Microsoft Store amb un paquet de PWABuilder, i per provar en local demana WinAppSDK 1.2 i el mode de desenvolupador. Que els widgets apareguin en un PC normal amb el PWA instal·lat directament des d'Edge (sense Store ni mode de desenvolupador) és **UNVERIFIED** — i és el punt clau per a Whitespring, perquè cada empresa té la seva URL.
- **Natiu**: una app Win32 empaquetada implementa `IWidgetProvider` (C# o C++/WinRT, Windows App SDK). Els «web widgets» amb HTML només estan disponibles per a usuaris de l'Espai Econòmic Europeu ([Widget providers](https://learn.microsoft.com/en-us/windows/apps/develop/widgets/widget-providers), [Web widget providers](https://learn.microsoft.com/en-us/windows/apps/develop/widgets/web-widget-providers)).
- **Safata del sistema**: és l'àrea de notificació de la barra de tasques i demana una app nativa ([Notifications and the Notification Area](https://learn.microsoft.com/en-us/windows/win32/shell/notification-area)).
- Anàlisi: Adaptive Cards no té cap element de cronòmetre viu conegut (**UNVERIFIED**), així que el widget mostraria «en marxa des de les 10:32» i no un comptador.

## 2. Shells i el seu cost real

### 2.1 Tauri 2

- **Versió i llicència**: `tauri` 2.13.0 (28-11-2026); «MIT or MIT/Apache 2.0 where applicable» ([repositori](https://github.com/tauri-apps/tauri)). Compatible amb Apache-2.0.
- **Web view del sistema**: WebView2 a Windows (preinstal·lat a Windows 11), WKWebView a macOS i iOS, WebKitGTK a Linux i el WebView del sistema a Android; excepte a Windows, la versió del motor depèn del sistema ([Webview versions](https://v2.tauri.app/reference/webview-versions/)).
- **SSR**: Tauri diu que no suporta alternatives basades en servidor com l'SSR i que actua conceptualment com un servidor estàtic; demana SSG, SPA o MPA ([Frontend configuration](https://v2.tauri.app/start/frontend/)). Whitespring és Nuxt SSR amb galetes de sessió.
- **Contingut remot**: `frontendDist` pot ser una URL externa (fixada en compilar) i una finestra es pot obrir en temps d'execució amb `WebviewUrl::External` ([configuració](https://v2.tauri.app/reference/config/), [WebviewUrl](https://docs.rs/tauri/latest/tauri/enum.WebviewUrl.html)). Per a Whitespring (anàlisi): una pàgina local mínima demana la URL i obre el web view cap al servidor; en carregar l'origen directament, l'SSR i les galetes funcionarien com en un navegador (persistència de galetes a cada web view: **UNVERIFIED**).
- **IPC i seguretat**: per defecte només el codi empaquetat té accés a l'API de Tauri. Per donar-ne a contingut remot cal una *capability* amb `remote.urls` (patrons d'URL); la documentació demana considerar-ho amb molta cura, i a Linux i Android Tauri no distingeix un `<iframe>` de la finestra ([Capabilities](https://v2.tauri.app/security/capabilities/)). Les capabilities es poden afegir en temps d'execució amb la *feature* `dynamic-acl` ([`Manager::add_capability`](https://docs.rs/tauri/latest/tauri/trait.Manager.html)). Conseqüència (anàlisi): amb un domini que tria l'usuari, o bé es dona IPC a un patró massa ampli (perillós) o bé —recomanat— **cap IPC al contingut remot**, i el costat natiu parla amb `/api/v1` pel seu compte.
- **Extres útils**: icona de safata amb menú i títol; actualitzador integrat **només d'escriptori**, amb signatura obligatòria que no es pot desactivar i servit des d'un JSON estàtic o un servidor propi ([Updater](https://v2.tauri.app/plugin/updater/), [README](https://github.com/tauri-apps/tauri)). Plugins mòbils en Swift i Kotlin ([Mobile plugin development](https://v2.tauri.app/develop/plugins/develop-mobile/)).
- **Mida**: Tauri només afirma que els binaris són «molt petits» per defecte ([App size](https://v2.tauri.app/concept/size/)); xifres concretes, **UNVERIFIED**.

### 2.2 Capacitor

- **Versió i llicència**: 9.0.0 (30-11-2026), MIT ([LICENSE](https://github.com/ionic-team/capacitor/blob/main/LICENSE)). Demana iOS 16+ i Xcode 27+ ([Capacitor iOS](https://capacitorjs.com/docs/ios)).
- **Contingut remot**: `server.url` carrega una URL externa al web view, però la documentació diu que està pensat per a servidors de recàrrega en viu i que **no és per a producció**; el mateix avís porta `server.allowNavigation` ([Capacitor config](https://capacitorjs.com/docs/config)). És a dir, el model oficial és empaquetar la web dins de l'app, que no és el cas de Whitespring.
- **Plugins**: ponts de JavaScript a API natives escrits en Swift/Obj-C i Java/Kotlin; no hi ha plugin oficial de widgets ni de Live Activities ([Capacitor plugins](https://capacitorjs.com/docs/plugins)).

### 2.3 Trusted Web Activity / Bubblewrap (Google Play)

- Un TWA mostra el contingut web a pantalla completa fent servir el navegador de l'usuari (Chrome 72+), i només és «de confiança» si app i lloc són del mateix desenvolupador, cosa que es verifica amb Digital Asset Links ([Trusted Web Activity](https://developer.chrome.com/docs/android/trusted-web-activity)). Bubblewrap (Apache-2.0) genera aquests projectes ([repositori](https://github.com/GoogleChromeLabs/bubblewrap)).
- Cada origen ha de tenir el seu `assetlinks.json` **i** constar a la declaració de l'app; en sortir d'un origen validat es mostra la interfície de Custom Tab amb barra d'adreça ([Multi-origin TWA](https://developer.chrome.com/docs/android/trusted-web-activity/multi-origin)).
- Conseqüència (anàlisi): amb una URL diferent per empresa, una sola app publicada no pot validar tots els dominis; caldria una compilació per empresa. **No encaixa** amb Whitespring.

### 2.4 PWABuilder (Microsoft Store)

PWABuilder empaqueta un PWA a partir de **la seva URL** i genera un `.msixbundle`; els canvis del web no demanen republicar ([Publish a PWA to the Microsoft Store](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/microsoft-store)). Mateix problema que el TWA: un paquet per URL. Llicència de PWABuilder: **UNVERIFIED** (GitHub no en detecta cap d'estàndard).

### 2.5 Electron (només com a referència)

MIT. La mateixa documentació d'Electron diu que la majoria d'apps passen de 100 MB al disc i que comprimides solen fer entre 80 i 100 MB, perquè inclouen Chromium i Node.js ([Why Electron](https://www.electronjs.org/docs/latest/why-electron)). No dona xifres de memòria (**UNVERIFIED**). Per a un equip que prioritza eficiència, Tauri (web view del sistema) és el candidat d'escriptori.

## 3. Polítiques de botiga per a una app que és sobretot un web view

**App Store Review Guidelines** ([text](https://developer.apple.com/app-store/review/guidelines/)):
- **4.2 Funcionalitat mínima**: l'app ha d'anar més enllà d'un lloc web empaquetat; si no és prou útil o «d'app», no hi té lloc. **4.2.3(i)**: ha de funcionar sola, sense exigir instal·lar una altra app.
- **2.5.2**: les apps han de ser autocontingudes i no poden baixar ni executar codi que introdueixi o canviï funcions. **4.7** admet programari HTML5/JavaScript no inclòs al binari sota condicions, i **4.7.2** prohibeix exposar API natives a aquest programari sense permís d'Apple — un argument més per no donar IPC al contingut remot.
- **2.5.6**: navegar pel web demana WebKit.
- **2.1(a)**: si hi ha inici de sessió cal donar un **compte de demostració amb el servidor engegat**; un mode de demostració integrat només amb aprovació prèvia.
- **5.1.1(v)**: si l'app permet crear comptes ha d'oferir esborrar-los. Whitespring és per invitació i l'app no en crea (anàlisi: convé dir-ho a les notes de revisió). **4.8** no exigeix un altre servei d'inici de sessió quan l'app fa servir només el sistema de comptes propi.
- **2.3.1 / 2.5.19**: les funcions s'han de descriure a les notes de revisió; res d'ocult.

**Google Play**:
- La política de correu brossa no admet apps el propòsit principal de les quals sigui oferir un web view d'un lloc **sense permís del propietari o administrador** ([Spam](https://support.google.com/googleplay/android-developer/answer/9899034)); tampoc apps amb funcionalitat i contingut limitats ([Functionality, Content, and User Experience](https://support.google.com/googleplay/android-developer/answer/9898783)).
- Si parts de l'app demanen credencials, cal donar-les a Google per revisar-la ([Prepare your app for review](https://support.google.com/googleplay/android-developer/answer/9859455)).

**El patró «escriu la URL del teu servidor».** No he trobat cap text d'Apple ni de Google que el declari acceptat o prohibit (**UNVERIFIED** com a política). De fet existeix a l'App Store: Nextcloud (Nextcloud GmbH, gratuïta) es connecta a un núvol propi o d'empresa ([fitxa](https://apps.apple.com/us/app/nextcloud/id1125420102)), i Home Assistant (Nabu Casa) accedeix a la instància de l'usuari i ofereix widgets i Live Activities ([fitxa](https://apps.apple.com/us/app/home-assistant/id1099568401)). Totes dues aporten funció nativa, no només un web view.

**Lectura per a Whitespring (estimació).** Una app que només embolcalla el web és la que té més risc de rebuig per 4.2. Una app companya amb pantalla de temporitzador, widgets, Live Activity i control té un argument clar de funció nativa. En tots dos casos el publicador ha de mantenir una **instància de demostració pública** amb un compte per als revisors.

## 4. Distribució i costos fixos

**Apple**
- Apple Developer Program: 99 USD per any; exempció possible per a entitats sense ànim de lucre, educatives i governamentals. Com a organització cal ser una entitat legal (no noms comercials ni sucursals), tenir número **D-U-N-S**, autoritat per signar, i web i correu amb el domini de l'organització ([Enroll](https://developer.apple.com/programs/enroll/), [Enrollment support](https://developer.apple.com/support/enrollment/)). El D-U-N-S és gratuït; fins a 5 dies hàbils per rebre'l i 2 més perquè arribi a Apple ([D-U-N-S](https://developer.apple.com/support/D-U-N-S/)).
- La pàgina de suport d'inscripció no dona cap llista de països admesos; diu que la inscripció pot no estar suportada en algunes regions. Si una empresa andorrana s'hi pot inscriure sense traves: **UNVERIFIED**.
- **TestFlight**: fins a 100 provadors interns (membres de l'equip) i 10.000 d'externs; el primer build per a externs passa revisió ([TestFlight](https://developer.apple.com/testflight/)). **Distribució no llistada**: l'app només es troba amb enllaç directe, però passa igualment per App Review ([Unlisted app distribution](https://developer.apple.com/support/unlisted-app-distribution/)).
- **macOS fora de la Mac App Store**: certificat Developer ID (el crea l'Account Holder) i notarització; el programari signat amb Developer ID ha d'estar notaritzat des de macOS 10.15, i la notarització és un escaneig automàtic, no una revisió ([Developer ID](https://developer.apple.com/developer-id/), [Notarizing macOS software](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution)). Amb un compte gratuït no es pot notaritzar ([Tauri: macOS signing](https://v2.tauri.app/distribute/sign/macos/)).

**Google**
- Quota de registre de 25 USD, un sol cop. Els comptes **personals** creats després del 13-11-2023 han de fer una prova tancada amb almenys 12 provadors durant 14 dies seguits abans de demanar producció ([registre](https://support.google.com/googleplay/android-developer/answer/6112435), [requisit de proves](https://support.google.com/googleplay/android-developer/answer/14151465)). Un compte d'**organització** exigeix D-U-N-S ([informació requerida](https://support.google.com/googleplay/android-developer/answer/13628312)).
- **Andorra** consta com a ubicació admesa per registrar-se com a desenvolupador, però no com a comerciant ([ubicacions admeses](https://support.google.com/googleplay/android-developer/answer/9306917)) — suficient per a una app gratuïta.
- **Fora de Play**: la verificació de desenvolupadors d'Android s'aplica des del 30-09-2026 en quatre països i s'estén globalment el 2027; també afecta qui distribueix APK pel seu compte ([Android developer verification](https://developer.android.com/developer-verification)).

**Microsoft**
- Partner Center ja no cobra quota de registre, ni a particulars ni a empreses; el compte d'empresa es verifica preferentment amb D-U-N-S ([Open a developer account](https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/open-a-developer-account)).
- Publicar com a **MSIX a la Store**: signatura gratuïta (Microsoft re-signa) i sense avisos de SmartScreen. **Fora de la Store**: Azure Artifact Signing (~9,99 USD/mes; organitzacions només dels EUA, el Canadà, la UE i el Regne Unit), certificat OV (150–300 USD/any, clau en HSM) o EV (400+ USD/any, que des de 2024 ja no evita SmartScreen d'entrada); en tots els casos la reputació es guanya amb el temps ([Code signing options](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options), [SmartScreen reputation](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation)). Andorra no és a la UE: Azure Artifact Signing probablement no hi és disponible (**UNVERIFIED**).

**Actualitzacions d'una app Tauri d'escriptori**: plugin `updater` (només escriptori, signatura obligatòria, JSON estàtic o servidor) o, si es distribueix per botiga, la mateixa botiga ([Updater](https://v2.tauri.app/plugin/updater/)).

**UE (DMA), breument.** Els usuaris de la UE poden instal·lar apps iOS notaritzades des de botigues alternatives o des del web d'un desenvolupador autoritzat; la notarització és una revisió de base per a tots els canals; hi ha una comissió del 5 % (CTC) sobre transaccions digitals. La distribució web demana, entre altres criteris, dos anys seguits al programa i una app amb més d'un milió de primeres instal·lacions anuals ([Update on apps distributed in the EU](https://developer.apple.com/support/dma-and-apps-in-the-eu/), [Web Distribution](https://developer.apple.com/support/web-distribution-eu/)). No és un camí per a Whitespring: no complim el llindar, només val per a usuaris de la UE i Andorra no n'és.

## 5. Push per a apps natives

**Per què és un problema.** APNs s'autentica amb una clau de signatura (`.p8`), un Key ID i el Team ID del publicador, i el *topic* és el bundle ID de l'app; Apple demana mantenir la clau privada ([Establishing a token-based connection to APNs](https://developer.apple.com/documentation/usernotifications/establishing-a-token-based-connection-to-apns)). FCM autoritza els enviaments amb un compte de servei del projecte de Firebase de l'app (o d'un altre projecte expressament autoritzat) ([FCM: authorize send requests](https://firebase.google.com/docs/cloud-messaging/auth-server)). Repartir aquestes claus a cada instal·lació autoallotjada equivaldria a publicar-les.

**Sortides**
1. **Relay del publicador.** Un servei petit, operat per qui publica l'app, rep de cada instal·lació «avisa aquest dispositiu» i ho reenvia a APNs/FCM. Per al widget, la càrrega pot ser buida: el push de WidgetKit només porta `content-changed` i el widget torna a demanar l'estat al seu servidor ([WidgetKit push](https://developer.apple.com/documentation/widgetkit/updating-widgets-with-widgetkit-push-notifications)).
2. **UnifiedPush** (Android i Linux): l'usuari tria un distribuïdor i el servidor de push; no depèn de Google, però no cobreix iOS ([UnifiedPush](https://unifiedpush.org/)).
3. **Sense push**: el widget es refresca amb el seu pressupost i en tocar-lo; la Live Activity només s'actualitza quan l'app s'executa.

**Com ho fan projectes comparables (documentat)**
- **Nextcloud**: explica que FCM i APNs pressuposen una sola entitat al darrere i per això opera el proxy `push-notifications.nextcloud.com`; el servidor xifra el contingut amb la clau pública del dispositiu i el proxy el reenvia ([push-v2](https://github.com/nextcloud/notifications/blob/master/docs/push-v2.md)).
- **Mattermost**: les apps de les botigues han de fer servir el servei de push allotjat per Mattermost; qui vol el seu propi proxy ha de compilar i signar les seves pròpies apps ([Mobile FAQ](https://docs.mattermost.com/deployment-guide/mobile/mobile-faq.html), [push proxy propi](https://docs.mattermost.com/deployment-guide/mobile/host-your-own-push-proxy-service.html)).
- **Bitwarden**: els servidors autoallotjats parlen per defecte amb el relay de Bitwarden (`push.bitwarden.com`, o `.eu`), que registra l'identificador d'instal·lació; desactivar-lo deixa les apps sense push ([Configure push relay](https://bitwarden.com/help/configure-push-relay/)).
- **Home Assistant**: lliura per Firebase, amb un màxim de 500 notificacions per dispositiu i dia ([Notification details](https://companion.home-assistant.io/docs/notifications/notification-details/)).
- **ntfy**: un servidor propi ha de reenviar un avís al servidor principal connectat a APNs perquè l'app d'iOS rebi notificacions a l'instant; a Android, FCM només funciona compilant un APK propi ([ntfy config](https://docs.ntfy.sh/config/)).

**Contrast amb el PWA.** Web Push per a apps web afegides a la pantalla d'inici funciona a iOS/iPadOS des de la 16.4, amb notificacions a la pantalla de bloqueig i insígnia ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). Web Push fa servir claus pròpies de cada servidor (VAPID), de manera que no demana cap relay del publicador — no ho he reverificat en aquesta sessió (**UNVERIFIED** aquí; és matèria de l'asset de notificacions del PWA).

## 6. Opcions ordenades per esforç

Les xifres són **estimacions meves** en persona-setmanes per a una persona desenvolupadora amb experiència. Supòsits: `/api/v1/timer*` ja existeix i no canvia; la persona coneix Swift i Kotlin a nivell bàsic; no s'hi compta el disseny visual, l'espera de revisió de les botigues ni els tràmits del compte.

| Opció | Què obté l'usuari | Esforç (estimació) | Obligacions contínues | Riscos |
|---|---|---|---|---|
| **(a) Res natiu**: dreceres del PWA, insígnia, Web Push | Icona instal·lada, «Inicia/Atura» des de la drecera, avisos; **cap widget ni comptador visible** | 0–1 setmana sobre la v0.25.0 | Cap de nova | No respon a la petició de widgets |
| **(b) Widget de PWA a Windows 11** | Targeta al Widgets Board amb la tasca en marxa i botons; sense comptador viu | 1–2 setmanes | Cap si funciona amb el PWA instal·lat des d'Edge | Camí de distribució sense Store **UNVERIFIED**; només Windows 11 + Edge; pocs usuaris |
| **(c) App companya petita per plataforma** (inici de sessió + temporitzador + widget), PWA com a app principal | iOS: widget d'inici i de bloqueig amb comptador i botó, Live Activity, control. Android: widget, notificació en curs amb accions, tile. Mac: widget i barra de menús | iOS 4–6 · Android 3–5 · Mac (reaprofitant Swift) 1–2 · safata d'escriptori amb Tauri 1–2 · relay de push 2–3 · alta a cada botiga ~1 | Quotes anuals, revisió a cada versió, instància de demostració, adaptar-se a cada versió del sistema, operar el relay (si n'hi ha) | Rebuig per 4.2 si l'app queda massa buida; desfasament sense push; dues bases de codi natives petites |
| **(d) Shell natiu amb el web dins + widgets** | Tot (c) i a més l'app sencera amb icona a les botigues | (c) + 3–6 per família de plataforma | Les de (c) + mantenir el pont web/natiu a cada versió de Nuxt i del shell | Capacitor desaconsella `server.url`; Tauri no suporta SSR; risc alt de 4.2; doble sessió (galeta + token) |
| **(e) Apps natives completes** | Experiència nativa total | 6–12 persona-mesos per plataforma | Paritat de funcions permanent amb el web | Fora de proporció per a un equip petit; risc de duplicar regles que han de viure al servidor |

## Proposta INICIAL per a Whitespring

Estat: **INICIAL** (proposta ajustable; res d'això està decidit).

1. **v0.25.0 i següent — esprémer el PWA (opció a).** És l'única via que no demana comptes, quotes ni relay, i respecta «una instal·lació per empresa».
2. **Preparar l'API per a clients natius, sense construir-ne cap.** `GET /api/v1/timer` ja dona la sessió oberta amb el rellotge del servidor. Falta decidir com s'identifica un client natiu: avui l'OAuth només s'activa amb `MCP_OAUTH=on` i només accepta redireccions `https` o de loopback (`server/services/oauth.ts`), mentre que una app nativa necessita un esquema privat o un enllaç `https` reclamat (RFC 8252). Alternativa més simple: un token personal `ws_…` llegit amb un codi QR des del web.
3. **Primera plataforma nativa: iOS, com a app companya (opció c)** — si l'equip fa servir iPhone. Motius: és on el PWA no pot fer res de semblant; la pantalla de bloqueig i la Live Activity són el lloc natural d'un temporitzador; el mateix codi Swift dona iPad, el widget d'escriptori del Mac i la barra de menús; i el widget de l'iPhone ja es veu al Mac per Continuïtat sense cap app de Mac. Primera entrega per **TestFlight intern** a l'equip de Minerva: la pàgina de TestFlight només parla de revisió per als provadors externs.
4. **Si l'equip és sobretot Android**, començar per Android: quota única de 25 USD, widget i notificació en curs sense el filtre de 4.2, i Andorra hi és admesa.
5. **Push: començar sense.** Mesurar si el desfasament molesta de debò abans de muntar un relay. Si cal, relay opcional del publicador amb càrregues buides (`content-changed`), documentat i desactivable — és una **dependència externa** i per tant decisió del propietari.
6. **Escriptori Windows**: provar el widget de PWA (opció b) només si es confirma que funciona sense Store; si no, una icona de safata amb Tauri.
7. **No fer** (d) ni (e) ara: (d) suma el risc de botiga i el cost del pont sense estalviar el codi natiu del widget.

**A decidir amb el propietari**
- Quins dispositius fa servir l'equip (iPhone/Android, Mac/Windows): decideix la primera plataforma.
- Qui publica: compte d'organització a nom de quina entitat, i si pot obtenir D-U-N-S i inscriure's des d'Andorra.
- Si s'accepta operar un **relay de push** central i una **instància de demostració** pública per als revisors.
- Marca i nom a les botigues (Whitespring, no Minerva) i on viu el codi natiu (mateix repositori o un de separat, Apache-2.0).
- Versions mínimes: iOS 17 (botons al widget), 18 (controls), 26 (push de widget); Android 13 per poder proposar el tile des de l'app, 16 per a Live Updates.
- Inici de sessió dels clients natius: OAuth amb redirecció d'esquema privat o token personal per QR.

## 7. Pendent de verificar (UNVERIFIED)

- Que un PWA instal·lat des d'Edge (sense Microsoft Store ni mode de desenvolupador) mostri els seus widgets al Widgets Board d'un PC normal.
- Que Adaptive Cards no tingui cap element de cronòmetre viu.
- Que Capacitor i Tauri conservin sense problemes un *target* d'extensió de widget (iOS) o un `AppWidgetProvider` (Android) afegits a mà; no hi ha documentació oficial.
- Que Glance exposi `Chronometer` directament.
- Persistència de galetes de sessió als web views de Tauri a cada plataforma.
- Inscripció d'una empresa andorrana a l'Apple Developer Program i disponibilitat d'Azure Artifact Signing per a Andorra.
- Que Apple o Google tinguin una posició escrita sobre apps que demanen la URL d'un servidor propi (només n'hi ha exemples publicats).
- Xifres de mida de Tauri i de memòria d'Electron; llicència de PWABuilder; caducitat dels builds de TestFlight; requisits anuals de nivell d'API de Google Play (no consultats).
- Web Push amb VAPID per servidor (no reverificat en aquesta sessió).
