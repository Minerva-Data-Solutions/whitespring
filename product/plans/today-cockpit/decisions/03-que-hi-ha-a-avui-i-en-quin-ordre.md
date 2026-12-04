## Question

Què ha de sortir a Avui i en quin ordre: urgents (vençuts, avui, aprovacions, sol·licituds, clients), la programació del dia (blocs, reunions del calendari, sessions), la tasca actual i la suggerida, prioritats i estats de les tasques, la llista ràpida, objectius, capacitat del dia i de la setmana, projectes en risc, bosses d'hores; i si l'admin hi veu el mateix que un treballador o una part d'equip.

## Done means

Està decidit el contingut d'Avui, el seu ordre i què canvia segons el rol.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-04)

## Blocked by

- [Avui en eines comparables](./01-avui-en-eines-comparables.md)
- [Judici de l'Avui actual](./02-judici-de-l-avui-actual.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-04): totes les propostes per defecte.

- **Ordre (escriptori, mòbil i DOM):** Ara → Necessita atenció → El dia (línia del temps) → Tasques d'avui → Llista
  ràpida i objectius → Clients.
- **Ara:** el temporitzador en marxa o el bloc actual i el pròxim bloc amb l'hora; ho decideix el servidor junt amb la
  tasca suggerida (mai es contradiuen).
- **Necessita atenció:** vençudes i que vencen avui, propostes per aprovar, sol·licituds de clients, tasques bloquejades
  i projectes en risc, en una llista ordenada al servidor, amb el motiu en text i una acció per element (no xips).
- **Tasques d'avui:** les meves que vencen avui o tenen un bloc avui, per estat (icona i text) i amb prioritat.
- **Llista ràpida:** a la zona de dalt, al costat de les tasques d'avui (dues columnes a l'escriptori).
- **Objectius:** franja compacta amb el progrés, sempre visible.
- **Propers passos de clients i resums de període:** a baix, plegats si són buits.
- **Admin:** el mateix que un treballador més un bloc plegable «L'equip avui» (càrrega per persona, sobrecàrregues,
  projectes en risc).
- **Planifica / Tanca el dia:** FUTUR; Avui funciona sense rituals.

### Revisió després del prototip (CONFIRMAT pel propietari, 2026-12-04)

Substitueix l'ordre i dues regles de dalt ([tiquet 06](./06-prototip.md)):

- **Ordre (escriptori i DOM):** Ara | Necessita atenció (fila 1) → El dia, a amplada completa → columnes que flueixen
  amb alçada natural: Tasques d'avui i objectius | La meva llista i clients | La teva setmana i, per a l'admin, L'equip
  avui. Al mòbil, una columna en el mateix ordre amb salts (Atenció, El dia, Tasques, La meva llista).
- **Sense redundància:** cap resum de capçalera; les hores del dia van dins d'Ara. Les tasques vençudes o que vencen
  avui surten **només a Tasques** (amb píndola), no a Atenció. Atenció = projectes en risc, propostes, sol·licituds i
  tasques bloquejades. Tasques d'avui no repeteix la tasca d'Ara.
- **Ordre de Tasques (INICIAL):** per urgència (vençuda → venç avui → hora del bloc → sense bloc), amb l'estat (icona
  i text) i la prioritat a cada fila, i el canvi d'estat a la mateixa fila; no agrupades per estat.
- **Admin:** veu L'equip avui en lloc del detall de la setmana passada; la setmana passada queda en una línia sota La
  teva setmana per a tothom (INICIAL).
- **Cap targeta s'estira per igualar-ne una altra**: cada targeta té l'alçada del que conté.
