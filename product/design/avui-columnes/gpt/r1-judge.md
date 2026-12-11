**UI: 6/10 · UX: 5/10 · Claredat: 6/10 · Llegibilitat: 7/10 · Global: 5,5/10**

La shell és coherent i els dos temes són llegibles, però l’Avui sembla un inventari comprimit: una persona ocupada encara ha de decidir on mirar i què fer primer.

**Defectes, per impacte:**

1. **La cronologia no representa el temps.** Els blocs estan amuntegats a l’esquerra, sense correspondència amb les hores; «Fet» i «Calendari» són text. **Correcció:** recuperar la cronologia existent amb posició i amplada temporal reals. Aquesta versió comunica una precisió falsa.

2. **Les columnes no resolen el requisit principal.** A la captura fan aproximadament **576 px**, no 520. Tasques talla el contingut després de «Dc. 16 des.» i no permet comprovar les dues setmanes ni la fixació de vençudes i avui. **Correcció:** dues columnes de 520 px; vençudes i avui sempre visibles, futur amb scroll propi i agrupació per dia durant catorze dies.

3. **En mòbil es perd el focus de la jornada.** Els passos d’avui amb clients arriben després de tota la llista de tasques. **Correcció:** en apilar a 390 px, mostrar primer vençudes i avui de les dues llistes; després, els futurs.

4. **Controls conservats, però massa estrets.** «Completa…» i «Preparad…» són etiquetes amputades; els controls pressionen el text al mòbil. **Correcció:** reservar amplada suficient i passar les accions a una segona línia quan calgui. Cap acció truncada.

5. **Soroll abans de treballar.** «Proposta de GPT…», la nota del jutge i el selector de tema ocupen una zona privilegiada. «Normal» es repeteix sense ajudar. **Correcció:** retirar el metacontingut de la maqueta i mostrar només prioritats excepcionals; convertir l’avís superior en accessos als elements afectats.

6. **Acabat artificial.** Massa caixes arrodonides, bandes i separadors amb el mateix pes; els gràfics setmanals semblen provisionals. **Correcció:** reduir contorns, donar protagonisme als títols de feina i reutilitzar els components visuals existents.

**El que sí funciona:** objectius en taula ampla, setmana i equip en paral·lel a escriptori, apilat mòbil i estructura general de la shell. Però la fidelitat de la cronologia i la jerarquia operativa encara no passen.