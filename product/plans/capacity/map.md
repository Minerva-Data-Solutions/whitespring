# Previsió de capacitat

## Destination

Brief + spec slim de la **v0.19.0 `capacity`**, sense decisions obertes: per a cada persona i les properes setmanes, les
hores que té disponibles (jornada menys absències i festius) contra les que ja té compromeses, amb un avís clar de qui
va sobrecarregat i qui té marge; el mateix per API i agents. No és control de presència.

## Notes

- Versió: **v0.19.0** (CONFIRMAT pel propietari, 2026-11-23).
- Demanat pel propietari (`product/backlog.md`, punt 9, 2026-11-23): «per persona i per a 4–8 setmanes, hores
  disponibles (jornada, vacances, festius) contra les compromeses (blocs i estimació pendent de les tasques assignades),
  amb avisos de sobrecàrrega. No és control de presència».
- Base (v0.18.0):
  - planificació setmanal i de dia amb blocs (`planned_blocks`) i una «Càrrega de l'equip» (`planningLoad`: blocs per
    persona i dia, fins a 42 dies);
  - inici de jornada per persona i de la instal·lació (`workday_start`), però **cap durada de jornada ni dies
    laborables**;
  - tasques amb `estimate_minutes`, responsable i venciment; projectes amb `estimated_remaining_minutes`;
  - ocupació dels calendaris connectats (`calendar_busy`, només intervals) si la persona en té;
  - **cap dada d'absències ni festius**.
- **Límit:** «control de presència» és fora del MVP (AGENTS.md). Les absències són dades de planificació, no un
  registre d'entrades i sortides; el motiu d'una absència és privat.
- Invariants: permisos al servidor; àrea personal invisible; desconegut ≠ zero (sense jornada, disponibilitat
  desconeguda, no 0); tot per API i agents.
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.
- Contracte (fase B, 2026-11-23): [brief](../../features/capacity.md) · [spec](../../specs/capacity.md) · [v0.19.0](../../v0.19.0/overview.md).

## Decisions so far

- [La capacitat en eines comparables](./decisions/01-la-capacitat-en-eines-comparables.md) ([asset](./assets/01-la-capacitat-en-eines-comparables.md)) — recerca: disponible = jornada per dia de la setmana − festius − absències; compromès = assignacions + estimació repartida fins al venciment; sobrecàrrega en vermell amb «+X h»; ningú amaga el tipus d'absència a l'administració.
- [La disponibilitat](./decisions/02-la-disponibilitat.md) — jornada per dia de la setmana (empresa i persona, amb data d'efecte); un calendari de festius de l'empresa a mà; absències «No disponible» sense tipus ni aprovació, nota privada.
- [El compromís](./decisions/03-el-compromis.md) — blocs + estimació pendent (estimació − registrat − blocs futurs) repartida segons la disponibilitat fins al venciment; vençudes a la setmana en curs; sense venciment o estimació, a part; el calendari connectat no compta.
- [La vista i els avisos](./decisions/04-la-vista-i-els-avisos.md) — vista «Capacitat» a Planificació; 6 setmanes (4–8) amb detall per dia; Lliure/Ple/Sobrecarregat (85 %, 100 %) amb text; tot l'equip ho veu en hores; avís a la persona quan una setmana seva passa a sobrecarregada.

## Not yet specified

<!-- destinació assolida (2026-11-23): la resta queda INICIAL a l'spec. -->

## Out of scope

- Control de presència: fitxar entrades i sortides, hores extres, nòmines.
- Assignar feina automàticament a qui té marge.
- Capacitat per equips o àrees (de moment, només per persona).
- L'ocupació dels calendaris connectats com a compromís (tiquet 03).
