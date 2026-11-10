## Question

Quines eines exposa el servidor MCP: totes les rutes de `/api/v1` generades automàticament des dels contractes, o un conjunt curat i orientat a tasques (p. ex. «planifica la setmana», «registra hores», «resumeix el projecte»)? Com es mantenen sincronitzades amb l'API?

## Done means

Llista d'eines (o regla de generació) confirmada, amb el criteri per afegir-ne de noves i la prova que impedeix que divergeixin de l'API.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- [sdk i transport del servidor mcp](./01-sdk-i-transport-del-servidor-mcp.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10): **eines generades des dels contractes, agrupades.**

- Una eina per ruta de `server/contracts/routes.ts`: nom = `operationId` (p. ex. `listTasks`), descripció = `summary` + notes d'errors, esquema d'entrada = paràmetres + query + cos del contracte. Mai divergeixen de l'API perquè surten del mateix registre; una prova ho comprova.
- **Grups** = l'etiqueta (`tag`) del contracte: `Projects`, `Tasks`, `Planning`, `Time`, `Clients`, `Areas`, `Economics`, `Publishing`, `Deliverables`, `Exports`, `Settings`, `Access`. El client els tria a l'URL (`/mcp?toolsets=Projects,Tasks`). INICIAL: per defecte, `Projects`, `Tasks`, `Planning` i `Time`.
- **Mai** eines per a rutes `auth: 'session'`, d'audiència `portal`, públiques, de pujada multipart ni de descàrrega de fitxers binaris (CSV, ICS, fitxers). L'exportació JSON tampoc (massa gran per a un model).
- Un token `read` només rep les eines de lectura (`GET`).
- Eines curades orientades a tasques: FUTUR, si l'ús real ho demana, sempre a sobre dels mateixos serveis.
