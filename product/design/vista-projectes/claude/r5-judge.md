SCORES: UI 8 · UX 6 · Clarity 7 · Readability 7 · Overall 7

La direcció visual funciona: té caràcter, és coherent i no sembla una plantilla d’IA. Però encara obliga a llegir massa per respondre dues preguntes bàsiques: **què avança i què em toca fer?** A l’escriptori s’hi acosta; al mòbil, la informació queda massa dispersa.

1. **Al mòbil, «com anem?» perd la seva etiqueta.**  
   A l’escriptori, «Avanç · tasques fetes» explica el 4/6. A les targetes del telèfon, només queden una barra i una fracció: cal endevinar-ne el significat. **Canvi:** mostrar «4/6 fetes» al costat de cada barra mòbil i simplificar la capçalera d’escriptori a «Tasques fetes». No afegir percentatges: donarien una precisió fictícia sobre l’avanç real del projecte.

2. **La vista d’equip amaga feina sense garantir que mostri primer la que toca.**  
   Núria té una tasca del 22 de desembre abans d’una del 16. Marc té una tasca sense venciment abans del resum de les ocultes. Això contradiu l’ordre anunciat i fa desconfiar del tall de tres. **Canvi:** aplicar un ordre únic i verificable a totes les cel·les: bloquejades, vençudes, venciment ascendent, sense data. El resum ha de descriure la primera tasca *oculta*: «2 més · sense data» o «1 més · venç el 22 de gen.».

3. **El mòbil de tasques és massa llarg per consultar-lo repetidament.**  
   Cada persona ocupa una targeta amb marges generosos; per arribar a Aina cal travessar molta superfície buida. «Sense responsable» ocupa una targeta sencera per dir que no hi ha res en curs. **Canvi:** convertir les targetes en seccions compactes amb separadors, reduir el padding vertical i substituir aquella targeta buida per una sola línia: «Sense responsable · 3 per fer», que canviï de columna en tocar-la.

4. **«En marxa» barreja executar, revisar i estar bloquejat.**  
   Les etiquetes individuals ho corregeixen, però la capçalera promet una lectura que el contingut desmenteix. **Canvi:** anomenar la columna «En curs, revisió o bloqueig» a l’escriptori; al selector mòbil, «Iniciades». Conservar sempre l’estat concret de cada tasca.

5. **Les dates es repeteixen mentre falta espai per al client.**  
   A Projectes, la data d’entrega apareix sota el nom i torna a representar-se a l’eix. Mentrestant, «Ajuntament de Vallb...» queda tallat. **Canvi:** sota el projecte, deixar només el client. Mostrar les dates exactes en desplegar-lo i en enfocar o activar la barra temporal. Al mòbil, conservar la línia de dates: allà sí que ajuda a interpretar la miniatura.

6. **La línia d’avui travessa informació que no és temporal.**  
   Creua les capçaleres dels grups i domina visualment la taula. El focus de teclat també competeix amb aquesta línia. **Canvi:** dibuixar-la només dins les cel·les temporals, interrompuda als grups i als desplegables. Mantenir una única etiqueta «Avui» a la capçalera.

7. **El desplegable repeteix informació i malgasta una fila.**  
   «Del 9 de nov. al 12 de febr. · 5 tasques obertes» i el botó separat fan de preàmbul a les tasques. **Canvi:** reunir dates, recompte i «Obre el projecte» en una capçalera compacta. Mantenir el desplegable al seu lloc: aquesta decisió és correcta.

8. **La captura no acredita l’accessibilitat de les barres.**  
   El focus visible està bé; no demostra equivalència textual ni operació completa. **Canvi:** cada expansor amb `aria-expanded`; cada durada amb inici, entrega i continuació fora de finestra accessibles; cada progrés amb «4 de 9 tasques fetes». Verificar-ho amb teclat i lector abans de donar el disseny per tancat.