# Changelog — v0.12.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **planificada** (2026-11-18).

## [0.12.0] — sense publicar

### Added

- Editor de blocs: descripcions de tasques i projectes tipus Notion, fitxa de tasca amb URL i «Demana a un agent» amb suggeriments revisables ([brief](../features/block-editor.md)).
- Format de les descripcions (OR-1): les descripcions de tasques i projectes porten `descriptionFormat`. Les d'abans de la v0.12.0 es queden `plain` i es veuen exactament igual que abans. El que s'escriu a partir d'ara és `markdown` (CommonMark + GFM), on un salt de línia simple ja no és un salt visible. La fitxa d'una tasca i la d'un projecte tornen `descriptionHtml`. Les llistes de tasques (`- [ ]`, `- [x]`) es mostren com a caselles desactivades a tot arreu. Migració 0035, no destructiva.
- Fitxa de tasca (OR-2): el títol d'una tasca obre un panell al costat (pantalla completa al mòbil) amb una adreça pròpia (`?task=`). Des d'aquí s'editen el títol, l'estat, la prioritat, la persona responsable, l'estimació, el venciment, la fita, l'objectiu i la descripció. També s'hi veuen les subtasques, les hores registrades contra l'estimació i els propers blocs, i hi ha els botons del temporitzador i de planificar. S'obre des de Tasques, el projecte (llista i tauler), Avui, Planificació, la paleta i l'avís de tasca assignada. Esc i el botó enrere la tanquen i el focus torna on era. `GET /api/v1/tasks/{id}` porta `subtasks`, `loggedMinutes` i `upcomingBlocks`.
- Editor de blocs (OR-3): la descripció de les tasques (a la fitxa) i dels projectes (a Detalls) s'escriu amb un editor de blocs. Escrivint `/` s'obre un menú que es filtra mentre escrius i hi insereix text, títols 1–3, llistes (amb pics, numerada o de comprovació), una cita, codi, un separador o una taula. També funcionen les dreceres de Markdown (`# `, `- `, `1. `, `[] `, `> `, `` ``` ``, `---`), Ctrl/⌘+B, I i K, i Ctrl/⌘+Retorn per marcar una casella. Els blocs es mouen amb Alt+Maj+↑/↓, des del botó del bloc (amunt, avall, convertir, duplicar, esborrar) o, amb el ratolí, arrossegant la nansa. Esc surt de l'editor. Es desa en Markdown, i una descripció antiga només canvia de format si algú l'edita. Dependència nova: `@milkdown/kit` 7.23.0 (MIT).
- Demana a un agent (OR-4): des del menú `/`, o des del menú d'un bloc per citar-lo, s'encarrega feina a un agent de l'empresa que vegi la tasca o el projecte. L'encàrrec va a la conversa amb aquest agent sobre la tasca o el projecte. L'agent hi torna una descripció suggerida (`POST /api/v1/description-suggestions`). Qui ho ha demanat rep un avís, i la fitxa mostra «X suggereix canvis». En revisar-la, l'editor marca cada canvi i, a la llista de sota, cada canvi es pot acceptar o rebutjar (o tots alhora). En acabar, es desa el resultat amb `version`, i a l'auditoria hi consta «suggerit per X». No es desa res sense acceptar-ho. Si la descripció ha canviat des que l'agent la va llegir, la revisió ho avisa i ofereix tornar-ho a demanar. Un suggeriment caduca als 7 dies, i un de nou del mateix agent substitueix l'anterior. Migració 0036.
- Accessibilitat (OR-5): la fitxa de tasca, el menú `/`, el menú de bloc, les dreceres, el diàleg «Demana a un agent» i la revisió d'un suggeriment passen axe sense violacions, a escriptori i a mòbil, en clar i en fosc. Tot el recorregut (obrir una tasca, escriure amb `/`, moure un bloc, demanar a un agent, revisar un suggeriment i tancar) es pot fer només amb el teclat i amb el focus visible. El menú `/` ja no té barra de desplaçament.

### Changed

- Documentació (OR-6): especificació de producte, model de dades, permisos, integracions, decisions, desplegament («Upgrading to v0.12.0») i verificació al dia, amb els criteris A04 i A19 revisats.

### Notes

- Migracions 0035 (format de les descripcions) i 0036 (peticions i suggeriments), no destructives. Dependència nova: `@milkdown/kit` 7.23.0 (MIT), que només es carrega quan s'obre un editor.
- Proves: `bun run test` 379/379 i `bun run test:e2e` 472 en verd (4 omeses a propòsit per mida de pantalla), tipus nets.
- Pendent del propietari: la prova amb VoiceOver del menú `/` i de la revisió.
