# v0.22.0 — L'assistent ho fa tot, també des d'una transcripció

**Tema:** amb una frase, l'assistent arriba a tot el que fa l'app, i a partir de la transcripció d'una reunió en treu
els canvis i els proposa en una llista per revisar i aplicar; el mateix per API.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `assistant-transcripts` | [mapa](../plans/assistant-transcripts/map.md) | [brief](../features/assistant-transcripts.md) | [spec](../specs/assistant-transcripts.md) |

## Constraints

- Amplia l'assistent de la v0.21.0: mateixos permisos, propostes, auditoria, límits i avís de dades. Sense
  dependències noves. L'app funciona sense IA.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- Assistent (v0.21.0), CRM lleuger (v0.10.0). Plantilles de projecte (v0.20.0) van abans; cap dependència funcional.
