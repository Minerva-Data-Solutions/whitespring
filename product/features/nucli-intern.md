# Nucli intern

## Version

**v0.1.0** — primer tall del primer llançament; el propietari l'usa a diari amb dades reals en acabar-lo ([Talls de versió](../plans/primer-llancament/decisions/01-talls-de-versio-del-primer-llancament.md)).

## Plan

- Mapa: [primer-llancament](../plans/primer-llancament/map.md) · Forge: TBD (sense repo)
- Spec: [specs/nucli-intern.md](../specs/nucli-intern.md)
- Font: [macro prompt v0.1](../source/macro-prompt-v0.1.md) §5–§9, §15–§18, §20 (inc. 0–1)

## Description

Whitespring instal·lable i desplegat a Dokploy, amb accés per invitació, àrees d'empresa i personals, clients, projectes, fites i tasques, planificació setmanal, temporitzador i registre de temps, hores respecte del pressupost i exportacions CSV / ICS. Cap integració externa obligatòria.

## Value

Substitueix l'eina actual de tasques i temps del propietari: pot planificar una setmana i registrar-hi treball real en un sol lloc, veure la desviació d'hores dels projectes i continuar veient els blocs a Notion Calendar. Comença a generar dades reals d'hores abans de construir economia i portal.

## Primary User Stories

1. Com a propietari, instal·lo Whitespring, creo el primer administrador sense contrasenyes predefinides i convido membres.
2. Com a membre intern, planifico la meva setmana en blocs per tasca i els veig a Google / Notion Calendar.
3. Com a membre intern, inicio, canvio i aturo el temporitzador des de qualsevol pantalla i dispositiu sense perdre ni duplicar hores.
4. Com a responsable d'un projecte, veig hores tancades i en curs respecte del pressupost i la desviació.
5. Com a usuari, porto activitat personal i d'àrees privades sense que l'equip ni l'administrador la vegin.

## Requirements

- R1 Instal·lació nova amb `docker compose up`, migracions controlades, endpoints de salut i disponibilitat; dades persistents en reiniciar (A01).
- R2 Primer administrador per mecanisme d'un sol ús; registre públic desactivat; invitacions de membres interns amb caducitat i ús únic; enllaç visible a l'admin si no hi ha SMTP.
- R3 Configuració d'instal·lació: nom, marca, logotip, colors, idioma, moneda, zona horària, entitats de facturació — sense canviar codi (A02).
- R4 Àrees d'empresa (per pertinença) i àrea personal (una per usuari, invisible per a tothom més el propietari), segons [tiquet 05](../plans/primer-llancament/decisions/05-visibilitat-de-l-administrador-sobre-arees-privades.md) (A04).
- R5 Clients amb contactes; projectes amb àrea, client opcional, estat, responsable, dates, moneda, import acordat net i hores pressupostades opcionals (desconegut ≠ 0); fites; enllaços externs (A03).
- R6 Tasques amb llista i tauler simple, estats del §7, responsable, prioritat, estimació, venciment i «enganxa una llista» ([tiquet 07](../plans/primer-llancament/decisions/07-importacio-de-dades-pilot.md)).
- R7 Blocs planificats en vista setmanal (crear, moure, redimensionar, alternativa de formulari amb teclat), avís de solapament, sense sobreescriure canvis d'una altra pestanya (A05, A19).
- R8 Temporitzador: start / pause / resume / stop / switch transaccionals i idempotents, un obert per usuari, recuperació en recarregar o canviar de dispositiu, avís de sessió massa llarga (A06, A07).
- R9 Entrades manuals i correccions sense intervals negatius ni solapaments, també amb concurrència; editar hores d'altri requereix permís i queda auditat (A08, A09).
- R10 Vista Avui: blocs d'avui, venciments pròxims, tasques bloquejades i temporitzador.
- R11 Resum d'hores per projecte: tancades, en curs, consum, desviació, pendents estimades, previsió (A10, part d'hores).
- R12 Exportacions CSV (projectes, tasques, sessions) amb els mateixos permisos que les vistes; descàrrega ICS de blocs i de sessions per separat; feed ICS de blocs amb token revocable ([tiquet 09](../plans/primer-llancament/decisions/09-feed-ics-de-subscripcio-al-mvp.md)) (A16).
- R13 Desplegat a Dokploy, amb còpia de BD i fitxers programada i una restauració comprovada.
- R14 La UI mostra honestament les integracions absents (SMTP, calendari, Akaunting, Minervaly) (A17).

## Constraints

- Una instal·lació = una empresa operadora. Permisos al servidor a totes les rutes, inclosos resums i exportacions; àmbit d'àrea i projecte sempre aplicat per consulta.
- Imports només visibles amb permís financer, encara que l'economia completa sigui a v0.2.0.
- Auditoria: canvis d'accés i pertinença, edicions d'hores alienes, canvis de pressupost, bootstrap.
- Sense secrets al bundle ni als logs; telemetria desactivada; cap dada de Minerva al seed.
- UI en català via i18n, accessible amb teclat, adaptable a mòbil.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- Cap funcionalitat prèvia. Executar a infraestructura real (Dokploy) requereix l'acord del propietari i accés al servidor.
