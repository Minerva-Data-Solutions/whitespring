## Question

Com es desa: tot o res (una sola transacció per a tots els dies) o dia per dia; amb vista prèvia (`dryRun`) abans de desar; qui ho pot fer per a una altra persona (permís, motiu i auditoria com ara); fins quants dies enrere; si avui compta fins a l'hora actual; i si queda marcat com a «afegit després» per distingir-lo del cronometrat?

## Done means

Hi ha decidit l'atomicitat, la vista prèvia, els permisos per a altri, els límits de dates i si les sessions afegides es marquen.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-19)

## Blocked by

- [Flux d'afegir temps repartit](./06-flux-d-afegir-temps-repartit.md)
- [Hora d'inici per defecte i forats](./07-hora-d-inici-per-defecte-i-forats.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-19):

- **Vista prèvia i tot o res.** Primer es veuen les sessions que es crearan, amb les hores calculades i els errors de
  cada fila. En desar, o s'afegeixen totes o cap.
- **Per a una altra persona, com ara:** cal el permís d'editar temps d'altri i un motiu, i queda a l'auditoria.
- **Sense límit de dies enrere**, com l'entrada manual. Una data de bloqueig per a períodes tancats és FUTUR.
- **Sense marca nova:** les sessions són `manual`, com les de l'entrada manual d'ara.

INICIAL (proposta, ajustable):

- Una ruta nova en lot (`POST /api/v1/time-entries/batch`) amb `Idempotency-Key`, `preview: true` per a la vista
  prèvia (calcula i torna les sessions i els errors sense escriure, com `/imports/csv`) i 31 files com a màxim. Sense
  `preview`, una sola transacció torna a calcular les hores (el temps pot haver canviat des de la vista prèvia) i
  insereix totes les files o cap; si alguna falla, respon amb els errors per fila.
- Els agents no poden tenir temps (`requirePerson`, com l'entrada manual). Un token personal o un assistent OAuth
  actua com la persona i pot fer-ho per a ella; per a altri, amb el permís de qui l'ha autoritzat.
- Auditoria: un esdeveniment per lot quan és per a una altra persona, amb el motiu i les sessions creades.
- Facturable per defecte, com l'entrada manual. Les sessions es guarden amb els minuts exactes (l'increment de
  facturació s'aplica als informes, com ara).

