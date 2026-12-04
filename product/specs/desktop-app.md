# App d'escriptori per al Mac — spec

## Version & scope

**v0.32.0** · brief [features/desktop-app.md](../features/desktop-app.md) · mapa
[desktop-app](../plans/desktop-app/map.md).

**Dins:** R1–R8 del brief. **Fora:** widget, finestra web, avisos propis, iPhone, Windows, Linux, Mac App Store.

**Dos llocs de codi:** els canvis del servidor (OR-1, OR-8) van en aquest repositori; l'app va al repositori públic
`whitespring-mac` (OR-2 a OR-7). OR-1 va primer: sense ell l'app no pot entrar.

## Decisions locked

Tiquets (tots CONFIRMATS pel propietari, 2026-12-04):
- [01 Què fa l'app](../plans/desktop-app/decisions/01-que-fa-l-app.md): barra de menús amb el temporitzador en `h:mm`, «Què toca ara», drecera per a la llista ràpida, «Obre Whitespring»; widget després.
- [02 Tecnologia i rendiment](../plans/desktop-app/decisions/02-tecnologia-i-rendiment.md): Swift 6 + SwiftUI, macOS 15, universal, KeyboardShortcuts.
- [03 Inici de sessió](../plans/desktop-app/decisions/03-inici-de-sessio.md): OAuth PKCE amb esquema privat; client servit per cada instal·lació; `/api/v1` com a recurs.
- [04 Dades al moment](../plans/desktop-app/decisions/04-dades-al-moment.md): `GET /timer` cada 30 s, en despertar i després de cada acció.
- [05 Distribució i actualitzacions](../plans/desktop-app/decisions/05-distribucio-i-actualitzacions.md): DMG signat i notaritzat, Sparkle 2.
- [06 On viu el codi](../plans/desktop-app/decisions/06-on-viu-el-codi.md): repositori públic `whitespring-mac`, compilació al Mac del propietari.

Decisions de spec, INICIALS:
- **Sense connexió:** l'element de la barra mostra l'últim estat conegut amb «Sense connexió» i desactiva les accions;
  en tornar, rellegeix `GET /timer`. Cap acció es posa a la cua.
- **Errors:** una acció que falla ho diu al mateix menú amb el text de l'error de l'API (`data.code` traduït); un `401`
  després d'una renovació fallida torna a l'inici de sessió.
- **Accions amb `Idempotency-Key`:** cada clic genera la seva; un doble clic no duplica res.
- **Canvia de tasca:** submenú amb les tasques suggerides i les de «Avui» (`GET /today`), màxim 8; la resta, «Obre
  Whitespring».
- **Configuració de l'app:** finestra petita amb l'adreça de la instal·lació, la persona connectada, la drecera, «Obre
  en iniciar el Mac» i «Tanca la sessió».
- **«Obre Whitespring»:** obre `APP_URL/today` amb l'app per defecte del sistema (la PWA instal·lada, si n'hi ha).
- **Enllaç de baixada al servidor:** `NUXT_PUBLIC_DESKTOP_APP_URL` (per defecte, l'última versió de `whitespring-mac` a
  GitHub Releases); buit amaga l'enllaç.

## User stories & flows

1. **Instal·lar:** baixar el DMG → arrossegar a Aplicacions → obrir → adreça de la instal·lació → «Entra» → full
   d'inici de sessió del sistema → la icona apareix a la barra de menús.
2. **Temps:** clic a la barra → «Atura» / «Canvia de tasca» / «Comença la suggerida».
3. **Apuntar:** ⌃⌥Espai → camp → Retorn → «Afegit a la teva llista».
4. **Actualitzar:** Sparkle avisa d'una versió nova i s'actualitza en reiniciar l'app.

## Architecture touchpoints

- **Servidor (aquest repositori):** `server/services/oauth.ts` (client oficial resolt en memòria, esquema privat a
  `redirectAllowed`, `redirectHost`, `listGrants` i el text de consentiment; segon recurs `APP_URL/api/v1`) ·
  `server/routes/oauth/clients/mac.get.ts` (document del client) · `server/middleware/well-known.ts`
  (`/.well-known/oauth-protected-resource/api/v1`) · `app/pages/settings.vue` i la landing (enllaç «App de Mac»).
- **App (`whitespring-mac`):** `MenuBarExtra` en format menú, `LSUIElement`; client HTTP de `/api/v1` amb Bearer;
  `ASWebAuthenticationSession`; Clauer (data protection, `AfterFirstUnlockThisDeviceOnly`, sense sincronitzar);
  `SMAppService` per arrencar amb el Mac; KeyboardShortcuts; Sparkle 2; `Localizable.xcstrings` en català.

## API

Sense rutes noves a `/api/v1`. Fa servir `GET /me`, `GET /timer`, `POST /timer/start|stop|switch`, `GET /today`,
`GET /assist/next-task`, `POST /quick-items` i, per a OAuth, `/.well-known/*`, `/oauth/authorize`, `/oauth/token`,
`/oauth/revoke`. Nou fora de `/api/v1`: `GET /oauth/clients/mac` (document del client, públic).

## Behaviors

Per ordre de risc:
1. **Només el client oficial pot fer servir l'esquema privat**, i només si coincideix exactament amb el declarat;
   qualsevol altre client continua limitat a https i loopback.
2. **El document del client no surt de la instal·lació:** es resol en memòria, mai amb una petició a la xarxa.
3. **Mateixos permisos:** un token de l'app no pot fer res que el mateix compte no pugui fer, i el que porta `approval`
   respon `approval_required`.
4. **Una sola renovació alhora** i tancar sessió revoca la concessió; un token rotat reutilitzat revoca tot.
5. **El temps el posa el servidor:** l'app només pinta l'instant de `GET /timer`.
6. **Lleugera:** memòria i CPU mesurades en una sessió de 8 h en un build signat (objectiu orientatiu: sota 30 MB i sense
   CPU apreciable en repòs).

## Build tickets

### OR-1 — El servidor accepta l'app d'escriptori

- **Goal:** que l'app pugui entrar a qualsevol instal·lació amb OAuth.
- **Scope:** client oficial i document; esquema privat; recurs `/api/v1`; proves; `docs/permissions.md` i
  `docs/deployment.md`.
- **Done means:** un flux PKCE complet amb `app.whitespring.desktop:/oauth` com a redirecció dona un token que fa
  `GET /timer`; un altre client amb un esquema privat és rebutjat.
- **Checklist:** `tests/oauth.test.ts`; `contracts`; tipus.

### OR-2 — Projecte de l'app

- **Goal:** esquelet del repositori `whitespring-mac` que compila i arrenca a la barra de menús.
- **Scope:** projecte Xcode, macOS 15, universal, `LSUIElement`, català, llicència i avisos, README.
- **Done means:** l'app arrenca sense icona al Dock i mostra el menú buit amb «Configuració» i «Surt».

### OR-3 — Inici de sessió

- **Goal:** connectar-se a una instal·lació.
- **Scope:** adreça, descobriment, PKCE amb `ASWebAuthenticationSession`, Clauer, renovació única, tancar sessió, pla B
  amb token.
- **Done means:** contra whitespring.minerva-ds.com, entrar, reiniciar l'app (continua connectada), tancar sessió (la
  concessió desapareix de Configuració → API).

### OR-4 — Temporitzador a la barra

- **Goal:** veure i controlar el temps.
- **Scope:** `h:mm` cada minut, refresc de 30 s i en despertar, «Atura», «Canvia de tasca», «Comença la suggerida»,
  «Què toca ara», sense connexió, errors, `Idempotency-Key`.
- **Done means:** iniciar a la web es veu a la barra en menys de 30 s; aturar des de la barra es veu a la web.

### OR-5 — Apuntar a la llista ràpida

- **Goal:** apuntar sense obrir res.
- **Scope:** KeyboardShortcuts amb ⌃⌥Espai, camp flotant accessible, confirmació, canviar la drecera.
- **Done means:** amb una altra app al davant, la drecera afegeix l'element i apareix a «Avui».

### OR-6 — Configuració, arrencada i accessibilitat

- **Scope:** finestra de configuració, «Obre en iniciar el Mac», «Obre Whitespring», VoiceOver i teclat a tot arreu.
- **Done means:** tot el recorregut es fa amb VoiceOver i només teclat.

### OR-7 — Distribució i actualitzacions

- **Scope:** signatura Developer ID amb runtime endurit, notarització, DMG, Sparkle 2 (EdDSA, canal signat), publicació
  a GitHub Releases; versió de prova sense signar mentre arriba el compte.
- **Done means:** un Mac net baixa el DMG, l'obre sense avisos de Gatekeeper i rep una actualització de prova.

### OR-8 — Enllaços a la web

- **Scope:** `NUXT_PUBLIC_DESKTOP_APP_URL`; «App de Mac» a Configuració (amb què fa i com s'instal·la) i a la landing.
- **Done means:** l'enllaç apareix només si està configurat i porta a l'última versió.

### OR-9 — Docs i verificació

- **Scope:** `docs/product-spec.md`, `docs/integrations.md`, `docs/permissions.md`, `docs/deployment.md`,
  `docs/verification.md` (mesures de 8 h, Gatekeeper, VoiceOver), `AGENTS.md`; README de `whitespring-mac`.
- **Done means:** els docs descriuen l'app tal com funciona i les mesures en un Mac real hi són anotades.
