# Eines que es fan servir amb el teclat, i les regles (2026-12-07)

Recerca amb fonts primàries. Quan una font no documenta alguna cosa, es diu.

## Linear

Fonts:
[navigating-linear](https://linear.app/enablement/guide/navigating-linear) ·
[creating-issues](https://linear.app/docs/creating-issues) ·
[assigning-issues](https://linear.app/docs/assigning-issues) ·
[issue-property](https://linear.app/docs/issue-property) ·
[estat](https://linear.app/changelog/2020-05-26-setting-an-issue-s-status) ·
[ajuda](https://linear.app/changelog/2021-03-25-keyboard-shortcuts-help) ·
[esborrar](https://linear.app/docs/delete-archive-issues)

- **Menú d'ordres.** ⌘K obre el menú d'ordres, que actua sobre les tasques seleccionades. Els grups canvien segons la
  vista.
- **Cerca.** `/` busca; escriure un identificador salta directament a la tasca.
- **Llista i selecció.**
  - ↑↓ o J/K mouen la fila.
  - X selecciona; Maj+↑↓ amplia la selecció; ⌘A ho selecciona tot; Esc treu la selecció.
  - Amb selecció apareix una barra d'accions en bloc.
- **Tecles sobre la tasca.**
  - A persona, I «a mi», P prioritat, L etiquetes, ⇧E estimació, ⇧D venciment.
  - L'estat va amb ⌘⌥1–9. Una S per a l'estat **no està documentada** per Linear.
- **Navegació.** G + lletra porta a una secció.
- **Ajuda i desfer.** `?` obre una ajuda cercable. ⌘Z desfà un esborrat durant una estona.

## Altres eines

- **Superhuman** ([ajuda](https://help.superhuman.com/article/478-superhuman-command)): ⌘K ensenya la drecera al costat
  de cada ordre, per aprendre-la i deixar de passar per ⌘K. Les dreceres no es poden canviar.
- **Things 3** ([ajuda](https://culturedcode.com/things/support/articles/2785159/)):
  - Dreceres amb ⌘: ⌘S «quan», ⌘T avui, ⇧⌘D data límit, ⇧⌘M moure.
  - Escriure en qualsevol lloc obre la cerca ràpida.
- **Todoist** ([ajuda](https://www.todoist.com/help/articles/use-keyboard-shortcuts-in-todoist-Wyovn2)):
  - J/K i X; T data; 1–4 prioritat; L etiqueta; ? ajuda; G + lletra.
  - **⌘Z només desfà mentre l'avís de «Desfés» és a la pantalla.**
  - Diuen explícitament que només funcionen en QWERTY i QWERTZ.
- **GitHub** ([dreceres](https://docs.github.com/en/get-started/accessibility/keyboard-shortcuts) ·
  [paleta](https://docs.github.com/en/get-started/accessibility/github-command-palette)):
  - `?` ensenya les dreceres de la pàgina on ets.
  - **Cada persona pot apagar les dreceres d'una tecla.**
  - La paleta actua sobre l'element que estàs mirant i té prefixos (`>` ordres, `#` incidències, `@` persones).
- **Jira** ([dreceres](https://support.atlassian.com/jira-software-cloud/docs/use-keyboard-shortcuts/) ·
  [estat](https://support.atlassian.com/jira-software-cloud/docs/change-the-status-of-an-issue-with-your-keyboard)):
  - J/K, O, A, I; `?` amb un interruptor per apagar les dreceres.
  - Per canviar l'estat: ⌘K → «Change status».
- **Notion** ([dreceres](https://www.notion.com/help/keyboard-shortcuts)):
  - ⌘K per buscar i ⌘/ per actuar sobre el que hi ha seleccionat.
  - Diuen que les dreceres suposen un teclat anglès.
- **Asana:** fa servir Tab com a modificador (Tab+D…). Els usuaris diuen que xoca amb el Tab del navegador. No copiar.
- **Height:** va tancar el setembre del 2025.

**El que tenen en comú:**
- ⌘K que actua sobre el que tens davant;
- una tecla que obre un selector on escrius per filtrar i confirmes amb Enter;
- J/K + X i accions en bloc;
- G + lletra per navegar;
- `?` per a l'ajuda;
- desfer amb un avís.

## Accessibilitat

- **WCAG 2.2, criteri 2.1.4** ([Understanding](https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html), nivell A).
  - Afecta les dreceres d'una sola lletra, número, signe o símbol. Maj no les eximeix i les seqüències (G A) també hi
    entren.
  - Cal com a mínim una d'aquestes tres coses:
    - que es puguin **apagar**;
    - que es puguin **canviar** per una combinació amb Ctrl, Alt…;
    - que només funcionin quan **el component té el focus**.
  - Les llistes i els menús amb el focus en queden fora.
- **Lectors de pantalla.** Amb VoiceOver i la navegació ràpida d'una tecla activada (VO-Q,
  [Apple](https://support.apple.com/guide/voiceover/quick-nav-vo27943/mac)), les lletres se les queda el lector.
- **`aria-keyshortcuts`** ([MDN](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-keyshortcuts)):
  només anuncia la drecera; cal implementar-la igualment. Les dreceres s'han d'ensenyar als menús i a les etiquetes
  emergents.
- **APG** ([teclat](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/) ·
  [listbox](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/) · [grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/)):
  - Una llista té **una sola parada de Tab** (tabindex mòbil o `aria-activedescendant`).
  - Les dreceres **afegeixen** maneres d'arribar-hi; mai no són l'única.
  - Cal evitar Ctrl+⌥ al Mac (és de VoiceOver) i les dreceres del navegador.
  - Una fila amb botons o enllaços dins és una graella (grid), no un listbox.

## Teclats i plataformes

- **`e.key` i `e.code`.** `e.key` és el caràcter i depèn de la distribució del teclat; `e.code` és la tecla física
  ([MDN key](https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/key) ·
  [code](https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/code)). Durant una composició `isComposing`
  és `true`, i una tecla morta dona `"Dead"`.
- **Teclat espanyol del Mac** (el que fan servir els catalans; comprovat en aquest Mac amb `UCKeyTranslate`):
  - Amb Maj: `/` = Maj+7, `?` = Maj+', `=` = Maj+0.
  - Amb ⌥: `@` = ⌥2, `#` = ⌥3, `[` `]` `{` `}` `|` `\`.
  - Tecles mortes: ` ´ ^ ¨.
  - ⌥ + lletra escriu un altre caràcter (⌥A → å).
- **Apple HIG** ([teclats](https://developer.apple.com/design/human-interface-guidelines/keyboards)):
  - No reutilitzar les dreceres estàndard: ⌘W, ⌘N, ⌘,, ⌘Z, ⌘F, ⌘?, ⌘H, ⌘M, ⌘Q.
  - Preferir lletres a símbols.
- **Navegador** ([keyboard lock](https://wicg.github.io/keyboard-lock/)): ⌘W, ⌘T, ⌘N i ⌘L no arriben a la pàgina.
  Per a una PWA instal·lada **no hi ha cap font primària** sobre quines dreceres li arriben.

## Què copiar

- **⌘K com a camí universal.** Actua sobre la tasca que tens davant i ensenya la drecera de cada acció.
- **Una lletra obre un selector.** Escrius per filtrar, Enter aplica i Esc cancel·la.
- **Llistes.** ↑↓ o J/K, una sola parada de Tab, X per seleccionar, Maj per ampliar la selecció, accions en bloc des
  de ⌘K.
- **Desfer.** «Desfés» en un avís, amb ⌘Z mentre l'avís es veu. Diàleg de confirmació només quan es perden dades.
- **Ajuda i pistes.** `?` cercable, i la drecera ensenyada als tooltips, als menús i a ⌘K.
- **Interruptor personal** per apagar les dreceres d'una tecla.

## Què evitar

- **Símbols i ⌥ al teclat espanyol.** Res que necessiti ⌥ o un símbol en aquesta distribució; lletres sense
  distingir majúscules.
- **Escrivint, cap drecera:** ni en camps, ni durant una composició, ni després d'una tecla morta.
- **Dreceres reservades.** No prendre les estàndard del sistema ni del navegador, ni Ctrl+⌥.
- **Sense manera d'apagar-les.** Dreceres d'una tecla a tota la pàgina sense interruptor incompleixen el criteri 2.1.4.
- **No copiar el Tab d'Asana.**
