# Changelog — v0.15.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-20).

## [0.15.0] — 2026-11-20

### Added

- Calendari de planificació: vistes de setmana i de dia amb l'aspecte nou, sessions reals i venciments al calendari, i crear blocs arrossegant, amb un clic, amb el teclat o mantenint premut ([brief](../features/planning-calendar.md)).
- Vistes i aspecte nou (OR-1): Planificació té vista de setmana i de dia (a l'adreça i recordada; al dia, «‹ Avui ›» passa d'un dia a l'altre). La graella és més ampla, 60 px per hora, amb línies de mitja hora. Cada bloc porta el títol, «09:00–11:00 · 2 h» i el projecte, segons l'espai que té, i una «!» si se solapa. El calendari s'obre a l'inici de jornada, amb les hores d'abans apagades, i avui té una línia amb l'hora actual. Moure, redimensionar, el teclat i el mòbil funcionen com abans.
- Sessions i venciments (OR-2): al costat de cada bloc es veu, en una franja ratllada, el temps registrat de debò. A dalt de cada dia, una fila «Vencen» té les tasques obertes que hi vencen: les vençudes en vermell i amb el text «Vençuda», tres com a màxim i «+N més». Cada fitxa obre la tasca. A l'API, `GET /api/v1/tasks` accepta `dueFrom`.
- Crear arrossegant i amb un clic (OR-3): arrossegar sobre una franja buida dibuixa el bloc i obre «Nou bloc» al costat: quan, per a qui, un avís si se solapa, un cercador de tasques (les teves primer) i «+ Crea la tasca». Un clic crea 1 h, i al mòbil es mantén premut i s'arrossega o es fa un toc. Esc no deixa res, i després de desar el focus va al bloc nou.
- Cursor de franja (OR-4): amb el teclat, Tab arriba a la graella. Les fletxes mouen un cursor de 15 minuts, Maj+↓ l'allarga i Retorn obre «Nou bloc». Esc torna a la franja, i els blocs mantenen les seves tecles.
- Accessibilitat (OR-5): la matriu d'axe inclou la vista de dia i «Nou bloc» amb l'avís de solapament, i hi ha un recorregut només amb el teclat: vista de dia, cursor, crear, moure el bloc nou i obrir una tasca des d'un venciment. Retorn sobre el cursor sense allargar-lo crea 1 h, com un clic.

### Changed

- Clicar en una franja buida de la graella ja no obre el formulari «Nou bloc», sinó la finestreta del costat. El botó «Nou bloc» de la capçalera continua obrint el formulari.
- La graella desplaçable ja no és una parada de Tab pròpia: hi ha el cursor de franja i després els blocs.
- Documentació (OR-6): `docs/` descriu el calendari nou i `dueFrom` (spec de producte, permisos, integracions, decisions, desplegament i verificació de A04, A05 i A19).

### Notes

- Sense migració, variable d'entorn, dependència ni ruta nova (226 camins a l'OpenAPI). `GET /api/v1/tasks?dueFrom=` és un canvi compatible.
- Proves: `bun run test` 409/409 i `bun run test:e2e` 527 en verd, tipus nets.
- `planning.vue` encara no s'ha partit en components (unes 600 línies); queda per a una tasca de manteniment.
