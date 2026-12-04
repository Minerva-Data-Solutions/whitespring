# App d'escriptori per al Mac

## Version

**v0.32.0** (CONFIRMAT pel propietari, 2026-12-04). Després de la tresoreria (v0.29.0), la salut dels projectes
(v0.30.0) i l'Avui nou (v0.31.0).

## Plan

- Mapa: [desktop-app](../plans/desktop-app/map.md) · Forge: tiquets locals
- Spec: [specs/desktop-app.md](../specs/desktop-app.md) · Recerca:
  [02 tecnologia i rendiment](../plans/desktop-app/assets/02-tecnologia-i-rendiment.md),
  [03 inici de sessió](../plans/desktop-app/assets/03-inici-de-sessio.md),
  [05 distribució i actualitzacions](../plans/desktop-app/assets/05-distribucio-i-actualitzacions.md)

## Description

- **Una app nativa per al Mac, petita i ràpida**, que viu a la barra de menús: la tasca en marxa i el seu temps, aturar,
  canviar o començar la tasca suggerida, i què toca ara.
- **Apuntar sense obrir res:** una drecera global obre un camp per afegir a la llista ràpida.
- **Es baixa com un paquet**, signat i notaritzat, s'actualitza sola i es connecta a la instal·lació de cada empresa amb
  l'inici de sessió de sempre.

## Value

El que es fa desenes de vegades al dia (mirar què toca, iniciar o aturar el temps, apuntar una cosa) passa a ser
instantani i sense pàgines que carreguin, amb una app que ocupa uns KB i uns MB de memòria. La resta continua a la web.

## Primary User Stories

1. Com a la Bo, veig a la barra de menús «Maquetar la fitxa · 1:15» i l'aturo amb dos clics sense obrir el navegador.
2. Com a la Mia, premo ⌃⌥Espai, escric «trucar a la gestoria» i ja és a la meva llista ràpida.
3. Com a la Bo, quan no tinc res en marxa, «Comença la suggerida» inicia la tasca que l'app em proposa per a ara.
4. Com a administradora, comparteixo l'enllaç de baixada; cada persona l'instal·la, posa l'adreça de la instal·lació i
   entra amb el seu compte.
5. Com a la Mia, quan hi ha una versió nova, l'app s'actualitza sola.

## Requirements

- R1 **Barra de menús:** tasca en marxa i temps en `h:mm` (de l'instant del servidor), «Atura», «Canvia de tasca»,
  «Comença la suggerida», «Què toca ara», «Obre Whitespring»; sense icona al Dock
  ([01](../plans/desktop-app/decisions/01-que-fa-l-app.md)).
- R2 **Drecera global** (⌃⌥Espai, canviable) per afegir a la llista ràpida, sense permís d'accessibilitat.
- R3 **Natiu i lleuger:** Swift 6 + SwiftUI, macOS 15+, binari universal, una sola dependència (KeyboardShortcuts, MIT)
  ([02](../plans/desktop-app/decisions/02-tecnologia-i-rendiment.md)).
- R4 **Inici de sessió amb OAuth** contra la instal·lació (PKCE, esquema privat), tokens al Clauer, tancar sessió que
  revoca l'accés; pla B amb token personal ([03](../plans/desktop-app/decisions/03-inici-de-sessio.md)).
- R5 **Al moment:** temporitzador rellegit cada 30 s, en despertar el Mac i després de cada acció
  ([04](../plans/desktop-app/decisions/04-dades-al-moment.md)).
- R6 **Distribució sense botiga:** DMG signat amb Developer ID, notaritzat; actualitzacions amb Sparkle 2; baixada des
  d'un repositori públic propi ([05](../plans/desktop-app/decisions/05-distribucio-i-actualitzacions.md),
  [06](../plans/desktop-app/decisions/06-on-viu-el-codi.md)).
- R7 **Servidor:** client oficial de l'app servit per cada instal·lació, esquema privat de redirecció i `/api/v1` com a
  recurs, amb proves; enllaç «App de Mac» a Configuració i a la landing.
- R8 **Accessible:** menú (no finestra emergent), tot també fora de la barra, VoiceOver i teclat; interfície en català.

## Constraints

- **Res de Minerva al codi de l'app:** l'adreça de la instal·lació la posa la persona; identificador
  `app.whitespring.desktop`.
- **El servidor mana:** l'app no desa dades de feina, només el token; sense connexió ho diu i no canvia res.
- **Mateixos permisos que a la web:** l'app és un client OAuth tractat com un assistent; el que surt fora va a proposta.
- **Sense serveis externs nous:** el document del client el serveix la mateixa instal·lació; sense APNs ni relay.
- Llicències: Apache-2.0 per a l'app; dependències MIT/BSD/zlib (Sparkle, KeyboardShortcuts), amb els seus avisos.

## Dependencies

- OAuth per a clients MCP (v0.7.0, `MCP_OAUTH=on`), temporitzador i llista ràpida a l'API, `GET /assist/next-task`.
- Del propietari: número D-U-N-S, Apple Developer Program com a organització, certificat Developer ID, clau d'App Store
  Connect per notaritzar, Xcode instal·lat, repositori públic `whitespring-mac`.

## Fora d'aquesta versió

- Widget d'escriptori (WidgetKit), finestra amb la web, avisos propis, app per a iPhone, Windows i Linux.
