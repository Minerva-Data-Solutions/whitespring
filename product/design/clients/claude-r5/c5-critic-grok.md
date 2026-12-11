Scores: UI 9.3 · UX 9.1 · Claredat 9.2 · Llegibilitat 9.3 · Global 9.2

Revisat `claude-r5.html`, les captures `r5-*.png` i un pas headless (390 i 1440, clar/fosc, admin i membre). Els sis retocs de la ronda 4 estan fets i no he vist regressió: el filtre «Desenvolupament a mida» ensenya Gestoria Ribes i Clínica Dental Mar i la suma de columna segueix sent idea + enviada; l'enviament diu un sol número («Enviada fa 9 dies», data sencera al títol i per al lector); «Cancel·la» de Perdut torna el focus a `#card-c12 .kc-move`; l'hora 12:30 es conserva, es canvia i es buida; completar deixa el focus al pas següent; «Etapa següent» es queda a la fletxa fins a Perdut. El rebuig de `scrollTo(0, 0)` en canviar d'etapa continua sent raonable (en tornar, `scrollY` es conserva). El contrast del text que he mesurat queda per sobre de 4,5:1 (el més baix, el valor de columna, 4,7).

## Mantenir

1. **Targeta del Kanban en tres blocs.** Nom com a enllaç, «Completa» només si el pas és endarrerit o d'avui, «Planifica'n un» al buit, dies a l'etapa al peu, «Projecte per preparar» quan toca, cap import a la targeta. A 390 la columna fa 358 px i la següent comença a 390. El membre no veu euros.
2. **Fitxa en dues piles, i Facturació que no suma dues vegades.** «Per preparar · N» i «Obertes · N»; «Cap oferta oberta.» només amb les dues buides. «Per vèncer» 120 € i «Vençut» 5.550 € separats. Finances veu la pestanya en lectura; el membre no la veu i el pla li queda en %.
3. **Dates, hora i retorn.** «Planifica» neix «dl. 14 des.»; «Completa» neix buit; «Edita» carrega «12:30» i només la perd amb «Sense hora». «‹ Clients» torna a la columna, al scroll i al nom. «Més» del telèfon és un botó, sense `aria-current`.

## Defectes (per impacte)

1. **Al telèfon, el títol que estàs editant es talla.** A 390, «Edita el pas» de «Trucar al Pere…» deixa el focus a `input[name=et]`: el camp fa 290 px i el text 300, `scrollLeft` és 0. A `r5-phone-step-edit-time.png` es llegeix «formaci» sense la ó. El mateix input el fan servir Planifica i Completa.
   **Canvi:** «Què cal fer» és un `textarea` de dues files (la mateixa vora, sense redimensionar), dins `stepFields`. La frase es llegeix sencera amb el diàleg obert.

2. **«Completa» del Kanban no diu l'hora.** El botó d'avui de Forn es diu «Completa el pas: Trucar al Pere per validar l'índex de la formació (avui)»; el d'Hotel Miramar, «(avui)». A la targeta es veu «Avui · 12:30» i «Avui · 16:30». L'`aria-label` substitueix el contingut, i l'hora desapareix.
   **Canvi:** si el pas té `time`, el parèntesi és `avui a les 12:30` (i `avui a les 16:30`). Sense hora, es queda «avui».

3. **Cancel·lar o convertir un pas de «Passos següents» salta al «Completa» de la capçalera.** Després de «Cancel·la el pas» a «Enviar el calendari de la formació» (`st-s9`), el focus és el «Completa…» de `.nextcard`, no la fila que queda. `stepAct` envia qualsevol cancel·lació de la fitxa a `.nextcard .btn-primary`. A Propers passos, el mateix camí enfoca el primer `···` de la llista (`main [data-move^="st-"]`), no la fila següent. Completar, que sí que es queda a la fila, ja està bé.
   **Canvi:** cancel·lar i convertir fan servir el mateix destí que `focusAfterComplete`: a `.osteps`, el «Completa…» de la fila següent o `#h-osteps` si no en queda cap; a Propers passos, el «Completa…» de la fila següent (o l'anterior, o el títol «Clients»).

4. **«Guanyada · 9 des.» no segueix la data de l'enviament.** A Clínica Dental Mar la xip és `day()` sense títol ni text per al lector (`ostate` del guanyat). Al mateix full, el pas diu «dc. 16 des.» i una enviada diu «fa 9 dies» amb «el dimecres 2 de desembre» al títol i dins `.sr`.
   **Canvi:** la xip guanyada usa el mateix patró: «Guanyada fa 2 dies», `title` i `<span class="sr">, el ${fullDay(o.wonOn)}</span>`. Les files de «Tancades» («Guanyada el 14 oct.») es queden com una frase.

5. **Un pas nou no pot tenir hora.** «Hora» només es munta si `'h' in init`, i això només passa a «Edita». «Planifica'n un» i el següent pas de «Completa» desen data i qui, mai `time`. Per posar les 12:30 a una trucada nova cal desar i tornar a obrir el pas.
   **Canvi:** `stepFields` sempre porta el `select` d'hora («Sense hora» el primer). En crear el pas, si n'hi ha, es desa `time`. No s'hi posa cap hora per defecte.

## Preguntes per al propietari

Cap.
