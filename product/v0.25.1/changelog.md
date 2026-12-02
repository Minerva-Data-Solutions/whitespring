# Changelog — v0.25.1

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-02).

## [0.25.1] — 2026-12-02

Rondes 5 i 6 del nasty judge sobre Projectes i Avui ([revisions](../plans/ui-review-projects-today/assets/)): UI 9/10 a
totes dues; UX 8,9 a totes dues a la ronda 6, amb els seus darrers punts resolts aquí.

### Fixed

- **Enllaços d'Avui:** un filtre que arriba per l'adreça (els «N més» d'Avui) ja no el sobreescriu el filtre desat en
  carregar la pàgina sencera, a Tasques, Propostes, Clients i Propers passos; les bloquejades netegen una cerca o un
  projecte que hi hagués desats, de manera que s'hi veu exactament el conjunt que Avui compta.
- **Avui:** la captura ràpida no envia dues vegades i bloqueja el camp i les opcions mentre s'envia; si la tasca
  suggerida no es pot carregar, la targeta d'Ara ho diu amb un reintent (un sol error), mai «Res pendent»; els
  desplegables de la llista ràpida amb text de 14 px.
- **Projectes:** l'estimació d'Hores conserva el que has escrit en un conflicte, carrega la versió actual i només deixa
  triar quan ha arribat (si falla, es pot tornar a provar); enrere a una adreça sense filtre de sessions torna a
  «Totes»; «Conserva la meva edició (prem Desa per aplicar-la)» diu el que fa; cancel·lar una plantilla nova torna el
  focus a «Nova plantilla».
- **Accessibilitat:** el focus ja no queda amagat sota la capçalera ni sota la barra inferior del mòbil (WCAG 2.4.11);
  amb el text al 200 % la llista de Projectes es desplaça dins la seva targeta i els títols de targeta salten de línia.

### Notes

- Sense migracions, canvis d'API ni variables noves.
