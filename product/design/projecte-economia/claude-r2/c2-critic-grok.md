Scores: UI 8.4 · UX 8.1 · Claredat 7.6 · Llegibilitat 8.5 · Global 8.0

He obert la maqueta a 1440 i a 390, clar i fosc, i n'he mesurat les caixes de text. He recorregut «Ho sé» als casos e, f i g, la vista sense permís d'economia i la bossa. Les etiquetes del gràfic setmanal no se solapen (el defecte 11 de la ronda 1, a 390, està tancat). El rebuig de dir «revisió 1» al primer pressupost és correcte: no revisa res, el motiu obligatori ja hi és, i a l'historial queda com a inicial.

## Mantenir

- Una sola pestanya Seguiment, la xifra gran, la barra amb les dues marques i el gràfic setmanal amb dues ratlles i color només al tros de línia que les passa. A «Web i botiga» (52 %, «Va bé») la línia no es pinta d'ocre. En fosc la barra és tinta clara.
- Les tres caselles hores × preu = import, el preu tancat en dues caselles sense operador, la bossa en tres fets, la diferència en editar i l'historial. «Sense pressupost» és la píndola i «Posa pressupost»; si ja hi ha sessions, el motiu és obligatori.
- «Ho sé» reconeix una causa. Comprovat: al cas f, desar l'entrega deixa la franja de la tasca bloquejada amb «Obre la tasca»; al cas g, desar la sol·licitud deixa «Cap hora des del 24 de nov.» amb «Obre l'última sessió». La nota no es perd en canviar la data. Sense permís d'economia no queda cap «€» ni el botó de canviar el pressupost.
- El tipus de contracte que es tria és el que es desa. El 63 escrit a Configuració és el del botó i el desat. La línia grisa de tarifa només quan la font s'ha mogut. «+ 42 min en marxa» al costat de la xifra, no dins la barra.

## Defectes (per impacte)

1. **La bossa pinta sorra als mesos que no hi han arribat, i el comptador diu «avís» al costat de «Va bé».** La sorra és el tram buit del 80 % al 100 % de cada barra, no les hores que hi han entrat. Mesurat al SVG: agost (9 h de 20 h) té la franja de sorra a dalt, separada del negre per un buit; desembre (19 h 30 min de 24 h, 81 %) també en porta una a dalt. Octubre, l'únic mes passat del límit, tapa la sorra amb el negre i només el «+2 h» és vermell. Cinc mesos semblen avisats. A la capçalera, «Va bé»; al tick, «19 h 12 min avís». El registre diu que la bossa no fa servir aquesta paraula. **Fix:** el tram buit es queda del color de la pista. Ocre només a les hores gastades entre el 80 % i el 100 % (el cap del negre). Vermell només a les hores de més, com l'octubre. Al comptador del mes, «19 h 12 min» i «24 h aquest mes», sense la paraula «avís». La píndola segueix sent «Va bé». «+2 h» i «en curs» toquen el nom del mes (les caixes es trepitgen 1 px): baixa'ls 6 px.

2. **Al 113 % la franja diu que les hores «han arribat» al pressupost.** Cas e: 22 h 30 min de 20 h, l'estat diu «2 h 30 min de més», la franja diu «Les hores han arribat al pressupost.» i el formulari es titula «Hores al pressupost». És la mateixa frase que al 100 %. Els «1.080 € de 960 €» van en gris. Sota el formulari, «Si continua igual, torna a avisar en acabar el termini»: no diu quin dia. (Al 85 % la frase «Torna a avisar abans si arriben al 100 %» sí que és clara; no la toquis.) **Fix:** la franja diu el fet, «2 h 30 min per sobre de les 20 h.» El títol del formulari és «2 h 30 min de més». La línia de sota anomena la data triada: «El 18 de des. torna a sortir si encara passeu de les 20 h.» El mateix per a l'entrega: «El 18 de des. torna a sortir si l'entrega segueix passada i queden tasques.» Quan l'import passat del pressupost, «1.080 € de 960 €» va del color de «2 h 30 min de més», no en gris.

3. **31 h + 42 min i «Queden 29 h» no tanquen.** 31 + 29 = 60, i els 42 min queden fora. La nota «Hores tancades; la sessió en marxa hi entra en aturar-la.» és el manual que ho ha d'explicar. **Fix:** el que queda i el percentatge compten la sessió oberta: «Queden 28 h 18 min» i el percentatge de 31 h 42 min. La xifra gran segueix sent «31 h» amb «+ 42 min en marxa». Esborra la nota. A la fila, «en marxa» sense minuts, com ara.

4. **Frases que expliquen la regla, i un punt de més.** Sota la barra de la bossa: «20 h del mes + 4 h que sobren de novembre, que es gasten primer i caduquen el 31 de des..» — «des.» ja porta punt. A la targeta, «les que sobren valen un mes més» i, a la vista, «un mes tancat no es toca». Al preu tancat, «el que es factura» i «només per al seguiment de les hores». Al tick, «60 h · 3.300 € pressupost» repeteix l'import que ja és a «1.705 € de 3.300 €». **Fix:** una línia sota la barra, «4 h de novembre, fins al 31 de des.» Al formulari de la bossa es pot quedar una sola línia de què fan les hores que sobren; fora de la targeta i de la vista. Les caselles del preu tancat es queden amb l'etiqueta. El tick és «60 h · pressupost», sense euros.

5. **La cua de la franja anomena una cosa que no s'obre.** Al cas f, abans de reconèixer res, el botó és «Obre les tasques» i la frase acaba en «Fotografies de l'equip». No hi afegeixis un segon botó. **Fix:** el nom que ja és a la cua és un enllaç: la tasca, el títol de la sol·licitud, o la data de «des del 24 de nov.». El botó segueix sent el de la causa principal.

6. **A Configuració, la bossa surt com si heretés el preu per hora.** En escriure 63, la llista és «Manteniment web 2026, Campanya de Nadal, Fitxes de vins». El manteniment només fa servir el preu de l'empresa a les hores de més; la quota és 900 €. **Fix:** «Manteniment web 2026 (hores de més)».

7. **Al mòbil, «Més» és la pestanya actual dins d'un projecte.** A l'app, «Més» obre el calaix; el projecte no és una de les cinc destinacions. **Fix:** a Seguiment cap pestanya de la barra porta `aria-current`.

## Preguntes per al propietari

Cap.
