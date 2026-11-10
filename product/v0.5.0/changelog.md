# Changelog — v0.5.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **unreleased** (en planificació).

## [Unreleased]

### Added

- Correu opcional i restabliment de contrasenya (OR-1): SMTP per variables amb bústia de sortida a PostgreSQL i reintents (`email_outbox`, migració 0011); invitacions internes i de client per correu; «He oblidat la contrasenya» i `/reset/:token`; enllaç d'un sol ús generat per l'admin (o per qui gestiona l'accés de client) quan no hi ha correu; Integracions mostra l'estat de l'SMTP.
- Avisos (OR-2): tasca assignada, comentari del client, resum diari de venciments (a partir de les 7:00 locals) i sessió massa llarga; campaneta a la capçalera, preferència de correu per tipus a Configuració → Avisos, i API/MCP (`/api/v1/me/notifications`, grup `Notifications`). Només s'avisa qui pot veure el recurs, i mai es copia el contingut (p. ex. el text d'un comentari). Migració 0012.
- Dreceres de teclat i paleta d'ordres (OR-3): ⌘K / Ctrl+K o `/` per cercar clients, projectes i tasques visibles i anar a qualsevol pàgina; `g` + lletra per navegar, `c` per crear una tasca, `t` per iniciar o aturar el temporitzador, `?` per a l'ajuda. Cerca global a l'API i l'MCP (`GET /api/v1/search`, grup `Search`), amb els mateixos permisos que les llistes.
- Planificació més àgil (OR-4): botó «Planifica» a cada tasca (llistes, projecte, Avui) i a la paleta (`l`) amb un diàleg de dos passos; a Planificació, bloc seleccionat amb el teclat (fletxes per moure, Maj+↑↓ per allargar, `d` per copiar, Supr per eliminar), ← → i `w` per canviar de setmana, moviment optimista en arrossegar, hores planificades per dia i taula de càrrega de l'equip. API/MCP: `POST /api/v1/planned-blocks/{id}/copies` (duplicar o repetir, idempotent) i `GET /api/v1/planning/load` (càrrega per persona i dia; només compten els blocs visibles).
- Projectes de serveis per hores (OR-5): tipus de contracte «Serveis per hores» amb arrodoniment per sessió (1, 6, 15 o 30 min) i preu per hora amb vigència (`project_hourly_rates`, migració 0013); el resum econòmic mostra el meritat, el cost i el marge, i les hores sense preu queden «sense preu», mai a 0. Canviar el preu o l'arrodoniment quan revalora sessions treballades és una correcció amb vista prèvia, motiu i auditoria. API/MCP: `/api/v1/projects/{id}/hourly-rates`, `PATCH /projects/{id}/billing` i `POST /projects/{id}/billing/impact`. El portal no en mostra res.
- Importador CSV (OR-6): clients, projectes i tasques d'un sol fitxer amb plantilla descarregable; previsualització sense escriure res, importació tot o res, idempotent per clau de fila (`import_keys`, migració 0014; reimportar no duplica ni modifica res), informe i auditoria. Configuració → Importació, i API/MCP: `POST /api/v1/imports/csv` (`preview: true` per validar) i `GET /api/v1/imports/csv/template`. No s'importen hores ni imports.
- Ús diari i pilot: resta en construcció ([mapa](../plans/us-diari/map.md)).
