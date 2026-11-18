# 01 · Biblioteca d'editor de blocs per a les descripcions

Recerca feta el 2026-11-18 per al pla `block-editor` (tiquet 01, encara per crear). Fonts primàries: registre npm
(`package.json` i `LICENSE` de cada versió), repositoris GitHub, codi font publicat i documentació oficial. Les mides i
les proves d'anada i tornada de Markdown s'han **mesurat** en un directori temporal (fora del repositori) amb
`esbuild 0.25.10` (minificat + gzip -9) i `happy-dom 18.0.1`; no són xifres de cap blog. El que no s'ha pogut comprovar
porta **NO VERIFICAT**.

Data de tall de versions: publicades com a molt el **2026-11-04** (dues setmanes abans d'avui).

## Pregunta

Quina biblioteca lliure (MIT/BSD/Apache-2.0/ISC a tot el que arriba al navegador) permet editar les descripcions de
tasques i projectes com a blocs a l'estil Notion —menú `/`, arrossegar blocs, dreceres Markdown— dins Nuxt 4 / Vue 3,
sense servei extern ni telemetria, mantenint que les descripcions es llegeixin i escriguin per `/api/v1` (i MCP) en un
format estable, avui Markdown (màx. 20000 caràcters, renderitzat al servidor amb markdown-it 15, sense HTML ni imatges),
i que deixi la porta oberta a un «/ demana a l'agent» on un agent extern **asíncron** proposa text que una persona
accepta o rebutja?

## Resum

- **Recomanació: Milkdown 7.23.0, nivell «kit» (`@milkdown/kit`), amb UI pròpia en Vue/DaisyUI.** És l'únic candidat
  seriós que és *Markdown-first* (el document és Markdown via remark), MIT de dalt a baix (90 paquets al bundle, tots
  MIT, mesurat), amb primitives de menú `/` i de nansa de bloc, i amb un **plugin de revisió de diferències MIT**
  (`startDiffReviewCmd(markdown)` + acceptar/rebutjar per fragment) que encaixa exactament amb «l'agent deixa una
  proposta en Markdown i la persona l'accepta o la rebutja».
- **Pla B: Tiptap 3.32.2** (`@tiptap/vue-3`). Comunitat molt més gran i drag handle MIT, però el menú `/` és un
  *experiment sense paquet*, el Markdown (`@tiptap/markdown`) és «early release», el drag handle obliga a instal·lar
  `yjs` i la col·laboració, i la IA, els «tracked changes» i la plantilla Notion són **de pagament**.
- **Descartats per llicència o per React:** BlockNote (nucli **MPL-2.0**, `xl-*` **GPL-3.0**, i només React), Yoopta,
  Plate, Novel (React; Novel sense versions des del 2025-01). Editor.js (Apache-2.0) i Lexical (MIT) són vàlids de
  llicència però no són Markdown (JSON propi) i Lexical no té binding Vue oficial.
- **Guardar Markdown a BD i API, no JSON.** Els agents ja hi escriuen, el servidor ja el renderitza i ens fa
  independents de l'editor (canviar de biblioteca no demana migració de dades).
- **Cap biblioteca resol l'accessibilitat del que volem:** la nansa d'arrossegar és només ratolí a Milkdown i a Tiptap, i
  el menú `/` de Milkdown/Crepe té fletxes i Enter però **sense rols ARIA**; el de Tiptap el pintem nosaltres. Cal
  construir combobox/listbox APG i ordres de teclat per moure blocs (invariant «alternativa al drag-and-drop»).
- **Trampa important de compatibilitat:** el servidor fa `markdown-it` amb `breaks: true` (salt de línia simple = `<br>`)
  i sense llista de tasques; l'editor tracta el salt simple com a *soft break* i desa `- [ ]`. Cal alinear el
  renderitzador abans de canviar l'editor.
- **Mida:** Milkdown kit + GFM + slash + block + diff ≈ **155 KB gz**; Tiptap amb StarterKit + Markdown + taules +
  tasques + drag handle ≈ **209 KB gz** (169 KB sense drag handle); Crepe complet ≈ **0,45 MB gz** inicials. Vue a part.

## Taula comparativa

| Candidat (versió ≤ 11-04) | Llicència real del que caldria | Vue 3 | Menú `/` gratis | Arrossegar blocs gratis | Format natiu | Markdown d'anada i tornada | Accessibilitat | Mida (min+gz, mesurada) | Salut |
|---|---|---|---|---|---|---|---|---|---|
| **Milkdown kit 7.23.0** | MIT (tot el bundle, 90 paq.) | Oficial (`@milkdown/vue`) o embolcall propi | Sí: `plugin-slash` (posicionament; UI nostra) | Sí: `plugin-block` (només ratolí) | **Markdown** (remark) | Molt fidel: conserva `*`/`__`/`***`, HTML cru com a node literal; normalitza salt dur a `\` | Sense ARIA al menú; nansa sense teclat ni tàctil | ≈155 KB (kit+GFM+slash+block+diff) | 12,1k ★, 38 issues obertes, release cada 2–6 setmanes; 1 mantenidor principal |
| Milkdown Crepe 7.23.0 | MIT + `dompurify` (MPL-2.0 **OR** Apache-2.0 → triar Apache) | UI Crepe escrita en Vue | Sí, amb UI | Sí, amb UI (no mòbil) | Markdown | Igual que el kit | Menú: fletxes/Enter/Esc sense rols; IA amb combobox ARIA | ≈477 KB inicials (codemirror, katex) | igual |
| **Tiptap 3.32.2** | MIT (53 paq.) | Oficial (`@tiptap/vue-3`) | **No**: experiment sobre `@tiptap/suggestion` | Sí: `extension-drag-handle(-vue-3)` MIT, però exigeix `yjs` + collaboration | JSON ProseMirror (HTML) | Bo però normalitzador: `-`, `**`, `---`; **HTML cru es converteix en format**; `@tiptap/markdown` «early release» | Menú: el fem nosaltres; nansa sense teclat | ≈209 KB (169 KB sense drag handle) | 39k ★, 772 issues obertes, release ~setmanal, molts patrocinadors |
| ProseMirror directe | MIT | Embolcall propi | No (es construeix) | No (es construeix) | JSON | `prosemirror-markdown` 1.13.9 (markdown-it) | Tot propi | no mesurat | Molt madur, 1 autor principal |
| BlockNote 0.57.0 | **MPL-2.0** (core/react); **GPL-3.0 OR PROPRIETARY** (`xl-ai`, `xl-multi-column`) | **No** (React) | Sí | Sí | JSON de blocs | Amb pèrdues (docs) — no avaluat | — | no mesurat | 10,4k ★ |
| Editor.js 2.31.7 | Apache-2.0 (+ eines MIT) | No (vanilla, embolcallable) | Sí (`/` obre la caixa d'eines) | Amb `editorjs-drag-drop` (MIT, comunitari, 2024); moure ↑/↓ integrat | JSON de blocs amb HTML inline | **No natiu** (conversor propi) | Issue oberta «Make editor accessible» | no mesurat | 32k ★, 712 issues+PR |
| Lexical 0.53.0 | MIT | Només comunitari (`lexical-vue` 0.18.0) | Via `@lexical/react` (React) | Via `@lexical/react` | JSON | `@lexical/markdown` (transformadors) | Bona base declarada | no mesurat | 24k ★ |
| Yoopta 6.0.5 / Plate 53.5.2 / Novel 1.0.2 | MIT / MIT / Apache-2.0 | **No** (React; Novel React+Tiptap) | Sí | Sí | JSON Slate / Tiptap | — | — | — | Yoopta sense release des de 2026-05; Novel des de 2025-01 |
| Umo Editor 11.1.1 | MIT | Sí (Vue 3 + Tiptap 3) | Sí | Sí | JSON/HTML Tiptap | Parcial | NO VERIFICAT | 2,7 MB desempaquetat, 53 deps | Editor tipus Word (paginació), massa pesat |

## Detall per candidat

### Milkdown (kit, Crepe, `@milkdown/vue`)

- Llicència: MIT al repo i a cada paquet (`@milkdown/kit`, `crepe`, `vue`, `plugin-slash`, `plugin-block`,
  `plugin-diff`, `plugin-streaming`, `components`: `LICENSE` dins el tarball 7.23.0). Escaneig del bundle mesurat:
  kit+GFM+slash+block+diff+streaming = 90 paquets **tots MIT**; Crepe afegeix `dompurify` amb llicència dual
  `(MPL-2.0 OR Apache-2.0)`, que es pot prendre com a Apache-2.0.
- Arquitectura: ProseMirror + remark; el contingut entra i surt com a Markdown (`defaultValueCtx`, `getMarkdown()`).
  El kit exporta `preset/commonmark`, `preset/gfm` (taules, tasques, ratllat), `plugin/slash`, `plugin/block`,
  `plugin/diff`, `plugin/streaming`, `component/diff`, etc. (camp `exports` del `package.json` de `@milkdown/kit`).
- Vue: guia oficial «Vue Integration» (`Milkdown`, `MilkdownProvider`, `useEditor`); la UI de Crepe està escrita amb
  `defineComponent` de Vue (codi `feature/block-edit/handle/component.tsx`). **Ull:** `@milkdown/vue` depèn de
  `@milkdown/crepe`, i `@milkdown/components` declara `@codemirror/*` com a peers obligatoris; amb el kit és més net
  fer un component propi de ~30 línies que creï `Editor.make()` a `onMounted` (només client).
- Crepe: feature flags `CodeMirror`, `ListItem`, `LinkTooltip`, `Cursor`, `ImageBlock`, `BlockEdit` («Drag-and-drop
  block management and a slash command»), `Toolbar`, `Placeholder`, `Table`, `Latex`, `TopBar` i **`AI`** («streaming
  input, diff review and provider integration»), aquests dos últims opt-in (`src/feature/index.ts`).
- Accessibilitat (codi 7.23.0): el menú `/` de Crepe gestiona `ArrowDown`/`Enter`/`Escape` però no té `role`/`aria-*`
  (`feature/block-edit/menu/component.tsx`); l'únic combobox/listbox ARIA és el del quadre d'instruccions d'IA. La nansa
  (`plugin-block`) apareix amb `pointermove` i s'amaga amb qualsevol tecla; `draggable = true`, sense alternativa de
  teclat. Issue antiga «Slash command accessibility» (#1536, tancada 2024-10).
- Mòbil: issue oberta «Make block handle works on mobile» (#2114).
- Seguretat: cap avís GHSA publicat per a Milkdown (API de security-advisories del repo, buida). El pegat de text
  passa pel parser del schema de ProseMirror.
- Salut: 12,1k ★, 38 issues obertes; releases 7.21.1 (2026-05-13) → 7.23.0 (2026-10-27), 8 versions en sis mesos.
  Risc: `Saul-Mirone` fa la gran majoria de commits (2474 contribucions; el següent humà, 14).

### Tiptap 3

- Llicència: MIT al repo i a cada paquet (`@tiptap/core`, `vue-3`, `pm`, `starter-kit`, `markdown`, `suggestion`,
  `extension-drag-handle`, `extension-drag-handle-vue-3`, `extension-list`, `extension-table`, `extensions`,
  `extension-unique-id`, `extension-details`, `extension-mathematics`, `extension-table-of-contents`,
  `extension-file-handler`… tots `license: MIT` a npm 3.32.2–3.34.0). La pàgina de preus: «The Tiptap Editor is open
  source under the MIT license»; de pagament: col·laboració al núvol, «In-line AI», comentaris, conversió, i com a
  *add-ons* **Tracked Changes** i **AI Toolkit** (aquest al registre npm privat de Tiptap).
- Plantilla «Notion-like»: «requires at least a Start plan subscription» i és React.
- Menú `/`: «Experiment, currently not supported or maintained. This extension does not have a published package yet»;
  es construeix amb `@tiptap/suggestion` (MIT, sense cap atribut ARIA al codi, mesurat: la UI és tota nostra).
- Drag handle: paquets MIT, però el `package.json` 3.32.2 declara com a peers **no opcionals**
  `@tiptap/extension-collaboration`, `@tiptap/y-tiptap` i `@tiptap/extension-node-range`, i la doc Vue fa instal·lar
  `yjs y-protocols`. Al bundle mesurat `yjs`+`lib0`+`y-tiptap` sumen ~100 KB minificats (≈40 KB gz). La doc no parla de
  teclat ni de mòbil; el codi només escolta `keydown` per amagar-se.
- Markdown: `@tiptap/markdown` (MIT, usa `marked`) — «early release… can be subject to change»; limitacions
  documentades: comentaris no suportats, taules amb «only one child node per cell». `tiptap-markdown` (comunitari)
  està aturat a 0.9.0 (2025-09).
- Nuxt: guia oficial per a Nuxt 4 amb `useEditor` + `<EditorContent>`; no documenta SSR (cal `<ClientOnly>` o crear
  l'editor a `onMounted` — **NO VERIFICAT** a la doc).
- Seguretat (GitHub Advisory DB): GHSA-cp6q-959q-f8rh (`mergeAttributes` i `__proto__`, corregit a 3.30.4),
  GHSA-j95f-988m-3j2f (ReDoS al parser d'atributs Markdown, corregit a 3.30.5), GHSA-vhrc-hgrq-x75r (XSS a
  `extension-link` < 2.10.4). 3.32.2 les té totes corregides. La prova feta mostra que l'extensió Link buida
  `javascript:` (`href=""`).
- Mòbil: issues obertes d'Android i iOS (p. ex. #8348 «iOS and Android that will break node views on enter», #4114
  «Cannot backspace away taskItem on Android»).
- Salut: 39k ★, 772 issues obertes, versions 3.32.0 (10-13), 3.32.1 (10-28), 3.32.2 (10-30), 3.33.0 (11-05),
  3.34.0 (11-13); patrocinadors a GitHub Sponsors i empresa al darrere.

### ProseMirror directe

MIT; tot el que tenen Tiptap i Milkdown és ProseMirror a sota (`prosemirror-view` 1.42.9, `prosemirror-model`,
`prosemirror-markdown` 1.13.9 amb markdown-it). El pegat d'HTML passa per `DOMParser.fromSchema` («Defaults to calling
`DOMParser.fromSchema` on the editor's schema») i es pot netejar abans amb `transformPastedHTML`. Té sentit només si cap
de les capes de dalt encaixa: tot (menú, nansa, Vue) s'hauria de fer.

### BlockNote

`LICENSE.txt`: «covered by the "Mozilla Public License Version 2.0" (MPL-2.0) license, except for the XL packages…
licensed under the "GNU General Public License Version 3"». npm 0.57.0: `@blocknote/core`, `react`, `mantine`,
`shadcn` = MPL-2.0; `xl-ai`, `xl-multi-column` = `GPL-3.0 OR PROPRIETARY`. Peers `react`/`react-dom`; no hi ha
`@blocknote/vue` a npm. **Descartat** per dues raons independents (MPL al bundle, React). La IA de BlockNote (streaming,
«accept or reject AI suggestions with a simple click», sobre Vercel AI SDK) és GPL o llicència comercial.

### Editor.js

Apache-2.0; eines oficials (`@editorjs/header`, `list`, `checklist`, `table`, `code`) MIT. «Clean JSON output»; el
changelog confirma que la caixa d'eines s'obre amb `/`. Arrossegar és un paquet comunitari (`editorjs-drag-drop`
1.1.16, 2024-09). No hi ha Markdown natiu i el text inline es desa com a HTML dins el JSON (cal sanejar-lo nosaltres).
Issue oberta «Make editor accessible» (#1510). Avís GHSA-6mvj-2569-3mcm (injecció de codi, < 2.26.0). Rara anomalia al
registre: una versió `0.0.0` publicada el 2026-10-08.

### Lexical

MIT; el README declara «Framework Agnostic Core» amb «official React bindings» i «Built-in accessibility support».
Menú tipus `/` i blocs arrossegables viuen a `@lexical/react`. Per a Vue només hi ha `lexical-vue` 0.18.0 (comunitari,
MIT, peer `yjs`). Markdown via transformadors de `@lexical/markdown`. Massa feina de pont per a Vue.

### Yoopta, Plate, Novel

Tots React (peers `react`, `react-dom`; Yoopta i Plate sobre Slate). Plate: MIT al `LICENSE` arrel «Unless otherwise
specified in a LICENSE file within an individual package directory». Novel 1.0.2 no es publica des del 2025-01-18 i
és React + Tiptap. Fora per React.

### Umo Editor

MIT, Vue 3 + Tiptap 3, però és «a document editor… similar to Microsoft Word» amb paginació; 53 dependències i 2,7 MB
desempaquetat. No és el model de blocs lleuger que volem.

## Patrons d'«demana a la IA» i com encaixen amb un agent extern asíncron

Com ho modelen les biblioteques (fonts: codi i docs):

1. **Streaming dins el document** (Milkdown `plugin-streaming`; Tiptap AI Toolkit «Tool Streaming»; BlockNote AI
   «Streaming support»): un proveïdor `AsyncIterable<string>` de tokens Markdown escriu al document mentre l'usuari
   mira. A Crepe el proveïdor és una funció `(context, signal) => AsyncIterable<string>` amb `document`, `selection`
   i `instruction` (`feature/ai/types.ts`), i hi ha connectors d'exemple per a OpenAI i Anthropic que **només**
   s'activen si es configuren.
2. **Proposta com a diff revisable** (Milkdown `plugin-diff`: `startDiffReviewCmd` «Start a diff review with modified
   markdown», `acceptDiffChunkCmd`, `rejectDiffChunkCmd`, `acceptAllDiffsCmd`, `clearDiffReviewCmd`; durant la revisió
   l'editor queda bloquejat; Tiptap «Review Changes… suggestions users can accept or reject», de pagament; BlockNote
   igual, GPL).
3. **Suggeriments seguits per usuari** (Tiptap Tracked Changes, *add-on* de pagament).

Per a Whitespring el patró 1 no s'aplica (no cridem cap model; l'agent respon més tard via MCP/API). El patró 2 sí, de
forma asíncrona:

- `/ Demana a l'agent` → obre un quadre d'instrucció; en confirmar es crea un missatge a la safata de l'agent
  (ja existent: agents-actius) amb el `taskId`, la `version` de la descripció i, opcionalment, el fragment
  seleccionat. Al document només queda un marcador visual efímer, **no** text al Markdown.
- L'agent llegeix la descripció per `/api/v1` i proposa **una descripció sencera nova en Markdown** (o un fragment amb
  rang) com a proposta (`server/services/proposals.ts`, que ja té aprovació per persones i `personOnly`).
- Quan la persona obre la tasca, la UI carrega la proposta i fa `startDiffReviewCmd(markdownProposat)`: veu insercions
  i esborrats per fragment i accepta/rebutja; en acabar desa amb `version` (409 `stale` si algú ha editat entremig, i
  llavors la diff es recalcula sobre el text actual).
- Tot és Markdown en el contracte: l'agent no ha de conèixer cap JSON d'editor. Amb Tiptap el mateix és possible
  però la diff s'hauria de construir sobre `prosemirror-changeset` (MIT, inclòs a `@tiptap/pm`), perquè la versió
  feta és de pagament.

## Trampes conegudes

- **`breaks: true` al servidor** (`server/services/markdown.ts`): un salt de línia simple es pinta com a `<br>`. Els
  dos editors el conserven com a `\n` dins el paràgraf (prova feta), però en serialitzar un salt dur Milkdown escriu
  `\` + salt i Tiptap dos espais. Cal decidir la semàntica (probablement `breaks: false` + salt dur explícit) i provar
  les descripcions existents abans de migrar.
- **Llistes de tasques**: markdown-it 15 no les entén; `- [ ] x` sortiria com a text literal al portal i a les
  vistes de servidor. Cal un render de tasques al servidor (o regla pròpia) abans d'oferir el bloc.
- **HTML cru**: Tiptap converteix `<b>html</b>` en negreta en importar (el parser d'HTML entra en joc), mentre que el
  servidor l'escapa: el que veu l'editor i el que veu el portal divergeixen. Milkdown el manté com a node literal.
- **Normalització**: tots dos reescriuen el Markdown en desar (`*` → `-` a Tiptap, autolinks reescrits, columnes de
  taula re-alineades). Un agent que compari text pla veurà diferències sense canvis de contingut: desar només si el
  document ha canviat.
- **Imatges**: el servidor les desactiva; Milkdown les conserva com a node i Tiptap sense extensió d'imatge les
  converteix en text. Cal desactivar els blocs d'imatge a l'editor.
- **Peers ocults**: el drag handle de Tiptap exigeix Yjs i Collaboration; `@milkdown/vue` arrossega Crepe i
  `@milkdown/components` declara CodeMirror com a peer. Amb Bun cal fixar-los igualment a versions exactes.
- **Accessibilitat**: cap nansa és accessible amb teclat; cap menú `/` gratuït compleix el patró combobox de l'APG.
- **Límit de 20000 caràcters**: s'ha de validar sobre el Markdown serialitzat, no sobre el text visible.
- **Bus factor de Milkdown** (un mantenidor principal) vs **producte de pagament a sobre de Tiptap** (les funcions
  noves d'IA i revisió van al pla de pagament).

## Proposta per a Whitespring

**Biblioteca: Milkdown kit 7.23.0 (MIT), amb UI pròpia en Vue 3 + DaisyUI; descripcions en Markdown a BD i API.**
Pla B si Milkdown falla a la prova de concepte (rendiment, mòbil, manteniment): Tiptap 3.32.2 amb el mateix
contracte Markdown.

Paquets (versions exactes, totes publicades ≤ 2026-11-04):

| Paquet | Versió | Llicència | Per a què |
|---|---|---|---|
| `@milkdown/kit` | 7.23.0 | MIT | Nucli, `preset/commonmark`, `preset/gfm`, `plugin/slash`, `plugin/block`, `plugin/history`, `plugin/listener`, `plugin/clipboard`, `plugin/diff`, `component/diff` |
| (transitius) `@milkdown/*`, `prosemirror-*`, `remark-*`, `unified`, `@floating-ui/dom`, `lodash-es`… | fixats per `bun.lock` | MIT (90/90 al bundle mesurat) | — |
| `@codemirror/view`, `@codemirror/state`, `@codemirror/language` | les compatibles amb `^6` a 11-04 | MIT | Peers obligatoris de `@milkdown/components`; només s'instal·len, no entren al bundle si no es fa servir el bloc de codi CodeMirror |

No fer servir: `@milkdown/crepe` (pes, `dompurify`, UI no accessible), `@milkdown/vue` (arrossega Crepe), cap
proveïdor LLM. No calen dependències de servei extern.

Format: **mantenir Markdown (CommonMark + GFM: taules, tasques, ratllat) com a format del contracte i de la BD.** El
JSON de ProseMirror és intern del navegador. Avantatges: cap migració, agents i MCP sense canvis, renderitzat al
servidor igual, i independència de la biblioteca. Cost: perdre el que Markdown no expressa (colors, columnes, blocs
personalitzats); si mai cal, directives tipus `:::callout` documentades al contracte.

Què hem de construir nosaltres:

1. Component `BlockEditor.vue` client-only (crea `Editor.make()` a `onMounted`, `listener` → `v-model` Markdown,
   destrueix a `onBeforeUnmount`), amb mode lectura que continua usant l'HTML del servidor.
2. Menú `/` amb la nostra UI DaisyUI sobre `SlashProvider`: patró combobox APG (`aria-expanded`, `aria-controls`,
   `aria-activedescendant` a l'element editable, `role="listbox"`/`option`), filtre per text, i18n, anunci amb
   regió viva.
3. Nansa de bloc sobre `BlockProvider` + **alternativa de teclat**: ordres «moure bloc amunt/avall»
   (p. ex. Alt+Maj+↑/↓) i menú de bloc accessible per teclat i tàctil (botó visible al focus/selecció).
4. Blocs inicials: paràgraf, títols 1–3, llistes, tasques, cita, codi (sense CodeMirror), separador, taula; sense
   imatges ni HTML.
5. Alinear `server/services/markdown.ts`: semàntica de salts, render de tasques, proves de no-regressió amb les
   descripcions actuals i amb el límit de 20000.
6. «/ Demana a l'agent»: creació del missatge a la safata, proposta de nova descripció via `proposals`, revisió amb
   `startDiffReviewCmd` i desat amb `version`.
7. Proves e2e d'accessibilitat (axe + teclat) del menú i del moviment de blocs; i prova de concepte en mòbil.

## Fonts

Totes consultades el 2026-11-18.

- Registre npm (versions, dates, `license`, dependències i peers): https://registry.npmjs.org/@milkdown/kit ·
  https://registry.npmjs.org/@milkdown/crepe · https://registry.npmjs.org/@milkdown/vue ·
  https://registry.npmjs.org/@milkdown/components · https://registry.npmjs.org/@tiptap/core ·
  https://registry.npmjs.org/@tiptap/vue-3 · https://registry.npmjs.org/@tiptap/markdown ·
  https://registry.npmjs.org/@tiptap/suggestion · https://registry.npmjs.org/@tiptap/extension-drag-handle ·
  https://registry.npmjs.org/@tiptap/extension-drag-handle-vue-3 · https://registry.npmjs.org/tiptap-markdown ·
  https://registry.npmjs.org/@blocknote/core · https://registry.npmjs.org/@blocknote/xl-ai ·
  https://registry.npmjs.org/@editorjs/editorjs · https://registry.npmjs.org/lexical ·
  https://registry.npmjs.org/lexical-vue · https://registry.npmjs.org/@yoopta/editor ·
  https://registry.npmjs.org/platejs · https://registry.npmjs.org/novel · https://registry.npmjs.org/@umoteam/editor ·
  https://registry.npmjs.org/dompurify · https://registry.npmjs.org/yjs · https://registry.npmjs.org/prosemirror-markdown
- Codi font dels tarballs npm `@milkdown/crepe@7.23.0` (`src/feature/index.ts`, `src/feature/ai/*`,
  `src/feature/block-edit/*`), `@milkdown/plugin-diff@7.23.0`, `@milkdown/plugin-block@7.23.0`,
  `@milkdown/plugin-slash@7.23.0`, `@tiptap/suggestion@3.32.2`, `@tiptap/extension-drag-handle@3.32.2`
- Milkdown: https://github.com/Milkdown/milkdown · https://github.com/Milkdown/milkdown/blob/main/LICENSE ·
  https://github.com/Milkdown/website/blob/main/docs/recipes/vue.md ·
  https://github.com/Milkdown/website/blob/main/docs/guide/using-crepe.md ·
  https://github.com/Milkdown/milkdown/issues/1536 · https://github.com/Milkdown/milkdown/issues/2114
- Tiptap: https://github.com/ueberdosis/tiptap · https://tiptap.dev/pricing ·
  https://tiptap.dev/docs/examples/experiments/slash-commands ·
  https://tiptap.dev/docs/editor/extensions/functionality/drag-handle ·
  https://tiptap.dev/docs/editor/extensions/functionality/drag-handle-vue · https://tiptap.dev/docs/editor/markdown ·
  https://tiptap.dev/docs/editor/getting-started/install/nuxt ·
  https://tiptap.dev/docs/ui-components/templates/notion-like-editor ·
  https://tiptap.dev/docs/content-ai/capabilities/ai-toolkit/overview ·
  https://github.com/ueberdosis/tiptap/issues/8348 · https://github.com/ueberdosis/tiptap/issues/4114
- Avisos de seguretat: https://github.com/advisories/GHSA-cp6q-959q-f8rh ·
  https://github.com/advisories/GHSA-j95f-988m-3j2f · https://github.com/advisories/GHSA-vhrc-hgrq-x75r ·
  https://github.com/advisories/GHSA-6mvj-2569-3mcm
- ProseMirror: https://prosemirror.net/docs/ref/#view.EditorProps.transformPastedHTML
- BlockNote: https://github.com/TypeCellOS/BlockNote/blob/main/LICENSE.txt · https://www.blocknotejs.org/docs/features/ai
- Editor.js: https://github.com/codex-team/editor.js · https://github.com/codex-team/editor.js/blob/next/docs/CHANGELOG.md ·
  https://github.com/codex-team/editor.js/issues/1510
- Lexical: https://github.com/facebook/lexical (README) · https://github.com/wobsoriano/lexical-vue
- Plate: https://github.com/udecode/plate/blob/next/LICENSE · Novel: https://github.com/steven-tey/novel ·
  Yoopta: https://github.com/yoopta-editor/Yoopta-Editor · Umo: https://github.com/umodoc/editor
- Codi propi: `server/services/markdown.ts` (configuració de markdown-it)
