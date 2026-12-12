SCORES: UI 7 · UX 4 · Clarity 6 · Readability 7 · Overall 5

Projectes té una base visual sòlida. Però quatre captures de Tasques són una carcassa buida. La meitat de l’encàrrec no es pot avaluar, i una proposta escrita no substitueix una pantalla. El detall gràfic va per davant de la resolució del producte.

1. **Tasques no existeix a les captures.** Ni persones, ni tasques, ni columnes, ni filtre d’incidències. És el defecte principal, amb diferència. **Correcció:** renderitzar Equip en clar, fosc, incidències i mòbil amb contingut realista: algú sobrecarregat, algú sense feina en marxa, tasques sense responsable i cel·les amb més de tres elements. Fins aleshores, aquesta vista no està resolta.

2. **La durada domina visualment el progrés.** La barra més llarga i acolorida explica calendari; la petita explica feina feta. Justament «com anem?» queda en segon terme. «Tasques fetes» ho aclareix, però obliga a relacionar capçalera i fila. **Correcció:** escriure «4/9 fetes» a cada fila d’escriptori, reforçar la barra de progrés i abaixar el pes visual de les barres temporals. No afegir percentatges: repetirien la mateixa informació.

3. **El mòbil trenca la comparació temporal.** Les targetes tenen alçades variables i un mateix avui es repeteix com una ratlla desconnectada. L’eix fix ocupa espai, però queda lluny de moltes barres. **Correcció:** mantenir exactament la mateixa amplada i origen de les mini línies temporals; integrar les marques mensuals en una franja compacta immediatament sota el temporitzador. Eliminar l’espai sobrer entre controls i eix. Verificar-ho a 390 px reals: les captures no demostren comoditat tàctil.

4. **El desglossament mostra tasques, però no deixa evident que s’hi pot entrar.** A «App de reserves», els títols semblen text de consulta. L’única navegació inequívoca és «Obre el projecte». **Correcció:** convertir cada títol de tasca en un enllaç o botó recognoscible, amb hover i focus propis, que obri la fitxa. Fer del desplegament un botó amb `aria-expanded`; no crear controls interactius niats dins un altre botó de fila.

5. **La cel·la «Tasques fetes» barreja progrés i incidències.** Un bloqueig no és una quantitat de feina feta. A més, les alertes hi competeixen amb la proporció. **Correcció:** deixar aquesta columna exclusivament per barra i recompte. Posar la incidència sota el nom, després de client i venciment, amb text curt: «6 dies de retard» o «1 bloquejada». Conservar el venciment visible.

6. **El filtre d’incidències té un recompte ambigu.** «Només incidències · 3» pot significar tres persones, tres tasques o tres problemes. **Correcció:** «Només incidències · 3 tasques»; comptar tasques úniques, encara que una estigui bloquejada i vençuda. Quan estigui actiu, mostrar un estat buit explícit si no hi ha coincidències.

7. **El límit de tres tasques pot amagar precisament el problema.** «La propera venç…» no explica què queda ocult si l’ordre prioritza bloquejos. **Correcció:** sota cada cel·la, «Mostra les 8 restants» i, només si correspon, «2 amb incidències». El desplegament ha de mantenir l’ordre anunciat.

8. **Hi ha microtext i truncaments evitables.** «Ajuntament de Vallb…» perd identificació mentre la llegenda ocupa una franja generosa. En fosc, les trames i vores més discretes necessiten mesurament de contrast. **Correcció:** permetre dues línies al client, reduir la llegenda a «Durada prevista» i comprovar contrast a mida final.

L’estil evita bé els tòpics d’IA. El problema és funcional: Projectes és prometedor; Tasques encara no és una proposta visual revisable.