# Quota, prorrateig i revisió dels extres

## Question

Una quota mensual de 300 € comença el 16 d’abril. Es cobra sencera, es calcula pels dies coberts o se’n fixa
l’import a mà? Què es fa si el servei acaba a mig període?

- Definir les línies fixes, els descomptes i el tractament dels imports parcials amb el
  [càlcul de factures](../../../../server/services/accounting/totals.ts). Concretar què passa amb el preu del
  catàleg, l’impost vigent i la revisió de preu amb data d’efecte si ja hi ha un esborrany.
- Al maig hi ha una intervenció extra de 75 €. Qui l’afegeix, qui la revisa, fins quan i què passa si encara és
  pendent a l’hora d’emetre? Un extra d’un sol període no es pot arrossegar al juny.
- **INICIAL.** Aturar l’emissió d’aquella quota mentre hi hagi un extra pendent de revisió i avisar-ne.
  Si la factura ja s’ha emès, preservar-la i decidir el circuit de correcció.

## Done means

Hi ha exemples amb imports exactes de primera i última quota, canvi de preu i extra acceptat, rebutjat o pendent.
Es pot predir el resultat si coincideixen una revisió i l’execució automàtica.

## Type

grilling

## Status

closed

## Claimed by

Codex · delegació del propietari, 2026-12-13

## Blocked by

- [Durada del servei i calendari de facturació](./02-service-periods.md)

## Forge

- Gitea: tiquet local
- GitHub: tiquet local

## Answer

**INICIAL** · Una quota neta fixa amb l’impost de venda. Prorrata diària a cèntims en períodes parcials (150 € del 16 al 30 d’abril sobre 300 €). El preu nou afecta la següent quota pendent. Extra puntual de 75 € al maig implica esborrany de 375 € a revisar abans d’emetre i al juny tornen els 300 €. Es pot retirar abans o editar l’esborrany. Després, rectificativa ordinària.
