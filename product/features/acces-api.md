# Accés per API i agents

## Version

**v0.2.0** — fa operable per API i per agents tot el que avui fa la UI (decisió C17), abans d'economia i portal (v0.3.0).

## Plan

- Mapa: [acces-api](../plans/acces-api/map.md) · Forge: tiquets locals
- Spec: [specs/acces-api.md](../specs/acces-api.md)
- Font: decisió C17 a [docs/decisions.md](../../docs/decisions.md), [AGENTS.md](../../AGENTS.md#integrabilitat-api-i-agents-must)

## Description

Tokens d'API personals, comptes de servei per a agents gestionats per l'administració i una especificació OpenAPI pública de `/api/v1`, de manera que una persona pugui connectar Codex o un altre model actuant com ella, i que l'empresa pugui aixecar i retirar agents interns amb els mateixos permisos i la mateixa auditoria que una persona.

## Value

Whitespring deixa de dependre del navegador: els agents i les integracions poden llegir i operar clients, projectes, tasques i planificació sense drecera de permisos. És la base del futur servidor MCP i de l'ús autònom amb models.

## Primary User Stories

1. Com a persona interna, creo un token de lectura o escriptura amb caducitat, el connecto a Codex i el revoco quan vull.
2. Com a admin, creo un agent amb el seu primer token en una sola ordre, l'afegeixo a àrees i projectes i el desactivo quan ja no cal, tallant-ne l'accés a l'instant.
3. Com a desenvolupador o model, llegeixo `/api/v1/openapi.json` i sé exactament quines rutes, camps i codis d'error hi ha.
4. Com a admin, veig a l'auditoria quines accions ha fet cada agent i amb quin token.

## Requirements

- R1 Taula `api_tokens` pròpia: hash SHA-256, prefix visible, abast `read`/`write`, caducitat, revocació sense esborrar, `last_used_at` ([tiquet 04](../plans/acces-api/decisions/04-encaix-del-plugin-apikey-de-better-auth.md)).
- R2 Cicle de vida: 90 dies per defecte, 1–365; sense caducitat només per a agents; desactivar el propietari revoca tots els seus tokens ([tiquet 01](../plans/acces-api/decisions/01-cicle-de-vida-dels-tokens.md)).
- R3 Abast `read` (només lectura) o `write`, sempre limitat pel propietari; gestió de tokens, usuaris, agents, invitacions i configuració només amb sessió ([tiquet 02](../plans/acces-api/decisions/02-abast-dels-tokens.md)).
- R4 Comptes d'agent: usuaris de tipus `agent`, només amb token, creats i gestionats per l'admin; operen on són membres, poden ser responsables de tasques, no imputen hores ni són responsables de projecte ([tiquet 03](../plans/acces-api/decisions/03-comptes-de-servei-per-a-agents.md)).
- R5 Errors de validació amb codi estable `validation_error` i camps afectats.
- R6 OpenAPI 3.1 generada des dels contractes Zod amb `zod-openapi`, pública a `/api/v1/openapi.json` i `/api/docs`; cap ruta sense contracte ([tiquets 05](../plans/acces-api/decisions/05-generacio-de-l-openapi.md) i [06](../plans/acces-api/decisions/06-publicacio-de-la-documentacio-de-l-api.md)).
- R7 Pantalla Configuració → API: tokens propis i, per a l'admin, agents i els seus tokens.

## Constraints

- Mai més poder que el propietari; permisos llegits de la BD a cada petició.
- El valor del token es mostra un sol cop; mai als logs, a l'auditoria ni a exportacions.
- `/api/v1` no es trenca: els canvis són additius.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- v0.1.0 [nucli-intern](nucli-intern.md) en producció.
