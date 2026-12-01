## Question

Qui veu i qui fa servir la comptabilitat?

## Done means

Hi ha una regla de permisos per a la comptabilitat i les nòmines, coherent amb les marques que ja existeixen.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (xat, 2026-12-01)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Respostes del propietari (xat, 2026-12-01), preguntes 34–35.

- **Marca nova `canManageAccounting`** a `internal_memberships` (CONFIRMAT), com `canViewFinance`. L'administrador la
  té per defecte. Un **comptable** és un membre convidat amb aquesta marca.
- **Marca a part `canViewPayroll`** per a les nòmines (CONFIRMAT); l'administrador la té per defecte.
- **`canViewFinance` no dona accés a la comptabilitat** (CONFIRMAT): qui veu l'economia dels projectes no veu
  factures, despeses ni tresoreria.
- Tot es comprova al servidor (`requireAccounting`, `403 accounting_forbidden`). Sense la marca, l'entrada
  «Comptabilitat» no surt i la pàgina respon 404.
- **Què veu un comptable de la resta** (INICIAL): el nom i les dades fiscals dels clients i el nom dels projectes i
  plantejats que surten als documents, com a projecció. No en veu el contingut si no n'és membre.
- **Agents:** la marca s'activa agent per agent. **Client i portal:** res.
- **Auditoria:** emetre, rectificar, anul·lar, enviar, cobrar, crear i revocar enllaços, i canvis de configuració
  fiscal i de permisos.
