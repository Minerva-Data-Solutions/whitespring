# v0.20.0 — Plantilles de projecte

**Tema:** els projectes que es repeteixen es munten en un minut des d'una plantilla, amb l'estructura, les estimacions i
el pressupost que ja funcionen; el mateix per API i agents.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `project-templates` | [mapa](../plans/project-templates/map.md) | [brief](../features/project-templates.md) | [spec](../specs/project-templates.md) |

## Constraints

- Imports només amb permís financer (desconegut ≠ zero) i, per als agents, per proposta; tot privat fins que es
  comparteix; crear un projecte és tot o res. Sense dependències noves.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- Projectes, tasques i fites, pressupost i contracte, automatitzacions, plantejats i la jornada i els festius (v0.19.0).
- Es construeix després de la v0.22.0 i manté el número planificat.
