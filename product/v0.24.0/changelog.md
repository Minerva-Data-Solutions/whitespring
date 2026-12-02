# Changelog — v0.24.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-02, juntament amb la v0.25.0).

## [0.24.0] — 2026-12-02

### Changed

- **Assistent:** ⌘J (Ctrl+J) obre una barra ràpida amb una conversa nova cada cop; «Obre la conversa» la continua al
  modal gran i «Continua «…»» recupera l'última. El botó de la capçalera obre un modal gran i centrat amb les converses
  a l'esquerra i «Nova conversa» (al mòbil, a pantalla sencera). Substitueix el panell lateral.
- **Avui**, ordenat per al matí: resum del que necessita atenció comptat pel servidor, la tasca d'ara amb el motiu, la
  feina amb venciment per horitzó, l'agenda amb els solapaments dits en paraules, propostes i sol·licituds amb el seu
  total, bloquejades, i al final objectius en files i la llista ràpida (5 oberts, la resta a demanda; menú «Accions»
  per fila).
- **Projectes:** fitxa en seccions (Tasques, Fites, Client, Seguiment, Automatitzacions, Configuració) amb l'adreça
  per vista; llista i tauler amb cerca i filtres compartits; Economia diu «Cost incomplet» quan ho és; Hores compacta,
  amb les sessions del projecte i les que no es poden valorar; formularis a demanda i avís de canvis sense desar;
  regles d'automatització escrites com a frases; la llista de projectes amb responsable i seguiment.

### Added (API)

- `GET /api/v1/today` → `summary` (endarrerides, avui, pròxims dies, passos endarrerits, minuts en blocs i ocupats,
  solapaments, totals de feina, propostes i sol·licituds).
- `GET /api/v1/projects/{id}/time-entries` (sessions del projecte; amb permís d'economia, si el cost és conegut i
  `unvalued=true`).
- `ProjectListItem.ownerName` i `tracking`; `ProjectUpdateListItem.bodyHtml`; `GET /task-board?assigneeId=none`.

### Notes

- Sense migracions ni variables noves.
