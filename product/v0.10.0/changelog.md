# Changelog — v0.10.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-17).

## [0.10.0] — 2026-11-17

### Added

- Clients i pipeline: kanban de clients per etapa, fitxa comercial amb línia de temps d'activitat, propers passos amb avís i projectes plantejats que es converteixen en projectes ([brief](../features/clients-pipeline.md)).
- Kanban i etapes (OR-1): la pàgina Clients mostra tots els clients en sis columnes (Potencial, En conversa, Proposta enviada, Client actiu, En pausa, Perdut) o en llista, amb filtre «només els meus» i «mostra els inactius». Es mouen arrossegant, amb el menú «Mou…» de cada targeta (teclat), des de la llista o des de la fitxa; Perdut demana el motiu. La fitxa té «Seguiment comercial»: etapa, responsable comercial, origen i web. Els clients actuals es col·loquen segons els seus projectes. CSV del pipeline. API `/api/v1/pipeline`, `/clients/{id}/stage`, `/clients/{id}/sales`. Migració 0027.
- Seguiment del client (OR-2): a la fitxa, «Seguiment» recull reunions, trucades, notes i correus enganxats (Markdown), amb quan, qui de l'equip i qui del client hi era (un contacte nou s'hi afegeix sense sortir del formulari), barrejats amb els canvis d'etapa i filtrables per tipus. Només l'autor o un admin edita o arxiva; res s'esborra. API `/api/v1/clients/{id}/activities`, `/activities/{id}`, `/clients/{id}/stage-history`. Migració 0028.
- Propers passos (OR-3): cada client pot tenir passos amb què, qui (una persona de l'equip; per defecte el responsable comercial) i quan (data i hora opcional). Es planifiquen a la fitxa, en registrar una reunió («I ara què?»), en marcar-ne un de fet («Següent pas») i en posar un client En pausa («Data per reprendre»). «Fet» amb una nota que queda al seguiment; cancel·lar amb motiu; convertir en tasca d'un projecte del client. Avís el dia (08:00 o a l'hora) i «endarrerit» l'endemà, a l'app i per correu segons les preferències. Es veuen a Avui, a la targeta del kanban («Endarrerit», «Sense proper pas») i a la vista «Propers passos» de Clients. API `/api/v1/next-steps`, `/clients/{id}/next-steps`. Migració 0029.
- Projectes plantejats (OR-4): a la fitxa, «Projectes plantejats» recull el que s'ha proposat al client (nom, descripció, hores, data prevista i, amb permís d'imports, l'import). «Marca-la com a enviada» desa la data i ofereix moure el client a Proposta enviada; «Guanyat: crea el projecte» crea el projecte en esborrany amb les hores i l'import com a pressupost inicial i passa el client a Client actiu; «Perduda» demana el motiu. Amb permís d'imports, el kanban mostra el valor obert per moneda a cada columna i targeta, amb «N sense import» a part, i el CSV l'inclou. API `/api/v1/clients/{id}/planned-projects`, `/planned-projects/{id}`. Migració 0030.
- Agents i automatitzacions (OR-5): els agents treballen el pipeline directament (reunions, passos, etapes, plantejats sense import) i proposen el que toca imports (posar-ne o guanyar un plantejat que en té), que aprova qui té permís d'imports. Cinc esdeveniments nous per a regles d'instal·lació: un client canvia d'etapa, un pas a punt de vèncer i endarrerit, un plantejat canvia d'estat i es registra activitat; destinatari nou «Responsable comercial del client», marcador `{owner.name}` i dues plantilles. Grup d'eines MCP `Pipeline` (s'activa a part).
- Accessibilitat (OR-6): el kanban, la llista, els propers passos, la fitxa i els seus formularis i diàlegs passen axe sense violacions a escriptori i mòbil, en clar i fosc, i el recorregut «moure un client, registrar una reunió amb un pas i marcar-lo fet» es pot fer només amb el teclat. La graella de Planificació ara es pot enfocar i desplaçar amb el teclat també al mòbil.

### Changed

- Documentació (OR-7): especificació de producte, model de dades, permisos, integracions, decisions i full de ruta al dia; criteris A04, A12–A14, A17, A19 i A20 revisats amb les proves del pipeline.

### Notes

- Migracions 0027 (etapes i dades comercials, amb la col·locació dels clients actuals), 0028 (seguiment), 0029 (propers passos) i 0030 (projectes plantejats), no destructives. Cap dependència nova.
- Els tipus de `$fetch` de Nitro ja no inclouen els camins sense GET (passaven de la profunditat de TypeScript); les escriptures de la UI porten la URL com a `string`.
- Proves: `bun run test` 348/348 i `bun run test:e2e` 380 en verd (4 omeses a propòsit per mida de pantalla), tipus nets.
