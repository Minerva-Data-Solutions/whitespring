## Question

Què poden fer els agents (afegir a la llista de qui, crear o tancar objectius, proposar en comptes d'executar),
quins avisos hi ha (res, resum del matí, objectiu a punt d'acabar el període), quins esdeveniments s'obren a les
automatitzacions i com es respecta la privacitat de la llista personal a l'API, a MCP i a les exportacions?

## Done means

Hi ha una llista de rutes, permisos d'agent, avisos i esdeveniments confirmada, coherent amb la invisibilitat de
l'àrea personal.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-17)

## Blocked by

- Element de la llista ràpida
- Objectius: període, propietari i progrés

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-17):

- **Llista ràpida i objectius personals:** només hi arriben la persona i els seus assistents — la seva sessió, els
  seus tokens personals i els assistents connectats amb OAuth en nom seu, que hi escriuen directament. Les identitats
  d'agent de l'empresa no hi arriben mai, ni l'admin.
- **Objectius d'empresa i agents de l'empresa:** llegir, crear, sumar al comptador i vincular-hi tasques,
  directament. Tancar-los i portar-los al període següent només ho fa una persona (`personOnly`); un agent mai no en
  pot ser responsable.
- **Avisos:** la llista ràpida no avisa. Objectius: avís al responsable quan passa a «Per tancar» i a l'equip quan un
  objectiu d'empresa es tanca; a l'app i per correu, segons les preferències.
- **Automatitzacions:** dos esdeveniments nous per a regles d'instal·lació: «un objectiu d'empresa arriba a la meta» i
  «un objectiu d'empresa es tanca» (amb el resultat). La llista ràpida i els objectius personals no disparen mai res.

INICIAL (per a la spec):
- Rutes a `/api/v1` en dos grups: `QuickList` (`/quick-items`, només de l'actor; mai un `userId` al camí) i `Goals`
  (`/goals`, filtre empresa/personals/període). Cap ruta per al portal. Grups MCP propis, no inclosos per defecte.
- Un element o objectiu privat d'una altra persona respon 404, igual que un id inexistent (ni existència).
- Exportació: cada persona pot exportar la seva llista i els seus objectius (JSON i CSV); les exportacions d'admin no
  els inclouen.
- Els esdeveniments porten ids, noms, període, mesura i resultat; mai els títols dels elements vinculats.
