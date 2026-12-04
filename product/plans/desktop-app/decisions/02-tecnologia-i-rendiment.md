# Tecnologia i rendiment

## Question

Amb què es fa perquè sigui el més lleuger i ràpid possible al Mac: Swift + SwiftUI/AppKit (`MenuBarExtra`, WidgetKit,
`WKWebView` si hi ha finestra web) o Tauri; quina versió mínima de macOS; quant ocupa, quanta memòria fa servir i com
arrenca, amb xifres de fonts primàries o mesures.

## Done means

Hi ha una recomanació amb xifres (o «sense dades» explícit) i el propietari ha triat la tecnologia i la versió mínima.

## Type

research

## Status

closed

## Claimed by

none

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-04). Swift 6 + SwiftUI (`MenuBarExtra` en format menú; `NSStatusItem` d'AppKit si
cal), **macOS 15** com a mínim, binari universal. Única dependència: KeyboardShortcuts (MIT) per a la drecera, sense
permís d'accessibilitat. Ni Tauri ni Electron. Mesures locals d'una app mínima: 68 KB, 14 MB de memòria, arrencada en
0,15 s, CPU 0 en repòs ([recerca](../assets/02-tecnologia-i-rendiment.md)). Arrencada amb el Mac amb `SMAppService`.
