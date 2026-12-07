# Desfer, confirmar i errors

## Question

Què passa després d'un canvi fet amb el teclat: desfer (com i quant de temps), quan es demana confirmació i què es fa si algú altre ha canviat la tasca alhora?

## Done means

Cada acció de teclat té definit si es desfà, si es confirma i què diu quan xoca (409).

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

- **Desfer** (P14): cada canvi fet amb el teclat (una tasca o en bloc) mostra un avís amb «Desfés» durant uns segons;
  ⌘Z (Ctrl+Z) mentre és visible el desfà. Desfer és una crida més a l'API amb els valors d'abans, no un estat local. Cap
  diàleg de confirmació, tampoc per cancel·lar una tasca: l'avís és la xarxa. Les accions `confirm: 'destructive'` per a
  agents no canvien.
- **Errors** (P15): amb un `409 stale`, la UI rellegeix la tasca, ho diu («Algú l'ha canviada; torna-ho a provar») i no
  reintenta sola. En bloc, s'aplica el que es pot i l'avís diu quantes han xocat i quines, amb la resta aplicada.
