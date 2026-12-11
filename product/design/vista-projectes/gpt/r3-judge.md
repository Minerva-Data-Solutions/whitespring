**Veredicte: net i coherent, però encara no permet entendre d’un cop d’ull què toca fer i a qui.** El cronograma funciona millor en escriptori que en mòbil.

| Criteri | Nota |
|---|---:|
| UI | 7/10 |
| UX | 5/10 |
| Claredat | 6/10 |
| Llegibilitat | 7/10 |
| Global | 6/10 |

Defectes, per ordre d’impacte:

1. **«De qui és el torn» queda sense resposta.** Agrupar per persona mostra assignació, però no qui ha d’actuar ara. **Canvi:** mostrar «Ara: Laia · Connectar el calendari» al projecte; si està bloquejat, indicar què o qui espera. Només amb dades explícites.

2. **El detall elimina l’estat més important.** «Connectar el calendari» apareix bloquejada a Tasques, però al modal només diu «Laia Serra». **Canvi:** totes les tasques han de mostrar responsable i estat textual: «Laia Serra · Bloquejada», amb el motiu accessible.

3. **El cronograma mòbil perd la referència temporal.** La capçalera dels mesos queda lluny en desplaçar-se; les barres primes i els segments discontinus costen de comparar. **Canvi:** capçalera temporal fixa, eix idèntic a totes les files, línia d’avui contínua i barres més gruixudes. Mantenir les dates escrites.

4. **El progrés compta tasques, però pot semblar avanç real del projecte.** «4/5 fetes» no implica necessàriament un 80% de feina executada. **Canvi:** etiqueta explícita «Tasques completades» i «4 de 5»; barra secundària, sense percentatge global ni inferències d’hores.

5. **La vista de tasques exigeix massa lectura.** Quatre columnes amb molts pendents; en mòbil, tota la primera persona precedeix la següent. **Canvi:** resum inicial per persona amb «En curs · Bloquejades · Pendents» i accés directe al seu grup. Mostrar primer les accions actuals; plegar les fetes com ara.

6. **La interacció és poc evident.** Els petits «›» semblen puntuació; nom, barra i fila no expliquen si obren el resum o la fitxa. **Canvi:** nom i barra obren el mateix resum de tasques; «Obre el projecte» navega a la fitxa. Files de tasca amb superfície clicable completa i focus visible.

7. **Jerarquia massa uniforme.** Pendents, bloquejades i en curs tenen gairebé el mateix pes; al modal, una tasca feta ocupa la primera posició. **Canvi:** bloquejades i en curs primer, pendents després, fetes plegades. Estat sempre escrit; color només de suport.

8. **«Sense dates» està ben resolt, però falten els casos parcials.** **Canvi:** conservar l’absència de barra quan no hi ha dates; amb una sola data, mostrar «Inici desconegut» o «Final desconegut», sense inventar durada.

**Bona base visual:** sense diners ni decoració gratuïta, sense estilització d’IA evident; clar i fosc coherents. **Teclat no verificable amb captures:** cal comprovar focus, activació, tancament amb Esc i retorn del focus del modal.