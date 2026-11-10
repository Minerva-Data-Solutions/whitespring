# Changelog — v0.5.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-10).

## [0.5.0] — 2026-11-10

### Added

- Correu opcional i restabliment de contrasenya (OR-1): SMTP per variables amb bústia de sortida a PostgreSQL i reintents (`email_outbox`, migració 0011); invitacions internes i de client per correu; «He oblidat la contrasenya» i `/reset/:token`; enllaç d'un sol ús generat per l'admin (o per qui gestiona l'accés de client) quan no hi ha correu; Integracions mostra l'estat de l'SMTP.
- Avisos (OR-2): tasca assignada, comentari del client, resum diari de venciments (a partir de les 7:00 locals) i sessió massa llarga; campaneta a la capçalera, preferència de correu per tipus a Configuració → Avisos, i API/MCP (`/api/v1/me/notifications`, grup `Notifications`). Només s'avisa qui pot veure el recurs, i mai es copia el contingut (p. ex. el text d'un comentari). Migració 0012.
- Dreceres de teclat i paleta d'ordres (OR-3): ⌘K / Ctrl+K o `/` per cercar clients, projectes i tasques visibles i anar a qualsevol pàgina; `g` + lletra per navegar, `c` per crear una tasca, `t` per iniciar o aturar el temporitzador, `?` per a l'ajuda. Cerca global a l'API i l'MCP (`GET /api/v1/search`, grup `Search`), amb els mateixos permisos que les llistes.
- Planificació més àgil (OR-4): botó «Planifica» a cada tasca (llistes, projecte, Avui) i a la paleta (`l`) amb un diàleg de dos passos; a Planificació, bloc seleccionat amb el teclat (fletxes per moure, Maj+↑↓ per allargar, `d` per copiar, Supr per eliminar), ← → i `w` per canviar de setmana, moviment optimista en arrossegar, hores planificades per dia i taula de càrrega de l'equip. API/MCP: `POST /api/v1/planned-blocks/{id}/copies` (duplicar o repetir, idempotent) i `GET /api/v1/planning/load` (càrrega per persona i dia; només compten els blocs visibles).
- Projectes de serveis per hores (OR-5): tipus de contracte «Serveis per hores» amb arrodoniment per sessió (1, 6, 15 o 30 min) i preu per hora amb vigència (`project_hourly_rates`, migració 0013); el resum econòmic mostra el meritat, el cost i el marge, i les hores sense preu queden «sense preu», mai a 0. Canviar el preu o l'arrodoniment quan revalora sessions treballades és una correcció amb vista prèvia, motiu i auditoria. API/MCP: `/api/v1/projects/{id}/hourly-rates`, `PATCH /projects/{id}/billing` i `POST /projects/{id}/billing/impact`. El portal no en mostra res.
- Importador CSV (OR-6): clients, projectes i tasques d'un sol fitxer amb plantilla descarregable; previsualització sense escriure res, importació tot o res, idempotent per clau de fila (`import_keys`, migració 0014; reimportar no duplica ni modifica res), informe i auditoria. Configuració → Importació, i API/MCP: `POST /api/v1/imports/csv` (`preview: true` per validar) i `GET /api/v1/imports/csv/template`. No s'importen hores ni imports.
- Portal a punt per al pilot (OR-7): correu al client quan es publica una actualització o una versió d'un lliurable del seu projecte (només amb SMTP; nom del projecte, títol i enllaç, mai contingut intern), i text de condicions d'ús i privacitat configurable a Configuració → General (Markdown, migració 0015), públic a `/legal` (`GET /api/v1/legal`) i enllaçat des del portal i de les pàgines d'entrada, invitació i restabliment. Obrir el portal al client pilot queda en mans del propietari.
- Accessibilitat i pujades grans (OR-8): suite `e2e/` amb Playwright + axe (`bun run test:e2e`) sobre un build de producció; la matriu de 30 vistes × escriptori/375 px × clar/fosc no té cap violació i el recorregut amb teclat passa, de manera que A19 queda «Complert». Correccions de menú lateral, noms accessibles, contrast, ordre de títols, pestanyes amb fletxes, focus atrapat als diàlegs i desbordaments a 375 px. Les versions de lliurables es pugen en streaming a disc (`busboy`, límit de 50 MB amb 413 i sense restes), després de comprovar els permisos.

### Changed

- Accessibilitat (A19 «Complert»): menú lateral amb botó, noms accessibles coherents amb el text visible, contrast del text atenuat, pestanyes amb fletxes, focus atrapat als diàlegs i res que desbordi a 375 px.
- Pujades de versions en streaming a disc en lloc de llegir-les senceres a memòria.

### Docs

- Docs i verificació (OR-9): criteris A01–A20 revisats amb l'evidència de la v0.5.0, decisions d'implementació a `docs/decisions.md`, guia d'actualització a `docs/deployment.md` (migracions 0011–0015, cos de petició de 50 MB, `X-Forwarded-For`) i ordres de proves e2e a README i AGENTS.

### Security

- Restabliment de contrasenya d'un sol ús (1 h) amb la mateixa resposta per a qualsevol adreça i límit d'intents; les sessions es tanquen en canviar-la.
- Els avisos i els correus mai copien contingut (comentaris, cossos, notes); el portal continua sense hores ni imports.
- Les pujades es comproven abans de llegir el cos i no queden a memòria; el text d'ús es renderitza sense HTML cru ni enllaços `javascript:`.

### Migrations

- 0011 bústia de sortida i restabliments · 0012 avisos · 0013 projectes per hores · 0014 claus d'importació · 0015 text d'ús i privacitat. Totes additives: cap dada existent canvia.

### Notes

- Dependències noves: `nodemailer` 10.2.1 (MIT-0), `busboy` 1.6.0 (MIT); només per a proves, `@playwright/test` 1.65.0 (Apache-2.0) i `@axe-core/playwright` 4.14.0 (MPL-2.0, excepció confirmada).
- Obrir el portal al client pilot és una decisió explícita del propietari; aquesta versió no l'obre.
- El correu necessita les variables `SMTP_*`; sense elles, tot funciona com abans i els enllaços es comparteixen a mà.
