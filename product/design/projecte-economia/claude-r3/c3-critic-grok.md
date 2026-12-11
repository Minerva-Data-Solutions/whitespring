Scores: UI 8.7 · UX 8.2 · Claredat 8.2 · Llegibilitat 8.9 · Global 8.4

He obert la maqueta a 1440 i a 390, clar i fosc, i n'he mesurat les caixes de text del gràfic: cap etiqueta en toca una altra, ni a la barra. He desat «Ho sé» de cada causa al cas f, he obert «Canvia el pressupost» al cas e i «Canvia les condicions» a la bossa. El rebuig del desplegable és correcte: amb una o dues causes, una fila amb el seu verb és el que s'ha d'obrir, i plegar-ho ho amaga. El rebuig de dir «revisió 1» al primer pressupost segueix sent correcte.

## Mantenir

- Una sola pestanya Seguiment, la xifra gran, la barra amb les dues marques i el gràfic amb dues ratlles i color només al tros de línia que les passa. A la bossa, el tram buit és el color de la pista; l'ocre i el vermell només són hores gastades (juliol, octubre, desembre). «+2 h» i «en curs» no toquen el mes.
- Les tres caselles hores × preu = import, el preu tancat en dues caselles, la bossa en tres fets. En obrir «Canvia el pressupost» al cas e, la tria és «Mantén 48 €/h» i l'import segueix a 960 €. Arribar a «Un altre» amb Tab no el tria.
- «Ho sé» és d'una causa. Al cas f, desar el bloqueig deixa l'entrega com a «En risc» amb «Obre les tasques»; desar l'entrega deixa la tasca com a «Avís» amb «Obre la tasca». La nota no es perd en canviar la data. 31 h + 42 min + 28 h 18 min = 60 h.
- Sense permís d'economia no hi ha cap «€» ni «Canvia el pressupost». A Configuració, el manteniment és «(hores de més)». Al mòbil, cap pestanya de la barra porta `aria-current`. «Sense pressupost» és la píndola i el botó.

## Defectes (per impacte)

1. **«Canvia les condicions» desa el gener, i la frase diu que el mes en curs canvia.** En obrir el formulari, «Des de» és «gener de 2027» i les caselles porten el que ja té la bossa (20 h, 900 €, 50 €/h). Sota el motiu: «Els mesos tancats no canvien; les condicions d'ara queden a l'historial.» Desembre no és tancat, així que es llegeix que passa a les xifres noves. No hi ha la línia de diferència que el pressupost per hores sí que té. Qui puja el preu de les hores de més i desa sense mirar el selector programa el gener i deixa l'octubre a 50 €/h i el desembre també. **Fix:** «Des de» s'obre a «desembre de 2026 (el mes en curs)». Sota el selector, una línia que surt del mes triat i dels camps: «Desembre passa a 20 h · 900 €. Els mesos ja tancats no es mouen.» Si es tria gener: «A partir de gener: 20 h · 900 €. Desembre es queda a 20 h · 900 €.» Fora la frase genèrica de sota el motiu.

2. **1.743,50 € és sota «31 h» i no és 31 × 55.** 31 h × 55 €/h = 1.705 €. El 1.743,50 € és el de 31 h 42 min, el mateix que el 53 % i que «Queden 28 h 18 min». La nota «amb els 42 min en marxa» és a la dreta, sota el que queda, no sota l'import. A l'escriptori, l'import queda sol sota el «31 h». **Fix:** la línia diu les hores que està preuant: «1.743,50 € de 3.300 € · 31 h 42 min». El «31 h» gran, el «+ 42 min en marxa» i la nota de sota «Queden» es queden. L'import no canvia de número.

3. **Passat el límit, la barra acaba en pista buida.** Al cas e la barra fa 1.054 px i el vermell s'atura 61 px abans de la vora (a 390, 19 px). Aquest gris és després de les hores ja fetes: es llegeix com a lloc que encara hi cap, al costat de «2 h 30 min de més». **Fix:** l'escala acaba a les hores fetes i el vermell toca la vora. La marca «20 h pressupost» es queda on és el límit, dins la barra.

4. **A la bossa, «19 h 12 min» i «19 h 30 min» es llegeixen com el mateix compte.** El gastat és 19 h 30 min; el tick del 80 % diu 19 h 12 min i prou. Es va treure la paraula «avís» d'aquest tick, i això es queda: el que fa mal és un segon número a 18 minuts del primer. Al projecte per hores, «48 h avís» i «31 h» no es confonen; aquí sí. **Fix:** el tick del 80 % és només la ratlla discontínua, sense xifra i sense «avís». «24 h aquest mes» es queda.

5. **El gràfic setmanal, al lector de pantalla, diu una frase que no és una frase.** L'etiqueta és «Fes servir les fletxes per anar d'un a setmana a l'altre». La barra, quan no hi ha sessió oberta, diu «22 h 30 min tancades de 20 h»: «tancades» no aporta res si no n'hi ha cap d'oberta. **Fix:** «d'una setmana a l'altra» (i «d'un mes a l'altre», que ja és bo, es queda). «Tancades» només si hi ha minuts en marxa.

## Preguntes per al propietari

Cap.
