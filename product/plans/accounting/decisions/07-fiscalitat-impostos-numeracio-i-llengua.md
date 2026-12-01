## Question

Com es modelen les societats emissores, els impostos, la moneda, la numeració i la llengua dels documents perquè serveixi per a Andorra, Espanya i qualsevol altre país?

## Done means

Hi ha un model d'impostos, sèries, moneda i llengua sense res d'un país concret al codi, amb el format de número triat.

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

Respostes del propietari (xat, 2026-12-01), preguntes 4–8, sobre la recerca
[01](./01-requisits-legals-de-factures-i-pressupostos-a-andorra.md).

- **Moltes societats de molts països** (CONFIRMAT): avui dues (Andorra i Espanya). Impostos, motius de no tributació,
  sèries, comptes bancaris i dades del document pengen de la societat emissora (`legal_entities`). **Cap tipus, text
  legal ni dada d'un país al codi ni al seed**: tot és configuració de la instal·lació.
- **Impostos** (CONFIRMAT: clients de tot arreu; l'impost de la societat només s'aplica als clients del seu país):
  - Taula de tipus per societat: nom, percentatge en decimal exacte, vigència, un per defecte.
  - **Un impost per línia.** «0 %» (tributa) és diferent de «sense impost», que exigeix un **motiu de no tributació**
    (codi i text legal configurables per societat).
  - El servidor proposa l'impost de cada línia: client del mateix país que la societat → el tipus per defecte; client
    d'un altre país → «sense impost» amb el motiu per defecte de la societat per a clients de fora. Sempre editable.
  - Retencions i impostos compostos: fora (INICIAL).
- **Moneda** (CONFIRMAT): una per document, per defecte la de la societat. Ara només EUR a la pràctica; el model i
  l'API accepten qualsevol codi ISO, sense conversió ni tipus de canvi. Totals sempre per moneda.
- **Numeració** (CONFIRMAT el model; format INICIAL proposat per Claude):
  - Sèries per societat i tipus de document (factura, rectificativa, pressupost), amb patró i proper número
    configurables. El número s'assigna **en emetre**, consecutiu i sense forats; l'esborrany no en té.
  - Patró amb `{YYYY}`, `{YY}` i `{N:4}`. Per defecte: factures `F-{YYYY}-{N:4}`, rectificatives `R-{YYYY}-{N:4}`,
    pressupostos `P-{YYYY}-{N:4}`. Amb el proper número a 400, la primera factura és **`F-2026-0400`**.
  - El comptador **no es reinicia** en canviar d'any (`F-2027-0412`); el reinici anual és una opció de la sèrie,
    desactivada fins que el gestor ho confirmi (punt UNVERIFIED de la recerca).
  - Una factura emesa és immutable: es corregeix amb una rectificativa.
- **Llengua** (CONFIRMAT): el document surt en la llengua de la instal·lació (català) i pot portar una segona llengua
  al mateix document, segons la del client (`ca`, `es`, `en`). El bilingüe queda pendent de confirmar amb el gestor.
- **Arrodoniment** (INICIAL): cada línia s'arrodoneix al cèntim; l'impost es calcula per tipus sobre la suma de bases
  del document.
- **Dades noves obligatòries per emetre:** de la societat, raó social, domicili i identificador fiscal; del client,
  raó social, domicili, país, identificador fiscal i si és empresa. Sense elles, `409 fiscal_data_missing` amb la
  llista del que falta. En emetre se'n desa una còpia congelada.
