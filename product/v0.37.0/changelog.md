# Changelog — v0.37.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **construïda, pendent de publicar** (branca
`feature/v0.37.0-offer-to-project`; falta la suite e2e completa, que fa el coordinador).

## [0.37.0] — Unreleased

### Added

- **Plantilles de servei:** fases amb color (sempre amb el nom), tasques «després de» una altra amb un marge en dies
  laborables (fix, rang o obert = «per programar»), tasques en paral·lel, pla de cobrament en % (en guanyar, en acabar
  una fase, en acabar el projecte o en una data) amb l'espera d'una tasca, i línies de pressupost (només amb la marca de
  comptabilitat). «Afegeix l'exemple: Formació» crea una plantilla privada d'exemple.
- **Oferta amb servei:** el formulari de l'oferta tria el servei amb targetes que en mostren les fases i el pla; el
  pipeline filtra per servei; «Crea un pressupost» d'una oferta amb servei porta les línies i el pla de facturació.
- **Guanyar amb data d'arrencada:** «Prepara el projecte» (la cadena vertical amb fases, marges, per programar i
  cobraments, editable i amb «Desfés») o «Guanya i prepara més tard» (esborrany amb fases i cobraments). Casella
  desmarcada per marcar com a acceptat el pressupost enviat. La preparació mostra els avisos del pla (un rol sense
  persona, sense jornada, dates mogudes a dia laborable).
- **Al projecte:** bloc «Origen», vista «Cadena» amb «Ara toca», per programar, avisos de dates a mà, «Canvia la data» i
  «Reprograma les N següents» amb vista prèvia; «Cobraments» (amb la marca: estat, import i factura); avís «Prepara el
  projecte» pendent i a «Necessita atenció» 14 dies abans de l'inici; espera d'un cobrament a la fitxa de tasca.
- **Cobraments a punt per facturar:** «en guanyar» en crear el projecte; «en acabar la fase» quan la fase es queda sense
  tasques obertes; avís `payment_ready` a comptabilitat.
- **API i agents:** `templateId` a les ofertes i filtre a `GET /pipeline`; `startDate` i `acceptQuote` en guanyar;
  `startDate` en acceptar un pressupost; `fromTemplate` a `POST /quotes`; `POST /projects/{id}/prepare`, `GET
  /projects/{id}/origin`, `GET /projects/{id}/chain`, `POST /projects/{id}/reschedule` (amb `preview`),
  `POST /project-templates/example`; camps `afterTaskId`, `lagMinDays`, `lagMaxDays`, `parallel`, `paymentId` a les
  tasques; tot també com a eines MCP.

### Changed

- «Projecte plantejat» passa a dir-se «Oferta» a tota la UI (l'API es diu igual).
- Dues tasques en paral·lel ja no fan conflicte a Avui quan els seus blocs se solapen.

### Notes

- Decisions INICIALS a [decisions](../../docs/decisions.md) (secció v0.37.0); resultats a
  [verification](../../docs/verification.md).
