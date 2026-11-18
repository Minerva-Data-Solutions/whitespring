# Editor de blocs — spec

## Version & scope

**v0.12.0** · brief [features/block-editor.md](../features/block-editor.md) · mapa [block-editor](../plans/block-editor/map.md).

**Dins:** R1–R7 del brief.

**Fora** (del [mapa](../plans/block-editor/map.md), Out of scope):
- Editor a objectius, notes de la llista ràpida, projectes plantejats, activitats, portal i textos legals.
- Imatges i fitxers dins de la descripció, enllaços interns i @mencions, edició en temps real, historial de versions.
- Tauler per estat amb arrossegament i minimapa: té un pathfinder propi.
- IA pròpia: cap crida a cap model.

## Decisions locked

Tiquets:
- [01 Biblioteca d'editor de blocs](../plans/block-editor/decisions/01-biblioteca-d-editor-de-blocs.md) ([asset](../plans/block-editor/assets/01-biblioteca-d-editor-de-blocs.md)): Milkdown 7.23.0 `@milkdown/kit` (MIT), sense la seva interfície i amb la nostra en Vue i DaisyUI; ni Crepe ni `@milkdown/vue`; revisió de diferències amb `plugin/diff`; pla B Tiptap 3.
- [02 On viu l'editor i format](../plans/block-editor/decisions/02-on-viu-l-editor-i-format-de-desament.md): descripció de tasques i projectes; Markdown (CommonMark + GFM) a la BD i a l'API; les descripcions que ja hi ha es converteixen en obrir-les; `breaks: false`.
- [03 Blocs del menú /](../plans/block-editor/decisions/03-blocs-del-menu-barra.md): text, títols 1–3, tres tipus de llista, cita, codi, separador i taula; les caselles només són text; només enllaços web; Alt+Maj+↑/↓ i un menú de bloc.
- [05 Fitxa de tasca](../plans/block-editor/decisions/05-fitxa-de-tasca.md): panell amb `?task=<id>`; camps editables, la descripció i el context en lectura; s'obre des de tot arreu.
- [04 Crida a un agent](../plans/block-editor/decisions/04-crida-a-un-agent-des-del-menu-barra.md): agent d'empresa; l'encàrrec va per la conversa de la tasca o el projecte; suggeriment revisable amb `baseVersion`; avís si el text ha canviat entretant.

Decisions de spec, INICIALS:
- **Format de cada descripció.** No es reescriu cap text. Una columna nova, `description_format` (`plain` · `markdown`), a `tasks` i `projects` diu com s'ha de pintar:
  - Les files que ja hi ha queden com a `plain`, que es pinta com ara (`breaks: true`).
  - El que es desa a partir de la v0.12.0, des de la UI o per l'API, és `markdown` i es pinta amb `breaks: false`.
  - L'editor converteix un `plain` en obrir-lo (cada salt simple passa a salt dur, sense tocar els blocs de codi) i el desa com a `markdown` quan algú l'edita.
  - L'API retorna `descriptionFormat` només de lectura. És un canvi additiu: `/api/v1` no es trenca.
- **Renderitzat.** `renderMarkdown(source, { breaks })`: els altres camps (objectius, notes, activitats, portal) continuen amb `breaks: true`. Totes les sortides pinten les llistes de tasques com a caselles desactivades, amb una regla pròpia de markdown-it (sense dependència nova). Les taules i el ratllat ja els porta markdown-it.
- **Suggeriments.** Són una entitat pròpia (`description_suggestions`), no una proposta de la v0.7.0. Les propostes són per a accions aprovables; un suggeriment és un text que la persona combina.
  - Només n'hi ha un d'obert per recurs i agent: el nou substitueix l'anterior (`replaced`).
  - Caduca als 7 dies; es calcula en llegir, sense cap tasca programada.
- **Acceptar és desar.** `accept` rep el Markdown final (el resultat d'acceptar i rebutjar canvi per canvi) i la `version` actual del recurs. Desa la descripció com a edició de la persona, amb l'auditoria «suggerit per X», i tanca el suggeriment, tot en una sola transacció.
- **Context de la fitxa.** `GET /tasks/{id}` s'amplia (canvi additiu) amb:
  - `descriptionHtml` i `descriptionFormat`;
  - `subtasks[]`;
  - `loggedMinutes`, que són les sessions tancades de tothom i que veu qualsevol que vegi la tasca;
  - `upcomingBlocks[]` (els propers 5);
  - `openSuggestions`, que compta els suggeriments oberts.

## User stories & flows

1. **Obrir una tasca:** clicar el títol (és un enllaç) a Tasques, al projecte (llista i tauler), a Avui, a Planificació, en un avís o a la paleta. S'obre el panell, l'URL afegeix `?task=<id>` i el focus va al títol del panell. Esc o el botó enrere tanquen el panell i el focus torna a l'enllaç.
2. **Editar:** els camps es desen en canviar, com a la taula d'ara. La descripció es desa quan surts de l'editor o amb Ctrl/⌘+S, amb `version`. Si hi ha un conflicte 409, apareix l'avís «Algú l'ha canviat» i les opcions «Recarrega» o «Copia el meu text».
3. **Menú `/`:** escriure `/` a l'inici d'un bloc o després d'un espai obre la llista filtrable. ↑/↓ i Retorn insereixen, i Esc tanca. Les entrades són Text, Títol 1–3, Llista, Llista numerada, Llista de comprovació, Cita, Codi, Separador, Taula, Demana a un agent i Dreceres.
4. **Moure blocs:** amb Alt+Maj+↑/↓, amb el botó del bloc («Amunt», «Avall», «Converteix en…», «Duplica», «Esborra») o arrossegant la nansa.
5. **Demana a un agent:** s'obre una caixeta amb l'agent (els actius que veuen el recurs) i l'encàrrec, i, si hi havia una selecció, el bloc entre cometes. En enviar-ho surt «Enviat a X» amb l'enllaç a la conversa, i la fitxa mostra «Petició oberta».
6. **Revisar:** l'avís diu «X suggereix canvis a …». La fitxa mostra «X suggereix canvis» i el botó «Revisa». L'editor marca els canvis i cadascun té els botons Accepta i Rebutja, a més de «Accepta-ho tot» i «Rebutja-ho tot». Acabar la revisió desa el resultat. Si el suggeriment es va fer sobre una versió anterior, ho diu i ofereix «Torna-ho a demanar».
7. **Agent:** llegeix la safata (v0.7.0), llegeix la tasca, i fa `POST /description-suggestions` o respon només al fil.

## Architecture touchpoints

- **Dependència:** `@milkdown/kit` 7.23.0, exacta i MIT; els peers de `@codemirror/*` s'instal·len i no entren al bundle. Cal actualitzar la taula d'stack d'AGENTS.md.
- **`server/services/markdown.ts`:** opció `breaks`, regla de caselles i `renderDescription(text, format)`.
- **`server/services/tasks.ts` · `projects.ts`:** `description_format`, la fitxa ampliada (`taskSheet`, que fa servir els serveis de temps i de planificació) i `setDescription(tx, …)`, que comparteixen l'edició normal i `accept`.
- **`server/services/description-suggestions.ts`:** `askAgent` (crea o reprèn el fil amb `agent-threads` i hi posa el missatge), `suggest`, `list`, `accept` i `reject`. També s'hi encarrega de caducar i substituir suggeriments, d'avisar i d'auditar.
- **Avisos:** un tipus nou, `description_suggestion`, per a qui va demanar l'encàrrec.
- **Contractes:** tag `Descriptions`. Les eines MCP van al mateix grup que les converses amb agents, perquè un agent que llegeix la safata les tingui. `accept` i `reject` són `personOnly`. Cap ruta porta `approval`, perquè res no surt al client.
- **UI:**
  - `app/components/BlockEditor.vue`: només al client, amb `v-model` en Markdown; s'hi afegeixen `SlashMenu.vue`, `BlockMenu.vue` i `SuggestionReview.vue`.
  - `TaskSheet.vue`: el panell, amb `useTaskSheet()`, que llegeix i escriu `?task`.
  - Punts d'entrada: `tasks.vue`, `projects/[id].vue` (llista, tauler i Detalls, amb l'editor a la descripció del projecte), `today.vue`, `planning.vue`, `NotificationBell.vue`, `CommandPalette.vue`; la llista de dreceres també va a `KeyboardShortcuts.vue`.

## API

Totes internes (un usuari de client rep 403).

- `GET /tasks/{id}`: s'hi afegeixen `descriptionHtml`, `descriptionFormat`, `subtasks[{ id, title, status }]`, `loggedMinutes`, `upcomingBlocks[{ id, startsAt, endsAt, userId }]` i `openSuggestions`.
- `GET /projects/{id}`: s'hi afegeixen `descriptionHtml` i `descriptionFormat`.
- `PATCH /tasks/{id}` i `PATCH /projects/{id}`: no canvien. El que s'hi desa queda com a `markdown`.
- `POST /description-requests`, amb `{ resource: { type: 'task' | 'project', id }, agentId, instruction, quote? }`, retorna `{ threadId, messageId }`. És `personOnly` i accepta `Idempotency-Key`.
- `POST /description-suggestions`, amb `{ resource, body, baseVersion, note? }`. La pot fer qualsevol actor intern que pugui editar el recurs. Retorna el suggeriment i substitueix l'obert del mateix autor.
- `GET /description-suggestions?resourceType&resourceId&status=open|all`.
- `GET /description-suggestions/{id}` retorna el text, el diff base (la descripció a `baseVersion`, si es pot saber) i `stale`.
- `POST /description-suggestions/{id}/accept`, amb `{ description, version }`, i `POST /description-suggestions/{id}/reject`, amb `{ note? }`. Totes dues són `personOnly`.

**Errors nous:**
- `agent_cannot_see_resource`: l'agent no veu la tasca o el projecte.
- `agent_inactive`.
- `suggestion_not_found`: també si el recurs és invisible per a qui ho demana.
- `suggestion_closed`.
- `stale`: ja existeix i s'aplica a `accept` quan la `version` no coincideix.

## Schema

- **Migració 0035:** `tasks.description_format` i `projects.description_format`, de tipus text `plain` · `markdown`, not null. Les files que ja hi ha reben `plain` i el valor per defecte per a les noves és `markdown`. No es toca cap text.
- **Migració 0036 `description_suggestions`:**
  - Camps:
    - id;
    - resource_type (`task` · `project`) i resource_id;
    - author_id (usuari, normalment un agent) i requested_by (persona, nullable);
    - thread_id (FK `set null`);
    - base_version int, body (≤ 20 000) i note;
    - status (`open` · `accepted` · `rejected` · `replaced`), decided_by, decided_at;
    - expires_at i les marques de temps.
  - Restriccions: un índex únic parcial (resource_type, resource_id, author_id) on status = `open`, i un índex (requested_by, status).
  - «Caducat» no es desa: es calcula a partir de `open` i `expires_at` < ara.
  - En esborrar o arxivar el recurs, els suggeriments oberts es rebutgen sols i queda auditat.
- **Avisos:** el tipus `description_suggestion`.

## Behaviors

Per ordre de risc:
1. **Permisos.** Un suggeriment, una petició o un fil només existeixen per a qui veu el recurs, igual que la tasca o el projecte. L'àrea personal continua invisible: una tasca d'una àrea personal no es pot encarregar a cap agent (`agent_cannot_see_resource`), perquè cap agent hi arriba. Un usuari de client rep 403.
2. **Res sense acceptar.** Un suggeriment mai canvia la descripció sol. `accept` desa en una transacció, amb `version` (409 `stale`), audita «suggerit per X» i tanca el suggeriment. `reject` el tanca, ho diu al fil i no toca el text. Només una persona pot acceptar o rebutjar.
3. **Contingut, no instruccions.** El missatge a l'agent porta l'encàrrec de la persona i el bloc entre cometes com a contingut. El text que torna l'agent passa pel mateix límit i el mateix renderitzat segur que qualsevol descripció.
4. **No-regressió de format.** Les descripcions `plain` que ja hi ha donen exactament el mateix HTML que a la v0.11.0. Les proves fan servir textos amb salts simples, llistes, enllaços i codi. Les `markdown` no pinten cap salt simple. Les caselles surten desactivades.
5. **Conversió en obrir.** Obrir un `plain` a l'editor i desar-lo sense canvis no canvia res (no es desa). Si s'edita, es desa com a `markdown` amb els salts convertits, i l'HTML que en resulta es veu igual.
6. **Suggeriments.** N'hi ha un d'obert per recurs i autor (restricció de BD), i el nou substitueix l'anterior. Si la `baseVersion` és més antiga que l'actual, el suggeriment es marca `stale` i la revisió el compara amb el text d'ara. Caduca als 7 dies sense tasca programada. `Idempotency-Key` a les peticions.
7. **Accessibilitat.**
   - El menú `/` és un combobox de l'APG: `aria-expanded`, `aria-controls`, `aria-activedescendant`, i `listbox`/`option`.
   - Moure blocs no depèn del ratolí: Alt+Maj+↑/↓ i el menú de bloc, amb un anunci a la regió viva.
   - El panell retorna el focus en tancar-se.
   - La revisió es pot fer canvi per canvi amb el teclat, i els canvis no es marquen només amb color: «afegit» i «tret» també surten amb text o un patró.
8. **Fitxa.** Si no hi ha estimació, no surt cap percentatge. Les dades derivades arriben de l'API. Els camps editables fan servir les mateixes rutes i els mateixos errors que la taula.

## Build tickets

### OR-1 — Format de descripció i Markdown del servidor

- **Goal:** que el servidor pinti bé el Markdown nou sense canviar cap descripció que ja hi ha.
- **Scope:**
  - migració 0035;
  - `renderMarkdown` amb l'opció `breaks` i les caselles;
  - `renderDescription`;
  - `descriptionHtml` i `descriptionFormat` a tasques i projectes;
  - el que s'escriu passa a `markdown`;
  - contractes i respostes.
- **Deps:** cap.
- **Done means:** les descripcions d'abans donen el mateix HTML que a la v0.11.0. Una de nova pinta les llistes de tasques, les taules i el ratllat, i no pinta els salts simples. L'API ho exposa sense trencar `/api/v1`.
- **Checklist:**
  - proves de no-regressió amb un corpus de textos d'ara;
  - les caselles surten desactivades i no hi passa cap HTML cru;
  - l'OpenAPI s'actualitza.
- **Fet (2026-11-18).** Decisions de construcció, INICIALS:
  - La migració 0035 afegeix la columna amb `plain` per a les files que ja hi ha i després canvia el valor per defecte
    a `markdown`, amb un `CHECK`. No es toca cap text.
  - També són `plain` les descripcions que vénen de camps que conserven els salts de línia: la nota d'un element de la
    llista convertit en tasca, la descripció d'un projecte plantejat que es guanya, i les importacions CSV.
  - `descriptionFormat` surt a totes les respostes `Task` i `Project`; `descriptionHtml`, només a la fitxa
    (`GET /tasks/{id}`, `GET /projects/{id}`).
  - Les caselles de les llistes de tasques es pinten a totes les sortides Markdown (notes, portal, objectius…), amb
    una regla pròpia de markdown-it, sense dependència nova.

### OR-2 — Fitxa de tasca

- **Goal:** obrir qualsevol tasca en un panell amb URL i editar-la allà.
- **Scope:**
  - `GET /tasks/{id}` ampliada (subtasques, minuts registrats, propers blocs i `openSuggestions`, de moment 0);
  - `TaskSheet.vue` (lateral a l'escriptori i a pantalla completa al mòbil) amb `?task=<id>`;
  - camps editables, temporitzador i, de moment, la descripció amb un quadre de text;
  - els punts d'entrada (Tasques, el projecte amb la llista i el tauler, Avui, Planificació, avisos i paleta).
- **Deps:** OR-1.
- **Done means:** des de qualsevol llista, clicar una tasca obre la fitxa amb els seus camps i el context, i l'URL es pot compartir. Esc i el botó enrere la tanquen i el focus torna on era. Tot el que mostra surt de l'API.
- **Checklist:**
  - una tasca invisible respon 404;
  - concurrència amb `version`;
  - sense estimació no surt cap percentatge;
  - focus i Esc;
  - mòbil a 375 px.
- **Fet (2026-11-18).** Decisions de construcció, INICIALS:
  - `openSuggestions` no surt fins a l'OR-4, que és quan existeixen els suggeriments; és un canvi additiu.
  - La fitxa és un `<dialog>` modal nadiu (la pàgina de sota queda inert), muntat al layout, i `useTaskSheet()` llegeix
    i escriu `?task`. Tancar-la torna enrere si s'havia obert des de la mateixa pàgina; si no, treu el paràmetre.
    Quan es tanca després d'un canvi, les dades de la pàgina es tornen a carregar (`refreshNuxtData`).
  - Les fites surten de `GET /projects/{id}` i els objectius de `GET /goals?state=open`. El servidor valida el vincle
    (`goal_link_forbidden`).
  - La descripció, de moment en un quadre de text, es desa en sortir del camp o amb Ctrl/⌘+S. Esc també la desa abans
    de tancar.
  - Punts d'entrada:
    - el títol de la tasca és un enllaç a Tasques, a la llista i al tauler del projecte, i a Avui (blocs, a continuació,
      venciments i bloquejades);
    - «Obre la tasca» al diàleg d'un bloc de Planificació;
    - la paleta;
    - l'avís «tasca assignada» (els avisos nous enllacen amb `?task=`).
  - Prova e2e `keyboard-task-sheet` a escriptori i a 375 px.
  - Els enllaços dels títols i dels projectes a Avui, Tasques i al projecte són d'almenys 24 px d'alt (`target-size`).

### OR-3 — Editor de blocs

- **Goal:** editar la descripció de tasques i projectes com a Notion.
- **Scope:**
  - dependència `@milkdown/kit` 7.23.0;
  - `BlockEditor.vue` només al client;
  - `SlashMenu.vue`, amb els blocs del tiquet 03 i l'entrada «Dreceres»;
  - `BlockMenu.vue` i Alt+Maj+↑/↓;
  - dreceres de Markdown;
  - conversió de `plain` en obrir;
  - desar en sortir o amb Ctrl/⌘+S, amb el 409;
  - a la fitxa de tasca i a la descripció del projecte;
  - l'entrada «Demana a un agent» encara no hi és.
- **Deps:** OR-2.
- **Done means:** a la fitxa i al projecte puc escriure amb `/` i amb les dreceres de Markdown, moure blocs amb el teclat o amb el menú, i el Markdown que es desa es llegeix igual per l'API i es pinta igual al servidor.
- **Checklist:**
  - anada i tornada de Markdown amb tots els blocs;
  - una descripció `plain` es converteix i, si no s'edita, no es desa;
  - mida del bundle mesurada;
  - llicències comprovades;
  - versió exacta a `bun.lock`;
  - AGENTS.md (stack).
- **Fet (2026-11-18).** Decisions de construcció, INICIALS:
  - Fem servir el kit sense la seva interfície (`commonmark`, `gfm`, `history`, `listener`, `clipboard`, `block`).
    El menú `/` i els moviments són un plugin propi de ProseMirror (`app/utils/block-editor.ts`), sense
    `plugin-slash`. `plugin-block` només serveix per a la nansa d'arrossegar amb el ratolí, que s'amaga en pantalles
    tàctils.
  - El menú `/` és una `listbox`. L'element editable és `role="textbox"` amb `aria-controls` i
    `aria-activedescendant`: `aria-expanded` no està permès en un `textbox`, i el que s'obre es diu amb la regió viva
    («N opcions…»).
  - Esc surt de l'editor cap al botó del bloc, perquè Tab sagna dins de llistes i taules i així no hi ha trampa de
    teclat. Ctrl/⌘+Retorn marca o desmarca una casella, i Ctrl/⌘+K obre un diàleg per posar un enllaç (només http(s)
    o mailto).
  - El Markdown que es desa fa servir `-` per a les llistes i per al separador. Els paràgrafs buits (que Milkdown
    escriu com a `<br />`) es treuen. Abans de desar s'agafa el text del moment, perquè l'avís de canvis arriba amb
    retard.
  - Una descripció `plain` es converteix en obrir-la (`shared/utils/plain-markdown.ts`, amb proves que el resultat
    es veu igual). Si no s'edita, no es desa.
  - Fitxa de tasca: desa en sortir de l'editor o amb Ctrl/⌘+S. Projecte: el botó «Desa» del formulari, que ara només
    envia la descripció si ha canviat (abans l'enviava sempre i hauria passat les descripcions antigues a
    `markdown`).
  - Estils de Markdown propis (`.md-body` a `main.css`): l'app no té el plugin de tipografia.
  - L'editor es carrega a part (`LazyBlockEditor`): un fragment d'uns 150 KB gzip que només baixa qui obre una
    descripció. Al bundle no hi ha `dompurify` ni CodeMirror.
  - Imatges: el menú no les ofereix, però el kit encara les entén si s'enganxa Markdown amb `![…]()`. El servidor les
    mostra com a enllaç.
  - Detalls del projecte: si canvies de pestanya, l'editor torna a obrir el text que no s'ha desat (prova `resilience`,
    adaptada a l'editor).
  - Proves: `tests/descriptions.test.ts` (conversió) i `e2e/keyboard-task-sheet.spec.ts`, amb tots els blocs d'anada
    i tornada, el menú `/` i Alt+Maj+↑ amb el teclat, a escriptori i a 375 px.

### OR-4 — Demana a un agent i suggeriments

- **Goal:** l'encàrrec a un agent des de `/` i la revisió del que torna.
- **Scope:**
  - migració 0036;
  - servei i rutes `description-requests` i `description-suggestions`;
  - fil i missatge a través de `agent-threads`;
  - avís `description_suggestion`;
  - caducitat i substitució;
  - a la UI: entrada del menú `/`, caixeta d'encàrrec, «Petició oberta» i «X suggereix canvis» a la fitxa i al projecte, i `SuggestionReview.vue` amb `plugin/diff`;
  - eines MCP al grup de converses.
- **Deps:** OR-3.
- **Done means:** puc encarregar una descripció a un agent des de `/`. L'agent, per API o MCP, hi torna un suggeriment que jo accepto en part, i es desa com a edició meva amb «suggerit per X» a l'auditoria. Res no canvia sense acceptar, i un suggeriment fet sobre una versió antiga ho diu.
- **Checklist:**
  - un agent que no veu el recurs, l'àrea personal i un usuari de client;
  - `accept` amb `version` antiga respon 409;
  - un sol suggeriment obert per autor;
  - caducitat;
  - `personOnly` a `accept` i `reject`;
  - `proposals.test`, `mcp.test` i `contracts.test`;
  - el text de l'agent es tracta com a contingut.
- **Fet (2026-11-18).** Decisions de construcció, INICIALS:
  - Dues taules (migració 0036):
    - `description_requests`: la petició des de l'editor, que queda contestada quan arriba el suggeriment de
      l'agent;
    - `description_suggestions`: el suggeriment, amb `base_version`, `base_matched` i `base_description` per saber
      si és `stale`.
  - `POST /description-requests` respon `{ id, threadId, messageId }`. El cos del missatge és l'encàrrec i el bloc
    citat, sense cap text afegit pel servidor.
  - `stale` vol dir que la descripció ha canviat respecte de la que va llegir l'agent. Si la versió ja no coincidia
    quan va arribar el suggeriment, sempre és `stale`. Un canvi en un altre camp (l'estat, per exemple) no el fa
    `stale`.
  - Rebutjar escriu a la conversa només si qui rebutja hi participa (normalment, qui ho va demanar). Si no, l'agent
    veu l'estat a `GET /description-suggestions`.
  - Les sis rutes van al grup MCP `Conversations`, el mateix que la safata, que és per defecte. `accept` i
    `reject` són `personOnly`, i també ho és `description-requests`, perquè un agent no s'encarrega feina a si
    mateix.
  - `GET /tasks/{id}` i `GET /projects/{id}` porten `openSuggestions` i `openRequests`.
  - Revisió: el connector de diferències de Milkdown (`plugin/diff` i `component/diff`) només marca els canvis a
    l'editor (ratllat o subratllat, no només amb color). Les decisions es prenen a la llista de sota l'editor, amb
    botons per a cada canvi i «Accepta-ho tot», «Rebutja-ho tot» i «Deixa-ho per després». Quan tots els canvis
    estan decidits, els acceptats s'apliquen al document original en una sola transacció. El `reject` del
    connector no pot desfer un canvi que només treu text, per això les decisions no les porta el connector.
  - Si la revisió acaba sense cap canvi acceptat, el suggeriment es rebutja. Si n'hi ha algun, s'accepta amb el text
    resultant. El resultat d'una revisió no el desa també el desat normal de l'editor.
  - Les cometes es posen des del menú del bloc («Demana a un agent sobre aquest bloc»). Des del menú `/` s'envia
    l'encàrrec sense cometes. Abans d'enviar, es desa la descripció perquè l'agent llegeixi la versió actual.
  - Els diàlegs de l'editor van a `<body>` (`Teleport`), perquè a Detalls del projecte l'editor és dins d'un
    `<form>`.
  - Pendent: rebutjar sols els suggeriments oberts quan s'arxiva o s'esborra la tasca o el projecte. Ara, si la
    tasca deixa de ser visible, el suggeriment tampoc no es veu, i caduca als 7 dies.
  - Proves: `tests/descriptions-agents.test.ts`, `contracts.test.ts` (les sis rutes) i l'e2e de revisió amb el teclat
    a escriptori i a 375 px.

### OR-5 — Accessibilitat

- **Goal:** que l'editor, la fitxa i la revisió compleixin A19.
- **Scope:**
  - vistes noves a la matriu d'axe (fitxa, menú `/` obert, menú de bloc, caixeta d'encàrrec, revisió), a escriptori i mòbil, en clar i fosc;
  - recorregut de teclat: obrir una tasca, escriure amb `/`, moure un bloc, demanar a un agent, acceptar un canvi i tancar;
  - dades a `e2e/seed.ts`.
- **Deps:** OR-4.
- **Done means:** axe no troba cap violació a les vistes noves, i tot el recorregut es pot fer només amb el teclat i amb el focus visible.
- **Checklist:**
  - `bun run build && bun run test:e2e` en verd;
  - prova manual amb VoiceOver del menú `/` (l'asset ho deixava sense verificar).
- **Fet (2026-11-18).** Decisions de construcció, INICIALS:
  - Sis vistes noves a la matriu d'axe, a escriptori i a 375 px, en clar i en fosc: `task-sheet`, `editor-slash`,
    `editor-block-menu`, `editor-shortcuts`, `editor-ask-agent` i `editor-review`. La de la revisió fa servir una tasca
    pròpia de la llavor, «Guia d'estil a11y», que es revisa però mai es decideix.
  - Correccions:
    - El menú `/` ja no té barra de desplaçament, perquè una llista amb scroll ha de ser accessible amb el teclat
      (`scrollable-region-focusable`). Amb les 13 opcions hi cap sense.
    - El títol de la revisió és un `h3` (`heading-order`).
  - El recorregut amb teclat (`keyboard-task-sheet`) cobreix:
    - obrir i tancar la fitxa;
    - escriure amb `/` i moure un bloc amb Alt+Maj+↑;
    - desar amb Ctrl/⌘+S;
    - demanar a un agent, comprovant que el focus és visible al diàleg i que torna a l'editor;
    - revisar un suggeriment, acceptant-ne un canvi i rebutjant-ne els altres.

    Tot plegat, a escriptori i a 375 px.
  - Enviar una petició ja no torna a muntar l'editor: només s'actualitzen els comptadors, i el focus torna on era.
  - **Pendent del propietari:** la prova manual amb VoiceOver del menú `/` i de la revisió. No la puc fer des d'aquí.

### OR-6 — Docs i verificació

- **Goal:** que la documentació vigent ho reculli.
- **Scope:**
  - `docs/product-spec`, `data-model`, `permissions`, `integrations`, `decisions`, `roadmap` i `verification` (A19 i els criteris tocats);
  - `docs/deployment.md`: «Upgrading to v0.12.0»;
  - el changelog de la v0.12.0;
  - una nota «Fet» a cada OR.
- **Deps:** OR-1 a OR-5.
- **Done means:** `docs/` descriu el comportament real de la v0.12.0 i la verificació cita proves que s'han executat.
- **Checklist:**
  - `bun run test`, `typecheck` i e2e en verd;
  - el recompte de camins de l'OpenAPI coincideix amb el codi.
- **Fet (2026-11-18).** `docs/` al dia:
  - `product-spec`: secció «Editor de blocs i fitxa de tasca».
  - `data-model`: v0.12.0, migracions 0035–0036, `description_format` i les dues taules noves.
  - `permissions`: secció «Descripcions amb un agent».
  - `integrations`: descripcions a la safata dels agents.
  - `decisions`: taula del mapa.
  - `deployment`: «Upgrading to v0.12.0».
  - `verification`: secció v0.12.0, i A04 i A19 ampliats.

  L'OpenAPI passa de 218 a 223 camins (5 de nous). `bun run test` 379/379, e2e 472 en verd, tipus nets.
