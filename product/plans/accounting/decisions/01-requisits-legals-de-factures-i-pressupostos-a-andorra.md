## Question

Què ha de portar per llei una factura emesa per una societat andorrana (contingut obligatori, NRT, tipus d'IGI, numeració i sèries, factura rectificativa, factura simplificada, terminis de conservació, immutabilitat), què canvia quan el client és d'Espanya, de la UE o d'un tercer país (localització dels serveis, mencions obligatòries), què es demana a un justificant de despesa per ser deduïble i quines obligacions hi ha sobre factura electrònica?

## Done means

Hi ha un asset amb fonts primàries (lleis i reglaments al BOPA, Govern d'Andorra) que respon cada pregunta, marca el que no s'ha pogut verificar i proposa el model mínim d'impostos, numeració i rectificació per a Whitespring.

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

Recerca feta (2026-12-01): [asset](../assets/01-requisits-legals-de-factures-i-pressupostos-a-andorra.md). No és
assessorament legal. `bopa.ad` no es pot llegir de manera automàtica: els textos surten de portaljuridicandorra.ad
(consolidacions sense caràcter oficial) i de la còpia del Decret 296/2024 de la CCIS. Dotze punts UNVERIFIED que ha de
confirmar el gestor (llista al final de l'asset).

- **Norma:** Reglament de facturació, Decret 296/2024. A un client empresa, sempre factura completa (art. 4): número i
  sèrie, data d'emissió, data de l'operació si cau en un altre període, raó social, domicili i NRT (o identificador del
  país) d'emissor i destinatari, descripció, base, tipus, quota, total i, si no porta IGI, el precepte que ho empara.
- **IGI:** 4,5 % general (programari i consultoria), 1 %, 0 %, 2,5 %, 3,5 % i 9,5 %. 0 % (tributa) no és el mateix que
  «sense IGI» (no subjecte, exempt o no localitzat, amb precepte).
- **Numeració:** consecutiva dins de cada sèrie; sèrie pròpia obligatòria per a rectificatives. Emissió abans del dia
  20 del mes següent per a clients empresa.
- **Correcció:** només amb factura rectificativa (factura nova que identifica la rectificada, fins a 3 anys). Una
  factura emesa no s'edita ni s'esborra.
- **Conservació:** 3 anys tributaris, 6 anys per la llei de comptabilitat; a la pràctica, 6.
- **Factura electrònica:** voluntària entre privats; obligatòria només cap al sector públic. Cap obligació de
  programari certificat.
- **Clients empresa de fora d'Andorra:** el servei no es localitza a Andorra (Llei 11/2012, art. 43), sense IGI, citant
  el precepte; el client espanyol autoliquida l'IVA.
- **Llengua i moneda:** factures i pressupostos en català (Llei 6/2024, art. 23.4); qualsevol moneda, comptabilitat en
  EUR. Bilingüe: UNVERIFIED.
- **Pressupostos:** cap contingut fiscal obligatori.
- **Despeses:** l'IGI només es dedueix amb factura completa; vehicles de turisme al 50 %; proveïdors no establerts,
  inversió del subjecte passiu.
- **Amortització:** annex I de la Llei 95/2010 (informàtica 2–5 anys, mobiliari 4–6, transport 5–8; programari màxim
  20 % anual).
- **Proposta INICIAL:** impostos, sèries, motius de no tributació i categories d'actiu com a configuració de la
  instal·lació (res d'Andorra al codi); esborrany sense número → emesa immutable amb número assignat en una transacció
  amb bloqueig per sèrie; còpia congelada de les dades d'emissor i client; rectificar i anul·lar en lloc d'editar; PDF
  emès desat amb hash; llibres registre exportables.
