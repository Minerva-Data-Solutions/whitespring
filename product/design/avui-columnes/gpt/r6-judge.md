**UI 6,5 · UX 5,5 · Claredat 6,5 · Llegibilitat 6 · Global 6/10.**

L’estructura compleix: panells de **520 px d’alçada**, vençudes i avui separats del futur desplaçable, agrupació per dia, controls conservats, objectius en taula ampla i setmana/equip en paral·lel. A 390 px, cada panell complet precedeix l’altre. Prioritat i metacontingut obligatoris es mantenen. CSS i gestors d’interacció revisats a `../gpt.html`.

Defectes, per impacte:

1. **Planificació amb un carreró sense sortida.** «Nou bloc» crea un bloc que després només permet consultar-lo; no corregir-lo ni retirar-lo. Afegir **Edita / Elimina** al detall i actualitzar cronologia i càrrega setmanal. Els blocs vinculats a tasques sí que admeten reprogramació.

2. **El formulari demana informació que descarta.** «Completa» un pas demana «Com ha anat», però el gestor ignora la resposta. Conservar-la en l’estat de la maqueta i permetre consultar-la després.

3. **Cronologia poc útil per decidir ràpid.** Títols i hores truncats; al mòbil, les etiquetes de les files marxen amb el desplaçament horitzontal. Fixar la columna de noms i mostrar **títol complet + interval** en activar cada bloc. Conservar les tres pistes i l’escala existents.

4. **Mòbil massa comprimit.** Metadades de 12 px amb interlineat 1,15 i quatre columnes competeixen dins cada tasca. Pujar les metadades a **13 px / 1,3**, donar més espai vertical i conservar els controls; absorbir l’espai al desplaçament interior, mantenint els 520 px.

5. **Massa aparença de graella de demostració.** Gairebé tot té el mateix pes: vores, separadors, títols i files. Atenuar separadors secundaris i reservar el contrast fort per **Ara, vençudes i accions**. Mantenir la prioritat, però donar a «Normal» menys pes que a «Prioritat alta».

**És una estructura correcta, però encara exigeix massa lectura i deixa incomplet el recorregut de corregir la planificació.**