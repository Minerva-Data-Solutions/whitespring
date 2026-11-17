## Question

Com es repeteix un element de la llista ràpida (i, si cal, un objectiu): quins patrons (cada dia, dies laborables,
cada setmana un dia concret, cada mes, cada trimestre), quan neix la còpia següent (en fer l'anterior o el dia que
toca), què passa amb una repetició no feta (s'arrossega com les altres o la substitueix la següent), i com s'edita o
s'atura la sèrie?

## Done means

Hi ha regles de recurrència confirmades pel propietari que encaixen amb l'arrossegament i «Cal decidir» del tiquet 3.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-17)

## Blocked by

- Dies, arrossegament i ordre

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-17):

- **Patrons (llista fixa):** cada dia, dies laborables (dl–dv), cada setmana (dies triats), cada mes (un dia del mes
  o «l'últim dia»), cada trimestre i cada any, tots amb «cada N». Cap regla lliure a la UI.
- **Una repetició oberta alhora:** quan arriba la següent, la no feta queda com a «no feta» a l'historial i no
  s'arrossega ni va a «Cal decidir». Igual per a tots els patrons.
- **Objectius recurrents:** un objectiu es pot marcar per repetir cada setmana o cada mes; cada període neix un
  objectiu nou amb el mateix nom, mesura i meta, buit, i l'anterior passa a «Per tancar» com sempre. És diferent de
  «Porta'l», que s'emporta els elements oberts.

INICIAL (per a la spec):
- Les repeticions es materialitzen en llegir (com l'arrossegament, sense tasca nocturna): la sèrie guarda la regla i
  la data de l'última repetició creada; la de demà surt a la previsió dels 7 dies com a «prevista».
- Fer, moure o editar una repetició només la toca a ella; editar la sèrie (títol, regla, nota) s'aplica a partir de la
  següent; «Atura la repetició» acaba la sèrie i deixa la repetició oberta com un element normal.
- Moure una repetició a un altre dia no la treu de la sèrie; si la següent arriba abans que es faci, la substitueix
  igualment.
- Els dies laborables són dl–dv (sense calendari de festius: FUTUR).
- Esborrar una repetició pregunta «només aquesta» o «tota la sèrie».
