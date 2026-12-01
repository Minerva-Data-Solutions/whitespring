# Changelog — v0.23.1

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-01).

## [0.23.1] — 2026-12-01

### Fixed

- L'assistent amb el ChatGPT de cada persona (Codex) fallava sempre a producció encara que el compte estigués vinculat. La imatge Docker (`node:26.13.0-trixie-slim`) no porta els certificats CA del sistema: Node fa servir els seus i funcionava, però el binari de Codex fa servir els del sistema i no podia obrir cap connexió amb ChatGPT («workspace routing discovery failed»). La imatge instal·la ara `ca-certificates` quan porta Codex.

### Notes

- Sense migracions, sense canvis d'API ni variables noves.
- Provat amb el CLI 0.172.0 i un compte de ChatGPT real: en un contenidor igual que el de producció, sense certificats falla i amb certificats respon; en local, un torn sencer per l'API (`codex` via, `/mcp` amb el token del torn) crida `listProjects` i respon.
