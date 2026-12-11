# Changelog — v0.36.5

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (PR #26, desplegada el 2026-12-11).

## [0.36.5] — 2026-12-11

### Changed

- **Menú lateral, «Fitxa de pàgina»:** la pàgina on ets ja no és un bloc de tinta (en clar) ni un tint amb barra (en
  fosc): és una fitxa del color de la pàgina amb vora de tinta i una ombra de 2 px recta cap avall, igual en tots els
  temes. No reacciona al ratolí, i així no es confon amb un botó (els botons fan l'ombra en diagonal i s'aixequen).
- Els altres elements del menú no tenen caixa: icones en gris, i en passar-hi el ratolí el nom se subratlla i la icona
  s'enfosqueix. Al menú reduït, on no hi ha nom, el ratolí hi posa un rentat.
- Els comptadors són rectangulars i la drecera de teclat passa de 10 a 12 px.
- **Mòbil:** la barra inferior fa servir la mateixa fitxa en lloc del bloc de tinta.
- En fosc, l'ombra de la fitxa és un pas de la línia del tema (una negra no es veu); els temes propis foscos també la
  reben. El submenú de Configuració conserva l'anella de sempre.
