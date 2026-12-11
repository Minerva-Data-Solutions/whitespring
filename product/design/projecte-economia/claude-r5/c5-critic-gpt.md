Scores: UI 9.3 · UX 9.0 · Claredat 9.3 · Llegibilitat 9.2 · Global 9.1

## Mantenir

- La bossa ja permet corregir el primer mes i carrega les condicions del mes triat. El pressupost per hores evita crear una revisió quan només s’hi escriu un motiu.
- Amb dues causes, veure el nivell i el «Ho sé…» de cadascuna permet actuar sobre la correcta. Té sentit mantenir-les desplegades i reservar «revisió» als canvis posteriors al pressupost inicial.
- El formulari indica qui podrà llegir la nota abans d’escriure-la. Admet text lliure i reserva el contingut a qui té permís d’economia, tal com ha decidit el propietari.

## Defectes (per impacte)

1. **El motiu d’un mes pot quedar a l’historial d’un altre.** Al cas D, a 390 px en Chromium, he escrit «Correcció de desembre» i he triat gener. Les condicions han passat a les de gener, però el motiu de desembre ha continuat al camp obligatori, llest per desar. Incloure el motiu a l’esborrany de cada mes. La primera vegada que s’obre gener ha de quedar buit i, en tornar a desembre, s’ha de recuperar el text.
2. **El teclat se salta la tria que determina quin mes s’edita.** En obrir «Canvia les condicions», Chromium posa el focus a «Hores al mes», tot i que «Des de» és el primer camp. Per programar gener, qui fa servir el teclat ha de retrocedir abans d’introduir les hores. Posar el focus inicial a «Des de» i deixar que Tab avanci a les hores.
3. **Dos reconeixements tenen el mateix botó «Retira» per al lector de pantalla.** Quan hi ha dues causes reconegudes, la llista de botons no permet distingir quina tornarà a comptar. Conservar «Retira» a la vista i donar a cada botó un nom accessible que inclogui la causa, com ara «Retira el reconeixement de la tasca bloquejada».
