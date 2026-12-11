Scores: UI 8.6 · UX 7.9 · Claredat 8.2 · Llegibilitat 8.4 · Global 8.2

La finestra per defecte, a l’escriptori, ja es llegeix d’un cop: la franja s’atura abans d’Avui i el recompte és tinta plena. Mesurat a Chromium (1440 i 390, clar i fosc, `win=2` i `win=-1`): el canal aguanta «2 de 7 fetes» (acaba 66 px dins la targeta, també amb «acaba el 12 de febr.»), el peu «‹ comença el…» no trepitja el recompte, i la primera targeta del telèfon és a 302 px. La nota es queda aquí perquè al telèfon una vençuda no es veu i, en moure els mesos, la barra de la Migració fa 9 px amb una franja de 3 px.

Els tres rebutjos del registre són raonables i s’han de quedar: cap rètol «Banda fora de vista» (a l’escriptori el cap de 8 px, el peu amb la data i «4 de 10 fetes» ja ho diuen; Web a `win=2` fa 216 px de barra i 8 px de cap); cap botó «Llegenda» (al telèfon en queda una fila de dues mostres); la columna de persona del desplegable segueix sent el responsable.

## Mantenir

1. **Barra amb contorn, franja a escala i «N de M fetes» enganxat a l’extrem**, a la finestra per defecte. Web: franja 151 px dins una barra de 386, abans de la línia d’avui, recompte a la dreta. Migració: franja, ratllat carmesí fins a avui, «Vençut fa 6 dies» sota el nom. El cap de 8 px quan tota la feina cau abans del mes visible (Web a `win=2`) es queda; no recalcular-lo sobre el tros visible.
2. **Equip: la fila és qui ha d’actuar.** «Textos legals» a Laia amb «Per revisar» i «de Jordi Camps»; «Paleta de colors» a Núria amb «sense revisor»; incidència amb vora carmesí, icona i paraula; topall de 3. Al telèfon el venciment segueix a la seva línia.
3. **Dates desconegudes, rombe amb «sense inici», diàleg i focus.** «Sense dates» no és una barra. La fitxa és un `<dialog>` sense «Comença»; Escape torna a la tasca (`t19` a la mesura). El peu sota la vora tallada («comença el 20 d’oct.», «acaba el 12 de febr.») substitueix el xebró mut.

## Defectes (per impacte)

1. **Alt — Al telèfon, Equip obre «En marxa» i «Per fer» no diu que amaga una vençuda.** A 390 px el segment actiu és «En marxa 10». Laia veu «Textos legals» i «Proves amb usuaris». «Validació amb la gestoria» (vençuda el 5 de desembre, fa 6 dies) és a Per fer i no és a la pantalla. El botó «Per fer 23» és el mateix negre que qualsevol recompte (`rgb(52, 47, 43)`); l’única marca d’incidència és el botó global «Només incidències · 3». A l’escriptori la mateixa tasca és la primera de Laia, amb vora carmesí. Al telèfon l’equip la perd.

   **Correcció:** a `tasksPhone`, cada botó de `.mseg` compta les `ISSUE` d’aquell segment (vençudes o bloquejades, cancel·lades fora, igual que el botó global). Si n’hi ha, al costat del total: la icona d’avís i el nombre en `var(--late)`, també al segment que no està premut. «Per fer» queda «Per fer 23» més «1» en carmesí; «En marxa», «2». `aria-label`: «Per fer, 23 tasques, 1 incidència». El segment per defecte segueix sent En marxa.

2. **Alt — Al telèfon, un tros de barra més curt de 28 px no es llegeix.** A 390 i `win=2` (desembre–abril): Migració fa 9 px de barra i 3 px de franja (el 40 % del tros visible, no el cap de 8 px); Pla, 37 px de barra i 9 de franja. El recompte «4 de 6 fetes» és a la capçalera i el peu diu «comença el 26 d’oct.», i la barra entremig sembla una taca. A l’escriptori el mateix cas aguanta (Migració 16 px, amb el ratllat i el recompte al costat; Web 216 px amb cap de 8). Fotos de Nadal, 11 px al telèfon i sencera dins la finestra, es queda: dura cinc dies.

   **Correcció:** a `barHTML`, quan `opts.noLabel` i la barra està tallada (`clipOf`) i l’amplada visible (`r - l`) és sota el 8 % de la pista, no pintar `.pbar`, `.band` ni `.over`. Al telèfon es queden el recompte de la capçalera, el peu `.mclip` i el senyal («Vençut fa 6 dies»). Si el tros visible és més ample (Web a `win=2`, 115 px, cap de 8 px, 13 px fins a la línia d’avui), es pinta com ara.

3. **Alt — En passar-hi o enfocar, el rètol negre tapa la fila de sobre.** `.tip` es mostra amb `:hover` i `:focus-visible`. A la primera fila (Migració) el rètol comença a y=395 i la capçalera «En marxa» acaba a y=397: la tapa. A Web, el rètol comença a y=583 i la fila anterior acaba a y=590. El text («4 de 6 tasques fetes (67 %) · ha passat el 100 % del termini») ja és l’`aria-label` del botó i la frase del desplegable.

   **Correcció:** treure el `<span class="tip">` de `barHTML` i el CSS de `.tip`. No posar cap altre rètol flotant. L’`aria-label` de `.prow` es queda sencer.

4. **Mitjà — Al desplegable d’escriptori el títol i la revisió comparteixen línia, i a 1100 px la frase es parteix.** «Textos legals de la botiga · Per revisar · revisor: Laia Puig · de Jordi Camps» és una sola línia a 1440 (títol 168 px, meta 284 px). A 1100 px, amb la barra lateral, la meta fa salt de línia a mitja frase (`wraps: true`) i segueix arrencant al costat del títol. Al telèfon el títol ja és un bloc i la frase va a sota: es llegeix.

   **Correcció:** al primer `.c` de `.dl button`, `.ttl` amb `display: block`. La meta («Per revisar · revisor: … · de …», o l’estat curt de la resta) passa a la línia de sota, com `.mtask`. Les paraules no canvien. La columna de l’avatar segueix sent el responsable.

## Preguntes per al propietari

Cap.
