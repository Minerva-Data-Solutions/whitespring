# Changelog — v0.38.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **construïda, pendent de publicar** (branca
`feature/v0.38.0-visual-redesign`; falta la suite e2e completa, que fa el coordinador).

## [0.38.0] — Unreleased

### Added

- **Preus per hora de l'empresa i dels clients:** Configuració › «Preus per hora», amb l'anterior; un projecte per hores
  o una bossa nous hereten el del client o, si no, el de l'empresa, una sola vegada (`inherited_from`); el Seguiment
  avisa d'un preu nou i ofereix «Aplica».
- **Seguiment del projecte:** una sola pestanya («Hores», «Economia» i «Pressupost i contracte» hi porten) amb
  comptador d'hores contra pressupost, acumulat setmanal (SVG amb la taula alternativa), hores per persona, historial i
  «Canvia el pressupost» (lliure fins a la primera sessió; després, revisió nova amb motiu). Franja de risc a dalt.
- **Revisor de la tasca** (opcional): una persona o un agent interns.
- **Projectes › Línia de temps** (vista per defecte) i **Tasques › Equip**: barres amb l'avanç (fetes / no cancel·lades,
  mai hores) i una fila per persona; en revisió, la tasca és a la fila del revisor.
- **Avui en dues columnes:** Tasques i Propers passos de la mateixa alçada, vençudes → avui → els 14 dies que vénen.
- **Avisos:** ✓ per marcar-ne un com a llegit sense obrir-lo, o lliscant-lo al telèfon.
- **Clients:** tres vistes —Kanban (el proper pas a cada targeta, que es completa allà mateix; «Projecte per preparar»;
  «Perdut» plegat; paginador d'etapes al telèfon; «Mou a» com a alternativa a arrossegar), Llista i Propers passos per
  dia— amb cerca, «Els meus», «Endarrerits N», «Sense proper pas N» i filtre de servei.
- **Fitxa del client:** capçalera amb responsable, contacte, camí d'etapes amb els dies, «Canvia l'etapa» i el proper
  pas; pestanyes Comercial (ofertes «Per preparar», «Obertes» i «Tancades» amb el pla de cobrament del servei),
  Projectes (avanç, entrega, origen), Facturació (només amb la marca de comptabilitat) i Dades.
- **«Desfés»** en moure un client, completar o cancel·lar un pas i enviar o perdre una oferta, des del toast o des del
  seguiment de la fitxa.
- **API i agents:** `GET /projects/{id}/tracking`, `PUT /projects/{id}/budget`, `GET /hourly-prices`,
  `PUT /hourly-prices/company`, `PUT /clients/{id}/hourly-price`, `GET /projects/timeline`, `GET /tasks/team`,
  `reviewerId` a les tasques, `GET /pipeline` amb `q`, `attention` i `counts`, `GET /clients/{id}/overview`,
  `GET /clients/{id}/feed` i `POST /clients/{id}/feed/{eventId}/undo`; `group` i `daysLate` als propers passos. Tot
  també com a eines MCP.

### Changed

- Risc amb quatre senyals (hores, terminis, bloquejos i client, inactivitat); a la UI «Va bé», «Avís» i «En risc».
  «Sense activitat» només compta hores. «Ho sé…» amb nota opcional, visible només amb «Imports».
- Contracte i economia del projecte (arrodoniment, preus per període, costos directes, resum) passen a Configuració.
- Els propers passos amb hora van primer dins el dia.
- La fitxa del client canvia d'etapa des de la capçalera; «Seguiment comercial» (a Dades) només porta responsable,
  origen i web.

### Fixed

- L'avís «cobrament a punt per facturar» obre la Cadena del projecte, on hi ha els cobraments.

### Notes

- Migració additiva `0058_visual_redesign` (`hourly_prices`, `budget_revisions.hourly_amount`, nota opcional de «Ho
  sé…»). Clients no en necessita cap.
- Decisions INICIALS a [decisions](../../docs/decisions.md) (secció v0.38.0); resultats a
  [verification](../../docs/verification.md).
