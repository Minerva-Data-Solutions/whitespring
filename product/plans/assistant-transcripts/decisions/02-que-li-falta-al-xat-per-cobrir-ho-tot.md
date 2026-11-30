# 02 · Què li falta al xat per cobrir-ho tot

## Question

Per a les peticions de cada dia (CRM, tasques, temps, planificació, objectius, llista ràpida, portal, economia), quines
rutes fan falta, quines no són al nucli de l'assistent, quines no són eines (personOnly, sessió, fitxers) i com
s'ofereixen al model sense passar de ~25–30 eines alhora (nucli més gran, grups, una eina de cerca d'eines, grups per
intenció)?

## Done means

Hi ha un asset amb la llista de frases típiques i la ruta que cadascuna necessita, què hi falta avui i les opcions per
oferir-ho tot al model amb els límits coneguts dels proveïdors.

## Type

research

## Status

closed

## Claimed by

none

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Recerca a l'[asset 02](../assets/02-que-li-falta-al-xat-per-cobrir-ho-tot.md). No falta cap ruta: tot el CRM
(`createClientActivity` amb `nextStep`, `moveClientStage`, `createPlannedProject`…) existeix, però és al grup
`Pipeline`, fora del nucli. Un admin té 208 eines elegibles; fora de l'abast per disseny: rutes de sessió,
`personOnly` i fitxers. Límits: OpenAI aconsella menys de 20 funcions per torn, Anthropic veu degradació per sobre de
30–50. Recomanació: nucli d'unes 30 eines (CRM, `listUsers`, llista ràpida, avui) i una eina `searchTools` que afegeix
eines concretes (màxim ~40) en lloc de grups sencers; per a Codex, carregar-les abans del torn.
