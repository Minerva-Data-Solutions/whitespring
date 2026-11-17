# v0.10.0 — Clients i pipeline

**Tema:** un CRM lleuger: tots els clients en kanban per etapa, amb la fitxa comercial (reunions, trucades, notes, correus), els propers passos amb avís i els projectes plantejats que es converteixen en projectes reals.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `clients-pipeline` | [mapa](../plans/clients-pipeline/map.md) | [brief](../features/clients-pipeline.md) | [spec](../specs/clients-pipeline.md) |

## Constraints

- Canvi d'abast CONFIRMAT (2026-11-16): CRM lleuger dins; CRM complet (vendes automatitzades, correu massiu, previsions) fora.
- Tot operable per API i MCP; imports només amb permís; res al portal.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- v0.1 clients, v0.3 economia, v0.5 avisos, v0.7 propostes, v0.9 automatitzacions.
