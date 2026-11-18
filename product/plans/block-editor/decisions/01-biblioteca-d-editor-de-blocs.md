## Question

Quina biblioteca lliure fa un editor de blocs tipus Notion (blocs, menú `/`, arrossegar blocs, dreceres de Markdown)
amb Vue 3 / Nuxt 4, amb llicència MIT/BSD/Apache-2.0/ISC per a tot el que va al bundle (extensions incloses), sense
servei extern, accessible amb teclat i amb un format que es pugui llegir i escriure per API (Markdown o un format
estable)? I com modelen les eines comparables el «demana a la IA» des de `/`?

## Done means

Asset amb la comparativa de candidats (llicència real de cada paquet necessari, Vue, funcions gratuïtes, format,
accessibilitat, mida i salut), els patrons de «demana a la IA» i una proposta concreta amb paquets i versions exactes.

## Type

research

## Status

closed

## Claimed by

Claude (subagent de recerca, 2026-11-18)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

Asset: [01-biblioteca-d-editor-de-blocs](../assets/01-biblioteca-d-editor-de-blocs.md)

## Answer

Recerca feta (2026-11-18), vegeu l'asset. Les decisions les pren el propietari als tiquets següents. Resum:

- **Proposta: Milkdown 7.23.0 (`@milkdown/kit`, MIT) sense capa d'interfície**, amb la interfície feta per nosaltres en Vue + DaisyUI. Treballa en Markdown de manera nativa: el Markdown es queda a la BD i a l'API, i el JSON de l'editor només viu al navegador. Porta les peces del menú `/` i de la nansa de bloc. Els 90 paquets que van al bundle són MIT. Pesa uns 155 KB gzip.
- Encaixa amb l'agent asíncron: el connector de revisió de diferències (MIT, `startDiffReviewCmd(markdown)`) mostra el Markdown que proposa l'agent i deixa acceptar o rebutjar cada canvi, o tots alhora. Es pot lligar amb `proposals` i amb `version`.
- **Pla B: Tiptap 3.32.2**, amb una comunitat més gran i suport oficial per a Vue. Té punts febles:
  - el menú `/` és un experiment;
  - `@tiptap/markdown` és una primera versió;
  - la IA, el control de canvis i la plantilla tipus Notion són de pagament;
  - la nansa d'arrossegament obliga a instal·lar `yjs`.
- **Descartats:**
  - BlockNote: el nucli és MPL i els paquets `xl-*` són GPL; a més, només funciona amb React.
  - `@milkdown/crepe` i `@milkdown/vue`: pesen molt, porten `dompurify` i el menú no té rols ARIA.
  - Novel, Editor.js, Lexical, Yoopta i Plate: no tenen manteniment o són de React.
- Ho hem de construir nosaltres:
  - el menú `/` amb el patró combobox de l'APG;
  - moure blocs amb el teclat i al mòbil (cap biblioteca ho fa sense ratolí);
  - el flux de «demana a l'agent».
- Cal arreglar abans el renderitzat del servidor: `server/services/markdown.ts` fa servir `breaks: true` i no pinta les llistes de tasques. S'ha d'alinear i provar amb les descripcions que ja hi ha.
- No verificat: el comportament amb lector de pantalla, provat a mà.
