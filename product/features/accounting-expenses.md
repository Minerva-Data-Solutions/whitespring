# Comptabilitat 2: despeses, proveïdors i recurrents

## Version

**v0.27.0** (CONFIRMAT pel propietari, 2026-12-02): fase 2 de quatre del mòdul de comptabilitat, que és la prioritat 1.
Va just després de la facturació (v0.26.0) perquè en reutilitza la marca, les societats, els impostos, els comptes
bancaris i els enllaços de pujada. La salut dels projectes passa a la v0.28.0.

## Plan

- Mapa: [accounting](../plans/accounting/map.md) · Forge: tiquets locals
- Spec: [specs/accounting-expenses.md](../specs/accounting-expenses.md)
- Recerca: [despeses rebudes a Espanya i Andorra](../plans/accounting/assets/15-despeses-rebudes-a-espanya-i-andorra.md) ·
  [eines comparables](../plans/accounting/assets/04-la-comptabilitat-lleugera-en-eines-comparables.md) ·
  [fitxers per a agents](../plans/accounting/assets/05-fitxers-foto-i-avisos-per-a-agents-i-mobil.md)

## Description

- **Despeses en una sola entitat:** factures de proveïdor, tiquets, subscripcions, desplaçaments i atencions, amb
  categoria, proveïdor, justificant tipificat, una o més línies d'impost, retenció, moneda original i pendent o pagada.
  El servidor calcula la part deduïble segons el justificant i la categoria.
- **Recurrents:** subscripcions, lloguer i assegurances generen a cada renovació una despesa «per confirmar» i avisen
  uns dies abans, també per push.
- **Des d'una foto, sense OCR:** l'agent extern llegeix el tiquet i envia les dades per MCP; el justificant arriba per
  un enllaç de pujada d'un sol ús o directament per API amb un token.
- **Per al gestor:** llibre de factures rebudes i retencions per trimestre, en CSV i JSON, i un període tancat per
  societat que impedeix tocar el que ja s'ha liquidat.

## Value

Les despeses es mantenen al dia des del telèfon i el gestor rep el llibre de rebudes sense refer-lo: una foto a
l'agent i la despesa queda registrada, categoritzada, amb l'impost deduïble ben calculat i, si toca, imputada al
projecte.

## Primary User Stories

1. Com a propietari, envio a l'agent la foto d'un dinar amb un client: crea la despesa (proveïdor, data, base, impost,
   «Atencions a clients», tiquet) per revisar i m'envia l'enllaç per pujar-hi la foto; l'impost no surt com a deduïble.
2. Com a comptable, registro la factura del núvol en USD amb el canvi del dia, la marco pagada amb el compte del banc i
   la imputo a un projecte com a repercutible; el cost directe del projecte apareix sol.
3. Com a propietari, rebo al mòbil l'avís que una subscripció es renova d'aquí a tres dies i, el dia que toca, confirmo
   la despesa que s'ha creat sola amb l'import real.
4. Com a comptable, registro la factura d'un professional espanyol amb IVA i retenció del 15 %: l'import a pagar resta
   la retenció i surt a l'exportació de retencions del trimestre.
5. Com a gestor (via el comptable), baixo el llibre de rebudes del trimestre en CSV i, un cop liquidat, el propietari
   tanca el període i ja no es pot tocar.

## Requirements

- R1 Categories compartides, amb un joc inicial genèric editable i un percentatge deduïble per defecte de l'impost
  ([detall](../plans/accounting/decisions/16-detall-de-la-fase-de-despeses.md), preg. 4 i 12).
- R2 Proveïdors en taula pròpia, amb dades fiscals i categoria per defecte; avís si el NIF ja existeix (preg. 8).
- R3 Despesa amb tipus de justificant, 1..N línies d'impost (base, tipus, quota, règim, % deduïble), inversió del
  subjecte passiu, retenció configurable per societat i totals calculats pel servidor en decimal exacte (preg. 2–6).
- R4 Moneda original amb tipus de canvi i font; imports a la moneda de la societat; sense canvi, «incomplet» (preg. 7).
- R5 Duplicats: mateix proveïdor i número bloquejat; mateixa data i total sense número, avís (preg. 9).
- R6 Pendent o pagada amb data, mètode i compte; venciment opcional i avís de despesa vençuda (preg. 11 i 18).
- R7 Diversos justificants per despesa amb origen; l'original electrònic intacte amb hash; «sense justificant» visible;
  pujada per la UI amb càmera, per enllaç d'un sol ús i per API amb token (preg. 13–14).
- R8 Una despesa amb projecte crea i manté el cost directe, amb el bloqueig del tancament del mes (preg. 15).
- R9 Arxivar, mai esborrar, amb confirmació; arxivar treu el cost directe (preg. 16).
- R10 Despeses recurrents amb periodicitat, despesa «per confirmar» a cada renovació i avís previ (preg. 17).
- R11 Avisos nous amb push per defecte per a tothom amb la marca (preg. 18).
- R12 Llibre de rebudes i retencions per trimestre en CSV i JSON; total anual per categoria (preg. 19 i 21).
- R13 Període tancat per societat (preg. 22).
- R14 Agents amb la marca registren despeses directament, que neixen «per revisar»; l'assistent ho fa per text
  (preg. 10 i 24; [agents](../plans/accounting/decisions/10-agents-i-ia.md)).
- R15 Compleix A19: pàgines, diàlegs i alta ràpida al mòbil, també només amb el teclat (preg. 23).

## Constraints

- Només amb la marca de comptabilitat; els membres no envien tiquets; cap ruta retorna contingut de projectes.
- Sense OCR ni visió a Whitespring; sense consulta automàtica de tipus de canvi; sense presentar models d'impostos.
- Diners en decimal exacte; desconegut ≠ zero; res d'un país al codi ni al seed (tipus, retencions i categories són
  configuració).
- Res s'esborra: despeses, proveïdors i justificants s'arxiven; conservació de 6 anys.
- Una foto és una còpia de treball: la UI no diu que substitueixi el paper.

## Dependencies

- `accounting-invoicing` v0.26.0 (marca, societats, impostos, comptes bancaris, sèries, enllaços de pujada), costos
  directes i tancament del mes (v0.17.0), push (v0.25.0), assistent (v0.21.0).
