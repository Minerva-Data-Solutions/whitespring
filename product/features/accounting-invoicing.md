# Comptabilitat 1: pressupostos i factures

## Version

**v0.24.0** (número INICIAL; ordre de fases CONFIRMAT pel propietari, 2026-12-01): primera de les quatre versions del
mòdul de comptabilitat, prioritat 1. Va primer perquè és el que substitueix Akaunting per facturar i el que demana el
flux «proposta → pressupost → factura → cobrament».

## Plan

- Mapa: [accounting](../plans/accounting/map.md) · Forge: tiquets locals
- Spec: [specs/accounting-invoicing.md](../specs/accounting-invoicing.md)
- Recerca: [llei andorrana](../plans/accounting/assets/01-requisits-legals-de-factures-i-pressupostos-a-andorra.md) ·
  [PDF](../plans/accounting/assets/02-generacio-de-pdf-al-servidor.md) ·
  [eines comparables](../plans/accounting/assets/04-la-comptabilitat-lleugera-en-eines-comparables.md) ·
  [fitxers per a agents](../plans/accounting/assets/05-fitxers-foto-i-avisos-per-a-agents-i-mobil.md)

## Description

- **De la proposta al pressupost:** des d'un client i el seu projecte plantejat es crea un pressupost amb línies
  (articles del catàleg o text lliure), descomptes i impostos, amb revisions i un pla de facturació per fites.
- **Del pressupost a la factura:** el pressupost acceptat, una fita o un tancament del mes generen un esborrany de
  factura. Emetre-la li dona número de la sèrie, la congela i en desa el PDF; es corregeix amb una rectificativa.
- **Enviar i cobrar:** el PDF (A4, plantilla de la societat amb logotip i dades bancàries) surt per correu o per un
  enllaç signat que caduca; els cobraments, també parcials, es registren i l'estat de cobrament es deriva.
- **Per a tothom que hi pot entrar:** a la UI, per API, per MCP i des de l'assistent, només amb la marca de
  comptabilitat. Un agent prepara esborranys tot sol i proposa el que surt cap al client o toca cobraments.

## Value

El propietari passa un document de proposta a un agent i rep l'enllaç de la factura al telèfon, sense obrir Akaunting ni
tornar a escriure res que Whitespring ja sap (client, proposta, hores, tancament del mes).

## Primary User Stories

1. Com a propietari, configuro la societat andorrana (domicili, identificador fiscal, logotip, IBAN, impost del 4,5 %,
   motiu de no tributació per a clients de fora, sèrie amb el proper número a 400) i ja puc facturar.
2. Com a propietari, des del plantejat «Quadre de comandament» d'Acme creo un pressupost amb tres línies del catàleg,
   un 10 % de descompte i un pla de dues fites (40 % i 60 %), l'envio i, quan l'accepten, guanyo el plantejat.
3. Com a propietari, facturo la primera fita: l'esborrany surt sol, l'emeto i rep el número `F-2026-0400`; envio el
   PDF per correu i, quan paguen la meitat, registro el cobrament i la factura queda «parcial».
4. Com a propietari, dono a un agent un document de proposta: el desa al plantejat, crea l'esborrany de pressupost amb
   les línies que ha llegit i em proposa enviar-lo; jo ho aprovo.
5. Com a comptable convidat (membre amb la marca de comptabilitat), veig totes les factures i els cobraments, i no
   veig el contingut dels projectes.
6. Com a propietari, m'equivoco en una factura emesa: la rectifico amb el motiu i surt una rectificativa de la seva
   sèrie, enllaçada a l'original.

## Requirements

- R1 Marca `canManageAccounting`; tot el mòdul la demana al servidor; `canViewFinance` no hi dona accés
  ([permisos](../plans/accounting/decisions/14-permisos-de-comptabilitat.md)).
- R2 Dades fiscals de la societat (domicili, identificador, logotip pujat, peu, dies de venciment, comptes bancaris) i
  del client (domicili, país, identificador, empresa o no, correu de facturació)
  ([fiscalitat](../plans/accounting/decisions/07-fiscalitat-impostos-numeracio-i-llengua.md)).
- R3 Impostos, motius de no tributació i sèries per societat, configurables; cap valor d'un país al codi ni al seed
  ([fiscalitat](../plans/accounting/decisions/07-fiscalitat-impostos-numeracio-i-llengua.md)).
- R4 Catàleg d'articles ([factura](../plans/accounting/decisions/09-factura-cobraments-pdf-i-enviament.md)).
- R5 Línies amb quantitat, unitat, preu, descompte i un impost (o «sense impost» amb motiu), descompte global i totals
  calculats pel servidor en decimal exacte ([factura](../plans/accounting/decisions/09-factura-cobraments-pdf-i-enviament.md)).
- R6 Pressupost: esborrany → enviat → acceptat o rebutjat, revisions, vincle amb el plantejat i acceptar-lo pot
  guanyar-lo ([pressupost](../plans/accounting/decisions/08-pressupost-proposta-i-facturacio-parcial.md)).
- R7 Pla de facturació per fites i factura des del pressupost (tot, una fita o el que queda), amb facturat i pendent
  ([pressupost](../plans/accounting/decisions/08-pressupost-proposta-i-facturacio-parcial.md)).
- R8 Factura: esborrany → emesa → anul·lada; número en emetre, consecutiu i sense forats també amb concurrència;
  emesa = immutable, amb còpia congelada de les dades fiscals
  ([factura](../plans/accounting/decisions/09-factura-cobraments-pdf-i-enviament.md)).
- R9 Rectificativa enllaçada, amb sèrie pròpia i motiu ([factura](../plans/accounting/decisions/09-factura-cobraments-pdf-i-enviament.md)).
- R10 PDF A4 amb Typst i la plantilla de la societat; el PDF emès es desa amb hash
  ([factura](../plans/accounting/decisions/09-factura-cobraments-pdf-i-enviament.md)).
- R11 Cobraments parcials i estat de cobrament derivat (pendent, parcial, cobrada, vençuda), amb avís de venciment
  ([factura](../plans/accounting/decisions/09-factura-cobraments-pdf-i-enviament.md)).
- R12 Enviar per correu amb el PDF adjunt i enllaç signat que caduca i es pot revocar
  ([factura](../plans/accounting/decisions/09-factura-cobraments-pdf-i-enviament.md)).
- R13 Un tancament del mes tancat genera l'esborrany de factura i queda enllaçat
  ([pressupost](../plans/accounting/decisions/08-pressupost-proposta-i-facturacio-parcial.md)).
- R14 Agents i assistent: esborranys directes; la resta, proposta amb aprovació; «Proposa línies» si hi ha model;
  document de la proposta per enllaç de pujada d'un sol ús ([agents](../plans/accounting/decisions/10-agents-i-ia.md)).
- R15 Compleix A19: pàgines, diàlegs i recorregut, també només amb el teclat.

## Constraints

- No és comptabilitat formal: ni partida doble, ni llibres oficials, ni presentació d'impostos.
- Diners en decimal exacte; desconegut ≠ zero; una moneda per document; cap conversió.
- Res d'Andorra, d'Espanya ni de Minerva al codi ni al seed: tot és configuració.
- El client no veu res al portal. Tot neix privat; enviar és una acció explícita, auditada.
- Res emès s'esborra: només s'anul·la amb una rectificativa.
- Dependència nova: el binari **Typst CLI 0.15.1** (Apache-2.0) a la imatge, mai al bundle. Els tipus de lletra del
  PDF, els de l'app (OFL).

## Dependencies

- Clients i projectes plantejats (v0.10.0), tancament del mes (v0.17.0), propostes amb aprovació (v0.7.0), assistent
  (v0.21.0), fitxers i bústia de sortida (v0.5.0).
