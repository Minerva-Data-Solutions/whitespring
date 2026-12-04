# 02 — Tecnologia i rendiment de l'app de Mac

> **Nota.** Recerca feta el 4 de desembre de 2026 per al tiquet [02](../decisions/02-tecnologia-i-rendiment.md).
> Fonts primàries: documentació d'Apple (developer.apple.com, HIG, Apple Support), Swift.org, documentació i
> repositoris de Tauri i Electron, i fils dels fòrums de desenvolupadors d'Apple on respon un enginyer d'Apple. No
> repeteix la [recerca 04 de l'app instal·lable](../../installable-app/assets/04-widgets-i-apps-natives.md)
> (WidgetKit, pressupost de recàrregues, Developer ID, Tauri amb SSR, costos). Les **xifres** surten d'una font
> enllaçada o d'una **mesura local** (§1.1) i ho diuen; les **estimacions** i recomanacions són meves i ho diuen. El
> que no he pogut confirmar és **UNVERIFIED** (llista a §7). Cap fitxer del repositori tocat fora d'aquest.

## Resum

- **Les fonts primàries no donen xifres de memòria** per a cap opció (ni Apple per a SwiftUI, ni Tauri, ni Electron).
  Les úniques xifres de mida publicades són de Tauri («una app mínima pot fer menys de 600 KB») i d'Electron
  («comprimides, 80–100 MB; la majoria passen de 100 MB al disc»). Per això he **mesurat** una app mínima en aquest Mac.
- **Mesura local (M4 Max, macOS 26.5.2, compilació `-O`)**: una app de barra de menús amb SwiftUI (`MenuBarExtra`,
  `LSUIElement`) fa **57–92 KB** d'executable (68 KB el `.app`), **14 MB** de *footprint* de memòria, **0 % de CPU**
  en repòs, **~0,4 s de CPU per minut** si el títol de la barra mostra el temps segon a segon, i arrenca fins al primer
  cicle de l'app en **150–170 ms** (332 ms la primera vegada després de compilar).
- **Una finestra amb la web (`WKWebView`) multiplica la memòria per ~6–7**: la mateixa app amb la pàgina d'entrada de
  Whitespring suma **~93 MB** (app 26 MB + WebContent 46 MB + GPU 13 MB + Networking 7,6 MB), i en tancar la finestra
  els processos de WebKit **continuen vius** si no se n'allibera el `WKWebView`. Tauri paga aquest mateix cost
  (fa servir `WKWebView`) per a qualsevol interfície web.
- **Trampa trobada**: `Text(timerInterval:)` com a etiqueta del `MenuBarExtra` va posar l'app al **100 % de CPU** i la
  memòria de 92 MB a 436 MB en 25 s (reproduït dues vegades). Dins de la finestra funciona bé. Cal tornar-ho a provar
  amb l'SDK de Xcode 27; mentrestant, l'etiqueta s'actualitza amb un temporitzador propi.
- **Drecera global sense permisos**: `RegisterEventHotKey` (Carbon), via el paquet **KeyboardShortcuts** (MIT), no
  demana cap permís. Des de macOS 15 la drecera ha de portar ⌘ o ⌃ (Opció/Maj sols, poc fiable). Escoltar tecles amb
  `NSEvent` global sí que demana el permís d'Accessibilitat: descartat.
- **Inici de sessió, avisos i clauer** són API del sistema sense servei extern: `SMAppService.mainApp` (macOS 13),
  avisos locals de `UserNotifications` (sense APNs ni relay) i el clauer de *data protection*, que demana un perfil de
  provisió (el comparteixen l'app i el widget).
- **macOS vigent (desembre 2026)**: macOS 27.2.1 *Golden Gate* (només Apple silicon), i encara reben actualitzacions
  de seguretat Tahoe 26.7.3 i Sequoia 15.8.3 (9-11-2026); Sonoma 14 no en rep des de l'agost.
- **Recomanació (INICIAL)**: **Swift 6 + SwiftUI (AppKit on calgui)**, **macOS 15 mínim**, binari universal (el
  per defecte de Xcode, cost de pocs KB), una sola app `LSUIElement` amb `MenuBarExtra` en estil **menú**, drecera
  global, inici en obrir la sessió opcional; **widget** i **finestra web** com a peces opcionals posteriors. No Tauri ni
  Electron.

## 1. Opcions i cost

| Opció | Disc | Memòria | Arrencada | Nota |
|---|---|---|---|---|
| SwiftUI `MenuBarExtra` + `LSUIElement` | 57–92 KB d'executable, 68 KB el `.app` (mesura) | 14 MB *footprint* (mesura) | 150–170 ms en calent (mesura) | El runtime de Swift és al sistema ([Swift 5](https://www.swift.org/blog/swift-5-released/)) |
| AppKit `NSStatusItem` | Sense dades; mateix ordre que l'anterior (estimació) | Sense dades | Sense dades | Més control; és el que hi ha sota `MenuBarExtra` (estimació) |
| + finestra `WKWebView` | Res més (WebKit és del sistema) | +~67 MB amb la pàgina d'entrada (mesura); més amb una pàgina amb sessió (UNVERIFIED) | Sense dades | Processos separats de WebKit |
| + extensió WidgetKit | Sense dades | Procés propi, no sempre actiu ([recerca 04](../../installable-app/assets/04-widgets-i-apps-natives.md)) | — | Swift obligatori |
| Tauri 2 | «Menys de 600 KB» una app mínima ([Tauri](https://v2.tauri.app/start/)) | Sense dades publicades ([App size](https://v2.tauri.app/concept/size/)) | Sense dades | `WKWebView` del sistema |
| Electron | «80–100 MB» comprimida, «>100 MB» al disc ([Why Electron](https://www.electronjs.org/docs/latest/why-electron)) | Sense dades publicades | Sense dades | Porta Chromium i Node.js |

### 1.1 Com s'ha mesurat (local, reproduïble)

MacBook amb Apple M4 Max i 36 GB, macOS 26.5.2; `swiftc` 6.0.2 de les Command Line Tools (SDK de macOS 15.1),
`-O -target arm64-apple-macos13.0`, signatura *ad hoc*, sense notaritzar. Memòria = `phys_footprint` de l'eina
`footprint` (la que fa servir el Monitor d'Activitat; el RSS, 72–75 MB, compta pàgines compartides dels frameworks i
no és representatiu). Arrencada = de l'inici del procés (`p_starttime`) al primer torn del bucle principal després
d'`applicationDidFinishLaunching`; **no** inclou la comprovació de Gatekeeper d'una app baixada i notaritzada. Codi i
`.app` a la carpeta temporal de la sessió, no al repositori.

| Prova | Resultat |
|---|---|
| `MenuBarExtra` (estil finestra), icona fixa, `Text(timerInterval:)` dins la finestra | 14 MB; 0,0 % CPU; 0,13 s de CPU en ~30 s |
| Títol a la barra amb el temps segon a segon (`Timer` cada 1 s, tolerància 0,2 s) | 14 MB; 0,40 s de CPU en ~60 s (≈0,7 % d'un nucli) |
| `Text(timerInterval:)` com a etiqueta de la barra | **100 % CPU; 92 → 436 MB en 25 s** (repetit: 184 MB en 10 s) |
| Arrencada, 6 execucions | 332 (primera després de compilar), 153, 154, 172, 159, 151 ms |
| Finestra `WKWebView` amb `https://whitespring.minerva-ds.com` (sense sessió) + `MenuBarExtra` | App 26–27 MB + WebContent 46 MB + GPU 13–19 MB + Networking 7,5 MB |
| La mateixa, 25 s després de tancar la finestra | Els tres processos de WebKit continuen vius (WebContent 46 MB) |

### 1.2 Notes per opció

- **`MenuBarExtra`** (SwiftUI, macOS 13): escena que es pinta com un control persistent a la barra de menús; dos
  estils, `.menu` (menú que baixa de la icona) i `.window` (finestra tipus *popover*); una app que només és a la barra
  **es tanca sola si la persona en treu l'extra** ([MenuBarExtra](https://developer.apple.com/documentation/swiftui/menubarextra),
  [MenuBarExtraStyle](https://developer.apple.com/documentation/swiftui/menubarextrastyle)). L'API documentada només té
  inicialitzadors i `isInserted`: cap manera documentada d'obrir-lo o tancar-lo des del codi.
- **`NSStatusItem`** (AppKit): element de la barra amb `button`, `menu`, `length` i `isVisible`
  ([NSStatusItem](https://developer.apple.com/documentation/appkit/nsstatusitem)). És la sortida si `MenuBarExtra` es
  queda curt (obrir-lo amb la drecera, títol amb format propi). Les crides d'«interfície expandida» són de macOS 27
  ([expandedInterfaceDelegate](https://developer.apple.com/documentation/appkit/nsstatusitem/expandedinterfacedelegate)).
- **`LSUIElement`**: marca l'app com a *agent*, sense icona al Dock
  ([LSUIElement](https://developer.apple.com/documentation/bundleresources/information-property-list/lsuielement));
  la documentació de `MenuBarExtra` diu que també la treu del selector d'apps.
- **`WKWebView`**: WebKit pinta el contingut en processos separats del de l'app i, per defecte, dona a cada web view
  el seu procés fins a un límit de la implementació
  ([WKProcessPool](https://developer.apple.com/documentation/webkit/wkprocesspool)). Des de macOS 26 hi ha `WebView` i
  `WebPage` per a SwiftUI ([WebView](https://developer.apple.com/documentation/webkit/webview-swift.struct)), que
  demanarien macOS 26 com a mínim. La PWA de Safari («Afegeix al Dock») fa servir el mateix motor, així que una finestra
  web dins l'app **no estalvia memòria** respecte a la PWA (anàlisi).
- **WidgetKit a macOS**: mides des de macOS 11 ([systemSmall](https://developer.apple.com/documentation/widgetkit/widgetfamily/systemsmall)),
  botons amb `Button(intent:)` des de macOS 14 ([referència](https://developer.apple.com/documentation/swiftui/button/init%28intent:label:%29)),
  widgets a l'escriptori des de Sonoma ([Apple Support 108996](https://support.apple.com/108996)). L'extensió ha
  d'anar amb App Sandbox (fòrum: [685166](https://developer.apple.com/forums/thread/685166); UNVERIFIED en documentació)
  i comparteix dades amb l'app per un *app group* (§3).
- **Tauri 2**: per defecte suporta macOS 10.13 ([macOS bundle](https://v2.tauri.app/distribute/macos-application-bundle/));
  la icona de safata té menú natiu. La drecera global va pel crate `global-hotkey` (Apache-2.0/MIT, ha de viure al fil
  principal a macOS; mecanisme intern UNVERIFIED) ([repo](https://github.com/tauri-apps/global-hotkey)). El widget
  continuaria demanant una extensió en Swift (recerca 04). Per a un producte només de Mac, Tauri afegeix Rust i un
  *frontend* JS sense estalviar res del costat natiu (anàlisi).
- **Electron**: només referència; ja descartat al mapa.

## 2. Drecera global

| Via | Permís que demana macOS | Font |
|---|---|---|
| `RegisterEventHotKey` (Carbon) | Cap | KeyboardShortcuts: «does not cause any permission dialogs», sandbox i Mac App Store compatibles ([repo](https://github.com/sindresorhus/KeyboardShortcuts)) |
| `NSEvent.addGlobalMonitorForEvents` | Accessibilitat (les tecles només s'hi veuen si l'app és de confiança) | [Apple](https://developer.apple.com/documentation/appkit/nsevent/addglobalmonitorforevents%28matching:handler:%29) |
| `CGEventTap` | Supervisió d'entrada / Accessibilitat | UNVERIFIED (no consultat a Apple) |

- **KeyboardShortcuts** 3.1.0: **MIT**, macOS 10.15+, només SwiftPM, inclou el component per gravar la drecera a
  Configuració; importa Carbon perquè Apple no té substitut modern per a dreceres globals (README).
- **Restricció de macOS 15**: un enginyer d'Apple va confirmar que Sequoia exigeix almenys un modificador que no sigui
  Maj ni Opció (contra *keyloggers*); més tard va dir que macOS 15.2 beta 2 tornava a admetre Opció sola, però hi ha
  informes d'errors intermitents el novembre de 2025 ([fòrum 763878](https://developer.apple.com/forums/thread/763878)).
  Conseqüència: drecera per defecte amb ⌘ o ⌃ (per exemple ⌃⌥⌘L; triar-la a la spec) i que la persona la pugui canviar.
- Complement sense permisos (anàlisi): exposar «Apunta a la llista ràpida» i «Atura el temporitzador» com a
  `AppIntent` (macOS 13, [AppIntent](https://developer.apple.com/documentation/appintents/appintent)) perquè surtin a
  Dreceres i Spotlight; assignar-los una tecla des de Dreceres és UNVERIFIED.

## 3. Inici en obrir la sessió, avisos i clauer

- **Inici en obrir la sessió**: `SMAppService.mainApp` (macOS 13) registra l'app principal com a ítem d'inici;
  `register()` fa que s'obri a les sessions següents; l'estat `requiresApproval` vol dir que la persona ha d'actuar a
  Configuració del Sistema (també si després hi revoca el permís), i `openSystemSettingsLoginItems()` hi porta
  ([SMAppService](https://developer.apple.com/documentation/servicemanagement/smappservice),
  [register()](https://developer.apple.com/documentation/servicemanagement/smappservice/register%28%29),
  [requiresApproval](https://developer.apple.com/documentation/servicemanagement/smappservice/status-swift.enum/requiresapproval)).
  Per la HIG, ha de ser decisió de la persona: interruptor a Configuració, oferit al primer ús.
- **Avisos locals**: `UNUserNotificationCenter.requestAuthorization` (macOS 10.14) demana permís la primera vegada i
  no torna a preguntar; la persona ho canvia a Configuració
  ([referència](https://developer.apple.com/documentation/usernotifications/unusernotificationcenter/requestauthorization%28options:completionhandler:%29)).
  Els locals els entrega el sistema encara que l'app no sigui al davant
  ([Scheduling a notification locally](https://developer.apple.com/documentation/usernotifications/scheduling-a-notification-locally-from-your-app)):
  serveixen per a «fa 3 h que corre el temporitzador» sense APNs ni relay. Els avisos que neixen al servidor
  continuen anant pel Web Push de la PWA (anàlisi; push natiu descartat a la recerca 04).
- **Clauer (token OAuth)**: Apple recomana l'API `SecItem` contra el **clauer de *data protection*** amb
  `kSecUseDataProtectionKeychain = true` ([TN3137](https://developer.apple.com/documentation/technotes/tn3137-on-mac-keychains),
  [kSecUseDataProtectionKeychain](https://developer.apple.com/documentation/security/ksecusedataprotectionkeychain)).
  Els grups d'accés surten dels *entitlements* i **han d'estar autoritzats per un perfil de provisió** (TN3137): amb
  Developer ID cal generar-ne un (afecta el tiquet 05). Accés recomanat per a una app que s'obre amb la sessió:
  `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly` (no migra a un altre dispositiu)
  ([referència](https://developer.apple.com/documentation/security/ksecattraccessibleafterfirstunlockthisdeviceonly));
  sense `kSecAttrSynchronizable` (cap còpia a iCloud).
- **Compartir amb el widget**: *app groups*; a macOS, els identificadors `<Team ID>.<nom>` no cal registrar-los
  ([App Groups](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.security.application-groups)).
  Des de macOS 15 els contenidors de grup estan protegits i un prefix que no sigui el Team ID pot fer sortir l'avís
  «vol accedir a dades d'altres apps» (DTS al [fòrum 758358](https://developer.apple.com/forums/thread/758358); detall per
  a Developer ID, UNVERIFIED).

## 4. Versió mínima de macOS i arquitectura

**Vigent el desembre de 2026** ([Apple security releases](https://support.apple.com/100100)): macOS Golden Gate
27.2.1, Tahoe 26.7.3 i Sequoia 15.8.3, tots del 9-11-2026. L'última de Sonoma és 14.8.9 (6-8-2026). Apple no publica
cap política de suport. macOS 27 només és per a Macs amb Apple silicon
([compatibilitat](https://support.apple.com/127255), Intel no hi surt). Xcode 27.x compila per a macOS 12–27 i
necessita **macOS 26.6 o posterior** per funcionar ([Xcode](https://developer.apple.com/support/xcode/)): aquest Mac
(26.5.2) s'ha d'actualitzar o fer servir Xcode 26.6.

| Mínim | Què hi guanyem |
|---|---|
| 13 | `MenuBarExtra`, `SMAppService`, `AppIntent`, `Text(timerInterval:)`, `openWindow` |
| 14 | Botons als widgets (`Button(intent:)`), widgets a l'escriptori, `@Observable`, `SettingsLink`, `MenuBarExtra` amb imatge pròpia i títol per a l'accessibilitat |
| 15 | Regla nova de dreceres i protecció dels contenidors de grup (cal provar-hi igualment); tots els Macs amb actualitzacions de seguretat |
| 26 | `WebView`/`WebPage` de SwiftUI |
| 27 | `NSStatusItem` amb interfície expandida; implica només Apple silicon |

Fonts de disponibilitat: [Observable](https://developer.apple.com/documentation/observation/observable%28%29),
[SettingsLink](https://developer.apple.com/documentation/swiftui/settingslink),
[MenuBarExtra init(_:image:isInserted:content:)](https://developer.apple.com/documentation/swiftui/menubarextra/init%28_:image:isinserted:content:%29),
[Text(timerInterval:)](https://developer.apple.com/documentation/swiftui/text/init%28timerinterval:pausetime:countsdown:showshours:%29).

**Apple silicon o universal**: Xcode 12.2+ afegeix `arm64` i, en *release*, compila universal per defecte
([Building a universal macOS binary](https://developer.apple.com/documentation/apple-silicon/building-a-universal-macos-binary)).
Amb executables de desenes de KB, el cost és negligible (anàlisi): **universal** amb mínim 15, i només `arm64` si el
mínim passa a 27.

## 5. Accessibilitat de la barra de menús

- **HIG** ([The menu bar](https://developer.apple.com/design/human-interface-guidelines/the-menu-bar)): mostrar un
  **menú, no un *popover***, llevat que la funció sigui massa complexa; icona en símbol de plantilla (la barra fa
  24 pt); que la persona decideixi si hi és; no dependre que l'extra sigui visible (el sistema n'amaga quan falta
  espai) i oferir les funcions per una altra via.
- El títol que es passa a `MenuBarExtra` és el que fa servir el sistema d'accessibilitat quan l'etiqueta és una imatge
  ([init(_:image:…)](https://developer.apple.com/documentation/swiftui/menubarextra/init%28_:image:isinserted:content:%29)).
  Amb el temps a l'etiqueta, cal una `accessibilityLabel` estable («Whitespring: <tasca>, en marxa») perquè VoiceOver
  no llegeixi un número que canvia cada segon (anàlisi; comportament real UNVERIFIED).
- **Estil `.menu`**: són menús del sistema; teclat (fletxes, Retorn, Esc) i VoiceOver funcionen com a qualsevol menú
  (anàlisi; cap document específic de `MenuBarExtra`). Limitació: és una llista d'ordres, no una vista rica.
- **Estil `.window`**: és SwiftUI propi; el focus en obrir, l'ordre de tabulació i Esc per tancar són feina nostra. No
  he trobat cap document ni informe d'Apple sobre VoiceOver dins d'aquesta finestra (UNVERIFIED). La sessió
  [WWDC25 229](https://developer.apple.com/videos/play/wwdc2025/229/) explica la navegació per contenidors de VoiceOver a Mac.
- Alternatives al ratolí que la HIG demana igualment: la drecera global, els `AppIntent` i la web.

## 6. Recomanació (INICIAL)

**Pila**: Swift 6 + SwiftUI, amb AppKit només on `MenuBarExtra` no arribi (`NSStatusItem`). Una dependència:
KeyboardShortcuts (MIT). L'actualitzador (Sparkle o no) el decideix el tiquet 05.

**Mínim**: **macOS 15**. Cobreix tots els Macs amb actualitzacions de seguretat, dona botons als widgets i
`@Observable`, i evita dues branques de comportament per a dreceres i contenidors de grup. Si algun Mac de l'equip
encara és a Sonoma, baixar a 14 no costa res al codi previst (anàlisi). Binari universal.

**Estructura**:

1. **App `LSUIElement` amb `MenuBarExtra` en estil menú** (v1): icona + temps a la barra calculat a partir de
   l'instant d'inici del servidor (`GET /timer`); proposta per estalviar CPU: `h:mm` a la barra actualitzat al canvi de
   minut, segons només dins el menú si es pot (UNVERIFIED que un menú obert s'actualitzi); ordres Atura, Canvia,
   Comença la suggerida, Apunta a la llista ràpida, Obre Whitespring (navegador o PWA). Drecera global que obre un camp
   d'entrada petit (finestra pròpia, no el menú). Configuració: adreça de la instal·lació, sessió, drecera, inici amb la
   sessió, avisos.
2. **Widget WidgetKit** (opcional, després): comptador amb `Text(timerInterval:)` (que al widget no té el problema de
   §1.1 perquè el pinta el sistema; UNVERIFIED a Mac) i botons amb `AppIntent`. Demana *app group* i clauer compartit.
3. **Finestra web** (opcional, la menys recomanada): ~6–7 vegades la memòria de l'app de barra i el mateix motor que la
   PWA. Si s'hi posa, crear el `WKWebView` en obrir-la i alliberar-lo en tancar-la, i comprovar que els processos de
   WebKit desapareixen. Proposta: v1 sense finestra; «Obre Whitespring» obre la PWA o el navegador.

**A favor**: el més lleuger possible (KB al disc, ~14 MB a la memòria, sense motor web en repòs), totes les API del Mac
(barra, widget, clauer, inici, dreceres) sense ponts, i el mateix Swift serviria per a un iPhone futur.
**En contra**: un llenguatge nou al repositori (fins ara tot és TypeScript), només Mac, Xcode i un compte de
desenvolupador amb perfil de provisió, i `MenuBarExtra` té una API curta (cap obertura programàtica documentada).

**Què mesurar en un Mac real** (compilació *release* amb Xcode 27, signada i notaritzada): mida del `.app` i del DMG;
*footprint* en repòs al minut, a l'hora i a les 8 h (fuites); CPU per hora amb el títol a la barra (Monitor
d'Activitat, «Impacte energètic»); arrencada en fred després de reiniciar i primera obertura d'una baixada
(Gatekeeper); del clic al menú visible i de la drecera al camp d'entrada; latència d'Atura/Comença contra
`/api/v1`; resincronització després de dormir i despertar; tornar a provar `Text(timerInterval:)` a l'etiqueta; *footprint*
de l'extensió del widget; finestra web amb sessió (Avui, tauler) i després de tancar-la, comparada amb la PWA de Safari
amb les mateixes pàgines; passada completa amb VoiceOver i accés complet amb el teclat.

## 7. Pendent de verificar (UNVERIFIED)

- Xifres de memòria publicades per a qualsevol opció (cap font primària en dona); mida i memòria reals d'una app
  Tauri equivalent (no compilada aquí per no baixar dependències).
- Memòria de la finestra web amb sessió iniciada i pàgines de l'app; que els processos de WebKit es tanquin en
  alliberar el `WKWebView`.
- Si el problema de `Text(timerInterval:)` a l'etiqueta es repeteix amb l'SDK de Xcode 27 i macOS 27.
- Comportament de VoiceOver dins `MenuBarExtra` en estil finestra, i si un menú obert actualitza un text cada segon.
- Que l'extensió de widget de macOS hagi d'anar amb App Sandbox (només fòrums) i detalls d'*app groups* amb Developer ID.
- Permís exacte que demana `CGEventTap`; mecanisme intern de `global-hotkey`; si el problema d'Opció sola de macOS 15
  està resolt del tot.
- Assignar una tecla a un `AppIntent` des de l'app Dreceres a Mac.
- Temps addicional de la primera obertura d'una app notaritzada baixada (Gatekeeper).
