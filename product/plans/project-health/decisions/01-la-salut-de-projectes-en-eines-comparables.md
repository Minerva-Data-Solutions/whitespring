## Question

Com resolen la salut o el risc dels projectes les eines comparables (Productive, Teamwork, Asana Portfolios, monday,
Float, Kantata, Accelo, Harvest/Forecast, Wrike, Linear Projects): quins senyals fan servir, amb quins llindars, com
mesuren «l'avanç» sense fer-ho amb les hores, si l'estat és automàtic o declarat per una persona, com es veu una
cartera, si es pot reconèixer o silenciar un risc, i què n'exposen per API.

## Done means

Hi ha un asset amb fonts primàries que respon aquestes preguntes per a cada eina i en treu patrons per decidir.

## Type

research

## Status

closed

## Claimed by

agent de recerca (2026-12-01)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Asset: [01 — La salut dels projectes en eines comparables](../assets/01-la-salut-de-projectes-en-eines-comparables.md).

- Dues famílies: estat **declarat** per una persona (Asana, Linear, Teamwork, Kantata, monday) o **calculat** per
  regles (Wrike, Accelo, l'informe de Teamwork). Cap fórmula les combina; es mostren juntes o el càlcul vigila el
  declarat (Linear: «Update missing»).
- Vocabulari: en ordre / en risc / fora de pla, i un estat gris (en pausa o sense dades). Kantata separa calendari,
  abast, pressupost i client.
- Senyals calculats: consum de pressupost, vençuts, inactivitat (Accelo 3 i 7 dies), desviació de calendari (Wrike
  >25 %), actualització que falta. Llindars de pressupost típics: 50 % i 80 %.
- Avanç sense hores: % de tasques fetes (o de punts, amb les en curs a ¼); Wrike compara avanç real amb el previst pel
  temps passat.
- Cap eina documenta com reconèixer o silenciar un risc calculat; cap API retorna el motiu d'un risc calculat; cap fa
  de les sol·licituds del client sense resposta un senyal (diferencial per a Whitespring).
