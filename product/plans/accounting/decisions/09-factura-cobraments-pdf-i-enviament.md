## Question

Quins estats té una factura, com es cobren, què porten les línies, com és el PDF i com s'envia?

## Done means

La factura té estats, cobraments, línies, plantilla PDF i enviament decidits, amb la biblioteca de PDF triada.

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

Respostes del propietari (xat, 2026-12-01), preguntes 14–19 i 36, sobre les recerques
[02](./02-generacio-de-pdf-al-servidor.md) i [04](./04-la-comptabilitat-lleugera-en-eines-comparables.md).

- **Dos eixos** (CONFIRMAT):
  - estat del document: esborrany → emesa → anul·lada (amb una rectificativa pel total);
  - estat de cobrament, derivat pel servidor dels cobraments i del venciment: pendent, parcial, cobrada, vençuda.
  «Enviada» és una data, no un estat.
- **Cobraments** (CONFIRMAT): registres amb data, import, mètode i compte bancari; n'hi pot haver diversos (pagament
  fraccionat). Cobrar més del pendent es rebutja (`409 overpaid`, INICIAL: sense crèdit de client).
- **Condicions** (CONFIRMAT): dies de venciment per defecte a la societat (30, INICIAL) i opcionals al client; la
  factura en desa la data. Diversos comptes bancaris per societat (titular, banc, IBAN, BIC) i es tria quin surt a
  cada factura. Mètodes: transferència, targeta, efectiu, domiciliació, altres.
- **Línies** (CONFIRMAT): article del catàleg o text lliure; quantitat, unitat seleccionable (hora, dia, mes, unitat),
  preu, **descompte per línia** i impost. **Descompte global** al document, en percentatge o import, abans d'impostos.
- **Catàleg d'articles:** nom, descripció, unitat, preu i actiu. Sense impost propi: l'impost surt de la societat i
  del país del client (INICIAL).
- **Rectificativa:** factura nova de la sèrie de rectificatives, enllaçada a l'original, amb imports per diferència i
  motiu obligatori. «Anul·la» en fa una pel total.
- **PDF** (CONFIRMAT): A4, una plantilla configurable per societat (logotip pujat, color, peu legal, notes, dades
  bancàries, segona llengua), sense editor de plantilles. **Typst CLI 0.15.1** com a binari a la imatge, cridat com a
  subprocés amb les dades en JSON. L'esborrany es genera en demanar-lo, amb la marca «Esborrany»; el PDF emès es desa
  amb el seu hash i és el que sempre es torna a baixar. Sense el binari, `503 pdf_unavailable` i la UI ho explica.
- **Enviament** (CONFIRMAT):
  - correu amb el PDF adjunt des de Whitespring (la bústia de sortida passa a portar una referència a un fitxer); sense
    SMTP, la UI ho diu i ofereix baixar-lo;
  - **enllaç signat** que caduca (7 dies, INICIAL), revocable, que obre el PDF sense sessió. Un agent el pot crear
    **amb confirmació** d'una persona.
- **Factures recurrents:** més endavant.
