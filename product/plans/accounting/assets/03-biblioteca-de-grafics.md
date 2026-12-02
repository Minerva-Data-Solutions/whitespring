# 03 — Biblioteca de gràfics: llicència d'ApexCharts i alternatives

> Recerca per al pla `accounting`, tiquet 03. Data: 2026-12-01. Fonts primàries: el fitxer `LICENSE` dins de cada paquet publicat a npm (llegit a la versió exacta), el registre d'npm (versions, dates, camp `license`, dependències), l'historial de commits del repositori oficial d'ApexCharts, les pàgines oficials de llicència i la documentació oficial de cada biblioteca. **Això no és assessorament legal**: és una lectura dels textos de llicència per decidir una dependència. Els pesos són **mesures pròpies** fetes amb l'API de bundlejs (esbuild, minificat + gzip) el mateix dia: serveixen per comparar, no substitueixen la mesura amb el build real de Nuxt. Les condicions de llicència d'ApexCharts es resumeixen amb paraules pròpies i s'indica on és cada clàusula. Només se'n cita literalment una frase. El que no s'ha pogut comprovar en una font primària porta **UNVERIFIED**. L'API de GitHub ha limitat les consultes a mitja recerca: l'activitat d'uPlot, Unovis, Plot i Chartist surt de les dates de publicació a npm, no del repositori.

## Resum

- **ApexCharts ja no és MIT.** Des del 2025-07-09 (commit `bd3857b1`, el que publica la v5.0.0 amb la llicència dual) el repositori i el paquet porten una llicència pròpia de dos nivells: *Community* gratuïta per a organitzacions de menys de 2 M USD i *Commercial* de pagament per a la resta. El record del propietari és correcte.
- **L'última versió MIT és la 4.7.0** (2025-04-24). La 5.0.0 és ambigua: el `package.json` encara diu `MIT`, però el fitxer `LICENSE` del mateix paquet ja és el text dual. Des de la 5.2.0 el camp diu «ApexCharts License» i avui (8.10.0, 2026-11-30) diu `SEE LICENSE IN LICENSE.md`.
- **No encaixa amb Whitespring.** La llicència gratuïta prohibeix incloure la biblioteca en un producte que es distribueix a clients, sigui quina sigui la mida de qui el distribueix, i prohibeix subllicenciar-la amb altres termes. Per redistribuir cal la llicència OEM: 14.999 USD per aplicació i any. La pàgina OEM ho diu sense matisos: «No free redistribution, even if your app is free or open-source.» ([OEM](https://apexcharts.com/license/oem/)).
- **Quedar-se a la 4.7.0 és legal però és un carreró sense sortida**: cap versió 4.x des de fa dinou mesos, cap correcció futura, 156 kB gzip sense tree-shaking.
- **Totes les alternatives revisades tenen llicència permissiva verificada**: Chart.js, vue-chartjs, vue-echarts i uPlot (MIT), ECharts i Unovis (Apache-2.0), Observable Plot (ISC), Chartist («MIT OR WTFPL»).
- **Proposta:** Unovis (`@unovis/vue` + `@unovis/ts` 1.8.1, Apache-2.0), perquè és SVG i es tematitza amb variables CSS. Segona opció: Chart.js 4.6.2 + vue-chartjs 5.3.7 (MIT), amb l'arbre de dependències més net. Cap de les dues dona per si sola l'accessibilitat que demana Whitespring: la taula de dades alternativa l'ha de fer l'aplicació en tots els casos.

## Taula comparativa

Pes: gzip del conjunt necessari per al tauler (barres agrupades i apilades, línia, àrea, anell, eixos, llegenda, tooltip), amb les dependències incloses i sense Vue.

| Biblioteca | Versió (data npm) | Llicència (fitxer llegit) | Pes gzip | Render | Vue 3 / Nuxt 4 | Variables CSS | Accessibilitat pròpia | Manteniment |
|---|---|---|---|---|---|---|---|---|
| ApexCharts | 8.10.0 (2026-11-30) | Pròpia, dual (`LICENSE.md`) | 296 kB sencer · 225 kB modular | SVG | `vue3-apexcharts` 1.11.3 (mateixa llicència), 2 kB | UNVERIFIED | Teclat, ARIA, paletes per a daltonisme | Molt actiu (10 versions en 5 setmanes) |
| ApexCharts 4.7.0 | 4.7.0 (2025-04-24) | MIT | 156 kB sencer | SVG | `vue3-apexcharts` 1.8.0 (MIT) | UNVERIFIED | UNVERIFIED | Congelat: cap 4.x posterior |
| Chart.js | 4.6.2 (2026-11-23) | MIT | 68 kB (72 kB sencer) | Canvas | `vue-chartjs` 5.3.7 (MIT), 1,5 kB | No: colors per JS | Cap per defecte: cal `role`, `aria-label` i contingut alternatiu | Actiu |
| Apache ECharts | 6.1.0 (2026-05-19) | Apache-2.0 (+ zrender BSD-3-Clause, tslib 0BSD) | 200 kB (387 kB sencer) | Canvas o SVG | `vue-echarts` 8.3.2 (MIT), 6 kB · mòdul `nuxt-echarts` 1.1.0 (MIT) | No: temes per JS, `setTheme` dinàmic | Descripció generada i trames (`AriaComponent`, desactivat per defecte) | Actiu (fundació Apache) |
| uPlot | 1.6.32 (2025-03-14) | MIT | 23 kB | Canvas | Sense wrapper oficial | No | Cap de documentada | Última versió fa 20 mesos |
| Unovis | 1.8.1 (2026-11-10) | Apache-2.0 | 68 kB + wrapper (< 9 kB) | SVG | `@unovis/vue` 1.8.1 (Apache-2.0), components Vue | **Sí, natiu** (`--vis-*`) | Només `ariaLabel` al contenidor | Actiu (6 versions en 5 mesos) |
| Observable Plot | 0.6.19 (2026-11-05) | ISC | 96 kB (132 kB sencer) | SVG | Sense wrapper: cal muntar el node a mà | Sí: accepta `var(...)` com a color | `ariaLabel`, `ariaDescription`, `ariaHidden` | Irregular: 0.6.17 (2025-02) → 0.6.18 (2026-11) |
| Chartist | 2.4.0 (2026-11-26) | MIT OR WTFPL | 20 kB (28 kB sencer) | SVG | Sense wrapper oficial (UNVERIFIED) | **Sí, natiu** (`--ct-*`) | No documentada; paleta accessible opcional | v2 molt nova: 2.0.0 el 2026-10-16 |
| SVG propi | — | Codi de Whitespring | 0 kB de dependència | SVG | Components Vue propis, SSR real | Sí, total | La que s'hi construeixi | Propi |

## 1. Llicència d'ApexCharts

**Cronologia verificada** (registre d'npm + fitxer `LICENSE` de cada paquet + commits del fitxer al repositori):

| Versió | Data | Camp `license` a npm | Fitxer de llicència al paquet |
|---|---|---|---|
| 4.7.0 | 2025-04-24 | `MIT` | Text MIT (copyright 2018 ApexCharts) |
| 5.0.0 | 2025-07-09 19:08 UTC | `MIT` | **Text dual** (Community / Commercial) |
| 5.1.0 | 2025-07-09 19:12 UTC | (buit) | Text dual |
| 5.2.0 | 2025-07-09 19:19 UTC | `ApexCharts License` | Text dual |
| 5.3.2 | 2025-07-29 | `SEE LICENSE IN LICENSE` | Text dual |
| 7.9.0 | 2026-10-09 | `SEE LICENSE IN LICENSE.md` | Text dual, ampliat |
| 8.10.0 | 2026-11-30 | `SEE LICENSE IN LICENSE.md` | Text dual, ampliat |

- El canvi és el commit `bd3857b1` del 2025-07-09. L'anunci oficial al blog és del 2025-06-26 ([New Licensing Model](https://apexcharts.com/blog/new-licencing-model/)) i no diu a partir de quina versió s'aplica ni què passa amb les versions MIT anteriors.
- El text s'ha endurit amb el temps. A la 5.0.0 el llindar era només la facturació anual i la llicència gratuïta permetia modificar i redistribuir amb atribució. Des de la tardor del 2026 (commits `c5dabb22`, 2026-10-01, i `8812ff36`, 2026-11-27) el llindar compta facturació, pressupost operatiu, finançament o recursos equivalents, incloent-hi matriu i filials, i s'hi ha afegit la prohibició de distribuir la biblioteca dins d'un producte.
- GitHub classifica el repositori com a llicència «Other» (`NOASSERTION`): no és cap llicència SPDX reconeguda.

**Què diu avui** (`LICENSE.md` de la 8.10.0 i [pàgina de llicències](https://apexcharts.com/license)):

- *Community* (gratuïta): per a persones, entitats educatives o sense ànim de lucre i empreses per sota de 2 M USD en qualsevol de les mesures. Permet ús comercial, modificar i compartir el codi amb atribució. Prohibeix l'ús per a organitzacions al llindar o per sobre, l'ús en productes de gràfics competidors, subllicenciar amb altres termes i incloure la biblioteca en un producte que es distribueix a clients (secció «Not allowed» de *Community License*).
- *Commercial* (de pagament, per desenvolupador i any: 199, 349 o 599 USD segons el pla, [preus](https://apexcharts.com/pricing)): eines internes, feina per a clients i aplicacions comercials. Prohibeix vendre o llicenciar el mateix producte a diversos clients, que considera redistribució.
- *OEM / Redistribution* (14.999 USD per aplicació i any, més una llicència per desenvolupador): obligatòria si la biblioteca va dins d'un producte que es distribueix a clients o a altres desenvolupadors. La pàgina OEM hi inclou expressament els productes instal·lats i *on-premises*, i les aplicacions gratuïtes o de codi obert. Si la subscripció caduca, s'ha de deixar de redistribuir.
- Excepció: una aplicació **allotjada** que només mostra gràfics predefinits no necessita OEM. No s'aplica a un producte que tercers s'instal·len.
- Acceptació: el text diu que instal·lar el paquet (`npm install apexcharts`) ja implica acceptar la llicència que correspongui.
- El paquet porta un mòdul `src/modules/license/LicenseEnforcer.js` que pinta una marca d'aigua quan es fan servir funcions *Premium* sense clau. Els tipus de gràfic d'aquest tauler no hi entren.

**`vue3-apexcharts`**: MIT fins a la 1.8.0 (2024-11-22, `peerDependencies: apexcharts >=4.0.0`). Des de la 1.9.0 (2025-10-13) porta el mateix text dual, i la 1.11.3 (2026-10-12) exigeix `apexcharts >=5.10.0`.

**Quedar-se a l'última versió MIT** (apexcharts 4.7.0 + vue3-apexcharts 1.8.0):

- La llicència MIT d'aquestes versions continua valent per a qui les fa servir: l'anunci no les retira i cap de les dues està marcada com a obsoleta a npm.
- No hi ha cap versió 4.x posterior al 2025-04-24. Tot el desenvolupament (de la 5 a la 8) és sota la llicència nova, i res indica que les correccions es portin a la 4.x.
- OSV no llista cap vulnerabilitat per a `apexcharts@4.7.0` ni per a `vue3-apexcharts@1.8.0` a data d'avui. Això no garanteix res de cara al futur.
- Pesa 156 kB gzip i no admet imports parcials.
- Una actualització automàtica (Renovate, `bun update`) passaria a la 5.x sense avís visible, perquè la 5.0.0 encara es declara `MIT` al registre.

## 2. Compatibilitat amb un projecte Apache-2.0 que es redistribueix

No és compatible, per quatre raons independents. Qualsevol d'elles ja ho descarta.

1. **Whitespring és exactament el cas que demana OEM.** És un producte que altres empreses s'instal·len als seus servidors. La llicència gratuïta ho exclou sigui quina sigui la mida de qui distribueix, i la pàgina OEM nega la redistribució gratuïta encara que l'aplicació sigui de codi obert.
2. **No es poden traspassar els drets.** Apache-2.0 dona a qui rep Whitespring el dret d'usar-lo, modificar-lo i redistribuir-lo sense condicions de mida. La llicència d'ApexCharts prohibeix subllicenciar amb altres termes i limita l'ús per facturació. Un operador de més de 2 M USD que instal·lés Whitespring hauria de comprar una llicència d'un tercer per fer servir una part del producte.
3. **No és una llicència de codi obert.** Restringeix qui pot usar el programa i per a què (llindar econòmic, productes competidors). Whitespring deixaria de poder-se presentar com a Apache-2.0 sense excepcions.
4. **Regla del repositori.** `AGENTS.md` només admet MIT, BSD, Apache-2.0 i ISC al bundle.

L'única via per fer servir l'ApexCharts actual seria comprar l'OEM cada any i assumir que la redistribució s'ha d'aturar si la subscripció caduca. Això és una dependència externa obligatòria de pagament, i per tant una decisió que cal elevar al propietari. Si aquesta via interessa, cal que un advocat revisi el text.

## 3. Alternatives

### Chart.js 4.6.2 + vue-chartjs 5.3.7 (MIT)

- **Llicència**: MIT als dos paquets (`LICENSE.md`, «Chart.js Contributors»; `LICENSE`, Jakub Juszczak). Una sola dependència: `@kurkle/color` (MIT).
- **Pes**: 68 kB gzip amb els controladors i elements registrats per a barres, línia, àrea i anell. El paquet sencer en fa 72: el nucli és la major part i el tree-shaking estalvia poc.
- **Vue / Nuxt**: `vue-chartjs` exporta un component per tipus (`Bar`, `Line`, `Doughnut`). Les peces de Chart.js es registren a mà amb `ChartJS.register(...)`. La guia no parla de Nuxt ni d'SSR. Com que pinta en un `<canvas>`, ha d'anar en un component només de client.
- **Tema**: els colors es passen per JavaScript. Cal llegir les variables CSS amb `getComputedStyle` i tornar a pintar quan canvia el tema. Que un `<canvas>` no resol `var(...)` no s'ha comprovat a la documentació de Chart.js: UNVERIFIED.
- **Accessibilitat**: la [documentació](https://www.chartjs.org/docs/latest/general/accessibility.html) diu que el contingut del canvas no és accessible per als lectors de pantalla i que és feina de qui l'integra afegir `role="img"`, `aria-label` i contingut alternatiu. `vue-chartjs` accepta `aria-label`, `aria-describedby` (per apuntar a una taula) i un slot de contingut alternatiu. No documenta navegació per teclat.
- **Manteniment**: 4.6.1 (2026-10-22) i 4.6.2 (2026-11-23). Hi va haver un any sense versions entre la 4.5.1 i la 4.6.1. `vue-chartjs` ha publicat tres versions el novembre del 2026.

### Apache ECharts 6.1.0 + vue-echarts 8.3.2

- **Llicència**: Apache-2.0 amb fitxer `NOTICE` de l'Apache Software Foundation, que caldria reproduir. El `LICENSE` declara fragments de d3 sota BSD-3-Clause. Dependències: `zrender` (BSD-3-Clause) i `tslib` (0BSD, que no és literalment a la llista d'`AGENTS.md`). `vue-echarts` és MIT.
- **Pes**: 200 kB gzip amb `BarChart`, `LineChart`, `PieChart`, quadrícula, tooltip, llegenda, dataset, ària i el renderitzador SVG (197 amb canvas). És el triple que Chart.js o Unovis.
- **Vue / Nuxt**: el README de `vue-echarts` diu que el servidor només renderitza el contenidor i que ECharts s'inicialitza al navegador en muntar. Hi ha un mòdul `nuxt-echarts` 1.1.0 (MIT), no revisat a fons.
- **Tema**: temes en JavaScript. ECharts 6 afegeix el canvi de tema dinàmic amb `setTheme` sense recrear el gràfic ([novetats v6](https://echarts.apache.org/handbook/en/basics/release-note/v6-feature/)). No parla de variables CSS: caldria el mateix pont que amb Chart.js.
- **Accessibilitat**: la millor de les revisades. Amb `AriaComponent` genera una descripció textual del gràfic i ofereix trames (`aria.decal`) perquè les sèries no es distingeixin només pel color ([guia](https://echarts.apache.org/handbook/en/best-practices/aria/)). Ve desactivat per defecte. La guia no documenta navegació per teclat.
- **Manteniment**: 6.0.0 (2025-07-30), 6.1.0 (2026-05-19). `vue-echarts` és actiu (8.3.2, 2026-10-09).

### uPlot 1.6.32 (MIT)

- 23 kB gzip i molt ràpid, però el README el descriu com a gràfic de sèries temporals, línies, àrees, OHLC i barres: **no té anell ni sectors**. Pinta en canvas, no documenta cap funció d'accessibilitat i no té wrapper oficial per a Vue. Última versió el 2025-03-14.
- Descartat: no cobreix el gràfic de despeses per categoria i obligaria a tenir una segona solució.

### Unovis 1.8.1 (`@unovis/ts` + `@unovis/vue`, Apache-2.0)

- **Llicència**: Apache-2.0 als dos paquets (fitxer `LICENSE` llegit). Si el paquet porta un fitxer `NOTICE`, caldria reproduir-lo: UNVERIFIED.
- **Dependències, punt d'atenció**: `@unovis/ts` declara unes 60 dependències, perquè també fa mapes i grafs. Entre elles hi ha `elkjs` (**EPL-2.0 OR GPL-3.0-or-later**), `three` (MIT), `maplibre-gl` (BSD-3-Clause) i `leaflet` (BSD-2-Clause). La resta de les comprovades són ISC, MIT o BSD (`d3-*`, `stylis`, `supercluster`, `topojson-client`, `striptags`, `throttle-debounce`). Totes s'instal·len a `node_modules`. La documentació diu que els components no usats no entren al bundle i que les dependències dels grafs i del mapa es carreguen amb imports dinàmics. La mesura ho confirma per als mòduls del tauler: 68 kB no hi caben `three` ni `maplibre-gl`.
- **Pes**: 68 kB gzip per a onze mòduls de `@unovis/ts` importats pel seu camí (contenidors XY i simple, barres apilades i agrupades, línia, àrea, anell, eix, tooltip, cursor i llegenda). `@unovis/vue` sencer afegeix 9 kB, i només s'hi importa una part. La mesura important des de l'arrel de `@unovis/vue` no ha acabat: que el tree-shaking doni el mateix resultat per aquesta via és UNVERIFIED.
- **Vue / Nuxt**: components Vue declaratius (`VisXYContainer`, `VisLine`, `VisStackedBar`, `VisDonut`, `VisAxis`…). La documentació no parla d'SSR ni de Nuxt: UNVERIFIED, s'ha de tractar com a només de client. Injecta els seus estils en temps d'execució (`injectGlobal`). Whitespring no té avui cap CSP general amb `style-src`, però si se n'afegeix una caldrà tenir-ho en compte: UNVERIFIED.
- **Tema**: és l'única de les completes pensada per a variables CSS. Els components llegeixen `--vis-color0`, `--vis-color1`…, `--vis-font-family` i variables per component, amb variants `--vis-dark-*` ([guia](https://unovis.dev/docs/guides/theming/)). El mode fosc automàtic s'activa amb la classe `theme-dark` o amb `data-theme="dark"`. Whitespring fa servir `data-theme="whitespring-dark"`, o `prefers-color-scheme` quan no n'hi ha cap: no coincideix. No cal: n'hi ha prou d'assignar les `--vis-*` als tokens de DaisyUI a `main.css`, que ja canvien amb el tema. La guia avisa que no totes les propietats tenen variable i que cal mirar-ho component per component.
- **Accessibilitat**: el contenidor accepta `ariaLabel` (comprovat als tipus del paquet). No hi ha navegació per teclat ni taula alternativa documentades. El paquet inclou un mòdul de trames (`styles/patterns.js`), però el seu ús no s'ha comprovat a la documentació: UNVERIFIED.
- **Manteniment**: projecte d'F5. 1.6.6 (2026-06-19) → 1.8.1 (2026-11-10), amb betes setmanals.

### Observable Plot 0.6.19 (ISC)

- **Llicència**: ISC (Observable, Inc.). Dependències: `d3` (ISC), `isoformat` (ISC), `interval-tree-1d` (MIT).
- **Pes**: 96 kB gzip amb `plot`, `barY`, `lineY`, `areaY`, `ruleY` i `tip`, perquè depèn del paquet `d3` sencer.
- **Tema**: genera SVG i accepta `var(...)` com a color literal (comprovat al codi distribuït).
- **Accessibilitat**: `ariaLabel` i `ariaDescription` al gràfic i a cada marca, `ariaHidden` per a marques decoratives. Les marques porten un `aria-label` automàtic amb el seu tipus.
- **Límits**: no hi ha wrapper per a Vue. `Plot.plot()` retorna un node del DOM que cal muntar i refer a cada canvi. Que no tingui marca d'anell o de sectors és UNVERIFIED. Encara és 0.x, i va estar 21 mesos sense versió entre la 0.6.17 i la 0.6.18.

### Chartist 2.4.0 («MIT OR WTFPL»)

- **Llicència**: dual a triar. Es fa servir sota MIT (`LICENSE-MIT`, Gion Kunz). Sense dependències.
- **Pes**: 20 kB gzip amb barres, línies i sectors. És el més lleuger dels que cobreixen tots els tipus.
- **Tema**: SVG amb CSS. La v2 exposa propietats personalitzades (`--ct-series-a`, `--ct-line-width`…) que es poden fixar per pàgina, contenidor o gràfic ([guia](https://chartist.dev/docs/getting-started/)).
- **Límits**: la guia de migració diu que els tooltips són un paquet a part (`@chartist-js/tooltips`) i que la llegenda només existeix com a plugin de la comunitat. L'àrea no és un tipus propi, sinó una opció de la línia (`showArea`). No documenta ARIA, taula ni teclat. Té renderització al servidor (`renderToString`), no revisada. La v2 té sis setmanes (2.0.0 el 2026-10-16, sis versions en sis setmanes): API massa jove per fixar-la en un producte que es redistribueix.

### SVG propi

- Zero dependències i zero risc de llicència. SSR real, tema i accessibilitat exactament com es vulguin, i coherent amb les barres CSS que ja hi ha.
- El cost és construir i mantenir escales, marques d'eix «boniques», arcs de l'anell, camins de línia i àrea, tooltip, llegenda i redimensionament, amb proves. Per a cinc tipus de gràfic és força feina, i el resultat difícilment tindrà el poliment visual que el propietari buscava amb ApexCharts.
- Encaixa per a les peces simples: l'antiguitat de cobraments (cinc trams) i el saldo per compte es poden fer amb les barres CSS actuals, sense cap biblioteca.

## Proposta per a Whitespring

**Recomanació: Unovis 1.8.1** (`@unovis/vue` + `@unovis/ts`, versions exactes), marcada INICIAL. Com que el propietari va demanar ApexCharts expressament, la substitució l'ha de confirmar ell.

Per què:

- **Tema amb variables CSS de veritat.** És el requisit que les biblioteques de canvas no compleixen. Amb SVG i `--vis-*` assignades als tokens de DaisyUI, el mode clar i fosc i la marca configurable funcionen sense JavaScript i sense tornar a pintar.
- **Mateixa llicència que Whitespring** (Apache-2.0), components Vue declaratius i un pes equivalent al de Chart.js (uns 70 kB gzip, en un chunk a part).
- **Bon aspecte per defecte**, que és el que es buscava amb ApexCharts.

Condicions perquè la proposta valgui:

1. **Comprovar el bundle de producció.** Després de `bun run build`, verificar que cap chunk de client conté `elkjs`, `three`, `maplibre-gl` ni `leaflet`, i anotar el pes real. Si `elkjs` (EPL/GPL) hi apareix, la proposta cau.
2. **Decidir si un paquet EPL/GPL a `node_modules` és acceptable.** La regla parla del bundle, i `elkjs` no hi entra, però s'instal·la. Si el propietari no el vol ni instal·lat, es passa a la segona opció.
3. **Només client i càrrega diferida.** Un component `TreasuryChart.client.vue` (o equivalent `Lazy…`), perquè la biblioteca no entri al paquet del servidor ni a la càrrega inicial.
4. **L'accessibilitat la posa Whitespring**, amb qualsevol biblioteca: cada gràfic va acompanyat d'una taula de dades amb els mateixos valors (visible o desplegable), d'un títol i un resum en text, i de llegenda amb text. Les sèries es distingeixen també per forma o etiqueta, no només pel color. El gràfic és una il·lustració i la taula és el contingut. Les proves d'axe de `e2e/` han de cobrir la pàgina.
5. **Les dades surten de `/api/v1`.** Les sèries mensuals, els trams d'antiguitat i els saldos els calcula un servei i els retorna un endpoint, amb els imports com a strings decimals. El gràfic només converteix a nombre per dibuixar, i la taula alternativa mostra el valor exacte.
6. **Peces simples sense biblioteca.** L'antiguitat de cobraments i el saldo per compte es poden quedar amb barres CSS.

**Segona opció: Chart.js 4.6.2 + vue-chartjs 5.3.7** (MIT). És la tria si l'arbre de dependències d'Unovis no agrada o si falla la comprovació del bundle. Té una sola dependència transitiva (MIT), el mateix pes i molta més base d'usuaris. A canvi cal un pont de tema (llegir les variables CSS i tornar a pintar en canviar el tema), i el canvas és opac per als lectors de pantalla. La taula alternativa és igualment obligatòria.

**Descartades**: ApexCharts actual (llicència), ApexCharts 4.7.0 (congelat), ECharts (200 kB, tot i tenir la millor ària), uPlot (sense anell), Observable Plot (sense wrapper, 0.x), Chartist 2 (massa nova, sense tooltips ni llegenda integrats).

## Fonts

ApexCharts:

- Fitxer de llicència per versió: [4.7.0](https://unpkg.com/apexcharts@4.7.0/LICENSE) · [5.0.0](https://unpkg.com/apexcharts@5.0.0/LICENSE) · [5.2.0](https://unpkg.com/apexcharts@5.2.0/LICENSE) · [8.10.0](https://unpkg.com/apexcharts@8.10.0/LICENSE.md) · [branca `main`](https://raw.githubusercontent.com/apexcharts/apexcharts.js/main/LICENSE.md)
- Registre d'npm (versions, dates, camp `license`): <https://registry.npmjs.org/apexcharts> · <https://registry.npmjs.org/vue3-apexcharts>
- Historial del fitxer de llicència: <https://github.com/apexcharts/apexcharts.js/commits/main/LICENSE.md> (commits `bd3857b1`, `c5dabb22`, `b0a1eb8f`, `8812ff36`)
- Pàgines oficials: [llicències](https://apexcharts.com/license) · [Community](https://apexcharts.com/license/community/) · [OEM](https://apexcharts.com/license/oem/) · [preus](https://apexcharts.com/pricing) · [anunci del 2025-06-26](https://apexcharts.com/blog/new-licencing-model/) · [accessibilitat](https://apexcharts.com/docs/accessibility/)
- `vue3-apexcharts`: [LICENSE 1.8.0](https://unpkg.com/vue3-apexcharts@1.8.0/LICENSE) · [LICENSE 1.9.0](https://unpkg.com/vue3-apexcharts@1.9.0/LICENSE) · [LICENSE.md 1.11.3](https://unpkg.com/vue3-apexcharts@1.11.3/LICENSE.md)
- Mòdul de marca d'aigua: <https://unpkg.com/apexcharts@8.10.0/src/modules/license/LicenseEnforcer.js>

Alternatives (fitxer de llicència a la versió exacta i documentació):

- Chart.js: [LICENSE.md](https://unpkg.com/chart.js@4.6.2/LICENSE.md) · [accessibilitat](https://www.chartjs.org/docs/latest/general/accessibility.html) · <https://registry.npmjs.org/chart.js>
- vue-chartjs: [LICENSE](https://unpkg.com/vue-chartjs@5.3.7/LICENSE) · [guia](https://vue-chartjs.org/guide/)
- ECharts: [LICENSE](https://unpkg.com/echarts@6.1.0/LICENSE) · [NOTICE](https://unpkg.com/echarts@6.1.0/NOTICE) · [zrender LICENSE](https://unpkg.com/zrender@6.1.0/LICENSE) · [ària](https://echarts.apache.org/handbook/en/best-practices/aria/) · [novetats v6](https://echarts.apache.org/handbook/en/basics/release-note/v6-feature/)
- vue-echarts: [LICENSE](https://unpkg.com/vue-echarts@8.3.2/LICENSE) · [README](https://cdn.jsdelivr.net/npm/vue-echarts@8.3.2/README.md) · <https://registry.npmjs.org/nuxt-echarts>
- uPlot: [LICENSE](https://unpkg.com/uplot@1.6.32/LICENSE) · [README](https://raw.githubusercontent.com/leeoniya/uPlot/master/README.md)
- Unovis: [LICENSE `@unovis/ts`](https://unpkg.com/@unovis/ts@1.8.1/LICENSE) · [LICENSE `@unovis/vue`](https://unpkg.com/@unovis/vue@1.8.1/LICENSE) · [`package.json` amb dependències](https://unpkg.com/@unovis/ts@1.8.1/package.json) · [tema](https://unovis.dev/docs/guides/theming/) · [inici ràpid](https://unovis.dev/docs/quick-start/) · [tipus del contenidor (`ariaLabel`)](https://cdn.jsdelivr.net/npm/@unovis/ts@1.8.1/core/container/config.d.ts) · <https://registry.npmjs.org/elkjs>
- Observable Plot: [LICENSE](https://unpkg.com/@observablehq/plot@0.6.19/LICENSE) · [accessibilitat](https://raw.githubusercontent.com/observablehq/plot/main/docs/features/accessibility.md)
- Chartist: [LICENSE-MIT](https://unpkg.com/chartist@2.4.0/LICENSE-MIT) · [LICENSE-WTFPL](https://unpkg.com/chartist@2.4.0/LICENSE-WTFPL) · [guia](https://chartist.dev/docs/getting-started/) · [migració des de la 1.x](https://chartist.dev/docs/coming-from-1x/)

Eines:

- Pesos: API de bundlejs, `https://deno.bundlejs.com/?q=<paquet@versió>&treeshake=[{ … }]` (esbuild, minificat + gzip), consultada el 2026-12-01.
- Vulnerabilitats conegudes: API d'OSV, `https://api.osv.dev/v1/query`, per a `apexcharts` 4.7.0 i 8.10.0, `vue3-apexcharts` 1.8.0, `chart.js`, `echarts`, `@unovis/ts`, `uplot`, `@observablehq/plot` i `chartist` a les versions de la taula. Cap resultat a 2026-12-01. Els wrappers `vue-chartjs`, `vue-echarts` i `@unovis/vue` no s'hi han consultat.
