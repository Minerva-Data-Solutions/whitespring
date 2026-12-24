# Changelog — v0.47.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-24).

## [0.47.0] — 2026-12-24

### Changed

- **Logo nou de Whitespring, «Molla»** (triat pel propietari): una molla blanca, comprimida a baix i oberta a dalt, sobre un
  quadrat lila `#BD93F9`, amb el revers fosc `#282A36`. Substitueix la W plegada «Biaix». Surt al menú lateral (també
  reduït), al calaix del mòbil, a l'entrada, al portal i als avisos quan la instal·lació no té logotip propi, i és la icona
  per defecte de l'app instal·lable (512, 192, iOS i «maskable») i `/favicon.ico`.
- **És igual a tot arreu:** porta el seu quadrat i no canvia de color amb el tema. Desapareixen les variables `--mark-*`.
- **Landing:** el logo nou a la capçalera i, ara també, al peu; la captura d'«Avui» de portada l'ensenya, i «Les últimes
  versions» comença per aquesta.

### Removed

- `/icons/whitespring-dark.svg` i les dues variants `-transparent`: el logo ja porta fons. Queda `/icons/whitespring.svg`.

### Notes

- Sense migracions ni variables d'entorn noves. Una instal·lació amb logotip o icona propis els conserva.
- A les captures d'«Avui» de la landing només s'ha substituït la marca; la resta és la captura de la v0.44.0.
- L'app de Mac (repositori `whitespring-mac`) encara porta la marca anterior.
- Colors per defecte de l'app i de la landing: sense canvis.
