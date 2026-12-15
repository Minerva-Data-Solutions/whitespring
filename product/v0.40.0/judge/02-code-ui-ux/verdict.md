# Veredicte · judici 02 · venciments al calendari (v0.40.0)

**No és net: 1 P1 confirmat**, ja corregit. Revisat: `c1fbd93`. Informes: [1-blind](1-blind/) i [2-cross](2-cross/). Els quatre P1 del [judici 01](../01-code-ui-ux/verdict.md) es confirmen corregits pels tres jutges.

## Confirmats

| Prioritat | Troballa | Jutges | Correcció |
|---|---|---|---|
| P1 | A la setmana (1024–1280 px), una vençuda planificada treu «Vençuda» i l'hora fora de la pastilla: tapa «Planifica» o entra al dia del costat. | Opus, Grok, Astra | La marca pot partir-se en línies dins la pastilla (`flex-wrap`). Comprovat a 1024, 1180, 1280 i 1440 px amb «Vençuda dt. 16:00»; l'e2e comprova que la marca queda dins. |
| P2 | Entre 1024 i 1100 px el nom només mostra 4 o 5 lletres. | Opus, Astra, Grok | Quan la llista fa menys de 6,5rem, «Planifica» baixa sota la pastilla i el nom té tota l'amplada. |
| P2 | Al mòbil, l'avís tapa la barra de pestanyes i el bloc nou. | tots | Al mòbil, fora d'un diàleg, els avisos van sobre la barra de pestanyes (a tota l'app). |
| P2 | Dins qualsevol diàleg, els avisos a dalt tapen els botons de la capçalera de la fitxa de tasca. | Opus, Astra | Desfet: els avisos tornen a baix, com abans. Amb un sol avís per alta, els botons del diàleg de planificar es veuen. |
| P2 | Després de «Planifica», si el bloc no és a la setmana que es veu, el focus cau al cos de la pàgina; el botó es desactivava a cada recàrrega i perdia el focus. | Opus, Astra | El botó ja no es desactiva (`aria-disabled` i espera); si el bloc no és a la vista, el focus es queda on era. |
| P2 | Una resposta lenta: la vista es mirava després del POST (avís amb una altra persona, torna al dia d'abans). | Astra, Grok | La vista i el nom es fixen abans del POST. |
| P2 | Un segon dit durant els 350 ms d'espera pot començar un gest a la graella. | tots | `pressed` cobreix tota la premuda; la graella no comença res mentre dura; `begin()` torna a comprovar `canStart()`. |
| P2 | Si la pastilla es torna a pintar o desapareix a mig gest, el gest es queda enganxat. | Opus, Astra | El moviment, deixar anar i cancel·lar s'escolten a la finestra durant la premuda, no a la pastilla. |
| P2 | Al tàctil, la còpia perd la classe que la posa sobre el dit. | Opus, Astra | `touch` és estat reactiu lligat a la plantilla. |
| P2 | La prova de «la marca diu el dia» passava digui el que digui. | Opus, Astra | Tasca pròpia sense blocs (`Preparar la retrospectiva`); es comprova el text exacte («dc. 20:45») i que la marca queda dins la pastilla. |
| P3 | El diàleg anuncia l'hora escrita i no la desada (nit de canvi d'hora). | Grok, Astra (Opus P3) | L'avís i el focus surten de `startsAt` de la resposta. |
| P3 | «Planifica» pot desar per a mi si la llista de persones del diàleg no ha carregat. | Astra (P1), Grok i Opus P3 | El diàleg conserva la persona rebuda i en mostra el nom encara que la seva llista no hagi arribat. |
| P3 | Dues pulsacions de «Planifica» amb respostes desordenades poden canviar la tasca i esborrar la nota. | Astra (P1), Opus i Grok P3 | Només compta l'última pulsació, s'invalida en canviar de setmana, persona o vista i en sortir, i mai substitueix un diàleg obert. |
| P3 | Inici de jornada a l'últim quart pot donar «24:00». | Astra, Opus | Com a molt 23:45 (prova). |
| P3 | Doble recàrrega després de «Planifica»; noms curts, `interface`, `g!`, ternari niat, `range` que n'amaga un altre; coma a `dueBlockOn`. | Opus, Astra | Corregit: una recàrrega, noms complets, `type`, `edgeDepth()`, `slot`, «planificada el {day}, a les {time}». |

## En disputa

- **Desplaçar la pàgina per arribar a les últimes hores en un sol gest** (Astra A4, P2): els altres dos no la sostenen; les hores es desplacen soles fins a mitjanit dins la zona que es veu. No es corregeix.
- **Si falla la lectura del dia, avisar abans de suggerir l'hora** (Astra A6, P2): sense suport dels altres; desar ja avisa del solapament. No es corregeix.

## Desestimats

- Icona de 14 px a «Planifica» (Grok): la mateixa mida que la resta de botons petits; objectiu de 24 px complert.
- Esborrany opac i còpia sobre el títol (Opus, Grok): P3 de gust, sense defecte.

## Notes

| Pantalla | Opus | Grok | Astra |
|---|---:|---:|---:|
| Escriptori clar | 8 | 7,5 | 8 |
| Escriptori fosc | 8 | 7,5 | 8 |
| Mòbil clar | 7,5 | 7,5 | 7,5 |
| Mòbil fosc | 7 | 7 | 7 |

Per a un 9: la pastilla vençuda planificada sencera (fet), l'avís fora de la barra del mòbil (fet) i el nom llegible a 1024 px (fet).
