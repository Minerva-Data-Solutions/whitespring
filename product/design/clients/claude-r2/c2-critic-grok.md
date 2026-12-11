Scores: UI 8.5 · UX 7.8 · Claredat 8.0 · Llegibilitat 8.2 · Global 8.1

Revisat `claude-r2.html`, les captures `r2-*.png` i un pas headless (390 i 1440, admin / finances / membre). El rebuig de la ronda 1 és raonable: el clic al cos de la targeta no torna; el nom obre el client correcte (Bodegues Ferrer, Hotel Miramar, Gestoria Ribes). El Kanban d'escriptori ja és la pantalla que es pot treballar. El que impedeix el 9 són mesures, no gust: a 390 «Perdut» queda tallada i la pàgina puja, la llista amaga els dies, i la fitxa encara explica coses que ja es veuen.

## Mantenir

1. **Targeta del Kanban en tres blocs, amb el pas sencer.** Nom com a enllaç, «Completa» només si el pas és endarrerit o d'avui, «Planifica'n un» al buit, «10 dies a l'etapa» al peu, cap import ni xip de projectes. Les cinc columnes arrenguen les targetes a la mateixa alçada. El membre no veu euros.
2. **Fitxa resolta per l'id, i Facturació que no suma dues vegades.** Capçalera amb Responsable i Contacte etiquetats. Activitat plegada al darrer registre. «Per vèncer» 120 € i «Vençut» 5.550 € separats. Finances veu la pestanya en lectura; el membre no la veu i el pla li queda en %.
3. **Estat de l'oferta dit un cop, i «Mou a» compartit.** Xip Idea / Enviada / Guanyada. Enviada: «Marca com a guanyada» i «Marca com a perduda…». Guanyada: «Prepara el projecte». Menú amb l'etapa actual («ara»), teclat, i Perdut plegat només a l'escriptori.

## Defectes (per impacte)

1. **Al telèfon, «Perdut» no hi aterra i «Més» no es veu.** Després de moure Taller Mecànic Duran a Perdut i tocar la xip, la columna queda a `left: -109` (se'n mengen 109 px per l'esquerra), `scrollY` és 140 i el títol «Clients» surt a `top: -62`. El salt fa `board.scrollTo({ left: col.offsetLeft - 16 })`: `offsetLeft` no és l'origen del scroll del tauler, i el focus del botó «Mou a» de la targeta moguda fa pujar la pàgina. A la fila de filtres, «Sense proper pas» acaba a x=459 i «Més» (inactius i CSV) a x=467, fora dels 390. La màscara que demanava la ronda 1 s'empassa un botó sencer; per això es corregeix.
   **Canvi:** en saltar d'etapa, desplaça només el tauler: `left = col.getBoundingClientRect().left - board.getBoundingClientRect().left + board.scrollLeft - 16`, després `window.scrollTo(0, 0)`. El focus del botó «Mou a» amb `{ preventScroll: true }`. En acabar, la columna té `left` entre 0 i 24 i `scrollY` és 0. Treu «Més» de `.filters` i deixa'l sempre visible (a la dreta de la capçalera, al costat de «Nou client»). Els filtres, amb `flex-wrap: wrap`, sense màscara: «Sense proper pas» es llegeix sencer.

2. **La llista amaga els dies a l'etapa, que s'han de veure sempre.** A 1440 el panell fa scroll de 27 px: la capçalera «A l'etapa» i les cel·les «10 dies» acaben a x=1434 i el panell a 1408, així que es llegeix «A l'eta» / «10 d». A 390 la graella de dues columnes posa etapa, responsable i dies a la columna dreta, que acaba a x=398–433: del tot fora. Es veu el nom i el pas; no l'etapa, ni qui, ni els dies. El scroll horitzontal del panell (78 px) no s'anuncia.
   **Canvi:** a l'escriptori, treu el `min-width: 240px` de la cel·la del pas i fes que el resum d'ofertes pugui partir línia, fins que `panel.scrollWidth === panel.clientWidth` a 1440 i «10 dies» es llegeixi sencer. Al telèfon, una sola columna per fila, en aquest ordre: nom; botó d'etapa que pot partir («Proposta enviada») seguit de «· 10 dies»; el pas; la persona amb el nom sencer. Sense scroll horitzontal.

3. **La fitxa encara explica, i un parell de xifres menteixen.** L'estat buit diu «Una oferta és el que proposes al client: tria'n el servei i el pla de cobrament ve sol.» (Llibreria La Ploma, Bodegues Ferrer, Estudi Arquitectura Pla). «Cap altre pas: només el de dalt.» explica la capçalera. L'oferta guanyada repeteix l'estat i la plantilla: «Guanyada. Falta preparar el projecte: les fases i el pla de cobrament surten de la plantilla Formació.» La xip ja diu «Guanyada · 11 des.» i «Formació». Un client perdut pinta Potencial → Client actiu, cap marcat com a fet, i al costat «Perdut · 31 dies»: es llegeix com si no hagués entrat al camí. Després de guanyar, la pestanya i la secció segueixen dient «2 ofertes obertes» amb una de guanyada al mig (`activeOffers` hi compta `won` sense projecte).
   **Canvi:** l'estat buit és «Cap oferta oberta.» Si el pas ja és a la capçalera i no n'hi ha més, la frase de «Passos següents» no es pinta; queda «+ Planifica». La nota verda és només «Falta preparar el projecte.» Si l'etapa és Perdut o En pausa, el camí és només aquest graó, amb els dies; no es dibuixen les quatre etapes. El recompte «obertes» és idea + enviada. La guanyada sense projecte suma a part: «1 oberta · 1 per preparar».

4. **El diàleg «Completa» pinta la data en l'ordre del sistema.** El valor és `2026-12-18`, correcte, però a la captura es llegeix `12/18/2026`. En una eina en català, el dia no pot dependre de la llengua del navegador.
   **Canvi:** al costat del camp, text «dv. 18 des.» (el mateix `wday` de la resta), o un text `2026-12-18` si el control natiu no es pot fixar.

## Preguntes per al propietari

Cap.
