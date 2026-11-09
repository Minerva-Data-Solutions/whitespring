# Changelog — v0.1.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-09).

## [0.1.0] — 2026-11-09

### Added

- [Nucli intern](../features/nucli-intern.md): accés per invitació i primer administrador d'un sol ús, àrees d'empresa i personals, clients, projectes, fites, tasques (llista, tauler i «enganxa una llista»), planificació setmanal amb colors per projecte, temporitzador al servidor, sessions manuals, vista Avui, resum d'hores respecte del pressupost i exportacions CSV / ICS amb feed de subscripció.
- API `/api/v1` per a tot el que fa la UI, inclosos els totals diaris d'hores (`/time-entries/totals`).
- Landing pública amb captures reals de l'app i botó de GitHub configurable per instal·lació.
- Desplegament amb Docker Compose: `compose.yaml` portable, Dokploy amb Let's Encrypt, `compose.caddy.yaml` i `compose.image.yaml` opcionals, i l'ordre `whitespring-bootstrap`.
- Còpies diàries de la base de dades i dels fitxers; restauració provada en una instal·lació neta, també amb una còpia de Dokploy.

### Security

- Privacitat de l'àrea personal davant de tothom, administració inclosa (sense plugin de suplantació d'usuaris), noms ocults quan es perd l'accés, conflictes sense detalls aliens i entitats de facturació només per a l'administració.
- CSRF a les mutacions pròpies, límits de peticions, capçaleres de seguretat i cap secret al bundle.

### Fixed

- 21 defectes de dues revisions externes (vegeu [verification.md](../../docs/verification.md)).
