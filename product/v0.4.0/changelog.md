# Changelog — v0.4.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **unreleased** (en planificació).

## [Unreleased]

### Added

- Límits per token (OR-1): 600 lectures i 120 escriptures per minut per defecte (`API_RATE_READ_PER_MINUTE`, `API_RATE_WRITE_PER_MINUTE`), comptats a PostgreSQL (`api_rate_windows`, migració 0010); capçaleres `RateLimit-*` i 429 `rate_limited` amb `Retry-After`, documentats a l'OpenAPI.
- Esquemes de resposta complets (OR-2): 54 esquemes a l'OpenAPI; cada resposta JSON es comprova contra el servei real en les proves.

### Fixed

- L'OpenAPI documentava `id` de `/settings` com a text (és un número) i `/projects/:id/tasks/bulk` com a llista de tasques completes (retorna `{id, title}`).

### Added (en curs)

- Servidor MCP (OR-3) a `/mcp` amb `@modelcontextprotocol/server` 2.4.0 (Apache-2.0): Streamable HTTP sense estat, Bearer `ws_…`, eines generades des dels contractes en grups (`?toolsets=`; per defecte Projects, Tasks, Planning i Time), `dryRun`, mateixos permisos, límits i auditoria que l'API; descobriment OAuth respon 404.
- Connexió de models (OR-4): secció «Connecta un model» a Configuració → API amb la configuració de Codex i Claude Code (URL i grups de la instal·lació) i guia al README. ([mapa](../plans/agents-mcp/map.md)).
