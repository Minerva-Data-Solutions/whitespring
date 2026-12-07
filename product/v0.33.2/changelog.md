# Changelog — v0.33.2

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **construïda, sense publicar**.

## [0.33.2] — sense data

### Changed

- **Marca nova de Whitespring, «Biaix»** (disseny del propietari): la W plegada en biaix, amb una silueta i dos plecs
  («retorn» i «revers»), substitueix la W de traç. Surt al menú lateral (també reduït), al calaix del mòbil, a l'entrada,
  al portal i a la landing quan la instal·lació no té logotip propi, i és la icona per defecte de l'app instal·lable
  (512, 192, iOS i «maskable»). Fa servir els colors del tema: en clar, pissarra `#4D5575`, tinta `#342F2B` i indi clar
  `#8F98BD` sobre paper; en fosc, `#8F98BD`, `#4D5575` i `#EDE6D9` sobre pedra fosca.

### Added

- `/favicon.ico` (16, 32 i 48 px) i la marca en SVG a `/icons/` (`whitespring.svg`, `whitespring-dark.svg` i les
  variants `-transparent`).

### Notes

- Sense migracions ni variables d'entorn noves. Una instal·lació amb una icona pujada la conserva.
- Les captures de la landing (`public/landing/`) encara mostren la marca antiga dins de l'app retratada.
