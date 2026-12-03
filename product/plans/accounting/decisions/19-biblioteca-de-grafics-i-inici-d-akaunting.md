## Question

Quina biblioteca de gràfics entra al build segons l'ordre CONFIRMAT ([tresoreria](./13-tresoreria-grafics-i-exportacions.md):
Unovis si `elkjs` no entra al bundle; si no, Chart.js; si no, SVG propi), i què ensenya exactament la pàgina d'inici
d'Akaunting, que el propietari vol com a model?

## Done means

Hi ha una mesura d'un build de producció que diu si Unovis compleix la condició, amb versions i llicències, i una
descripció amb fonts de cada giny de l'inici d'Akaunting.

## Type

research

## Status

closed

## Claimed by

Claude (2026-12-03)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Assets: [biblioteca de gràfics al build](../assets/19-biblioteca-de-grafics-al-build.md) ·
[pàgina d'inici d'Akaunting](../assets/19-la-pagina-d-inici-d-akaunting.md).

- **Gràfics → Unovis 1.8.1** (`@unovis/ts` + `@unovis/vue`, Apache-2.0), per la regla CONFIRMADA: en un build de
  producció (Vite 8.3, Nuxt 4.6) cap codi d'`elkjs`, `dagre`, `topojson`, Leaflet ni MapLibre arriba al JavaScript del
  client; afegeix uns 63 kB gzip en un fragment que només carrega la pàgina que el fa servir (Chart.js, similar: 65 kB).
  Condicions per adoptar-lo: (1) els components de gràfic són només de client (`*.client.vue` o `Lazy`), perquè si
  Nitro l'importa al servidor copia 16 MB de dependències a `.output`; (2) un connector petit de Vite treu el fitxer
  `maplibre-gl-worker` (485 kB) que Vite escriu sense que res el faci servir; (3) les llicències van a `NOTICE`
  (el minificat en perd els comentaris); (4) les variables `--vis-*` es lliguen als colors del tema per al mode fosc.
  `elkjs` (EPL-2.0) s'instal·la per construir però no entra ni al bundle ni a la imatge. Alternativa, si una
  condició falla: `chart.js` 4.6.2 + `vue-chartjs` 5.3.7 (MIT).
- **Inici d'Akaunting (3.3.2):** per cobrar i per pagar (obert i vençut, amb antiguitat 1–30, 31–60, 61–90, > 90 dies,
  foto d'avui); flux de caixa per mes (entrades, sortides i benefici, criteri de caixa, sense transferències); pèrdues i
  guanys per mes (meritació); despeses per categoria (donut, les 6 primeres); saldo dels comptes (avui, cadascun a la
  seva moneda). Selector de dates a la capçalera, per defecte l'any fiscal. Akaunting converteix monedes; Whitespring no.
  Cap xifra porta a una llista filtrada: aquí sí, és una millora. Ginys personalitzables per persona: aquí no (fora).
