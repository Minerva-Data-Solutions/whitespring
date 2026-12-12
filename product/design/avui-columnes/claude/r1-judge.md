SCORES: UI 7 · UX 5 · Clarity 7 · Readability 7 · Overall 6

La jerarquia general funciona. Però el problema central continua obert: **aquestes llistes no garanteixen veure què toca avui sense buscar-ho dins d’un scroll.** Per a una pantalla consultada moltes vegades al dia, això pesa més que l’acabat visual.

**No, l’encàrrec del propietari no se segueix exactament.** Sí que es respecta l’ordre: dues columnes, objectius a tota amplada i dos resums inferiors. Però les notes del dissenyador substitueixen l’alçada fixa per una alçada variable a escriptori i, al mòbil, substitueixen el bloc vençudes/avui fix per una única regió desplaçable. Són canvis de comportament, no detalls d’implementació. Les captures tampoc demostren que el contingut superior quedi fix en desplaçar les llistes.

1. **Al mòbil, «Avui» queda tallat.** Es veu una tasca parcial, el seu selector desapareix sota el peu i encara queda feina d’avui més avall. Els títols enganxosos no resolen això: mantenen una etiqueta visible, no les tasques. **Canvi:** mantenir vençudes i avui fora del scroll dels dies futurs, també al mòbil. Si no caben dins del límit, cal resoldre explícitament la incompatibilitat entre alçada limitada i contingut sempre visible; no donar aquesta variant per conforme.

2. **L’alçada dels panells no està resolta segons l’encàrrec.** A la captura d’escriptori amb dades fan aproximadament 615 px; a la buida, 520 px. Amb més tasques, el disseny proposat continuaria creixent i desplaçaria objectius i capacitat. **Canvi:** fixar els dos panells a 520 px, amb peus fixos i scroll dels dies futurs. Definir el cas de saturació de vençudes/avui abans d’aprovar el disseny.

3. **Les accions de completar són innecessàriament ambigües.** «Completa…» es repeteix malgrat disposar d’espai; «Tanca…» als objectius tampoc explica el resultat. **Canvi:** reservar amplada per a «Completa» i «Tanca» si executen directament, o «Completa pas…» i «Tanca objectiu…» si obren un diàleg. Cap truncament artificial.

4. **La fila de tasca encara és sorollosa.** Projecte, client, data, bloc, absència de bloc, botó i prioritat formen una frase de metadades que obliga a desxifrar cada fila. **Canvi:** títol i estat a la primera línia; client/projecte a la segona; data vençuda, bloc o «sense bloc · Programa», i prioritat excepcional a la tercera. Al mòbil, agrupar estat i programació en una mateixa zona d’accions.

5. **El peu anuncia contingut ocult sense oferir una acció clara.** «13 més a sota» sembla clicable, però no queda clar què fa. A clients, a més, hi ha un buit considerable sota el peu. **Canvi:** fer l’indicador accionable perquè desplaci la llista; enganxar el peu al límit inferior real del panell i eliminar aquest buit.

6. **L’estat buit reserva massa superfície per no dir res.** Dos rectangles de 520 px amb quatre frases deixen els objectius pràcticament fora de pantalla. **Canvi compatible amb l’encàrrec:** conservar l’alçada, però donar estructura explícita als grups «Vençudes», «Avui» i «Propers 14 dies». Compactar el panell requeriria modificar la decisió del propietari.

7. **L’accessibilitat del scroll queda pendent de demostrar.** **Canvi:** cada regió amb nom accessible, focus visible, accés per teclat i focus mai tapat pels elements fixos. Verificar-ho amb contingut llarg.

L’estètica és coherent i **no sembla generada per IA**. El degradat funcional és defensable, però ara sembla una ombra borrosa: reduir-lo a una franja curta de color de superfície i una vora clara. No reviso els blocs superiors, tal com s’ha demanat.