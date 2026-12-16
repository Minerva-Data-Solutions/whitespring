# L'arbre de la feina — mapa

**Destí:** a «Ara» (Avui), un arbre en 3D que es pot girar i que creix amb les hores que cada persona ha registrat a
l'empresa, en deu nivells, amb una fulla nova per cada 15 minuts d'avui. Versió **v0.42.0**.

Camí ràpid de pathfinder: el propietari va triar el concepte, els llindars i l'aspecte al xat el 2026-12-16, mirant tres
prototips. Cap tiquet obert.

## Decisions so far

| # | Decisió | Estat |
|---|---|---|
| [01](decisions/01-concepte-nivells-i-aspecte.md) | Un arbre per persona que creix amb el total d'hores a l'empresa, en 10 nivells (0 · 5 · 25 · 75 · 200 · 500 · 1.000 · 2.000 · 4.000 · 8.000 h); model simplificat i arrodonit (prototip v3), sense biblioteques | CONFIRMAT |

## Prototips

- [v1](assets/prototype-v1-threejs.html): Three.js, polígons i contorn de tinta. Descartat («més simplificat però més maco»).
- [v2](assets/prototype-v2.html): WebGL propi, formes arrodonides.
- [v3](assets/prototype-v3.html): el triat, la v2 amb menys peces (copa de set boles).

## Not yet specified

- Un «bosc» amb els arbres de l'equip, on cadascú decideix si hi surt (FUTUR).
- Triar l'espècie de l'arbre (FUTUR).
- L'arbre a l'app de Mac i a la landing (la landing és la v0.43.0).
