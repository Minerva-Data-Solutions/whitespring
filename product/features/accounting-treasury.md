# Comptabilitat 3: inici, tresoreria i navegació

## Version

**v0.29.0** (fase 3 de quatre del mòdul de comptabilitat; ordre CONFIRMAT pel propietari, 2026-12-01). Demanada pel
propietari després de publicar els actius (xat, 2026-12-03); la salut dels projectes passa a la v0.30.0.

## Plan

- Mapa: [accounting](../plans/accounting/map.md) · Forge: tiquets locals
- Decisions: [13 Tresoreria, gràfics i exportacions](../plans/accounting/decisions/13-tresoreria-grafics-i-exportacions.md),
  [19 Biblioteca de gràfics i inici d'Akaunting](../plans/accounting/decisions/19-biblioteca-de-grafics-i-inici-d-akaunting.md),
  [20 Detall de la fase de tresoreria i inici](../plans/accounting/decisions/20-detall-de-la-fase-de-tresoreria-i-inici.md)
- Spec: [accounting-treasury](../specs/accounting-treasury.md)

## Description

En obrir Comptabilitat, una pàgina d'**Inici** com la d'Akaunting resumeix tota la comptabilitat: ingressos, despeses i
resultat, què hi ha per cobrar i per pagar, el flux de caixa i el resultat per mes, les despeses per categoria, els
ingressos per client, el saldo de cada compte i els últims documents, per meritació o per caixa. Al menú lateral,
Comptabilitat és un grup propi amb **Inici**, **Vendes**, **Despeses** i **Configuració**. Els comptes bancaris passen a
ser **comptes de tresoreria** (banc, caixa, targeta) amb saldo inicial, moviments i saldo.

## Value

D'un cop d'ull, el propietari sap què ha facturat, què ha cobrat, què ha gastat, què li deuen i quants diners té, sense
obrir cap llista; i trobar qualsevol cosa de comptabilitat és a un clic del menú.

## Primary User Stories

1. Com a propietari, obro Comptabilitat i veig els ingressos, les despeses i el resultat de l'any, què tinc pendent de
   cobrar i vençut, i el flux de caixa per mes.
2. Com a propietari, canvio a «Caixa» i veig què ha entrat i sortit de debò, i el saldo de cada compte.
3. Com a comptable, des del menú vaig a Vendes o a Despeses directament i exporto el registre de factures emeses i el
   de cobraments del trimestre.
4. Com a propietari, registro una transferència del banc a la targeta i una comissió del banc, i els saldos quadren.
5. Com a agent, llegeixo l'inici per MCP per respondre «com anem aquest trimestre?».

## Requirements

- R1 Grup «Comptabilitat» al menú lateral amb Inici, Vendes, Despeses i Configuració; els enllaços antics continuen
  funcionant ([20](../plans/accounting/decisions/20-detall-de-la-fase-de-tresoreria-i-inici.md), preg. 2–3).
- R2 Inici calculat pel servidor, amb selector de societat, període, moneda i criteri (meritació o caixa)
  (preg. 4–8).
- R3 Comptes de tresoreria amb tipus, saldo inicial, moviments derivats i manuals (transferències i ajustos) i saldo
  (preg. 9–12).
- R4 Gràfics amb la biblioteca que fixa la [recerca 19](../plans/accounting/decisions/19-biblioteca-de-grafics-i-inici-d-akaunting.md),
  cada un amb la seva taula de dades (preg. 15).
- R5 Exportacions en CSV i JSON: registre de factures emeses, registre de cobraments i moviments d'un compte (preg. 14).
- R6 Tot per API i MCP; moviments directes per als agents (preg. 16).

## Constraints

- Tots els números els calcula el servidor; la UI només pinta. Totals per moneda, sense conversió; desconegut ≠ zero.
- Només amb la marca de comptabilitat; res al portal.
- Sense connexió bancària, importació d'extractes ni conciliació.
- Dependències noves només amb llicència MIT, BSD, Apache-2.0 o ISC.

## Dependencies

- `accounting-invoicing` (v0.26.0), `accounting-expenses` (v0.27.0) i `accounting-assets` (v0.28.0), publicades.
