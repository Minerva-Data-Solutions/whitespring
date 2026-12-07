# Llistes, selecció i accions en bloc

## Question

A quines llistes hi ha una fila activa amb fletxes i J/K, si hi ha selecció múltiple i accions en bloc, i com es mou pel tauler?

## Done means

Se sap a quines pàgines arriba la navegació per llista, què fa cada tecla i quins canvis es poden fer a la vegada a diverses tasques.

## Type

grilling

## Status

closed

## Claimed by

Claude

## Blocked by

- [El model de teclat](./03-el-model-de-teclat.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (xat, 2026-12-07: «Tot per defecte», les propostes per defecte de les 22 preguntes).

- **Fila activa** (P6) a Tasques, a la llista de tasques del projecte i a les tasques d'Avui: ↑↓ o `J`/`K` la
  mouen, la llista és **una sola parada de Tab** (*roving tabindex*), `Enter` obre el full i les lletres de la
  [decisió 03](./03-el-model-de-teclat.md) actuen sobre la fila.
- **Selecció** (P7): `X` marca o desmarca la fila activa, Maj+↑↓ estén la selecció, ⌘A (Ctrl+A) selecciona tota la
  llista visible, Esc la buida. Amb selecció, ⌘K i les lletres `S`, `A`, `I`, `D` i `P` actuen sobre totes les
  seleccionades; `E`, `T`, `L` i `Enter` només sobre una.
- **Tauler** (P8): les fletxes mouen entre targetes (↑↓) i columnes (←→); `S` canvia l'estat (és l'alternativa de teclat
  a arrossegar, que ja existeix) i les altres lletres fan el mateix que a la llista.
- **Ordre de feina** (P9): Tasques i el full primer; després la llista del projecte, Avui i el tauler.
