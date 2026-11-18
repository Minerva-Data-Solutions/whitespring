# Tauler de tasques per estat

## Destination

Brief + spec slim de la **v0.13.0 `task-board`**, sense decisions obertes: les tasques es veuen
en un tauler per estat on es mouen arrossegant d'un estat a l'altre (amb una alternativa de teclat i tàctil completa),
s'obren amb un clic a la fitxa de tasca (v0.12.0), i un minimapa amb tots els estats permet desplaçar el tauler sense
trackpad. Tot operable per API i MCP.

## Notes

- Versió: **v0.13.0** (CONFIRMAT pel propietari, 2026-11-18).
- Demanat pel propietari (2026-11-17, `product/backlog.md` punt 6): moure les tasques arrossegant entre estats;
  clicar-les per obrir-les i afegir-hi coses (fet a la v0.12.0: fitxa de tasca i editor de blocs); i, a sota, un
  minimapa com el de Jira amb tots els estats que, en arrossegar-lo, desplaça el tauler real (per a qui no té
  trackpad). Alternativa de teclat obligatòria.
- Base:
  - Ja existeix un tauler per projecte (pestanya «Tauler»): columnes per estat i un selector d'estat a cada targeta;
    les tancades s'amaguen amb «Mostra les acabades». S'hi obre la fitxa des de la v0.12.0.
  - El kanban del pipeline de clients (v0.10.0) ja resol el moviment amb arrossegament HTML5 natiu, un menú «Mou…»
    per a teclat i tàctil, un anunci en una regió viva i el focus a la targeta.
  - Les tasques tenen 7 estats (`pending`, `ready`, `in_progress`, `blocked`, `in_review`, `done`, `cancelled`) i no
    tenen ordre manual.
  - Marcar una tasca com a feta o cancel·lada ja ofereix aturar el temporitzador.
- Invariants: canvis d'estat amb `version` (409 `stale`), idempotents i auditats com ara; les automatitzacions ja
  reben `task.status_changed`; accessibilitat (A19: alternativa al drag-and-drop, focus visible, objectius de 24 px);
  res al portal; l'àrea personal continua invisible per a tothom excepte el seu propietari.
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.
- Contracte (fase B, 2026-11-18): [brief](../../features/task-board.md) · [spec](../../specs/task-board.md) · [v0.13.0](../../v0.13.0/overview.md).

## Decisions so far

- [Taulers per estat en eines comparables](./decisions/01-taulers-per-estat-en-eines-comparables.md) ([asset](./assets/01-taulers-per-estat-en-eines-comparables.md)) — recerca: el «minimapa de Jira» no existeix (té una barra de desplaçament nativa i columnes plegables; l'equivalent real és el minimapa de VS Code); totes les eines deixen arrossegar, i WCAG 2.5.7 demana una alternativa d'un clic (un menú a la targeta, com el «Mou…» del pipeline); ordre manual o per camp; límits WIP només orientatius; cap biblioteca necessària (si de cas, pragmatic-drag-and-drop, Apache-2.0); proposta: un sol component al projecte i en una vista global, minimapa amb un `nav` de botons per estat, i al mòbil una columna alhora.
- [On viu el tauler i què mostra](./decisions/02-on-viu-el-tauler-i-que-mostra.md) — un sol component a la pestanya del projecte i com a vista «Tauler» a Tasques (filtres: projecte, persona, les meves), alimentat per un servei amb permisos; obertes les cinc columnes actives, i Feta i Cancel·lada plegades amb el comptador de 2 setmanes; la targeta porta persona, venciment, prioritat alta o urgent amb text, hores contra l'estimació, projecte, subtasques i objectiu.
- [Moure i ordenar targetes](./decisions/03-moure-i-ordenar-targetes.md) — arrossegament HTML5 amb el ratolí i menú «Mou…» per a teclat i tàctil, amb anunci, focus a la targeta i 409 que la torna al seu lloc; ordre fix (prioritat, venciment, última actualització) i sense rang manual; els estats especials com ara (temporitzador en fer o cancel·lar, «Desfés» en cancel·lar, sense motiu de bloqueig).
- [Minimapa](./decisions/04-minimapa.md) — franja amb les columnes en miniatura (nom, comptador, ratlletes per targeta i les vençudes marcades) i un rectangle de la part visible; amb el ratolí s'arrossega o es clica per saltar; amb el teclat i el lector, botons «Ves a X, N tasques» dins d'un `nav`; només surt quan el tauler no hi cap, enganxat a sota sense tapar el focus; al mòbil, una columna alhora i pestanyes d'estat.

## Not yet specified

<!-- destinació assolida (2026-11-18): la resta va fora de la v0.13.0 (INICIAL). -->

## Out of scope

- Fora de la v0.13.0 (INICIAL, 2026-11-18): límits de feina en curs (WIP) per columna i carrils (per persona o per prioritat).
- Ordre manual dins de la columna (decidit: ordre fix a la v0.13.0).
- Estats propis per projecte (els 7 estats són fixos).
