SCORES: UI 7 · UX 6 · Clarity 7 · Readability 7 · Overall 6

La línia de temps té sentit i la identitat visual aguanta. Però la pantalla de projectes prioritza quant dura cada projecte per sobre de quant n’hem acabat, i la d’equip malgasta massa espai per ser una eina de consulta constant. És una proposta coherent; encara no és prou ràpida.

1. **El progrés queda subordinat al calendari.** La barra temporal és enorme; la de tasques fetes, minúscula. A mòbil desapareix fins i tot l’etiqueta que explica el «4/9». **Canvi:** a cada targeta mòbil, escriu «4 de 9 tasques fetes». A escriptori, amplia la barra de progrés de 64 a uns 96 px i mantén el recompte al costat. No afegeixis percentatges: duplicarien informació. El recompte ha de tenir més pes visual que el client.

2. **La vista Equip obliga a buscar entre buits.** L’alçada de cada persona depèn de la columna més plena. Laia ocupa una franja enorme amb una sola tasca començada; les incidències d’en Jordi queden molt avall. **Canvi:** mostra inicialment tres tasques per persona i columna, amb «Mostra les N restants». Redueix el padding vertical. A mòbil, aplica el mateix límit: ara la vista és una successió interminable de targetes.

3. **A mòbil retalles el context necessari per actuar.** «App de rese…» i «Migració del C…» no identifiquen bé el projecte. La data competeix amb el mateix text en una única línia. **Canvi:** dins de cada tasca, separa títol, estat/projecte i venciment. Permet dues línies per al projecte quan calgui; no truncar-lo per conservar la data a la dreta. És especialment greu en les incidències.

4. **Les dates exactes dels projectes s’amaguen a escriptori.** La graella mensual només permet aproximar-les. Cal expandir el projecte per saber què significa exactament la barra. **Canvi:** en hover i focus de la barra, mostra «26 d’oct. → 5 de des.». Inclou aquest mateix text en el nom accessible de la fila. No carreguis permanentment totes les files amb més dates.

5. **El desplegable no deixa prou clar que amaga tasques.** Un petit galó al costat del projecte pot voler dir navegar o expandir. El focus de tota la fila no resol aquesta ambigüitat. **Canvi:** fes que el control d’expansió tingui un nom accessible explícit, «Mostra les tasques de…», i `aria-expanded`. A mòbil, afegeix un control visible «Tasques · 5 obertes»; no confiïs que es descobreixi tocant la targeta.

6. **«Començades» afirma massa sobre les bloquejades.** Una tasca pot estar bloquejada abans de començar. **Canvi:** anomena la columna «En curs i bloquejades» o situa les bloquejades segons si realment s’han començat. Mantén sempre el seu estat explícit. La classificació no pot inventar activitat.

7. **Les tasques fetes aquesta setmana són soroll aquí.** No expliquen què toca fer ni què està en curs; també allarguen les targetes mòbils. **Canvi:** elimina aquests recomptes de la vista Equip. Reserva’ls per a un resum de seguiment.

8. **La regla mòbil fixa consumeix espai sense explicar prou.** Un cop desplaçada la pantalla només queden mesos i «avui», sense l’any ni el període seleccionat. **Canvi:** incorpora «nov. 2026–febr. 2027» en una línia compacta dins de la capçalera fixa i redueix-ne l’alçada.

No hi veig gradients ni decoració d’IA. El problema principal és de jerarquia i densitat, no de maquillatge. Les captures tampoc demostren accessibilitat: el focus visible és un bon inici, però falten comprovar contrast, semàntica i recorregut de teclat.