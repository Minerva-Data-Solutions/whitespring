## Question

Com queda la pàgina Avui sota la línia del dia: dues columnes (tasques i propers passos amb clients, amb ordre temporal i
scroll), objectius a tota l'amplada i, a baix, la setmana i l'equip?

## Done means

El propietari ha triat una maqueta (Grok 4.7, GPT 6.2 Astra o Claude, iterades amb un jutge) i queda dins de la v0.38.0.

## Type

prototype

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-11)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Encàrrec del propietari (2026-12-11, xat amb captura): passar de tres columnes a dues. CONFIRMAT:

- **Columnes:** «Tasques» i «Els meus propers passos amb clients», de la mateixa alçada fixa (~520 px) amb scroll intern.
- **Ordre de cada llista:** «Vençudes» (marcades, amb el dia) → «Avui» → les dels propers 14 dies agrupades per dia, i
  «Veure-les totes a Tasques»; vençudes i avui queden fixes a dalt mentre la resta fa scroll.
- **A sota:** «Els meus objectius» a tota l'amplada; a baix de tot, «La teva setmana» (esquerra) i «L'equip avui» (dreta).
- Tasques marcades en paral·lel no surten com a conflicte ([08](../../offer-to-project/decisions/08-prototip-del-flux.md), resposta 1).

Maquetes en marxa a `product/design/avui-columnes/`.

Tancat (2026-12-11). Maqueta validada: [avui-columnes/claude-r6.html](../../../design/avui-columnes/claude-r6.html)
(6 rondes; crítics GPT 8,8–9,1 i Grok 8,5; el propietari accepta per sobre del 8,5). Valors (INICIAL):

- Alçada màxima de cada columna: 600 px (no 520), files amb l'alçada real.
- Desplaçament normal (sense ajustos automàtics); la vora de dalt de cada part és una franja opaca i fixa amb el dia i
  «↑ N … més amunt»; a baix, un recompte amb direcció, nombre i dies («↓ 9 tasques més avall · dl. 14–dc. 23 des.»).
- «Programa» reserva la primera hora lliure; sense hores, «Planifica un altre dia». Les hores planificades surten dels
  blocs del dia.
- Tancar un objectiu demana resultat (Assolit / Parcial / No assolit / Descartat) i nota; la capçalera mostra només el
  resultat.
- Pendent dels crítics, a resoldre a la construcció: reservar alçada perquè sota la franja quedi sempre una fila
  llegible al mòbil; cada nom enllaça el seu detall; «Capacitat de l'equip» diu «Avui» si calcula amb les hores d'avui.
