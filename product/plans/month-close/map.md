# Tancament del mes

## Destination

Brief + spec slim de la **v0.17.0 `month-close`**, sense decisions obertes: qui té permís financer veu, per client i
mes, què s'hauria de facturar; ho revisa, tanca el període perquè no canviï i ho exporta per a la comptabilitat
(Akaunting) sense que Whitespring emeti cap factura. El mateix camí funciona per API i agents.

## Notes

- Versió: **v0.17.0** (CONFIRMAT pel propietari, 2026-11-23).
- Demanat pel propietari (`product/backlog.md`, punt 7, 2026-11-23), primer de cinc: després vénen bosses d'hores,
  capacitat, plantilles i salut dels projectes.
- **Límit que cal elevar:** no substituir la comptabilitat ni fer facturació fiscal (AGENTS.md, «Fora del MVP»). El
  tancament prepara i exporta; la factura es fa a Akaunting. Integració real amb Akaunting: FUTUR (cap API verificada).
- Base (v0.16.0):
  - `projects.contractType` `fixed_price` (import acordat i hores a `budget_revisions`, sense calendari de
    facturació) o `hourly` (`project_hourly_rates` per períodes, `billing_increment_minutes` 1/6/15/30);
  - `time_entries.billable` (per defecte cert) i `needs_review` (sessions massa llargues);
  - `direct_costs` per projecte, sense marca de «repercutible al client»;
  - `milestones` sense import; `legal_entities` (societat emissora) opcional al projecte; una moneda per projecte;
  - les sessions es poden editar sempre (les alienes, auditades); cap concepte de període tancat;
  - exportacions CSV existents (`/exports/time-entries.csv`, `/exports/projects.csv`), imports només amb permís
    financer.
- Invariants: diners en decimal exacte; desconegut ≠ zero (sense tarifa → incomplet, no 0); canviar una tarifa no
  recalcula l'històric; auditoria; tot per API i agents (els agents proposen el que toca imports: `approval: 'finance'`).
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.
- Contracte (fase B, 2026-11-23): [brief](../../features/month-close.md) · [spec](../../specs/month-close.md) · [v0.17.0](../../v0.17.0/overview.md).

## Decisions so far

- [El tancament del mes en eines comparables](./decisions/01-el-tancament-del-mes-en-eines-comparables.md) ([asset](./assets/01-el-tancament-del-mes-en-eines-comparables.md)) — recerca: tothom agrupa per client; preu tancat com a acordat menys facturat; bloqueig per data de tota l'empresa i per entrada facturada; facturat desfer-ho; Akaunting importa factures només en XLSX i amb número de factura (seria numerar); proposta client × societat × moneda × mes, esborrany → revisat → enviat, CSV/JSON neutre.
- [Què entra al tancament](./decisions/02-que-entra-al-tancament.md) — per hores, les sessions facturables arrodonides a la tarifa del dia (sense tarifa, incomplet); preu tancat, l'import del mes a mà veient acordat, enviat i pendent; costos amb marca «repercutible», sense recàrrec; un tancament per client × societat × moneda × mes.
- [Tancar i reobrir el període](./decisions/03-tancar-i-reobrir-el-periode.md) — bloqueja només el que hi ha dins (sessions del mes dels projectes inclosos, costos repercutibles, tarifes: `409 period_locked`); tanca i reobre qui té permís financer, reobrir amb motiu i auditat; impedeixen tancar les sessions per revisar, un temporitzador en marxa i la falta de tarifa; es pot tancar abans de final de mes; els agents proposen tancar, no reobren.
- [Facturat i exportació](./decisions/04-facturat-i-exportacio.md) — esborrany → tancat → enviat, amb la referència de la factura externa opcional (text lliure, es pot desfer, auditat); CSV neutre i JSON per API, sense impostos ni número; una línia per concepte i projecte més un detall per tasca i sessió; el client no en veu res.
- [La pantalla del tancament](./decisions/05-la-pantalla-del-tancament.md) — pestanya «Tancament» a Economia (només amb permís financer); qui no en té veu un candau i «Període tancat», sense imports; avisos de final de mes, de sessions per revisar que impedeixen tancar i de propostes d'agent; sense prototip.

## Not yet specified

<!-- destinació assolida (2026-11-23): la resta queda INICIAL a l'spec. -->

## Out of scope

- Emetre factures, numeració fiscal, impostos, cobraments i pagaments.
- Integració directa amb l'API d'Akaunting (FUTUR, sense API verificada).
- Bosses d'hores: feature pròpia (punt 8 del backlog).
- XLSX d'importació d'Akaunting i PDF de resum (tiquet 04): l'XLSX obliga a numerar factures.
- Mostrar el tancament al client al portal (tiquet 04).
- Disparadors d'automatització pel tancament: no demanats; es poden afegir més endavant.
