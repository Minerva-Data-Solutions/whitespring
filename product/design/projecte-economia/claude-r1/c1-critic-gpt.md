Scores: UI 8.2 · UX 6.3 · Claredat 7.4 · Llegibilitat 8.1 · Global 7.3

## Mantenir

- La barra d’hores posa el consum, el límit i les hores que queden en la mateixa escala. Les etiquetes fan llegibles els llindars també sense distingir-ne els colors.
- «Sense pressupost» conserva les hores treballades i evita un percentatge fictici. La vista sense permís financer conserva la informació operativa.
- El gràfic permet recórrer les setmanes amb les fletxes i llegir els valors exactes en text.

## Defectes (per impacte)

1. **La salut pot contradir les hores.** Al cas B, si s’amplia el límit de 40 a 60 h, les 34 h passen del 85 % al 57 %, però la capçalera conserva «Avís». La salut ve fixada al cas i «Ho sé…» silencia el cas sencer. Cal calcular el nivell a partir dels senyals vigents després de cada revisió i reconèixer cada causa per separat. Verificar també que un avís reconegut al 85 % reapareix com a risc al 100 %.
2. **El primer pressupost ignora el tipus de contracte triat.** Al cas sense pressupost, «Preu tancat» i «Bossa d’hores» canvien el botó seleccionat, però el formulari continua multiplicant hores per tarifa i desa un pressupost per hores. Mostrar els camps del contracte triat, conservar-ne el tipus en desar i reflectir-lo a Seguiment. En preu tancat s’ha de poder escriure l’import i tractar les hores com a límit intern.
3. **Configuració anuncia un preu diferent del que s’ha escrit.** En introduir 63 €/h, el botó encara diu «Desa 52 €/h» i el desament torna a mostrar 50 €/h. Vincular previsualització, botó i tarifa desada al camp. Fer operatius també «Canvia» i «Posa’n un» per client. Comprovar que els projectes existents conserven la tarifa anterior.
4. **Al mòbil, el mateix avís ocupa tres llocs.** A 390 px, el cas B repeteix «Avís» a la capçalera, a la franja i al comptador. Les 34 de 40 h també apareixen tres vegades abans del gràfic. Deixar el detall numèric a la barra, mostrar una sola frase concreta («Queden 6 h de límit intern») amb «Ho sé…» i reservar la franja separada per a causes diferents de les hores.
5. **Canviar la data de «Ho sé…» esborra la nota.** Reproduït escrivint una nota i seleccionant un altre termini abans de desar. Conservar la nota i la data personalitzada mentre el formulari és obert, també quan es canvia d’opció amb el teclat.
6. **Les pestanyes d’escriptori anuncien navegació que el teclat no pot fer.** Només «Seguiment» rep el focus i les fletxes no mouen la selecció. Fer servir enllaços de secció o implementar el patró complet de pestanyes amb fletxes, focus i panell associat. El selector mòbil també ha de canviar de secció.
