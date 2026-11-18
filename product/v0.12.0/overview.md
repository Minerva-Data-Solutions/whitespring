# v0.12.0 — Editor de blocs

**Tema:** les descripcions de tasques i de projectes s'editen amb un editor de blocs tipus Notion (menú `/`, dreceres de Markdown i blocs que es mouen amb el teclat). Les tasques tenen una fitxa nova amb URL pròpia. Des de `/` es pot encarregar feina a un agent d'empresa, que torna un suggeriment que la persona revisa canvi per canvi.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `block-editor` | [mapa](../plans/block-editor/map.md) | [brief](../features/block-editor.md) | [spec](../specs/block-editor.md) |

## Constraints

- Whitespring no crida cap model. Res d'un suggeriment es desa sense que una persona l'accepti.
- Markdown a la BD i a l'API, sense trencar `/api/v1` i sense reescriure cap descripció existent.
- Llicències MIT/BSD/Apache-2.0/ISC al bundle (`@milkdown/kit` 7.23.0, MIT).
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- v0.1 tasques i projectes, v0.5 avisos, v0.7 converses amb agents i MCP, v0.11 objectius.
