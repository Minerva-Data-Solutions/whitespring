# Changelog — v0.23.2

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-01).

## [0.23.2] — 2026-12-01

### Changed

- **Rendiment:** els fitxers estàtics (`/_nuxt/**`, `public/`) surten comprimits amb brotli o gzip, segons el que demani el navegador. Fins ara producció els servia sense comprimir. El JavaScript més gran passa de 528 KB a 138 KB amb brotli. Les còpies comprimides es fan en compilar (`compressPublicAssets`), sense cost en temps d'execució, i la memòria cau d'un any es manté.

### Notes

- Sense migracions, sense canvis d'API ni variables noves.
- Les pàgines renderitzades i les respostes de l'API no es comprimeixen a l'app; es pot fer al proxy.
- Comprovat amb el build de producció en local: `Content-Encoding` correcte per a `br`, `gzip` i `identity`, i el fitxer descomprimit idèntic a l'original.
