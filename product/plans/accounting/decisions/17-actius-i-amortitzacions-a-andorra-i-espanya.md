## Question

Què demanen les normes d'Andorra i d'Espanya a l'amortització dels actius d'una empresa de serveis petita (mètodes,
coeficients, inici, béns de poc valor, impost en el cost, baixa), i com ho resolen les eines comparables, perquè
l'app guardi el que cal sense posar cap taula legal al codi?

## Done means

Hi ha un asset amb fonts primàries que diu quins camps i regles necessita un actiu, què és configuració i quins punts
ha de confirmar el gestor.

## Type

research

## Status

closed

## Claimed by

Claude (subagent de recerca, 2026-12-03)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Recerca a l'[asset 17](../assets/17-actius-i-amortitzacions-a-andorra-i-espanya.md) (2026-12-03, fonts del Portal
Jurídic d'Andorra, el PGC andorrà del 2025 i el BOE; no és assessorament fiscal). Gist per al producte:

- Totes dues lleis fan servir el model ja decidit: lineal, element per element, cost menys valor residual, **des de la
  posada en funcionament** (no des de la compra). Cal una data d'inici separada de la d'adquisició.
- Les taules són rangs: Andorra dona anys mínims i màxims (i el PGC 2025 una taula orientativa que no coincideix amb
  la fiscal); Espanya, coeficient i període màxims. Categories configurables amb rang i un avís fora de rang.
- Cap norma diu si el primer any es prorrateja per dies o per mesos: és configuració (no confirmat).
- Petit valor: Espanya, lliure amortització fins a 300 € la unitat i 25.000 € l'any; Andorra, cap llindar. Res
  automàtic: un llindar opcional per societat.
- Al cost només hi entra l'impost no recuperable: des d'una despesa, base + impost no deduïble de cada línia.
- Regularització de l'IVA dels béns d'inversió (Espanya, 5/10 anys, ≥ 3.005,06 €): no es calcula; es desa la marca.
- Crear l'actiu des d'una factura de compra o despesa és el camí habitual (Odoo, QuickBooks, FreeAgent).
- Onze punts per al gestor a l'asset; cap bloqueja la construcció: són configuració.
