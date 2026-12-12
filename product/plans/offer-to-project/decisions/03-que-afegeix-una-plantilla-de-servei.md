## Question

Què guanya una plantilla: fases, tasques encadenades amb marge (fix, rang o obert), pla de cobrament en percentatges amb el seu moment, línies de pressupost, guia per a qui comença.

## Done means

Està decidit el model de la plantilla de servei i com conviu amb les plantilles de la v0.23.0.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-11)

## Blocked by

- [Ofertes, plantilles i projectes en eines comparables](./01-ofertes-plantilles-i-projectes-en-eines-comparables.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer
CONFIRMAT pel propietari (2026-12-11: «agafar les de per defecte»):

- **Fases:** les fites de la plantilla (i del projecte) passen a ser **fases**; cada tasca és d'una fase. Cap taula
  nova: s'amplien `milestones` / `project_template_milestones`.
- **Marges:** una tasca pot anar «després de» una altra (final → inici) amb `lagMinDays` i `lagMaxDays` opcional, en dies
  laborables: fix (mín = màx), rang (es planifica al mínim; el màxim només avisa) o **obert** (mín nul: sense data fins
  que algú la decideix). Es compta des del venciment de la predecessora; les tasques continuen sense durada en dies.
- **Pla de cobrament:** percentatges que sumen 100 %, cadascun amb un moment: «en guanyar», «en acabar la fase X», «en
  acabar el projecte» o una data. Els percentatges els veu qualsevol intern; els imports, només amb permís.
- **Línies de pressupost:** opcionals, només amb la marca de comptabilitat; «Crea el pressupost» des de l'oferta surt
  omplert amb les línies i el pla de cobrament.
- **Guia:** descripcions Markdown i subtasques (ja existeixen); llistes de comprovació, fora.
- **Compatibilitat:** una plantilla de la v0.23.0 (sense marges ni pla) funciona igual.
