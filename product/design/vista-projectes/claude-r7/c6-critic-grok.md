Scores: UI 9.4 · UX 9.4 · Claredat 9.3 · Llegibilitat 9.4 · Global 9.3

Mesurat a Chromium (1440, 1280, 1200, 1199, 1024 i 390, clar i fosc, `win=2`, `win=4` i `?sameday`). Els retocs de la ronda 6 són fets i no hi ha regressió del que s’havia de mantenir.

- Al telèfon, `win=2`, Migració del CRM no té `.pbar` i el peu diu «‹ del 26 d’oct. al 5 de des.» (el nom accessible porta el mateix rang). A `win=4`, App de reserves fa el mateix amb «‹ del 9 de nov. al 12 de febr.». Cap barra visible de menys del 8 % que estigui tallada.
- «Fetes aquesta setmana» (escriptori i telèfon, la mateixa llista) diu «Feta el 9 de des. · Pla de formació digital», igual que el nom accessible. La fitxa (diàleg, full i pàgina) afegeix «Feta el» i conserva «Venciment»: a la sessió del 9 coincideixen; a «Textos de les categories» es llegeix «Feta el dj., 3 de des.» i «Venciment dv., 4 de des.».
- A 390 px, l’enllaç es diu «CSV» i els botons «Nou projecte» i «Nova tasca» (cap nom buit). El text està amagat a la vista, no amb `display:none`.
- Amb «Només incidències», els segments són «Per fer» + pastilla ⚠1 i «En marxa» + pastilla ⚠2. El nom accessible és «Per fer, 1 incidència» i «En marxa, 2 incidències», una sola vegada. Sense el filtre, «Per fer, 24 tasques, 1 incidència».
- Amb `?sameday`, «Llista de plànols» i «Sessió al celler» vencen l’11 de des., el mateix dia que el projecte. Cap NaN. Contrast del text secundari mesurat a ~12:1 (clar i fosc). «Per revisar de Jordi Camps» segueix en una sola línia a 1200, 1199, 1024 i 390. Cap `.tip`.

## Mantenir

1. **Barra amb contorn, franja a escala i «N de M fetes» al canal.** El peu del telèfon quan el tros tallat no es pinta. La punta de 16×14 només si la barra visible fa almenys 48 px. «Sense dates», el rombe, el claudàtor d’inici sense entrega i «inici i entrega avui». Cap rètol flotant.
2. **Equip: la fila és qui ha d’actuar.** Xips «En espera» / «Esborrany», actiu primer, «Mostra'n 1 més», venciment a la dreta de 1200 a 1280, «11 des.» per sota de 1280. «Feta el …» a la llista de la setmana i «Feta el» a la fitxa, amb el venciment al seu lloc.
3. **Diàleg, rutes i telèfon.** El focus torna, les rutes de mostra obren la fitxa, el calaix no deixa l’`inert` en eixamplar, la primera targeta és a 302 px. Els tres botons d’icona del telèfon conserven el nom.

## Defectes (per impacte)

1. **Baix — Amb «Només incidències», la línia de la persona encara parla com si fos tota la cua.** A 390 px el segment ja està bé («Per fer» i la pastilla ⚠1, anunciat «Per fer, 1 incidència»). Just a sota, Laia diu «1 per fer · 0 en marxa». El «1» és el recompte filtrat, però les paraules són les de la cua sencera, i el «0» no diu que és cap incidència. És el mateix `tasksPhone` que acaba de canviar els segments.

   **Correcció:** dins `tasksPhone`, quan `S.issues`, el `<small>` ha de fer servir `inc()`: «1 incidència per fer · cap en marxa» (o, si el costat és zero, ometre’l). Sense el filtre, deixar «4 per fer · 2 en marxa».

2. **Baix — La data nova de «Fetes aquesta setmana» es parteix a mitja frase a la columna de la persona.** El meta és una sola cadena, `display:block`, dins d’uns 150 px (1440, alçada 36) i uns 110 px (1024 i 1280, alçada 55). «Feta el 9 de des. · Pla de formació digital» baixa a dues i tres línies i talla «des.» del dia. Al telèfon, amb l’amplada de la targeta, no passa.

   **Correcció:** a `doneHTML`, dues línies de bloc, mai una frase que pugui partir-se: `<span class="num" style="display:block">Feta el 9 de des.</span>` i a sota el nom del projecte. El `aria-label` es queda com està.

3. **Baix — La capçalera visible de la proposta encara diu «ronda 5».** L’`<h1>` de `.proposal` no s’ha mogut amb el fitxer. Canviar-lo a «ronda 7». No es veu amb `?shot`.

## Preguntes per al propietari

Cap.
