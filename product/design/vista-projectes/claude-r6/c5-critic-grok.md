Scores: UI 9.1 · UX 8.9 · Claredat 8.9 · Llegibilitat 9.2 · Global 9.0

Mesurat a Chromium (1440, 1280, 1200, 1100, 1024 i 390, clar i fosc, `win=2` i `?sameday`). Els sis punts de la ronda 5 són fets: xip «En espera» / «Esborrany» i ordre actiu primer (Laia veu Validació i Posada en marxa abans de l’auditoria; el botó diu «Mostra'n 1 més»), el venciment es queda a la dreta a 1200 i a 1280 (25/25, cap títol desborda), «11 des.» per sota de 1280 (47 px, la vora dreta no arriba al mes següent), inicials a 12 px, «Fetes aquesta setmana» al telèfon, la data de la tasca feta coincideix («Feta el 3 de des.») i un projecte d’un sol dia no dona NaN. Els rebutjos anteriors es queden: cap rètol flotant, cap botó «Llegenda», la columna de persona és el responsable, i el total «Per fer · 24» compta també l’espera i l’esborrany (el xip ja els separa). El text secundari passa de 5,5:1 al clar i de 9:1 al fosc.

## Mantenir

1. **Barra amb contorn, franja a escala i «N de M fetes» al canal**, a la finestra per defecte. Web: la franja s’atura abans d’Avui. Migració: ratllat carmesí i «Vençut fa 6 dies». La punta de 16×14 només si la barra visible fa almenys 48 px. «Sense dates», el rombe, el claudàtor d’inici sense entrega i «inici i entrega avui» es queden com són. Cap `.tip`.
2. **Equip: la fila és qui ha d’actuar.** «Per revisar» amb «de Jordi Camps», «sense revisor» a Núria, incidència amb vora, icona i paraula, topall de 3. Al telèfon el venciment és a la seva línia i la pastilla carmesí es llegeix al segment que no està premut.
3. **Diàleg, rutes i telèfon.** El diàleg torna el focus, les rutes de mostra obren la fitxa, eixamplar el calaix de «Més» treu l’`inert`, i la primera targeta és a 302 px. «Mostra les 4 fetes» al desplegable del projecte.

## Defectes (per impacte)

1. **Alt — Al telèfon, una barra tallada de menys del 8 % esborra també el peu, i el projecte vençut es llegeix com si només tingués entrega.** A `win=2` i 390 px, Migració del CRM no té `.pbar`, ni `.mclip`, ni data d’inici. La targeta diu «Gestoria Ribes · entrega 5 de des.» i «Vençut fa 6 dies». El peu que ja està escrit a `projectsPhone` (`‹ del 26 d’oct. al 5 de des.`) no es pinta: `barHTML` amb `noLabel` i `tinyCut` retorna `''`, i `track = !inner ? ''` es menja el peu. A l’escriptori el peu hi és. Pla, Web i App, amb barra, sí que diuen «comença el…».

   **Correcció:** a `projectsPhone`, si `tiny && p.start && p.due`, pintar només el peu, sense barra: `<span class="mclip" aria-hidden="true"><span>‹ del 26 d’oct. al 5 de des.</span></span>`. No passar per `!inner`. El nom accessible ja porta el rang; la targeta l’ha de mostrar. A `win=2` i 390, Migració ha de tenir aquest peu i cap `.pbar`.

2. **Mitjà — «Fetes aquesta setmana» no diu quin dia, ni a l’escriptori ni al telèfon.** El botó de Núria obre «Sessió 2: documents compartits» i «Pla de formació digital». El nom accessible és «Feta el 9 de des.»; el text visible no. El mateix a «Fetes de Núria Vidal» del telèfon: `doneHTML` només pinta el títol i el projecte.

   **Correcció:** a `doneHTML`, la línia `.meta` ha de ser la mateixa data que l’`aria-label`: `Feta el 9 de des. · Pla de formació digital`. Les dues llistes (sota el nom i el desplegable del telèfon) passen per aquí.

3. **Mitjà — Al telèfon, «CSV», «Nou projecte» i «Nova tasca» no tenen nom.** A 390 px, `.ph .acts .btn span { display: none }` treu el text de l’arbre, i les icones són `aria-hidden`. Queden un enllaç i un botó buits (mesurat: nom `""`). «Cerca» sí que porta `aria-label`.

   **Correcció:** `aria-label="CSV"`, `aria-label="Nou projecte"` i `aria-label="Nova tasca"` en aquests tres controls. El `span` es pot continuar amagant.

4. **Baix — Amb `?sameday`, les tasques de Fotos de Nadal vencen després del projecte.** El projecte és «inici i entrega avui» i el desplegable mostra «Llista de plànols» el 14 de des. i «Sessió al celler» el 17. En aquest mode, posa el venciment d’aquestes dues tasques a avui (o sense venciment).

## Preguntes per al propietari

Cap.
