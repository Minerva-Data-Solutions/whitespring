# Calendari de planificació

## Destination

Brief + spec slim de la **v0.15.0 `planning-calendar`**, sense decisions obertes: Planificació té un
calendari bonic i molt fàcil de fer servir (lliure, amb llicència compatible, o el nostre millorat), on arrossegar sobre
una franja buida crea un bloc directament, com a Google Calendar, amb una alternativa de teclat completa. Tot continua
operable per API i MCP.

## Notes

- Versió: **v0.15.0** (CONFIRMAT pel propietari, 2026-11-19).
- Demanat pel propietari (2026-11-17, `product/backlog.md` punts 3 i 4): «canviar el widget per un de lliure (OSS),
  bonic i molt fàcil de fer servir» i «arrossegar sobre una franja buida crea el bloc o l'esdeveniment directament, com
  a Google Calendar».
- Base (v0.14.0), `app/pages/planning.vue` (graella pròpia, 376 línies, sense biblioteca):
  - setmana per persona (selector de persona) amb blocs de colors per projecte; al mòbil, un dia alhora;
  - moure i redimensionar arrossegant (trams de 15 min), i amb el teclat: fletxes (15 min / 1 dia), Maj+↑↓
    redimensiona, `d` copia al dia següent; formulari «Nou bloc» i diàleg d'edició (duplicar, repetir);
  - clicar una franja buida obre el formulari amb l'hora; crear arrossegant no existeix;
  - ocupació del calendari connectat (només intervals), càrrega per dia, avís de solapament;
  - un bloc sempre és d'una tasca i d'una persona (`planned_blocks`); no hi ha «esdeveniments» sense tasca.
- Invariants: venciment ≠ bloc ≠ sessió; blocs amb `version` (409 `stale`); res al portal; l'àrea personal invisible
  per a tothom excepte el seu propietari; l'ocupació del calendari connectat només intervals, mai títols; A19
  (alternativa a l'arrossegament, WCAG 2.5.7; focus visible; 24 px); llicències MIT/BSD/Apache-2.0/ISC al bundle, res
  de GPL/AGPL ni de mòduls de pagament.
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.
- Contracte (fase B, 2026-11-19): [brief](../../features/planning-calendar.md) · [spec](../../specs/planning-calendar.md) · [v0.15.0](../../v0.15.0/overview.md).

## Decisions so far

- [Calendaris lliures i patrons de planificació](./decisions/01-calendaris-lliures-i-patrons-de-planificacio.md) ([asset](./assets/01-calendaris-lliures-i-patrons-de-planificacio.md)) — recerca: cap biblioteca lliure fa moure, redimensionar ni crear amb el teclat; FullCalendar i Schedule-X tenen de pagament el que necessitem (persones, o arrossegar a Schedule-X); EventCalendar (MIT, Svelte) és la millor lliure; Google crea amb una finestreta en deixar anar; proposta: millorar la graella pròpia amb crear arrossegant, finestreta amb cercador de tasca, cursor de franja per al teclat i aspecte més clar; pla B EventCalendar.
- [Biblioteca o graella pròpia](./decisions/02-biblioteca-o-graella-propia.md) — millorem la graella pròpia, sense biblioteca nova; es mantenen el teclat d'ara, un dia alhora al mòbil, l'ocupació i la càrrega; els colors per projecte es decideixen amb l'aspecte.
- [Vistes i què mostra](./decisions/03-vistes-i-que-mostra.md) — setmana i dia (mòbil, un dia); a més dels blocs, l'ocupació i la càrrega: sessions reals amb un altre estil, venciments a dalt de la columna i línia d'ara; s'obre a l'inici de jornada, desplaçable per les 24 h, amb les hores de fora apagades.
- [Crear arrossegant](./decisions/04-crear-arrossegant.md) — en deixar anar, finestreta amb cercador de tasques, «Desa» i «Més opcions»; sempre un bloc de tasca (amb opció de crear la tasca al moment); solapaments avisen però es crea; sense arrossegar: clic a una franja, cursor de franja amb el teclat i mantenir premut al tàctil.
- [Aspecte i facilitat](./decisions/05-aspecte-i-facilitat.md) ([prototip](./assets/05-prototip-calendari.html)) — colors per projecte; el bloc porta títol, hora i durada, i projecte; 60 px per hora; el prototip queda com a referència.

## Not yet specified

<!-- destinació assolida (2026-11-19): la resta va fora de la v0.15.0 o queda INICIAL als tiquets. -->

## Out of scope

- Fora de la v0.15.0 (2026-11-19): vista d'equip amb una columna per persona, setmana laboral, mes, i una hora de final de jornada.
