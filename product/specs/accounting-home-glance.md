# Inici de comptabilitat: el primer cop d'ull — spec

## Version & scope

**v0.35.0** · brief [features/accounting-home-glance.md](../features/accounting-home-glance.md) · camí curt del
pathfinder (sense mapa).

**Dins:** R1–R6 del brief. **Fora:** ginys personalitzables, menú «⋮» per targeta, conversió de monedes, canvis d'API.

## Decisions locked

CONFIRMADES pel propietari al xat (2026-12-07, «Tot per defecte»), a partir d'una captura de l'inici d'Akaunting:

1. **Ordre:** a dalt de tot, «Per cobrar» i «Per pagar» costat a costat; sota, el flux de caixa a tota l'amplada. El
   resum del període, els comptes, el detall i els últims moviments queden a sota, igual.
2. **Per cobrar / per pagar:** total pendent en una línia; una barra única (obert en sorra, vençut en coral ratllat, amb
   text, mai només color); «Obert» i «Vençut» amb els imports; el desglossament per dies de retard plegat sota
   «Vençut ▾»; «Veure-ho tot» a la llista filtrada.
3. **Flux de caixa:** entrades com a barres cap amunt (sàlvia), sortides cap avall (coral), resultat com a línia
   (pissarra) al mateix eix; a la dreta, «Entrades − Sortides = Resultat» del període; criteri de caixa sempre.
   Substitueix el gràfic actual (barres costat a costat i variació neta a part, revisió d'UI de la v0.29.0, rondes 2–3):
   amb barres divergents la línia ja no aixafa les barres.
4. **Mesos:** els del període triat a la capçalera (per defecte, de gener al mes actual); més de 12, es mou com ara.
5. **Mòbil:** targetes una sota l'altra; barres més estretes; els totals en una línia sota el gràfic.
6. **Ingressos i despeses** (meritació): al detall del període, amb el mateix estil divergent.
7. **Versió:** v0.35.0 (era la v0.34.0, que han pres els temes); abans, la v0.33.1 (pàgina de dreceres i llista ràpida a Avui).
8. **Prototip:** no; jutge d'UI amb captures durant la construcció.

Decisions de spec, INICIALS:
- **Els totals de la dreta** surten de `figures` quan el criteri és caixa i, si no, de la suma de `months[].cashIn` /
  `cashOut` / `net`, que ja calcula el servidor per mes (cap suma nova al navegador si l'API ja la dona: si cal, s'afegeix
  `cashTotals` a la resposta).
- **Escala:** simètrica només si les dues bandes tenen valors; si un mes no té cap moviment, no hi ha barra (mai 0
  dibuixat com a valor desconegut).
- **Colors:** sàlvia (`--tone-sage`) per a entrades, coral suau (`--tone-rose` amb vora de tinta) per a sortides,
  pissarra (`--color-primary`) per a la línia; mode fosc amb els tons foscos del tema.

## User stories & flows

1. Comptabilitat › Inici → la primera pantalla mostra Per cobrar, Per pagar i el flux de caixa.
2. «Vençut ▾» → s'obre el desglossament 1–30, 31–60, 61–90, > 90 dies; l'import de «Vençut» porta a la llista vençuda.
3. Clic, teclat o tàctil sobre un mes → la frase del mes (entrades, sortides, resultat), com ara.

## Architecture touchpoints

`app/components/AccountingDashboard.vue` (ordre de les seccions), `AccountingDashboardOutstanding.vue` (format nou de la
targeta), `ChartMonthlyBars.vue` + `ChartMonthlyBarsPlot.client.vue` (mode divergent amb línia al mateix eix i columna
de totals), `app/utils/charts.ts`, `i18n/locales/ca.json`, e2e d'accessibilitat de l'Inici i `e2e/` de la comptabilitat.

## API

Cap canvi, llevat que els totals de caixa del període no hi siguin: llavors `cashTotals { in, out, net }` additiu a
`AccountingDashboard` (servei + esquema + prova de contracte).

## Behaviors

1. **Mateixos números que ara:** cap xifra canvia de valor, només de lloc i de forma.
2. **Cap valor només per color:** «Obert» i «Vençut» escrits; el vençut, ratllat.
3. **Desconegut ≠ zero:** un mes sense dades no té barra; una moneda sense despeses ho diu (com ara).
4. **Teclat i lector de pantalla:** el mes triat té la seva frase en una regió `polite`; la taula mensual continua.

## Build tickets

### OR-1 — Per cobrar i per pagar a dalt
Done means: la primera secció de l'Inici són les dues targetes amb el format nou i el desglossament plegat.
- [ ] Ordre de seccions a `AccountingDashboard.vue`.
- [ ] `AccountingDashboardOutstanding.vue`: total, barra única, «Obert» / «Vençut ▾», desglossament plegat.
- [ ] e2e i axe de l'Inici actualitzats.

### OR-2 — Flux de caixa divergent
Done means: el flux de caixa té entrades amunt, sortides avall, la línia de resultat al mateix eix i els totals a la dreta.
- [ ] Mode divergent a `ChartMonthlyBars` / `ChartMonthlyBarsPlot.client.vue` amb la línia al mateix eix.
- [ ] Columna «Entrades − Sortides = Resultat» (a sota en mòbil).
- [ ] El mateix estil per a «Ingressos i despeses» al detall.
- [ ] Proves de `app/utils/charts.ts` si hi ha lògica nova; e2e i axe.

### OR-3 — Docs i verificació
- [ ] `docs/product-spec.md` (Comptabilitat: inici), `docs/verification.md`, changelog v0.35.0, roadmap.
- [ ] Jutge d'UI amb captures (escriptori i 375 px, clar i fosc).
