# v0.21.0 — Xat amb l'assistent

**Tema:** un assistent a qualsevol pàgina que fa a Whitespring el que la persona li demana, com ella i amb els seus
permisos, amb confirmació al fil per a imports, client i accions destructives; opcional, amb un proveïdor compatible
amb OpenAI o el ChatGPT de cada persona per Codex; el mateix per API.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `agent-chat` | [mapa](../plans/agent-chat/map.md) | [brief](../features/agent-chat.md) | [spec](../specs/agent-chat.md) |

## Constraints

- Primera crida de Whitespring a un model: opcional, amb clau per variable d'entorn; l'app funciona sense.
- Les dades que l'assistent llegeix surten cap al proveïdor (avís a l'admin i a cada persona). Dependència nova:
  el CLI de Codex a la imatge (Apache-2.0); el client del proveïdor és propi.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- MCP i contractes (v0.4.0), propostes i assistents OAuth (v0.7.0), `ENCRYPTION_KEY` (v0.9.0), `server/services/net.ts`.
- Plantilles de projecte (v0.20.0) van abans; cap dependència funcional.
