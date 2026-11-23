# Bosses d'hores

## Destination

Brief + spec slim de la **v0.18.0 `hour-bank`**, sense decisions obertes: un projecte (o contracte) amb una bossa
d'hores mensual —hores contractades per una quota fixa, el que sobra o falta tractat segons regles clares, avisos abans
d'acabar-les— que entra sola al tancament del mes i es pot fer servir igual per API i agents.

## Notes

- Versió: **v0.18.0** (CONFIRMAT pel propietari, 2026-11-23).
- Demanat pel propietari (`product/backlog.md`, punt 8, 2026-11-23): «un tercer tipus de contracte amb hores mensuals
  contractades, el que sobra passa al mes següent (o no), avisos al 80 % i al 100 %, i les hores de més a part. Decidir
  si el client veu el consum al portal (avui les hores no es publiquen mai)».
- Base (v0.17.0):
  - `projects.contractType`: `fixed_price` (import acordat, `budget_revisions`) o `hourly` (`project_hourly_rates` per
    períodes, `billing_increment_minutes` 1/6/15/30, arrodoniment per sessió);
  - tancament del mes (`month-close`): per client × societat × moneda; línies `hours`, `fixed` (import del mes a mà),
    `cost`; un mes tancat bloqueja sessions, costos, preus i regles de facturació (`server/services/month-lock.ts`);
  - avisos des del planificador (`server/plugins/scheduler.ts`), idempotents amb `dedupeKey`.
- **A elevar:** mostrar consum d'hores al client és exposar dades al portal (AGENTS.md: «hores publicades al client:
  fora fins que el propietari ho demani»).
- Invariants: diners en decimal exacte; desconegut ≠ zero; canviar condicions no recalcula l'històric en silenci;
  auditoria; tot per API i agents (els imports, `approval: 'finance'`).
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.
- Contracte (fase B, 2026-11-23): [brief](../../features/hour-bank.md) · [spec](../../specs/hour-bank.md) · [v0.18.0](../../v0.18.0/overview.md).

## Decisions so far

- [Bosses d'hores en eines comparables](./decisions/01-bosses-d-hores-en-eines-comparables.md) ([asset](./assets/01-bosses-d-hores-en-eines-comparables.md)) — recerca: al projecte com a pressupost recurrent (Accelo, contracte del client); mes natural sense prorrateig; sobrants arrossegats o perduts; excés descomptat o facturat a part; avisos per %; el client veu total, consumit i restant on es permet.
- [Què és una bossa](./decisions/02-que-es-una-bossa.md) — tercer tipus de contracte del projecte; hores i quota al mes, vigència i arrodoniment, sense preu propi per a l'excés; condicions per mesos des d'un mes obert, auditades, els agents ho proposen.
- [Sobrants i excés](./decisions/03-sobrants-i-exces.md) — els sobrants valen només el mes següent i es gasten primer; l'excés es factura al preu per hora del projecte per períodes (sense preu, incomplet); consumeixen les sessions facturables arrodonides a l'increment de la bossa.
- [La bossa al tancament del mes](./decisions/04-la-bossa-al-tancament-del-mes.md) — línia automàtica de quota amb el resum d'hores i línia d'hores per a l'excés; els mesos es tanquen i es reobren en ordre; sense prorrateig; el CSV de detall diu si cada sessió va a la bossa.
- [Consum, avisos i client](./decisions/05-consum-avisos-i-client.md) — fitxa del projecte, Economia i temporitzador; les hores per a qui veu el projecte, els imports amb permís financer; avisos al 80 % i al 100 % al responsable; el client no en veu res.

## Not yet specified

<!-- destinació assolida (2026-11-23): la resta queda INICIAL a l'spec. -->

## Out of scope

- Facturació, numeració i cobraments (com al tancament del mes).
- Bosses en unitats que no són hores (tiquets, punts).
- Una bossa compartida entre diversos projectes d'un client (tiquet 02, FUTUR).
- Mostrar el consum al client al portal (tiquet 05: no, com avui).
