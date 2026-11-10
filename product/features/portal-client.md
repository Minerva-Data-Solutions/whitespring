# Portal de client

## Version

**v0.6.0** — el portal deixa de ser només de lectura: el client aprova, demana, conversa i aporta material, amb les mateixes garanties de privacitat i auditoria.

## Plan

- Mapa: [portal-client](../plans/portal-client/map.md) · Forge: tiquets locals
- Spec: [specs/portal-client.md](../specs/portal-client.md)

## Description

Aprovació o petició de canvis per versió de lliurable, sol·licituds del client per projecte amb conversa i tasques enllaçades, pujada de fitxers del client al projecte i a les sol·licituds amb una llista estricta de tipus, quota i antivirus opcional, i avisos per a l'equip i per al client (campaneta al portal i correu desactivable). Els projectes acabats queden en només lectura.

## Value

El client deixa de fer servir el correu per validar, demanar i enviar material: tot queda al projecte, amb actor i data, i l'equip ho veu i ho converteix en feina sense copiar res a mà.

## Primary User Stories

1. Com a client, aprovo una versió d'un lliurable o demano canvis amb un comentari, i puc canviar la decisió mentre la versió és publicada.
2. Com a client, obro una sol·licitud (dubte, canvi o incidència) en un projecte, i parlo amb l'equip fins que la resolen.
3. Com a client, pujo documents al projecte o a una sol·licitud, i sé què hi ha pendent de revisió.
4. Com a responsable d'un projecte, m'assabento de les aprovacions, les sol·licituds, les respostes i els fitxers nous, i creo tasques a partir d'una sol·licitud.
5. Com a client, rebo a la campaneta i per correu les publicacions i les respostes de l'equip, i trio quins correus vull.

## Requirements

- R1 Aprovació de versions ([01](../plans/portal-client/decisions/01-aprovacio-de-versions.md)).
- R2 Sol·licituds del client ([02](../plans/portal-client/decisions/02-sollicituds-del-client.md)).
- R3 Pujades del client segures, amb antivirus opcional ([03](../plans/portal-client/decisions/03-pujades-del-client.md), [04](../plans/portal-client/decisions/04-seguretat-dels-fitxers-del-client.md)).
- R4 Avisos del portal per a l'equip i el client ([05](../plans/portal-client/decisions/05-avisos-del-portal.md)).
- R5 Projectes acabats en només lectura, retenció dels fitxers del client i antivirus també per a l'equip ([06](../plans/portal-client/decisions/06-projectes-acabats-retencio-i-pujades-de-l-equip.md)).
- R6 Les vistes noves compleixen A19 (axe i teclat) i tot és operable per API i MCP.

## Constraints

- Portal = projeccions explícites; el client mai veu tasques, notes internes, hores ni imports.
- Tot neix privat o pendent; arxivar abans d'esborrar; auditoria de decisions, canvis d'estat, pujades i revisions.
- Cap dependència externa obligatòria: ClamAV és opcional i va en un contenidor separat (GPL fora del bundle).
- Els usuaris del client els gestiona només l'equip.

## Dependencies

- v0.5.0 [us-diari](us-diari.md) (avisos, correu, pujades en streaming, suite e2e).
