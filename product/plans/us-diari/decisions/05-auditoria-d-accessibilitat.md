## Question

Com fem una auditoria d'accessibilitat automatitzada i repetible (A19): eina (axe-core amb Playwright o similar), llicència, quines pàgines i en quins estats, i com s'integra a les proves sense dependre de serveis externs?

## Done means

Asset amb l'eina recomanada (versió, llicència), el patró de prova i el llindar per donar A19 per complert.

## Type

research

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Asset: [05-auditoria-d-accessibilitat](../assets/05-auditoria-d-accessibilitat.md) (consultat 2026-11-10).

INICIAL, i excepció de llicència CONFIRMADA pel propietari (2026-11-10): **`@playwright/test` 1.65.0 (Apache-2.0) + `@axe-core/playwright` 4.14.0 (MPL-2.0), només com a dependències de desenvolupament, mai al bundle.**
- Suite `e2e/` separat de vitest: build de producció servit per Playwright contra una BD pròpia (`whitespring_e2e`), dades fictícies creades pels serveis, una sessió per rol (admin, membre, client).
- Matriu: ~18 vistes (Avui, projectes i pestanyes, tasques, planificació, temps, configuració, portal, login, invitació) × escriptori i 375 px × clar i fosc.
- Llindar A19 «Complert»: zero violacions serious/critical (`wcag2a/aa`, `wcag21a/aa`, `wcag22aa`, best-practice) a tota la matriu; moderate/minor només en una llista d'excepcions amb motiu; revisió dels casos de contrast `incomplete`; recorregut només amb teclat (entrar, temporitzador, pestanyes, crear i moure un bloc, entrada manual) amb focus visible, diàlegs que atrapen i retornen el focus i tanquen amb Esc; el mateix a 375 px sense scroll horitzontal.
- Cal Node 24 o 26 per a Playwright (el local és 25) i baixar Chromium un cop. Ja detectat al codi: el diàleg de `time.vue` sense nom accessible i les pestanyes de projecte sense fletxes.
