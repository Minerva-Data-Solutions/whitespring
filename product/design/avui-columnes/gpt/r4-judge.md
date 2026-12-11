**Global: 5,5/10.** L’estructura compleix bona part de l’encàrrec; el recorregut de planificació encara perd coherència.

| UI | UX | Claredat | Llegibilitat | Global |
|---:|---:|---:|---:|---:|
| 6,5 | 4,5 | 6 | 6 | **5,5** |

CSS i gestors d’interacció revisats a `../gpt.html`; no executats al navegador. **Compleix:** panells de **520 px d’alçada**, apilats complets a 390 px, futur agrupat per dia, controls conservats, objectius en taula ampla i setmana/equip en paral·lel a escriptori. Prioritat, autoria, registre i tema es mantenen obligatòriament.

Defectes per impacte:

1. **Planificar trenca la coherència visual.** Les hores setmanals no s’actualitzen; un bloc nou independent obre el detall incorrecte «08.00–08.45 · Temps registrat». **Correcció:** representar tots els blocs amb data, inici i final compartits; recalcular setmana i obrir el bloc real en clicar-lo.

2. **A mòbil, “Vençudes” i “Avui” no queden íntegrament visibles.** `.pin` limita l’alçada al 70% i introdueix un segon desplaçament dins del panell. **Correcció:** compactar aquestes cinc files perquè càpiguen, mantenint prioritat i controls; reservar el desplaçament al futur dins dels 520 px.

3. **La cronologia mostra peces, però explica poc.** «08.00–…», «Preparar el ll…» i «11.00 · Segui…» obliguen a investigar. **Correcció:** conservar escala i carrils, però mostrar títol i interval complets en un detall accessible per clic, teclat i tacte, també als blocs inicials.

4. **Completar fa desaparèixer la tasca sense retorn.** Checkbox, “Feta” i “Cancel·lada” eliminen immediatament la fila. **Correcció:** confirmació breu amb «Desfés» i missatge diferenciat entre completar i cancel·lar.

5. **Els controls dominen les tasques a 390 px.** El títol queda encaixonat i el metatext es fragmenta. **Correcció:** disposar títol i metadades en una primera línia ampla, amb els controls alineats sota; ajustar espais per resoldre també el punt 2.

6. **Acabat massa uniforme i artificial.** Targetes, contorns i botons tenen gairebé el mateix pes; “Ara” no destaca prou. **Correcció:** reforçar «Comença», suavitzar controls secundaris i separadors. Mantenir autoria, registre i tema en una franja compacta: són requisits, no soroll prescindible.

La shell resulta recognoscible, però la fidelitat exacta a l’original no es pot certificar només amb aquestes captures. No penalitzo l’absència d’integració de producció; sí les contradiccions del recorregut simulat.