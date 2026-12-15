# Changelog — v0.40.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-15).

## [0.40.0] — 2026-12-15

### Added

- **Arrossegar venciments al calendari:** a Planificació, un venciment de la fila «Vencen» es pot arrossegar a una
  franja i crea al moment un bloc d'1 h d'aquella tasca. El venciment no canvia, i el triangle hi diu l'hora
  planificada. Al mòbil, mantenir premut i arrossegar. Un botó «Planifica» obre «Nou bloc» amb la tasca i una hora
  lliure ([brief](../features/plan-due-tasks.md)).
- Al mòbil, els avisos de tota l'app surten sobre la barra de pestanyes.

### Fixed

- La graella de Planificació passa a una columna al mateix llindar que el dibuix (`48rem`): amb una lletra del
  navegador que no fos de 16 px, els blocs es dibuixaven i es movien a la columna equivocada.
