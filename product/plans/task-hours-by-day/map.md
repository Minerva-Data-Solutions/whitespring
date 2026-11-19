# Hores d'una tasca repartides per dies

## Destination

Brief + spec slim de la **v0.14.0 `task-hours-by-day`**, sense decisions obertes: quan algú s'ha oblidat del
temporitzador, pot afegir de cop el temps fet en una tasca (per exemple 6 h) repartit en dies (3 h dilluns, 2 h
dimarts…), amb l'hora d'inici de cada tros proposada sola al primer forat lliure de cada dia (si dimarts ja té temps
registrat fins a les 10:00, de 10:00 a 12:00), i es desa com a sessions reals. Tot operable per API i MCP.

## Notes

- Versió: **v0.14.0** (CONFIRMAT pel propietari, 2026-11-18).
- Demanat pel propietari (2026-11-17, `product/backlog.md` punt 2) i aclarit el 2026-11-19: «a la tasca X li pugui
  posar 6 h, i decidir que 3 h van a dilluns, 2 h a dimarts i 3 h a dimecres, i poder escollir quan comencen, i que
  per defecte vagin al següent punt on tingui sentit (si el dimarts tinc hores enregistrades fins a les 10:00, que es
  posin de 10:00 a 12:00). Una forma ràpida d'afegir temps quan ja ha passat si ens hem oblidat del comptador.»
  (L'exemple suma 8 h amb un total de 6 h: com es tracta un total que no quadra és del tiquet 06.)
- **No és planificació.** El primer enfocament (hores planificades per dia, tiquets 01–04) era un malentès i queda
  invalidat; vegeu «Out of scope».
- Base (v0.13.0):
  - Temps = **sessions** (`time_entries`: persona, tasca, `started_at`, `ended_at`), com a molt una oberta per persona,
    sense solapaments (restricció `EXCLUDE` a la BD) ni intervals negatius.
  - Ja hi ha l'**entrada manual d'una sessió** (`POST /time-entries`): no pot ser futura (`future_interval`), un
    solapament respon 409 `overlap` amb els conflictes, i la d'una altra persona demana permís, motiu i auditoria.
  - Totals per dia local (`dailyTotals`, zona de l'operadora) i pàgina Temps amb entrades manuals.
  - Increment de facturació per projecte (1/6/15/30 min), però les sessions es guarden amb l'hora exacta.
  - No hi ha cap «horari laboral» ni hora d'inici del dia a la configuració.
- Invariants: temps transaccional i idempotent (`Idempotency-Key`); sense solapaments; venciment ≠ bloc ≠ sessió; editar
  temps d'altri demana permís i queda auditat; res al portal (les hores detallades són internes); accessibilitat A19
  (teclat, sense dependre d'arrossegar).
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.
- Contracte (fase B, 2026-11-19): [brief](../../features/task-hours-by-day.md) · [spec](../../specs/task-hours-by-day.md) · [v0.14.0](../../v0.14.0/overview.md).

## Decisions so far

- [Registre de temps oblidat en eines comparables](./decisions/05-registre-de-temps-oblidat-en-eines-comparables.md) ([asset](./assets/05-registre-de-temps-oblidat-en-eines-comparables.md)) — recerca: cap eina reparteix un total entre dies; les de sessions donen hora a una durada (Toggl busca un forat i si no les 08:00; Clockify i Kimai, una hora d'inici de jornada); cap documenta vista prèvia ni tot o res; proposta: files dia + durada + hora opcional, hora al final de l'última sessió o al primer forat, en un dia buit una hora d'inici de jornada configurable, error clar si no hi cap, ruta en lot amb vista prèvia i tot o res.
- [Flux d'afegir temps repartit](./decisions/06-flux-d-afegir-temps-repartit.md) — «Afegeix temps fet» a la fitxa de tasca i a Temps; total opcional i files dia + durada + hora; manen les files i, si no quadren amb el total, s'avisa en text; s'obre amb avui i «Afegeix un dia» afegeix el laborable anterior.
- [Hora d'inici per defecte i forats](./decisions/07-hora-d-inici-per-defecte-i-forats.md) — al final de l'última sessió del dia o, si no hi cap, al primer forat; en un dia buit, l'inici de jornada de la persona (per defecte el de la instal·lació, 09:00); si no hi cap, s'avisa a la fila i no es parteix; avui fins a ara, mai travessant mitjanit.
- [Regles de desament](./decisions/08-regles-de-desament.md) — vista prèvia i tot o res; per a altri, com ara (permís, motiu, auditoria); sense límit de dies enrere; sessions `manual` sense marca nova.

## Not yet specified

<!-- destinació assolida (2026-11-19): la resta va fora de la v0.14.0 o queda INICIAL als tiquets. -->

## Out of scope

- Corregir una sessió que es va quedar oberta: ja té el seu camí (avís de sessió llarga, `needsReview` i editar la
  sessió); no forma part d'«Afegeix temps fet» (INICIAL, 2026-11-19).
- Data de bloqueig per a períodes tancats (FUTUR).
- **Planificar hores per dies** (hores previstes sense hora, repartiment fins al venciment, càrrega): malentès del
  primer enfocament. Tiquets tancats sense aplicar: [Repartiment d'hores en eines comparables](./decisions/01-repartiment-d-hores-en-eines-comparables.md)
  (recerca, es conserva com a referència), [Què és un repartiment](./decisions/02-que-es-un-repartiment.md),
  [Com es reparteix](./decisions/03-com-es-reparteix.md) i [On es veu i s'edita](./decisions/04-on-es-veu-i-s-edita.md).
