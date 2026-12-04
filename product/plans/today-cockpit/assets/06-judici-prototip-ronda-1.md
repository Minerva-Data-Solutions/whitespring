# Judici del prototip d'Avui — ronda 1 (2026-12-04)

Codex (`gpt-6-astra`, només lectura) sobre [el prototip](06-prototip/index.html) amb 7 captures (escriptori 1440 px i mòbil 375 px, clar i fosc, admin i treballadora, i el primer cop d'ull al mòbil). Les línies citades són de la ronda 1 del prototip.

**UI: 7/10, abans 5/10. UX: 6/10, abans 4/10.**

Ja sembla una vista del dia: té agenda, feina actual, incidències accionables i capacitat. Però encara és **un bon inventari de peces amb massa poca selecció**. A escriptori malgasta espai; al mòbil exigeix una expedició per arribar a la llista ràpida. I alguns gràfics contradiuen les dades.

Judici sobre les captures i el codi, amb càlcul de contrast dels colors CSS. No he executat navegació amb teclat ni lector de pantalla. No he modificat res.

**Compliment de les decisions confirmades**

| Decisió | Veredicte |
|---|---|
| Ordre Ara → atenció → dia → tasques → llista/objectius → clients | **Compleix** l’ordre visual i del DOM. |
| «Ara» i pròxim compromís | **Compleix visualment** amb temporitzador actiu. Falten exemples sense temporitzador, amb bloc actual i amb suggeriment. La resolució al servidor no és verificable en aquest HTML. |
| Atenció: motiu i acció per element | **Parcial.** Hi ha motius i accions, però cap element explícit de venciment avui, malgrat anunciar-ne tres. Les dues propostes s’agrupen en una fila: el «6» compta files, no assumptes. |
| Línia proporcional, carrils, ara, conflictes i buits | **Parcial.** La base hi és. «Ara» només travessa un carril; no es demostren solapaments dins del mateix carril; els blocs no mostren l’estat de la tasca. |
| Barra disponible/planificat/registrat separats | **Parcial.** Etiquetes separades, però el registrat queda incrustat dins del planificat. No es representa disponibilitat desconeguda. |
| Setmana i equip | **Presents.** SVG/CSS en lloc d’Unovis és acceptable per al prototip i està explicat. La setmana té errors de representació; l’equip retalla la sobrecàrrega. |
| Llista ràpida a dalt, al costat de les tasques | **Compleix la disposició de dues columnes; no l’ambició de proximitat.** Queda massa avall, sobretot al mòbil. |
| Objectius compactes i visibles | **Compleix com a contingut desplegat**, però queda enterrat després de tota la llista personal. |
| Clients i resums plegats si són buits | **No respecta el criteri indicat:** tots dos estan plegats encara que contenen informació. |
| Mòbil: una columna, Ara i després sense desplaçar, agenda en llista | **Compleix en la captura 375 × 812.** Això no equival a tenir el dia visible d’un cop d’ull. |
| Estats amb color, icona i text | **Compleix als grups de tasques.** Falta l’estat als blocs; les etiquetes de càrrega de l’equip tenen text però no icona. |
| Alternativa textual a cada gràfic | **Incompliment greu a l’agenda d’escriptori.** Barra, objectius, setmana i equip sí que tenen text accessible al codi. |
| Accions confirmades des d’Avui | **Representació incompleta:** no es mostra com canviar l’estat, aprovar/rebutjar ni obrir l’assistent amb context. No penalitzo que els botons del prototip no executin operacions. |

**Problemes prioritzats**

Les referències següents corresponen a [index.html](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html).

| Prioritat | Lloc | Problema i correcció |
|---|---|---|
| **P0** | [L97](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:97), L268, L294 | **L’agenda desapareix per al lector en escriptori.** El gràfic té `aria-hidden="true"` i l’alternativa `display:none`. El comentari que promet una alternativa accessible és fals. Amagar la llista només visualment en escriptori i mostrar-la al mòbil. |
| **P1** | L176–187, L277–300 | **Les hores no quadren.** Els blocs sumen **6 h**, però la capçalera diu **5 h 30**. La sessió tancada d’1 h 15 més l’activa d’1 h 15 dona aproximadament **2 h 30**, no 2 h 10. Tampoc encaixa si «registrat» exclou la sessió oberta. Fer servir un únic exemple coherent i explicitar si el total inclou temps en curs. |
| **P1** | L62–63, L194–254 | **«Ara» és una piscina verda mig buida.** La graella l’estira fins a l’alçada de les sis alertes. El cronòmetre domina més que la decisió de treball. Reduir l’alçada del conjunt superior compactant atenció i evitant estirar «Ara»; fer més prominent tasca + pròxim compromís. |
| **P1** | L173–190, L216–254, L339 | **Al mòbil veus el present, però no el dia.** A la primera pantalla apareixen Ara, després, una alerta completa i part de la segona; no l’agenda. La llista ràpida arriba després d’alertes, agenda i set tasques. Compactar la capçalera i mostrar les primeres 2–3 alertes amb «Veure les N restants», mantenint l’ordre confirmat. No arreglar-ho amb lletra més petita. |
| **P1** | L83, L277–280 | **Els blocs ja tallen títols amb durades d’una hora.** Amb 10–15 minuts serien taques sense significat. Mantenir l’amplada temporal real i oferir una llista detallada visible o un detall accessible amb teclat/tacte. No dependre del hover ni eixamplar artificialment els blocs. |
| **P1** | L79, L92–95, L274–291 | **El conflicte és sobretot un contorn i una frase.** La correspondència entre carrils costa perquè les guies només són al planificat; «ara» també s’hi queda. Travessar tots els carrils amb guies i marcador, ressaltar l’interval exacte de conflicte i dibuixar subcarrils quan dos blocs coincideixin. Provar un cas real de solapament dins del mateix carril. |
| **P1** | L294–301 | **La llista mòbil no és equivalent al gràfic.** Omet el planificat de correu 9–10 i l’inici planificat de la fitxa a les 10. Barreja sessions i plans sense permetre reconstruir-los. Mostrar intervals i tipus explícits, agrupats quan calgui però conservant la informació. |
| **P1** | L54–56, L178–189 | **La barra convida a llegir «registrat = progrés del planificat».** Són magnituds diferents. Separar visualment planificació/capacitat i temps registrat, amb etiquetes directes; representar també capacitat desconeguda i excés de planificació. |
| **P1** | L359–368 | **La setmana amaga el que hauria d’explicar.** Divendres tapa completament la barra de disponibilitat de 6 h. A més, 9 h haurien de mesurar 81 unitats amb l’escala usada, però en mesuren 78. Fer barres agrupades o un marcador de capacitat visible, amb valors llegibles per dia. El `<desc>` accessible no resol la manca d’informació visual. |
| **P1** | L70, L93 | **Hi ha contrast insuficient en clar:** text secundari sobre rosa ≈ **3,8:1**; «ara» taronja sobre paper ≈ **3,2:1**. Són textos petits. Enfosquir el text secundari sobre alertes i usar tinta per a l’etiqueta «ara», reservant el taronja per al marcador. |
| **P1** | L106, L313–346 | **Caselles de 20 × 20 px sense àrea ampliada.** Les completades continuen dibuixant un quadrat buit; només el ratllat explica què ha passat. Ampliar l’àrea tàctil a 44 px, dibuixar el check i usar una semàntica consistent de checkbox o botó commutable. |
| **P1** | L205–208, L225–250, L313–334 | **Falta dissenyar el recorregut d’acció.** «Completa» ha d’aclarir què passa amb el temporitzador; «Mou», on porta; «Revisa», com permet aprovar/rebutjar. Afegir els estats de detall necessaris, canvi d’estat i assistent contextual abans de congelar l’spec. |
| **P2** | L249, L280, L300, L303, L321 | **El conflicte es repeteix massa**, especialment al mòbil: alerta, fila de l’agenda i nota immediatament posterior. Conservar avís prioritari + senyal local; eliminar la tercera explicació redundant. |
| **P2** | L150 | **El mòbil esborra el projecte de totes les tasques.** Amb títols genèrics es perd context operatiu. Mantenir-lo com a segona línia compacta quan sigui necessari per identificar la tasca. |
| **P2** | L128, L379–382 | **9 de 8 hores es dibuixa com 8 de 8.** El text salva la informació, el gràfic no. Dibuixar l’excés amb escala compartida i marcador de capacitat. «Ple» amb 7 de 8 també necessita un criteri clar; millor «1 h sense planificar». |
| **P2** | L389–398 | **Amagues un proper pas que és per avui.** Obrir clients quan hi ha accions rellevants; plegar quan sigui buit, segons la decisió confirmada. |

**Mode fosc, teclat i marca**

El mode fosc **no és un desastre de contrast**: text principal sobre paper ≈ **12,9:1**, secundari ≈ **6,1:1**, i motius d’alerta rosa amb l’opacitat aplicada ≈ **5,5:1**. El problema visible és la densitat de contorns clars i la poca jerarquia entre superfícies. Les línies de graella, molt tènues, tampoc ajuden a llegir les hores.

La marca està ben interpretada: DM Sans, pastís, vores, radis i ombra dura del botó principal. **El defecte és aplicar el mateix èmfasi a gairebé tot:** targeta, fila, badge, checkbox, gràfic. Reduir els marcs interns repetits preservaria el brutalisme suau i faria emergir les accions. L’halo taronja del conflicte —L91— convindria convertir-lo en contorn explícit, diferenciant-lo de l’ombra d’acció.

Hi ha bones bases de teclat: controls natius, `<details>`, etiquetes i `:focus-visible`. Però els múltiples «Obre», «Mira» i «Mou» necessiten noms accessibles contextuals. Els `href="#"` i botons inerts impedeixen validar destinacions, retorn del focus i resultat de les accions; **això és una limitació de la revisió, no un defecte del producte implementat**.

**Abans d’escriure l’spec canviaria cinc coses:**

1. Corregir l’alternativa accessible i totes les discrepàncies numèriques.
2. Compactar Ara + atenció fins que el dia aparegui molt abans al mòbil.
3. Resoldre blocs curts, solapaments, estats i equivalència entre agenda gràfica i textual.
4. Redibuixar barra del dia, setmana i sobrecàrrega perquè expliquin magnituds sense ambigüitat.
5. Afegir exemples sense temporitzador, sense capacitat coneguda i amb moltes incidències, més els recorreguts de les accions confirmades.

**No congelaria encara aquest prototip com a spec.** L’estructura serveix; la confiança en les dades i la rapidesa de lectura encara no.