Scores: UI 9.0 · UX 8.6 · Claredat 8.4 · Llegibilitat 8.7 · Global 8.7

Mesurat a Chromium (1440, 1280, 1200, 1100, 1024 i 390, clar i fosc, `win=2` i `win=-1`). Els cinc defectes de la ronda 4 són fets, i els de l’altre crític també: els mesos no es trepitgen (el pitjor marge és 21 px, a 1024), cap títol d’Equip desborda, la punta de Web a `win=2` és una fletxa de 16×14 (es veu la punta cap a l’esquerra, no un punt), Migració amb barra de 16 px amaga la punta, el telèfon té «Mostra les 4 fetes», la meta de revisió fa 18 px, Campanya de primavera no diu «Sense dates», i eixamplar el calaix de «Més» treu l’`inert`. Els rebutjos del registre es queden: cap rètol flotant, cap botó «Llegenda», la columna de persona és el responsable.

## Mantenir

1. **Barra amb contorn, franja a escala i «N de M fetes» al canal**, a la finestra per defecte. Web: la franja s’atura abans d’Avui. Migració: ratllat carmesí, «Vençut fa 6 dies». La punta només quan tota la feina feta cau abans dels mesos visibles i la barra fa almenys 48 px; si no, ratllat, recompte i peu. Al telèfon, un tros tallat de menys del 8 % no es pinta. El peu «‹ comença el…» no toca el recompte.
2. **Equip: la fila és qui ha d’actuar.** «Per revisar» amb «de Jordi Camps», «sense revisor» a Núria, incidència amb vora, icona i paraula, topall de 3. Al telèfon el venciment és a la seva línia i la pastilla carmesí es llegeix també al segment que no està premut. La vençuda de Laia és la primera de Per fer.
3. **Dates desconegudes, rombe, claudàtor, diàleg i recorregut.** «Sense dates» no és una barra. Una entrega fora dels mesos visibles és la frase. L’inici sense entrega és el claudàtor i «sense entrega · 1 de 3 fetes», sense dibuixar una durada. El diàleg torna el focus, les rutes de mostra obren la fitxa, i la primera targeta del telèfon és a 302 px. Cap `.tip`.

## Defectes (per impacte)

1. **Alt — A Equip, una tasca d’un projecte en espera o en esborrany es llegeix com a feina d’avui, i ocupa les tres places visibles.** A Laia, Per fer mostra «Validació amb la gestoria» (vençuda, projecte actiu) i després «Revisió amb lector de pantalla» i «Informe de millores», totes dues d’Auditoria, que és en espera. L’única marca és «· en espera» al final de la línia del projecte, en el mateix gris de 13 px que el client. «Posada en marxa» (activa, 22 de gen.) queda darrere de «Mostra les 4 per fer». A Sense responsable, la tercera fila visible és «Guió de les entrevistes» de Recerca d’usuaris, que és un esborrany, i no hi ha cap paraula que ho digui. El capçalera «Per fer · 24» compta aquestes tasques igual que les actives (3 en espera i 3 d’esborrany: les dues de Manteniment anual, amagades dins les 6 de Marc, i el guió).

   **Correcció:** a `itemHTML`, si el projecte és `on_hold` o `draft`, un xip amb el mateix pes que «Per revisar» (vora, tinta, no un sufix gris): «En espera» o «Esborrany». A `sortTasks`, primer les incidències de projectes actius, després la resta d’actius, després en espera, després esborranys. Les tres places visibles s’omplen amb feina activa: Laia ha de veure Validació i Posada en marxa abans que cap tasca d’Auditoria. El botó deixa de dir el total que ja es veu: `Mostra'n ${rest} més` («Mostra'n 1 més», «Mostra'n 3 més»). El nom accessible hi afegeix «Projecte en espera» o «Esborrany». El mateix xip i el mateix ordre al telèfon.

2. **Mitjà — A 1200 i a 1280 el venciment baixa sota el títol i Equip perd la columna de dates.** El salt és a `max-width: 1299px`. A 1280 la cel·la fa 371 px, el títol més llarg 254 px, el bloc de data 138 px i el mot més llarg 100 px («Documentació»): en la mateixa fila el títol es queda uns 167 px i cap mot no se surt. A 1200 la cel·la fa 331 px i el títol es queda uns 131 px, encara per sobre de 100 px. A 1100 la cel·la fa 281 px i el títol es quedaria a uns 81 px: aquí sí que el venciment ha d’anar a sota. Amb el salt a 1299, a l’amplada habitual de portàtil cada tasca creix una línia i les dates ja no es recorren en columna.

   **Correcció:** el `flex-wrap` i el `.dcol` a la línia de sota passen de 1299 px a 1199 px. A 1200 i a 1280 el venciment es queda a la dreta, `.tx` amb `min-width: 0` i el títol partint per mots dins la caixa. A 1200 i a 1280, cap `.ct` amb `scrollWidth` més gran que `clientWidth`. Per sota de 1200 es queda com ara.

3. **Mitjà — Per sota de 1280 la pastilla «Avui · 11 de des.» és més ampla que el mes on cau.** Fa 103 px. La columna d’un mes fa uns 99 px a 1200, uns 79 a 1100 i uns 63 a 1024. Queda 2 px sota els noms (no tapa la paraula «gen. 27»), però surt del mes de desembre i penja cap al següent. A 1440 i a 1280, amb els noms llargs, els 103 px caben dins de desembre i es queden.

   **Correcció:** per sota de 1280 el text de `.now-tag` és `11 des.` (dia i mes curt), no «Avui · 11 de des.». Ha de fer menys de 56 px perquè a 1024 càpiga dins la columna de 63 px, centrada a la línia, amb la vora dreta a l’esquerra del rètol del mes següent. A 1280 i a 1440 es queda la forma llarga. El capçalera segueix sent `aria-hidden`.

4. **Baix — Les inicials de l’avatar petit fan 11,5 px.** El terra del text és 12 px. `.avatar.sm` a 12 px.

## Preguntes per al propietari

Cap.
