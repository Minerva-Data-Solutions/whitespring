Scores: UI 9.4 · UX 9.1 · Claredat 9.2 · Llegibilitat 9.4 · Global 9.2

## Mantenir

- A Projectes, el contorn i la franja interior distingeixen termini i feina feta. El projecte d’un dia té una marca pròpia i el detall conserva el recompte. La punta de continuació resol el tall sense afegir cap rètol flotant ni un altre control de llegenda.
- A Equip, la revisió apareix a la fila de qui ha d’actuar. La prioritat dels projectes actius, els distintius «En espera» i «Esborrany» i les dates a la dreta a 1200 px faciliten el repàs de la feina. Al desplegable de Projectes té sentit mantenir la columna del responsable.
- A 390 px, «Fetes aquesta setmana» dona accés directe a la fitxa i deixa la feina oberta visible quan és plegat. A Projectes, el nom accessible de la tasca feta ja anuncia la data de finalització que es veu a la fila.

## Defectes (per impacte)

1. **El botó de creació perd el nom accessible al telèfon.** A 390 px, Chromium anuncia el botó «Nova tasca» simplement com a botó. El text queda amagat amb `display:none` i la icona és decorativa. Mantingues el text de les accions de creació de Tasques i Projectes accessible amb una classe de text només per a lectors de pantalla al punt de tall mòbil.
2. **En obrir una tasca feta es perd la data que explica per què surt aquesta setmana.** Des de «Fetes aquesta setmana», «Sessió 2: documents compartits» obre una fitxa amb «Estat · Feta» i «Venciment · dc., 9 de des.». L’única data visible és la planificada. Afegeix «Feta el» amb la data de finalització a la fitxa compartida pel diàleg i el detall quan hi hagi `doneAt`. Conserva el venciment amb l’etiqueta actual.
3. **«Només incidències» duplica els comptadors dels segments mòbils.** Amb el filtre actiu, a 390 px es llegeix «Per fer 1 ⚠ 1» i «En marxa 2 ⚠ 2». Mostra un únic recompte per segment mentre el filtre sigui actiu i anuncia «Per fer, 1 incidència» o «En marxa, 2 incidències». Conserva els dos recomptes quan el filtre estigui desactivat.
