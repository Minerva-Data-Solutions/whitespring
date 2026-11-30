# Plantilles de projecte

## Version

**v0.23.0** (CONFIRMAT pel propietari, 2026-11-30). Es va planificar com a v0.20.0 abans de l'assistent; es construeix
després de la v0.22.0 i el propietari la publica com a v0.23.0 perquè els números segueixin l'ordre de publicació.

## Plan

- Mapa: [project-templates](../plans/project-templates/map.md) · Forge: tiquets locals
- Spec: [specs/project-templates.md](../specs/project-templates.md) · Recerca:
  [01](../plans/project-templates/assets/01-les-plantilles-en-eines-comparables.md)

## Description

- **Desar com a plantilla:** des d'un projecte (triant què s'hi inclou) o de zero, una plantilla guarda l'estructura —
  fites, tasques i subtasques amb ordre, prioritat, estimacions i descripcions—, el pressupost i el contracte (imports
  amb permís financer), les automatitzacions i uns **rols** amb nom en lloc de persones; les dates, en dies des de
  l'inici.
- **Crear des d'una plantilla:** al formulari de nou projecte o en guanyar un plantejat, es tria la plantilla, la data
  d'inici i una persona per rol; una vista prèvia ensenya les dates (els dies no laborables salten al següent) abans de
  crear-ho tot d'un cop.
- **Privades i compartides:** neixen privades i «Comparteix amb l'equip» les fa de tothom; viuen a Projectes →
  «Plantilles».

## Value

Els projectes que es repeteixen (un web, un manteniment, una auditoria) es munten en un minut i sempre igual, amb les
estimacions i el pressupost que ja sabem que funcionen, en lloc de copiar tasques a mà.

## Primary User Stories

1. Com a la Mia, al menú del projecte «Web Acme» faig «Desa com a plantilla», trec el pressupost, poso el rol «Disseny»
   a les tasques de la Laia i la comparteixo amb l'equip.
2. Com a la Bo, a «Nou projecte» trio la plantilla «Web corporativa», l'inici l'1 de febrer i la Laia per a «Disseny»;
   la vista prèvia em mostra les fites i les tasques amb dates i ho creo.
3. Com a la Mia, en guanyar el plantejat «Botiga Beta» trio la plantilla «Botiga en línia»: el projecte surt amb el
   pressupost del plantejat i l'estructura de la plantilla.
4. Com a agent, creo un projecte des d'una plantilla per API; si porta imports, ho proposo.

## Requirements

- R1 Una plantilla desa fites, tasques i subtasques (ordre, prioritat, estimacions, descripcions), pressupost i
  contracte (imports només amb permís financer; sense permís, sense imports i mai 0), automatitzacions i rols; mai
  membres, client, temps, blocs, comentaris, fitxers, portal, seguiment, costos directes, CRM ni objectius
  ([02](../plans/project-templates/decisions/02-que-desa-una-plantilla.md)).
- R2 Dates relatives en dies des de l'inici; en crear, un dia no laborable (jornada i festius) passa al laborable
  següent; sense data d'inici, sense dates ([02](../plans/project-templates/decisions/02-que-desa-una-plantilla.md),
  [03](../plans/project-templates/decisions/03-crear-des-d-una-plantilla.md)).
- R3 Crear des d'una plantilla al formulari de nou projecte, amb data d'inici, una persona per rol i vista prèvia; les
  automatitzacions en pausa amb qui crea com a creador; imports editables amb permís financer
  ([03](../plans/project-templates/decisions/03-crear-des-d-una-plantilla.md)).
- R4 En guanyar un plantejat, triar plantilla: nom, client, moneda i pressupost del plantejat; estructura, contracte i
  automatitzacions de la plantilla ([03](../plans/project-templates/decisions/03-crear-des-d-una-plantilla.md)).
- R5 Qualsevol intern crea plantilles; les edita i arxiva qui la crea o un admin; neixen privades i es comparteixen amb
  tot l'equip (auditat) ([04](../plans/project-templates/decisions/04-gestio-i-permisos.md)).
- R6 Projectes → «Plantilles», «Desa com a plantilla» al menú d'un projecte, selector al formulari de nou projecte.
- R7 Tot per API i agents (crear plantilles i projectes; imports per proposta); compleix A19.

## Constraints

- Permisos al servidor: només es pot desar com a plantilla un projecte que es veu, i només el que es veu; l'àrea
  personal i les privades no surten sense compartir explícitament.
- Desconegut ≠ zero als imports; una moneda per projecte (sense conversió).
- Tot es crea en una transacció: o el projecte sencer, o res.

## Dependencies

- Projectes, tasques, fites i pressupost (v0.1–v0.3), automatitzacions (v0.9.0), plantejats (v0.10.0), contracte per
  hores i bosses (v0.17–v0.18), jornada i festius (v0.19.0).
