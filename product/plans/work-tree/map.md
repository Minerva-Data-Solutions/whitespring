# L'arbre de la feina — mapa

**Destí:** a «Ara» (Avui), un arbre en 3D que es pot girar i que creix amb les hores que cada persona ha registrat a
l'empresa, en deu nivells, amb una fulla nova per cada 15 minuts d'avui. Versió **v0.42.0**.

Camí ràpid de pathfinder: el propietari va triar el concepte, els llindars i l'aspecte al xat el 2026-12-16, mirant tres
prototips. El 2026-12-23 en va triar un aspecte nou i les espècies (v0.44.0). Cap tiquet obert.

## Decisions so far

| # | Decisió | Estat |
|---|---|---|
| [01](decisions/01-concepte-nivells-i-aspecte.md) | Un arbre per persona que creix amb el total d'hores a l'empresa, en 10 nivells (0 · 5 · 25 · 75 · 200 · 500 · 1.000 · 2.000 · 4.000 · 8.000 h); model simplificat i arrodonit (prototip v3), sense biblioteques | CONFIRMAT |
| [02](decisions/02-especies-i-arbres-de-l-equip.md) | Cinc espècies per triar (prototip v7), i a l'equip es veu l'arbre i el nivell de cadascú, mai les hores; v0.44.0 | CONFIRMAT |

## Prototips

- [v1](assets/prototype-v1-threejs.html): Three.js, polígons i contorn de tinta. Descartat («més simplificat però més maco»).
- [v2](assets/prototype-v2.html): WebGL propi, formes arrodonides.
- [v3](assets/prototype-v3.html): el triat, la v2 amb menys peces (copa de set boles).
- v4, v5 i v6 (2026-12-23, no desats): tres estils nous, després cinc espècies amb l'equip i el bosc, després amb fotos.
- [v7](assets/prototype-v7.html) (2026-12-23): el triat per a la v0.44.0, amb les correccions del [jutge](judge/01-ui/verdict.md).

## Not yet specified

- Pujar una foto com a avatar (FUTUR; el prototip v7 ja n'ensenya el lloc).
- L'arbre a l'app de Mac (FUTUR).
