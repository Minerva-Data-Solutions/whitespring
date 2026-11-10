# v0.7.0 — Agents actius

**Tema:** els agents externs proposen el que surt fora i una persona ho aprova, conversen amb l'equip, es connecten per MCP amb OAuth i tenen eines d'alt nivell; Whitespring no crida cap model.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `agents-actius` | [mapa](../plans/agents-actius/map.md) | [brief](../features/agents-actius.md) | [spec](../specs/agents-actius.md) |

## Constraints

- Tot operable per API i MCP (C17); cap dependència nova obligatòria (OAuth opcional, `MCP_OAUTH`).
- Cap connexió sortint cap als agents; l'única sortida és la lectura de CIMD amb OAuth activat.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- v0.4.0 [agents-mcp](../features/agents-mcp.md) i v0.6.0 [portal-client](../features/portal-client.md).
