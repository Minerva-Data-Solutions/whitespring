# Afegir temps fet repartit per dies

## Version

**v0.14.0** (CONFIRMAT pel propietari, 2026-11-18): és el punt 2 del backlog, aclarit el 2026-11-19. Es construeix sobre les sessions, l'entrada manual i els totals per dia que ja existeixen.

## Plan

- Mapa: [task-hours-by-day](../plans/task-hours-by-day/map.md) · Forge: tiquets locals
- Spec: [specs/task-hours-by-day.md](../specs/task-hours-by-day.md)

## Description

- **«Afegeix temps fet»** a la fitxa de tasca i a la pàgina Temps: quan algú s'ha oblidat del temporitzador, escriu el temps fet en una tasca repartit en dies (3 h dilluns, 2 h dimarts…), amb un total opcional que es reparteix entre les files.
- **L'hora d'inici es proposa sola:** al final de l'última sessió del dia o al primer forat on hi càpiga, i en un dia buit a l'hora d'inici de jornada de la persona (09:00 per defecte).
- **Vista prèvia i tot o res:** abans de desar es veuen les sessions que es crearan i els errors de cada fila; després s'afegeixen totes o cap, com a sessions manuals reals.

## Value

Recuperar el temps oblidat costa segons i no minuts: no cal crear una sessió per dia ni calcular a mà on encaixa cada tros, i les hores dels projectes queden completes sense solapaments.

## Primary User Stories

1. Com a persona de l'equip, des de la fitxa d'una tasca afegeixo 3 h dilluns i 2 h dimarts que no vaig cronometrar, i cada tros va sol a continuació del que ja tenia registrat.
2. Com a persona, escric «6 h» de total, afegeixo dos dies més i premo «Reparteix»; ajusto una fila i desa.
3. Com a persona, veig abans de desar que una fila no hi cap («el forat més gran és d'1 h») i la canvio.
4. Com a responsable amb permís, afegeixo el temps oblidat d'una altra persona amb un motiu, i queda a l'auditoria.
5. Com a assistent connectat d'una persona, envio el lot per API amb `preview` i després el deso.

## Requirements

- R1 «Afegeix temps fet» a la fitxa de tasca i a Temps: total opcional i files dia + durada + hora; manen les files i, si no quadren amb el total, s'avisa en text; s'obre amb avui i «Afegeix un dia» afegeix el laborable anterior ([06](../plans/task-hours-by-day/decisions/06-flux-d-afegir-temps-repartit.md)).
- R2 Hora per defecte al final de l'última sessió del dia o al primer forat; en un dia buit, l'inici de jornada de la persona (per defecte el de la instal·lació, 09:00); si no hi cap, error a la fila sense partir-la; avui fins a ara; mai travessant mitjanit ([07](../plans/task-hours-by-day/decisions/07-hora-d-inici-per-defecte-i-forats.md)).
- R3 Vista prèvia i tot o res; per a altri, permís, motiu i auditoria; sense límit de dies enrere; sessions `manual` ([08](../plans/task-hours-by-day/decisions/08-regles-de-desament.md)).
- R4 Hora d'inici de jornada configurable a la instal·lació i, opcional, per persona ([07](../plans/task-hours-by-day/decisions/07-hora-d-inici-per-defecte-i-forats.md)).
- R5 Tot operable per API i MCP: una ruta en lot amb `preview` i `Idempotency-Key`.
- R6 Compleix A19 (axe, teclat, sense dependre d'arrossegar, errors per fila amb text).

## Constraints

- Sense solapaments per persona ni sessions futures (restricció de BD). Transaccional i idempotent.
- Els agents no poden tenir temps; editar temps d'altri demana permís i queda auditat. Res al portal.
- L'hora d'inici de jornada només serveix per proposar hores: no és un horari ni control de presència.
- Cap dependència nova.

## Dependencies

- Sessions i entrada manual (v0.1), totals per dia i pàgina Temps (v0.5), fitxa de tasca (v0.12.0).
