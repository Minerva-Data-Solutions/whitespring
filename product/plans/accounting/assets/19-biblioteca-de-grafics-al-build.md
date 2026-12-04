# 19 — Biblioteca de gràfics: mesura al build de producció

> Experiment per al pla `accounting` (continuació de l'[asset 03](03-biblioteca-de-grafics.md)). Data: 2026-12-03. Tot s'ha mesurat en un directori temporal, fora del repositori, amb les mateixes versions de Vue, Vite i Nuxt que Whitespring (`vue` 3.5.45, `vite` 8.3.7 amb rolldown 1.2.18, `@vitejs/plugin-vue` 6.0.10, `nuxt` 4.6.4). Les mides són les que imprimeix `vite build` (minificat; gzip de Vite). Res d'aquest document s'ha instal·lat al repositori.

## Resum

- **Guanya Unovis** (`@unovis/ts` + `@unovis/vue` 1.8.1, Apache-2.0), segons l'ordre confirmat pel propietari: el build de producció demostra que **ni `elkjs`, ni Leaflet, ni MapLibre, ni TopoJSON, ni dagre/graphlib entren al JavaScript del client**. Els mòduls que arriben al navegador són només Unovis, el wrapper de Vue, 13 mòduls de d3, `stylis`, `striptags` i `throttle-debounce`.
- **Pes**: el tauler complet (barres agrupades i apilades, línia, eixos, tooltip, llegenda, anell) afegeix **201,6 kB minificat / 62,4 kB gzip**, en un chunk que Nuxt només carrega a la pàgina que el fa servir. Chart.js + vue-chartjs amb registre selectiu: 187,3 kB / 65,4 kB gzip. Són equivalents; el pes no decideix.
- **Dues condicions per adoptar Unovis** (sense elles l'adopció no és neta):
  1. **Components de gràfic només de client** (`*.client.vue` o `<ClientOnly>` amb càrrega diferida). Si s'importen al servidor, el build no falla i l'SSR respon 200, però Nitro copia `elkjs`, `maplibre-gl`, `three`, `leaflet`, `topojson-client` i 25 paquets de d3 a `.output/server/node_modules` (16 MB). Amb `.client.vue`, cap d'aquests paquets arriba al servidor.
  2. **Un plugin de Vite de 8 línies** que elimina `maplibre-gl-worker-*.js` (485 kB) de la sortida. Vite l'emet com a fitxer en llegir `new URL('./maplibre-gl-worker.mjs', import.meta.url)` a `maplibre-gl` abans del tree-shaking: cap chunk, cap HTML ni el manifest de Nuxt el referencien i el navegador mai el descarrega, però acabaria a `.output/public/_nuxt` i a la imatge. El plugin està provat al build de Nuxt i el chunk resultant és idèntic.
- **`elkjs` és EPL-2.0** (llicència de copyleft feble): és dependència directa de `@unovis/ts`, per tant s'instal·la a `node_modules` a l'etapa de build del `Dockerfile`, però no entra al bundle (comprovat amb el source map i amb `grep`) ni a la imatge (el `runtime` només copia `.output`). Compleix la regla «res de GPL/AGPL/MPL al bundle»; s'ha d'anotar com a excepció de build, igual que axe-core a les proves.
- Chart.js queda com a segona opció vàlida: 3 paquets, tots MIT, sense cap de les dues condicions anteriors. No cal el pla (3) (SVG propi amb d3).

## Mesures

Variant | Chunk de la biblioteca (min / gzip) | Vue al costat (min / gzip) | Δ en un sol chunk vs. base (min / gzip) | Mòduls transformats
---|---|---|---|---
(c) Base: app Vue buida | — | 61,55 / 24,23 kB | — (total 62,39 / 24,58 kB) | 11
(a) Unovis 1.8.1 | **201,58 / 62,41 kB** | 63,78 / 25,00 kB | +204,59 / +62,89 kB | 992
(a) Unovis dins Nuxt 4.6.4 (chunk diferit de la pàgina) | 202,47 / 62,81 kB | (entrada de Nuxt, sense canvis) | — | 1.153 (tot el client)
(a) Fitxer orfe `maplibre-gl-worker` | 484,91 kB (no es carrega mai; s'elimina amb el plugin) | — | — | —
(b) Chart.js 4.6.2 + vue-chartjs 5.3.7 | **187,31 / 65,35 kB** | 62,38 / 24,53 kB | +188,87 / +65,42 kB | 15

Cerca de cadenes a tots els `.js` de sortida (Vite i Nuxt), sense source maps:

Cadena | Unovis | Chart.js
---|---|---
`elk` / `ELK` / `elkjs` | 0 | 0
`dagre` / `graphlib` | 0 | 0
`topojson` / `sankey` / `supercluster` | 0 | 0
`leaflet` | 2, només selectors CSS (`[data-vis-leaflet-map]`) de l'estil global d'Unovis; cap codi | 0
`maplibre` | 0 al chunk; 1 dins del fitxer orfe | 0

Fonts del chunk d'Unovis segons el source map: `@unovis/ts` (76 fitxers: contenidors XY i únic, eixos, barres agrupades i apilades, línia, anell, tooltip, llegenda i dos helpers petits de `graph` i `circular-bar`), `@unovis/vue` (12), d3-selection, d3-array, d3-dispatch, d3-timer, d3-color, d3-interpolate, d3-ease, d3-transition, d3-format, d3-scale, d3-path, d3-shape, d3-axis, `stylis`, `striptags`, `throttle-debounce`. Chart.js: `chart.js`, `@kurkle/color`, `vue-chartjs` (sense controladors de radar, polar, bombolla ni escales de temps o logarítmiques: el tree-shaking funciona).

Instal·lació: Unovis afegeix 105 paquets i ~124 MB a `node_modules` (MapLibre 39 MB, three 31 MB, elkjs 7,6 MB, Leaflet 5,9 MB). Chart.js n'afegeix 3 i ~7 MB. Cap dels dos arbres té scripts d'instal·lació.

## Llicències (arbre de producció transitiu, sense Vue)

- **Unovis — 105 paquets**: MIT 53 · ISC 37 (d3, kdbush, earcut…) · BSD-3-Clause 8 (d3-ease, d3-sankey, maplibre-gl, pbf…) · BSD-2-Clause 3 (leaflet 1.7.1, @mapbox/unitbezier, @mapbox/tiny-sdf) · Apache-2.0 2 (Unovis) · **`MIT OR Apache-2.0` 1** (`@maplibre/mlt` 1.4.0: dual permissiva, acceptable) · **EPL-2.0 1 (`elkjs` 0.10.2, fora del bundle)**. Cap 0BSD, CC0, BlueOak, GPL, AGPL ni MPL.
- **Al bundle d'Unovis** només hi ha Apache-2.0 (Unovis), ISC (d3), BSD-3-Clause (d3-ease) i MIT (stylis, striptags, throttle-debounce).
- **Chart.js — 3 paquets, tots MIT**: `chart.js` 4.6.2, `@kurkle/color` 0.6.6, `vue-chartjs` 5.3.7.
- Cap dels dos chunks conserva comentaris de llicència després de minificar: els avisos (Apache-2.0 d'Unovis, ISC de d3, BSD-3-Clause de d3-ease) s'han d'afegir al `NOTICE` del repositori. Unovis no porta fitxer `NOTICE` propi, només `LICENSE`.

## Tematització, SSR i accessibilitat

- **Variables CSS (Unovis): sí, i funcionen amb el mode fosc** perquè els colors es pinten com a `var(--vis-color0…5)` i `var(--vis-*)` (eixos, graella, tooltip, anell, barres) i es resolen en temps de pintat. El mode fosc propi d'Unovis només s'activa amb `html[data-theme="dark"]`, `.dark-theme` o `.theme-dark`: **no** reconeix el tema `whitespring-dark` de DaisyUI ni `prefers-color-scheme`. Solució: definir els `--vis-*` a partir dels tokens de DaisyUI (`--vis-color0: var(--color-primary)`, `--vis-axis-tick-label-color: var(--color-base-content)`…) en una classe del contenidor; el canvi de tema no demana re-renderitzar.
- Unovis injecta el seu CSS en temps d'execució amb un `<style>` (stylis). Avui l'app no té una CSP global; si se n'hi posa una, cal `globalThis.UNOVIS_NONCE` o `style-src` amb `'unsafe-inline'`.
- **SSR**: `import('@unovis/ts')` i `@unovis/vue` funcionen a Node 25 sense `window` (544 ms d'importació en fred, perquè carrega MapLibre i Leaflet), i `renderToString` torna contenidors buits. Nuxt ho ha de pintar només al client igualment (condició 1). Chart.js també s'importa i es renderitza al servidor sense errors (dona un `<canvas>` buit).
- **Chart.js i el canvas**: el contingut d'un `<canvas>` no existeix per als lectors de pantalla ni per a la cerca de text, no respon al mode de contrast forçat ni al zoom de text, i els colors s'han de passar per JS (cal llegir els tokens amb `getComputedStyle` i tornar a pintar en canviar de tema). vue-chartjs dona `role="img"`, `ariaLabel`, `ariaDescribedby` i contingut alternatiu dins del `<canvas>`. Unovis posa `role="figure"` i `aria-label` al contenidor, i l'SVG respon al contrast forçat. En tots dos casos els tooltips són només de ratolí: **la taula de dades és l'alternativa real**, i el gràfic fa de resum visual amb `aria-describedby` cap a la taula.

## Riscos

- **Arbre de dependències gran per a un ús petit** (105 paquets, 124 MB instal·lats; MapLibre, three i Leaflet per a mapes que no farem servir). Superfície de cadena de subministrament més gran, actualitzacions de seguretat que no ens afecten però s'han de revisar, i `three` 0.135.0 i `leaflet` 1.7.1 fixats a versions antigues per Unovis.
- **Regressió silenciosa**: un `import` d'Unovis fora d'un component `.client` tornaria a portar 16 MB de dependències al servidor, i una actualització de MapLibre podria canviar el nom del worker. Convé una prova de build que falli si `.output` conté `elk`, `maplibre`, `leaflet` o `three` (els `grep` d'aquest document, automatitzats).
- **EPL-2.0 a l'etapa de build**: no es distribueix, però s'ha d'anotar com a excepció confirmada.
- Unovis té una comunitat més petita que Chart.js (menys exemples i respostes publicades).

## Versions a fixar (exactes, sense `^`)

- **Opció escollida**: `@unovis/ts` **1.8.1** + `@unovis/vue` **1.8.1** (dependències de producció; la resta queda fixada per `bun.lock`), més el plugin `drop-orphan-maplibre-worker` a `nuxt.config.ts` (`vite.plugins`).
- **Alternativa**: `chart.js` **4.6.2** + `vue-chartjs` **5.3.7** (arrossega `@kurkle/color` 0.6.6).

## Com s'ha mesurat

1. Tres projectes Vite + Vue mínims amb versions exactes (`bun install`): (c) base amb un `App.vue` buit; (a) Unovis amb `VisXYContainer` + `VisGroupedBar` + `VisLine` + `VisAxis` ×2 + `VisTooltip`, un segon contenidor amb `VisStackedBar`, `VisBulletLegend` i `VisSingleContainer` + `VisDonut`, sobre 24 mesos de dades; (b) Chart.js amb `ChartJS.register(...)` només dels controladors, elements, escales i plugins usats, i `Bar` (agrupat i apilat), `Line` i `Doughnut` de vue-chartjs.
2. `vite build` dues vegades: en un sol chunk (Δ respecte de la base) i amb `advancedChunks` de rolldown separant Vue i `node_modules` per aïllar el pes de la biblioteca.
3. Fonts incloses: llista `sources` del source map de cada chunk. Cadenes: `grep` de `elk`, `ELK`, `leaflet`, `maplibre`, `topojson`, `dagre`, `graphlib`, `sankey`, `supercluster` i `three` a cada `.js` de sortida.
4. Nuxt 4.6.4 mínim amb el component com a `FinanceCharts.client.vue` (`<LazyFinanceCharts />`): `nuxt build`, manifest del client, referències al chunk i al worker, `.output/server/node_modules`. Variant amb el component importat al servidor: `nuxt build`, arrencada de `.output/server/index.mjs` i petició a `/`. Repetit amb el plugin que elimina el worker orfe.
5. Llicències: recorregut propi de `dependencies` des de cada paquet arrel, llegint el camp `license` de cada `package.json` instal·lat; el text d'`elkjs` s'ha llegit al seu `LICENSE.md`.
6. SSR: `import()` dels paquets i `renderToString` de `vue/server-renderer` a Node 25.6.1.
