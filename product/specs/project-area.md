# Canviar l'àrea d'un projecte — spec

## Version & scope

**v0.16.0** · brief [features/project-area.md](../features/project-area.md) · mapa [project-area](../plans/project-area/map.md).

**Dins:** R1–R8 del brief.

**Fora** (del [mapa](../plans/project-area/map.md), Out of scope):
- moure tasques soltes d'un projecte a un altre;
- fusionar o dividir àrees;
- desfer el moviment automàticament.

## Decisions locked

Tiquets:
- [01 Moure projectes entre espais en eines comparables](../plans/project-area/decisions/01-moure-projectes-entre-espais-en-eines-comparables.md) ([asset](../plans/project-area/assets/01-moure-projectes-entre-espais-en-eines-comparables.md)): permisos als dos costats; només Jira previsualitza; qui perd l'accés perd les tasques assignades; les hores es conserven.
- [02 Qui pot canviar l'àrea i cap a on](../plans/project-area/decisions/02-qui-pot-canviar-l-area-i-cap-a-on.md): qui veu el projecte i és membre del destí; els agents ho proposen; la pròpia àrea personal, anada i tornada.
- [03 Què passa amb el que deixa de ser visible](../plans/project-area/decisions/03-que-passa-amb-el-que-deixa-de-ser-visible.md): bloquegen el temporitzador en marxa i, cap a personal, el portal obert o hores d'altres; es netegen tasques, blocs futurs i regles; les hores es queden; avís i auditoria.
- [04 El diàleg i l'avís](../plans/project-area/decisions/04-el-dialeg-i-l-avis.md): «Mou a una altra àrea…» a «Edita»; vista prèvia del servidor; botó desactivat amb el motiu.

Decisions de spec, INICIALS:
- **Una ruta pròpia** `POST /projects/{id}/move` amb `preview` (no `dryRun`: el MCP ja posa el seu `dryRun` a cada eina, que proposa sense cridar; `preview` sí que demana al servidor el resum, com `POST /time-entries/batch`). `PATCH /projects/{id}` amb `areaId` crida el mateix servei
  (sense `preview`) i, per tant, les mateixes regles, errors i aprovació. És un canvi de comportament compatible per
  a qui no queda bloquejat; ho diu el changelog.
- **Destí permès:** una àrea d'empresa no arxivada de la qual qui mou és membre, o visible per a tot l'equip intern; o la
  seva pròpia àrea personal. Ser participant d'un projecte d'una àrea no compta com a ser-ne membre. Una àrea que qui
  mou no veu respon `400 invalid_area` (com ara), i una que veu però de la qual no és membre, `403 area_not_member`.
- **Qui veu el projecte**, abans i després, es calcula amb la regla de `server/services/access/scope.ts`: membres de
  l'àrea, tot l'equip si és visible per a tots, participants (només en àrees d'empresa), propietari si és personal.
  Només persones internes actives i agents. Els usuaris de client no compten: el portal té les seves regles.
- **Aprovació:** `approval: 'publish'` amb `approvalIf: body => !body.preview` (la vista prèvia no demana aprovació). A
  `PATCH`, `approvalIf` només quan porta `areaId`. Qui aprova la proposta ha de complir R1 en aprovar-la: el servei
  s'executa com a ella.
- **Blocs futurs:** els que comencen a partir d'ara. Un bloc que ja ha començat es queda.
- **Avís nou** `project_moved` (equip), a cada persona que perd tasques assignades: «“Web Acme” ha canviat d'àrea i ja no
  hi tens accés. Les tasques que tenies assignades han quedat sense assignar.» Sense enllaç (ja no el pot obrir).
- **Auditoria:** `project.move` amb `{ from, to, unassignedTasks, deletedBlocks, pausedRules, removedMembers,
  removedGoalLinks }` (comptadors, sense títols). Les regles pausades fan servir `pauseRule` amb el motiu
  `creator_lost_access`, que ja té l'avís al creador.

## User stories & flows

1. **Moure:** a «Edita», l'àrea actual i «Mou a una altra àrea…». S'obre un diàleg amb un selector de les àrees
   permeses (sense l'actual). Triar-ne una demana la vista prèvia i mostra:
   - «La deixaran de veure: Bo, Carla» i, per a cadascuna, «3 tasques quedaran sense assignar · 2 blocs futurs
     s'esborraran · 1 regla es pausarà»;
   - «El veurà de nou: tot l'equip» o «El veuran de nou: Dan»;
   - «Ningú el deixarà de veure» quan és així;
   - si res ho impedeix, el motiu i què cal fer («Bo té el temporitzador en marxa en “Maqueta”: espera que l'aturi.»,
     «Tanca el portal abans de passar-lo a la teva àrea personal.», «Hi ha hores registrades per altres persones: no pot
     anar a la teva àrea personal.»).

   «Mou el projecte» (desactivat si res ho impedeix) el mou. El diàleg es tanca, la fitxa es recarrega i un avís diu
   «Projecte mogut a Desenvolupament.».
2. **Si alguna cosa canvia entre la vista prèvia i moure** (algú engega el temporitzador, una altra persona edita el
   projecte): l'ordre falla amb el motiu i el diàleg es refà amb la vista prèvia nova.
3. **Agent:** `POST /projects/{id}/move` amb `preview: true` torna el resum. Sense `preview`, rep `403 approval_required`
   i ho proposa amb `createProposal`; una persona ho aprova a Propostes.

## Architecture touchpoints

- **Servei:** `server/services/projects/move.ts` (o dins `projects.ts` si queda curt): `previewMove` i `moveProject` en
  una transacció, amb el bloqueig de la fila del projecte. `updateProject` hi delega quan porta `areaId`.
- **Contracte:** `moveProject` a `server/contracts/routes.ts` i `R.ProjectMove` a `responses.ts`; errors nous a
  `i18n/locales/ca.json` (`errors.*`).
- **Avisos:** `project_moved` a `TEAM_NOTIFICATION_KINDS` i a les preferències d'avís.
- **UI:** `app/components/MoveProject.vue` (diàleg), a la pestanya «Edita» de `app/pages/projects/[id].vue`.
- **Proves:** `tests/project-move.test.ts`; `tests/proposals.test.ts` (llista tancada d'aprovacions); `contracts.test`.

## API

`POST /api/v1/projects/{id}/move` (grup `Projects`, `auth: 'any'`, `idempotencyKey: true`)

- **Cos:** `{ areaId, version, preview? }`.
- **Resposta** (`ProjectMove`), també amb `preview`:
  ```
  { from: { id, name, kind }, to: { id, name, kind, visibility },
    losing: [{ userId, name, openTasks, futureBlocks, rules, timerRunning }],
    gaining: { everyone: boolean, people: [{ userId, name }] },
    removedMembers, removedGoalLinks,
    blockers: [{ code: 'timer_running' | 'portal_open' | 'others_time', userId?, name?, taskTitle? }],
    project?: Project }   // només quan s'ha mogut
  ```
- **Errors:** `400 invalid_area`, `400 area_archived`, `403 area_not_member`, `409 stale`, `409 move_blocked` (amb
  `data.blockers`), `400 same_area`, `403 approval_required` (agents i assistents OAuth, sense `preview`).
- `PATCH /api/v1/projects/{id}` amb `areaId`: les mateixes regles i errors; sense `preview`.

## Schema

Cap migració prevista: `notifications.kind` és text amb l'enum només a TypeScript. Si cal una restricció, migració
`--custom` no destructiva.

## Behaviors

Per ordre de risc:
1. **Privacitat:** la vista prèvia només parla de persones i àrees que qui mou pot veure; mai revela una àrea personal
   d'una altra persona. L'avís a qui perd l'accés no diu el destí.
2. **Res a mitges:** moure és una transacció: o es fa tot (àrea, desassignar, blocs, regles, participants, objectius,
   avisos, auditoria) o res. Dues ordres alhora: una guanya, l'altra rep `stale`. Amb `Idempotency-Key`, repetir no fa
   res més.
3. **Bloquejos** comprovats dins la transacció: temporitzador en marxa de qui perd l'accés; cap a personal, portal
   obert o hores d'altres.
4. **Historial intacte:** les hores no es toquen mai; els blocs passats i el que ja ha començat es queden.
5. **Cap via lateral:** `PATCH` amb `areaId`, les propostes aprovades i la UI passen pel mateix servei.
6. **Accessibilitat:** el diàleg té el focus inicial al selector, Esc i retorn del focus a «Mou a una altra àrea…»; el
   resum s'anuncia en canviar (`aria-live`); el motiu del bloqueig és text, no només un botó desactivat.

## Build tickets

### OR-1 — Servei, vista prèvia i ruta

- **Goal:** moure un projecte per API amb totes les regles.
- **Scope:**
  - `previewMove` / `moveProject`: destí permès, qui perd i qui guanya l'accés, bloquejos, neteja, avisos, auditoria;
  - `POST /projects/{id}/move` amb `preview`, `version`, `Idempotency-Key` i aprovació per als agents;
  - `PATCH /projects/{id}` amb `areaId` delega al servei;
  - avís `project_moved`, errors i i18n.
- **Deps:** cap.
- **Done means:** per API puc veure què passarà en moure un projecte i moure'l, amb els bloquejos, la neteja, l'avís i
  l'auditoria decidits; un agent només pot proposar-ho.
- **Checklist:** `tests/project-move.test.ts` (permisos al destí, personal pròpia i aliena, bloquejos, neteja, hores
  intactes, blocs passats intactes, regles pausades, avís sense destí, auditoria, concurrència i idempotència, `PATCH`
  amb `areaId`); `proposals.test`; `contracts.test`; tipus.
- **Fet (2026-11-20).** Decisions de construcció, INICIALS:
  - **Servei** `server/services/project-move.ts`:
    - `previewMove` (només llegeix);
    - `applyMove`: tot menys canviar la fila del projecte, perquè una `version` caducada ho desfaci tot;
    - `moveProject`: bloqueja la fila del projecte, comprova la `version`, aplica el moviment, canvia l'àrea i
      desvincula els objectius, tot dins `onceByKey`.

    `updateProject` delega a `applyMove` quan canvia `areaId`.
  - **`preview` en lloc de `dryRun`** al cos de la ruta: el MCP ja afegeix el seu `dryRun` a cada eina, i ho fa per
    proposar sense cridar. `preview: true` demana el resum al servidor, igual que a `POST /time-entries/batch`.
  - **Qui veu el projecte** (abans i després): els usuaris interns actius de la regla de `scope.ts`, agents inclosos.
    És a dir, el propietari si l'àrea és personal; tothom si és oberta; si és tancada, els membres de l'àrea i els
    participants del projecte. Qui crea una àrea en queda membre.
  - **Errors de destí:**
    - una àrea d'empresa tancada de la qual no ets membre respon `400 invalid_area` a un membre, que ni la veu;
    - a un admin, que en veu el nom, respon `403 area_not_member`;
    - l'àrea personal d'una altra persona respon `invalid_area`.
  - **Ordre de la neteja:** les regles es pausen abans de canviar l'àrea, perquè l'avís habitual de `pauseRule` encara
    arribi a qui les veu. El motiu és `project_not_visible`, que ja tenia text. Els blocs futurs es treuen dels
    calendaris publicats (`queueUnpublish`) abans d'esborrar-los.
  - **Avís `project_moved`:** porta el nom del projecte i el camí `/today` (el projecte ja no es pot obrir). Surt a
    Configuració → Avisos, a «Feina».
  - **Aprovació:** `moveProject` porta `approval: 'publish'` amb `approvalIf: !preview`, i `updateProject` la porta
    només amb `areaId`. Qui aprova necessita el permís «Publicació», com les altres propostes `publish`, i el servei
    li torna a comprovar R1. La llista tancada de `tests/proposals.test.ts` ja inclou totes dues rutes.
  - Proves: `tests/project-move.test.ts` (6):
    - la vista prèvia (qui perd i qui guanya, sense canviar res);
    - la neteja (tasques obertes sí, tancades no; blocs futurs sí, passats no; hores intactes; regla pausada; avís
      sense destí; auditoria sense títols);
    - qui pot (membre, admin no membre, la mateixa àrea, una personal aliena, una arxivada, `stale`);
    - els bloquejos (temporitzador, portal, hores d'altres, participants fora en passar a personal, i tornar);
    - concurrència i idempotència;
    - el `PATCH` amb `areaId` i les aprovacions.

    També `contracts.test` (vista prèvia i moviment) i `proposals.test`. L'OpenAPI té 227 camins.
  - `bun run test` 415/415; tipus nets.

### OR-2 — Diàleg a la fitxa

- **Goal:** moure des de la UI amb el resum abans.
- **Scope:** `MoveProject.vue` a «Edita» (àrea actual, «Mou a una altra àrea…», selector, resum, motius, «Mou el
  projecte»); errors de l'ordre que refan la vista prèvia; recarregar la fitxa.
- **Deps:** OR-1.
- **Done means:** des de la fitxa moc un projecte veient abans qui el deixarà de veure i què es netejarà, i si res ho
  impedeix el diàleg em diu què he de fer.
- **Checklist:** navegador a escriptori i a 375 px (sense conseqüències, amb neteja, bloquejat); e2e del moviment.
- **Fet (2026-11-20).** Decisions de construcció, INICIALS:
  - **`MoveProject.vue`:** una targeta «Àrea» a la pestanya «Edita», al costat del formulari, amb l'àrea actual i
    «Mou a una altra àrea…». El diàleg és modal i es teleporta a `body`. El focus inicial va al selector «Àrea de
    destí», i en tancar torna al botó.
  - **El selector** només ofereix les àrees que la ruta acceptaria: d'empresa no arxivades de les quals ets membre
    (o obertes a tothom), i la teva àrea personal. És només presentació, perquè el servidor ho torna a comprovar.
  - **El resum** és la resposta de `preview: true`, en una zona `aria-live`:
    - els motius de bloqueig, en un requadre `role="alert"`, i «Mou el projecte» desactivat;
    - per a cada persona que el deixarà de veure, el que es netejarà o «no té res seu per netejar»;
    - qui el veurà de nou: «Només el veuràs tu», «El veurà tot l'equip» o els noms;
    - els participants i els vincles amb objectius que es trauran;
    - «Les hores registrades no canvien».
  - **Moure:** porta `Idempotency-Key` (una per obertura) i la `version` que té la fitxa.
    - Si torna `stale`, la fitxa es recarrega i, amb la versió nova, es torna a demanar el resum.
    - Si torna qualsevol altre error, també es torna a demanar el resum.
    - Si va bé, surt «Projecte mogut a …», el diàleg es tanca abans que la fitxa es recarregui (perquè no demani un
      resum de l'àrea on ja és) i el focus torna al botó.
  - Navegador:
    - a 1280 px: Equip → Disseny (la Mia perd una tasca, l'Ajudant no té res); a la personal, bloquejat pel portal i
      per hores d'altres; moure de debò i la capçalera al dia;
    - a 375 px: una edició des d'una altra banda entre el resum i moure dona `stale`, i el resum es refà; tornar a
      Equip («El veurà tot l'equip»); sense scroll horitzontal.
  - E2E `e2e/project-move.spec.ts`, a escriptori i a 375 px:
    - la personal es refusa per hores d'altres, amb el motiu i el botó desactivat;
    - una àrea tancada: la Mia perd una tasca, es mou, l'avís, el focus al botó i la tasca sense assignar a l'API.
  - `bun run test` 415/415; `bun run test:e2e` complet 529 en verd; tipus nets.

### OR-3 — Accessibilitat

- **Goal:** que el diàleg compleixi A19.
- **Scope:** vistes noves a la matriu d'axe (diàleg amb neteja, diàleg bloquejat); recorregut només amb teclat: «Edita»,
  «Mou a una altra àrea…», triar l'àrea, llegir el resum, moure i tornar el focus.
- **Deps:** OR-2.
- **Done means:** axe no troba cap violació al diàleg i tot el recorregut es pot fer amb el teclat, amb el focus visible.
- **Checklist:** `bun run build && bun run test:e2e` en verd.
- **Fet (2026-11-20).** Decisions de construcció, INICIALS:
  - **El seed** afegeix l'àrea tancada «Estudi», de la qual l'admin és membre perquè la crea. Serveix de destí.
  - **Matriu d'axe** (escriptori i 375 px, clar i fosc), totes dues sobre «Web Acme», a «Edita»:
    - `project-move`: cap a «Estudi», amb el resum (la Mia i l'Ajudant el deixen de veure);
    - `project-move-blocked`: cap a la personal, amb el requadre del motiu (portal obert i hores de la Mia).
  - **Recorregut només amb teclat** (`e2e/project-move.spec.ts › keyboard only`), a escriptori i a 375 px, comprovant
    que el focus es veu:
    - Tab fins a les pestanyes, Fi per arribar a «Edita»;
    - Tab fins a «Mou a una altra àrea…» i Retorn: el focus és al selector;
    - Esc tanca i torna al botó;
    - Retorn, escriure «Est» tria «Estudi», i surt el resum;
    - Tab ×2 fins a «Mou el projecte» i Retorn: l'avís, i el focus torna al botó.

    L'àrea es tria escrivint perquè, al macOS, les fletxes obren el desplegable natiu.
  - `bun run test` 415/415; tipus nets. Les vistes noves d'axe i el recorregut passen en una execució dirigida. L'e2e
    complet es fa al final de la versió (petició del propietari, 2026-11-20).

### OR-4 — Docs i verificació

- **Goal:** que `docs/` ho reculli.
- **Scope:** `product-spec`, `permissions` (qui pot moure, què es neteja), `integrations` (`moveProject`, `PATCH`
  amb `areaId`), `decisions`, `verification` (A04 i les altres que toqui), `deployment.md` («Upgrading to v0.16.0»); el
  changelog; una nota «Fet» a cada OR.
- **Deps:** OR-1 a OR-3.
- **Done means:** `docs/` descriu el comportament real de la v0.16.0 i la verificació cita proves que s'han executat.
- **Checklist:** proves, tipus i e2e en verd; el recompte de camins de l'OpenAPI coincideix (227: un de nou).
- **Fet (2026-11-20).** `docs/` recull la v0.16.0:
  - `product-spec.md` (Clients, projectes i tasques: moure d'àrea);
  - `permissions.md` («Moure un projecte d'àrea (v0.16.0)»; i moure un projecte a la llista «Publicació» de les
    propostes);
  - `integrations.md` (`moveProject`, `preview` en lloc de `dryRun`);
  - `decisions.md` (taula del mapa);
  - `verification.md` (secció v0.16.0; A04 i A19);
  - `deployment.md` («Upgrading to v0.16.0»: res manual; el `PATCH` amb `areaId` té errors nous).

  L'OpenAPI té 227 camins, recomptats des dels contractes. Proves 415/415, tipus nets. L'e2e complet de la versió:
  539 en verd (5 omesos a propòsit). Els blocs solapats d'avui del seed van a la tarda: en dilluns tapaven el bloc
  del matí de la prova tàctil.
