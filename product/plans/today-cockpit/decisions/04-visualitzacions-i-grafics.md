## Question

Quines visualitzacions fan Avui «molt visual»: línia del temps del dia (blocs, sessions, reunions, ara), hores planificades i fetes contra disponibles, progrés d'objectius i de la llista ràpida, càrrega de la setmana, estats per color i text; quines es fan amb Unovis i quines amb HTML/CSS; com es veuen al mòbil, i l'alternativa textual de cada gràfic (A19).

## Done means

Està decidit quins gràfics i elements visuals hi ha, amb quina eina i com són accessibles.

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

- **Línia del temps del dia:** proporcional, amb «ara», carrils de blocs, sessions reals i ocupació del calendari (sense
  títols), solapaments dibuixats i forats lliures; en HTML/CSS com el calendari de Planificació, no amb Unovis.
- **Barra del dia:** disponible, planificat i registrat per separat; sense jornada, «desconeguda» (mai 0); cap anell
  «fet/jornada» (seria control de presència).
- **Unovis:** per a la càrrega de la setmana (barres per dia) i per a «L'equip avui». Amplia la decisió
  [accounting 19](../../accounting/decisions/19-biblioteca-de-grafics-i-inici-d-akaunting.md), que la limitava a l'Inici de
  comptabilitat; depèn de fusionar el PR #6.
- **Estats:** color, icona i text alhora.
- **Alternativa textual:** cada gràfic té una llista o una frase equivalent per a lectors de pantalla.
- **Mòbil:** una columna; «Ara» i el pròxim compromís sense desplaçar; la línia del temps com a llista.

### Revisió després del prototip (CONFIRMAT pel propietari, 2026-12-04)

- **Línia del temps:** un carril de planificat per cada nivell de solapament (cap bloc amagat; 1 carril si no n'hi ha),
  bandes de conflicte (bloc vs calendari i bloc vs bloc) i un xip «⚠ N conflictes» amb el detall i «Mou». Els blocs
  massa estrets per al nom duen una etiqueta a fora amb nom i durada; si tampoc hi cap, una línia sota la línia del
  temps les llista. Un color per projecte, coherent a tota la pàgina.
- **Barra del dia:** dins d'Ara, amb «Registrat» i «Blocs pendents: X de franja» (la unió de franges pendents, sense
  comptar solapaments; no és la suma de durades).
- **La teva setmana i L'equip avui** amb Unovis (es manté); l'equip amb la mateixa escala física per a totes les
  persones; la setmana avisa de cada dia per sobre de la jornada i té la llista completa dels cinc dies per a lectors.
- **Mòbil:** l'agenda textual amb el passat plegat i les sessions fetes sota el seu bloc (sense files repetides).
