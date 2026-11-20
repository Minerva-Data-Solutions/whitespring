# Changelog — v0.15.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **planificada** (2026-11-19).

## [0.15.0] — sense publicar

### Added

- Calendari de planificació: vistes de setmana i de dia amb l'aspecte nou, sessions reals i venciments al calendari, i crear blocs arrossegant, amb un clic, amb el teclat o mantenint premut ([brief](../features/planning-calendar.md)).
- Vistes i aspecte nou (OR-1): Planificació té vista de setmana i de dia (a l'adreça i recordada; al dia, «‹ Avui ›» passa d'un dia a l'altre). La graella és més ampla, 60 px per hora, amb línies de mitja hora. Cada bloc porta el títol, «09:00–11:00 · 2 h» i el projecte, segons l'espai que té, i una «!» si se solapa. El calendari s'obre a l'inici de jornada, amb les hores d'abans apagades, i avui té una línia amb l'hora actual. Moure, redimensionar, el teclat i el mòbil funcionen com abans.
- Sessions i venciments (OR-2): al costat de cada bloc es veu, en una franja ratllada, el temps registrat de debò. A dalt de cada dia, una fila «Vencen» té les tasques obertes que hi vencen: les vençudes en vermell i amb el text «Vençuda», tres com a màxim i «+N més». Cada fitxa obre la tasca. A l'API, `GET /api/v1/tasks` accepta `dueFrom`.
- Crear arrossegant i amb un clic (OR-3): arrossegar sobre una franja buida dibuixa el bloc i obre «Nou bloc» al costat: quan, per a qui, un avís si se solapa, un cercador de tasques (les teves primer) i «+ Crea la tasca». Un clic crea 1 h, i al mòbil es mantén premut i s'arrossega o es fa un toc. Esc no deixa res, i després de desar el focus va al bloc nou.
- Cursor de franja (OR-4): amb el teclat, Tab arriba a la graella. Les fletxes mouen un cursor de 15 minuts, Maj+↓ l'allarga i Retorn obre «Nou bloc». Esc torna a la franja, i els blocs mantenen les seves tecles.
- Accessibilitat (OR-5): la matriu d'axe inclou la vista de dia i «Nou bloc» amb l'avís de solapament, i hi ha un recorregut només amb el teclat: vista de dia, cursor, crear, moure el bloc nou i obrir una tasca des d'un venciment. Retorn sobre el cursor sense allargar-lo crea 1 h, com un clic.
