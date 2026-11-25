## Question

Com qui actua l'agent del xat: com la persona que hi parla (com un assistent OAuth: les seves àrees, el seu temps,
confirma ella mateixa les propostes `finance` i `publish` des del xat) o com una identitat d'agent pròpia (`kind =
'agent'`, nom propi a l'auditoria, propostes que aprova algú amb el permís)? Quin abast té per defecte (lectura o
escriptura), què demana confirmació explícita abans d'executar (per exemple crear un projecte o registrar una despesa)
i com es veu a l'auditoria «fet per X via el xat».

## Done means

Està decidit l'actor del xat, l'abast per defecte, què passa per proposta o confirmació i com queda auditat.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-24)

## Blocked by

- [On viu el model](./01-on-viu-el-model.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-24):

- **Actua com la persona**, com avui un assistent OAuth: les seves àrees i permisos i cap més; el temps, els blocs i
  els objectius personals que crea són seus; mai una identitat d'agent ni credencials d'administració.
- **Confirmació al mateix fil només per al que ja passa per proposta** (`approval: 'finance' | 'publish'`: imports i
  el que veu el client). Surt com una targeta «Confirma» dins de la conversa i la persona la confirma ella mateixa
  amb la seva sessió, mai el model. La resta (crear un projecte, una tasca, registrar temps…) es fa directament i es
  pot editar o desfer com qualsevol canvi.

INICIAL (ajustable):

- **Actor:** el de la persona amb una marca d'assistent de xat (com `actor.oauth`), de manera que les rutes
  `personOnly` i les d'aprovació es comporten com amb un assistent OAuth: les rutes amb `approval` responen
  `approval_required` i la proposta torna a la mateixa persona; aprovar, editar o rebutjar propostes no ho pot fer
  l'assistent.
- **Abast:** el de la persona (lectura i escriptura); no hi ha consentiment a part, perquè la persona ja és dins de
  Whitespring i activa el xat ella mateixa.
- **Auditoria:** cada acció queda com «persona, via l'assistent» (el `client`/marca a `audit_events`, com amb OAuth),
  i la proposta enllaça el fil d'on surt.
- Les eines exactes i quines peticions demanen més confirmació, a [Les eines del model](./09-les-eines-del-model.md).
