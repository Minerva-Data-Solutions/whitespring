Scores: UI 9.3 · UX 8.6 · Claredat 9.0 · Llegibilitat 9.2 · Global 8.8

## Mantenir

- La barra acaba a les hores consumides quan se supera el límit. La marca interior conserva la referència del pressupost i el saldo expressa l’excés en hores.
- El formulari conserva la tarifa pactada, interpreta el punt i la coma decimals i assenyala els imports ambigus. L’historial diferencia la versió programada de la substituïda i reserva el motiu econòmic a qui té permís.
- Amb dues causes, mantenir-les visibles estalvia un clic i permet reconèixer-ne una sense amagar l’altra. També és encertat reservar «revisió» als canvis posteriors al pressupost inicial.

## Defectes (per impacte)

1. **La primera bossa del mes no es pot corregir.** Reproduït en Chromium a 390 px. Al cas C, crear la bossa des de desembre amb 12 h i 600 €, obrir «Canvia les condicions» i escriure 14 h deixa «No canvia res». El resum i el desament consulten un mes anterior inexistent. Si és el primer mes, mostrar «Des de desembre, 12 h → 14 h», ometre la referència als mesos tancats i permetre desar.
2. **Reeditar gener pot desfer part del pacte sense voler.** Si desembre té 20 h i 900 € i gener ja té 15 h i 1.100 €, triar gener de nou deixa als camps les 20 h i els 900 € de desembre. Qui només vol corregir la quota també restableix les 20 h en desar. Moure «Des de» abans dels camps i carregar les condicions vigents del mes escollit. Si hi ha edicions pendents, conservar-les per mes.
3. **El pressupost per hores admet revisions buides.** Al cas A es pot obrir «Canvia el pressupost», escriure només el motiu i afegir una versió amb idèntiques condicions. Comparar tipus, hores, import i tarifa amb la versió vigent. Si tot coincideix, indicar «Cap canvi al pressupost» i evitar que el botó creï una revisió.
