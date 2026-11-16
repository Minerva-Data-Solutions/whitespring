# v0.9.0 — Automatitzacions

**Tema:** regles «quan passa X, fes Y» que actuen amb els permisos de qui les crea (tasques, avisos, missatges a agents i webhooks signats), sense encadenament i sense publicar res al client.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `automatitzacions` | [mapa](../plans/automatitzacions/map.md) | [brief](../features/automatitzacions.md) | [spec](../specs/automatitzacions.md) |

## Constraints

- Tot operable per API i MCP (C17); crear regles per agents passa per proposta.
- Cap dependència nova obligatòria: sense clau de xifrat no hi ha webhooks; sense planificador no s'executen regles.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- v0.5.0 avisos, v0.6.0 portal, v0.7.0 propostes i converses, v0.8.0 cua i planificador, v0.8.2 `safeFetch` protegit.
