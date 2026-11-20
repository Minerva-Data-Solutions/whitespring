# Canviar l'àrea d'un projecte

## Destination

Brief + spec slim de la **v0.16.0 `project-area`**, sense decisions obertes: des de la fitxa del
projecte, qui en té dret canvia l'àrea del projecte amb un diàleg que diu, abans de confirmar, qui el deixarà de veure,
qui el veurà i què passa amb el que no és seu. El mateix camí funciona per API i agents.

## Notes

- Versió: **v0.16.0** (CONFIRMAT pel propietari, 2026-11-20).
- Demanat pel propietari (`product/backlog.md`, punt 5): «l'API ja ho fa (`PATCH /api/v1/projects/{id}` amb `areaId`;
  a una àrea personal en treu els participants), però la fitxa del projecte no ho ofereix. Petit: falta el camp i el
  diàleg d'avís».
- Base (v0.15.0), `server/services/projects.ts › updateProject`:
  - qualsevol persona o agent que veu el projecte el pot moure a qualsevol àrea que vegi i no estigui arxivada
    (`invalid_area`, `area_archived`); no hi ha aprovació per als agents;
  - moure'l a una àrea personal n'esborra els participants (correcció 1 de `review-findings`);
  - els objectius d'empresa en desvinculen les tasques que ja no veu tot l'equip (`unlinkHiddenTasks`);
  - **no queda a l'auditoria** (cap `audit` a `updateProject`), tot i que canvia qui veu el projecte;
  - res impedeix moure a una àrea personal un projecte amb client, portal obert, tasques d'altres persones, hores o
    blocs d'altres persones, o automatitzacions; tot això deixa de ser visible per a tothom excepte el propietari de
    l'àrea.
- La fitxa del projecte (`app/pages/projects/[id].vue`, pestanya «Edita») no té el camp d'àrea.
- Invariants: permisos al servidor; àrea personal invisible per a tothom excepte el seu propietari, admin inclòs;
  revocar accés no esborra historial; auditoria dels canvis d'accés; tot per API i agents (`dryRun` per proposar).
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.
- Contracte (fase B, 2026-11-20): [brief](../../features/project-area.md) · [spec](../../specs/project-area.md) · [v0.16.0](../../v0.16.0/overview.md).

## Decisions so far

- [Moure projectes entre espais en eines comparables](./decisions/01-moure-projectes-entre-espais-en-eines-comparables.md) ([asset](./assets/01-moure-projectes-entre-espais-en-eines-comparables.md)) — recerca: permisos als dos costats; només Jira previsualitza; qui perd l'accés es queda sense tasques assignades; les hores es conserven; gairebé ningú audita ni desfà; proposta: vista prèvia del servidor obligatòria, bloquejar el pas a personal amb client, portal o hores d'altres, netejar assignacions i blocs futurs, pausar regles, auditar.
- [Qui pot canviar l'àrea i cap a on](./decisions/02-qui-pot-canviar-l-area-i-cap-a-on.md) — qui veu el projecte i és membre del destí (admin inclosa, sense excepcions); els agents ho proposen i una persona ho aprova; la pròpia àrea personal, anada i tornada, mai la d'una altra persona.
- [Què passa amb el que deixa de ser visible](./decisions/03-que-passa-amb-el-que-deixa-de-ser-visible.md) — bloquegen un temporitzador en marxa de qui perd l'accés i, cap a l'àrea personal, el portal obert o hores d'altres; es desassignen les seves tasques obertes, s'esborren els seus blocs futurs i es pausen les seves regles; les hores es queden; més visible només s'avisa; avís a qui perd tasques; tot auditat.
- [El diàleg i l'avís](./decisions/04-el-dialeg-i-l-avis.md) — acció «Mou a una altra àrea…» a «Edita»; resum calculat pel servidor amb una vista prèvia (la mateixa per als agents); botó «Mou el projecte», desactivat i amb el motiu si alguna cosa ho impedeix; sense prototip.

## Not yet specified

<!-- destinació assolida (2026-11-20): la resta queda INICIAL a l'spec. -->

## Out of scope

- Moure tasques soltes d'un projecte a un altre.
- Fusionar o dividir àrees.
