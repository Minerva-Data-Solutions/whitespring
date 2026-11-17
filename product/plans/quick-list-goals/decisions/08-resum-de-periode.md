## Question

Què mostra el resum d'una setmana o d'un mes (objectius tancats i el seu resultat, elements fets, arrossegats que
s'han esborrat o deixat sense dia), on es veu (pàgina Objectius, Avui el dilluns o el dia 1), qui veu el resum de
l'empresa i qui el personal, i si s'envia per correu?

## Done means

Hi ha un contingut, una ubicació i una visibilitat del resum confirmats, coherents amb la privacitat de la llista.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-17)

## Blocked by

- Objectius: període, propietari i progrés
- Avui i on es veuen els objectius

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-17):

- **Dos resums separats.** D'empresa (tot l'equip intern): els objectius d'empresa del període i el seu resultat.
  Personal (només la persona): els seus objectius i els seus elements fets, no fets (repeticions substituïdes) i
  esborrats des de «Cal decidir». Res personal surt mai al resum d'empresa.
- **On:** a la pàgina Objectius, per a cada setmana i mes passats; el dilluns (setmana) i el dia 1 (mes) Avui en mostra
  una targeta que es pot tancar. Sense correu.

INICIAL (per a la spec):
- El resum es calcula en llegir, a partir dels objectius i els elements; no es desa cap instantània. Un objectiu encara
  «Per tancar» hi surt com a tal, no com a no assolit.
- Els elements esborrats de debò no deixen rastre: el resum personal compta els esborrats des de «Cal decidir» amb un
  comptador mensual per persona (sense títols), o no els compta si això obliga a guardar-los. Es decideix a la spec
  sense guardar el títol de res esborrat.
- Tancar la targeta d'Avui es recorda per persona i període.
- Els elements vinculats a un objectiu d'empresa surten al resum d'empresa només dins de l'objectiu (títol i fet),
  com a la seva fitxa.
- Per API: `GET /api/v1/goals/summary?period=week|month&start=YYYY-MM-DD&scope=company|personal`.
