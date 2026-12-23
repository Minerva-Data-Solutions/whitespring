# Changelog — v0.46.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-23).

## [0.46.0]

### Changed

- **Avisos:** amb «No llegits primer», un avís marcat com a llegit es plega i desapareix on és, i el cursor passa al
  següent. Ja no salta a «Ja llegits».
- **Tornar a una pàgina** ensenya a l'instant el que hi havia i ho torna a demanar al darrere. Passar per sobre d'un enllaç
  ja en demana les dades. Res no s'escriu al dispositiu i tancar la sessió ho buida.
- **Les accions es veuen en prémer:** avisos, llista ràpida, completar tasques i moure targetes de tasques i de clients. Si
  el servidor ho refusa, torna enrere i, menys als avisos, es diu.
- **Llista ràpida:** marcar una cosa ja no obre «Fet avui» ni hi porta el cursor; la fila es plega i el cursor passa a la
  següent.
- **Menys espera:** cada pàgina demana les seves dades alhora i no una rere l'altra; els textos es descarreguen primer i es
  guarden fins que canvien; l'arbre i els gràfics es dibuixen quan la pàgina ja es pot fer servir.
- **Pàgines i API comprimides** per la mateixa app (brotli o gzip). Cap variable ni migració nova.

### Xifres

Build de producció de la v0.45.0 i d'aquesta, una darrere l'altra al mateix ordinador, amb dades fictícies i una connexió
simulada de 75 ms i 20 Mb/s. Medianes de 3 passades (3 o 4 pressions a les accions, 2 a completar una tasca). «Mòbil» és el
processador 4 vegades més lent.

| Què | Abans | Ara |
|---|---|---|
| Tornar a una pàgina (mediana de 13) | 176 ms | 21 ms |
| Tornar a una pàgina, mòbil | 210 ms | 61 ms |
| Obrir-la per primer cop dins l'app | 197 ms | 120 ms |
| Configuració, primer cop | 742 ms | 24 ms |
| Planificació, tornar-hi | 606 ms | 31 ms |
| Primera visita, fins que es pot fer servir | 761 ms | 581 ms |
| Avui en una visita nova, mòbil | 1.697 ms | 1.232 ms |
| Dades de la primera visita | 1.043 kB | 774 kB |
| Dades en recarregar una pàgina | 80 kB | 15 kB |
| Marcar un avís com a llegit | 180 ms | 14 ms |
| Marcar una cosa de la llista ràpida | 178 ms | 10 ms |
| Completar una tasca | 177 ms | 12 ms |
| Moure una targeta de tasca | 176 ms | 12 ms |
| Engegar el temporitzador | 177 ms | 96 ms |

**Sense millora:** el primer pintat d'una visita nova (340 → 352 ms) i, en recarregar al mòbil, el moment en què la majoria
de pàgines responen (389 → 400 ms). Finances i Sol·licituds, el primer cop, triguen igual. Tornar a l'Inici de
comptabilitat ensenya la pàgina ja plena, i per això apareix una mica més tard (13 → 37 ms) però s'acaba abans
(144 → 101 ms).

### Animacions

Triades amb `find-animation-opportunities` i fetes amb les regles d'`animate`: menys de 300 ms, amb les corbes que l'app ja
tenia, i sense moviment si la persona demana moviment reduït.

| On | Què fa |
|---|---|
| Avís llegit, tasca completada, cosa feta de la llista ràpida | la fila es plega i les de sota pugen (220 ms) |
| Targetes de tasques i de clients | les altres llisquen per fer lloc (180 ms) |
| Seccions desplegables | s'obren i es tanquen amb continuïtat (180–220 ms) |
| Formularis i avisos que apareixen dins la pàgina | baixen des del seu botó (180 ms) |
| «Desat» i la casella de completar | la marca hi arriba (140–180 ms) |

**Descartades:** canvi de pàgina, cercador, dreceres, moure's entre files amb el teclat, barra de selecció, pestanyes de
Configuració, assistent i xifres que canvien. Es fan servir contínuament o són dades que es llegeixen: animar-les les
alentiria.
