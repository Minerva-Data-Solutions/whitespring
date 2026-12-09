# Seguiment de colors v2: incidències, mòbil, llistes llargues i documents protegits

## Version

**v0.36.2** (petició del propietari, 2026-12-08, després de publicar la v0.36.1): quatre correccions petites que tanquen
el que la v0.36.1 va deixar pendent, sense API nova ni migracions.

## Plan

Camí ràpid de pathfinder (sense mapa: les quatre peces són clares i no tenen boira). Les decisions són a la
[spec](../specs/colors-v2-follow-ups.md#decisions-locked) i a [docs/decisions.md](../../docs/decisions.md).

## Description

Les incidències (vençut, per sobre del pressupost, solapament, error) deixen de ser del mateix corall que una marca
d'instal·lació corall. Al mòbil, el selector de persona de Planificació i Temps es llegeix sencer i obrir un diàleg ja no
deixa una franja a la dreta. «Enganxa una llista» crea fins a 500 tasques d'un cop, com diu el contracte. I una prova
avisa si un canvi buida o retalla de cop un document.

## Value

- Una alerta s'ha de veure com una alerta, no com la marca (la instal·lació de Minerva fa servir el corall `#e16c50`).
- El mòbil és on es mira la setmana d'una altra persona i on s'obren més diàlegs.
- Una llista de 300 tasques ja no en perd 100 sense dir res.
- La v0.36.1 va publicar-se amb `docs/verification.md` retallat de 956 línies a 21; no ha de tornar a passar.

## Primary User Stories

- Com a persona de l'equip, distingeixo d'un cop d'ull una data vençuda o un import per sobre del botó principal de
  la marca.
- Com a responsable, al mòbil, veig sencer el nom de la persona de qui miro la setmana.
- Com a persona, obro un diàleg al mòbil i el vel cobreix tota la pantalla.
- Com a persona o agent, enganxo fins a 500 línies i se'n creen totes; si n'hi ha més, el formulari m'ho diu.
- Com a mantenidor, una prova em para si un canvi buida o retalla de cop un document.

## Requirements

1. Els colors d'incidència de Whitespring clar, Whitespring fosc i Automàtic (`--late`, `error`, `toneRose`) són a
   ≥ 20° de to OKLCH del corall de marca (`#e16c50`) i de l'accent de Whitespring (`#e56343`), amb contrast ≥ 4,5:1 i
   els tons de categoria a ≥ 0,05 en OKLab.
2. Al mòbil (< 640 px), el selector de persona de `WeekToolbar` ocupa una fila sencera.
3. Amb un diàleg o el menú del mòbil oberts, la vora de la barra de desplaçament té el mateix color que la pàgina sota
   el vel, en tots els temes.
4. `POST /projects/{id}/tasks/bulk` crea fins a `MAX_TASK_LINES` (500) tasques; amb més línies respon 400 (contracte);
   el formulari envia només línies no buides i, amb més de 500, ho diu i desactiva «Crea les tasques».
5. `bun run check:docs` i `tests/docs-guard.test.ts` fallen si un document de `docs/`, `product/`, les skills,
   `AGENTS.md` o `README.md` desapareix o perd ≥ 40 % i ≥ 30 línies respecte a `main`; `DOCS_GUARD_ALLOW` permet un retall
   volgut. Les skills `release-refactor-review` i `ship` el fan passar abans de cada commit.

## Constraints

- Contrast de 4,5:1 (prova del servidor) i axe a 0 violacions en tots els temes; moviment reduït respectat.
- Cap canvi de contracte de l'API: el límit de 500 ja hi era.
- Sense migracions.

## Dependencies

v0.36.1 (rols de color, `--veil`).
