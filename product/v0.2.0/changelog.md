# Changelog — v0.2.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-09).

## [0.2.0] — 2026-11-09

### Added

- Tokens d'API personals (`read` / `write`, 1–365 dies) a Configuració → API i a `/api/v1/me/tokens`; autenticació `Authorization: Bearer`.
- Agents (comptes de servei) gestionats per l'administració: creació amb el primer token en una sola ordre, permisos sensibles explícits, desactivació que revoca els tokens.
- Contracte únic per ruta (`server/contracts/routes.ts`) i OpenAPI 3.1 pública a `/api/v1/openapi.json` i `/api/docs`.
- Errors de validació amb codi estable `validation_error` i camps afectats.
- `audit_events.token_id`: rastre del token a cada acció feta per API.

### Changed

- `GET /api/v1/users` retorna `kind` i, per defecte, només persones (`?kind=agent|all` per incloure agents).
- Un identificador mal format a la ruta respon 400 `validation_error` en lloc de 500.
- Els filtres guardats al navegador s'apliquen després de la hidratació (sense desajustos de render).

### Security

- Un token mai té més permisos que el seu propietari; els tokens no poden gestionar tokens, persones, agents, invitacions ni configuració.
- Secrets mostrats un sol cop i desats només com a hash; desactivar el propietari revoca tots els seus tokens.
- `/api/docs` sense scripts (CSP `default-src 'none'`); l'OpenAPI no conté dades de la instal·lació.
