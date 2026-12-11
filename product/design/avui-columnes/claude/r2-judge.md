SCORES: UI 7 · UX 5 · Clarity 6 · Readability 7 · Overall 6

La composició d’escriptori funciona. Però un matí complicat és precisament quan aquesta pantalla ha de funcionar millor, i és quan amaga «Avui» i obliga a gestionar diversos scrolls. La densitat està força ben resolta; la priorització, menys.

**Segueix exactament l’encàrrec? No.** Respecta l’ordre dels blocs, les dues columnes iguals, els objectius a tota amplada i l’apilament mòbil. Però, en l’estat carregat, «Vençudes + Avui» deixa de quedar visible i fixa: és una excepció introduïda pel dissenyador. Al mòbil també es retalla informació anterior al projecte, contra la seva pròpia regla. Les captures no acrediten el funcionament del scroll, el teclat ni que apareguin tots els elements de les dues setmanes.

**Defectes, per impacte:**

1. **Els gràfics dibuixen proporcions que no corresponen a les xifres.** A «La teva setmana», 3/8 sembla aproximadament un terç del marc i 6/8, poc més de la meitat. El 9/8 no sobresurt clarament del límit de jornada. A «L’equip avui», els marcs de persones amb jornada de 8 h tenen longituds diferents. Això no és estil: és informació incorrecta. **Canvi:** escala lineal comuna des de zero; marc de 8 h idèntic quan la jornada és idèntica; barres al 37,5%, 75% i 112,5%. Reserva espai perquè l’excés surti del marc.

2. **En el matí carregat desapareixen les cinc tasques d’avui, però demà conserva espai.** La captura 7 mostra «Avui 5» mig esvaït mentre ensenya tasques futures. La jerarquia és absurda per a una pantalla de treball diari. **Canvi:** dins l’alçada fixa, mantén visibles les capçaleres «Vençudes · 5» i «Avui · 5», amb accés directe a cada grup; fes explícit quin contingut es desplaça. Amb prou elements, tenir-los tots fixos i reservar futur és físicament incompatible: aquesta excepció necessita una decisió del propietari, no presentar-se com a compliment exacte.

3. **El peu promet dues destinacions amb una sola acció ambigua.** «5 més d’avui o vençudes · 11 més a sota» no explica quin dels dos scrolls mourà. Al mòbil ocupa massa espai. **Canvi:** dos controls separats: «Mostra 5 pendents d’avui» i «Mostra 11 tasques properes», cadascun connectat a la seva regió. Mantén l’enllaç a Tasques separat.

4. **El mòbil talla informació que ajuda a actuar.** A la captura 4, la línia «bloc 16:00 · Fruites Serra · SEO i…» retalla més que el projecte; altres files perden «sense bloc». **Canvi:** línia pròpia per venciment, bloc i prioritat; línia independent per client/projecte, amb truncament només del projecte. Conserva «Sense bloc» al costat de «Programa».

5. **La boira tapa tasques en lloc de limitar-se a indicar continuïtat.** Hi ha títols i capçaleres mig llegibles al límit. **Canvi:** redueix el degradat funcional als últims 12–16 px de cada regió; quan un control rep focus, desplaça’l completament fora d’aquesta franja. El comptador ja anuncia la resta.

6. **Els estats buits semblen contenidors abandonats.** Cinc-centes vint píxels gairebé buits per columna compleixen l’alçada, però no comuniquen gaire. **Canvi:** conserva-la, però resol cada grup amb una frase autosuficient: «Cap tasca vençuda», «Cap tasca per avui», «Cap tasca prevista les pròximes dues setmanes».

7. **Hi ha informació sobrant al peu dels gràfics.** El resum de la setmana passada i la repetició persona per persona dels valors de l’equip resten claredat. **Canvi:** elimina el resum històric d’aquest bloc i deixa sota l’equip només les excepcions necessàries.

L’estètica és coherent i no sembla generada per IA. El problema principal és funcional: **massa informació amagada darrere de controls que no expliquen prou bé què revelaran.**