## Question

Què és un objectiu: període (setmana o mes, i quin dia comença la setmana), propietari (l'empresa, una persona, un
equip?) i qui el veu; com es mesura el progrés (comptador amb meta, «3 clients», o elements fets / totals, o només
fet / no fet); en què es desgrana (elements de la llista ràpida, tasques de projecte o totes dues); i què passa en
acabar el període (complert, no complert, es porta al següent)?

## Done means

Hi ha un model d'objectiu acordat (període, propietari i visibilitat, mesura, desglossament i tancament) que el
propietari ha confirmat.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-17)

## Blocked by

- Llistes i objectius en eines comparables

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-17):

- **Dos tipus.** D'empresa: tot l'equip intern el veu i té un responsable; el creen o editen l'admin o el responsable.
  Personal: privat de qui el crea, com la llista ràpida (ni l'admin el veu).
- **Període:** setmana de dilluns a diumenge (com la Planificació) o mes natural.
- **Mesura, triada en crear-lo:** comptador amb meta («3 clients», se suma a mà), elements fets sobre el total del que
  el desgrana, o fet / no fet. Sense res per mesurar, mai mostra 0 %.
- **Desglossament:** en elements de la llista ràpida i en tasques de projecte. Vincular un element a un objectiu
  d'empresa el comparteix: l'equip en veu el títol i si està fet, dins de l'objectiu (la UI ho avisa en vincular-lo);
  la resta de la llista continua privada.
- **Final del període:** passa a «Per tancar» i el responsable el tanca a mà: assolit, parcial, no assolit o
  descartat. «Porta'l al període següent» crea un objectiu nou enllaçat amb els elements oberts. Cap veredicte
  automàtic.

INICIAL (per a la spec):
- Un objectiu personal només es desgrana en coses de la mateixa persona; un element o una tasca de l'àrea personal no
  es pot vincular mai a un objectiu d'empresa.
- Una tasca vinculada a un objectiu d'empresa ha de ser d'una àrea que tot l'equip intern veu; si després es mou a una
  àrea privada, perd el vincle (auditat). Així ningú veu, ni com a comptador, feina d'una àrea que no veu.
- Un element vinculat que es desvincula torna a ser privat.
