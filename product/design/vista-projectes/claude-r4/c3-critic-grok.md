Scores: UI 8.7 · UX 8.4 · Claredat 8.3 · Llegibilitat 8.0 · Global 8.3

A 1440 la finestra per defecte es llegeix, i els quatre defectes de la ronda 3 són fets: la pastilla d’incidència al segment del telèfon (també el que no està premut), el tros de barra sota el 8 % que ja no es pinta, el rètol flotant fora, i el títol del desplegable en dues línies (a 1100 «Per revisar · revisor: Laia Puig · de Jordi Camps» no es parteix). Els de l’altre crític també: les rutes de mostra tornen el focus, el rombe fora de la finestra és una frase, i el `role="status"` no es recrea. Mesurat a Chromium (1440, 1280, 1200, 1100, 1024 i 390).

Els rebutjos del registre es queden. Cap rètol «Banda fora de vista» a la fila: la frase va al nom accessible i al desplegable. Cap botó «Llegenda». La columna de persona segueix sent el responsable. El que falla ara és l’execució de la punta (fa 8 px d’alt i es llegeix com un punt) i l’eix quan la barra lateral encara és oberta.

## Mantenir

1. **Barra amb contorn, franja a escala i «N de M fetes» al canal**, a la finestra per defecte i a 1440. Web: la franja s’atura abans d’Avui i el recompte és tinta plena. Migració: ratllat carmesí fins a avui i «Vençut fa 6 dies». El peu «‹ comença el…» no toca el recompte (a `win=2` hi ha 3 px de marge vertical). Al telèfon, un tros tallat de menys del 8 % no es pinta: Migració a `win=2` no té `.pbar`, i App de reserves a `win=4` tampoc.
2. **Equip: la fila és qui ha d’actuar.** «Per revisar» amb «de Jordi Camps», «sense revisor» a Núria, incidència amb vora, icona i paraula, topall de 3. Al telèfon el venciment és a la seva línia, i «Per fer 23» porta la pastilla carmesí «1» també sense prémer (`aria-label`: «Per fer, 23 tasques, 1 incidència»). La vençuda de Laia és la primera de Per fer.
3. **Dates desconegudes, rombe, diàleg i recorregut.** «Sense dates» no és una barra. Una entrega fora dels mesos visibles és la frase, no un rombe al 0 %. El diàleg torna el focus a la tasca, «Obre la tasca» i «Obre el projecte» obren la fitxa de mostra, i «Més» obre el calaix. La primera targeta del telèfon és a 302 px. Cap `.tip`.

## Defectes (per impacte)

1. **Alt — Amb la barra lateral oberta, els mesos de l’eix es trepitgen i la pista es queda sense lloc.** A 1440 no es toquen (pista 614 px). A 1280 «octubre 2026» (94 px) entra 1 px dins «novembre» (pista 454). A 1200 octubre i novembre es trepitgen. A 1100 es trepitgen els cinc (pista 274 px): és el que es veu a `r4-drill-1100-light`, «octubre 2026» enganxat a «novembre». A 1024 la pista fa 198 px i «octubre 2026» arriba fins a desembre. El rètol «Avui · 11 de des.» és a la línia de sota i no xoquen; el que no es llegeix són els mesos, que són els que alineen les barres. `--left` és 320 px fixos, i per sota de 1280 el calendari és la columna estreta.

   **Correcció:** per sota de 1280 px, `.tl { --left: 220px }` i els noms de l’eix en la forma curta que el telèfon ja fa servir (`oct. 26`, `nov.`, `des.`, `gen. 27`, `febr.`, el quart camp de `MONTHS`). El rang llarg es queda al control («oct. 2026 – febr. 2027»). A 1024, 1100 i 1280, el `right` de cada `.month` ha de quedar a l’esquerra del `left` del següent. A 1440 els noms llargs es queden.

2. **Alt — A la mateixa amplada, Equip deixa el títol de la tasca en una columna on no cap.** A 1440 cap títol se surt. A 1100 «Validació amb la gestoria» té una caixa de 53 px (el mot en fa 62, `overflow: visible`) i 57 px d’alt; «Connexió amb l’agenda de la clínica» en fa 48×94. A 1024 la caixa de «Validació» fa 15 px i el text (62 px) cau a sobre la data. La data no cedeix (`.dcol` és `flex: none` i `min-width: 92 px`, i «vençuda 10 de des.» amb la icona és més ample) i el títol segueix al mateix rengle. El salt de línia del venciment només existeix per sota de 760 px.

   **Correcció:** per sota de 1200 px, el mateix partit que al telèfon. `.titem { flex-wrap: wrap }`, `.tx` amb `flex-basis: calc(100% - 26px)`, `.dcol` a la línia de sota (`flex-basis: 100%; margin-left: 26px; min-width: 0; justify-content: flex-start`). A 1024 i a 1100 el títol ha de quedar en una caixa d’almenys 140 px, amb `scrollWidth` igual a `clientWidth`. A 1280, on el pitjor títol encara fa 138 px, no cal canviar-ho.

3. **Alt — La punta de la franja fora de vista és un punt de 12×8, igual que una franja curta de debò.** A `win=2` i 1440, Web té `.band.stub` de 12×8 px amb `clip-path: polygon(5px 0, 100% 0, 100% 100%, 5px 100%, 0 50%)`. La punta fa 5 px sobre un cos de 8 px d’alt: al zoom és un punt, no una fletxa, al costat d’una barra de 216 px i de «4 de 10 fetes». Pla, al mateix finestral, té una franja real (no és stub) de 16×8 i es llegeix igual. Migració encara es menja: `width: min(12px, 0.4 * …%)` la deixa a 7×8. La línia d’avui queda a 28 px del punt; no el tapa. El peu diu quan comença la barra, no que la feina feta és a l’esquerra.

   **Correcció:** `.band.stub` a l’alçada interior de la barra (14 px a l’escriptori, 12 al telèfon) i 16 px d’ample fixes. Fora el `min(12px, 0.4*%)`. La punta mira a l’esquerra i ha de fer almenys 8 px d’alt, perquè no sigui el mateix traç que la franja de 8 px. Si la barra visible fa menys de 48 px (Migració en fa 16), no pintar el stub: queden el ratllat, el recompte i el peu. La franja que sí entra a la finestra (Pla, 16 px dins d’una barra de 69) es queda a escala. Cap frase nova a la fila; «la franja de tasques fetes queda abans dels mesos visibles» es queda al nom accessible i al desplegable.

4. **Mitjà — Al telèfon, el desplegable del projecte no deixa veure les tasques fetes.** A Pla (`open=p3`, 390 px) hi ha 2 botons de tasca i cap `[data-toggle-done]`. Les 3 sessions fetes només surten si s’obre la fitxa. A l’escriptori el botó «Mostra les 3 fetes» hi és.

   **Correcció:** a `projectsPhone`, la mateixa llista `doneLast` i el botó «Mostra les N fetes» / «Amaga les fetes», entre les obertes i «Obre el projecte». `S.showDone` ja val per al projecte obert.

5. **Baix — Al telèfon, la meta d’una revisió parteix el nom del projecte.** «Per revisar de Jordi Camps · Web i botiga en línia» fa 38 px d’alt i «en línia» queda sol. «En curs · Web i botiga en línia» cap en 18 px.

   **Correcció:** al `.proj` d’una revisió, el xip i «de Jordi Camps» a la primera línia i el nom del projecte a sota (`display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis`). Les metas que ja caben en una línia no es parteixen.

## Preguntes per al propietari

Cap.
