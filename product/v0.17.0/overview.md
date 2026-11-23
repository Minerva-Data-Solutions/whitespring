# v0.17.0 — Tancament del mes

**Tema:** per a cada mes i client, què s'hauria de facturar (hores, preu tancat i costos repercutibles), tancar-ho
perquè no canviï i exportar-ho per fer la factura a Akaunting, sense que Whitespring emeti cap factura; el mateix camí
per API i agents.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `month-close` | [mapa](../plans/month-close/map.md) | [brief](../features/month-close.md) | [spec](../specs/month-close.md) |

## Constraints

- No és facturació: cap número de factura, impost, cobrament ni integració amb l'API d'Akaunting.
- Imports només amb permís financer; res al portal. Cap dependència nova.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- Economia operativa (v0.3.0), projectes per hores (v0.5.0), propostes amb aprovació (v0.7.0).
