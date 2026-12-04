# Avui: el dia d'un cop d'ull — spec

## Version & scope

**v0.31.0** · brief [features/today-cockpit.md](../features/today-cockpit.md) · mapa
[plans/today-cockpit](../plans/today-cockpit/map.md) · prototip de referència
[06-prototip](../plans/today-cockpit/assets/06-prototip/index.html) (composició i llenguatge visual congelats; les
dades i els càlculs del prototip són il·lustratius, mana aquesta spec).

**Dins:** R1–R8 del brief. **Fora:** rituals «Planifica el dia» i «Tanca el dia», franges horàries de la jornada,
moure esdeveniments del calendari extern, reordenar o amagar blocs d'Avui (FUTUR); temps real (refresc en entrar, en
tornar i després d'actuar); control de presència; res al portal.

## Decisions locked

Del propietari, CONFIRMAT (2026-12-04):
- Contingut, ordre i rol ([03](../plans/today-cockpit/decisions/03-que-hi-ha-a-avui-i-en-quin-ordre.md), amb la revisió
  després del prototip): Ara | Atenció → El dia → columnes; vençudes a Tasques; l'admin, a més, L'equip avui.
- Visualitzacions ([04](../plans/today-cockpit/decisions/04-visualitzacions-i-grafics.md)): línia del temps en
  HTML/CSS; Unovis per a la setmana i l'equip (amplia [accounting 19](../plans/accounting/decisions/19-biblioteca-de-grafics-i-inici-d-akaunting.md));
  estats amb color, icona i text; alternativa textual completa.
- Accions i dades ([05](../plans/today-cockpit/decisions/05-accions-i-dades.md), revisat): temporitzador, tasques,
  llista ràpida, propostes i assistent des d'Avui; **replanificar des d'Avui** (avui i altres dies); `GET /today`
  ampliat i `GET /today/team`.
- Prototip ([06](../plans/today-cockpit/decisions/06-prototip.md)): cap espai buit fabricat (alçades naturals), cap
  informació repetida, rellotge i temporitzador en viu.

Decisions de spec, INICIALS:
- **Tres temps diferents, tres coses diferents.** Un *bloc* és pla (`planned_blocks`); una *sessió* és temps real
  (`time_entries`); un *venciment* és una data de la tasca. Replanificar només toca blocs: mai una sessió, mai el
  temporitzador. «Treu del dia» esborra el bloc (o en retalla el restant), no la tasca.
- **Ara, per ordre de prioritat** (servidor, `now.kind`): `running` (temporitzador obert; si a més hi ha un bloc o una
  reunió en curs, surten com a context) → `block` (bloc en curs d'una tasca no feta, sense temporitzador) → `busy`
  (ocupat al calendari connectat ara; suggereix què fer quan acabi) → `suggest` (primera tasca de Tasques d'avui sense
  bloc pendent; si totes en tenen, la primera) → `empty`. El pròxim compromís és el primer inici futur entre blocs
  pendents i ocupació del calendari. «X lliures fins a les H» = H − ara, on H és aquest pròxim compromís.
- **Indicadors, cadascun amb la seva semàntica:** `plannedMinutes` = suma de durades dels blocs del dia (amb
  solapaments, dues vegades); `pendingSpanMinutes` = unió de les franges de blocs pendents des d'ara (sense comptar
  solapaments); `registeredMinutes` = sessions del dia més el temporitzador obert; `workdayMinutes` = jornada del dia o
  `null` (desconeguda: mai 0). La UI els etiqueta així: «planificades de», «blocs pendents: X de franja», «registrat».
- **Durades exactes.** Moure no canvia la durada; el restant d'un bloc començat és exactament `endsAt − ara` (sense
  arrodonir). Les hores d'inici es mouen de 15 en 15 min des de l'interval original; arrodonir una durada només passa
  si la persona en tria una altra.
- **Franja (una sola regla per a punter, teclat, safata, diàleg i API d'Avui):** un bloc d'avui ha de començar a partir
  del quart d'hora vigent (`ceil(ara, 15 min)`) i acabar com a molt a la fi de la franja visible (jornada si n'hi ha,
  si no 8:00–19:00, la mateixa que la línia del temps); un altre dia, dins de la franja d'aquell dia. Fora de la franja
  no es desa i es diu per què, amb l'opció d'un altre dia. L'API de blocs (Planificació) no canvia: aquesta regla és
  d'Avui (UI i `dryRun`).
- **Destinació un altre dia:** el diàleg ofereix demà i els propers 5 dies laborables (jornada i festius). L'hora per
  defecte és la mateixa hora local; si xoca, el primer forat del dia que hi càpiga a partir d'aquella hora, i si no, des
  de l'inici de la franja; si no hi ha cap forat, la mateixa hora **amb el conflicte dit**. La zona «→ Demà» aplica
  aquesta política i ho anuncia («Textos legals passa a demà, 9:00–10:00 · xoca amb …»). Els conflictes es permeten
  (com a Planificació) però sempre s'anuncien abans de desar.
- **Bloc començat:** «Mou el que queda» = retallar el bloc a `ara` i crear-ne un de nou amb el restant, en una sola
  transacció (`POST /planned-blocks/{id}/remaining`). «Treu el que queda» = només retallar. Un bloc passat no fet es
  reprograma sencer (`PATCH`). Un bloc d'una tasca feta no es mou.
- **Per programar** (servidor, `today.toSchedule`): les meves tasques obertes que vencen avui o abans, o que tenien un
  bloc avui que ja ha passat o s'ha retallat, i que no tenen cap bloc pendent avui ni un bloc futur; ordre de Tasques.
  No cal estat nou: es deriva.
- **Desfés** (client): cada acció de replanificar desa la inversa (PATCH amb els valors anteriors i la `version` nova,
  o DELETE / POST); la pila dura la visita a Avui. Si la inversa rep `409 stale`, es diu «algú l'ha canviat; recarrega»
  i es buida la pila. L'avís queda mentre hi hagi alguna cosa per desfer (compacte als 9 s, sencer en focus) i diu què
  desfarà; ⌘Z/Ctrl+Z fora de camps de text.
- **Conflictes del dia** (servidor, `today.conflicts`): bloc vs ocupat al calendari i bloc vs bloc, de blocs pendents
  de tasques no fetes; cadascun amb interval i ids. El xip i les bandes surten d'aquí; després de cada acció es torna a
  llegir.
- **Carrils i etiquetes:** el client assigna carrils (cada bloc al primer carril lliure; tants carrils com calgui).
  Bloc de menys de 64 px: etiqueta exterior «nom · durada» al carril d'etiquetes, sense passar el marge dret; si no hi
  cap sense tocar-ne una altra, va a la línia «Blocs curts sense lloc per a l'etiqueta: …» sota la línia del temps.
  El nom accessible del bloc sempre porta títol, interval, estat, conflicte i dreceres.
- **Focus:** després d'actuar, el focus va a l'element equivalent visible (el mateix bloc, el seu «Mou» a la vista
  Llista, o el títol de la targeta si ha desaparegut); el refresc no repinta si hi ha un diàleg, un menú o el popover
  de conflictes obert, i restaura el focus per identitat (`data-*` estables) si no.
- **Ordre de Tasques:** vençuda → venç avui → hora del bloc → sense bloc; dins, prioritat. Estat i prioritat a la
  fila, canvi d'estat amb un menú a la fila; bloc passat → «Reprograma»; sense bloc → «Programa».
- **Equip (admin):** per persona, planificat avui vs jornada amb la mateixa escala física, «sense planificar» o
  «+X h», absències; resum «N persones sobrecarregades · M projectes en risc». Plegable; plegat al mòbil.
- **Setmana:** planificat per dia de dilluns a divendres vs jornada (Unovis), avís de cada dia per sobre, llista
  completa per a lectors, decimals amb coma; i una línia de la setmana passada (tasques fetes, hores, objectius).

## Implementació (v0.31.0) — on difereix del pla

Construït amb aquestes diferències respecte del text de sota (manen aquestes):
- **Previsualitzar** és `GET /planned-blocks/conflicts?startsAt&endsAt&taskId&userId&ignoreId` (blocs visibles
  retallats a l'interval, `hasOverlap` i ocupació del calendari, sense títols); no hi ha `dryRun` a crear ni a moure.
  L'API de blocs (`POST`/`PATCH`/`DELETE`) no canvia: ni `block_started` ni `out_of_range`. La regla de franja és de
  la UI d'Avui; el servidor la torna a mirar només a `/remaining` (`block_not_started`, `task_done`).
- **Franja:** sempre 8:00–19:00 locals, eixamplada a hores senceres si algun bloc, sessió o ocupació en surt (encara no
  hi ha franges horàries de jornada, FUTUR). Un altre dia: 8:00–19:00.
- **Destinació un altre dia:** el diàleg ofereix avui i els sis dies laborables següents (sense cap de setmana ni
  festius de l'empresa). «→ Demà» (zona d'arrossegar i botó del diàleg) és el pròxim dia laborable i ho diu
  («→ dl., 7 de des.» si demà és dissabte).
- **Atenció** no té `project_risk` fins que hi hagi la salut dels projectes (v0.30.0); avui: propostes, sol·licituds
  noves i bloquejades. Fins a 20 + 20 + 50 elements i `attentionTotal`.
- **L'equip avui** (`GET /today/team`, admin): `{ date, people[{ userId, name, plannedMinutes, workdayMinutes|null,
  absent, holiday, state: off|unknown|over|free|ok }], overloaded }`; es compta com la vista de capacitat
  (`capacityDay` a `server/services/capacity/forecast.ts`). Sense «projectes en risc» fins a la v0.30.0.
- **Codi:** `server/services/today-day.ts` (regles pures i `loadDay`) i `today.ts` (`getToday`, `getTodayTeam`), en lloc
  d'una carpeta `today/`. UI: `TodayNow`, `TodayAttention`, `TodayTimeline` (gràfic i llista en un sol component),
  `TodayMoveDialog`, `TodaySwitch`, `TodayTasks`, `TodayWeek` + `TodayWeekPlot.client`, `TodayTeam` +
  `TodayTeamPlot.client`; `useTodayMoves` (accions amb la inversa) i `useUndoStack`; regles de dibuix a
  `app/utils/today.ts`.
- **Teclat:** les fletxes acumulen el canvi (es veu en viu amb el resultat de la previsualització) i es desa 0,9 s
  després de l'última tecla o en sortir del bloc; Escape el descarta.
- **Fetes avui** (la línia «✓ Fetes avui» del prototip) no hi és: `GET /today` no retorna les tasques tancades avui.

## User stories & flows

1. **Entrar.** `GET /today` pinta tota la pàgina d'una vegada. El rellotge i el comptador avancen cada segon des de
   l'hora del servidor (`serverNow` + temps transcorregut); cada minut es torna a pintar (sense crida); en tornar a la
   pestanya i després de cada acció es torna a llegir.
2. **Moure arrossegant.** Agafar un bloc pendent mostra l'interval nou i «✓» o «⚠ N» en viu (`dryRun`, amb
   *debounce*); deixar anar desa (`PATCH` amb `version`); Escape o `pointercancel` el torna on era. La vora dreta canvia
   la durada. Clicar el bloc (sense moure'l) obre el diàleg.
3. **Teclat.** Amb el focus en un bloc: ← → mouen 15 min, Maj+← → canvien la durada, Retorn obre el diàleg. La
   llegenda mostra aquestes dreceres mentre el bloc té el focus.
4. **Diàleg «Mou».** Dia, inici, durada, previsualització «Quedarà dv 5/12, 9:00–10:00 · ⚠ 9:00–9:30 amb …» o
   «sense conflictes»; «Desa» / «Passa a demà» / «Passa a dl 8/12»; «Treu del dia» (o «Treu el que queda»).
   Desactivat i explicat si surt de la franja; si l'hora ha passat mentre estava obert, es corregeix i es diu.
5. **Programar.** Un xip de «Per programar» s'arrossega a la línia del temps (1 h, a l'hora on es deixa, amb l'hora en
   viu) o s'obre amb un clic (primer forat lliure d'1 h). Si no hi cap, s'explica i s'obre el diàleg.
6. **Mòbil.** Ara, Atenció (2 i «Mostra N més: …»), El dia com a agenda (passat plegat, sessions sota el seu bloc,
   «Mou» / «Reprograma» a cada bloc pendent), Tasques, La meva llista, Setmana, Equip plegat.
7. **Agent.** `GET /today` (eina MCP `today`) i, per replanificar, les rutes de blocs amb `dryRun` per proposar i sense
   per executar.

## Architecture touchpoints

- `server/services/today.ts` → `server/services/today/` (nou): `index.ts` (`getToday`), `now.ts` (Ara i pròxim
  compromís), `conflicts.ts`, `schedule.ts` (Per programar), `team.ts` (`getTodayTeam`), `week.ts`. Reutilitza
  `planning.ts`, `time.ts`, `capacity/`, `calendar.ts` (ocupat), `attention.ts`, `proposals.ts`, `client-requests.ts`,
  `quick-list/`, `goals/`, `pipeline/next-steps`, salut dels projectes (v0.30.0).
- `server/services/planning.ts`: `dryRun` a crear i moure; `busyOverlaps` amb intervals; `moveRemaining()`.
- `server/contracts/routes.ts` i `responses.ts`: `Today` ampliat (additiu), `TodayTeam`, ruta del restant.
- UI: `app/pages/today.vue` reescrita amb components `TodayNow.vue`, `TodayAttention.vue`, `TodayTimeline.vue`
  (+ `TodayAgenda.vue`), `TodayMoveDialog.vue`, `TodayTasks.vue`, `TodayWeek.client.vue` i `TodayTeam.client.vue`
  (Unovis, `Lazy…`, colors `--vis-*`), `useUndoStack.ts`; reutilitza `QuickList.vue`, `GoalStrip.vue`, `TimerBar.vue`,
  `PlanTaskDialog.vue` si encaixa. Textos a i18n.
- `server/assistant/tools.ts`: frases «què tinc avui?», «passa X a demà», «mou el bloc de les 4 a les 5».

## API

| Mètode i ruta | Auth | Què |
|---|---|---|
| `GET /api/v1/today` | any | Ampliat (additiu): `serverNow`, `now`, `next`, `hours`, `attention`, `timeline`, `conflicts`, `tasks`, `toSchedule`, `week`. Els camps actuals es mantenen. |
| `GET /api/v1/today/team` | admin | Persones de l'equip: planificat avui, jornada, absència, estat (`free`/`ok`/`over`/`absent`); projectes en risc. |
| `GET /api/v1/planned-blocks/conflicts` | any | Amb què xocaria `[startsAt, endsAt)` sense desar: blocs visibles (retallats), `hasOverlap`, ocupació del calendari. `ignoreId` deixa fora el bloc que es mou. |
| `POST /api/v1/planned-blocks/{id}/remaining` | any | `{ startsAt, endsAt, version }` mou el restant (retalla a ara + crea el nou, atòmic) o `{ drop: true, version }` el treu; `Idempotency-Key`; `confirm: 'destructive'` a l'assistent quan és `drop`. |

Forma nova de `GET /today` (només els camps nous; imports mai):

```json
{
  "serverNow": "2026-12-04T10:20:00Z",
  "now": { "kind": "running", "taskId": "…", "since": "2026-12-04T09:05:00Z", "blockId": "…", "busyUntil": null },
  "next": { "kind": "busy", "startsAt": "2026-12-04T11:00:00Z", "endsAt": "2026-12-04T12:00:00Z", "blockId": null },
  "hours": { "workdayMinutes": 480, "plannedMinutes": 360, "pendingSpanMinutes": 205, "registeredMinutes": 150 },
  "attention": [{ "kind": "project_risk", "id": "…", "title": "Campanya de Nadal", "reason": "…", "severity": "high", "action": "open" }],
  "timeline": {
    "from": "2026-12-04T07:00:00Z", "to": "2026-12-04T18:00:00Z",
    "blocks": [{ "id": "…", "taskId": "…", "taskTitle": "…", "projectId": "…", "projectName": "…", "taskStatus": "todo",
                 "startsAt": "…", "endsAt": "…", "version": 3, "movable": true, "resizable": true }],
    "sessions": [{ "taskId": "…", "startsAt": "…", "endsAt": null }],
    "busy": [{ "startsAt": "…", "endsAt": "…", "tentative": false }]
  },
  "conflicts": [{ "kind": "busy", "startsAt": "…", "endsAt": "…", "blockIds": ["…"] }],
  "tasks": [{ "id": "…", "title": "…", "status": "todo", "priority": "high", "dueDate": "2026-12-03", "due": "overdue", "blockId": "…", "blockPast": false }],
  "toSchedule": ["…"],
  "week": { "days": [{ "date": "2026-12-01", "plannedMinutes": 420, "workdayMinutes": 480 }], "lastWeek": { "tasksDone": 14, "registeredMinutes": 1860, "goalsClosed": 2 } }
}
```

- `now.kind`: `running` · `block` · `busy` · `suggest` · `empty`. `next.kind`: `block` · `busy`. `attention[].kind`:
  `project_risk` · `proposal` · `request` · `blocked`; `severity` `high|mid|low`; ordre del servidor.
- `timeline.from`/`to`: la franja (jornada o 8:00–19:00 locals). `movable` = tasca no feta i bloc no començat;
  `resizable` = tasca no feta i bloc no acabat. `sessions[].endsAt` `null` = temporitzador obert.
- `due`: `overdue` · `today` · `later` · `null`. Llistes amb límit (Tasques 50, Atenció 50) i el total a part.
- Errors nous (només a `/remaining`): `block_not_started` (409), `task_done` (409); i els de sempre (`stale`,
  `invalid_interval`, `block_too_long`).
- MCP: `today` (ja existeix) i `todayTeam` (admin); `moveRemainingBlock` com a eina amb `confirm: 'destructive'` quan
  és `drop`. Els agents poden planificar però no tenir blocs (igual que ara).

## Schema

Cap taula nova. `planned_blocks` i `time_entries` es fan servir tal com són. Índex nou si cal per a la consulta del dia
(`planned_blocks (user_id, starts_at)` ja existeix: comprovar-ho a OR-1).

## Behaviors

- B1 Amb el temporitzador obert, `now.kind = running` encara que hi hagi un bloc o una reunió en curs; mai una
  suggerència que contradigui el que corre.
- B2 Sense temporitzador ni bloc en curs i amb ocupació del calendari ara, `now.kind = busy` amb `busyUntil`.
- B3 Sense jornada, `workdayMinutes = null` i la UI diu «sense jornada no es pot dir quant et queda»; mai 0.
- B4 Moure un bloc no canvia cap `time_entries`; el temporitzador continua obert.
- B5 `/remaining` amb un bloc de 10:00–12:00 a les 11:20 i `startsAt` 14:00: queden 10:00–11:20 i 14:00–14:40
  (40 min exactes); dues crides amb la mateixa `Idempotency-Key` en fan una; una `version` vella dona `stale`.
- B6 `GET /planned-blocks/conflicts` no desa res i diu els mateixos solapaments que desar (`overlaps`, `hasOverlap`) i l'ocupació del calendari.
- B7 Una tasca que no veig no apareix ni compta; els blocs aliens que se solapen compten a `hasOverlap` sense revelar
  res (com ara).
- B8 `toSchedule` inclou una tasca que venç avui sense bloc i el restant tret d'un bloc; no inclou la que té un bloc
  pendent avui o un altre dia.
- B9 `GET /today/team` només per a admin (403 a la resta); cap import; àrees personals mai.
- B10 Res d'això surt al portal.

## Build tickets

### OR-1 — Servei del dia

- **Goal:** `GET /today` amb tot el dia calculat al servidor.
- **Scope:** `server/services/today/` (Ara, pròxim, hores, atenció, línia del temps, conflictes, tasques, per
  programar, setmana); contracte i resposta additius.
- **Deps:** salut dels projectes (v0.30.0) per a `project_risk` (si no hi és, la categoria no surt).
- **Done means:** proves de servei de B1–B3, B7, B8 i de les tres semàntiques d'hores; `tests/contracts.test.ts`.
- **Checklist:** `tests/today.test.ts`; tipus.

### OR-2 — Replanificar per API

- **Goal:** moure, provar i treure el restant de blocs de manera segura per a la UI i els agents.
- **Scope:** `dryRun` a crear i moure blocs; `busyOverlaps`; `POST /planned-blocks/{id}/remaining`; errors nous;
  eina MCP i `confirm` a l'assistent.
- **Deps:** cap.
- **Done means:** B4–B6 amb proves, inclosa la concurrència (dues crides amb `version` igual: una `stale`).
- **Checklist:** `tests/planning.test.ts`; `tests/assistant.test.ts` (llista de destructives).

### OR-3 — Pàgina: Ara, Atenció i columnes

- **Goal:** la composició del prototip amb dades reals.
- **Scope:** `today.vue` i components (Ara amb hores, Atenció amb «Mostra més», Tasques amb estat i prioritat, La meva
  llista, objectius, clients); rellotge i comptador des de `serverNow`; refresc; mòbil amb salts.
- **Deps:** OR-1.
- **Done means:** escriptori i 375 px semblants al prototip (alçades naturals, cap repetició); accions del
  temporitzador, tasques, llista i propostes funcionen i tornen a llegir.
- **Checklist:** e2e d'Avui; i18n.

### OR-4 — El dia i moure blocs

- **Goal:** la línia del temps interactiva.
- **Scope:** `TodayTimeline` (carrils, etiquetes, conflictes, «ara»), vista Llista i agenda mòbil, arrossegar amb
  `dryRun` en viu, teclat, `TodayMoveDialog` (dia, inici, durada, franja), safata «Per programar» i «→ Demà», desfer.
- **Deps:** OR-1, OR-2.
- **Done means:** els recorreguts del prototip (moure, durada, programar, demà, un altre dia, restant, reprogramar
  passat, cancel·lar, desfer) passen e2e; focus segons la regla.
- **Checklist:** e2e amb ratolí i teclat; prova de `stale` amb dues pestanyes.

### OR-5 — Setmana i equip

- **Goal:** els gràfics amb Unovis.
- **Scope:** `TodayWeek.client.vue`, `GET /today/team` i `TodayTeam.client.vue`; alternatives textuals.
- **Deps:** OR-1; PR #6 fusionat (Unovis).
- **Done means:** B9; setmana amb avisos de tots els dies; equip amb escala compartida; lectors llegeixen la llista.
- **Checklist:** proves de servei; e2e (admin i membre).

### OR-6 — Accessibilitat, docs i verificació

- **Goal:** tancar la versió.
- **Scope:** axe i teclat (clar, fosc, 375 px); dreceres i focus; `docs/product-spec`, `permissions`, `decisions`,
  `roadmap`, `verification`; changelog.
- **Deps:** OR-1–OR-5.
- **Done means:** e2e sencer en verd i docs al dia.
- **Checklist:** `bun run build && bun run test:e2e`; `bun run test`; `bun run typecheck`.
