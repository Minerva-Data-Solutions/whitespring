# Ús diari i pilot — spec

## Version & scope

**v0.5.0** · brief [features/us-diari.md](../features/us-diari.md) · mapa [us-diari](../plans/us-diari/map.md).

Dins: R1–R8 del brief. Fora: exportació per al client i contacte de suport al portal, hores o imports al portal, connector de calendari, lectura d'Akaunting, agents a fons.

## Decisions locked

Tiquets [01](../plans/us-diari/decisions/01-correu-i-acces-recuperable.md), [02](../plans/us-diari/decisions/02-avisos.md), [03](../plans/us-diari/decisions/03-importacio-acotada.md), [04](../plans/us-diari/decisions/04-friccions-del-dia-a-dia.md), [05](../plans/us-diari/decisions/05-auditoria-d-accessibilitat.md), [06](../plans/us-diari/decisions/06-preparacio-del-client-pilot.md), [07](../plans/us-diari/decisions/07-projectes-de-serveis-per-hores.md).

INICIAL fixades aquí:
- SMTP per variables (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_SECURE`) amb `nodemailer` (MIT, fixat). Enviament amb una cua sobre PostgreSQL (outbox amb reintents), mai dins de la transacció que el provoca; un error de correu no fa fallar l'acció.
- Restabliment: taula pròpia d'enllaços d'un sol ús (hash, 1 h), no el flux de Better Auth amb `sendResetPassword`, perquè l'admin també pugui generar-ne sense SMTP; la contrasenya es canvia amb l'API de Better Auth (`setPassword` intern) i es tanquen les sessions.
- Avisos: taula `notifications` (destinatari, tipus, recurs, llegit) + preferències per persona i tipus; el resum diari de venciments el genera un treball programat dins del procés (sense cron extern) a les 7:00 de la zona de la instal·lació, idempotent per dia.
- Cerca: `GET /api/v1/search?q=` sobre clients, projectes i tasques visibles (ILIKE, límit 20 per tipus), operable per MCP.
- Dreceres: un sol gestor global a l'app; mai actiu dins de camps de text; llista a l'ajuda `?`.
- Serveis per hores: `projects.contract_type = 'hourly'`, `projects.billing_increment_minutes` (1, 6, 15, 30), taula `project_hourly_rates` amb períodes sense solapament (`EXCLUDE`).
- Importador: `POST /api/v1/imports/csv` amb el CSV com a text en JSON i `preview: true` per validar; clau per fila (`key`) desada a `import_keys` per a la idempotència. INICIAL (OR-6), canviat respecte del pla: JSON en lloc de multipart perquè un agent pugui enviar-lo per MCP; `preview` en lloc de `dryRun` perquè a l'MCP `dryRun` ja vol dir «no cridis el servidor»; taula pròpia en lloc d'`external_refs`, que són enllaços visibles amb URL i no cobreixen tasques.
- Text d'ús i privacitat: camp Markdown a la configuració de la instal·lació, servit públicament a `/legal` i enllaçat des del portal i de la invitació; buit = no es mostra cap enllaç.

## Build tickets

### OR-1 — Correu i restabliment de contrasenya

- **Scope:** SMTP opcional, outbox, plantilles (invitació interna, invitació de client, restabliment), «He oblidat la contrasenya» al login, enllaç de restabliment generat per l'admin (Persones) i per qui gestiona l'accés de client, Integracions mostra l'estat de l'SMTP.
- **Done means:** amb SMTP, una persona restableix la contrasenya des del login; sense SMTP, l'admin genera un enllaç d'un sol ús que funciona una vegada i tanca les sessions.

### OR-2 — Avisos

- **Scope:** `notifications`, preferències, els quatre esdeveniments, safata a la capçalera, correu si hi ha SMTP, API i MCP.
- **Done means:** assignar una tasca, un comentari de client, el resum de venciments i una sessió massa llarga generen l'avís correcte a la persona correcta, sense filtrar res que no vegi.

### OR-3 — Dreceres i paleta ⌘K

- **Scope:** gestor de dreceres, ajuda `?`, paleta amb cerca global (`/api/v1/search`) i accions ràpides.
- **Done means:** es pot navegar, cercar, crear una tasca i iniciar/aturar el temporitzador sense ratolí.

### OR-4 — Planificació més àgil

- **Scope:** planificar des de la tasca i des d'Avui, duplicar i repetir blocs (per API), càrrega per persona i dia, navegació de setmanes amb el teclat, arrossegar més fluid.
- **Done means:** un bloc es crea des d'una tasca en dos passos i una setmana es pot replanificar amb el teclat.

### OR-5 — Projectes de serveis per hores

- **Scope:** tipus `hourly`, preu per hora amb vigència, arrodoniment, resum econòmic (meritat, cost, marge), UI i API.
- **Done means:** un projecte per hores mostra l'import meritat amb l'arrodoniment del projecte, i canviar el preu no altera el passat sense una correcció explícita.

### OR-6 — Importador CSV

- **Scope:** plantilla, previsualització, importació tot o res, idempotència, informe, UI a Configuració, API i MCP.
- **Done means:** un CSV de clients, projectes i tasques s'importa una vegada; reimportar-lo no duplica res.

### OR-7 — Portal a punt per al pilot

- **Scope:** avís per correu al client quan es publica una actualització o una versió, text d'ús i privacitat configurable i `/legal`.
- **Done means:** un client convidat rep la invitació per correu, veu el text d'ús i rep un correu quan es publica una actualització.

### OR-8 — Accessibilitat i pujades grans

- **Scope:** suite `e2e/` amb Playwright + axe segons el tiquet 05, correccions (diàleg de temps, pestanyes amb fletxes, el que surti), pujades en streaming amb límit.
- **Done means:** la matriu no té violacions serious/critical i el recorregut amb teclat passa; A19 queda «Complert».

### OR-9 — Docs i verificació

- **Done means:** docs, `docs/verification.md` i changelog al dia; criteris A01–A20 revisats.
