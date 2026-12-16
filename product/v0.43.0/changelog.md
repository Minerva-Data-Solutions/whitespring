# Changelog — v0.43.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-16).

## [0.43.0] — 2026-12-16

### Added

- **Landing nova:** un dia de feina en set capítols (Matí, Feina, Projectes, Client, Diners, Agents, Al seu gust) amb
  captures reals en clar i fosc, retalls per al mòbil i un vídeo curt sense so de la cerca; l'arbre de la feina a la
  portada, que es gira i creix amb una barra d'hores; totes les funcions en una graella; les últimes cinc versions; la
  instal·lació en tres passos ([mapa](../plans/landing-dia/map.md)).
- **La landing en anglès** a `/en` (els textos en anglès són només de la landing; l'app continua en català).
- **Detall de l'arbre a Avui:** un toc a l'arbre o el botó «Detall» obren un diàleg (un full des de baix al mòbil)
  amb les hores d'avui, el nivell, les hores a l'empresa, les fulles d'avui, el que falta per al nivell següent i els
  deu nivells.

### Changed

- **«Ara» a Avui** mostra només l'arbre, més gran: sense text a sobre, sense la barra del nivell i sense la caixa
  d'hores (que és al detall). Els avisos de la jornada es queden a la targeta. Amb l'arbre amagat, tot com abans.
- Arrossegar l'arbre només el gira a partir de 6 px (ratolí) o 10 px (dit); el doble clic ja no el recentra (Inici sí).
- Amb `LANDING=off`, `/en` també obre l'app.

### Removed

- Les captures antigues de la landing (`public/landing/*-720|1440|2880.webp`).
