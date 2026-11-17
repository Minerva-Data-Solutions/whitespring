## Question

Com funciona la llista en el temps: quins dies es veuen a Avui (només avui, avui + propers, la setmana), com
s'arrossega el que no s'ha fet (automàticament a mitjanit de la zona de l'empresa o en obrir Avui; es marca «arrossegat
N dies»; hi ha un límit o una revisió), com s'ordena dins del dia i com es mou d'un dia a un altre amb teclat, i què
passa amb els fets (es queden visibles, s'arxiven)?

## Done means

Hi ha regles de dies, arrossegament, ordre i elements fets confirmades pel propietari, amb l'alternativa de teclat.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-17)

## Blocked by

- Element de la llista ràpida

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-17):

- **Arrossegament automàtic i marcat.** Un element obert d'un dia passat surt a avui amb «arrossegat N dies»; conserva
  el dia que estava previst. Es calcula en llegir la llista (dia civil de la zona horària de l'empresa), sense cap
  tasca nocturna.
- **Acumulació:** després de 5 dies arrossegant-se, passa al grup «Cal decidir» amb tres sortides: tornar-lo a
  planificar, deixar-lo sense dia o esborrar-lo. Mai s'arxiva ni s'esborra sol.
- **Dies visibles a Avui:** avui desplegat i els propers 7 dies plegats amb el nombre d'elements; «Sense dia» en un
  grup a part, plegat.
- **Moure i reordenar:** arrossegar dins del dia i a un altre dia; amb teclat, Alt+↑↓ reordena (focus a l'element i
  anunci); menú «Mou…» a cada element: Avui, Demà, Dilluns vinent, Sense dia, Tria data. Moure'l a mà reinicia el
  comptador d'arrossegament.
- **Fets:** es queden al seu dia, ratllats i al final, i es poden desfer; l'endemà ja no surten a Avui. Historial
  «Fets» filtrable per dia.

INICIAL (per a la spec): el dia previst original (`plannedOn`) i el dia actual (`day`) són camps separats; «arrossegat
N dies» = avui − `day` mentre és obert, i en moure'l a mà `day` canvia. Ordre manual per `position` dins de cada dia.
