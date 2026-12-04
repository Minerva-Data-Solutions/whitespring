# On viu el codi i com es compila

## Question

Si l'app va dins d'aquest repositori (per exemple `apps/mac/`) o en un de propi; com es compila i se signa (al Mac del
propietari amb Xcode, o en CI amb un runner de macOS) i com s'hi fan proves.

## Done means

Hi ha un lloc i una manera de compilar triats, i el propietari sap què ha d'instal·lar (Xcode) o contractar.

## Type

grilling

## Status

closed

## Claimed by

none

## Blocked by

- [Distribució i actualitzacions](./05-distribucio-i-actualitzacions.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-04). Un **repositori públic propi** per a l'app (`whitespring-mac`, Apache-2.0),
amb les versions publicades a GitHub Releases; whitespring.app i cada instal·lació (Configuració → «App de Mac») hi
enllacen. Es compila al Mac del propietari amb Xcode (cal instal·lar-lo; Xcode 27 demana macOS 26.6+); la integració
contínua, més endavant. Interfície en català; codi en anglès.
