## Question

Qui pot canviar l'àrea d'un projecte, i cap a quines àrees? Qualsevol persona que el veu (com ara), el seu responsable,
un membre de l'àrea d'origen i de la de destí, o només l'admin? Un agent ho pot fer directament, només proposar-ho
(aprovació d'una persona) o mai? Es pot moure a l'àrea personal d'un mateix, i des d'una àrea personal a una d'empresa?

## Done means

Està decidit qui pot moure un projecte, cap a quines àrees i com hi participen els agents.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-20)

## Blocked by

- [Moure projectes entre espais en eines comparables](./01-moure-projectes-entre-espais-en-eines-comparables.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-20):

- **Persones:** pot canviar l'àrea qui veu el projecte i és membre de l'àrea de destí (o el destí és visible per a
  tot l'equip intern). Ha de tenir drets als dos costats, com a Asana i Jira. L'admin no és especial: segueix la mateixa
  regla. Una àrea arxivada no pot ser el destí (com ara).
- **Agents** (tokens d'agent i assistents OAuth): ho **proposen**. Reben `403 approval_required` i el canvi queda com
  una proposta que una persona aprova (`approval: 'publish'` a la ruta). Qui aprova ha de complir la regla de les
  persones.
- **Àrea personal:** només la pròpia, en tots dos sentits. Pots moure un projecte a la teva àrea personal i treure'l
  d'allà cap a una àrea d'empresa. Mai a la d'una altra persona, que ja no es veu. Què impedeix o neteja aquest pas es
  decideix al tiquet següent.

