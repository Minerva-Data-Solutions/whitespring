## Question

Quins avisos nous calen i per quin canal: l'equip quan el client aprova, demana canvis, obre una sol·licitud o puja un fitxer; el client quan l'equip respon o canvia l'estat d'una sol·licitud; i si el client pot triar què rep per correu?

## Done means

Esdeveniments, destinataris, canal (safata/correu) i preferències decidits, coherents amb els avisos de la v0.5.0.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- [Aprovació de versions](./01-aprovacio-de-versions.md)
- [Sol·licituds del client](./02-sollicituds-del-client.md)
- [Pujades del client](./03-pujades-del-client.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10):
- **Equip** (campaneta i correu desactivable per persona i tipus, com a la v0.5.0):
  - El client aprova o demana canvis d'una versió: avisa el responsable del projecte i qui la va publicar.
  - Sol·licitud nova: avisa el responsable del projecte.
  - Resposta del client a una sol·licitud: avisa el responsable i les persones de l'equip que hi han respost.
  - Fitxer pujat pel client: avisa el responsable, amb un avís agrupat per tanda en lloc d'un per fitxer.
- **Client** (correu): les publicacions de la v0.5.0 (actualització i versió nova) i la **resposta de l'equip** a una sol·licitud. Els canvis d'estat i la revisió de fitxers no envien correu.
- **Safata al portal:** campaneta amb els mateixos avisos que el correu del client; és útil també quan no hi ha SMTP.
- **Preferències del client per tipus:** pot desactivar cada tipus de correu al portal (publicació d'actualitzacions, versions noves, respostes); la safata els mostra sempre.

INICIAL (ajustable):
- **Qui rep cada avís del client:**
  - Les publicacions arriben a tots els usuaris que veuen el projecte, com ara.
  - Les respostes de l'equip arriben a qui va obrir la sol·licitud i als usuaris client que hi han respost, no a tot el compte.
- Resoldre o descartar una sol·licitud amb un missatge compta com a resposta i, per tant, avisa. Sense missatge no envia res.
- Tanda de fitxers: les pujades del mateix usuari al mateix projecte en 10 minuts formen un sol avís («3 fitxers nous a <projecte>»).
- Com a la v0.5.0, l'avís i el correu només porten el nom del recurs (projecte, lliurable, títol de la sol·licitud), mai el text d'una resposta ni d'un comentari; i només s'avisa qui pot veure el recurs en aquell moment.
- Correus del client en català i amb la marca de la instal·lació, amb un enllaç a les preferències del portal.
- Operable per API i MCP: la safata i les preferències del client a `/api/v1/portal/*`; els tipus nous de l'equip, a les rutes de la v0.5.0.
