# Changelog — v0.4.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-10).

## [0.4.0] — 2026-11-10

### Added

- Límits per token (OR-1): 600 lectures i 120 escriptures per minut per defecte (`API_RATE_READ_PER_MINUTE`, `API_RATE_WRITE_PER_MINUTE`), comptats a PostgreSQL (`api_rate_windows`, migració 0010); capçaleres `RateLimit-*` i 429 `rate_limited` amb `Retry-After`, documentats a l'OpenAPI.
- Esquemes de resposta complets (OR-2): 54 esquemes a l'OpenAPI; cada resposta JSON es comprova contra el servei real en les proves.
- Servidor MCP (OR-3) a `/mcp` amb `@modelcontextprotocol/server` 2.4.0 (Apache-2.0): Streamable HTTP sense estat, Bearer `ws_…`, eines generades des dels contractes en grups (`?toolsets=`; per defecte Projects, Tasks, Planning i Time), `dryRun`, mateixos permisos, límits i auditoria que l'API; descobriment OAuth respon 404.
- Connexió de models (OR-4): secció «Connecta un model» a Configuració → API amb la configuració de Codex i Claude Code (URL i grups de la instal·lació) i guia al README.

### Fixed

- L'OpenAPI documentava `id` de `/settings` com a text (és un número) i `/projects/:id/tasks/bulk` com a llista de tasques completes (retorna `{id, title}`).

### Security

- `/mcp` només accepta Bearer `ws_…` (mai la cookie), refusa `Origin` aliens (403) i no publica metadades OAuth; les eines no tenen cap via pròpia a la BD.
- Límits per token contra l'abús d'automatismes.

### Notes

- Migració nova `0010` (additiva: taula `api_rate_windows`).
- Dependències noves: `@modelcontextprotocol/server` i `@modelcontextprotocol/core` 2.4.0 (Apache-2.0, només depenen de zod 4).
- Verificat amb el client MCP oficial; falta provar-ho amb Codex i Claude Code reals.
- Al registre de git, el segon commit etiquetat «or-2» conté l'OR-3 (servidor MCP).
