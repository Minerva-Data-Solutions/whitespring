## Question

Com resolen Float, Runn, Resource Guru, Teamwork, Forecast, Asana (Workload), ClickUp, Monday (Workload), Productive.io i Toggl Plan posar un total d'hores a una tasca i repartir-lo en dies: hores per dia sense hora d'inici o blocs amb hora; repartiment manual, uniforme entre dues dates o automàtic segons la capacitat; dies laborables i festius; què passa quan canvia el total, les dates o la persona; com conviu amb el temps registrat (hores restants); on es veu (fitxa, calendari, càrrega); i com ho fan accessible sense arrossegar?

## Done means

Asset amb la comparativa amb fonts primàries, els patrons que es repeteixen i una proposta concreta per a Whitespring que encaixi amb blocs, càrrega i sessions.

## Type

research

## Status

closed

## Claimed by

Claude (subagent de recerca, 2026-11-18)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

Asset: [01-repartiment-d-hores-en-eines-comparables](../assets/01-repartiment-d-hores-en-eines-comparables.md)

## Answer

> **Fora d'abast (2026-11-19).** La recerca tractava de planificar hores per dies; la petició real és registrar temps
> oblidat. Es conserva per si algun dia es planifica per dies (vegeu el mapa, «Out of scope»).

Recerca feta (2026-11-18), vegeu l'asset. Les decisions les pren el propietari als tiquets següents. Resum:

- **Dos models.** Les eines de recursos (Float, Runn, Resource Guru, Productive) guarden una assignació: persona,
  dates i minuts per dia, sense hora. Les de tasques (Asana, ClickUp, monday, Teamwork, Toggl) no guarden res i
  calculen la càrrega a partir de l'estimació i de les dates.
- **L'hora és un altre tipus de reserva** (Float i Resource Guru «Specific time»). Cap eina documenta convertir les
  hores d'un dia en blocs amb hora automàticament.
- **Per defecte, repartiment uniforme en dies laborables.** Només Resource Guru col·loca les hores segons la
  disponibilitat real. Editar dia per dia: Teamwork (avisa en vermell si la suma no quadra amb l'estimació), ClickUp
  i Toggl; Asana no.
- **Canvis:** on el total mana, es recalcula (Float, Runn, Resource Guru); Resource Guru pregunta si s'aplica només als
  dies futurs. Diverses persones: Teamwork i Toggl divideixen l'estimació; la resta, una assignació per persona.
- **El temps registrat mai redueix el pla.** «Queda» és una xifra a part.
- **Els avisos de sobrecàrrega depenen d'una capacitat per persona**, que Whitespring no té.
- **Teclat:** gairebé res documentat; l'alternativa real a arrossegar són els camps numèrics.
- **Cap eina MIT/BSD/Apache ho fa.** OpenProject (GPL-3.0) només a l'Enterprise; Plane, Leantime, Kimai i Worklenz
  són AGPL-3.0.
- **Proposta:** una taula nova d'hores per dia (tasca, persona, data civil, minuts, `version`); el total continua
  sent l'estimació i la suma no cal que hi quadri (es diu «repartit X de Y» en text); «Reparteix» uniforme de dl a dv
  fins al venciment, amb `dryRun`, i després a mà; res es recalcula sol; els dies passats es conserven; un bloc de la
  mateixa persona, tasca i dia en gasta el pla, de manera que la càrrega no compta dues vegades; a Planificació, una
  franja «Sense hora» per dia amb «Programa…»; sense avisos de sobrecàrrega fins que hi hagi capacitat; res al portal
  ni al calendari.

