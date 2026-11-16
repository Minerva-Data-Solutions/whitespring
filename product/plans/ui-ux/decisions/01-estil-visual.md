## Question

Quin estil visual ha de tenir Whitespring perquè deixi de veure's atapeït sense perdre la identitat aprovada a la v0.8.1 (neobrutalisme calmat sobre la paleta de Minerva)?

## Done means

Estil descrit amb fitxes concretes, aplicat al tema per defecte i a totes les pantalles internes i del portal, amb la matriu d'accessibilitat en verd i una nota d'UI/UX de 9/10 o més de l'autor i del `nasty-judge`. Assolit a la ronda 5 (2026-11-16).

## Type

design

## Status

closed

## Claimed by

Claude (sessió 2026-11-16)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Asset: [01-auditoria-ui-ux](../assets/01-auditoria-ui-ux.md).

CONFIRMAT pel propietari (2026-11-16, després de revisar-ho: «perfecte, revisat. Fes commit»): **brutalisme suau**. La paleta es decideix a part ([tiquet 02](./02-paleta-de-colors.md)).

- Es manté: paleta (pedra `#F2ECE0`, paper `#FBF8F2`, tinta `#342F2B`, pissarra `#4D5575`, corall `#E56343`), DM Sans, tons pastel `--tone-*`, focus corall de 3 px, color d'acció configurable per instal·lació.
- Canvia: vores d'1,5 px (abans 2 px), radi de 8 px als camps i 14 px a les targetes (abans 4 px), targetes planes; l'ombra dura queda per al que s'acciona (botó primari, targeta «Ara», formularis de creació oberts, diàlegs, menús, avisos emergents). Línies fines d'1 px dins les superfícies en lloc de discontínues de 2 px.
- Densitat: controls de 36 px amb text de 14 px (abans 32 px i 12 px), taules de 14 px amb files de 46 px, 24 px d'aire dins les targetes, res per sota de 12 px.
- Classes pròpies (`.page-title`, `.section-title`, `.muted`, `.rows`, `.form-control`) a `@layer components` perquè qualsevol utilitat de Tailwind les pugui ajustar; les correccions sobre components de DaisyUI queden fora de capa.

No s'ha triat un estil nou (vidre, material, minimalisme gris): trencaria amb la marca i amb el que es va aprovar fa una setmana.

### Notes per ronda

| Ronda | Autor | `nasty-judge` (Codex) | Què va demanar el jutge |
|---|---|---|---|
| 0 (v0.8.1) | 5,5 | — | — |
| 1 | 8,0 | 6,9 (UI 7,6 · UX 6,4) | accions perdudes al mòbil, camp «Nova tasca» estret, comptadors al navegador, errors mostrats com a buit |
| 2 | 8,5 | 7,9 (UI 8,4 · UX 7,5) | resum del projecte que no es refrescava, errors parcials, llista del projecte i planificació al mòbil, imports incomplets sense qualificar |
| 3 | 8,8 | 8,5 (UI 8,8 · UX 8,2) | «no cal cap altra reforma visual»: fallades silencioses a Planificació, el dit movia blocs sense voler, text tallat als blocs curts, diàleg que es tancava abans de desar |
| 4 | 8,8 | 8,8 (UI 9,0 · UX 8,6) | «el límit ja no és visual»: conservar la feina quan una operació falla (formulari del projecte, diàleg de bloc, canvi d'estat rebutjat, estats buits de Converses i Temps) i provar-ho |
| 5 | 9,0 | **9,0 (UI 9,0 · UX 9,0)** | «Ja hi arriba, just. Ho publicaria.» Cap P0/P1. Tres P2 (camps editables mentre desa, error de càrrega mostrat com a «no trobat», controls en línia sense indicar que desen), corregits després i coberts per proves; no s'han tornat a puntuar |
| 6 | 9,0 | 8,6 (UI 8,9 · UX 8,4) | reavaluació completa amb ulls nous (objectiu 9,2): tasca duplicada amb doble clic, text perdut a Converses mentre s'envia, blocs que travessen la mitjanit, imports amb coma rebutjats, mòbil, mode fosc amb massa contorn |
| 7 | 9,1 | 8,9 (UI 9,2 · UX 8,7) | doble enviament a «Costos directes» (i, per tant, a qualsevol formulari), activació de blocs amb Espai, «Complet» ambigu a Economia |
| 8 | 9,1 | 9,0 (UI 9,2 · UX 8,8) | tarifes: dades d'una enviades a una altra amb xarxa lenta; el bloqueig de formularis els treia de l'accessibilitat; una resposta antiga tancava un diàleg reobert |
| 9 | 9,2 | 9,1 (UI 9,2 · UX 9,0) | l'anunci i els errors quedaven fora del diàleg modal; els selectors es podien canviar amb teclat mentre s'enviava |
| 10 | 9,2 | 9,1 (UI 9,2 · UX 9,1) | una casella encara es podia canviar clicant-ne l'etiqueta mentre s'enviava |
| 11 | 9,2 | **9,2 (UI 9,2 · UX 9,2)** | «Sí, arriba al 9,2»: cap troballa oberta |

El jutge és Codex CLI en només lectura (`codex exec -m gpt-6-astra --sandbox read-only`), amb el diff sense commit i 25 captures per ronda (escriptori, fosc i mòbil). La nota de l'autor és pròpia i menys fiable que la del jutge.

Verificació al commit `676c4fc`: tipus nets, 288/288 i 237/237. Verificació final després de les rondes 6–11: tipus nets, `bun run test` 288/288, `bun run build && bun run test:e2e` 246/246. Captures a [`../assets/captures/`](../assets/captures/).
