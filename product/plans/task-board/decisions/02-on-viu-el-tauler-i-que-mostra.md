## Question

On viu el tauler a la v0.13.0 (millorar el del projecte, un tauler global a Tasques amb filtres —meves, persona, projecte—, o tots dos)? Quines columnes es mostren (els 7 estats; fetes i cancel·lades plegades o amagades) i què porta cada targeta (persona, venciment, prioritat, estimació i hores, objectiu, subtasques, projecte)?

## Done means

Hi ha decidit on és el tauler, amb quins filtres, quines columnes es veuen per defecte i la llista tancada del que porta cada targeta.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-18)

## Blocked by

- [Taulers per estat en eines comparables](./01-taulers-per-estat-en-eines-comparables.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-18):

- **On viu: al projecte i a Tasques.**
  - És un sol component de tauler.
  - Al projecte, és la pestanya «Tauler», que ja existeix.
  - A Tasques, és una vista «Tauler» al costat de la llista, amb filtres de projecte, persona i «les meves».
  - Les columnes i les targetes les dona un endpoint de servei que aplica els permisos, com les llistes d'ara. L'àrea
    personal només la veu el seu propietari.
- **Columnes:**
  - Obertes per defecte: Pendent, Preparada, En curs, Bloquejada i En revisió.
  - Feta i Cancel·lada són columnes estretes i plegades, amb el comptador de les últimes 2 setmanes, i es despleguen
    amb un clic.
- **Què porta cada targeta,** a més del títol (un enllaç que obre la fitxa):
  - la persona responsable i el venciment (amb «vençuda» si toca);
  - la prioritat, només si és Alta o Urgent, i amb text, no només amb color;
  - les hores contra l'estimació («1 h 20 / 3 h»; sense estimació, només les hores, i mai un percentatge);
  - el projecte (al tauler de Tasques), les subtasques fetes del total («2/5») i l'objectiu vinculat.

  Les hores i els comptadors els calcula el servidor.
