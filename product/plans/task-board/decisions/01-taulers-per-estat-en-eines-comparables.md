## Question

Com resolen Jira, Linear, Trello, GitHub Projects, Asana, Notion, Plane i Taiga el tauler per estat (moure entre columnes, ordre dins de la columna, columnes tancades, carrils, límits WIP, filtres, tauler global o per projecte)? Què és exactament el «minimapa» de Jira, i quin patró accessible li correspon? Com es fa accessible l'arrossegament (teclat, tàctil, anuncis) i cal alguna biblioteca lliure o n'hi ha prou amb l'HTML5 natiu que ja fem servir al pipeline?

## Done means

Asset amb la comparativa, el que existeix de debò del minimapa (amb fonts), patrons d'arrossegament accessible, biblioteques amb llicència real i una proposta per a Whitespring.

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

Asset: [01-taulers-per-estat-en-eines-comparables](../assets/01-taulers-per-estat-en-eines-comparables.md)

## Answer

Recerca feta (2026-11-18), vegeu l'asset. Les decisions les pren el propietari als tiquets següents. Resum:

- **El «minimapa» de Jira no existeix.** No surt ni a la documentació, ni a les notes de llançament del tauler
  (2026), ni als tiquets públics sobre el desplaçament. Jira té una barra de desplaçament horitzontal nativa: a Server
  només surt al peu de la pàgina (JRASERVER-70031), que és probablement «la barra de sota el tauler». També té columnes
  i carrils plegables. L'equivalent real més proper és el minimapa de VS Code: una franja en miniatura amb una zona
  ombrejada que es pot arrossegar o clicar per saltar.
- **Moure entre columnes:** totes les eines deixen arrossegar. Com a alternativa:
  - Trello té tecles d'una lletra;
  - Linear, `S` o el menú d'ordres;
  - Asana, Espai + fletxes (des del maig del 2026);
  - Jira, amb el menú de la targeta, només la puja o la baixa dins de la mateixa columna.
- **Ordre dins de la columna:** o rang manual (Jira, Trello, Notion, Plane), o ordre per un camp. GitHub Projects no
  deixa reordenar a mà si el tauler està ordenat.
- **Límits WIP:** sempre orientatius, mai bloquegen.
- **Columnes acabades:** s'amaguen o es pleguen.
- **Accessibilitat:** WCAG 2.5.7 demana una alternativa d'un sol clic o toc (una drecera de teclat no n'hi ha prou).
  L'exemple del W3C és justament un menú en un tauler de tasques. Atlassian recomana un menú a cada targeta, un anunci
  en una regió viva i retornar el focus, i no dependre de les fletxes. És el patró «Mou…» del pipeline.
- **Biblioteques: no en cal cap.** Si mai calgués, la candidata seria `@atlaskit/pragmatic-drag-and-drop` 4.0.0
  (Apache-2.0, dependències MIT, ~10,5 kB gzip, HTML5 natiu). Descartades:
  - `@dnd-kit` (React, o la versió Vue massa verda);
  - `vue-draggable-plus` (sense teclat i amb poc manteniment).
- **Proposta, tot INICIAL:**
  - Un sol component de tauler, a la pestanya del projecte i en una vista global amb filtres, alimentat per un
    servei que aplica els permisos.
  - `done` i `cancelled` plegades.
  - Sense ordre manual a la v0.13 (prioritat, venciment, última actualització).
  - Arrossegament natiu amb ratolí i «Mou…» per a teclat i tàctil.
  - Minimapa enganxat a sota, que només surt quan el tauler no hi cap:
    - amb el ratolí, s'arrossega el rectangle o es clica una columna per saltar-hi;
    - per al teclat i el lector de pantalla, és un `nav` amb un botó per estat («Ves a En revisió, 4 tasques»), i el
      rectangle queda `aria-hidden`;
    - el tauler és una regió que rep el focus, amb `scroll-padding` perquè el minimapa no tapi el focus.
  - Al mòbil, una columna alhora, i el minimapa es converteix en pestanyes d'estat.
- **No verificat:** les dreceres actuals de Jira Cloud, la pàgina oficial de dreceres de Trello i com es comporta
  l'arrossegament HTML5 amb el dit a iOS i Android.
