# Inici de comptabilitat: el primer cop d'ull — spec

## Version & scope

**v0.35.0** · brief [features/accounting-home-glance.md](../features/accounting-home-glance.md) · camí curt del
pathfinder (sense mapa).

**Dins:** R1–R6 del brief. **Fora:** ginys personalitzables, menú «⋮» per targeta, conversió de monedes, canvis d'API
(llevat de `cashTotals`, additiu).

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

Decisions de spec, INICIALS (revisades durant la construcció amb el jutge d'UI, 10 rondes):
- **Els totals de la dreta** surten de `cashTotals { in, out, net }`, additiu a `AccountingDashboard` (sempre de caixa,
  sigui quin sigui el criteri): el navegador no suma res.
- **Escala:** no simètrica; va del valor més baix al més alt amb ticks rodons que sempre inclouen el 0, i es calcula amb
  tot el període (paginar una finestra més curta no la canvia). Un mes sense moviment no té barra (mai 0 dibuixat).
- **Colors:** sàlvia (`--tone-sage`) per a entrades, coral suau (`--tone-rose`) per a sortides, totes dues amb vora de
  tinta; la línia en pissarra pròpia (`--chart-result`, clara i fosca), no `--color-primary`: el primari de la marca és
  configurable (coral a Minerva) i es confonia amb les sortides.
- **Nom de la línia:** «Variació de caixa», no «Resultat»: «Resultat del període» (meritació) és a la mateixa pantalla
  amb un altre número.
- **Criteri «Facturat | Cobrat i pagat»:** surt dels filtres de dalt i va al costat de «Resultat del període», el primer
  bloc que canvia; «Avui · 7 de desembre — Sigui quin sigui el període» encapçala les dues targetes, que no en depenen.
- **Ingressos i despeses** (meritació): sempre en parelles des del zero, despeses cap avall amb vora discontínua (també a
  la llegenda i als totals); els ingressos poden ser negatius (més rectificatives que factures), i llavors ho diu una nota.
  El flux de caixa (mai negatiu) manté les barres apilades amunt i avall.
- **Sense moviment de caixa:** «Flux de caixa» es queda sempre a dalt (la part de dalt té sempre la mateixa forma), però
  un període sense cap cobrament, pagament ni moviment de tresoreria (una altra moneda, típicament) diu «No hi ha moviment
  en aquest període.» en una línia, sense dibuixar zeros.
- **Mes triat:** un selector natiu sota una cara visible que mostra el nom sencer i fa salt de línia; «‹ ›» al costat o a
  sota si no hi caben; una sola regió `polite` diu el mes (i el rang quan la finestra es mou, per «‹ ›» de la finestra o per un mes de fora).
- **Text gran:** les consultes de contenidor van en rem (més text, menys columnes): targetes una sota l'altra sota 46rem,
  xifres del resultat en 1, 2 o 3 columnes, totals que salten de línia només quan no hi caben; el gràfic té el marc en
  rem, l'eix creix amb el text i mostra 12, 6 o 3 mesos segons l'amplada útil (amb el rang visible i «‹ ›»). El total
  de «Per cobrar» i «Per pagar» creix amb el text i només s'encongeix (com a molt 1,75rem, mai per sota del que cap a la
  targeta) quan set xifres al 200 % no hi caben.

## User stories & flows

1. Comptabilitat › Inici → la primera pantalla mostra Per cobrar, Per pagar i el flux de caixa.
2. «Vençut ▾» → s'obre el desglossament 1–30, 31–60, 61–90, > 90 dies; l'import de «Vençut» porta a la llista vençuda.
3. Clic, teclat o tàctil sobre un mes → la frase del mes (entrades, sortides, resultat), com ara.

## Architecture touchpoints

`app/components/AccountingDashboard.vue` (ordre de les seccions), `AccountingDashboardOutstanding.vue` (format nou de la
targeta), `ChartMonthlyBars.vue` + `ChartMonthlyBarsPlot.client.vue` (mode divergent amb línia al mateix eix i columna
de totals), `app/utils/charts.ts`, `i18n/locales/ca.json`, e2e d'accessibilitat de l'Inici i `e2e/` de la comptabilitat.

## API

`cashTotals { in, out, net }` additiu a `GET /api/v1/accounting/dashboard` (servei, esquema de resposta i prova): els
totals de caixa del període, sempre de caixa. Cap altre canvi.

## Behaviors

1. **Mateixos números que ara:** cap xifra canvia de valor, només de lloc i de forma.
2. **Cap valor només per color:** «Obert» i «Vençut» escrits; el vençut, ratllat.
3. **Desconegut ≠ zero:** un mes sense dades no té barra; una moneda sense despeses ho diu (com ara).
4. **Teclat i lector de pantalla:** el mes triat té la seva frase en una regió `polite`; la taula mensual continua.

## Build tickets

### OR-1 — Per cobrar i per pagar a dalt
Done means: la primera secció de l'Inici són les dues targetes amb el format nou i el desglossament plegat.
- [x] Ordre de seccions a `AccountingDashboard.vue`.
- [x] `AccountingDashboardOutstanding.vue`: total, barra única, «Obert» / «Vençut ▾», desglossament plegat.
- [x] e2e i axe de l'Inici actualitzats.

### OR-2 — Flux de caixa divergent
Done means: el flux de caixa té entrades amunt, sortides avall, la línia de resultat al mateix eix i els totals a la dreta.
- [x] Mode divergent a `ChartMonthlyBars` / `ChartMonthlyBarsPlot.client.vue` amb la línia al mateix eix.
- [x] Columna «Entrades − Sortides = Resultat» (a sota en mòbil).
- [x] El mateix estil per a «Ingressos i despeses» al detall.
- [x] Proves de `app/utils/charts.ts` si hi ha lògica nova; e2e i axe.

### OR-3 — Docs i verificació
- [x] `docs/product-spec.md` (Comptabilitat: inici), `docs/verification.md`, changelog v0.35.0, roadmap.
- [x] Jutge d'UI amb captures (escriptori i 375 px, clar i fosc).
