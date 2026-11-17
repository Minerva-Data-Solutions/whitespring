# Clients i pipeline

## Destination

Brief + spec slim de la **v0.10.0 `clients-pipeline`**, sense decisions obertes: una zona amb tots els clients en
kanban (els que tenen projecte i els potencials), amb la fitxa de cada client on queda la seva evolució —reunions,
trucades, notes i correus, propers passos amb data i projectes plantejats— i el pas d'un projecte plantejat guanyat a
projecte real. Tot operable per API i MCP.

## Notes

- Versió: **v0.10.0** (INICIAL: la propera després de la v0.9.0).
- CONFIRMAT pel propietari (2026-11-16):
  - **Abast:** entra un **CRM lleuger** (canvi respecte del macro prompt i d'AGENTS.md, que tenien «CRM» fora del MVP;
    AGENTS.md ja ho diu). Fora: automatització de vendes, correu massiu, previsions.
  - **Targeta del kanban = el client**; els projectes plantejats van dins la fitxa.
  - **Columnes fixes**, ajustables més endavant (conjunt inicial a decidir al tiquet 02).
  - **Seguiment:** reunions i trucades, propers passos amb data, notes i correus enganxats a mà (sense connectar el
    correu) i projectes plantejats.
  - **Qui:** tot l'equip intern la veu i hi escriu; cada client té un **responsable comercial**; els usuaris de client
    (portal) mai.
  - **Imports:** import estimat als projectes plantejats i suma per columna, **només amb permís d'imports**.
  - **Propers passos propis** (què, responsable, data) que surten a Avui i avisen; es poden convertir en tasca.
  - **Guanyat → es converteix en projecte** real en esborrany, amb el client, el nom i (amb permís) l'import com a
    pressupost inicial; el plantejat queda enllaçat.
- Invariants que no canvien: tot passa per `server/services` i `/api/v1`; res de la zona comercial surt mai al portal;
  desconegut ≠ zero (sense import, no compta com a 0 a la suma); arxivar abans d'esborrar; auditoria dels canvis
  d'etapa; accessibilitat: el kanban té alternativa al drag-and-drop (teclat i formulari).
- Base: clients i contactes (v0.1), economia i permisos d'imports (v0.3), avisos (v0.5), automatitzacions (v0.9: els
  canvis d'etapa i els propers passos podran ser disparadors).
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.

## Decisions so far

- [CRM lleuger en eines comparables](./decisions/01-crm-lleuger-en-eines-comparables.md) ([asset](./assets/01-crm-lleuger-en-eines-comparables.md)) — recerca: gairebé totes posen l'oportunitat a la targeta (Whitespring, el client: les etapes descriuen la relació i guanyat/perdut viu als projectes plantejats); proposta de 6 etapes; activitat = tipus, data, text i persones; propers passos amb data, responsable i «sense pas» marcat; valor sense ponderar, per moneda, amb «N sense import»; kanban accessible amb un menú «Mou…» a cada targeta, anunci i focus restituït.
- [Etapes i moviment al kanban](./decisions/02-etapes-i-moviment-al-kanban.md) — 6 etapes fixes (Potencial, En conversa, Proposta enviada, Client actiu, En pausa, Perdut); moure a mà amb arrossegar, menú «Mou…», camp de la fitxa o llista; només guanyar un projecte mou sol a «Client actiu»; Perdut amb motiu d'una llista, En pausa amb data opcional per reprendre; historial a l'auditoria; clients actuals col·locats segons els seus projectes.
- [Fitxa i activitat del client](./decisions/03-fitxa-i-activitat-del-client.md) — fitxa mínima: responsable comercial, origen i web (més camps, més endavant); entrades de reunió, trucada, nota i correu enganxat amb data, assistents (equip i contactes, amb alta ràpida) i text; editables per l'autor i l'admin, s'arxiven en lloc d'esborrar-les; línia de temps amb filtre; adjunts més endavant.
- [Propers passos i avisos](./decisions/04-propers-passos-i-avisos.md) — què, client (i projecte plantejat), responsable (per defecte el comercial), data i hora opcional; avís el dia (08:00 o a l'hora) i l'endemà si encara és obert; a Avui, a la targeta (Endarrerit, Avui, Sense proper pas) i en una llista de l'equip; fet amb nota opcional que queda com a activitat, cancel·lar o convertir en tasca.
- [Projectes plantejats i valor](./decisions/05-projectes-plantejats-i-valor.md) — Idea, Enviada, Guanyada, Perduda (amb motiu); import estimat (només amb permís d'imports), hores estimades i data prevista, sense probabilitat; guanyar-lo crea el projecte en esborrany amb l'import i les hores com a pressupost inicial i mou el client a Client actiu; enviar-lo només suggereix moure el client; suma per moneda a la targeta i a cada columna, amb «N sense import».
- [API, agents i automatitzacions](./decisions/06-api-agents-i-automatitzacions.md) — rutes `/api/v1` al grup `Pipeline` (mai per al portal); els agents ho fan tot directament excepte imports (i guanyar amb import), que són propostes `finance`; grup MCP `Pipeline` opcional; esdeveniments nous: canvi d'etapa, proper pas a punt de vèncer o vençut, canvi d'estat d'un projecte plantejat i activitat registrada, per a regles d'instal·lació.

## Not yet specified

<!-- buit: destinació assolida (2026-11-16). INICIAL: l'importador CSV actual crea clients que entren a «Potencial» (sense importador nou); la vista de calendari dels propers passos és FUTUR. -->

## Out of scope

- Connectar el correu (IMAP, Gmail) o el calendari de reunions: el seguiment s'escriu a mà.
- Automatització de vendes, seqüències de correu, previsió de vendes, puntuació de clients.
- Exposar res de la zona comercial al client.
