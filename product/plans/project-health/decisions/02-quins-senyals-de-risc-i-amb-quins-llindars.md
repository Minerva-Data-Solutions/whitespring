## Question

Quins senyals fan que un projecte estigui en risc i amb quins llindars, i d'on surt cadascun: pressupost consumit per
davant de l'avanç (què és «avanç» sense inferir-lo de les hores: tasques fetes sobre estimació, estimació pendent,
fites complertes?), fites vençudes, cap activitat (què compta: sessions, tasques, comentaris, actualitzacions) en N
dies, sol·licituds del client sense resposta en N dies, venciment del projecte passat o a prop amb feina oberta,
tasques bloquejades, bossa d'hores esgotada, cost incomplet. Quins són configurables per instal·lació i quins fixos.

## Done means

Hi ha una llista tancada de senyals, cadascun amb la seva font de dades, el seu llindar (o on es configura) i què passa
quan no es pot avaluar.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-01)

## Blocked by

- [La salut de projectes en eines comparables](./01-la-salut-de-projectes-en-eines-comparables.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-01): l'avanç és l'estimació feta sobre la total; entren tots quatre grups de senyals;
els llindars tenen valors per defecte que l'admin pot canviar a Configuració, iguals per a tota la instal·lació. Els
valors per defecte i el detall de cada senyal són INICIALS.

**Avanç** = minuts estimats de les tasques fetes ÷ minuts estimats de totes les tasques no cancel·lades. Les tasques
sense estimació no compten i se'n diu el nombre. Sense cap estimació, l'avanç és desconegut i els senyals que el
necessiten queden «no avaluable» (mai «en ordre»).

| Senyal | Font | Llindar per defecte | No avaluable quan |
|---|---|---|---|
| Pressupost per davant de l'avanç | minuts tancats ÷ minuts pressupostats (o cost conegut ÷ import acordat, només amb permís d'economia) contra l'avanç | consum ≥ avanç + 15 punts; o consum > 100 % | sense pressupost o sense avanç |
| Fita vençuda | fites amb venciment passat i tasques obertes | qualsevol | — |
| Venciment del projecte | data de venciment i estimació pendent | passat amb feina oberta; o a ≤ 7 dies amb > 20 % de l'estimació pendent | sense venciment |
| Inactivitat | sessions, tasques creades o canviades, comentaris i actualitzacions de l'equip | cap en 14 dies (projectes actius) | projecte en pausa o esborrany |
| Sol·licituds sense resposta | sol·licituds del client noves o en curs sense resposta de l'equip | > 3 dies laborables | sense portal ni sol·licituds |
| Tasques bloquejades | tasques en estat bloquejat i des de quan (historial de la tasca) | > 5 dies laborables | — |
| Bossa d'hores esgotada | saldo de la bossa del mes | saldo ≤ 0 | no és bossa d'hores |
| Cost incomplet | sessions sense valorar | ≥ 1 (només amb permís d'economia) | sense permís d'economia: no es mostra |

Els dies laborables segueixen la jornada de l'empresa i els festius (v0.19.0).
