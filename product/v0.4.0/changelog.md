# Changelog — v0.4.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **unreleased** (en planificació).

## [Unreleased]

### Added

- Límits per token (OR-1): 600 lectures i 120 escriptures per minut per defecte (`API_RATE_READ_PER_MINUTE`, `API_RATE_WRITE_PER_MINUTE`), comptats a PostgreSQL (`api_rate_windows`, migració 0010); capçaleres `RateLimit-*` i 429 `rate_limited` amb `Retry-After`, documentats a l'OpenAPI.
- Agents i MCP: resta en construcció ([mapa](../plans/agents-mcp/map.md)).
