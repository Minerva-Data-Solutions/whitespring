# Ús diari i pilot

## Version

**v0.5.0** — Whitespring còmode per a l'ús diari de l'equip amb dades reals i a punt per convidar el primer client pilot.

## Plan

- Mapa: [us-diari](../plans/us-diari/map.md) · Forge: tiquets locals
- Spec: [specs/us-diari.md](../specs/us-diari.md)

## Description

Correu opcional i accés sempre recuperable, avisos, dreceres de teclat i paleta d'ordres amb cerca global, planificació més àgil, projectes de serveis per hores, importador CSV acotat, preparació del portal per al pilot (correus de client i text d'ús i privacitat) i una auditoria d'accessibilitat automatitzada que tanqui A19.

## Value

L'equip treballa més ràpid cada dia (teclat, cerca, planificar des de la tasca), ningú queda fora per una contrasenya oblidada, els serveis per hores tenen la seva economia, els projectes reals entren d'un cop i el primer client pot entrar al portal amb garanties.

## Primary User Stories

1. Com a persona, si oblido la contrasenya la recupero (per correu o amb un enllaç que em dona l'admin).
2. Com a persona, rebo avisos quan m'assignen una tasca, quan un client comenta, dels venciments propers i si el temporitzador porta massa estona obert.
3. Com a persona, faig servir Whitespring sense ratolí: dreceres i ⌘K per trobar i fer qualsevol cosa.
4. Com a persona, planifico una tasca des de la mateixa tasca o des d'Avui, i repeteixo blocs.
5. Com a persona amb permís d'imports, porto un projecte de serveis per hores i en veig el meritat i el marge.
6. Com a admin, importo clients, projectes i tasques d'un CSV, amb previsualització.
7. Com a client pilot, rebo la invitació per correu, llegeixo el text d'ús i entro al portal.

## Requirements

- R1 SMTP opcional, correus i restabliment de contrasenya ([01](../plans/us-diari/decisions/01-correu-i-acces-recuperable.md)).
- R2 Avisos a l'app i per correu, amb preferències ([02](../plans/us-diari/decisions/02-avisos.md)).
- R3 Dreceres de teclat i paleta ⌘K amb cerca global per API ([04](../plans/us-diari/decisions/04-friccions-del-dia-a-dia.md)).
- R4 Planificació des de la tasca i Avui, duplicar/repetir blocs, càrrega per persona i teclat ([04](../plans/us-diari/decisions/04-friccions-del-dia-a-dia.md)).
- R5 Projectes de serveis per hores ([07](../plans/us-diari/decisions/07-projectes-de-serveis-per-hores.md)).
- R6 Importador CSV acotat ([03](../plans/us-diari/decisions/03-importacio-acotada.md)).
- R7 Portal a punt per al pilot ([06](../plans/us-diari/decisions/06-preparacio-del-client-pilot.md)).
- R8 Auditoria d'accessibilitat automatitzada i correccions; pujades grans en streaming ([05](../plans/us-diari/decisions/05-auditoria-d-accessibilitat.md)).

## Constraints

- Tot operable per API i MCP (C17); cap integració obligatòria; sense SMTP tot funciona.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- v0.4.0 [agents-mcp](agents-mcp.md).
