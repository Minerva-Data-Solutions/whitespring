## Question

ApexCharts es pot fer servir a Whitespring (Apache-2.0, redistribuïble a altres empreses)? Quina llicència té avui i des de quina versió? Si no encaixa, quina alternativa lliure (Chart.js, Apache ECharts, uPlot, Unovis, Observable Plot, SVG propi) dona gràfics de barres, línies, àrees i anells amb bon aspecte, accessibilitat, mode clar i fosc, SSR de Nuxt 4 i poc pes?

## Done means

Hi ha un asset amb la llicència verificada d'ApexCharts i de cada alternativa, el pes al bundle i una recomanació.

## Type

research

## Status

closed

## Claimed by

Claude (recerca, 2026-12-01)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Recerca feta (2026-12-01): [asset](../assets/03-biblioteca-de-grafics.md). No és assessorament legal. Les mides són
mesures de bundlejs, no del build de Nuxt; l'SSR i el tree-shaking d'Unovis, UNVERIFIED.

- **ApexCharts no es pot fer servir.** El commit `bd3857b1` (2025-07-09) va canviar MIT per una llicència dual
  (comunitària o comercial, amb llindar de 2 M$). La 8.10.0 actual prohibeix distribuir-lo dins d'un producte que
  s'entrega a clients, sigui quina sigui la mida de l'empresa: cal la llicència OEM (14.999 $ per aplicació i any),
  també si l'aplicació és gratuïta o de codi obert. `vue3-apexcharts`, dual des de la 1.9.0.
- **Última versió MIT:** 4.7.0 (2025-04-24). Legal però congelada (cap 4.x des d'aleshores) i 156 kB gzip.
- **Recomanació: Unovis 1.8.1** (Apache-2.0, SVG, temes amb variables CSS, uns 68 kB gzip). Avís: `@unovis/ts`
  instal·la `elkjs` (EPL-2.0 o GPL-3.0) a `node_modules`; no surt al bundle mesurat, però cal comprovar-ho al build i
  és decisió del propietari.
- **Segona opció: Chart.js 4.6.2 + vue-chartjs 5.3.7** (MIT, 68 kB, canvas).
- En tots dos casos, l'alternativa en taula de dades (accessibilitat) l'ha de fer Whitespring.
