Scores: UI 8.9 · UX 8.5 · Claredat 8.4 · Llegibilitat 8.8 · Global 8.6

He obert la maqueta a 1440 i a 390, clar i fosc. Cap etiqueta del gràfic en toca una altra ni la línia, i no hi ha scroll horitzontal. He desat dues versions del gener, he tret el permís d'economia, he escrit «48.50», «48,505», «1.500» i «5,800», i he desat «Ho sé» amb «queda a 1080». El rebuig del desplegable segueix sent correcte, i el del nom «revisió 1» al primer pressupost també.

El que vaig marcar a la ronda 3 està fet: «Des de» s'obre al mes en curs i la línia diu què canvia; l'import anomena les hores que preua; el vermell arriba a la vora (hi queda 1 px de la vora); el 80 % de la bossa és només la ratlla; el lector diu «d'una setmana a l'altra» i «tancades» només si hi ha minuts en marxa. El de GPT també: el motiu amb imports no es veu sense permís, «48.50» és 48,50 €/h, i de dues versions del mateix gener només la darrera és «Programada».

## Mantenir

- Una sola pestanya Seguiment, la xifra gran, la barra amb les dues marques i el gràfic amb dues ratlles i color només al tros de línia que les passa. «+ 42 min en marxa» al costat de la xifra, no dins la barra. 31 h + 42 min + 28 h 18 min = 60 h, i el 53 % és el de 31 h 42 min.
- Les tres caselles hores × preu = import, el preu tancat en dues caselles, la bossa en tres fets. «Mantén 48 €/h» és la tria en obrir, i arribar a «Un altre» amb Tab no el tria. Cada mes de la bossa guarda el seu preu.
- «Ho sé» és d'una causa, i la nota no es perd en canviar la data. La píndola de la bossa segueix sent «Va bé»; la paraula «Avís» no torna al comptador del mes. Sense permís no hi ha cap «€» ni el text lliure del motiu. Al mòbil, cap pestanya de la barra porta `aria-current`.

## Defectes (per impacte)

1. **Al gràfic de la bossa, el número és al cap de la columna buida, no de les hores gastades.** L'etiqueta es col·loca a `y(max(disponible, gastat))`. L'agost són 9 h gastades dins d'una columna de 22 h (20 + 2 que venen de juliol): el «9 h» seu a dalt de tot, uns 50 px per sobre del negre. El setembre, «26 h» seu uns 28 px per sobre del negre, al cap d'una columna de 33 h. Al costat, el juliol (18 h de 20 h) té el número enganxat al negre. Es llegeix l'alçada del contorn, no la tinta. L'octubre, que sí que passa del límit, està bé: el «29 h» toca el vermell. **Fix:** el número seu sobre la tinta, `y(gastat) - 6`. El contorn buit es queda sense número. «+2 h» i «en curs» es queden on són.

2. **La segona causa es llegeix amb el nivell de la primera, i el lector enganxa les paraules.** Al cas f la franja és «En risc» per l'entrega. La fila de sota és un avís (la tasca bloquejada) i només diu «També». El text seguit és «TambéTasca «Fotografies de l'equip»…»: no hi ha espai entre l'etiqueta i la frase. Qui mira la franja creu que el bloqueig també és «En risc». **Fix:** l'etiqueta de la fila és el nivell d'aquella causa, «Avís» o «En risc», i hi ha un espai abans de la frase. La insígnia de l'esquerra segueix sent el pitjor. El botó i el «Ho sé…» de cada fila es queden.

3. **«Ho sé» desa un import i el veu tothom.** He desat la nota «queda a 1080»: queda a la fila «Reconegut», sense error. El filtre només mira «€», «euro» i «e/h». «1.080» i «1.743,50», que és com aquesta pantalla escriu els imports, també passen. La nota la veu qui no porta l'economia. **Fix:** es rebutja el mateix que un camp d'import llegiria com a quantitat: un número amb punt de milers o coma decimal (`1.080`, `1.743,50`, `48,50`), a més del que ja es rebutja. «6 h de revisió» es desa. El missatge d'error es queda.

4. **El tros ocre de la barra no se separa de les hores normals.** El sòlid és `rgb(138, 90, 0)` sobre `rgb(52, 47, 43)` en clar (2,2:1) i `rgb(224, 169, 79)` sobre `rgb(237, 230, 217)` en fosc (1,7:1). Al cas b el tram és curt (del 80 % al 85 %); a la bossa, al 81 %, és un filet. La ratlla discontínua i l'etiqueta «32 h avís» es queden. **Fix:** el tram gastat entre el 80 % i el límit porta el mateix ratllat que les hores de més, en el color d'avís i el del paper, no un sòlid. La separació de 2 px es queda. La línia del gràfic, que va sobre el paper, es queda sòlida.

5. **Els 42 minuts són de dues persones.** El temporitzador de dalt és el de Laia Puig, a «Fitxa de producte», 0:42:10. A la llista, «en marxa» és Marc Soler, i la primera sessió també és d'ell, 42 min. Laia no té cap fila oberta. El mateix número explica dues històries. **Fix:** Laia és qui porta «en marxa» (el temporitzador és el seu). Marc es queda a 13 h 30 min, sense la píndola. La primera sessió és de Laia.

6. **Sense permís, dues versions del gener que només han canviat diners diuen el mateix.** Amb permís es distingeixen (950 € a 60 €/h, substituïda; 1.000 € a 65 €/h, programada). Sense permís, totes dues són «20 h al mes», el mateix dia, la mateixa autora. L'única diferència és la paraula «Substituïda». **Fix:** si les hores no canvien, sense permís només es mostra la darrera («Programada · 20 h al mes»). La substituïda es conserva per a qui porta l'economia, amb import, preu i motiu.

## Preguntes per al propietari

Cap.
