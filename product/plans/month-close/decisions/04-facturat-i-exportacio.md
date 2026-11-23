## Question

Després de tancar: es marca com a facturat amb una referència externa (número i data de la factura d'Akaunting) o no es guarda res? Quins formats d'exportació (CSV genèric, el d'importació d'Akaunting, JSON) i amb quin detall (línia per projecte, per tasca, per persona)? Què veu el client, si en veu res?

## Done means

Està decidit l'estat després del tancament, els formats i el detall de l'exportació, i que el client no en veu res (o què).

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-23)

## Blocked by

- [El tancament del mes en eines comparables](./01-el-tancament-del-mes-en-eines-comparables.md)
- [Què entra al tancament](./02-que-entra-al-tancament.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-23):

- **Estats: esborrany → tancat → enviat.** «Enviat» vol dir que la factura ja s'ha fet fora (Akaunting); s'hi pot posar,
  opcionalment, la referència i la data de la factura externa com a text lliure. Whitespring no numera ni valida res.
  Tornar d'«enviat» a «tancat» es pot fer, amb auditoria (qui té permís financer; els agents ho proposen, INICIAL).
- **Formats: CSV neutre i JSON per API.** Sense impostos ni número de factura. Ni l'XLSX d'importació d'Akaunting
  (obliga a numerar) ni PDF en aquesta versió.
- **Detall: per projecte, desplegable.** Un fitxer amb una línia per concepte i projecte (hores × tarifa, import del mes
  del preu tancat, cada cost repercutible) i un segon amb el detall per tasca i sessió per justificar-ho.
- **Portal: el client no en veu res.** El tancament és intern, com tota l'economia operativa.

