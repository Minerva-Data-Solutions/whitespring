## Question

Què fa la IA al mòdul, què pot executar un agent sense aprovació i per quin canal entren els tiquets?

## Done means

Queda decidit qui genera línies, què és directe i què és proposta per a un agent, i com entra una despesa des d'una foto.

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

Respostes del propietari (xat, 2026-12-01), preguntes 20–22 i la nota de la 3, sobre la recerca
[05](./05-fitxers-foto-i-avisos-per-a-agents-i-mobil.md).

- **Qui genera les línies** (CONFIRMAT): sempre l'agent extern per MCP, que llegeix la proposta i crida les eines. A
  més, un botó «Proposa línies» a la UI quan hi ha un model configurat (`extract()`), a partir de la descripció del
  plantejat i del catàleg. Sempre com a esborrany que la persona revisa.
- **Què fa un agent sense aprovació** (CONFIRMAT): crear i editar esborranys de pressupost i de factura, articles del
  catàleg i despeses.
- **Què proposa i aprova una persona** (`approval: 'finance'`): enviar o acceptar un pressupost, emetre, enviar,
  rectificar o anul·lar una factura, registrar o esborrar un cobrament i crear un enllaç signat.
- **Només persones:** configuració fiscal (societat, impostos, motius, sèries, comptes bancaris) i permisos.
- **Canals** (CONFIRMAT): agents externs (avui un bot amb Grok) i l'assistent de Whitespring. **Les fotos només van
  als agents externs**: llegeixen el tiquet i envien per MCP les dades ja llegides (proveïdor, data, base, impost,
  total, categoria, línies). No hi ha OCR ni visió a Whitespring, tampoc a l'assistent intern.
- **Comprovant** (INICIAL): la despesa pot portar un fitxer adjunt, opcional. Com que l'MCP no porta fitxers, crear la
  despesa torna un **enllaç de pujada d'un sol ús** que la persona obre al telèfon. El mateix serveix per al document
  original d'una proposta.
- **Permís dels agents:** un agent necessita la marca de comptabilitat, que l'administrador activa agent per agent,
  com la d'economia.
- **Eines:** les rutes noves surten com a eines MCP en un joc `accounting`; l'assistent en porta les principals al
  nucli i la resta per `searchTools`.
