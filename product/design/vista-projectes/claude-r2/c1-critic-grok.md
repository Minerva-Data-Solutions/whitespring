Scores: UI 8.4 · UX 7.2 · Claredat 7.0 · Llegibilitat 8.3 · Global 7.3

La finestra per defecte (oct. 2026 – febr. 2027) ja es llegeix: la franja, Avui i «4 de 10 fetes» diuen si el projecte va endarrerit. La nota baixa quan es mou el calendari, quan el desplegable diu una persona i Equip una altra, i al telèfon, on el primer projecte comença a 418 px.

## Mantenir

1. **Barra amb contorn + franja interior + «N de M fetes» just al darrere**, a la finestra per defecte. A «Web i botiga en línia» la franja s’atura abans de la línia d’Avui i el recompte és tinta plena, no gris. No treure la franja de dins la barra ni tornar a una columna de comptador apart.
2. **Equip: la fila és qui ha d’actuar.** «Per revisar · de Jordi Camps» a la fila de Laia, «Per revisar · sense revisor» a la de Núria, «Preparada» escrit a Per fer, incidència amb vora carmesí + icona + paraula, topall de 3 i «Mostra les n…». Al mòbil el venciment ja és una línia pròpia sota el títol: deixar-ho així.
3. **Dates desconegudes.** «Sense dates» i el rombe amb «sense inici» (mai una barra de longitud zero). L’entrega queda sota el nom. El desplegable s’obre a la fila. El focus de la fila és visible i l’`aria-label` ja diu «4 de 10 tasques fetes (40 %); ha passat el 55 % del termini».

## Defectes (per impacte)

1. **Crític — En moure el calendari, la franja de feina feta desapareix i la barra es llegeix buida.** A `win=2` (des. 2026 – abr. 2027), «Web i botiga en línia» i «Migració del CRM» tenen `.pbar` amb `.band` d’amplada 0 i, al costat, «4 de 10 fetes» i «4 de 6 fetes». `barHTML` només pinta la franja si `bandEnd > WIN.from`; el 40 % de la botiga acaba el 27 de novembre, fora de la finestra. El xebró (`.cont.out`) no té cap estil propi: el mateix signe vol dir «el calendari continua» i «la feina feta és a l’esquerra». El text diu 4 de 10; el dibuix diu zero.

   **Correcció:** a `barHTML`, si `pr.done > 0` i `bandEnd <= WIN.from`, pintar igualment `.band.clip-l` enganxada a l’esquerra visible de `.pbar`, de 8 px (un cap, no un percentatge recalculat sobre el tros visible). Si la barra visible és més curta de 20 px, el cap fa com a molt el 40 % d’aquell tros. Mantenir «4 de 10 fetes» on és. No afegir una frase nova. La franja que sí entra a la finestra (Pla de formació, 19 px; App de reserves, 24 px) es queda tal qual.

2. **Alt — El desplegable envia a qui no ha d’actuar, i el lector de pantalla també.** «Material de la sessió 3» és feina d’Aina i la revisa Núria (a Equip surt a la fila de Núria). Al desplegable d’escriptori el text és «En revisió, revisa Núria» i la columna de persona és Aina Roca; l’`aria-label` del botó substitueix el contingut i diu només «En revisió. Aina Roca» — Núria no hi és. Al mòbil (`.mtask`) es llegeix «En revisió · Aina Roca», sense revisor. «Paleta de colors», en revisió i sense revisor, diu «En revisió» i no «sense revisor».

   **Correcció:** a la meta de `.dl button` i de `.mtask`, si l’estat és `in_review`, el text visible i l’`aria-label` són «Per revisar · revisor: Núria Vidal · de Aina Roca», o «Per revisar · sense revisor · de Núria Vidal» si no n’hi ha. La columna d’avatar segueix sent qui va fer la feina. El mateix fraseig al desplegable del telèfon.

3. **Alt — Al mòbil el primer projecte comença a 418 px (objectiu ja fixat: abans de 320).** A 390×844 la pila és: eines 140 px (el selector, a sota la navegació de mesos, a sota la llegenda de 40 px i dues files), eix 45 px, «En marxa» 30 px, targeta a 418. La llegenda repeteix el que cada targeta ja diu (recompte, entrega, «Vençut», grup «En espera»). El rang segueix sent «oct. 2026 – febr. 2027» amb `min-width: 11.5em`, i per això la navegació cau a una segona fila.

   **Correcció:** per sota de 760 px, una sola fila `.seg` + `.winnav`; el rang, «oct. 26 – febr. 27», i treure el `min-width` de `.rng`. La llegenda, una sola fila de 20 px (mostres + dues paraules, sense salt). `main` amb `padding-top: 8px` i `gap: 8px`. L’eix enganxat es queda. La primera `.pcard` ha de quedar a `top` ≤ 320.

4. **Alt — El recompte no té lloc quan la barra arriba al marge dret.** «2 de 7 fetes» d’«App de reserves» acaba a 2 px del final de `.ptrack` (`gap` barra→etiqueta 10 px). El salt a `.plabel.before` només es dispara al 90 % i, quan ho fa, planta el recompte a l’esquerra de la barra, lluny de l’extrem i a sobre del xebró. Un «12 de 14 fetes» o un venciment una setmana més tard es retalla (`.tl` té `overflow: hidden`).

   **Correcció:** reservar un canal de 7.5 rem a la dreta de la pista (`margin-right` de `.track` i el `right` de `.grid-lines` i `.now-line`: `calc(var(--pad) + 7.5rem)`). `.plabel` sempre a `left: calc(min(end, 100%) + 8px)`, dins d’aquest canal, mai amb `.plabel.before`. El recompte segueix enganxat a l’extrem de la barra; no és una columna nova.

5. **Mitjà — Tancar la fitxa de la tasca perd el focus.** Escape (i la creu) fan `render()` i el focus queda a `body`. `S.lastFocus` apunta a un node que el `innerHTML` ja ha destruït.

   **Correcció:** desar l’id de la tasca, tornar a pintar, i enfocar el `[data-task="…"]` visible (`offsetParent`), tant a Escape com a `[data-close]`.

6. **Mitjà — La fitxa sempre ofereix «Comença».** També en una tasca en revisió, bloquejada o ja en curs. Aquesta vista ha d’obrir la tasca, no engegar el temporitzador.

   **Correcció:** treure el botó primari «Comença». Deixar «Obre la tasca».

## Preguntes per al propietari

Cap. El que falta és execució de decisions ja preses (franja dins la barra, revisor a qui li toca, telèfon usable), no un canvi de direcció.
