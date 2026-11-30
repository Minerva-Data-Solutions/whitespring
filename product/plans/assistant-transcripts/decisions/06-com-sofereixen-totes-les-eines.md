# 06 · Com s'ofereixen totes les eines

## Question

A partir de la recerca 02: el nucli creix, els grups es carreguen sols segons la petició, o l'assistent té una eina per
buscar eines? I què es confirma quan el xat ho pot fer tot (es manté la regla d'ara: imports, client i destructives)?

## Done means

Està triada la manera d'oferir tot l'abast al model i la regla de confirmació, amb el propietari.

## Type

grilling

## Status

closed

## Claimed by

none

## Blocked by

- [Què li falta al xat per cobrir-ho tot](./02-que-li-falta-al-xat-per-cobrir-ho-tot.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-30): el **nucli passa a ~30 eines** amb el CRM (entrada d'activitat amb proper pas,
canvi d'etapa, projectes plantejats), `listUsers`, la llista ràpida i «avui»; una eina **`searchTools`** substitueix
`loadToolset` i afegeix al fil només les eines concretes que calen (màxim ~40 en total). A la via Codex, on una eina
nova només serveix al missatge següent, el servidor carrega abans del torn les que suggereixen la pàgina i la petició.
Al xat normal es manté la regla de la v0.21.0: imports i el que veu el client per proposta, destructives confirmades;
la resta directa.
