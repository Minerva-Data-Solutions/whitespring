## Question

Amb quina peça es genera al servidor (Node LTS, imatge Docker pròpia) el PDF d'un pressupost o d'una factura amb logotip, tipografia pròpia, taula de línies de diverses pàgines, totals i peu legal: una biblioteca JS (pdfmake, PDFKit, pdf-lib, @react-pdf/renderer), un binari a la imatge (Typst, WeasyPrint) o un navegador sense cap (Chromium, Gotenberg)? Llicències, pes, qualitat tipogràfica, fonts incrustades, accessibilitat del PDF (PDF/UA, PDF/A) i camí cap a factura electrònica (Factur-X, UBL).

## Done means

Hi ha un asset amb fonts primàries que compara les opcions (llicència, versió, pes, límits) i recomana una peça per a Whitespring compatible amb la regla de llicències.

## Type

research

## Status

closed

## Claimed by

Claude (recerca, 2026-12-01)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Recerca feta (2026-12-01): [asset](../assets/02-generacio-de-pdf-al-servidor.md). No s'ha instal·lat ni executat res:
versions, dates i llicències surten de registres, repositoris i documentació oficial. Rendiment, mides, sortida
idèntica byte a byte, validesa PDF/A i PDF/UA amb veraPDF i el binari musl a la imatge actual, UNVERIFIED.

- **Recomanació: Typst CLI 0.15.1** (Apache-2.0), binari amb versió fixada a la imatge i cridat com a subprocés (el
  patró de Codex). PDF etiquetat per defecte, PDF/UA-1 i PDF/A-3, `pdf.attach` per a un XML futur (Factur-X), DM Sans
  variable, capçalera de taula repetida a cada pàgina i accés a fitxers limitat a `--root`.
- **Segona opció: pdfmake 0.3.15** (MIT, JS pur). La més simple d'operar, però no fa PDF etiquetat i permet accés a
  URL i a fitxers locals per defecte.
- **PENDENT del propietari:** Typst seria un binari obligatori per a una funció central (Codex és opcional); el binari
  oficial incrusta un tipus de lletra (NewCM10-Regular) sota GPL-3.0-or-later amb excepcions de tipus de lletra i de
  distribució; pdfmake arrossega `sax`, amb llicència BlueOak-1.0.0, fora de la llista admesa.
