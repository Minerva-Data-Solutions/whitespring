## Question

Com és el flux: des d'on s'obre (fitxa de tasca, pàgina Temps, temporitzador «m'he oblidat», Avui), si es comença pel total i després es reparteix en dies o s'escriuen directament les hores de cada dia, què passa si la suma no quadra amb el total, i quins dies es proposen per defecte?

## Done means

Hi ha decidit des d'on s'obre, quins camps té i en quin ordre, com es relacionen el total i els dies, i què es proposa per defecte.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-19)

## Blocked by

- [Registre de temps oblidat en eines comparables](./05-registre-de-temps-oblidat-en-eines-comparables.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-19):

- **Des d'on:** la fitxa de tasca (la tasca ja ve triada) i la pàgina Temps (es tria la tasca al formulari, al costat
  de l'entrada manual d'ara). No va al temporitzador ni a Avui.
- **Formulari:** un total opcional i files (dia, durada, hora d'inici). Si s'escriu el total, es reparteix entre les
  files; també es pot escriure cada fila directament. **Manen les files.**
- **Si no quadra:** es desa el que diuen les files, i abans de desar el formulari diu en text «les files sumen 8 h, el
  total era 6 h».
- **Dies per defecte:** una fila amb avui; «Afegeix un dia» n'afegeix el dia laborable anterior a l'últim. Si hi ha
  un total, es reparteix entre les files que hi hagi.

INICIAL (proposta, ajustable):

- Una sola tasca per formulari. La persona és qui l'omple; registrar-ho per a una altra persona és del tiquet 08.
- Repartir el total omple les files per igual en trams de 15 minuts, i la resta va a la primera. Es fa amb un botó
  «Reparteix» (no en escriure), perquè no esborri durades escrites a mà.
- Les durades s'escriuen lliures (`2h`, `2:30`, `1.5`, `90m`). L'hora d'inici és opcional: buida, la proposa el
  servidor (tiquet 07). Una nota opcional per a totes les files.
- Teclat: l'ordre de Tab és dia → durada → hora a cada fila, i Ctrl/⌘+Retorn desa. Res no depèn d'arrossegar.

