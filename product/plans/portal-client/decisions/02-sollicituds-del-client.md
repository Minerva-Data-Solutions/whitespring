## Question

Què és una sol·licitud del client i com flueix: tipus (dubte, canvi, incidència…), camps, a quin projecte o al compte, estats (nova, en curs, resolta, descartada) i qui els canvia, com es converteix en tasca interna, què en veuen els altres usuaris del mateix compte, i com conversen client i equip sense barrejar-ho amb els comentaris interns?

## Done means

Model de sol·licitud, estats i transicions, relació amb tasques, visibilitat dins del compte i canal de conversa decidits.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10):
- **Àmbit:** cada sol·licitud pertany a **un projecte** que el client veu al portal; la porta el responsable del projecte.
- **Tipus fixos:** `dubte`, `canvi`, `incidencia` (traduïts a la UI), per filtrar. Sense prioritats ni terminis compromesos.
- **Estats:** `nova` → `en_curs` → `resolta` | `descartada`, i els canvia l'equip. Des d'una sol·licitud l'equip pot crear una o més **tasques enllaçades**, però l'estat de la sol·licitud no canvia sol quan es fan.
- **Visibilitat al client:** tots els usuaris del compte que veuen el projecte en veuen les sol·licituds i la conversa, com els comentaris dels lliurables.

INICIAL (ajustable):
- Camps: títol (fins a 200), descripció en Markdown (fins a 5.000) i tipus. Autor i data queden registrats.
- Conversa: un fil «client» per sol·licitud, visible al portal, i un fil «intern» separat que el client no veu mai, amb el mateix model d'audiències separades dels comentaris de lliurables.
- El client pot respondre mentre la sol·licitud és `nova` o `en_curs`. Una sol·licitud `resolta` o `descartada` queda tancada; si el client hi torna, n'obre una de nova. Descartar demana un motiu visible al client.
- El client veu el tipus, l'estat, la conversa i les dates, però **no** les tasques enllaçades, qui les porta ni cap nota interna.
- L'equip també pot registrar una sol·licitud en nom del client (p. ex. rebuda per telèfon), marcada com a creada per l'equip.
- Si es revoca l'accés o es desactiva el portal, les sol·licituds deixen de ser visibles per al client i es conserven a dins. Els canvis d'estat queden a `audit_events`.
- Tot és operable per API i MCP: el client per `/api/v1/portal/*`, i l'equip i els agents per les rutes internes (llista per projecte i safata general).
