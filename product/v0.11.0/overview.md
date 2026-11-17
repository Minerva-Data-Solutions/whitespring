# v0.11.0 — Llista ràpida i objectius

**Tema:** a Avui, una llista ràpida privada de coses petites per dia, que s'arrossega sola i es pot repetir, i objectius setmanals o mensuals —d'empresa o personals— desglossats en elements i tasques, amb tancament a mà i resum de cada període.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `quick-list-goals` | [mapa](../plans/quick-list-goals/map.md) | [brief](../features/quick-list-goals.md) | [spec](../specs/quick-list-goals.md) |

## Constraints

- Dues entitats separades de les tasques de projecte (CONFIRMAT, 2026-11-17).
- La llista i els objectius personals són privats com l'àrea personal: ni l'admin ni els agents de l'empresa; sí els assistents de la persona.
- Tot operable per API i MCP; res al portal.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- v0.1 Avui i tasques, v0.5 avisos, v0.7 assistents OAuth i MCP, v0.9 automatitzacions, v0.10 propers passos.
