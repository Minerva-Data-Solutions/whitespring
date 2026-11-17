# Changelog — v0.11.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **no publicada** (spec feta, per construir).

## [Unreleased]

### Added

- Llista ràpida i objectius: a Avui, una llista privada de coses petites per dia que s'arrossega sola, es repeteix i es pot convertir en tasca, i objectius setmanals o mensuals d'empresa o personals amb progrés, tancament i resum de cada període ([brief](../features/quick-list-goals.md)).
- Llista ràpida a Avui (OR-1): sota el temporitzador, una llista privada (ningú més la veu, tampoc l'administració) per apuntar coses petites amb una línia i Retorn, amb dia opcional, nota i enllaç a un client o projecte. El que no s'ha fet passa sol a avui amb «arrossegat N dies»; als 5 dies va a «Cal decidir» (planificar, sense dia o eliminar). Avui desplegat, els 7 dies següents, «més endavant» i «sense dia» plegats. Es reordena arrossegant o amb Alt+↑↓ i es mou de dia amb «Mou…». Els fets queden ratllats al seu dia i es consulten a «Fets». API `/api/v1/quick-list`, `/quick-items`. Migració 0031.
- Repeticions (OR-2): un element es pot repetir cada dia, els dies laborables, cada setmana (dies triats), cada mes (un dia o l'últim), cada trimestre o cada any, sempre «cada N». Només n'hi ha una d'oberta alhora: si no es fa, la següent la substitueix i queda com a «no feta» a l'historial, sense apilar-se ni anar a «Cal decidir». La de l'endemà surt com a «prevista». Editar pot aplicar-se a les repeticions següents; es pot aturar o esborrar només una o tota la repetició. API `/api/v1/quick-series`. Migració 0032.
