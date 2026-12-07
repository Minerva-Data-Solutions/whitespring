# Tot amb el teclat — spec

## Version & scope

**v0.33.0** · brief [features/keyboard-first.md](../features/keyboard-first.md) · mapa
[keyboard-first](../plans/keyboard-first/map.md).

**Dins:** R1–R10 del brief. **Fora (FUTUR, al backlog):** moure una tasca de projecte, comentaris de tasca, UI de
subtasques, sintaxi en línia en crear, dreceres personalitzables, dreceres globals del sistema.

**Ordre:** primer el servidor (OR-1, OR-2), després el nucli de teclat (OR-3), Tasques i el full (OR-4, OR-5), la
paleta (OR-6), la resta de llistes (OR-7, OR-8) i l'ajuda i la preferència (OR-9). OR-10 tanca.

## Decisions locked

Tiquets (tots CONFIRMATS pel propietari, 2026-12-07, «Tot per defecte»):
- [03 El model de teclat](../plans/keyboard-first/decisions/03-el-model-de-teclat.md): tasca actual = full obert o fila activa; ⌘K hi actua; lletres S A I D P E T L + Enter; sense números; J/K dins del full.
- [04 Llistes, selecció i bloc](../plans/keyboard-first/decisions/04-llistes-seleccio-i-accions-en-bloc.md): fila activa amb una parada de Tab; X, Maj+↑↓, ⌘A; tauler amb fletxes i `S`; Tasques primer.
- [05 Cerca, obrir i crear](../plans/keyboard-first/decisions/05-cerca-obrir-i-crear.md): cerca sense accents amb estat, persona i venciment; «Les meves obertes» i «Recents»; obrir no navega; → mostra accions; `c` obre el full.
- [06 Desfer, confirmar i errors](../plans/keyboard-first/decisions/06-desfer-confirmar-i-errors.md): avís amb «Desfés» i ⌘Z, cap diàleg; `409` rellegeix sense reintentar; el bloc diu quines han xocat.
- [07 Accessibilitat, teclats i ajuda](../plans/keyboard-first/decisions/07-accessibilitat-teclats-i-ajuda.md): preferència «Dreceres d'una tecla»; Bloq Maj, `/` amb Maj, ⌘/Ctrl; `?` agrupat i amb cerca.
- [08 API, abast i versió](../plans/keyboard-first/decisions/08-api-abast-i-versio.md): v0.33.0; ruta de bloc amb `version` per tasca; FUTUR al backlog; sense prototip.

Decisions de spec, INICIALS:
- **Ruta de bloc:** `PATCH /api/v1/tasks` amb `{ items: [{ id, version }], set: { status? , assigneeId?, dueDate?,
  priority? } }`, de 1 a 100 tasques, un sol `set` per crida. Cada tasca és una transacció pròpia pel mateix servei que
  `PATCH /tasks/{id}` (permisos, automatitzacions, auditoria i notificacions iguals); la resposta és
  `{ results: [{ id, ok, version?, code? }] }` amb `code` ∈ `stale`, `not_found`, `forbidden`, `invalid_user`. Mai
  falla sencera per una tasca. `Idempotency-Key` acceptada. `confirmIf` com la ruta d'una tasca: posar `cancelled` és
  `confirm: 'destructive'` per a l'assistent.
- **Desfer en bloc:** la UI guarda, per tasca, el valor d'abans i la `version` nova; desfer crida la mateixa ruta amb
  un `set` per grup de valors iguals. Una tasca `stale` en desfer es deixa com està i es diu.
- **Cerca sense accents:** extensió `unaccent` de PostgreSQL (contrib, a la imatge oficial) en una migració
  `--custom`, amb una funció `immutable_unaccent` per als índexs; `GET /search` hi compara títol i nom. Si l'extensió
  no hi és, la migració falla amb un missatge clar (cap camí alternatiu silenciós).
- **Resultats de tasca més rics:** `GET /search` afegeix a cada tasca `assigneeName`, `dueDate` i `priority`
  (camps nous a `SearchResults`, additius).
- **Amb el camp buit:** `GET /search/suggestions` retorna `mine` (les meves obertes, per venciment i prioritat, 8) i
  `recent` (les tasques visibles on he registrat temps, tingut un bloc o fet un canvi els últims 14 dies, 8; calculat
  amb `time_entries`, `planned_blocks` i `audit_events`).
- **Preferència:** columna `user.single_key_shortcuts boolean not null default true`; `PATCH /me/preferences` accepta
  `singleKeyShortcuts` i `GET /me` la retorna.
- **Dates escrites al selector de venciment:** «avui», «demà», dies de la setmana (el pròxim), «dl»…«dg», `d/m`,
  `d/m/aaaa` i «cap» per treure-la; ho interpreta una funció compartida a `shared/utils` amb proves, al fus de la
  instal·lació. La data que s'envia és `YYYY-MM-DD`; el servidor no endevina res.
- **Temps de l'avís:** 6 s, o fins que el focus hi és; ⌘Z desfà l'últim mentre l'avís és visible. Una pila per pàgina
  (`useUndoStack`, ja existent a Avui).
- **⌘Z a Avui (OR-7):** hi conviuen dues piles, la de les lletres (avís «Desfés») i la de replanificar la línia del
  temps (avís propi d'Avui). ⌘Z desfà sempre l'últim canvi i només un: mentre l'avís de les lletres és visible i té
  alguna cosa per desfer, ⌘Z és seu; moure un bloc després el treu (el moviment passa a ser l'últim).
- **Llistes de tasques (OR-7):** Tasques, la llista del projecte i Avui comparteixen `useTaskList` (fila activa,
  lletres, origen del full, tasca actual) i `TaskSelectionBar`; les dues últimes són una graella ARIA amb `div`
  (`role="row"`/`gridcell`), no `ul`/`li`, perquè axe no admet aquests rols en elements de llista.

## User stories & flows

1. **Paleta:** ⌘K → (amb tasca actual) accions a dalt → escriure → resultats amb estat, persona i venciment → → sobre
   una tasca → accions → Enter → avís «Estat: Fet · Desfés».
2. **Llista:** Tasques → ↓ o J posa la fila activa → `S` → selector → «rev» → Enter → la fila canvia i l'avís ho diu.
3. **Bloc:** X, X, Maj+↓ → `A` → «mia» → Enter → «4 tasques assignades a la Mia» o «3 de 4; 1 l'ha canviada algú».
4. **Full:** Enter → full → `T` comença el temps → J passa a la següent de la llista sense tancar el full → Esc el tanca
   i la fila activa és la de l'última tasca vista.
5. **Crear:** `c` → títol → Enter → s'obre el full de la tasca nova amb el focus fora dels camps, a punt per a `A`, `D`.
6. **Sense dreceres d'una tecla:** Configuració → «Dreceres d'una tecla» desactivat → les lletres escriuen o no fan res;
   ⌘K, fletxes, Enter i Esc continuen.

## Architecture touchpoints

- **Servidor:** `server/contracts/routes.ts` (`bulkUpdateTasks`, `searchSuggestions`, `updateMyPreferences`),
  `server/contracts/responses.ts` (`BulkTaskResults`, `SearchResults`, `SearchSuggestions`, `Me`),
  `server/services/tasks.ts` (el canvi d'una tasca reutilitzable dins del bloc), `server/services/search.ts`,
  `server/services/users.ts`, `server/database/schema/core.ts` (`user`), migració nova (`unaccent` + columna),
  `tests/proposals.test.ts` i `tests/assistant.test.ts` (llistes tancades).
- **UI:** `app/components/KeyboardShortcuts.vue` (registre únic de dreceres amb àmbit: global, llista, full, paleta),
  composable nou `useTaskKeys` (tasca actual, lletres → selectors → crides), component nou `TaskActionPicker.vue`
  (selector amb filtre, `role="listbox"`), composable nou `useActiveRow` (fila activa, selecció, *roving tabindex*),
  `CommandPalette.vue` + `usePalette.ts`, `TaskSheet.vue`, `app/pages/tasks.vue`, `ProjectTaskList.vue`,
  `TodayTasks.vue`, `TaskBoard.vue`, `ToastStack.vue` (acció «Desfés»), `useUndoStack.ts`, ajuda de `?`, Configuració
  › el meu compte (preferència), `i18n/locales/ca.json`.
- **Helper compartit:** `shared/utils/shortcut-label.ts` (⌘ o Ctrl segons `navigator.platform`/`userAgentData`) i
  `shared/utils/due-input.ts` (dates escrites).

## API

- **Nou:** `PATCH /api/v1/tasks` (`bulkUpdateTasks`, etiqueta `Tasks`, `auth: 'any'`, `Idempotency-Key`,
  `confirmIf` per a `cancelled`) → eina MCP automàtica.
- **Nou:** `GET /api/v1/search/suggestions` (`searchSuggestions`) → `{ mine: SearchTask[], recent: SearchTask[] }`.
- **Canviat (additiu):** `GET /search` (sense accents; tasques amb `assigneeName`, `dueDate`, `priority`),
  `PATCH /me/preferences` i `GET /me` (`singleKeyShortcuts`).
- Sense canvis: `PATCH /tasks/{id}`, temporitzador, blocs, `POST /tasks`.

## Behaviors

Per ordre de risc:
1. **Mateixos permisos en bloc:** una tasca no visible respon `not_found` (mai `forbidden` que en reveli l'existència);
   una que es veu però no es pot editar, `forbidden`. Una àrea personal aliena no apareix mai, tampoc a «Recents».
2. **Concurrència:** cada tasca porta la seva `version`; una `stale` no atura les altres; cap reintent automàtic.
3. **Idempotència:** la mateixa `Idempotency-Key` amb el mateix cos retorna la mateixa resposta i no torna a aplicar
   res (ni automatitzacions ni notificacions duplicades).
4. **Desfer és honest:** desfer una tasca que algú ha canviat després no la sobreescriu; ho diu.
5. **Les dreceres no roben l'escriptura:** cap lletra actua amb el focus en un camp, un editor o un diàleg (excepte
   el seu selector); ⌘K dins de l'editor de blocs continua sent l'enllaç de l'editor.
6. **Preferència apagada:** cap drecera d'una tecla (lletres, `/`, `?`, `g + lletra`) respon; ⌘K, ⌘J, fletxes, Enter i
   Esc sí.
7. **Teclats:** Bloq Maj no canvia res; `/` amb Maj funciona; cap drecera demana ⌥.
8. **Lector de pantalla:** la fila activa té `aria-selected` (o `aria-current`) i el focus real; el selector és un
   `combobox` + `listbox`; l'avís és `role="status"`; cada botó amb drecera porta `aria-keyshortcuts`.

## Build tickets

### OR-1 — Canvis en bloc per API

Done means: `PATCH /api/v1/tasks` aplica estat, persona, venciment o prioritat a fins a 100 tasques amb resultat per
tasca, i surt a l'OpenAPI i com a eina MCP.

- [ ] Contracte `bulkUpdateTasks` + esquema `BulkTaskResults`; `Idempotency-Key`; `confirmIf` per a `cancelled`.
- [ ] Servei: el canvi d'una tasca extret de `updateTask` i cridat per tasca, cadascuna en la seva transacció.
- [ ] Proves: permisos (`not_found` vs `forbidden`, àrea personal), `stale` parcial, idempotència, auditoria i
      notificacions iguals que una per una, automatitzacions, límit de 100, agent amb token `read` refusat.
- [ ] `tests/assistant.test.ts` i `tests/contracts.test.ts` al dia.

### OR-2 — Cerca sense accents, suggeriments i preferència

Done means: `maquetacio` troba «Maquetació»; ⌘K buit té on triar; la preferència es desa al servidor.

- [ ] Migració `--custom`: `unaccent`, `immutable_unaccent`; columna `user.single_key_shortcuts`.
- [ ] `GET /search` sense accents i amb `assigneeName`, `dueDate`, `priority`; `GET /search/suggestions`.
- [ ] `PATCH /me/preferences` i `GET /me` amb `singleKeyShortcuts` (agents: no en tenen).
- [ ] Proves: visibilitat a `recent` (personal aliena, privada sense ser-hi), ordre de `mine`, comodins literals.

### OR-3 — Nucli de dreceres i selectors

Done means: hi ha un registre únic de dreceres amb àmbits i un selector amb filtre que fan servir totes les lletres.

- [ ] `KeyboardShortcuts.vue` passa a un registre (`useShortcuts`) amb àmbit, etiqueta i grup; el guard actual es
      manté (camps, diàlegs, modificadors) i s'hi afegeix la preferència.
- [ ] Bloq Maj i `/` amb Maj; `shortcut-label.ts`.
- [ ] `TaskActionPicker.vue` (estat, persona, prioritat, estimació, venciment amb `due-input.ts`).
- [ ] `useTaskKeys`: tasca actual, lletres → selector → crida, avís amb «Desfés» i ⌘Z (`ToastStack` + `useUndoStack`),
      `409` rellegeix i ho diu.
- [ ] Proves unitàries de `due-input.ts` i `shortcut-label.ts`.

### OR-4 — Tasques: fila activa, selecció i bloc

Done means: a Tasques es pot fer tot el recorregut 2 i 3 del brief sense ratolí.

- [ ] `useActiveRow`: ↑↓/J/K, Inici/Fi, una parada de Tab, Enter obre el full, la fila activa sobreviu a recarregar
      la llista (per id).
- [ ] X, Maj+↑↓, ⌘A, Esc; barra de selecció amb el recompte; les lletres de bloc criden OR-1.
- [ ] e2e (Playwright + axe): recorregut de teclat, bloc amb un `stale`, desfer.

### OR-5 — Full de tasca amb lletres i J/K

Done means: dins del full les lletres actuen sobre la tasca i J/K passen a la següent de la llista d'origen.

- [ ] `TaskSheet.vue` deixa de desactivar les dreceres: les rep amb l'àmbit «full» quan el focus no és en un camp.
- [ ] La llista d'origen es passa al full (ids en ordre); J/K hi naveguen i actualitzen `?task=`.
- [ ] `c` crea i obre el full de la tasca nova.
- [ ] e2e: recorregut 4 i 5.

### OR-6 — ⌘K que actua

Done means: ⌘K mostra les accions de la tasca actual, resultats rics, suggeriments amb el camp buit i accions sobre
un resultat amb →/Tab.

- [x] `CommandPalette.vue`: secció d'accions (amb drecera), resultats amb estat, persona i venciment, «Les meves
      obertes» i «Recents», → o Tab obre les accions d'una tasca, Enter obre el full al lloc.
- [x] ⌘K a dins de l'editor de blocs continua sent l'enllaç.
- [x] e2e: recorregut 1.

### OR-7 — Projecte i Avui

Done means: la llista de tasques del projecte i les tasques d'Avui tenen la fila activa, la selecció i les lletres.

- [x] `ProjectTaskList.vue` i `TodayTasks.vue` amb `useActiveRow` i `useTaskKeys`; sense trencar les fletxes de la
      línia del temps d'Avui (àmbits separats).
- [x] e2e: un canvi d'estat i un bloc a cada lloc.

### OR-8 — Tauler

Done means: al tauler es mou entre targetes i columnes amb fletxes i `S` canvia l'estat.

- [x] `TaskBoard.vue`: ↑↓ dins la columna, ←→ entre columnes, la targeta activa amb focus; lletres com a la llista.
- [x] e2e: canviar l'estat d'una targeta amb `S` i desfer-ho.

Decisions d'implementació (INICIALS): `useActiveCard` és el germà de dues dimensions d'`useActiveRow` (sense selecció:
X no hi és). Les targetes són una parada de Tab; ←→ salten les columnes plegades (Feta, Cancel·lada) i les buides i
aterren al mateix índex o al més proper; Inici/Fi van a la primera i l'última de la columna; ↓ des del títol d'una
columna («Ves a…») hi entra. Al mòbil (un estat cada cop) ←→ canvien l'estat que es mostra. J/K del full recorren el
tauler en ordre de lectura: columna avall i després la següent. «Mou…» i arrossegar es mantenen (tàctil i ratolí);
`S` és el camí de teclat. Cada columna és una llista amb nom («Pendent: 2 tasques») i cada targeta descriu les
tecles (`aria-describedby`).

### OR-9 — Ajuda i preferència

Done means: `?` ensenya totes les dreceres agrupades i es poden buscar; la preferència s'apaga i s'encén.

- [x] Ajuda de `?` generada des del registre d'OR-3 (Anar a, Tasca, Llistes, Selecció, Paleta) amb camp de cerca.
- [x] Tooltips i `aria-keyshortcuts` a les accions amb drecera.
- [x] Configuració › el meu compte: «Dreceres d'una tecla» (amb el text del perquè).
- [x] e2e: amb la preferència apagada, cap lletra respon i ⌘K sí; axe sense errors a l'ajuda.

### OR-10 — Docs i verificació

Done means: els docs diuen el que fa la v0.33.0 i les proves estan executades.

- [ ] `docs/product-spec.md` (secció de teclat), `docs/decisions.md`, `docs/permissions.md` (ruta de bloc),
      `docs/integrations.md` (eina MCP), `docs/verification.md` amb els resultats.
- [ ] Changelog `product/v0.33.0/changelog.md`, roadmap.
- [ ] Jutge d'UI sobre els recorreguts 1–6 (sense prototip previ).
- [ ] Suite e2e completa un cop, al final de la versió.
