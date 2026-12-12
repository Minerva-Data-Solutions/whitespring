SCORES: UI 8 · UX 6 · Clarity 6 · Readability 7 · Overall 6

La pell està ben resolta: pedra càlida, contorns, tipografia i accents continguts. No fa olor de plantilla d’IA. Però la pantalla encara exigeix massa interpretació per a una eina que s’obre vint vegades al dia. **La vista completa funciona; quan retalles el temps o baixes al mòbil, la lectura es deteriora.**

1. **Impacte alt — En moure la finestra, desapareix informació essencial del progrés.**  
   «Web i botiga en línia» sembla tenir una barra buida, però diu «4 de 10 fetes». La fletxa només explica que el projecte comença abans: no explica on ha anat la banda de progrés. És una contradicció visual que l’usuari ha de resoldre mentalment.  
   **Correcció:** quan la banda queda completament fora, posa al marge esquerre un indicador explícit «← 4 de 10 fetes», associat a la banda retallada. Conserva l’escala i no reiniciïs artificialment el progrés al límit de la finestra.

2. **Impacte alt — Al mòbil, veure la cartera sencera costa massa desplaçament.**  
   Nou projectes ocupen una tira llarguíssima. Cada targeta repeteix client, entrega, inici, comptador i un petit calendari. Has conservat la informació, però has perdut la comparació ràpida entre projectes.  
   **Correcció:** redueix padding i separacions verticals; integra inici i comptador en una única línia compacta; escurça els buits entre grups. Mantén nom, entrega, incidència i barra visibles. El desplegable pot respirar; les targetes tancades han de ser denses.

3. **Impacte alt — «Equip» no explica prou bé què significa la fila de persona.**  
   La capçalera diu «Persona», però unes tasques hi són perquè aquella persona les executa i altres perquè les revisa. «Feina de Jordi» ajuda, però obliga a deduir la regla central de la pantalla.  
   **Correcció:** canvia la capçalera a «A qui li toca» i concreta el text de revisió: «Per revisar · feta per Jordi». Al mòbil, mostra «A qui li toca» una sola vegada damunt dels grups. «Sense revisor» es queda com està, sense convertir-lo en incidència.

4. **Impacte mitjà — «Identitat visual» és una frase flotant travessada pel calendari.**  
   «Entrega · sense data d’inici · 1 de 4 fetes» forma una línia llarga que competeix amb el diamant i que la línia d’avui travessa. És el cas excepcional pitjor resolt.  
   **Correcció:** deixa diamant i comptador a l’eix; trasllada «sense data d’inici» sota el nom, juntament amb l’entrega existent. Elimina «entrega» repetit dins del gràfic.

5. **Impacte mitjà — Les dates de tasques ballen entre línies.**  
   A «Equip», els noms llargs de projecte empenyen metadades i venciments. Al mòbil, la data competeix especialment amb «Per revisar» i l’autoria. Escanejar venciments es converteix en llegir paràgrafs.  
   **Correcció:** reserva una columna estable per al venciment a escriptori. Al mòbil: títol, metadades, i venciment en una línia pròpia quan no hi càpiga. Mai comprimeixis les metadades entre etiqueta i data.

6. **Impacte mitjà — El tooltip de focus és fràgil i tapa informació.**  
   A la captura de teclat queda enganxat al límit superior de la fila. En files consecutives pot cobrir el contingut anterior; al tacte no hi ha equivalent visible.  
   **Correcció:** situa’l sense solapar altres files i repeteix aquesta informació al desplegable. Verifica que lector de pantalla i teclat la reben: una captura amb contorn no acredita accessibilitat.

**Prioritat:** arreglar el retall temporal i compactar mòbil abans de polir més colors. Són els dos punts on la proposta deixa de complir «veure-ho d’un cop d’ull».