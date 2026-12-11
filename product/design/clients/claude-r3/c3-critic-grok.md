Scores: UI 8.8 · UX 8.3 · Claredat 8.2 · Llegibilitat 8.7 · Global 8.5

Revisat `claude-r3.html`, les captures `r3-*.png` i un pas headless (390 i 1440, admin / finances / membre). El rebuig de `scrollTo(0, 0)` després de cada salt d'etapa és raonable: amb el focus sense scroll la pàgina ja no puja (Perdut queda a `left: 16`, `scrollY` 0) i forçar el dalt faria perdre qui ha baixat. La llista, les notes a Activitat, el cap de setmana i el focus en cancel·lar estan fets. El que impedeix el 9 és a les dues pantalles que es fan servir: al telèfon el Kanban ensenya un import tallat, i a Comercial el recompte i l'estat buit no diuen el que es veu.

## Mantenir

1. **Targeta del Kanban en tres blocs, amb el pas sencer.** Nom com a enllaç, «Completa» només si el pas és endarrerit o d'avui, «Planifica'n un» al buit, «10 dies a l'etapa» al peu, cap import a la targeta. Les cinc columnes arrenguen les targetes a la mateixa alçada. El membre no veu euros. «Més» és a la capçalera i, al telèfon, el servei actiu és la xip «Formació ×».
2. **Fitxa resolta per l'id, i Facturació que no suma dues vegades.** Capçalera amb Responsable i Contacte etiquetats. Perdut i En pausa són un sol graó amb els dies. «Per vèncer» 120 € i «Vençut» 5.550 € separats. Finances veu la pestanya en lectura; el membre no la veu i el pla li queda en %. L'activitat guarda la nota, el motiu i l'autor.
3. **«Mou a» compartit, i les setmanes de dilluns a diumenge.** Menú amb l'etapa actual («ara»), teclat, i Perdut plegat només a l'escriptori. Un pas de dissabte cau a «Aquesta setmana · fins al dg. 13». Cancel·lar «Perdut» torna el focus al «Mou a» del mateix client.

## Defectes (per impacte)

1. **Al telèfon, la columna del costat ensenya un import que no és el seu.** La columna fa `calc(100vw - 60px)` i en treu 28 px a propòsit. A 390, «En conversa» entra a `left: 356` i l'import «9.800 €» comença a x=369: en queden 21 px dins la pantalla. Es llegeix **9.8** / **en 1** / **Aj**, al costat de la targeta de Potencial. Un 9,8 no és 9.800 €. El paginador («1 de 6», «›») ja diu que hi ha més etapes; el retall no hi afegeix res i menteix.
   **Canvi:** al telèfon, la columna ocupa tot el tauler (`flex-basis` perquè la següent comenci a `left >= innerWidth`). Després del canvi, `[data-stage="talking"].getBoundingClientRect().left` és ≥ 390. El paginador es queda.

2. **«1 oberta» és el títol d'una oferta que ja no ho és, i l'estat buit menteix.** A Clínica Dental Mar la secció diu «Ofertes · 1 oberta» i la primera targeta és la guanyada de 3.600 €; l'oberta de debò (Idea, «Sense import») va a sota d'un segon títol «Obertes». La pestanya diu «1 oferta oberta» i no diu que n'hi ha una per preparar. Si es marca «Recerca d'usuaris» com a enviada i després com a guanyada, queden dues targetes «Pendent de preparar el projecte» i, a sota, «Cap oferta oberta.»
   **Canvi:** dues piles, cadascuna amb el seu recompte. «Per preparar · 1» (les guanyades sense projecte) i «Obertes · 1» (idea + enviada). La pestanya Comercial diu el mateix: «1 oberta · 1 per preparar», o només «1 per preparar» si no n'hi ha cap d'oberta. «Cap oferta oberta.» només es pinta quan les dues piles són buides.

3. **El dia que s'edita segueix sent el del navegador, i ja ve triat.** El hint «dv. 18 des.» hi és i s'actualitza, però el camp que es toca pinta `12/18/2026` (i `12/19/2026` a l'altra captura). A més, el valor per defecte és el divendres 18, set dies després d'avui, sense dir-ho; si es buida, `completeStep` el torna a posar (`f.get('nd') || '2026-12-18'`). Qui escriu el següent pas i confirma en programa un per al 18 sense haver-lo triat.
   **Canvi:** el text visible del camp és el `wday` («dv. 18 des.») o «Tria el dia» si és buit; l'`input type="date"` no es mostra (queda sota el botó i obre el picker). Al diàleg «Completa», Quan neix buit i, sense títol, no es crea pas. Al diàleg «Planifica», el defecte és el següent dia laborable, escrit «dl. 14 des.», no un divendres d'aquí a una setmana en format mes/dia/any.

4. **Un client que acaba de canviar d'etapa diu «0 dies a l'etapa».** Taller Mecànic Duran, mogut avui a Perdut, ho porta al peu. Es llegeix com un error de recompte.
   **Canvi:** si el compte és 0, el peu i el graó diuen «Avui», no «0 dies». A partir d'1, «1 dia a l'etapa» / «N dies a l'etapa», com ara.

5. **El «···» d'un pas descriu un menú, no l'obre.** A Propers passos i a «Més» de la capçalera del client, el clic mostra el toast «Menú: Edita · Converteix en tasca · Cancel·la el pas.» Els toasts d'«Obriria…» (nova oferta, nou client) poden quedar: anuncien una altra pantalla. Aquest no.
   **Canvi:** el mateix `role="menu"` que «Mou a», amb aquestes tres accions. Escape torna el focus al botó que l'ha obert.

## Preguntes per al propietari

Cap.
