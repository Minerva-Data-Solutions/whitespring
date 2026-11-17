## Question

Què és un element de la llista ràpida: camps (títol, dia, nota, hora?), si pot no tenir dia («algun dia»), si es pot
vincular opcionalment a un client, projecte o objectiu, si és sempre de qui el crea o es pot assignar a una altra
persona, i qui el veu (privat de la persona per defecte, com l'àrea personal?)?

## Done means

Hi ha un model d'element acordat (camps, propietari, visibilitat i vincles opcionals) que el propietari ha confirmat.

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

- **Privat de qui el crea.** Ningú més el veu, ni l'admin (mateixa regla que l'àrea personal): ni existència, ni
  comptadors, ni exportacions. No s'assigna a altres persones; per encarregar feina hi ha tasques i propers passos.
- **Camps:** títol (obligatori), dia (opcional: buit = «sense dia») i nota opcional. Sense hora, durada ni prioritat:
  si cal una hora, és un bloc de planificació.
- **Vincles opcionals:** un objectiu (per desgranar-lo), un client i un projecte. Client i projecte són només un
  enllaç: l'element no surt a la fitxa del client ni al projecte, perquè és privat. Només es pot enllaçar el que la
  persona veu.
- **Esborrar de debò** (excepció conscient a «arxivar abans d'esborrar»: és una llista privada de coses petites). Els
  fets es conserven amb el dia que es van fer, per a l'historial i el progrés dels objectius.

INICIAL (de la recerca, per al tiquet 3 i la spec): ordre manual dins del dia; estat obert / fet amb `doneOn`.
