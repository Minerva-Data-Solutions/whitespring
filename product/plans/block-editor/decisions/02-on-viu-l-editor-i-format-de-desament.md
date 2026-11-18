## Question

On es fa servir l'editor de blocs a la v0.12.0 (descripció de tasques i de projectes; i la nota de la llista ràpida,
els objectius, els projectes plantejats, els comentaris o el portal?) i en quin format es desa i viatja per l'API:
Markdown com ara (amb què es perd), JSON de la biblioteca, o tots dos? Què passa amb les descripcions de text que ja
hi ha?

## Done means

Llista tancada dels camps que fan servir l'editor, el format a la BD i a `/api/v1` (i si cal `/api/v2`), i com es
migren les descripcions existents sense perdre dades.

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

- **Camps:** l'editor de blocs es fa servir a la **descripció de les tasques** i a la **descripció dels projectes**.
  Les tasques no tenen fitxa a la UI: se'n fa una de nova, un panell que s'obre en clicar la tasca. Què hi va s'acaba
  de decidir a [Fitxa de tasca](./05-fitxa-de-tasca.md). Objectius, notes de la llista ràpida, projectes plantejats i
  activitats es queden amb el quadre de text que tenen ara. El component s'ha de poder reutilitzar per passar-los a
  l'editor més endavant.
- **Format: Markdown, com ara** (CommonMark + GFM: taules, llistes de tasques, ratllat). El contracte de `/api/v1` no
  canvia: `description` continua sent Markdown d'un màxim de 20000 caràcters, i els agents i l'MCP funcionen igual.
  El JSON de l'editor només viu al navegador. Es perd el que Markdown no sap expressar, com ara colors o columnes.
- **Descripcions que ja hi ha: es converteixen en obrir-les, sense migrar dades.** La BD no es toca:
  - Quan una descripció es carrega a l'editor, cada salt de línia simple passa a ser un salt dur.
  - La descripció es desa en el format nou només quan algú l'edita.
  - El servidor passa a `breaks: false`, amb els salts durs explícits, i pinta les llistes de tasques.
  - Hi haurà proves de no-regressió amb textos com els d'ara, perquè l'HTML que veu la gent no canviï.
- Si l'API rep text d'un agent amb salts simples, es desa tal com arriba (tot és Markdown vàlid). El contracte ha de
  documentar que un salt simple ja no es pinta com a salt.
