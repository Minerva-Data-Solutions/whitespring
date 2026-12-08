# Seguiment de colors v2

## Version & scope

v0.36.2 · brief: [colors-v2-follow-ups](../features/colors-v2-follow-ups.md). Camí ràpid de pathfinder; quatre peces,
sense API nova ni migracions.

## Decisions locked

- **Incidències en carmí, no en corall** (INICIAL). Whitespring clar: «tard» `#a23a1f` → `#aa2e4a` (5,6:1 sobre la
  pàgina), error `#b8483a` → `#b83c55`, rosa `#edc6b8` → `#f9c0c4`. Whitespring fosc: `#f0906f` → `#f08695`,
  `#e07a6b` → `#e37a89`, `#603e33` → `#673c40`. To OKLCH ~12–14° davant dels ~35° del corall. Dracula, Nord i Solarized
  ja tenen els seus vermells i la marca no hi fa de primari: no canvien. La marca no es toca: és de la instal·lació.
- **Selector de persona al mòbil**: una fila pròpia (`max-sm:basis-full`); al costat dels botons de la setmana quedava
  amb ~55 px i la fletxa tapava el nom.
- **Vora de desplaçament amb un diàleg obert**: DaisyUI la pinta amb el seu `--page-scroll-bg` (base-100 enfosquit);
  ara és `base-200` barrejat amb la tinta del vel a la seva opacitat. El vel passa a ser dos valors (`--veil-ink`,
  `--veil-alpha`) perquè es pugui calcular com a color sòlid. El menú del mòbil fa servir el mateix vel.
- **500 línies**: `MAX_TASK_LINES` a `shared/utils/task-lines.ts`, compartida pel contracte i el formulari; el retall
  silenciós a 200 desapareix.
- **Guarda de documents**: `scripts/docs-guard.ts` (llindar: desaparèixer, o perdre ≥ 40 % i ≥ 30 línies). Repassada
  sobre 185 commits de `main`: només salta a la fusió de la PR #22, l'accident real. No hi ha CI al repositori: la
  guarda viu a `bun run test`, a `bun run check:docs` i a les skills de revisió i de publicació.

## Behaviors

- B1 Les incidències de Whitespring clar i fosc es llegeixen com a alertes al costat d'un botó de marca corall.
- B2 Al mòbil, Planificació i Temps mostren el nom sencer de la persona triada.
- B3 Al mòbil, un diàleg o el menú obert no deixen cap franja a la dreta (cinc temes).
- B4 Enganxar 500 línies crea 500 tasques; 501 o més: el formulari ho diu i l'API respon 400.
- B5 Un commit que retalla un document de cop fa fallar `bun run test` i `bun run check:docs`.

## Build tickets

- **OR-1 Colors d'incidència.** `theme-presets.ts` i `main.css`; prova de to a `tests/themes-presets.test.ts`. Fet quan
  les proves de contrast i de to passen i axe no troba res.
- **OR-2 Mòbil.** `WeekToolbar.vue` i `main.css` (vora i vel). Fet quan les captures de 390 px no tenen franja ni nom
  retallat.
- **OR-3 500 línies.** `task-lines.ts`, contracte, `projects/[id].vue`, `tests/work.test.ts`, e2e de més d'una pàgina.
- **OR-4 Guarda de documents.** `scripts/docs-guard.ts`, `tests/docs-guard.test.ts`, `check:docs`, skills.
