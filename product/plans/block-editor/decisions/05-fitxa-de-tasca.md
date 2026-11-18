## Question

Què mostra i què deixa editar la fitxa de tasca nova (el panell que s'obre en clicar una tasca a Tasques, al projecte,
a Avui o a la planificació)? Hi va el títol, l'estat, la prioritat, la persona assignada, l'estimació, el venciment,
l'objectiu, la descripció amb l'editor de blocs, les subtasques, les hores i les sessions, i els blocs planificats?
És un panell lateral o una pàgina pròpia amb URL? I com s'hi arriba amb el teclat i al mòbil?

## Done means

Hi ha la llista tancada del que mostra i deixa editar la fitxa a la v0.12.0, amb la forma (panell o pàgina, i si té
URL), els punts d'entrada i el comportament amb el teclat i al mòbil. També hi ha decidit què queda per al tauler per
estat (backlog, punt 6).

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-18)

## Blocked by

- [On viu l'editor i format de desament](./02-on-viu-l-editor-i-format-de-desament.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-18):

- **Forma: un panell amb URL pròpia.**
  - A l'escriptori, és un panell lateral que s'obre sobre la pàgina on ets; al mòbil, ocupa tota la pantalla.
  - L'URL és la de la pàgina amb `?task=<id>`: es pot compartir, i el botó enrere del navegador el tanca.
  - El focus entra al panell en obrir-lo, Esc el tanca, i en tancar-lo el focus torna a l'element que l'havia obert.
- **Contingut:**
  - Es pot editar: títol, estat, prioritat, persona assignada, estimació, venciment, fita, objectiu i la descripció,
    amb l'editor de blocs.
  - Només es mostra:
    - les subtasques, amb un enllaç que n'obre la fitxa;
    - les hores registrades i l'estimació (si no hi ha estimació, no es mostra cap percentatge);
    - els propers blocs planificats.
  - Hi ha un botó per iniciar el temporitzador o canviar-lo a aquesta tasca.
  - Les edicions fan servir `version` i 409 `stale`.
  - Les dades derivades (hores, blocs, subtasques) les calcula un servei i les torna l'API, segurament ampliant
    `GET /api/v1/tasks/{id}`. El contracte es concreta a la fase B.
- **Des d'on s'obre:**
  - la llista i el tauler del projecte;
  - la pàgina Tasques;
  - Avui;
  - els blocs de la Planificació;
  - els avisos;
  - la cerca i la paleta d'ordres.

  A cada lloc s'obre clicant el títol de la tasca, un enllaç normal que també funciona amb el teclat.
- **Tauler per estat (backlog, punt 6): va a un pathfinder a part.** A la v0.12.0, el tauler només guanya obrir la
  fitxa des de la targeta. Arrossegar entre estats i el minimapa queden per a aquell pla.
