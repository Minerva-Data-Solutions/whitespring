Scores: UI 8.6 · UX 8.2 · Claredat 8.4 · Llegibilitat 8.7 · Global 8.3

El dia normal a 1440 ja és la pàgina: dues columnes de 559 px, les dues vençudes, les 3 d’avui i «Demà» sencers, sense cap fila tallada en repòs. El que falta per a 9 són tres coses mesurades, no de gust. La roda deixa una fila a mitges. A 1024 amb el menú, el matí carregat ensenya 2 d’avui de 5 perquè cada fila hereta l’alçada de la més alta. A 1180 carregat, la columna de passos amaga l’últim pas per 5 px i deixa 89 px en blanc.

Ho he mesurat a la maqueta (fosc i clar, 390 / 1024 / 1180 / 1440, `?busy=1`, moviment reduït, punter tàctil), no només a les captures.

Rebutjos que s’aguanten, no els reobris: el sostre de 600 px, la reserva del títol del primer dia vinent i una fila, les dues zones separades (vençudes i avui), «Encara no» / «Marca com a fet», «1 / 3» i «3 de 4». A 1440 carregat les 5 d’avui es veuen; el «1 tasca d’avui més» de 1180 també s’aguanta (les 5 naturals sumen 291 px i no caben al costat d’una vençuda i de «Demà» dins de 600). El sostre del mòbil també: a 390×844 carregat, Tasques fa 708 px i el peu acaba a y 779, la barra de pestanyes a 780.

## Mantenir

- L’ordre, les dues columnes de la mateixa alçada, i 559 px al dia normal de 1440 (vençudes 2/2, avui 3/3, «Demà» amb dues files, «10 tasques més avall»). Al mòbil normal el sostre és 708 px. No el facis créixer.
- La fila, el projecte sencer (cap `scrollWidth` per sobre del requadre a les vistes mesurades) i la casella: 20 px a escriptori amb el cop a −3 px, 24 px al mòbil i, amb punter tàctil, `::before` a −10 px. «N més» i «Programa» arriben a 44 px.
- El contrast, mesurat una altra vegada: vençut 6,52:1 fosc i 6,19:1 clar; títol 12,9:1; text mut 8,02:1 fosc i 5,89:1 clar; «En curs» 9,4:1 i «Preparada» 9,8:1 sobre la pastilla. L’escala dels gràfics, «fins al dj. 24 des.», «Completa…», «Marca com a fet», «Encara no», «1 / 3» i «3 de 4».
- El que ara sí que respon, i no s’ha de tornar a trencar: Tab i Maj+Tab a 1440 carregat (80 parades, cap fila no sencera); «N més» de les vençudes i de les setmanes vinents, cada pas amb la fila enfocada sencera i cap altra fila visible a mitges; Esc i «Cancel·la» no completen el pas (6 botons abans, 6 després; un cop fet, 5 i 5); l’estat es queda a «En curs» després de marcar una altra tasca; el menú «…» obre Edita / Converteix en tasca / Cancel·la el pas, les fletxes mouen el focus i Esc torna al botó. Les zones buides fan 196 px, iguals, i no són tabulador.

## Defectes (per impacte)

1. **A 1024 amb el menú, el matí carregat ensenya 2 tasques d’avui de 5 perquè totes les files fan l’alçada de la més alta.** La columna fa 336 px, la fila és la de mòbil i `capTo` posa `min-height: 90px` a totes. Les alçades naturals d’avui són 72, 90, 73, 73 i 73. Les tres primeres sumen 235 px; ara dues files inflades n’ocupen 180, i el botó diu «3 tasques d’avui més». Els 55 px que sobren caben a la zona de sota: ara hi ensenya dues files (154 px) i amb 99 px encara hi cap el títol de «Demà» i una fila. No passis de 600 ni treguis aquesta reserva. **Correcció:** no igualis el grup a l’alçada màxima. A cada zona, encadena les files per l’alçada real fins a omplir l’espai, i en desplaçar torna a calcular amb `fitH` sobre aquestes alçades. A 1024×800 amb `?busy=1` han de quedar 3 d’avui, una vençuda i «Demà». El mateix criteri a la resta d’amplades: una fila curta no hereta la veïna alta.

2. **La roda deixa una fila tallada, i el tros es pot clicar.** «N més» i el tabulador ja no ho fan; el desplaçament lliure sí. A 1440 fosc, una volta de 70 px sobre les setmanes vinents i 400 ms després: `scrollTop` 70, la zona creix a 139 px, i «Tancar les hores de novembre» es veu 37 px de 54 per sota del dia enganxat. El punt del mig d’aquest tros cau sobre l’enllaç del projecte; el títol i la casella queden a dalt. `settle` només canvia l’alçada (`fitH`), no el `scrollTop`, així que la vora de dalt travessa la fila i la de baix s’allarga fins a una fila sencera. **Correcció:** en `scrollend` (i al temporitzador de 160 ms), si la primera fila per sota del títol enganxat no hi és sencera, posa `scrollTop` al seu `offsetTop` menys l’alçada del títol, el mínim que la deixa sencera, i aleshores aplica `fitH`. Cap fila visible entre 0 i 100 %. El que quedi sota la vora de baix segueix comptant a «N més».

3. **A 1180 carregat, la columna de passos deixa 89 px en blanc i amaga l’últim pas per 5 px.** Les dues targetes fan 600 px. A passos, la zona de les setmanes té `room` 333 i alçada 244. Les seccions fan 78, 89, 78 i 93 px; «Trucar per tancar el pressupost de 2027» comença a 245 i acaba a 338. `fitH` llença la secció sencera. Entre la vora discontínua i el peu queden 89 px de targeta buida, amb «1 pas més avall». **Correcció:** si `contentEnd − room` és de 8 px o menys, ensenya la secció sencera i treu aquests píxels del peu (ara 6+8) o del `padding` de la secció. Si després d’això encara sobra espai, l’alçada de la zona és `room`, no `fitH`: els píxels sobrers queden dins la zona, i la vora discontínua toca el peu. Cap forat de més de 16 px entre la llista i el peu mentre hi hagi una secció amagada.

4. **«+1» de «Tancar tres clients nous» no fa res.** El clic deixa el progrés a «1 / 3». És l’únic control d’aquesta fila i els altres ja es poden provar. **Correcció:** suma 1 al registre de mostra, actualitza la barra i el «1 / 3», i anuncia-ho al lector. A 3 de 3, el botó es desactiva.

## Preguntes per al propietari

Cap.
