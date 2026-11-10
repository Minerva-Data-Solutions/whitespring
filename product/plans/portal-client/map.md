# Portal de client

## Destination

Brief + spec slim de la **v0.6.0 `portal-client`**, sense decisions obertes: el client pot aprovar o demanar canvis d'una versió de lliurable, obrir sol·licituds a l'equip i aportar fitxers als seus projectes, tot amb els mateixos permisos, auditoria i accés per API/MCP que la resta.

## Notes

- Versió: **v0.6.0** (proposta; abast CONFIRMAT pel propietari, 2026-11-10: aprovacions, sol·licituds i pujades del client).
- CONFIRMAT (2026-11-10): el portal **continua sense hores ni imports** en aquesta versió; els usuaris del client els gestiona **només l'equip** (com ara).
- Base: macro prompt §11.2–11.3 (acceptació per versió amb actor, data i comentari, «no és signatura legal»; sol·licituds independents i aportació de documentació, després del primer llançament).
- Invariants que no es mouen: portal = projeccions explícites; tot neix privat; comentaris interns i de client separats; un UUID no és autorització; arxivar abans d'esborrar.
- Tot el que es construeixi és operable per API i MCP (C17): el client per `/api/v1/portal/*`; l'equip i els agents per les rutes internes.
- Obrir el portal al client pilot continua sent decisió del propietari (us-diari 06), fora d'aquest mapa.
- Forge: com a la v0.5.0, tiquets només locals (Gitea/GitHub TBD).
- Pla, no fer: aquest mapa no produeix codi.

## Decisions so far

- [Aprovació de versions](./decisions/01-aprovacio-de-versions.md) — qualsevol usuari client amb accés; un estat per versió (pendent, aprovada, canvis demanats), reversible mentre és publicada; avís intern, sense tasques automàtiques.
- [Sol·licituds del client](./decisions/02-sollicituds-del-client.md) — per projecte; tipus fixos (dubte, canvi, incidència); estats nova → en curs → resolta/descartada que canvia l'equip; tasques enllaçades sense estat automàtic; visibles per a tot el compte que veu el projecte.
- [Pujades del client](./decisions/03-pujades-del-client.md) — al projecte («Documents del client») i a les sol·licituds; llista estricta, 50 MB, quota d'1 GB per compte, ClamAV opcional fail-closed; neixen pendents de revisió.
- [Seguretat dels fitxers del client](./decisions/04-seguretat-dels-fitxers-del-client.md) ([asset](./assets/04-seguretat-dels-fitxers-del-client.md)) — riscos i opcions: llista blanca estricta + quota + revisió (A), o A + ClamAV opcional en un contenidor separat (B, recomanada); antivirus obligatori descartat.
- [Avisos del portal](./decisions/05-avisos-del-portal.md) — equip: aprovacions, sol·licituds noves, respostes del client i fitxers (agrupats); client: publicacions i respostes de l'equip, amb campaneta al portal i correu desactivable per tipus.
- [Projectes acabats, retenció i pujades de l'equip](./decisions/06-projectes-acabats-retencio-i-pujades-de-l-equip.md) — projectes acabats en només lectura; fitxers del client conservats; l'antivirus opcional analitza totes les pujades i l'equip deixa de poder pujar Office amb macros.

## Not yet specified

<!-- buit: destinació assolida (2026-11-10) -->

## Out of scope

- Hores, informes d'hores i imports al portal (CONFIRMAT 2026-11-10: encara no).
- Usuaris del client que conviden companys (CONFIRMAT 2026-11-10: només l'equip).
- Exportació de dades per al client i contacte de suport (no triats per a la v0.6.0).
- Xat general, CRM, signatura electrònica i factures (fora del MVP).
