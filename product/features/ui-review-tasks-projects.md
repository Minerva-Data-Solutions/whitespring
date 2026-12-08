# Revisió d'UI i UX: Tasques i Projectes

## Version

**v0.36.0** (CONFIRMAT pel propietari, 2026-12-07; la v0.35.0 queda per a l'Inici de comptabilitat, planificada).

## Plan

- Petició del propietari (2026-12-07): que GPT-6.2 Astra i Grok 4.7 critiquin amb captures la UI i la UX de les
  tasques (globals i per projecte), els taulers, la pàgina de tasques d'un projecte i la de projectes; que hi posin nota
  de l'1 al 10, proposin el que falta per arribar com a mínim al 9 i s'iteri fins que hi arribin.
- Camí ràpid, com la [revisió de Projectes i Avui](ui-review-projects-today.md): sense mapa de decisions; les
  revisions de cada ronda són a [`plans/ui-review-tasks-projects/assets`](../plans/ui-review-tasks-projects/assets/)
  (les captures, de dades fictícies, no es desen al repositori).
- Notes globals (UI · UX):

| Ronda | GPT-6.2 Astra | Grok 4.7 |
|---|---|---|
| 1 | 7,2 · 6,9 | 6,5 · 6,3 |
| 2 | 8,9 · 8,3 | 8,3 · 8,1 |
| 3 | 9,1 · 8,9 | 9,0 · 8,9 |
| 4 | 9,1 · 9,0 | 9,1 · 8,9 |
| 5 | 9,1 · 9,0 (dues àrees a 8,9) | 9,1 · 9,1, totes les àrees ≥ 9, pla buit |
| 6 | 9,1 · 9,0 (llista global a 8,9: el títol) | — |
| 7 | **9,1 · 9,1**, totes les àrees ≥ 9, pla buit | — (tancat a la ronda 5) |

## Description

- **Tasques (llista):** agrupades per horitzó (Vençudes, Data passada, Avui, Aquesta setmana, Més endavant, Sense data);
  a cada fila, prioritat alta/urgent amb paraula, hores registrades / estimació amb «per sobre» (icona i paraula) i
  subtasques fetes; «Selecciona / Acaba» visible; «Nova tasca» amb projecte; al mòbil, filtres darrere «Filtres» amb
  xips; paginació al servidor («N de M tasques», «Carrega'n N més»); CSV amb els filtres actius.
- **Tauler:** els mateixos filtres que la llista (prioritat inclosa), targetes amb un lloc fix per a cada dada, «Mou…»
  amb nom accessible, «Ves a la columna» amb la columna a la vista marcada; al mòbil, una columna amb selector i, si
  queda buida, «N'hi ha a:» amb les columnes que tenen tasques.
- **Tasques d'un projecte:** insígnia de salut a la capçalera (la mateixa lectura que la llista de Projectes), resum
  compacte («64 h de 120 h · 53 %», «1 bloquejada» com a enllaç), filtres a l'adreça, subtasques sota la mare, data
  llegible que s'edita en activar-la, selecció visible també al mòbil.
- **Fitxa de tasca:** un sol títol editable, propietats en graella, «Més propietats», descripció d'una línia quan és
  buida, subtasques, «Temps» amb «Edita l'estimació» i «per sobre»; esborrany protegit (desats en sèrie, conflicte amb
  tria explícita, sortida que pregunta).
- **Projectes:** llista ordenable per salut amb la barra de seguiment també al mòbil; cartera amb recomptes de totes
  les pàgines com a filtres i motius separats (els greus sempre visibles al mòbil).
- **Coherència en directe:** un canvi fet a la fitxa, amb lletres o amb ⌘K rellegeix la llista o el tauler de sota
  quan toca el que filtren o el «per sobre», també si la tasca hi torna a entrar; la cerca del títol és per paraules a
  tot arreu.

## Requirements

- R1 Les dades derivades les calcula el servidor: `loggedMinutes`, `subtasks`, `overEstimate` (només amb estimació:
  `null` no compta, `0` sí), salut de qui mira (`healthLevel`, `healthSignal`), recomptes de la cartera i `total` de
  `GET /tasks/page`.
- R2 `/api/v1` només creix: `GET /tasks/page` és nova, `GET /tasks` no canvia; filtres nous opcionals (`priority`,
  `set=board`, `sort`); `q` per paraules només n'amplia els resultats.
- R3 Res només per color: prioritat, «per sobre», vençuda i salut porten icona o paraula.
- R4 Compleix A19 (axe a escriptori i mòbil, clar i fosc; teclat) a les pàgines tocades.
- R5 Els dos jutges arriben al 9/10 en UI i en UX o diuen exactament què falta.

## Constraints

- L'estil «brutalisme suau» i la paleta no canvien; textos via i18n.
- Cap regla de negoci nova al navegador; cap camp intern nou al portal.
