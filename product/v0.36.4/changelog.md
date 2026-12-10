# Changelog — v0.36.4

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (PR #25, desplegada el 2026-12-10).

## [0.36.4] — 2026-12-10

### Changed

- **Una factura es pot emetre amb qualsevol data**, també anterior a l'última factura emesa de la sèrie (abans,
  `409 date_before_last`). El número és el següent de la sèrie, consecutiu i sense forats, en l'ordre d'emissió: emetre
  el dia 12 després d'una factura del 17 dona el número següent amb data del 12. Val igual per a les rectificatives.
- `date_before_last` només queda per a una sèrie que torna a començar cada any: no es pot numerar un document d'un any
  anterior a l'últim que s'hi ha numerat, perquè en reutilitzaria els números. El missatge de la UI ho explica així.
- **API:** `POST /api/v1/invoices/{id}/issue` (i l'eina MCP `issueInvoice`) ho diu al resum del contracte; la vista
  prèvia (`preview: true`) tampoc no ho refusa.
