## Question

Com es registren les despeses, els proveïdors i les subscripcions, qui ho fa, com s'enllacen amb els projectes i com avisen?

## Done means

La despesa és una sola entitat amb categories, justificant i impost suportat, i les subscripcions i els avisos tenen forma.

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

Respostes del propietari (xat, 2026-12-01), preguntes 23–28.

- **Una sola entitat `expenses`** (CONFIRMAT): factures de proveïdor, subscripcions i «gastos» (benzina, peatges,
  dinars) són despeses amb categoria diferent. Camps: data, proveïdor opcional, categoria, descripció, societat, tipus
  de justificant (factura completa, simplificada, tiquet, cap), número del document, base, impost (només si consta
  separat), total, moneda, pendent o pagada amb data, mètode i compte, projecte opcional, comprovant opcional.
- **Salaris** (CONFIRMAT que s'han de tenir en compte): les nòmines (fase 4) surten als totals de despesa com una
  categoria més, però es desen a part amb el seu permís. Qui no té el permís de nòmines veu els totals sense nòmines,
  amb l'avís que no hi són.
- **Qui en registra** (CONFIRMAT): només qui té la marca de comptabilitat (el propietari i el comptable). Els membres
  no envien tiquets.
- **Projectes** (CONFIRMAT): una despesa amb projecte crea i manté el cost directe que ja existeix (`direct_costs`),
  amb la marca «repercutible». No s'entra dos cops; el bloqueig del tancament del mes hi aplica.
- **Impost suportat** (CONFIRMAT): base i impost desglossats i tipus de justificant. La part deduïble la calcula el
  servidor amb el percentatge de la categoria (configurable); si falta informació, «incomplet», no zero.
- **Categories:** un joc inicial genèric i editable (afegir, reanomenar, arxivar), amb grup i percentatge deduïble per
  defecte. El servidor proposa la categoria del proveïdor (la per defecte o l'última); l'agent pot enviar-ne una.
- **Proveïdors:** nom, raó social, identificador fiscal, país, adreça, contacte, categoria per defecte.
- **Subscripcions** (CONFIRMAT): proveïdor, concepte, categoria, import, periodicitat, propera renovació i dies
  d'avís (3, INICIAL). A cada renovació el planificador crea una despesa «per confirmar» i avança la data.
- **Push real** (CONFIRMAT): PWA amb service worker i Web Push, a més dels avisos dins l'app i per correu. `web-push`
  és MPL-2.0, fora de la llista: es fa amb **codi propi** sobre `node:crypto` (RFC 8291 i 8292) o amb una biblioteca
  MIT/ISC si passa la revisió. A l'iPhone cal afegir l'app a la pantalla d'inici.
