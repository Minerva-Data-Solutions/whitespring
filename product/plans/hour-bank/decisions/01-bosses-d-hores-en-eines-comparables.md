## Question

Com resolen les bosses d'hores (retainers) Productive, Harvest, Teamwork, Accelo, Scoro, Kimai i similars: hores i quota per període, sobrants (es perden, passen al següent, amb límit o caducitat), excés (a preu per hora, es descompta del següent), on viu la bossa (projecte, contracte, client), avisos, inici a mig mes, i què en veu el client?

## Done means

Hi ha un asset amb fonts primàries que respon les preguntes i una proposta per a Whitespring que encaixa amb el tancament del mes.

## Type

research

## Status

closed

## Claimed by

Claude (recerca, 2026-11-23)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Recerca feta (2026-11-23): [asset](../assets/01-bosses-d-hores-en-eines-comparables.md). Harvest, Scoro i part d'Accelo:
pàgines no llegibles automàticament, marcades «(fragment)» o UNVERIFIED.

- **On viu:** gairebé sempre al projecte com a pressupost recurrent; Accelo en fa un contracte del client que cobreix
  diversos projectes; Kimai admet pressupost de client.
- **Període:** mes natural; ningú documenta prorrateig (Kimai diu explícitament que no).
- **Sobrants:** Productive, Teamwork i Accelo els arrosseguen amb una casella, sense límit ni caducitat documentats;
  Harvest, Clockify, Toggl i Kimai tornen a zero.
- **Excés:** o es descompta del període següent (Accelo, Teamwork, Productive) o es factura a part a un preu d'excés
  (Accelo); la resta només l'informa.
- **Consum:** temps facturable (Productive, només l'aprovat si hi ha aprovació); cap arrodoniment específic.
- **Avisos:** llindars en %, amb destinataris (Teamwork) o al responsable (Productive); Accelo pot avisar el client.
- **Client:** Productive i Accelo li ensenyen total, consumit i restant, mai les entrades.
- **Proposta INICIAL:** tercer tipus de contracte `hour_bank` al projecte; condicions versionades per mes; sobrants amb
  caducitat configurable i límit opcional; excés a facturar, a descomptar o només informar; quota com a línia nova del
  tancament i excés com a línia d'hores; els mesos s'encadenen (no es tanca M+1 abans de M); sense prorrateig; avisos
  al 80 % i al 100 %; el client, decisió del propietari.

