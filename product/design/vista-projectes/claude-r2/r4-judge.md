SCORES: UI 8 · UX 6 · Clarity 6 · Readability 7 · Overall 6

La pell està força resolta: té identitat, contenció i cap rastre de decoració d’IA. Però la pregunta principal —«com anem?»— encara exigeix interpretar massa coses. El problema no és posar el progrés dins la barra; és que la representació perd claredat quan canvies de finestra o de dispositiu.

**1. Alt impacte — Les barres retallades deixen de comunicar el progrés amb rigor.**  
A la finestra desembre–abril, els fragments sòlids sobresurten cap a la columna de noms. Semblen errors de dibuix. No són les fletxes anunciades i no expliquen què queda fora de pantalla. La banda de «Web i botiga en línia» es pot llegir com a progrés nul, tot i indicar 4 de 10 fetes.

**Correcció:** retalla contorn i banda exactament al límit de l’eix. Marca la continuació amb un xevró inequívoc al tall, reservant-hi espai dins l’àrea temporal. Mantén el recompte visible; al focus, explicita que l’inici queda fora de la finestra. Cap fragment ha d’envair els noms.

**2. Alt impacte — Al mòbil, l’eix fix no queda alineat amb les barres.**  
A la captura fosca desplaçada, l’«avui» de la capçalera i les línies de les targetes no comparteixen exactament la vertical. Els mesos i les marques interiors també tenen desplaçaments. En un gràfic temporal, això no és cosmètica: fa dubtar de les dates.

**Correcció:** eix, marques mensuals, barres i línia d’avui han de compartir una única amplada útil i el mateix origen horitzontal, independentment del padding de les targetes. Comprova-ho també amb títols de dues línies.

**3. Alt impacte — El mòbil perd l’explicació que fa útil la comparació.**  
A l’escriptori, el desplegable i el focus expliquen «29 % fet · 34 % del termini». A la targeta mòbil oberta aquesta equivalència desapareix. No hi ha hover; queda una barra petita que l’usuari ha d’interpretar.

**Correcció:** incorpora al desplegable mòbil la mateixa frase compacta de progrés i termini. Per als projectes sense inici, mostra només el recompte i «Sense data d’inici»; cap percentatge temporal.

**4. Alt impacte — La vista Equip no deixa prou clara la responsabilitat de revisió.**  
«Feta per Jordi» sota «En marxa» introdueix una contradicció verbal: sembla acabada. «Sense revisor», en negreta, competeix amb els avisos malgrat ser una situació admesa.

**Correcció:** conserva «Per revisar» i escriu «de Jordi Camps». Mostra «sense revisor» amb el mateix pes secundari que el projecte. La persona de la fila ja indica a qui li toca actuar.

**5. Impacte mitjà — La columna de projectes malgasta text mentre el talla.**  
«Celler Can ... · entrega 29 de gen., sense inici» trunca el client tot i tenir espai potencial. Repetir «entrega» a cada fila consumeix amplada sense ajudar a comparar.

**Correcció:** usa «Celler Can Mas · 29 de gen. · sense inici», mantenint sempre visible la data. Reserva el truncament per al nom del client quan sigui inevitable.

**6. Impacte mitjà — El tooltip de teclat tapa contingut i travessa la línia d’avui.**  
A la captura de focus queda encaixat sobre la fila, amb la línia vertical interferint-hi. Sembla una anotació afegida tard.

**Correcció:** situa’l damunt de la barra amb separació real, fons opac i una capa superior a totes les línies. No ha de tapar el recompte ni l’avís.

**7. Impacte mitjà — La finestra temporal té un contracte inconsistent.**  
La proposta diu quatre mesos; les captures en mostren cinc. Els botons tampoc indiquen que avancen dos mesos.

**Correcció:** fixa cinc mesos visibles i etiqueta accessible «Avança dos mesos» / «Retrocedeix dos mesos».

**8. Impacte menor — Hi ha massa estructura buida a Equip.**  
Les files altes i els repetits «Cap incidència» al filtre gasten superfície sense aportar feina.

**Correcció:** compacta el padding vertical i deixa buides les cel·les sense incidències. Conserva els límits de tres tasques i els enllaços per desplegar-les.

Les captures acrediten focus visible; no acrediten noms accessibles ni navegació de lector de pantalla. Això continua pendent de verificació.