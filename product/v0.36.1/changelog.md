# Changelog — v0.36.1

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **fusionada** (PR #22, 2026-12-08), pendent de desplegar.

## [0.36.1] — 2026-12-08

### Changed

- **Rols de color per a tots els temes** (`app/assets/css/main.css`): vora de superfície, vora de marca dibuixada, vora i fons
  del botó normal, seleccionat (fons, text, vora i marca), barra de progrés, superfície elevada, marc (barra lateral i
  superior), «ara», vel, marca de pestanya, files d'atenció i rentat de conflictes. Els foscos els deriven del primari i
  la base; els clars mantenen la tinta de Whitespring.
- **Dracula:** tons de categoria derivats de la paleta oficial (distància OKLab ≥ 0,049), «tard» `#fe7674`, focus
  `#72b9cb` (Cyan 75 %), línia `#7886b0` només per a camps i controls i vores de superfície `#44475a`.
- **Seleccionat als foscos:** tint del primari amb text normal i una marca de 3 px (lateral, superior o inferior), no un
  bloc blanc invertit. El mateix senyal a la navegació, les pestanyes (subratllat), les pestanyes del mòbil, els
  segmentats, el dia de la planificació i les targetes de tema. Solarized: tint blau al 34 % amb marca `#1d77b0`.
- **«Ara» ≠ incidència:** la línia de l'hora actual és taronja o groga als foscos i pissarra als clars; el vermell queda
  per al que va tard o xoca. A Planificació, l'hora d'«ara» és al marge de les hores i la línia passa per sota dels blocs.
- **«Ara» (targeta d'Avui):** un vel suau (primari al 8 % als foscos i a Solarized, cel al 60 % a Whitespring clar).
- **Elevació:** diàlegs, fitxa, menús i popovers amb superfície elevada i un vel més fosc als foscos (base03 a
  Solarized); l'ombra clara sobre fosc desapareix.
- **«Necessita atenció» als foscos:** files neutres amb una marca de 3 px (alta en «tard», mitjana en un groc apagat).
- **Barres i sessions:** barra del dia en primari als foscos; sessions fetes en teal, mai el primari.
- **Píndoles i insígnies:** la vora pren de debò el to de cada píndola als foscos (abans es resolia a l'arrel); una
  píndola que és un control té el contorn dels camps.
- **Indicacions dels camps buits:** el color de text secundari (≥ 4,5:1), no el text al 50 %.
- **Nord:** focus nord4 `#d8dee9`, separat de l'«ara» groc; vora del botó secundari `#89a8c7`. **Whitespring fosc:** vora
  del botó secundari en la línia del tema.
- **Gràfics:** la línia de resultat de Dracula i Nord es veu.
- **Temes propis foscos:** el servidor en deriva els mateixos rols en hex (seleccionat amb marca, superfície elevada,
  «ara» en el seu color d'avís si fa 3:1, files d'atenció).
- **«Planifica» al mòbil:** la data ocupa tota la fila; «Inici» i «Durada» a la següent.

### Added

- **Moviment subtil** (cap amb `prefers-reduced-motion: reduce`): diàlegs i fitxa que entren amb el vel, popovers que
  creixen des del botó, color que passa suau en canviar d'estat, barres que creixen, fos en canviar de tema (view
  transition) i un senyal breu a la tasca que s'acaba d'afegir a la llista ràpida.

### Fixed

- Contrast (axe) a Nord i Solarized: capçalera «Vençudes» de Tasques sobre el rentat de grup (ja fallava a la v0.36.0),
  text secundari de la targeta de tema actual i data sota el dia seleccionat de Planificació.
- La mostra de l'editor de temes calcula els rols de color amb els seus propis colors: un tema clar mirat des de Dracula
  ja no hi agafa les vores de Dracula (els rols es resolien a l'arrel de la pàgina).
