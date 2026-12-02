# Comptabilitat 2: despeses, proveïdors i subscripcions

## Version

**Sense número encara** (fase 2 de quatre del mòdul de comptabilitat; ordre CONFIRMAT pel propietari, 2026-12-01). El
número es posa quan comenci, amb la versió lliure següent.

## Plan

- Mapa: [accounting](../plans/accounting/map.md) · Forge: tiquets locals
- Spec: s'escriu quan comenci la fase, a partir dels tiquets enllaçats aquí.

## Description

- **Despeses en una sola entitat:** factures de proveïdor, subscripcions i despeses de representació o desplaçament,
  amb categoria, proveïdor opcional, justificant, base i impost suportat, i pendent o pagada.
- **Subscripcions:** cada renovació genera una despesa per confirmar i avisa uns dies abans.
- **Des d'una foto, sense OCR:** l'agent extern llegeix el tiquet i envia les dades per MCP; el comprovant s'hi
  afegeix amb un enllaç de pujada d'un sol ús.
- **Push real:** PWA amb Web Push, a més dels avisos dins l'app i per correu.

## Value

La comptabilitat de despeses es manté al dia des del telèfon: una foto a l'agent i la despesa queda registrada, categoritzada i, si toca, imputada al projecte.

## Primary User Stories

1. Com a propietari, envio a l'agent la foto d'un dinar amb un client: crea la despesa amb proveïdor, data, base,
   impost i categoria, i m'envia l'enllaç per pujar-hi la foto.
2. Com a comptable, registro la factura del núvol, la marco pagada i la imputo a un projecte com a repercutible.
3. Com a propietari, rebo al mòbil l'avís que una subscripció es renova d'aquí a tres dies i, el dia que toca, confirmo
   la despesa que s'ha creat sola.

## Requirements

- R1 `expenses` amb categoria, proveïdor, societat, tipus de justificant, base, impost, total, pagament i comprovant
  ([despeses](../plans/accounting/decisions/11-despeses-proveidors-subscripcions-i-avisos.md)).
- R2 Proveïdors amb dades fiscals i categoria per defecte ([despeses](../plans/accounting/decisions/11-despeses-proveidors-subscripcions-i-avisos.md)).
- R3 Categories amb un joc inicial genèric i editables; categoria proposada pel servidor
  ([despeses](../plans/accounting/decisions/11-despeses-proveidors-subscripcions-i-avisos.md)).
- R4 Part deduïble calculada pel servidor; sense informació, «incomplet» ([despeses](../plans/accounting/decisions/11-despeses-proveidors-subscripcions-i-avisos.md)).
- R5 Una despesa amb projecte crea i manté el cost directe, amb el bloqueig del tancament del mes
  ([despeses](../plans/accounting/decisions/11-despeses-proveidors-subscripcions-i-avisos.md)).
- R6 Subscripcions amb periodicitat, despesa per confirmar a cada renovació i avís previ
  ([despeses](../plans/accounting/decisions/11-despeses-proveidors-subscripcions-i-avisos.md)).
- R7 Web Push amb codi propi o una biblioteca MIT/ISC revisada, amb preferències per tipus d'avís
  ([despeses](../plans/accounting/decisions/11-despeses-proveidors-subscripcions-i-avisos.md), [recerca](../plans/accounting/decisions/05-fitxers-foto-i-avisos-per-a-agents-i-mobil.md)).
- R8 Un agent amb la marca crea despeses directament; esborrar-ne demana confirmació; comprovant per enllaç de pujada
  ([agents](../plans/accounting/decisions/10-agents-i-ia.md)).

## Constraints

- Només amb la marca de comptabilitat; els membres no envien tiquets.
- Sense OCR ni visió a Whitespring. Sense `web-push` (MPL-2.0).
- Diners en decimal exacte; desconegut ≠ zero; res d'un país al codi.

## Dependencies

- `accounting-invoicing` (marca, societat, impostos, comptes bancaris, enllaços de pujada).
