Scores: UI 8.7 · UX 8.3 · Claredat 8.5 · Llegibilitat 8.7 · Global 8.4

En repòs, a 1440, la pàgina ja és la que es pot construir: 559 px, vençudes 2/2, avui 3/3, «Demà» amb dues files, forat de 11 px. Les quatre correccions de la ronda 3 aguanten mesurades (alçades reals, «+1», tasca feta, hora lliure). No arriba a 9 perquè una volta de roda de 70 px deixa 64 px buits amb una fila amagada a dalt, i perquè entre 1024 i 1180 la taula d’objectius parteix les dates.

Ho he mesurat a la maqueta (fosc i clar, 390 / 1024 / 1180 / 1440, `?busy=1`, punter tàctil) i ho he vist a la captura després de la roda, no només al registre del dissenyador. El seu test de roda compta les files contra `_vis`, no contra la caixa pintada: per això una franja de 63 px surt «inert» i el test passa.

Rebutjos que s’aguanten: el sostre de 600 px, el de 708 al mòbil, les dues zones, «Encara no» / «1 / 3» / «3 de 4», les columnes buides iguals (ara 195 px), la fila que no hereta l’alçada de la veïna, «+1» amb `aria-disabled` per no perdre el focus, «Programa» a la primera hora lliure (13:00, després 14:00, mai 15:00) i la tasca feta que es queda al lloc. El salt a la fila més propera també s’aguanta, però només si aquella parada omple la zona. Una parada amb 64 px buits no és una parada vàlida.

## Mantenir

- L’ordre, les dues columnes de la mateixa alçada, i 559 px al dia normal de 1440 (vençudes 2/2, avui 3/3, «Demà» amb dues files, «10 tasques més avall», forat d’11 px). Al mòbil el sostre és 708 px i el peu acaba a la barra. A 1024 × 800 amb `?busy=1`: 1 vençuda, 3 d’avui i «Demà». A 1180 carregat els 4 passos es veuen i el forat és de 5 px.
- La fila, el projecte sencer, la casella de 20 / 24 px amb 44 px tàctils, «Programa» a 44 px, el contrast del vençut (6,52:1 fosc, 6,19:1 clar) i el del títol (12,9:1). «Fins al dj. 24 des.», «Completa…», «Marca com a fet», «Encara no», «1 / 3» i «3 de 4».
- El que ara respon: la casella treu «Programa» i l’estat, posa «Feta» i el recompte passa a «Vençudes 1 · 1 feta»; desfer torna «Pendent» i «Programa». «+1» fa 2 / 3 i a 3 / 3 es queda inactiu. «Tanca l’objectiu…» obre el diàleg; Esc i «Cancel·la» no tanquen res. El menú «…» (Edita, Converteix en tasca, Cancel·la el pas) cau fora de la targeta.

## Defectes (per impacte)

1. **Una volta curta deixa 64 px buits i amaga la fila de sobre, i el botó només sap baixar.** A 1440 fosc, una roda de 70 px sobre les setmanes de Tasques i 500 ms després: `scrollTop` 53, la zona fa 142 px i `_vis` 79. «Validar les maquetes amb el client» queda a dalt (26 px dins la zona, sota «Demà»). «Tancar les hores de novembre» es veu sencera. «Migrar el blog…» és a la caixa però el `clip-path` el tapa. Entre el final de «Tancar les hores» (y 535) i el peu (y 600) hi ha 64 px de targeta buida, amb «10 tasques més avall». La columna de passos, al costat, està plena: el forat es veu. El botó no diu que hi ha una fila a dalt: mentre en quedi alguna a sota, només baixa. **Correcció:** en `scrollend`, una parada amb `clientHeight − fitH > 16` no val. Tria la parada més propera que deixi el forat a 16 px o menys (en aquest gest, la de dalt, que ja omple la zona amb les dues files de «Demà»). Si el gest era cap avall i la parada següent també omple, agafa aquella. El mateix a vençudes, avui i passos. El recompte d’«N més» ha de dir les dues direccions quan n’hi ha: «1 a dalt · 10 més avall», i el botó que es prem és el de la direcció del darrer gest.

2. **Entre 1024 i 1180, la taula d’objectius parteix les dates i deixa «Per tancar» sol en una línia.** A 1180, «Formació en accessibilitat» i la pastilla no caben junts: la pastilla baixa, i «Personal · 30 nov.–6 des.» es parteix deixant «des.» sol. A 1024, el mateix amb «D’empresa · desembre», «Personal · 7–13 des.» i «Publicar la web de Bodega Clos». A 1280, tot és una línia. La taula de quatre columnes no cap amb el menú obert; la fila apilada del mòbil, sí. **Correcció:** per sota de 1280 px, la mateixa fila que al mòbil (nom i pastilla, «de qui · quan» a l’amplada, progrés i acció a la línia de sota). La taula de quatre columnes només a partir de 1280, on ja no es parteix cap data. La pastilla no pot quedar sola en una línia.

3. **La casella d’una tasca feta es continua dient «Completa».** Amb `aria-checked="true"`, el nom és «Completa Revisar el contracte de manteniment». El lector sent l’ordre de completar una cosa que ja és feta; l’acció real és desfer. **Correcció:** si és feta, `aria-label="Desfés: …"`; si no, `aria-label="Completa …"`. El text visible «Feta» es queda.

4. **Al dit, «Completa…», «…», «+1» i «Marca com a fet» queden per sota de 44 px.** Casella i «Programa» arriben a 44 (`::before` a −10 i −9). «Completa…» fa 36 px d’alt sense àrea extra, «…» fa 32 × 36, «+1» fa 32 × 36 i «Marca com a fet» fa 28 px d’alt. «N més» es queda a 42 (24 px i `::before` de −9). **Correcció:** el mateix `::before` fins a 44 px a `.btn-complete`, `[data-menu]`, `[data-plus]` i `.cb`; a `.more`, −10 px perquè el toc faci 44.

## Preguntes per al propietari

Cap.
