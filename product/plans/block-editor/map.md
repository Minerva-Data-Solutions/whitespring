# Editor de blocs

## Destination

Brief + spec slim de la **v0.12.0 `block-editor`**, sense decisions obertes: les descripcions
de tasques (i dels llocs que es decideixin) s'editen amb un editor de blocs tipus Notion, amb menú `/` i
dreceres de Markdown, sobre una biblioteca lliure compatible amb Vue 3 i la llicència Apache-2.0; i des de `/` una
persona pot demanar feina a un agent extern, que respon dins del document sense que Whitespring cridi cap model. Tot
continua operable per API i MCP.

## Notes

- Versió: **v0.12.0** (CONFIRMAT pel propietari, 2026-11-18).
- Demanat pel propietari (2026-11-17, `product/backlog.md` punt 1): descripcions tipus Notion a tasques i tiquets,
  amb `/` i una opció de `/` per cridar un agent d'IA; primer, recerca d'una biblioteca gratuïta i de codi obert.
- Restriccions: llicències MIT/BSD/Apache-2.0/ISC al bundle (res de GPL ni MPL; MPL només a proves); versions exactes
  publicades fa almenys dues setmanes; cap servei extern obligatori ni telemetria; accessible amb teclat (el menú `/`
  i el reordenament de blocs també).
- **Whitespring no crida cap model** (CONFIRMAT, agents-actius 2026-11-10). La IA pròpia continua fora del MVP; els
  agents externs sí (MCP/API, converses amb safata, propostes). La crida des de `/` s'ha d'encaixar aquí.
- Integrabilitat: els agents llegeixen i escriuen descripcions per API; avui són Markdown (`optText(20000)`), i el
  servidor en fa HTML amb markdown-it (sense HTML cru ni imatges). Canviar el format de l'API és un canvi de contracte.
- Ara: Markdown amb vista HTML a objectius, notes de la llista ràpida, projectes plantejats, activitats, fils
  d'agents i portal; les descripcions de tasques i projectes es desen com a text.
- Relacionats del backlog: tauler de tasques per estat (punt 6, obre la tasca i hi «afegeix coses» amb aquest editor);
  nota de la llista ràpida (v0.11.0).
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.
- Contracte (fase B, 2026-11-18): [brief](../../features/block-editor.md) · [spec](../../specs/block-editor.md) · [v0.12.0](../../v0.12.0/overview.md).

## Decisions so far

- [Biblioteca d'editor de blocs](./decisions/01-biblioteca-d-editor-de-blocs.md) ([asset](./assets/01-biblioteca-d-editor-de-blocs.md)) — recerca: proposta Milkdown 7.23.0 (`@milkdown/kit`, tot MIT, ~155 KB gzip) sense capa d'interfície, amb la nostra pròpia en Vue/DaisyUI; Markdown a la BD i a l'API; revisió de diferències MIT per acceptar o rebutjar el que proposa l'agent; pla B Tiptap 3; BlockNote descartat (MPL/GPL, React); cal fer nosaltres el menú `/` accessible, moure blocs amb teclat i al mòbil, i alinear el renderitzat Markdown del servidor.

- [On viu l'editor i format de desament](./decisions/02-on-viu-l-editor-i-format-de-desament.md) — l'editor es fa servir a la descripció de les tasques (en una fitxa de tasca nova) i dels projectes; la resta, com ara, amb el component reutilitzable; Markdown (CommonMark + GFM) a la BD i a l'API, sense canviar el contracte; les descripcions que ja hi ha es converteixen en obrir-les (els salts simples passen a salts durs) i es desen en el format nou només quan algú les edita; el servidor passa a `breaks: false` i pinta les llistes de tasques.
- [Fitxa de tasca](./decisions/05-fitxa-de-tasca.md) — panell lateral amb URL `?task=<id>` (pantalla completa al mòbil, Esc i botó enrere el tanquen); es poden editar els camps i la descripció amb l'editor, i hi surten en lectura les subtasques, les hores contra l'estimació i els propers blocs, amb un botó de temporitzador; s'obre des del projecte (llista i tauler), Tasques, Avui, Planificació, avisos i cerca; el tauler per estat va a un pathfinder a part.
- [Blocs del menú /](./decisions/03-blocs-del-menu-barra.md) — text, títols 1–3, llistes (amb pics, numerada i de comprovació), cita, codi, separador i taula, tot en Markdown estàndard; les caselles només són text (ni subtasques ni progrés); de moment només enllaços web; Alt+Maj+↑/↓ i un menú de bloc (amunt, avall, converteix, duplica, esborra) com a alternativa a arrossegar; dreceres de Markdown.
- [Crida a un agent des del menú /](./decisions/04-crida-a-un-agent-des-del-menu-barra.md) — un agent d'empresa que vegi la tasca o el projecte; l'encàrrec va a la conversa sobre aquella tasca o projecte (v0.7.0), amb el bloc entre cometes; l'agent hi torna una descripció suggerida en Markdown amb la versió que ha llegit; la persona veu els canvis marcats a l'editor i accepta o rebutja cada canvi; es desa com a edició seva, auditada «suggerit per X»; si el text ha canviat entretant, avís i «Torna-ho a demanar».

## Not yet specified

<!-- destinació assolida (2026-11-18): la resta va fora de la v0.12.0 (INICIAL). -->

## Out of scope

- Fora de la v0.12.0 (INICIAL, 2026-11-18; poden tornar en un pla propi):
  - imatges i fitxers dins de la descripció (avui markdown-it les desactiva);
  - enllaços interns i @mencions, amb els seus avisos;
  - edició en temps real de dues persones alhora (es queda `version` i 409 `stale`);
  - historial de versions de la descripció.
- Tauler per estat amb arrossegament i minimapa (backlog, punt 6): pathfinder propi (decidit a Fitxa de tasca).
- IA pròpia: Whitespring no crida cap model (CONFIRMAT 2026-11-10).
- Substituir la nota del portal o els textos legals per l'editor (encara no plantejat).
