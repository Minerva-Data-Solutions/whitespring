# Changelog — v0.33.1

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **construïda, sense publicar**.

## [0.33.1] — sense data

### Added

- **Pàgina de dreceres** (`/shortcuts`, «Dreceres de teclat»): totes les dreceres per grups, amb cerca, un teclat que
  filtra per tecla i ⌘ o Ctrl segons l'ordinador. Surt del mateix registre que l'ajuda de `?`, que hi enllaça
  («Veure totes les dreceres»); també s'hi arriba des de ⌘K (Anar a) i Configuració › El meu compte › Teclat.

### Changed

- **Avui, «Necessita atenció»:** deixa de ser una targeta i és un botó a la capçalera amb comptador (al mòbil, una fila
  sencera). Obre un panell amb les mateixes coses i accions; teclat complet (focus a la primera acció, fletxes, Esc,
  «Tanca», Maj+Tab de tornada al botó el tanca), es tanca amb un clic fora, no surt mai de la columna del contingut ni
  passa per sota de les barres, i diu «N més a sota» quan la llista continua.
- **Avui, llista ràpida:** passa al costat d'«Ara». A l'escriptori la fila fa l'alçada d'«Ara» (com a mínim 26 rem) i
  al mòbil la llista es desplaça a partir de 28 rem; el títol i el camp per afegir es queden a la vista, amb una ombra i
  «Més a sota» quan n'hi ha més. Hi són tots els oberts d'avui (ja no hi ha «Mostra'n N més»). El que s'afegeix es
  mostra ressaltat dins la llista i el focus es queda al camp. «Opcions» passa a ser «Detalls…», al costat
  d'«Afegeix», i obre un diàleg (dia, nota, enllaços, repetició); «Cancel·la» descarta els detalls i conserva el text.
  Els menús «Accions» de cada fila no queden mai retallats (s'obren cap amunt si cal i es tanquen si la fila surt de la
  vista, amb el focus a la llista). «Arrossegats per revisar» és més compacte. La columna del mig es queda amb els
  propers passos.
- **Ajuda de `?`:** les fletxes de la setmana ja no amaguen les de la graella ni les d'Avui; files noves per als selectors.
- La versió del `package.json` (i de Configuració) passa a 0.33.1; la v0.33.0 es va publicar sense pujar-la (hi deia 0.31.1).
