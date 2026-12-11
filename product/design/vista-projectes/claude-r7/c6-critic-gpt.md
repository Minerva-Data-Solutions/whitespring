Scores: UI 9.5 · UX 9.3 · Claredat 9.4 · Llegibilitat 9.5 · Global 9.4

## Mantenir

- A Projectes, conservar el contorn del termini i la franja de tasques fetes. A 390 px i amb la finestra avançada dos mesos, Migració del CRM conserva les dues dates fins i tot quan la barra seria massa curta. El peu resol el tall sense rètol flotant ni botó de llegenda. Les dates de les dues tasques de la mostra d’un sol dia ja coincideixen amb l’entrega.
- A Equip, conservar la revisió a la fila de qui ha d’actuar i les fetes plegades. La data de finalització acompanya cada tasca feta i es conserva en obrir-ne la fitxa, amb el venciment etiquetat per separat.
- A 390 px, mantenir els noms accessibles de CSV i de les accions de creació. Amb «Només incidències», els segments mostren i anuncien un únic recompte.

## Defectes (per impacte)

1. **El projecte desplegat encara anuncia «Mostra les tasques».** Tant a la cronologia com a la targeta mòbil, el nom accessible acaba amb aquesta ordre fins i tot amb el desplegable obert. Treure la frase fixa d’«a11yName» i conservar «aria-expanded» perquè anunciï l’estat real.
2. **La targeta mòbil repeteix el termini quan l’inici queda fora de finestra i el projecte no té entrega.** A 390 px i amb «win=2», Campanya de primavera diu «inici 30 de nov., sense entrega» i tot seguit «Inici el 30 de nov., sense data d’entrega». Conservar la primera línia i fer que la segona digui «Inici anterior als mesos visibles».
3. **La capçalera de persona perd el context del recompte filtrat.** Amb «Només incidències» actiu, la fila de Jordi diu «0 per fer · 2 en marxa», com si fos tota la seva càrrega. En aquest estat, etiquetar el resum «Incidències: 0 per fer · 2 en marxa».
