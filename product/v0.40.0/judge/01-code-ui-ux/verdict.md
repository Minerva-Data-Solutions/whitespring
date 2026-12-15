# Veredicte · judici 01 · venciments al calendari (v0.40.0)

**No és net: 4 P1 confirmats.** Tots quatre ja estan corregits a l'arbre de treball (vegeu «Correcció»). Revisat: `d798c21`. Informes: [1-blind](1-blind/) i [2-cross](2-cross/).

## Confirmats (dos o tres jutges)

| Prioritat | Troballa | Jutges | Correcció |
|---|---|---|---|
| P1 | A la setmana, la pastilla perd el nom de la tasca («▲ Re… 11:00») i pot perdre «Vençuda». | Opus, Grok, Astra | El nom té la seva línia; «Vençuda» i l'hora baixen a sota quan la columna és estreta (consulta de contenidor, `main.css`). |
| P1 | La zona de deixar anar i el desplaçament automàtic fan servir tota la caixa de les hores: la barra de pestanyes del mòbil accepta un bloc i la vora de baix queda fora de la pantalla. | Opus, Astra, Grok | `aim()` només accepta un punt que `elementFromPoint` troba dins la graella; `visibleHours()` retalla la banda a la part visible (sense barra ni capçalera). |
| P1 | En canviar de persona o de setmana, les pastilles anteriors segueixen actives i poden planificar per a la persona nova. | Grok, Astra (Opus P3) | Cap gest ni «Planifica» mentre carreguen blocs, ocupació o venciments (`calendarReady`); canviar de setmana, persona o vista cancel·la el gest; «Planifica» descarta la resposta si la pàgina ha canviat. |
| P1 | «Planifica» des d'una altra setmana tracta avui com un dia buit. | Grok, Astra (Opus P2) | `takenOn()` llegeix blocs i ocupació del dia de destí per a la persona mostrada. |
| P2 | Fins a tres avisos per alta; dins el diàleg tapen els botons al mòbil. | tots | Un sol avís (`useBlockCreatedToast`); dins un diàleg, la pila va a dalt. |
| P2 | La còpia tapa l'hora exacta. | tots | La còpia porta l'interval; amb el dit, va a sobre del dit. |
| P2 | Desplaçament automàtic massa ràpid i zona que tapa les 09:00. | Opus, Grok, Astra | Velocitat per temps (120–720 px/s), banda de 40 px, espera de 250 ms i només un cop el punter ha estat dins les hores. |
| P2 | L'hora queda enrere després d'un desplaçament sense moure el punter. | tots | Es recalcula en cada desplaçament de les hores i amb el punt on es deixa anar. |
| P2 | Un segon dit pot acabar o redirigir el gest del primer, o començar-ne un altre. | Astra, Grok (Opus P3) | `pointerId` a cada esdeveniment; cap gest de la graella mentre hi ha un venciment a la mà, i al revés. |
| P2 | Captura perduda, Esc o sortir de la finestra deixen el gest o el bloqueig de clic enganxats. | tots | `lostpointercapture`, `blur` i el canvi de vista acaben el gest; només es bloqueja el clic de la pastilla. |
| P2 | Una resposta lenta torna al dia d'abans. | tots | `showCreated` no mou res si la persona, la setmana o el dia han canviat. |
| P2 | L'hora suggerida pot no ser un quart o ser ocupada; la prova de les 23:50 fixava les 23:00. | tots | `freeHour`: quarts, cerca amb `firstFree`; sense forat, el primer quart cercat (mai una hora passada); sense una hora abans de mitjanit, l'inici de jornada. |
| P2 | Nit de canvi d'hora: desa les 03:30 i en diu 02:30. | tots (Opus P3) | L'avís diu l'hora que ha desat el servidor. |
| P2 | El `title` de la pastilla no explica l'hora. | tots | El `title` porta la frase («planificada a les…»). |
| P2 | Missatge de solapament «un altre teu» en crear per a un company. | tots | Text neutre (`createdOverlap`). |
| P2 | Teclat: després de «Planifica» no s'enfoca el bloc nou. | Astra, Grok (Opus refuta el P1) | El diàleg retorna l'identificador i la pàgina enfoca el bloc. |
| P2 | Proves amb falsos positius. | tots | Lliscar desplaça de veritat, venciment intacte rellegint la tasca, hora suggerida fixa, focus amb teclat, desplaçament a la vora visible. |
| P3 | Frase del dia en majúscula, «Moure un bloc» al diàleg, còpia vençuda neutra, ajuda sense «mantén premut», segona alta en curs, comentaris i paràmetre sobrer, `catch` sense registre. | tots | Corregits (dia en minúscula, `planUnchanged`, `late` a la còpia, `dueDragHint`, `saving` bloqueja un gest nou, `columnAt` amb quatre paràmetres, `console.error` només amb el codi). |

## En disputa

Cap que calgui portar al propietari.

## Desestimats

- **La marca compta blocs passats** (Opus F8): els tres coincideixen a la segona ronda que l'especificació diu «el primer bloc de la setmana». Es manté.
- **«Desfés» a l'avís**: fora de l'especificació; el bloc nou té el focus i s'esborra des d'allà.
- **Prova en un iPhone físic com a condició**: cap error de WebKit demostrat.
- **Extreure el gest de la pàgina abans de corregir**: fet després (`useDueDrag`).

## Notes

| Pantalla | Opus | Grok | Astra | Què falta per a un 9 |
|---|---:|---:|---:|---|
| Escriptori clar | 6,5 | 6 | 6,5 | Nom llegible a la setmana; interval sencer a la còpia. |
| Escriptori fosc | 6,5 | 6 | 6,5 | Igual. |
| Mòbil clar | 6 | 6 | 6 | Un sol avís; arribar a tota la tarda; no deixar anar a la barra. |
| Mòbil fosc | 6,5 | 6,5 | 6,5 | Igual. |

## Verificació pròpia dels P1

- Pastilla: reproduït a les captures `desktop-*-1-rest`.
- Barra de pestanyes: les hores fan `h-[calc(100vh-15rem)]` i la pàgina es desplaça; a 375 × 812 la caixa passa per sota la barra fixa (llegit al codi; Opus i Astra ho van mesurar).
- Persona: `useFetch` manté les dades anteriors mentre torna a carregar (comportament de Nuxt).
- Una altra setmana: `takenOn` d'abans només mirava `placed` de la setmana mostrada.
