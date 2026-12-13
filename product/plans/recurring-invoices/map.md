# Factures recurrents de manteniments, serveis i contractes

## Destination

Deixar el brief i l’especificació de **`recurring-invoices` · v0.39.0** a punt per implementar. Qui porta
comptabilitat ha de poder programar una quota, veure quin servei cobreix cada factura, revisar un extra puntual
i saber si la factura s’ha emès, si s’ha enviat o si cal intervenir. El recorregut ha de funcionar des de la
interfície, l’API, MCP i l’assistent.

## Notes

- **CONFIRMAT pel propietari el 2026-12-13.** Fase B de `pathfinder`, versió v0.39.0 i [tiquets locals](./decisions/).
  Sense publicació a Gitea ni GitHub. [Brief](../../features/recurring-invoices.md) i [spec](../../specs/recurring-invoices.md).
- La [decisió de facturació original](../accounting/decisions/09-factura-cobraments-pdf-i-enviament.md) ajornava
  aquesta feina. Es manté el circuit de [factures ordinàries](../../specs/accounting-invoicing.md) per a línies,
  impostos, numeració, PDF, rectificatives, enviaments i cobraments.
- **Vocabulari de treball (INICIAL).** El contracte descriu l’acord. Cada període de servei pot originar una factura.
  La data prevista, la data d’operació, la d’emissió i el venciment de pagament tenen significats diferents.
  Per exemple, un servei que acaba el 30 de juny es pot facturar l’1 de juliol.
- El [planificador](../../../server/plugins/scheduler.ts) ja genera [despeses recurrents](../../../server/services/accounting/recurring.ts).
  En vendes hi ha dos efectes addicionals que cal controlar per separat, l’assignació de número i l’enviament al client.
- Invariants de la versió. Permís de comptabilitat al servidor, agents amb identitat pròpia, aprovacions de
  comptabilitat i auditoria. Cap dada privada de projecte als avisos. Imports exactes calculats al servidor,
  dades incompletes visibles, previsualització sense efectes i cap duplicat per concurrència o reintent.

## Decisions so far

- **CONFIRMAT · abast de l’encàrrec (2026-12-13).** Contractes de durada definida o indefinida. Quotes fixes amb
  extres puntuals revisables. Les [bosses d’hores](../../specs/hour-bank.md) es mantenen al tancament mensual.
- **CONFIRMAT · automatització (2026-12-13).** Es permet l’emissió automàtica i hi ha avisos per a persones i
  agents. Enviar automàticament el PDF al client requereix que una persona ho autoritzi per a aquell contracte.
  L’emissió per si sola no autoritza l’enviament.
- [Factures recurrents en eines comparables](./decisions/01-recurring-invoices-in-practice.md)
  ([recerca](./assets/01-recurring-invoices-in-practice.md)) · sis casos per validar amb el propietari, des del dia
  31 fins a un canvi de preu amb un esborrany ja preparat.

- [Durada del servei i calendari de facturació](./decisions/02-service-periods.md) · Cada N setmanes o mesos, inclosos trimestres, semestres i anys.
- [Alta del contracte i relació amb altres factures](./decisions/03-contract-origin.md) · Alta directa des de Vendes per client i societat, moneda de la societat.
- [Quota, prorrateig i revisió dels extres](./decisions/04-pricing-and-extras.md) · Una quota neta fixa amb l’impost de venda.
- [Pausa, represa, baixa i renovació](./decisions/05-contract-lifecycle.md) · Pausa sense recuperar quotes en reprendre, salt consumeix període, baixa definitiva i renovació explícita abans del final.
- [Autorització de l’emissió i de l’enviament](./decisions/06-approval-and-delivery.md) · Esborrany per defecte.
- [Quotes endarrerides, errors i reintents](./decisions/07-recovery.md) · El retard genera esborranys revisables, fins i tot al canvi d’any.
- [Avisos per a persones i agents](./decisions/08-notifications.md) · Avisos de proximitat, resultat i error a persones i agents comptables actius, per safata pròpia, sense imports ni client.
- [Seguiment de contractes i quotes a Vendes](./decisions/09-sales-workflow.md) · Pestanya pròpia a Vendes, filtre per client i estat, tres quotes en vista prèvia, historial amb accés a la factura i accions per contracte amb versió, iguals per API.

## Not yet specified

Cap decisió oberta. Criteris INICIALS delegats pel propietari el 2026-12-13.

## Out of scope

- Facturar automàticament el consum d’hores o despeses. La quota i els excessos de la bossa continuen a
  [Economia › Tancament](../../specs/month-close.md).
- Cobrar diners automàticament, domiciliar rebuts, connectar amb el banc o afegir una passarel·la de pagament.
- Publicar contractes al portal, signar-los electrònicament o substituir la comptabilitat formal.
