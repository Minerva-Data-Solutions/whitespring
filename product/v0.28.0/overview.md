# v0.28.0 — Comptabilitat 4a: actius i amortitzacions

**Tema:** Whitespring sap què té l'empresa i quant val. Els equips es registren com a actius des de la despesa o a mà,
amb un quadre d'amortització lineal i informatiu calculat pel servidor, canvis cap endavant, baixes amb resultat i el
registre d'actius per al gestor. Primera meitat de la fase 4 del mòdul ([mapa](../plans/accounting/map.md)), demanada
abans de la tresoreria.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `accounting-assets` | [mapa](../plans/accounting/map.md) | [brief](../features/accounting-assets.md) | [spec](../specs/accounting-assets.md) |

## Constraints

- Amortització informativa: ni taula legal al codi, ni altres mètodes, ni regularització de l'IVA calculada.
- Res s'esborra: els actius s'arxiven o es donen de baixa.
- Cap dependència nova.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- `accounting-expenses` (v0.27.0) i les exportacions com a eines (v0.27.1).
- Després vénen `accounting-treasury` i les nòmines; la salut dels projectes passa a la v0.29.0.
