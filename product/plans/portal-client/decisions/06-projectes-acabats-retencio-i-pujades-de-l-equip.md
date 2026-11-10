## Question

Tres qüestions que eren boira: què pot fer el client en un projecte acabat (completat o arxivat), què passa amb els fitxers del client quan el projecte s'arxiva, i si la llista estricta de tipus i l'antivirus opcional s'apliquen també a les pujades de l'equip.

## Done means

Comportament del portal en projectes acabats, retenció dels fitxers del client i abast de les mesures de seguretat decidits.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- [Pujades del client](./03-pujades-del-client.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10):
- **Projectes acabats en només lectura.** Els projectes `completed` o `archived` amb el portal activat surten en una secció «Acabats». El client hi pot consultar i baixar, però no aprovar, obrir sol·licituds, respondre-les ni pujar fitxers (409 `project_closed`). Per a feina nova, l'equip obre un projecte.
- **Els fitxers del client es conserven** mentre existeixi el compte del client, i res s'esborra sol. Esborrar serà una acció explícita en una versió futura.
- **Antivirus per a tothom, llista estricta només per al client.** Amb ClamAV activat s'analitzen totes les pujades, també les de l'equip, amb la mateixa política fail-closed. L'equip pot continuar pujant ZIP per lliurar, però ja no Office amb macros (`.docm/.xlsm/.pptm`).

INICIAL:
- Reobrir un projecte (tornar-lo a `active`) torna a activar les funcions del portal; les decisions i sol·licituds anteriors es conserven tal com eren.
- Les sol·licituds obertes d'un projecte que es tanca no canvien soles: l'equip les resol o descarta.
