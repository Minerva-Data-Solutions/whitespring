# v0.41.0 — Nòmines i dividends

**Tema:** dues funcions noves a comptabilitat. Les **nòmines** (empleats, brut, CASS, IRPF, net i cost per a l'empresa,
pagades des d'un compte) compten com a despesa de personal, fora de l'IGI. Els **dividends** als socis surten del
compte o la targeta però mai són despesa ni resultat.

**Dins:** API i eines MCP, migració 0060, pàgina «Personal i socis», percentatges de CASS a Configuració, Inici i
moviments dels comptes. **Fora:** calcular l'IRPF o la nòmina, liquidar la CASS, PDF de nòmines, dividends declarats
i no pagats, migrar els dos moviments reals (ho fa una persona a mà).

| Peça | On |
|---|---|
| Brief | [payroll-dividends](../features/payroll-dividends.md) |
| Spec | [payroll-dividends](../specs/payroll-dividends.md) |
| Decisions | [decisions](../../docs/decisions.md#nòmines-i-dividends-v0410) |
| Canvis | [changelog](changelog.md) |
| Proves | [docs/verification.md](../../docs/verification.md#v0410--nòmines-i-dividends) |

**Estat:** publicada (2026-12-15): [PR #32](https://github.com/Minerva-Data-Solutions/whitespring/pull/32), release `v0.41.0`.
