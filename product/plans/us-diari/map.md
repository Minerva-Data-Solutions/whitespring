# Ús diari i pilot

## Destination

Brief + spec slim de la **v0.5.0 `us-diari`**, sense decisions obertes: Whitespring còmode per a l'ús diari de l'equip amb dades reals i a punt per convidar el primer client pilot al portal.

## Notes

- Versió: **v0.5.0** (CONFIRMAT pel propietari, 2026-11-10).
- L'equip ja hi treballa amb dades reals des de la v0.3.0 (C19).
- Forat detectat: no hi ha restabliment de contrasenya; una persona que l'oblida queda fora i l'admin no la pot ajudar (tiquet 01).
- INICIAL sense tiquet: pujades grans en streaming amb límit (avui una pujada sense `Content-Length` es llegeix sencera a memòria).
- Tot el que es construeixi és operable per API i MCP (C17).
- Pla, no fer: aquest mapa no produeix codi.

## Decisions so far

- [Correu i accés recuperable](./decisions/01-correu-i-acces-recuperable.md) — SMTP opcional; restabliment per correu o per enllaç d'un sol ús generat per l'admin.
- [Avisos](./decisions/02-avisos.md) — tasca assignada, comentari del client, venciments propers, sessió massa llarga; safata a l'app + correu si hi ha SMTP.
- [Importació acotada](./decisions/03-importacio-acotada.md) — CSV de clients, projectes i tasques amb previsualització, tot o res i idempotent.
- [Friccions](./decisions/04-friccions-del-dia-a-dia.md) — dreceres de teclat, paleta ⌘K amb cerca global, planificar des de la tasca, planificació més clara.
- [Auditoria d'accessibilitat](./decisions/05-auditoria-d-accessibilitat.md) — Playwright + axe (MPL-2.0 només en proves), llindar per a A19.
- [Preparació del client pilot](./decisions/06-preparacio-del-client-pilot.md) — correus de client i text d'ús i privacitat; el propietari decideix quan s'obre.
- [Projectes de serveis per hores](./decisions/07-projectes-de-serveis-per-hores.md) — preu per hora per projecte amb vigència, arrodoniment configurable, meritat i marge.

## Not yet specified

- Política d'obsolescència de `/api/v1` quan hi hagi `/api/v2`.

## Out of scope

- Connector de calendari real, lectura d'Akaunting i agents a fons (OAuth MCP, eines curades, propostes amb aprovació): versions posteriors.
