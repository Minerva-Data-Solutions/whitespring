# El model de teclat

## Question

Com s'actua sobre una tasca amb el teclat: ⌘K que actua sobre la tasca actual, lletres sobre la tasca amb el focus, selectors on s'escriu per filtrar, i què és «la tasca actual» (el full obert, la fila activa)?

## Done means

Hi ha una regla única de què rep cada tecla en cada lloc (full, fila, cap), i una llista tancada de lletres i què fan.

## Type

grilling

## Status

closed

## Claimed by

Claude

## Blocked by

- [El teclat a Whitespring avui](./01-el-teclat-a-whitespring-avui.md)
- [Eines de teclat i regles](./02-eines-de-teclat-i-regles.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (xat, 2026-12-07: «Tot per defecte», les propostes per defecte de les 22 preguntes).

- **«La tasca actual»** és la del full obert; si no n'hi ha cap, la fila activa de la llista; si no n'hi ha cap,
  no n'hi ha (P2).
- **⌘K actua sobre la tasca actual:** a dalt de la paleta hi surten les accions d'aquesta tasca, cadascuna amb la seva
  drecera; sota, la cerca de sempre (P2).
- **Lletres sobre la tasca actual** (P3), totes obren un selector on s'escriu per filtrar i Enter aplica, i Esc tanca
  sense canviar res:

  | Tecla | Acció |
  |---|---|
  | `S` | Estat |
  | `A` | Persona assignada |
  | `I` | Assignar-me-la (sense selector) |
  | `D` | Venciment (data escrita o dreceres: avui, demà, divendres…) |
  | `P` | Prioritat |
  | `E` | Estimació |
  | `T` | Temporitzador: començar o aturar aquesta tasca (sense selector) |
  | `L` | Planificar un bloc (obre el selector de franja de sempre) |
  | `Enter` | Obrir la tasca (full) |

  Sense tasca actual, `t`, `l` i `c` fan el mateix que ara.
- **Sense números per a l'estat** (P4): `S` i escriure és prou ràpid i no depèn de l'ordre de les columnes.
- **Dins del full** (P5): les lletres funcionen quan el focus no és en un camp d'escriptura; `J`/`K` (o ↓/↑ amb el
  focus fora dels camps) passen a la tasca següent o anterior de la llista d'on s'ha obert el full.
