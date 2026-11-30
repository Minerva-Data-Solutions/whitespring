## Question

Com es crea un projecte des d'una plantilla: què es demana (àrea, client, data d'inici o de lliurament, responsable), com es resolen les dates relatives i els responsables, què passa amb el pressupost i els imports (permís financer, agents), si es pot aplicar una plantilla a un projecte existent, i com encaixa amb guanyar un projecte plantejat (triar plantilla, prioritat entre l'estimació del plantejat i el pressupost de la plantilla).

## Done means

Està decidit el recorregut de crear un projecte des d'una plantilla, també des del pipeline.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-24)

## Blocked by

- [Què desa una plantilla](./02-que-desa-una-plantilla.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-24):

- **Formulari:** el de nou projecte de sempre (nom, àrea, client, responsable, moneda) amb un selector «Plantilla»
  opcional; si se'n tria una, demana la data d'inici i una persona per a cada rol, i mostra una vista prèvia amb les
  dates (`dryRun`) abans de crear. Sense data d'inici, INICIAL: les fites i les tasques es creen sense dates.
- **Imports:** amb permís financer, el formulari porta l'import, les hores, els preus i la quota de la plantilla, editables
  abans de crear; sense permís, el projecte neix amb les hores i sense imports (desconegut). Un agent que crea un projecte
  amb imports el proposa (`approval: 'finance'`).
- **Projecte existent:** no; una plantilla només s'aplica en crear un projecte.
- **Pipeline:** el diàleg de guanyar un plantejat pot triar una plantilla, la data d'inici i els rols. Del plantejat surten
  el nom, el client, la moneda i el pressupost (l'estimació del plantejat mana sobre la de la plantilla); de la plantilla,
  l'estructura, el contracte i les automatitzacions (en pausa). INICIAL: si la moneda de la plantilla és una altra, els
  preus i la quota de la plantilla no s'hi copien (cap conversió).
