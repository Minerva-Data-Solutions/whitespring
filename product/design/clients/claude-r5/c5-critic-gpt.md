Scores: UI 9,4 · UX 9,0 · Claredat 9,3 · Llegibilitat 9,3 · Global 9,2

## Mantenir

- Al Kanban de 390 px es veu una etapa sencera. La fletxa conserva el focus en avançar i el selector el rep a l’extrem. Conservar la posició vertical evita perdre la targeta de vista.
- Separar «Per preparar» d’«Obertes» permet trobar Clínica Dental Mar pel servei sense tornar a sumar l’oferta guanyada. A la llista, posar l’import i el recompte en dues línies també fa llegible el cas d’import parcial.
- «Edita el pas» conserva les 12.30 h quan es canvia el dia. Després de completar un pas, el focus continua a la llista. A les ofertes, mantenir l’antiguitat visible i la data exacta accessible és una resolució raonable de la repetició de la ronda 4.

## Defectes (per impacte)

1. **El proper pas canvia segons la vista.** Amb dos passos del mateix client el mateix dia, un a les 12.30 h i un sense hora, «Propers passos» posa primer la trucada. La fitxa i la targeta prioritzen el pas sense hora. Compartir el criteri d’ordenació entre les tres vistes, amb els passos sense hora al final del dia, perquè «Completa…» actuï sobre el mateix pas.
2. **Planificar una trucada amb hora exigeix obrir dos diàlegs.** «Hora» només apareix a «Edita el pas». Oferir «Hora (opcional)» tant a «Planifica’n un» com al següent pas de «Marca’l com a fet», inicialment sense hora, i desar-la amb el dia en la mateixa operació.
3. **Tornar de la fitxa enfoca un altre pas del mateix client.** Reproduït en Chromium a 390 px. Obrint Forn Sant Pere des de «Revisar les fotos de producte amb la Marta» (22 des.), «‹ Clients» envia el focus a «Trucar al Pere» (11 des.). Desar també l’identificador del pas d’origen i enfocar l’enllaç de la seva fila en tornar. Conservar el retorn actual per client al Kanban.
