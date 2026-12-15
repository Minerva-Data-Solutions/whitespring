# Veredicte · judici 03 · venciments al calendari (v0.40.0)

**Net de P1.** Cap P0 ni P1 confirmat: el P1 d'Astra (deixar anar a dimarts pot desar dijous) es confirma com a real, però Opus i Grok el classifiquen P2. Revisat: `158fa6a`. Informes: [1-blind](1-blind/) i [2-cross](2-cross/). Tots els punts confirmats del [judici 02](../02-code-ui-ux/verdict.md) estan corregits, excepte que al mòbil l'avís encara podia tapar el bloc nou (aquí sota).

Notes: escriptori 8,5 (clar i fosc), mòbil clar 8, mòbil fosc 7,5, iguals per als tres jutges. No arriben al 9: vegeu «Per a un 9».

## Confirmats (P2 i P3), corregits després del judici

| Prioritat | Troballa | Jutges | Correcció |
|---|---|---|---|
| P2 | Amb una mida de lletra del navegador diferent de 16 px (Chrome, Edge, Firefox) i la setmana entre ~768 i 1150 px, la graella i el càlcul de columna no coincideixen: deixar anar a dimarts desa dijous. La regla de 767 px ja hi era (2026-11-16) i ja dibuixava malament els blocs; aquesta branca hi afegeix l'alta. | Astra (P1), Opus, Grok | `--plan-cols` canvia a `48rem`, el mateix llindar que `md:`. Corregeix també el dibuix dels blocs. |
| P2 | Al mòbil, l'avís tapa el bloc nou que té el focus; i mentre és a la pantalla, no es pot deixar anar res a sota. | tots | El bloc deixa 8rem de marge a sota quan rep el focus (sota 1024 px); durant l'arrossegament els avisos no capturen el punter. |
| P2 | Regressió de `158fa6a`: mentre es desa el venciment deixat anar, la graella torna a acceptar gestos. | tots | Els gestos de la graella miren `pressed` i `saving`. |
| P2 | Regressió de `158fa6a`: el diàleg compartit (Tasques, fitxa) proposa un agent responsable com a propietari, amb l'identificador; desar falla amb `invalid_user`. | tots | Només es conserva la persona que porta nom (Planificació) o que és a la llista de persones. |
| P2 | Un canvi de dia fet durant la recàrrega de «Planifica» es desfeia en enfocar el bloc. | Grok, Opus | La vista es fixa en obrir el diàleg des de la pàgina. |
| P2 | La còpia que segueix el punter pot sortir de la pantalla (última columna, dit a la vora). | Astra, Opus | La posició es limita a la finestra. |
| P2 / P3 | Si la pàgina torna a carregar entre la premuda i el primer moviment, `onMove` llançava un `TypeError`. | Astra (P2), Opus (P3) | `onMove` surt si el gest no ha pogut començar. |
| P2 | Un final d'arrossegament aturat per un altre element (tirador de mida) no arribava a la finestra. | Astra | Els escoltadors de la finestra són en fase de captura. |
| P2 | L'esborrany pendent viatjava a la setmana o persona noves mentre es desava. | Astra, Grok | En canviar de vista, l'esborrany es retira encara que el desament continuï. |

## En disputa (no corregit)

- **Nom retallat a 1280 px** (Opus P3, Grok el deixa): es podria mantenir sencer pujant el llindar a 8,5rem, però la fila «Vencen» creixeria uns 80 px. Decisió del propietari.
- **L'avís del diàleg no diu la tasca ni la persona** (Astra P3): el diàleg ja les mostrava abans de desar.

## Desestimats

- «Planifica» sembla actiu mentre carrega (Grok): DaisyUI ja l'apaga (`aria-disabled`); retirat pel mateix Grok.
- La prova del dia no cobreix la vençuda planificada (Astra P3): comprovat a mà a 1024–1440 px al judici 02; la prova cobreix que la marca queda dins.

## Per a un 9

Segons els tres: la còpia no hauria de tapar el títol de l'esborrany i, a 1280 px, els noms llargs no haurien d'acabar en punts. Tots dos són decisions de disseny (mida de la fila), no defectes.
