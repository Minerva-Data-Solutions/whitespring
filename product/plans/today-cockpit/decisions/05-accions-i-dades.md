## Question

Què es pot fer directament des d'Avui sense sortir (iniciar/aturar temps, completar, replanificar, aprovar, respondre, afegir a la llista ràpida, demanar a l'assistent), com es refresca (en entrar, en tornar a la pestanya, en directe) i com s'exposa per API: ampliar `GET /api/v1/today` o un endpoint nou que retorni tot el dia calculat al servidor.

## Done means

Està decidit què s'hi pot fer, com es manté al dia i el contracte de l'API.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-04)

## Blocked by

- [Què hi ha a Avui i en quin ordre](./03-que-hi-ha-a-avui-i-en-quin-ordre.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-04): totes les propostes per defecte.

- **Accions des d'Avui:** iniciar, aturar i canviar el temporitzador; completar i canviar l'estat d'una tasca; completar i
  afegir a la llista ràpida; aprovar o rebutjar una proposta; obrir l'assistent amb context. Replanificar arrossegant
  queda a Planificació.
- **Refresc:** en entrar, en tornar a la pestanya i després de cada acció; sense temps real. El comptador només pinta
  l'hora del servidor.
- **API:** `GET /api/v1/today` ampliat amb tot el dia calculat al servidor (ara, atenció, línia del temps, càrrega,
  tasques), també eina MCP; `GET /api/v1/today/team` per a l'admin.
- **Dades noves:** estat de la tasca a cada bloc, projecció d'urgències amb àmbit i acció, projecció diària d'equip. Les
  franges de jornada queden FUTUR: els forats lliures es calculen des de l'inici de la jornada.
- **Prototip:** HTML amb dades d'exemple, escriptori i mòbil, i una ronda del jutge abans de l'spec (tiquet 06).

### Revisió després del prototip (CONFIRMAT pel propietari, 2026-12-04)

Substitueix «Replanificar arrossegant queda a Planificació»: **es replanifica des d'Avui**, per a canvis d'última hora
i per a altres dies ([tiquet 06](./06-prototip.md)).

- **Tres camins equivalents:** arrossegar (moure) i la vora dreta (durada); teclat sobre el bloc (fletxes 15 min,
  Maj+fletxes durada, Retorn opcions); diàleg «Mou» (dia, inici, durada, conflictes del dia de destinació, «Treu del
  dia»). Al mòbil, només el diàleg. Una sola regla de franja per als tres.
- **Per programar:** tasques d'avui sense bloc pendent; s'arrosseguen a la línia del temps o s'obren amb un clic.
- **Passat i en curs:** un bloc passat no fet es reprograma; d'un bloc començat només es mou o es treu el que queda,
  i el que ja ha passat es conserva. Mai es toca el temps registrat ni s'atura el temporitzador.
- **Desfés** de l'última acció (i les anteriors de la mateixa visita) amb un avís persistent i ⌘Z.
- **Els esdeveniments del calendari extern no es mouen des d'Avui** (INICIAL; és una pregunta per a més endavant).
- **Ara** també té en compte el calendari: si ara hi ha una reunió, ho diu i suggereix per després.
