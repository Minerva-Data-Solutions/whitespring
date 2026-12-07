# Inici de comptabilitat: el primer cop d'ull

## Version

**v0.35.0** (CONFIRMAT pel propietari, 2026-12-07, «Tot per defecte»; era la v0.34.0, que han pres els temes). Després de la v0.33.1.

## Plan

- Camí curt del pathfinder (sense mapa): les vuit preguntes i les respostes són a la [spec](../specs/accounting-home-glance.md).
- Referència: la pàgina d'inici d'Akaunting que el propietari va enviar al xat (per cobrar, per pagar i flux de caixa),
  ja estudiada a [accounting 19](../plans/accounting/assets/19-la-pagina-d-inici-d-akaunting.md).
- Parteix de l'Inici de la v0.29.0 ([accounting-treasury](accounting-treasury.md)).

## Description

- **El primer que es veu a Comptabilitat › Inici:** «Per cobrar» i «Per pagar» costat a costat, cadascun amb el total
  pendent, una barra d'obert i vençut i els dos imports; a sota, el **flux de caixa** del període a tota l'amplada.
- **Un flux de caixa que s'entén d'un cop d'ull:** entrades cap amunt, sortides cap avall i el resultat com una línia
  sobre el mateix eix; a la dreta, «Entrades − Sortides = Resultat».
- **Amb l'estil de Whitespring** (brutalisme suau, paleta Minerva afinada), no el d'Akaunting.

## Value

La persona que porta la comptabilitat obre l'Inici i, sense baixar, sap quant li deuen, quant deu, quina part ja ha
vençut i si aquest any entra més del que surt. Avui ho ha de buscar entre el resum del període i un gràfic separat.

## Primary User Stories

1. Com a administradora, obro Comptabilitat i veig «Per cobrar: 37.498,34 €», una barra on el vençut és més d'un terç i
   «Vençut 14.589,68 € ▾»; obro el desglossament i veig quant fa més de 90 dies.
2. Com a administradora, veig al flux de caixa que el maig va entrar molt però també va sortir molt, i a la dreta que
   l'any porta 54.219,60 € de resultat de caixa.
3. Com a persona amb lector de pantalla, cada barra i cada mes tenen el seu text; res es llegeix només pel color.

## Requirements

- R1 **Ordre:** «Per cobrar» i «Per pagar» primer, i el flux de caixa a sota, abans del resum del període; la resta de
  l'Inici queda igual i a sota.
- R2 **Per cobrar / per pagar:** total pendent, una barra única (obert en sorra, vençut en coral ratllat, amb el nom
  escrit), «Obert» i «Vençut» amb imports, desglossament per dies de retard plegat sota «Vençut ▾», «Veure-ho tot» a la
  llista filtrada. Sense res pendent, una línia (com ara).
- R3 **Flux de caixa:** barres divergents (entrades amunt, sortides avall) i línia de resultat al mateix eix; columna de
  totals a la dreta; criteri de caixa sempre; els mesos del període triat (més de 12: es mou com ara).
- R4 **Ingressos i despeses** (meritació), al detall del període, amb el mateix estil divergent.
- R5 **Mòbil:** targetes una sota l'altra; barres més estretes; totals en una línia sota el gràfic.
- R6 **Accessible:** cada mes llegible amb teclat i tàctil (com ara), cap valor només per color, axe net en clar i fosc.

## Constraints

- **Sense canvis d'API:** `GET /accounting/dashboard` ja dona `receivables`, `payables` (amb `aging`) i `months`
  (`cashIn`, `cashOut`, `net`). Si cal alguna dada, es calcula al servidor (AGENTS.md).
- **Mateixa biblioteca:** Unovis, només de client (accounting 19).
- **Desconegut ≠ zero** i cap moneda convertida, com ara.

## Dependencies

- `AccountingDashboard.vue`, `AccountingDashboardOutstanding.vue`, `ChartMonthlyBars.vue` + `ChartMonthlyBarsPlot.client.vue`,
  `app/utils/charts.ts`, `app/utils/dashboard.ts`.
