# Factures recurrents de serveis · sis casos per decidir

Recerca documental del 13 de desembre de 2026. Les preguntes per al propietari de Whitespring queden obertes.

## 1. Manteniment amb termini o indefinit

[Xero](https://central.xero.com/0/article/Add-or-edit-a-repeating-invoice-template) permet deixar la sèrie sense data final o fixar l’última data de generació. El venciment de cada factura es configura a part.

**Cas.** Si el servei acaba el 30 de juny i es factura a mes vençut l’1 de juliol, quina data tanca la sèrie? Com es representa un servei sense data de fi?

## 2. Quota prevista per al dia 31

[Xero](https://central.xero.com/0/article/Add-or-edit-a-repeating-invoice-template) genera la factura l’últim dia del mes quan el dia 31 no existeix.

**Cas.** Després del 31 de gener i el 28 de febrer, la següent factura toca el 28 o el 31 de març?

## 3. Alta a mig mes

Amb la facturació alineada a l’inici de mes, [Odoo 19](https://www.odoo.com/documentation/19.0/applications/sales/subscriptions.html) mostra un exemple d’alta el 15 de juliol. La primera factura cobreix del 15 al 31 amb un import reduït i l’1 d’agost es factura la quota completa.

**Cas.** Per a una alta el dia 15, es factura del 15 al 14 o es prorrateja el primer mes? Si el servei acaba a mig mes, com es calcula l’última quota?

## 4. Pausa durant l’agost

[Zoho Invoice](https://www.zoho.com/in/invoice/help/recurring-invoice/more-with-recurring-invoices.html) permet aturar la generació de factures i reprendre-la amb el mateix perfil. La guia no especifica si es recuperen els períodes omesos.

**Cas.** En reprendre el servei al setembre, s’omet la quota d’agost, es recupera o s’allarga el contracte un mes?

## 5. Canvi de preu amb un esborrany preparat

A [FreeAgent](https://support.freeagent.com/hc/en-gb/articles/360019216819-Edit-a-recurring-invoice-profile-or-an-invoice-in-a-recurring-series), els canvis a les línies de la plantilla afecten les factures que es generen després de desar-los. Els esborranys i les factures ja marcades com a enviades conserven els valors anteriors.

**Cas.** La quota puja de 500 a 550 € l’1 d’abril. Si l’esborrany d’abril ja es va preparar al març per 500 €, qui el revisa i quin import s’hi aplica?

## 6. Preparació, emissió i enviament

[Xero](https://central.xero.com/0/article/Add-or-edit-a-repeating-invoice-template) permet desar un esborrany, aprovar la factura amb enviament manual o aprovar-la i enviar-la automàticament. En aquest últim mode, si la primera factura té data d’avui o anterior, queda aprovada sense enviar.

**Cas.** Si es crea la sèrie el mateix dia que toca facturar, quins passos pot fer sola Whitespring i qui autoritza l’emissió i l’enviament al client?

## Límits

S’han consultat quatre guies oficials, sense provar els productes. L’exemple d’[Odoo](https://www.odoo.com/documentation/19.0/applications/sales/subscriptions.html) tracta subscripcions i no concreta l’arrodoniment ni la baixa anticipada. L’aprovació de [Xero](https://central.xero.com/0/article/Add-or-edit-a-repeating-invoice-template) és un estat del seu flux. La comparació no estableix equivalències fiscals ni determina quan s’assigna un número de factura a Whitespring.
