## Question

Quins blocs i accions ofereix el menú `/` a la v0.12.0 (títols, llistes, llista de comprovació, cita, codi, separador,
taula, avís; enllaç a una tasca o client?) i quines dreceres de teclat i de Markdown hi ha? Les caselles d'una llista
de comprovació són només text o compten com a feina (subtasques, progrés)?

## Done means

Llista tancada de blocs i dreceres per a la primera versió, amb el que queda per més endavant, i una resposta clara
sobre si una casella marcada té cap efecte fora de la descripció.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-18)

## Blocked by

- [Biblioteca d'editor de blocs](./01-biblioteca-d-editor-de-blocs.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-18):

- **Blocs del menú `/`.** Tots són Markdown estàndard (CommonMark + GFM): text, títols 1–3, llista amb pics, llista
  numerada, llista de comprovació, cita, codi (sense ressaltat), separador i taula senzilla. No hi ha HTML, imatges ni
  blocs propis com «avís» o «columnes». El menú filtra a mesura que s'escriu, es fa servir amb ↑/↓, Retorn i Esc, i
  és un combobox de l'APG amb els noms en català.
- **Les caselles d'una llista de comprovació només són text** (`- [ ]` i `- [x]`). Marcar-ne una canvia només la
  descripció: no crea subtasques i no compta com a progrés enlloc. La feina amb estat i hores es fa amb subtasques.
- **Enllaços:** a la v0.12.0 només hi ha enllaços web normals, que es posen amb Ctrl/⌘+K o enganxant una URL, i el
  servidor només admet http(s) i mailto. Els enllaços a tasques, projectes o clients i les @mencions es decidiran
  juntes més endavant (vegeu «Not yet specified»).
- **Teclat:**
  - Alt+Maj+↑/↓ mou el bloc on és el cursor i ho anuncia en una regió viva.
  - Cada bloc té un botó que es veu amb el focus, amb el cursor a dins i sempre al mòbil. Obre un menú amb
    «Amunt», «Avall», «Converteix en…», «Duplica» i «Esborra».
  - Arrossegar la nansa és només una drecera més per al ratolí.
  - Dreceres de Markdown: `# `/`## `/`### `, `- `, `1. `, `[] `, `> `, `` ``` ``, `---`.
  - Altres dreceres: Ctrl/⌘+B, I, K, Z i Maj+Z.
  - **INICIAL:** la llista de dreceres s'obre amb l'entrada «Dreceres» del menú `/` i també surt a l'ajuda de
    dreceres de l'app. Dins de l'editor, «?» escriu un interrogant.
