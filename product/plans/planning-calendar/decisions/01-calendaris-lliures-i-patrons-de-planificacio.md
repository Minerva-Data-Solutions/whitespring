## Question

Quines biblioteques de calendari lliures per a Vue 3 (o sense marc) serveixen per a la Planificació — FullCalendar (nucli MIT; vistes de recursos de pagament), Schedule-X, vue-cal, Toast UI Calendar, EventCalendar (vkurko), DayPilot Lite, Qalendar i altres —, amb quina llicència real (també de les dependències i dels connectors de pagament), mida, manteniment, zones horàries i canvi d'hora, i sobretot arrossegar per crear, moure i redimensionar, accessibilitat amb teclat i lector, i mòbil? Com resolen Google Calendar, Outlook, Cron/Notion Calendar i Motion crear arrossegant i l'alternativa de teclat?

## Done means

Asset amb la comparativa amb fonts primàries (llicències comprovades al codi), els patrons de crear arrossegant i d'accessibilitat, i una recomanació: quina biblioteca o millorar la graella pròpia, amb els riscos.

## Type

research

## Status

closed

## Claimed by

Claude (subagent de recerca, 2026-11-19)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

Asset: [01-calendaris-lliures-i-patrons-de-planificacio](../assets/01-calendaris-lliures-i-patrons-de-planificacio.md)

## Answer

Recerca feta (2026-11-19), vegeu l'asset. Les decisions les pren el propietari als tiquets següents. Resum:

- **El teclat decideix.** Cap biblioteca lliure documenta moure, redimensionar o crear un bloc amb el teclat (s'ha
  comprovat al codi publicat): caldria refer les fletxes, Maj+↑↓ i `d` a sobre de qualsevol, i les proves A19.
- **FullCalendar 7.1.5:** MIT per a les vistes de setmana, temes nous i fosc, zones IANA; les persones en columnes són
  el paquet de pagament (des de 480 $).
- **Schedule-X 4.9.1:** nucli MIT, però des de la v4 arrossegar, redimensionar, crear i les persones són de pagament.
  Descartat.
- **EventCalendar (vkurko) 5.20.0:** la millor opció lliure: tot MIT, persones en columnes incloses, crear
  arrossegant, trams, zones IANA, mantenir premut al tàctil, variables CSS i tema fosc, ~39 kB. És Svelte per dins:
  caldria un embolcall propi per a Vue. Un sol mantenidor.
- **vue-cal 5** encara en candidata, sense accessibilitat. **DayPilot Lite** sense tàctil. **Toast UI** arxivat,
  **Qalendar** abandonat. Descartats.
- **Google Calendar:** clicar o arrossegar sobre una franja obre una finestreta amb el títol i «Desa»; els detalls van
  a part. **Motion** crea per defecte una tasca amb hora en arrossegar, el més semblant al nostre model.
- **WCAG 2.5.7** demana una manera amb un sol punter sense arrossegar (el teclat sol no n'hi ha prou): clicar una
  franja i omplir un formulari ja ho compleix.
- **Proposta (INICIAL):** millorar la graella pròpia: crear arrossegant amb trams de 15 min (mantenir premut al
  tàctil); en deixar anar, una finestreta al costat del bloc amb un cercador de tasca i «Desa» (i «Més opcions»);
  clicar una franja obre la mateixa finestreta; un cursor de franja per al teclat (fletxes, Maj+↓ per allargar, Retorn
  o `n` per crear); solapaments i ocupació avisen però no impedeixen; línia d'ara, jornada marcada i blocs més clars.
  Pla B: EventCalendar 5.20.0, construint nosaltres tota la capa de teclat.

