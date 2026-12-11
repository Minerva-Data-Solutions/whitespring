SCORES: UI 7 · UX 5 · Clarity 7 · Readability 6 · Overall 6

La composició és ordenada, però el problema important continua sense resoldre’s: **en un matí carregat, la interfície ha de garantir que les accions d’avui siguin accessibles i que es vegi clarament què queda amagat.** Ara algunes files semblen escapçades per accident.

**El layout del propietari es compleix exactament? No del tot.** Sí que es respecten l’ordre, les dues columnes equivalents, els objectius a tota amplada, els dos gràfics inferiors i l’apilament mòbil. Però la captura mòbil normal talla una tasca d’avui, contrari al comportament fix descrit. Les captures tampoc acrediten l’scroll intern, els encapçalaments enganxats ni l’accessibilitat de teclat: això necessita una prova interactiva.

Defectes, per ordre d’impacte:

1. **Al mòbil queda tallada una acció d’avui.** A les captures 4 i 5, «Proves de càrrega a producció» perd el projecte i gairebé tot el selector d’estat sota «Demà». És una fallada funcional, no un detall de composició. **Canvi:** calcula l’espai amb les alçades reals de les files. Si vençudes + avui no hi caben deixant 100 px per al futur, plega vençudes també en aquest cas de només dues. Si avui encara no hi cap, activa l’scroll previst amb «Avui» enganxat. Cap control ha de quedar en una zona inaccessible.

2. **Hi ha massa zones de desplaçament possibles i massa poca explicació visual.** La pàgina, el futur de cada llista i, excepcionalment, avui poden desplaçar-se independentment. Una línia separadora no explica aquesta mecànica. **Canvi:** posa un indicador de continuació visible al límit inferior de cada zona desplaçable i mostra’n la barra mentre s’utilitza. Fes cada regió focusable i etiqueta-la explícitament, per exemple «Tasques dels pròxims catorze dies». Comprova que navegar amb Tab revela sempre el control enfocat.

3. **El futur queda reduït a una escletxa al mòbil.** Veure una única tasca de demà dins d’una targeta enorme és una mala rendibilitat de l’espai. El peu, a més, ocupa dues línies generoses. **Canvi:** compacta el peu mantenint àrees tàctils suficients; abrevia l’enllaç a «Totes les tasques». Reserva almenys una fila futura completa amb el seu encapçalament. Conserva l’alçada màxima; recupera espai plegant vençudes quan calgui.

4. **Les files mòbils continuen sent massa altes.** Data, prioritat, «Programa», projecte i estat formen una petita fitxa, repetida cinc vegades. L’estat sembla flotant i la lectura fa ziga-zaga. **Canvi:** després del títol, usa una graella estable: dades a l’esquerra i estat a la dreta; data + prioritat juntes, bloc/«Programa» a sota i projecte en una última línia quan calgui. Redueix els marges verticals entre aquestes línies, no la mida del text ni els controls.

5. **«Mostra-les» no defineix prou bé l’excepció del matí carregat.** Obrir cinc vençudes pot tornar a expulsar avui sense que la persona entengui què ha canviat. **Canvi:** fes-lo un desplegable amb `aria-expanded`, etiqueta «Mostra les 5 vençudes» i retorn «Amaga les vençudes». En obrir-lo, conserva espai visible per a avui i per al futur; mostra clarament la zona que passa a tenir scroll.

6. **Els objectius tenen massa pes tipogràfic uniforme.** Nom, període, progrés i acció competeixen, especialment al mòbil. **Canvi:** mantén el nom destacat, agrupa àmbit i període en una sola línia secundària i alinea progrés i acció en una fila estable.

L’estètica és coherent i **no sembla generada per IA**: materials càlids, contorns sobris i incidents identificats també amb text o icona. Els gràfics comuniquen capacitat i excés sense confondre absència amb zero. El que penalitza és la gestió de l’espai i del desplaçament, no la direcció visual.