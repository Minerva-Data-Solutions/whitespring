# Previsió de capacitat

## Version

**v0.19.0** (CONFIRMAT pel propietari, 2026-11-23): punt 9 del backlog, el tercer de cinc. Fa servir la planificació
(blocs) i les estimacions de les tasques que ja existeixen.

## Plan

- Mapa: [capacity](../plans/capacity/map.md) · Forge: tiquets locals
- Spec: [specs/capacity.md](../specs/capacity.md) · Recerca: [01](../plans/capacity/assets/01-la-capacitat-en-eines-comparables.md)

## Description

- **Hores disponibles de debò:** una jornada per dia de la setmana (de l'empresa i, si cal, de cada persona), un
  calendari de festius de l'empresa i absències «No disponible», sense tipus ni aprovació.
- **Hores compromeses:** els blocs planificats i el que queda de l'estimació de les tasques assignades, repartit fins al
  venciment segons els dies disponibles, sense comptar dues vegades el que ja és en un bloc o ja s'ha fet.
- **Una vista «Capacitat» a Planificació:** per persona i setmana (6, de 4 a 8), Lliure / Ple / Sobrecarregat amb les
  hores, el detall per dia i un avís a la persona quan una setmana seva es sobrecarrega.

## Value

Abans de comprometre's amb un client es veu qui té marge i qui no les properes setmanes, amb les vacances i els festius
comptats, sense haver de sumar blocs i estimacions a mà.

## Primary User Stories

1. Com a admin, poso la jornada de l'empresa (8 h de dilluns a divendres), la Mia té 6 h els divendres, i entro els
   festius de l'any.
2. Com a la Mia, marco que estic «no disponible» del 22 al 26 de desembre; els altres només veuen que no hi soc.
3. Com a responsable, obro Planificació → Capacitat i veig que la setmana que ve la Bo va «Sobrecarregat +6 h» i la Mia
   «Lliure».
4. Com a la Bo, rebo un avís quan una setmana meva passa a sobrecarregada.
5. Com a agent, consulto la capacitat de les properes 6 setmanes per proposar a qui assignar una tasca.

## Requirements

- R1 Jornada per dia de la setmana, de l'empresa i per persona, amb data d'efecte; sense jornada, disponibilitat
  desconeguda ([02](../plans/capacity/decisions/02-la-disponibilitat.md)).
- R2 Un calendari de festius de l'empresa, a mà o per CSV/API ([02](../plans/capacity/decisions/02-la-disponibilitat.md)).
- R3 Absències «No disponible» per dies o hores, de la persona o de l'admin, sense tipus ni aprovació; nota privada
  ([02](../plans/capacity/decisions/02-la-disponibilitat.md)).
- R4 Compromès = blocs + estimació pendent (estimació − registrat − blocs futurs) repartida segons la disponibilitat
  fins al venciment; vençudes a la setmana en curs; sense venciment o estimació, a part ([03](../plans/capacity/decisions/03-el-compromis.md)).
- R5 Vista «Capacitat» a Planificació: persones × setmanes (6, de 4 a 8), detall per dia; estats amb text
  ([04](../plans/capacity/decisions/04-la-vista-i-els-avisos.md)).
- R6 Tot l'equip intern ho veu, en hores; la feina que qui mira no veu compta sense detall
  ([04](../plans/capacity/decisions/04-la-vista-i-els-avisos.md)).
- R7 Avís a la persona quan una setmana seva passa a sobrecarregada, una vegada per setmana
  ([04](../plans/capacity/decisions/04-la-vista-i-els-avisos.md)).
- R8 Tot per API i MCP (capacitat, jornades, festius, absències).
- R9 Compleix A19: la vista, la configuració i el recorregut, també només amb el teclat.

## Constraints

- No és control de presència: res compara la jornada amb les hores reals ni fa informes d'absències.
- El motiu d'una absència és privat. Permisos al servidor; l'àrea personal mai es detalla a ningú més.
- Desconegut ≠ zero. Cap dependència nova.

## Dependencies

- Planificació i blocs (v0.5.0, v0.15.0), estimacions de tasques, planificador d'avisos.
