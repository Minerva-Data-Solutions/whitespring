# App instal·lable (escriptori i mòbil)

## Destination

Brief + spec slim d'**`installable-app`**, sense decisions obertes: Whitespring s'instal·la des del navegador a Mac,
Windows, iOS i Android (PWA) amb finestra, icona i nom propis de cada instal·lació, i queda decidit què fa sense
connexió, si avisa amb notificacions push i si el portal de client també s'instal·la. El mateix mapa deixa decidit què
es fa després amb les apps natives i els widgets.

## Notes

- Versió: **v0.25.0** (CONFIRMAT pel propietari, 2026-12-01), després de la v0.24.0.
- Destinació CONFIRMADA pel propietari (2026-12-01): «PWA primer». Les apps natives i els widgets no són feina de la
  v0.25.0; aquí només se'n fa la recerca i la decisió per a una versió posterior.
- Demanat pel propietari (2026-12-01): convertir l'aplicació en app d'escriptori i de mòbil «per treballar des de
  qualsevol lloc», amb la prioritat posada en el rendiment i l'eficiència. Va preguntar pels widgets: una PWA no en pot
  fer a iOS, Android ni macOS (confirmat a la recerca 01).
- Base (v0.23.1, comprovat al codi):
  - Nuxt 4.6.4 amb SSR sobre Nitro i Node; sessió amb galeta (Better Auth); `/api/**` amb `Cache-Control: no-store`.
  - Disseny de mòbil ja fet: barra de pestanyes, calaix i marges de seguretat (`app/layouts/default.vue`).
  - Marca per instal·lació a la base de dades: `brandName`, `logoUrl` (una URL), `primaryColor`. Cap icona d'app.
  - **Cap manifest, cap service worker, cap icona ni favicon propis** (`public/` només té imatges de la landing).
  - Avisos dins l'app i per correu opcional (`server/services/notifications.ts`), amb preferències per persona; el
    nom del recurs, mai el contingut. Cap notificació push.
  - Temporitzador: el servidor marca l'hora; start/stop/switch transaccionals i idempotents (`Idempotency-Key`).
  - Portal de client a `/portal`, amb audiència separada.
  - Capçaleres: `X-Frame-Options: DENY`, `Permissions-Policy` restrictiva.
- Invariants que pesen aquí: res de Minerva al codi (nom, icona i colors configurables sense fork); l'app funciona
  sense cap servei extern; el que surt cap a tercers es decideix amb el propietari; tot per `/api/v1` (també les
  subscripcions a avisos, si n'hi ha); temps amb el rellotge del servidor i sense solapaments; accessible; simple i
  mínim (dependències noves només MIT, BSD, Apache-2.0 o ISC).
- Skills: `grill-me` per als tiquets de decisió; `research` per a la recerca.
- El mapa `project-health` també tenia la v0.25.0. El propietari tria l'app instal·lable per a la v0.25.0
  (2026-12-01); la salut dels projectes passa a la v0.26.0.
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.
- Contracte (fase B, 2026-12-01): [brief](../../features/installable-app.md) · [spec](../../specs/installable-app.md) · [v0.25.0](../../v0.25.0/overview.md).

## Decisions so far

- [Què pot fer una PWA a cada plataforma](./decisions/01-que-pot-fer-una-pwa-a-cada-plataforma.md) ([asset](./assets/01-que-pot-fer-una-pwa-a-cada-plataforma.md)) — recerca: s'instal·la sense service worker (a iOS i Safari, a mà); cap widget enlloc (el de Windows 11 no encaixa amb una instal·lació per empresa); dreceres a tot arreu menys a iOS, insígnia a iOS, macOS i Windows, push a iOS només instal·lada; a iOS cal tornar a iniciar sessió; el nom i la icona no s'actualitzen sols.
- [Web Push sense serveis externs](./decisions/03-web-push-sense-serveis-externs.md) ([asset](./assets/03-web-push-sense-serveis-externs.md)) — recerca: no cal cap compte ni clau de tercers (VAPID); Apple, Google, Mozilla o Microsoft veuen metadades però no el text; `web-push` és MPL-2.0 i es descarta, es pot fer amb `node:crypto` sense dependència; a iOS només amb l'app instal·lada; proposta: opcional, apagat sense claus, com a darrers talls de la v0.25.0.
- [Service worker i manifest amb Nuxt](./decisions/02-service-worker-i-manifest-amb-nuxt.md) ([asset](./assets/02-service-worker-i-manifest-amb-nuxt.md)) — recerca: a mà, sense `@vite-pwa/nuxt`; el worker no cal per instal·lar ni accelera res (només pàgina sense connexió i base per al push); manifest des d'una ruta Nitro amb la marca de la instal·lació; `logoUrl` no serveix d'icona (tres opcions sense dependències); una sola app millor que dues; producció serveix els fitxers sense comprimir.
- [Widgets i apps natives](./decisions/04-widgets-i-apps-natives.md) ([asset](./assets/04-widgets-i-apps-natives.md)) — recerca: un widget del temporitzador vol codi natiu a cada plataforma (Swift, Kotlin) i els embolcalls no l'estalvien; el camí més barat és una app companya petita contra `/api/v1/timer` (estimació: iOS 4–6 setmanes, Android 3–5); Apple 99 USD l'any, Google 25 USD; el push natiu demana un relleu central.
- [Què funciona sense connexió](./decisions/05-que-funciona-sense-connexio.md) — sense xarxa l'app només ho diu: pàgina pròpia «Sense connexió» (service worker mínim; el llindar de 100 ms al mòbil ja només decideix si es registra a tot arreu o només on hi ha push) i, amb l'app oberta, una franja a dalt i recàrrega sola en tornar; cap dada al dispositiu, res de llegir ni d'escriure sense connexió (CONFIRMAT 2026-12-01).
- [Notificacions push](./decisions/06-notificacions-push.md) — hi ha push a la v0.25.0, opcional i apagat sense claus VAPID; el propietari accepta el pas xifrat per Apple, Google, Mozilla o Microsoft; el push mana sobre el llindar de rendiment; mateix titular que la campaneta (nom del recurs, mai contingut); interruptor per tipus, activats d'entrada els que demanen acció; clients del portal, pendent de la decisió del portal (CONFIRMAT 2026-12-01).
- [Identitat de l'app instal·lada](./decisions/07-identitat-de-l-app-instal-lada.md) — la icona la puja l'administració (imatge quadrada; el navegador en fa les mides) i, si no n'hi ha, és la marca neutra de Whitespring; la finestra pren el to de la superfície de l'app, no el color de marca; nom de marca amb un «nom curt» opcional; la mateixa icona fa de favicon (CONFIRMAT 2026-12-01).
- [El portal de client també s'instal·la?](./decisions/08-el-portal-de-client-tambe-s-instal-la.md) — una sola app per a tothom (mateix nom i icona; el client hi veu el portal), sense app separada; el push dels clients queda per a més endavant, amb el mecanisme preparat (CONFIRMAT 2026-12-01).
- [Apps natives i widgets després de la PWA](./decisions/09-apps-natives-i-widgets-despres-de-la-pwa.md) — es decideix amb ús real: cap mapa de natives ara; l'equip fa servir iPhone i Mac; si el widget es troba a faltar, app companya petita en Swift (iOS primer, després Mac), sense embolcalls; es torna a mirar unes quatre setmanes després de la v0.25.0 (CONFIRMAT 2026-12-01).

## Not yet specified

<!-- Buit: destinació assolida l'1 de desembre de 2026. Les dreceres, la insígnia, què obre l'app, com s'explica la
instal·lació, l'avís de versió nova, la compressió al proxy i les proves en dispositius reals queden decidits com a
INICIALS a l'spec. -->

## Out of scope

- Apps natives, botigues (App Store, Google Play) i widgets a la v0.25.0: es decideixen aquí per a una versió
  posterior ([Apps natives i widgets després de la PWA](./decisions/09-apps-natives-i-widgets-despres-de-la-pwa.md)).
- Widget al tauler de Windows 11 des del manifest, a la v0.25.0: experimental, només Edge i lligat a un paquet de la Microsoft
  Store; no encaixa amb una instal·lació per empresa ([recerca 01](./decisions/01-que-pot-fer-una-pwa-a-cada-plataforma.md)).
- Llegir sense connexió l'últim que s'ha vist, i escriure o fer anar el temporitzador sense connexió: no es desa cap
  dada al dispositiu i el servidor mana en el temps ([Què funciona sense connexió](./decisions/05-que-funciona-sense-connexio.md)).
- Push per als clients del portal a la v0.25.0: més endavant, apuntat a [product/backlog.md](../../backlog.md)
  ([El portal de client també s'instal·la?](./decisions/08-el-portal-de-client-tambe-s-instal-la.md)).
- Una app separada per al portal (nom i icona propis): dues apps al mateix domini porten problemes (recerca 02).
- Electron: un Chromium sencer per finestra, contrari a la prioritat de rendiment (2026-12-01).
