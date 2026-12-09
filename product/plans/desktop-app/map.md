# App d'escriptori per al Mac

## Destination

Brief + spec slim de **`desktop-app`**, sense decisions obertes: una app nativa per al Mac, molt lleugera i ràpida,
que es baixa com un paquet (sense botiga) i que fa a l'instant el que es fa més sovint (temporitzador, apuntar a la
llista ràpida, veure què toca), connectada a la instal·lació de cada empresa per la mateixa API i amb els mateixos
permisos que la web.

## Notes

- Demanat pel propietari (2026-12-04): «preparar una aplicació d'escriptori nativa (de la forma més performance i
  ràpida)», «optimitzada per Mac», «descarregable amb un paquet i ja està, sense voler posar-la a la botiga d'Apple».
- Canvia una decisió confirmada: [installable-app 09](../installable-app/decisions/09-apps-natives-i-widgets-despres-de-la-pwa.md)
  deia que les natives es decidirien amb ús real (unes quatre setmanes després de la v0.25.0). El propietari ho avança.
  Cal reflectir-ho a `AGENTS.md` («Fora del MVP») i a `docs/decisions.md` en tancar el pla.
- L'equip fa servir **iPhone i Mac** ([team-devices]). Aquí, només Mac; l'iPhone queda fora (vegeu Out of scope).
- Base: la PWA de la v0.25.0 (s'instal·la des de Safari amb «Afegeix al Dock», push web opcional) i l'API `/api/v1`
  (temporitzador `GET /timer`, `POST /timer/start|stop|switch`; llista ràpida `GET /quick-list`, `POST /quick-items`;
  `GET /assist/next-task`; `GET /today`).
- Servidor OAuth (opcional, `MCP_OAUTH=on`, actiu a producció): clients públics identificats per un document de
  metadades (CIMD, `client_id` = URL HTTPS), PKCE, redireccions de loopback a qualsevol port; sense registre dinàmic.
  Els clients OAuth es tracten com a assistents: el que surt fora (client, imports) va a proposta.
- Recerca prèvia: [installable-app, recerca 04](../installable-app/assets/04-widgets-i-apps-natives.md) (WidgetKit,
  barra de menús, Developer ID, notarització, costos).
- Instal·lació de Minerva: `https://whitespring.minerva-ds.com` (des de la v0.28.1).
- Versió: **v0.32.0** (CONFIRMAT pel propietari, 2026-12-04), després de la tresoreria v0.29.0, la salut dels projectes
  v0.30.0 i l'Avui nou v0.31.0.
- Recerca (2026-12-04): [02 tecnologia i rendiment](./assets/02-tecnologia-i-rendiment.md) (inclou mesures locals
  d'una app de barra de menús mínima), [03 inici de sessió](./assets/03-inici-de-sessio.md),
  [05 distribució i actualitzacions](./assets/05-distribucio-i-actualitzacions.md).
- Forge: tiquets locals. Pla, no fer.

## Decisions so far

Totes CONFIRMADES pel propietari el 2026-12-04 («tot el per defecte em sembla bé»).

- [Què fa l'app](./decisions/01-que-fa-l-app.md) — barra de menús amb el temporitzador (`h:mm`), «Què toca ara», drecera global per a la llista ràpida i «Obre Whitespring»; widget després; sense finestra web ni avisos propis
- [Tecnologia i rendiment](./decisions/02-tecnologia-i-rendiment.md) — Swift 6 + SwiftUI, macOS 15, binari universal, només KeyboardShortcuts (MIT)
- [Inici de sessió](./decisions/03-inici-de-sessio.md) — OAuth amb PKCE i esquema privat; client oficial servit per cada instal·lació; `/api/v1` com a recurs; pla B token personal
- [Dades al moment](./decisions/04-dades-al-moment.md) — `GET /timer` cada 30 s, en despertar i després de cada acció
- [Distribució i actualitzacions](./decisions/05-distribucio-i-actualitzacions.md) — DMG signat i notaritzat (99 USD l'any), Sparkle 2, prova sense signar mentrestant
- [On viu el codi](./decisions/06-on-viu-el-codi.md) — repositori públic propi `whitespring-mac`, compilació al Mac del propietari
- [Finestra amb l'app web](./decisions/07-finestra-amb-l-app-web.md) — CONFIRMAT 2026-12-08: finestra amb la web de la instal·lació, icona al Dock i barra de menús amb un sol inici de sessió (0.2.0); substitueix el «sense finestra web» de la 01

## Not yet specified

<!-- resolt a l'spec: sense connexió l'app ho diu; accessibilitat del menú -->

## Out of scope

- App per a iPhone i iPad (es pot plantejar després, amb el mateix codi Swift).
- Windows i Linux: l'equip només fa servir Mac.
- Mac App Store: el propietari no la vol a la botiga.
- Electron i Tauri: pesen més per al que es demana (recerques 02 i installable-app 04).
- Avisos propis de l'app ([01](./decisions/01-que-fa-l-app.md)); la finestra web sí que hi és des de la 0.2.0 ([07](./decisions/07-finestra-amb-l-app-web.md)).
