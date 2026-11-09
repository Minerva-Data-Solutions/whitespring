# Economia i portal

## Version

**v0.3.0** — segon tall del primer llançament; amb ell la instal·lació és apta per a un client pilot ([Talls de versió](../plans/primer-llancament/decisions/01-talls-de-versio-del-primer-llancament.md)).

## Plan

- Mapa: [primer-llancament](../plans/primer-llancament/map.md) · Forge: TBD (sense repo)
- Spec: [specs/economia-i-portal.md](../specs/economia-i-portal.md)
- Font: [macro prompt v0.1](../source/macro-prompt-v0.1.md) §10, §11, §17, §18, §20 (inc. 2 i resta de l'inc. 3)

## Description

Afegeix economia operativa (revisions de pressupost, tarifes internes per períodes, costos directes, resum econòmic amb dades incompletes marcades) i un portal mínim de client (invitacions, concessions de projecte, actualitzacions, lliurables versionats amb fitxers i comentaris), més exportació portable i prova de restauració en entorn net.

## Value

Respon «quant ens costa aquest projecte i quin marge esperem» sense fingir precisió, i dona al client una vista pròpia del seguiment i dels lliurables sense exposar res intern. Tanca els criteris d'acceptació del primer llançament.

## Primary User Stories

1. Com a persona amb permís financer, revisio el pressupost d'un projecte sense perdre l'inicial i veig la desviació respecte de tots dos.
2. Com a persona amb permís financer, defineixo tarifes per període i veig cost, marge i tarifa efectiva, amb avís quan el cost és incomplet.
3. Com a usuari amb permís de publicació, publico una actualització o una versió d'un lliurable al portal d'un client.
4. Com a usuari de client, entro per invitació, veig només els meus projectes publicats i comento un lliurable.
5. Com a operador, restauro una còpia en una instal·lació neta i tot és coherent.

## Requirements

- R1 Revisions de pressupost (import net, hores, data, motiu) que conserven la inicial; resum amb inicial i revisat (A10).
- R2 Tarifes per persona i general amb períodes de vigència, sense solapaments; correcció retroactiva explícita amb motiu, previsualització d'impacte i auditoria ([tiquet 06](../plans/primer-llancament/decisions/06-politica-de-tarifes-internes-i-cost-historic.md)) (A11).
- R3 Costos directes per projecte en la moneda del projecte.
- R4 Resum econòmic: cost de treball, cost operatiu directe, marge estimat, tarifa efectiva, hores amb tarifa general, cost incomplet amb motiu; només amb permís financer (A10, A20).
- R5 Usuaris de client per invitació amb abast de compte de client; concessió a tot el compte o a projectes concrets; revocació immediata sense tocar el compte comercial (A12, A14).
- R6 Portal: projectes concedits amb portal activat, objectiu i estat publicats, fites compartides, actualitzacions publicades, lliurables i versions publicades; projeccions explícites sense camps interns (A12, A13).
- R7 Actualitzacions de projecte amb esborrany → publicar → retirar, amb autor i data.
- R8 Lliurables amb versions; fitxers en volum privat amb límits de mida i tipus; descàrrega autoritzada per petició; una versió nova és esborrany fins a publicar-la; retirar talla l'accés (A14, A15).
- R9 Comentaris amb audiència interna o de client separades i immutable; el client només comenta recursos que pot veure (A15).
- R10 Exportació portable JSON de dades + referències a fitxers, amb permisos.
- R11 Prova de restauració de BD + fitxers en una instal·lació neta, documentada (A18).
- R12 Verificació completa A01–A20 a `docs/verification.md`.

## Constraints

- Portal i intern són superfícies de la mateixa app amb projeccions diferents; un usuari de client mai rep un model de BD sencer.
- Errors del portal sense filtrar existència de recursos d'altres comptes (mateixa resposta per inexistent i no autoritzat).
- Auditoria de concessions, revocacions, publicacions, retirades, revisions de pressupost i correccions retroactives.
- Marge = estimació operativa, etiquetada; cap factura ni cobrament inventat; sense conversió de moneda.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- v0.1.0 [nucli-intern](nucli-intern.md) completa i en ús.
- v0.2.0 [acces-api](acces-api.md): tokens i OpenAPI, perquè el portal i l'economia neixin operables per API (C17).
