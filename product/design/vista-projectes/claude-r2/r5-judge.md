SCORES: UI 8 · UX 6 · Clarity 6 · Readability 7 · Overall 6

La pell està força resolta. La lectura operativa encara falla just on hauria de ser instantània: **quant queda fet i a qui li toca actuar**. No hi veig gradients, efectes gratuïts ni estètica d’IA. El problema és de representació, no de decoració.

**1. Crític — Moure el calendari fa desaparèixer feina feta.**  
A la finestra desembre–abril, «Web i botiga en línia» mostra una barra buida al costat de «4 de 10 fetes». El progrés ha quedat fora de pantalla. El text diu 40 %; el dibuix sembla dir 0 %. El petit xebró només explica que falta un tros de calendari.

**Correcció:** conserva la geometria temporal i la banda interior, però afegeix un indicador de continuació propi de la banda quan queda retallada. En aquest cas, situa dins del fragment visible «40 % fet · fora de finestra ←» amb el recompte habitual al costat. No recalculis el 40 % sobre el fragment visible: falsejaria la comparació amb avui.

**2. Alt — L’etiqueta de progrés no té espai garantit.**  
«App de reserves» ja acaba molt a prop del marge dret. Un venciment al límit de la finestra deixa el recompte sense lloc. Aquesta dada no pot dependre de la sort del calendari.

**Correcció:** reserva una columna fixa de recompte fora de l’eix temporal, alineada a la dreta i sempre visible. Mantén la banda dins de la barra. A mòbil, el recompte a la capçalera ja resol millor aquest problema.

**3. Alt — La vista Equip pressuposa que recordo què significa cada cercle.**  
A «Per fer», pendent i preparada comparteixen cercle buit i no tenen text d’estat. Al desplegable del projecte sí que es distingeixen. La mateixa tasca perd informació quan canvio de vista.

**Correcció:** mostra «Preparada» quan pertoqui, a la línia secundària. «Pendent» pot quedar implícit si és l’estat habitual de la columna. Mantén formes diferenciades, però no les converteixis en un examen de llegenda.

**4. Alt — El mòbil dedica massa pantalla a preparar la lectura.**  
A Projectes, el primer projecte comença aproximadament als 420 px d’altura en una pantalla de 390 px d’amplada. Títol, pestanyes, selector, navegació, llegenda i eix consumeixen mitja pantalla abans de començar a treballar.

**Correcció:** redueix els espais verticals entre controls; posa les mostres de la llegenda en una única fila compacta amb accés a les definicions; escurça el rang a «oct. 26 – febr. 27». Conserva l’eix fix durant el desplaçament. Objectiu: primer projecte abans dels 320 px.

**5. Alt — Les dates d’incidència destrossen les tasques al mòbil.**  
«Connexió amb l’agenda de la clínica» competeix amb «vencuda 10 de des.» en dues columnes estretes. El resultat és una pila de salts de línia i una lectura lenta precisament en les tasques urgents.

**Correcció:** a 390 px, títol a tota l’amplada; estat i projecte sota; venciment en una línia pròpia. Reserva la data lateral per a pantalles amples.

**6. Mitjà — El desplegable deixa ambigu qui ha d’actuar.**  
Equip situa les revisions al revisor; el desplegable anuncia responsable sense identificar aquesta diferència. Quan una tasca estigui en revisió, el nom pot induir a contactar la persona equivocada.

**Correcció:** dins del desplegable, mostra «Per revisar · revisor: Laia Puig · de Jordi Camps»; sense revisor, conserva «Per revisar · sense revisor».

**7. Mitjà — La capa explicativa encara sembla necessària per entendre el gràfic.**  
El tooltip ajuda, però no demostra accessibilitat. Les captures només acrediten un focus visible.

**Correcció:** verifica amb teclat i lector que cada fila anuncia recompte, termini, incidència i estat expandit; que Enter desplega; i que el tooltip es pot descartar amb Escape. No donaria aquesta part per aprovada només amb la captura.