# Clients i pipeline

## Version

**v0.10.0**: un CRM lleuger dins de Whitespring (canvi d'abast CONFIRMAT pel propietari el 2026-11-16). Ve després de les automatitzacions (v0.9.0) perquè en reaprofita el catàleg d'esdeveniments, el planificador i els avisos.

## Plan

- Mapa: [clients-pipeline](../plans/clients-pipeline/map.md) · Forge: tiquets locals
- Spec: [specs/clients-pipeline.md](../specs/clients-pipeline.md)

## Description

- **Kanban de clients:** tots els clients —els que tenen projecte i els potencials— en sis columnes que descriuen la relació (Potencial, En conversa, Proposta enviada, Client actiu, En pausa, Perdut), amb el responsable comercial, el proper pas i, amb permís d'imports, el valor de les propostes obertes. Es mou arrossegant, amb un menú «Mou…» accessible amb teclat, des de la fitxa o des d'una llista.
- **Fitxa comercial:** origen i web del client, i una línia de temps amb reunions, trucades, notes i correus enganxats (data, assistents de l'equip i del client, text), editable per l'autor i arxivable.
- **Propers passos:** què, qui i quan (hora opcional), amb avís el dia i si vencen; a Avui, a la targeta i en una llista de l'equip; en fer-los, una nota que queda a la línia de temps.
- **Projectes plantejats:** idees i propostes amb hores, data prevista i import estimat (només amb permís d'imports); guanyar-ne un crea el projecte real en esborrany amb el pressupost inicial.
- **Agents i automatitzacions:** els agents hi treballen directament excepte en imports (proposta); cinc esdeveniments nous per a les regles.

## Value

El seguiment comercial deixa de viure en notes soltes i memòria: cada client té l'evolució, el proper pas i les propostes en un sol lloc, al costat dels projectes i les hores reals, i el pas de proposta guanyada a projecte no es torna a escriure.

## Primary User Stories

1. Com a responsable comercial, veig tots els clients per etapa i sé d'un cop d'ull quins no tenen proper pas o el tenen endarrerit.
2. Com a persona de l'equip, després d'una reunió n'apunto el resum, qui hi era i el proper pas amb data, i rebo l'avís el dia.
3. Com a responsable, quan el client accepta una proposta, la marco com a guanyada i el projecte es crea amb el pressupost i les hores estimades.
4. Com a administració, amb permís d'imports, veig el valor obert del pipeline per columna, sense que les propostes sense import comptin com a zero.
5. Com a agent, després d'una conversa registro la trucada i el proper pas, i proposo l'import d'una proposta perquè una persona l'aprovi.

## Requirements

- R1 Etapes, moviment i clients actuals ([02](../plans/clients-pipeline/decisions/02-etapes-i-moviment-al-kanban.md), [01](../plans/clients-pipeline/decisions/01-crm-lleuger-en-eines-comparables.md)).
- R2 Fitxa comercial i activitat ([03](../plans/clients-pipeline/decisions/03-fitxa-i-activitat-del-client.md)).
- R3 Propers passos i avisos ([04](../plans/clients-pipeline/decisions/04-propers-passos-i-avisos.md)).
- R4 Projectes plantejats, conversió i valor ([05](../plans/clients-pipeline/decisions/05-projectes-plantejats-i-valor.md)).
- R5 API, agents, MCP i esdeveniments ([06](../plans/clients-pipeline/decisions/06-api-agents-i-automatitzacions.md)).
- R6 Les vistes noves compleixen A19 (axe, teclat i alternativa al drag-and-drop), i tot és operable per API i MCP.

## Constraints

- Res de la zona comercial surt mai al portal ni a cap usuari de client.
- Imports només amb permís d'imports (API, UI, exportacions); desconegut ≠ zero; mai float.
- Arxivar abans d'esborrar; canvis d'etapa, d'import i d'estat a l'auditoria; concurrència optimista.
- Fora: connectar el correu o el calendari, automatització de vendes, seqüències de correu, previsions, puntuació.

## Dependencies

- Clients i contactes (v0.1), economia i permís d'imports (v0.3), avisos (v0.5), propostes d'agents (v0.7), automatitzacions (v0.9).
