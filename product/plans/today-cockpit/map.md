# Avui: el dia d'un cop d'ull

## Destination

Brief + spec slim de **`today-cockpit`**, sense decisions obertes: en entrar a Whitespring, cada persona (admin o
treballador) veu a Avui, molt visual i informatiu, el que ha de fer durant el dia — el que és urgent, la programació del
dia, prioritats i estats, la llista ràpida i la resta d'informació útil — amb gràfics de la mateixa biblioteca que la
comptabilitat; el mateix per API i agents. Inclou rondes de nasty judge sobre la pantalla actual i la nova.

## Notes

- Versió: **v0.31.0** (CONFIRMAT pel propietari, 2026-12-04), després de la tresoreria (v0.29.0) i la salut dels
  projectes (v0.30.0).
- Demanat pel propietari (2026-12-04): «que jo i els meus treballadors només entrar tinguem el dia visible, coses
  urgents, la programació del dia, prioritats, estats, etc. […] la llista ràpida, totes aquestes coses. Que sigui molt
  visual i molt informatiu de manera que només entrar ja sapiguem què hem de fer durant el dia, la planificació i tota la
  informació». Refactorització d'UI i UX amb el nasty judge de la pantalla d'Avui.
- **Gràfics:** la biblioteca que fa servir la tresoreria (PR #6, branca `claude/accounting-treasury`): `@unovis/ts` i
  `@unovis/vue` 1.8.1 (Apache-2.0), només de client (`Chart*Plot.client.vue` carregats amb `Lazy…`, imports per subcamí,
  colors `--vis-*` del tema), amb `ChartCard.vue` i `ChartMonthlyBars*.vue`. Avui AGENTS.md la limita a l'Inici de
  comptabilitat ([accounting 19](../accounting/decisions/19-biblioteca-de-grafics-i-inici-d-akaunting.md)): fer-la servir
  a Avui amplia aquesta decisió. **Depèn que el PR #6 es fusioni.**
- Base (v0.28.0):
  - `app/pages/today.vue` (347 línies): `GET /api/v1/today`, tasca suggerida (`/assist/next-task`), propostes per
    aprovar, sol·licituds noves, objectius (`GoalStrip`), llista ràpida (`QuickList`), propers passos de clients,
    resums de període, venciments;
  - planificació amb blocs i sessions reals (v0.15.0), temporitzador al servidor, capacitat (v0.19.0), bosses d'hores
    (v0.18.0), assistent (⌘J, v0.24.0), push (v0.25.0); salut dels projectes planificada (v0.30.0, bloc «Els teus
    projectes en risc» a Avui);
  - rondes anteriors del jutge sobre Avui (v0.24.0–v0.25.1): [ui-review-projects-today](../ui-review-projects-today/)
    (assets 02, 04, 06, 08, 10, 12; última nota UI 9/10).
- Invariants: permisos al servidor; àrea personal i llista ràpida invisibles per a altres; imports només amb permís;
  desconegut ≠ zero; venciment ≠ bloc ≠ sessió; el comptador només pinta marques del servidor; accessible (estats no
  només per color, alternativa textual als gràfics); tot per API i agents (Avui es calcula en un servei).
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.

## Decisions so far

- [Avui en eines comparables](./decisions/01-avui-en-eines-comparables.md) ([asset](./assets/01-avui-en-eines-comparables.md)) — recerca: endarrerit → avui → després; agenda a part de la llista; l'únic gràfic recurrent és planificat vs disponible; persona i equip separats; rituals de planificar i tancar el dia.
- [Judici de l'Avui actual](./decisions/02-judici-de-l-avui-actual.md) ([asset](./assets/02-judici-de-l-avui-actual.md)) — UI 5/10 · UX 4/10: pàgina de pendents, no vista del dia; cal agenda proporcional, «Ara» al servidor, disponible/planificat/registrat, primer cop d'ull al mòbil i urgències prioritzades.
- [Què hi ha a Avui i en quin ordre](./decisions/03-que-hi-ha-a-avui-i-en-quin-ordre.md) — Ara → Necessita atenció → El dia → Tasques d'avui → Llista ràpida i objectius → Clients; «Ara» i urgències al servidor; llista ràpida a dalt; admin + «L'equip avui»; rituals FUTUR (CONFIRMAT 2026-12-04).
- [Visualitzacions i gràfics](./decisions/04-visualitzacions-i-grafics.md) — línia del temps proporcional en HTML/CSS; barra disponible/planificat/registrat (desconeguda ≠ 0); Unovis per a la setmana i l'equip; estats amb color, icona i text; alternativa textual; mòbil en una columna (CONFIRMAT 2026-12-04).
- [Accions i dades](./decisions/05-accions-i-dades.md) — temporitzador, tasques, llista ràpida, propostes i assistent des d'Avui; refresc en entrar, en tornar i després d'actuar; `GET /today` ampliat + `/today/team`; estat als blocs, urgències i equip al servidor (CONFIRMAT 2026-12-04).

- [Prototip](./decisions/06-prototip.md) ([prototip](./assets/06-prototip/index.html), judicis r1–r7) — set rondes del jutge (UI 8,8 · UX 8,5 a la 7a); revisa 03–05: Ara | Atenció → El dia a amplada completa → columnes; vençudes a Tasques; replanificar des d'Avui (arrossegar, teclat, diàleg; avui i altres dies; el restant d'un bloc començat); alçades naturals (CONFIRMAT 2026-12-04).

Fase B (2026-12-04): [brief](../../features/today-cockpit.md) · [spec](../../specs/today-cockpit.md) · [v0.31.0](../../v0.31.0/overview.md).

## Not yet specified

- Si cada persona pot reordenar, amagar o fixar blocs d'Avui (INICIAL: no; ordre fix).
- Moure esdeveniments del calendari extern des d'Avui (INICIAL: no).

## Out of scope

- Comptabilitat i tresoreria a Avui més enllà d'avisos (el seu Inici és a Comptabilitat).
- Control de presència: res compara la jornada amb les hores reals.
- Rituals «Planifica el dia» i «Tanca el dia», i franges horàries de la jornada: FUTUR (tiquets 03 i 05).
