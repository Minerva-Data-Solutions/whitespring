## Question

Com es mouen les targetes: arrossegar entre estats (ratolí i tàctil), alternativa de teclat (menú «Mou…» com al pipeline, dreceres), i si hi ha ordre manual dins de la columna (un camp de posició nou) o un ordre fix (prioritat, venciment). Què passa en moure a «Feta» o «Cancel·lada» (temporitzador, confirmació) i a «Bloquejada» (motiu?).

## Done means

Hi ha decidit com es mou una targeta amb ratolí, tàctil i teclat, si hi ha ordre manual (i l'API que ho fa), i les regles de cada estat especial.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-18)

## Blocked by

- [Taulers per estat en eines comparables](./01-taulers-per-estat-en-eines-comparables.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-18):

- **Moure: arrossegar i el menú «Mou…».**
  - Amb el ratolí, s'arrossega la targeta a una altra columna, amb l'arrossegament HTML5 natiu del navegador, com al
    pipeline. L'atribut `draggable` només hi és quan el punter és un ratolí.
  - Amb el teclat i al mòbil, cada targeta té un menú «Mou…» amb els estats. És l'alternativa d'un sol clic que demana
    WCAG 2.5.7.
  - Tots dos camins:
    - criden `PATCH /api/v1/tasks/{id}` amb `version`;
    - anuncien el moviment en una regió viva i deixen el focus a la targeta, ja a la columna nova;
    - si el servidor respon 409 `stale` o refusa el canvi, tornen la targeta al seu lloc i ho diuen.
  - No hi ha dreceres pròpies.
- **Ordre fix dins de cada columna,** decidit pel servidor: prioritat (de més a menys urgent), després venciment (sense
  venciment al final) i després l'última actualització. A la v0.13.0 no hi ha cap camp de posició ni rang manual.
- **Estats especials, com ara:**
  - Moure una tasca a Feta o Cancel·lada mentre el temporitzador hi corre ofereix aturar-lo, com ja fa avui
    (`afterStatusChange`).
  - L'anunci d'haver-la cancel·lat porta «Desfés», que la torna a l'estat d'abans.
  - Bloquejada no demana cap motiu.
