# Changelog — v0.8.2

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-16).

## [0.8.2] — 2026-11-16

### Security

- Connexions sortints cap a adreces triades per usuaris (servidors CalDAV, documents de clients OAuth): la comprovació que l'adreça no és interna es fa ara en connectar, sobre l'adreça resolta, de manera que una resposta DNS que canvia entre la comprovació i la connexió (DNS rebinding) ja no pot arribar a la xarxa interna. També es refusen més rangs reservats (198.18.0.0/15, TEST-NET, NAT64, 6to4, IPv6 local i de documentació). A producció, CalDAV i OAuth per a MCP estan apagats, de manera que no hi havia exposició.

### Fixed

- Una prova de l'assistent fallava els dilluns al matí perquè creava sessions encara futures.

### Notes

- Dependència declarada: `undici` 8.12.4 (MIT), que ja venia amb Nuxt. Sense migracions ni canvis d'API.
