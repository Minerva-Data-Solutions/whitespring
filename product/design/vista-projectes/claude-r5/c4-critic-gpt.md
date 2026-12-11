Scores: UI 9.3 · UX 8.9 · Claredat 9.1 · Llegibilitat 9.3 · Global 9.1

## Mantenir

- El contorn marca el termini i la franja interior representa les tasques fetes. La punta de continuació de 16 × 14 px i els mesos abreujats resolen els dos problemes de lectura de la ronda anterior. Els rebuigs del rètol flotant i d’una llegenda addicional són raonables.
- A Equip, la revisió apareix a la fila de qui ha d’actuar i conserva el nom del responsable. A 390 px, «Només incidències» deixa obrir directament la tasca bloquejada de Jordi. Les dates en una línia pròpia preserven l’amplada del títol.
- Al telèfon, Projectes conserva l’inici quan falta l’entrega, permet desplegar les tasques fetes i recupera el focus visible en passar del calaix al menú d’escriptori.

## Defectes (per impacte)

1. **A Equip, les tasques fetes aquesta setmana desapareixen al telèfon.** A l’escriptori es poden obrir des de la fila de cada persona. A 390 px, els dos segments només contenen feina oberta i una persona que només té feina acabada desapareix dels dos. Afegeix un únic desplegable «Fetes aquesta setmana» sota els segments, plegat d’entrada, amb les tasques agrupades per persona i accés a la fitxa. Amaga’l amb «Només incidències».
2. **Al desplegable de Projectes, el lector de pantalla anuncia una altra data per a una tasca feta.** «Textos de les categories» mostra «feta 3 de des.» però el botó anuncia «Venç el 4 de des.». Genera el text visible i el nom accessible a partir de la mateixa data de finalització. Aplica-ho també quan la tasca té data de finalització i no tenia venciment.
3. **Un projecte que comença i acaba avui pot mostrar «NaN % del termini».** El traçat calcula una amplada zero i el detall divideix zero dies transcorreguts entre zero dies de termini. Representa aquesta jornada amb una marca a la data, indica «Inici i entrega avui» i conserva el recompte de tasques. Omet el percentatge de temps transcorregut en aquest cas.
