# Temes

## Version

**v0.34.0** (INICIAL, proposada i acceptada pel propietari el 2026-12-07 amb «tot per defecte»), publicada el 2026-12-07. Una funció petita
després de «Tot amb el teclat» (v0.33.0); la v0.32.0 continua reservada per a l'app de Mac.

## Plan

- Camí ràpid de pathfinder: sense mapa; les decisions són a la spec ([specs/themes.md](../specs/themes.md#decisions-locked)).
- Forge: cap tiquet de decisió.

## Description

- **Triar com es veu l'app:** cada persona tria el seu tema a El meu compte —Automàtic, Whitespring clar, Whitespring
  fosc, Dracula, Nord o Solarized clar— i la tria la segueix a tots els dispositius. L'admin tria el de la instal·lació.
- **Fer-se'n un:** amb selectors de color i una vista prèvia en viu, o enganxant un JSON (el format propi o un tema de
  DaisyUI 5). Privat per defecte; es pot compartir amb l'equip i exportar.
- **Sempre llegible:** el servidor comprova el contrast i no desa un tema amb el text il·legible.

## Value

Hi ha qui treballa moltes hores a l'app i té el seu tema de sempre (Dracula, Nord…). Triar-lo fa l'app més pròpia sense
fork ni CSS a mà, i sense perdre l'accessibilitat que ja té.

## Primary User Stories

1. Com a persona de l'equip, trio Dracula a El meu compte i el veig de seguida, també al mòbil i a l'app instal·lada.
2. Com a persona, faig un tema meu amb selectors de color, en veig una vista prèvia i el contrast, i el desa.
3. Com a persona, enganxo un tema de DaisyUI o un JSON exportat i el converteixo en un tema meu.
4. Com a admin, comparteixo un tema amb l'equip i el poso per defecte a la instal·lació.
5. Com a agent, creo un tema per API amb els colors d'una marca i el comparteixo perquè l'equip el triï.

## Requirements

- Sis temes predeterminats; «Automàtic» segueix clar/fosc del sistema (com ara).
- Preferència de tema per persona al servidor; tema per defecte de la instal·lació a Configuració (admin).
- Temes propis amb una llista tancada de colors (fons, superfície, text, línies, primari i el seu text, accent, èxit,
  avís, error, focus, els sis tons de categoria) i una base clara o fosca; el que falta es pren de la base.
- Editor amb vista prèvia en viu i informe de contrast; importar i exportar JSON (propi i DaisyUI 5).
- El servidor refusa un tema amb text principal o text de botó per sota de 4,5:1; la resta de contrastos, avís.
- Només colors `#rgb` / `#rrggbb` validats al servidor; mai CSS lliure.
- Sense parpelleig: la pàgina ja surt amb el tema de la persona.
- Tot per `/api/v1` i MCP; la preferència d'una persona només la canvia ella.

## Constraints

- Una instal·lació, sense multiempresa. El portal de client no canvia: sempre Whitespring amb el color de marca.
- El color de marca de Configuració només afecta els temes Whitespring.
- Accessibilitat: focus visible i estats que no depenen només del color en tots els temes; axe en verd amb cada
  predeterminat.
- Llicències: les paletes de Dracula, Nord i Solarized són MIT; s'atribueixen a `NOTICE`.

## Dependencies

Cap. Fa servir les preferències de persona (`PATCH /me/preferences`, v0.33.0) i els ajustos amb `version` (v0.30.0).
