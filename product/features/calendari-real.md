# Calendari real

## Version

**v0.8.0**: cada persona connecta el seu calendari (Google Calendar o iCloud/CalDAV). Whitespring en llegeix l'ocupació per planificar, hi publica els blocs i manté tots dos costats alineats, sense tocar mai venciments ni hores reals.

## Plan

- Mapa: [calendari-real](../plans/calendari-real/map.md) · Forge: tiquets locals
- Spec: [specs/calendari-real.md](../specs/calendari-real.md)

## Description

- **Connexió per persona:** Google amb OAuth (el client de Google el configura l'administració per variables d'entorn) o iCloud/CalDAV amb una contrasenya d'aplicació. Les credencials es guarden xifrades.
- **Ocupació:** Planificació mostra les franges ocupades del calendari de la persona, sense cap detall, a qui la pot planificar. Les eines d'assistència (planificar la setmana, propera tasca) les respecten.
- **Publicació:** tots els blocs de la persona es publiquen en un calendari propi «Whitespring», amb «Tasca · Projecte» i un enllaç.
- **Bidireccional:** moure o esborrar l'esdeveniment al calendari mou o esborra el bloc. Si hi ha conflicte, guanya el canvi més recent.
- **Sincronització:** avisos de Google i consulta cada 5 minuts per a iCloud. Estat visible per a la persona i, només com a estat, per a l'administració.

## Value

La planificació deixa de ser una illa: es planifica al voltant de les reunions reals, els blocs surten al calendari on la persona ja mira el dia (via Notion Calendar) i moure'ls allà no obliga a tornar a Whitespring.

## Primary User Stories

1. Com a persona de l'equip, connecto el meu Google Calendar o iCloud i veig a Planificació les meves reunions com a franges ocupades.
2. Com a responsable que planifica la setmana d'una altra persona, veig quan està ocupada (sense detalls) i no hi poso blocs.
3. Com a persona, veig els meus blocs al meu calendari, i si en moc o n'esborro un allà, Whitespring ho reflecteix.
4. Com a agent, quan suggereixo la setmana d'una persona, no planifico sobre les seves reunions.
5. Com a administració, veig qui té el calendari connectat i si funciona, i el puc desconnectar.

## Requirements

- R1 Connexió i credencials ([01](../plans/calendari-real/decisions/01-capacitats-de-google-calendar-i-caldav.md), [04](../plans/calendari-real/decisions/04-connexio-credencials-i-publicacio.md)).
- R2 Dades i privacitat ([02](../plans/calendari-real/decisions/02-dades-i-privacitat-del-calendari.md)).
- R3 Model de sincronització bidireccional ([03](../plans/calendari-real/decisions/03-model-de-sincronitzacio.md)).
- R4 Les vistes noves compleixen A19, i tot és operable per API i MCP (excepte el consentiment de Google).

## Constraints

- Venciment ≠ bloc planificat ≠ sessió real. El calendari mai crea ni canvia hores reals ni venciments.
- L'app funciona igual sense cap calendari, sense `GOOGLE_*` i sense `CALENDAR_ENCRYPTION_KEY` (A17).
- Credencials mai en clar: ni a la BD, ni a l'API, ni a exportacions, logs o auditoria.
- Sense dependències GPL/AGPL/MPL al bundle. Client propi per a Google; `tsdav` (MIT) per a CalDAV si les proves amb iCloud ho confirmen.
- No s'inventa cap API de Notion Calendar: s'integra contra el proveïdor.

## Dependencies

- Planificació i ICS (v0.1–v0.5), eines d'assistència (v0.7.0).
