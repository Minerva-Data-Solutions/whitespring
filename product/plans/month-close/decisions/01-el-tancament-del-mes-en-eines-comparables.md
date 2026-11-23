## Question

Com resolen Harvest, Productive, Teamwork, Toggl/Clockify, Scoro i similars el «a punt per facturar»: què hi entra (hores, preu tancat, costos repercutibles), com bloquegen un període, com marquen el que ja s'ha facturat i amb quins formats exporten? Quin format d'importació accepta Akaunting (factures, conceptes, clients) sense API?

## Done means

Hi ha un asset amb fonts primàries que respon les preguntes i una proposta per a Whitespring dins del límit de no facturar.

## Type

research

## Status

closed

## Claimed by

Claude (recerca, 2026-11-23)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Recerca feta (2026-11-23): [asset](../assets/01-el-tancament-del-mes-en-eines-comparables.md). Harvest i Scoro: pàgines
d'ajuda no llegibles automàticament; el que en diu l'asset surt de resultats de cerca de les pàgines oficials
(UNVERIFIED on no s'ha pogut confirmar).

- **Què entra:** hores facturables valorades a la tarifa; del preu tancat, l'acordat menys el ja facturat (Productive:
  sencer, per percentatge o per hores imputades); despeses marcades com a facturables (recàrrec només clar a Productive).
- **Agrupació:** sempre per client; per societat emissora només Productive; per moneda sense convertir.
- **Bloqueig:** per data per a tota l'empresa (Harvest, Toggl, Clockify, Kimai, Productive) i per entrada aprovada o
  facturada (Harvest, Teamwork, Accelo, Kimai). Desbloqueja l'admin o un permís propi; ningú bloqueja per projecte ni
  documenta l'auditoria del desbloqueig.
- **Facturat:** gairebé tots ho deixen desfer; només els connectats a comptabilitat guarden el número extern.
- **Akaunting 3.3.2:** el nucli importa factures de venda en XLS/XLSX (no CSV), 500 files com a màxim, i demana
  `invoice_number` únic, imports i moneda: omplir-lo seria numerar, fora del límit del producte.
- **Proposta INICIAL:** tancament per client × societat × moneda × mes; hores amb la tarifa vigent a cada sessió
  (`needs_review` bloqueja; sense tarifa, incomplet); preu tancat amb l'import del mes que posa una persona, veient
  acordat, enviat i pendent; costos fora fins a decidir un «repercutible»; bloqueig per data de tota l'empresa més les
  sessions d'un tancament revisat (`409 period_locked`); reobrir amb permís financer, motiu i auditoria (agents
  proposen); estats esborrany → revisat → enviat, amb referència externa opcional; exportació CSV/JSON neutra; l'XLSX
  d'Akaunting, no al MVP.

