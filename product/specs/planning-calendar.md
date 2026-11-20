# Calendari de planificació — spec

## Version & scope

**v0.15.0** · brief [features/planning-calendar.md](../features/planning-calendar.md) · mapa [planning-calendar](../plans/planning-calendar/map.md) · prototip [05-prototip-calendari.html](../plans/planning-calendar/assets/05-prototip-calendari.html).

**Dins:** R1–R7 del brief.

**Fora** (del [mapa](../plans/planning-calendar/map.md), Out of scope):
- vista d'equip amb una columna per persona, setmana laboral i mes;
- hora de final de jornada;
- esdeveniments sense tasca;
- una biblioteca de calendari (pla B documentat: EventCalendar).

## Decisions locked

Tiquets:
- [01 Calendaris lliures i patrons de planificació](../plans/planning-calendar/decisions/01-calendaris-lliures-i-patrons-de-planificacio.md) ([asset](../plans/planning-calendar/assets/01-calendaris-lliures-i-patrons-de-planificacio.md)): cap biblioteca lliure fa moure, redimensionar ni crear amb el teclat; Google crea amb una finestreta en deixar anar; WCAG 2.5.7 demana un sol punter sense arrossegar.
- [02 Biblioteca o graella pròpia](../plans/planning-calendar/decisions/02-biblioteca-o-graella-propia.md): graella pròpia millorada; es mantenen el teclat, el mòbil, l'ocupació i la càrrega.
- [03 Vistes i què mostra](../plans/planning-calendar/decisions/03-vistes-i-que-mostra.md): setmana i dia; sessions, venciments, línia d'ara; s'obre a l'inici de jornada.
- [04 Crear arrossegant](../plans/planning-calendar/decisions/04-crear-arrossegant.md): finestreta amb cercador; sempre bloc de tasca; avís de solapament; clic, cursor de franja i mantenir premut.
- [05 Aspecte i facilitat](../plans/planning-calendar/decisions/05-aspecte-i-facilitat.md) ([prototip](../plans/planning-calendar/assets/05-prototip-calendari.html)): colors per projecte; títol, hora i durada, projecte; 60 px per hora.

Decisions de spec, INICIALS:
- **Venciments per interval:** `GET /tasks` accepta `dueFrom` (inclòs) a més de `dueBefore` (que ja era inclòs). Canvi compatible: sense `dueFrom` respon com ara. El calendari demana les tasques obertes de la persona que vencen a la setmana (o al dia).
- **Sessions:** el `GET /time-entries` d'ara, amb `userId` i l'interval de la vista. No hi ha ruta nova.
- **La vista** (`week` · `day`) va a l'adreça (`?view=day&date=…`) i es recorda al navegador. Al mòbil, la vista de setmana continua mostrant un dia alhora amb el selector de dies.
- **Crear:** la finestreta fa `POST /planned-blocks` amb `userId` = la persona que es mira; «Crea la tasca» fa abans `POST /projects/{id}/tasks` (assignada a aquesta persona) i després el bloc. El cercador fa servir `GET /tasks?q=` (primer amb `assigneeId` = la persona, després sense), només tasques obertes.
- **Cursor de franja:** la graella és una sola parada de Tab amb un cursor de 15 minuts (`aria-activedescendant` sobre cel·les de franja amb nom «dimarts 17, 13:00»); els blocs continuen sent parades de Tab pròpies amb les seves tecles.

## User stories & flows

1. **Setmana:** capçalera amb el dia, el número (avui ressaltat) i «Planificat: 6 h»; fila «Vencen» amb fitxes (la vençuda en vermell i amb text, «+N més»); graella de 60 px per hora que s'obre a l'inici de jornada, amb les hores d'abans apagades; blocs amb títol, «09:00–11:00 · 2 h» i projecte; sessions ratllades al costat; ocupació ratllada amb vora discontínua; «!» als blocs que se solapen; línia d'ara amb l'hora.
2. **Dia:** el mateix d'un sol dia, a tota l'amplada, amb «‹ dia anterior · Avui · dia següent ›».
3. **Crear arrossegant:** prémer en una franja buida i arrossegar dibuixa un bloc provisional discontinu (trams de 15 min); en deixar anar, la finestreta «Nou bloc» al costat: quan i per a qui, avís si se solapa, cercador (Retorn desa la tasca triada), «+ Crea la tasca «…»» (tria el projecte), «Més opcions» (obre el diàleg d'ara amb l'hora posada), «Cancel·la» i «Desa». Esc ho cancel·la sense crear res.
4. **Un clic** en una franja buida obre la finestreta amb 1 h. **Mantenir premut** al tàctil i arrossegar crea; un toc obre la finestreta.
5. **Teclat:** Tab arriba a la graella; les fletxes mouen el cursor de franja (15 min / 1 dia), Maj+↓ i Maj+↑ allarguen o escurcen la selecció, Retorn obre la finestreta, Esc la tanca i torna a la franja. Després de desar, el focus va al bloc nou, que manté les tecles d'ara.

## Architecture touchpoints

- **API:** `listTasks` amb `dueFrom` (`server/contracts/routes.ts`, `server/services/tasks.ts`). La resta, rutes d'ara.
- **UI:** `app/pages/planning.vue` es parteix:
  - `PlanningGrid.vue` (graella, blocs, sessions, ocupació, línia d'ara, arrossegar i cursor de franja);
  - `PlanningDueRow.vue` (fila de venciments);
  - `QuickBlock.vue` (la finestreta de crear: cercador, crear tasca, desar);
  - `app/utils/planning-grid.ts` (càlculs purs de posició, trams i cursor, amb proves unitàries).
- `PlanTaskDialog.vue` («Més opcions») accepta l'hora i la durada que li passen.

## API

- `GET /tasks?dueFrom=YYYY-MM-DD&dueBefore=YYYY-MM-DD&assigneeId=…&status=…` → les tasques amb venciment entre `dueFrom` i `dueBefore`, tots dos inclosos, amb els permisos d'ara. Res més canvia.

## Schema

Cap canvi.

## Behaviors

Per ordre de risc:
1. **Permisos:** blocs, sessions i venciments d'una altra persona només de tasques que qui mira veu; l'àrea personal només surt al seu propietari; l'ocupació, només intervals.
2. **Crear sense perdre res:** Esc, clicar fora o un error no deixen cap bloc a mitges; si la tasca es crea però el bloc falla, la tasca existeix i un avís ho diu, i la finestreta continua oberta amb aquesta tasca triada.
3. **Venciment ≠ bloc ≠ sessió:** les sessions no s'arrosseguen ni compten a la càrrega planificada; els venciments no són blocs.
4. **Teclat d'ara intacte:** fletxes, Maj+↑↓ i `d` sobre un bloc fan el mateix que a la v0.14.0; el cursor de franja no les intercepta.
5. **Zones i canvis d'hora:** les franges i els blocs nous fan servir la zona de la instal·lació, també el dia de 23 i 25 hores.
6. **Accessibilitat:** la finestreta és un diàleg no modal amb focus inicial al cercador, Esc i retorn del focus; el cursor de franja s'anuncia; estats amb text o forma (no només color); el focus mai queda tapat per la fila de venciments enganxada.

## Build tickets

### OR-1 — Vistes i aspecte nou

- **Goal:** la setmana i el dia amb l'aspecte del prototip.
- **Scope:**
  - vista `week` · `day` a l'adreça i al navegador; navegació de dies a la vista de dia;
  - 60 px per hora, línies de mitja hora, blocs amb títol, hora i durada, i projecte (curts en una línia), «!» de solapament;
  - s'obre a l'inici de jornada (el de la persona que es mira o el de l'empresa), hores d'abans apagades;
  - línia d'ara amb l'hora (es mou cada minut);
  - extreure `PlanningGrid.vue` i `app/utils/planning-grid.ts` sense perdre arrossegar, redimensionar, teclat, mòbil, ocupació ni càrrega.
- **Deps:** cap.
- **Done means:** Planificació s'obre a l'inici de jornada amb l'aspecte del prototip, puc canviar entre setmana i dia, i tot el que feia abans (moure, redimensionar, teclat, mòbil) continua igual.
- **Checklist:** e2e de Planificació d'ara en verd; proves unitàries de `planning-grid`; 375 px sense scroll de pàgina.
- **Fet (2026-11-19).** Decisions de construcció, INICIALS:
  - `app/utils/planning-grid.ts` (pur, amb `tests/planning-grid.test.ts`): trossos de blocs per dia, intervals per
    dia (ocupació, i a l'OR-2 sessions), què mostra un bloc segons l'alçada, franja sota el punter i on s'obre la
    graella. `planning.vue` encara no es parteix en components: es farà a l'OR-3, quan hi entri la finestreta.
  - **Vista:** `?view=week|day&date=…`, també desada al navegador. El commutador «Setmana · Dia» només surt a
    escriptori: al mòbil la setmana ja mostra un dia alhora. A la vista de dia, «‹ Avui ›» passa d'un dia a l'altre
    també entre setmanes. Fa servir el mateix mecanisme que el mòbil (`--plan-cols: 1`), de manera que arrossegar
    només canvia l'hora i les fletxes ← → mouen el bloc de dia i la vista el segueix.
  - **Aspecte:** 60 px per hora (`PX = 1`), línies d'hora i de mitja hora suaus. Un bloc mostra:
    - títol i hora en una línia si és curt;
    - títol i després «09:00–11:00 · 2 h» si és mitjà;
    - també el projecte si és prou alt.

    El solapament és una «!» amb el text per a lectors de pantalla, en lloc del contorn discontinu.
  - **Inici de jornada:** el de la persona si es mira el propi calendari, i el de l'empresa si es mira el d'una altra
    persona, perquè la pàgina no sap el seu. Les hores d'abans es veuen apagades, i la graella s'obre mitja hora abans.
  - **Línia d'ara:** amb l'hora visible i «Ara són les 12:26.» per a lectors de pantalla. Es mou cada minut.
  - Comprovat al navegador:
    - **setmana a 1280 px:** blocs, ocupació i línia d'ara;
    - **dia:** quatre passos enrere des de dijous arriben al diumenge de la setmana anterior, «Avui» torna, i
      l'adreça segueix;
    - **375 px:** sense scroll horitzontal, i sense commutador.
  - Proves: `bun run test` 406/406, i l'e2e de Planificació (matriu d'axe, teclat, calendari i resiliència) 462 en
    verd, sense haver de tocar cap prova.

### OR-2 — Sessions i venciments

- **Goal:** veure el pla, el fet i el que venç junts.
- **Scope:**
  - `dueFrom` a `GET /tasks` (contracte, servei, proves);
  - franja ratllada de sessions (amb el text per a lectors de pantalla, sense arrossegar);
  - fila «Vencen» amb fitxes (obren la fitxa de tasca), la vençuda amb text, «+N més».
- **Deps:** OR-1.
- **Done means:** al calendari veig les sessions reals al costat dels blocs i a dalt de cada dia les tasques que hi vencen, només del que tinc permís de veure.
- **Checklist:** proves de servei de `dueFrom` i de visibilitat; `contracts.test`; la càrrega no canvia.
- **Fet (2026-11-19).** Decisions de construcció, INICIALS:
  - `GET /tasks?dueFrom=` (inclòs, com `dueBefore`, que ja ho era): canvi compatible i documentat al contracte.
  - **Venciments:** la pàgina demana les tasques obertes de la persona que es mira (o les pròpies) que vencen de
    dilluns a diumenge. La fila «Vencen» té, per a cada dia, fitxes que obren la fitxa de tasca (`?task=`).
    - Una fitxa vençuda (dia passat, encara oberta) té la vora i el text vermells i diu «Vençuda: …».
    - N'hi ha tres com a màxim, i «+N més» desplega la resta d'aquell dia.
    - La fila només surt si hi ha algun venciment a la setmana. Al mòbil i a la vista de dia, només el del dia que es
      veu.
  - **Sessions:** les del `GET /time-entries` d'ara (persona i setmana), en una franja ratllada de 9 px a la vora dreta
    de la columna, amb «Fet de 09:10 a 11:20: tasca.» per a lectors de pantalla. Una sessió oberta arriba fins ara. No
    s'hi pot clicar ni arrossegar, i els blocs s'han estretit 10 px per fer-li lloc.
  - La càrrega continua sumant només blocs.
  - Proves: `tests/planning-calendar.test.ts`:
    - els dos extrems inclosos;
    - sense `dueFrom` respon com abans;
    - una àrea tancada no surt a qui no hi és;
    - l'àrea personal només surt al seu propietari;
    - el format de data.

    Navegador: les franges de sessions de la setmana, venciments amb «Vençuda» i «+1 més», la fitxa que s'obre des
    d'una fitxa de venciment, i a 375 px el venciment del dia triat, sense scroll horitzontal.
  - `bun run test` 407/407; e2e de Planificació (matriu d'axe, teclat, calendari i resiliència) 462 en verd.

### OR-3 — Crear arrossegant i amb un clic

- **Goal:** crear un bloc arrossegant o amb un clic, amb la finestreta.
- **Scope:**
  - bloc provisional en arrossegar sobre una franja buida (ratolí; al tàctil, mantenir premut), trams de 15 min; menys d'un tram és un clic (1 h);
  - `QuickBlock.vue`: quan i per a qui, avís de solapament, cercador (meves primer), «Crea la tasca» amb projecte, «Més opcions», «Cancel·la», «Desa»;
  - focus al bloc creat; Esc cancel·la sense crear res.
- **Deps:** OR-1.
- **Done means:** arrossego o clico en una franja buida, trio o creo la tasca i tinc el bloc, amb l'avís si se solapa; cancel·lar no deixa res.
- **Checklist:** e2e d'arrossegar (esdeveniments de punter) i de clic; error al crear el bloc després de crear la tasca; mòbil.
- **Fet (2026-11-20).** Decisions de construcció, INICIALS:
  - **Esborrany:** prémer en una franja buida d'una columna i arrossegar dibuixa un bloc discontinu, de la franja premuda
    a la de sota el punter (en tots dos sentits), en trams de 15 min. Si el punter no surt de la franja és un clic: 1 h
    des d'aquella franja, tallada a mitjanit. Al tàctil, mantenir premut 350 ms i arrossegar dibuixa; un toc obre la
    finestreta amb 1 h; moure el dit abans desplaça la pàgina. Càlculs purs a `planning-grid.ts` (`draftRange`,
    `clickRange`, `overlapping`).
  - **`QuickBlock.vue`:** un diàleg no modal al costat de l'esborrany (a la setmana d'escriptori; a sota quan hi ha una
    sola columna: mòbil i vista de dia). Mostra quan i per a qui, i avisa abans de desar si se solapa amb un altre bloc
    de la persona o amb una franja ocupada del calendari connectat (es pot crear igualment).
    - **Cercador:** un combobox amb llista. Sense text, les tasques obertes de la persona; amb text, primer les seves i
      després la resta que coincideix, fins a 8. Mentre el servidor respon, la llista només conserva el que encara
      coincideix: Retorn no tria mai una tasca que el text ja no nomena. ↑↓ i Retorn desa la tasca triada.
    - **«+ Crea la tasca «…»»:** demana el projecte (recorda l'últim) i fa `POST /projects/{id}/tasks` assignada a la
      persona que es mira, i després el bloc. Si el bloc falla, la tasca queda creada i triada, la finestreta ho diu i
      «Desa» ho torna a provar. No s'ofereix crear una tasca que es diu exactament com una de la llista.
    - **«Més opcions»** obre el diàleg «Planifica» amb el dia, l'hora, la durada, la persona i la tasca triada
      (`PlanTaskDialog` accepta `time` i `duration`).
    - Esc, «Cancel·la» o un clic fora la tanquen sense crear res, i el focus torna a la graella. Canviar de setmana o de
      persona també la tanca. Després de desar, el focus va al bloc nou.
  - El clic a la graella ja no obre el formulari «Nou bloc» a la mitja hora. El botó «Nou bloc» de la capçalera el
    continua obrint.
  - **`planning.vue` no es parteix en components** (`PlanningGrid.vue`, `PlanningDueRow.vue`): la finestreta ja és un
    component a part i la pàgina, amb l'esborrany, fa unes 540 línies. Es reconsiderarà a l'OR-4 si el cursor de franja
    la fa créixer massa.
  - Proves: `tests/planning-grid.test.ts` (esborrany en tots dos sentits, clic d'1 h, mitjanit, solapaments que només
    es toquen). E2E `e2e/planning-create.spec.ts`, a escriptori i a 375 px:
    - arrossegar amb el ratolí, i Esc no deixa res;
    - arrossegar, cercar i Retorn: el focus queda al bloc nou;
    - un clic és 1 h;
    - crear la tasca amb el primer `POST /planned-blocks` fallat: la tasca queda triada i «Desa» crea el bloc.

    Navegador: arrossegar a 1280 px, l'avís de solapament, «Més opcions» amb l'hora posada, i a 375 px un toc que obre
    la finestreta sota l'esborrany, sense scroll horitzontal.
  - `bun run test` 409/409; `bun run test:e2e` complet 515 en verd; tipus nets.

### OR-4 — Cursor de franja

- **Goal:** crear un bloc només amb el teclat.
- **Scope:**
  - la graella com una parada de Tab amb un cursor de franja (`aria-activedescendant`), fletxes, Maj+↑↓, Retorn obre la finestreta, Esc hi torna;
  - convivència amb les tecles dels blocs; al mòbil, el cursor segueix el dia visible.
- **Deps:** OR-3.
- **Done means:** amb el teclat arribo a una franja, la allargo, creo el bloc i el focus és al bloc nou, sense que canviï res de les tecles dels blocs.
- **Checklist:** e2e amb el teclat a escriptori i a 375 px.
- **Fet (2026-11-20).** Decisions de construcció, INICIALS:
  - **El cursor és un `listbox` focusable amb una sola opció**, la franja, referida amb `aria-activedescendant`. Té
    un id nou a cada moviment perquè el lector la torni a llegir. El nom és «Dijous, 19 de novembre, 13:00–13:15»,
    amb «· hi ha …» quan hi cau algun bloc. No es dibuixen les 672 cel·les. Només es veu mentre té el focus del teclat
    (vora del focus i l'hora a dins).
  - La graella desplaçable ja no és una parada de Tab pròpia. Hi ha el cursor, i després els blocs, que mantenen les
    seves tecles. Així la graella continua sent desplaçable amb el teclat, perquè dins hi ha elements focusables.
  - **Tecles:**
    - ↑↓ mouen 15 min i tornen la selecció a 15 min.
    - Maj+↓ i Maj+↑ allarguen i escurcen, fins a mitjanit.
    - ← → canvien de dia sense canviar de setmana a l'escriptori. Al mòbil i a la vista de dia passen d'un dia a
      l'altre també entre setmanes, i el dia que es veu segueix el cursor.
    - Retorn (o Espai) obre «Nou bloc» amb la selecció.
    - Cap tecla arriba a les dreceres globals.
  - El cursor s'obre a l'inici de jornada del dia que es mostra, i segueix el dia triat al mòbil. Esc, o tancar
    «Nou bloc» d'una altra manera, torna el focus al cursor, que es queda a la franja de l'esborrany (també quan
    s'havia creat amb el ratolí).
  - `planning.vue` continua sense partir-se. El cursor hi afegeix unes 60 línies; la pàgina en fa unes 600 i es pot
    tornar a mirar en una tasca de manteniment.
  - Proves: e2e `keyboard only: slot cursor…` a `e2e/planning-create.spec.ts`, a escriptori i a 375 px:
    - Tab fins al cursor, i és visible;
    - les fletxes fins a l'hora, Maj+↓ ×3 (1 h);
    - ← → no canvien la setmana;
    - Retorn i Esc tornen a la franja;
    - Retorn, la tasca i Retorn deixen el focus al bloc nou, i ↓ el mou 15 min.

    Navegador: el cursor a 1280 px, i a 375 px dues fletxes seguides entre setmanes, sense scroll horitzontal.
  - `bun run test` 409/409; `bun run test:e2e` complet 517 en verd (axe inclòs); tipus nets.

### OR-5 — Accessibilitat

- **Goal:** que el calendari compleixi A19.
- **Scope:**
  - vistes noves a la matriu d'axe: setmana, dia, finestreta oberta (amb avís), venciments i sessions;
  - recorregut amb teclat: vista de dia, cursor de franja, crear, moure el bloc nou amb les fletxes, obrir la fitxa des d'un venciment.
- **Deps:** OR-2, OR-4.
- **Done means:** axe no troba cap violació a les vistes noves, i tot el recorregut es pot fer només amb el teclat, amb el focus visible.
- **Checklist:** `bun run build && bun run test:e2e` en verd.
- **Fet (2026-11-20).** Decisions de construcció, INICIALS:
  - **Matriu d'axe** (escriptori i 375 px, clar i fosc):
    - `planning` (setmana) ja inclou, gràcies al seed, la fila «Vencen» amb una vençuda (quan ahir és d'aquesta
      setmana), la franja de sessions, la «!» de dos blocs que se solapen avui i la línia d'ara;
    - `planning-day`: la vista de dia;
    - `planning-quick`: «Nou bloc» obert des del cursor de franja sobre els blocs que se solapen, amb l'avís i la
      llista de tasques.
  - **El seed hi afegeix**, al dia d'avui de l'administrador: dos blocs que se solapen, una sessió que va acabar fa deu
    minuts, «Revisar l'entrega» que venç avui i «Enviar l'acta revisada» que va vèncer ahir. Les dades són
    inventades.
  - **Recorregut de teclat** (`keyboard walk…` a `e2e/planning-create.spec.ts`), a escriptori i a 375 px, comprovant
    que el focus es veu a cada pas:
    - «Dia» (només a escriptori: al mòbil la setmana ja és un dia);
    - Tab fins al cursor, les fletxes fins a l'hora i Retorn;
    - cercar i Retorn;
    - ↓ i Maj+↓ sobre el bloc nou;
    - Maj+Tab fins al venciment d'avui i Retorn: s'obre la fitxa amb el focus al títol.
  - **Canvi de comportament:** Retorn sobre el cursor sense allargar-lo crea 1 h, com un clic. Si s'ha allargat amb
    Maj+↓, crea el que s'ha triat.
  - Mentre un bloc es desa, les tecles que s'hi premen no fan res, com abans. La prova espera que el calendari es torni
    a carregar abans de la tecla següent.
  - `bun run test` 409/409; `bun run test:e2e` complet 527 en verd (axe sense cap violació a les vistes noves); tipus nets.

### OR-6 — Docs i verificació

- **Goal:** que `docs/` ho reculli.
- **Scope:**
  - `product-spec`, `permissions`, `integrations` (`dueFrom`), `decisions`, `verification` (A04, A05, A19);
  - `deployment.md`: «Upgrading to v0.15.0»;
  - el changelog;
  - una nota «Fet» a cada OR.
- **Deps:** OR-1 a OR-5.
- **Done means:** `docs/` descriu el comportament real de la v0.15.0 i la verificació cita proves que s'han executat.
- **Checklist:**
  - proves, tipus i e2e en verd;
  - el recompte de camins de l'OpenAPI coincideix amb el codi (226, sense rutes noves).
- **Fet (2026-11-20).** `docs/` recull la v0.15.0:
  - `product-spec.md` (Planificació: calendari, sessions i venciments, crear);
  - `permissions.md` («Calendari de planificació (v0.15.0)»);
  - `integrations.md` (`dueFrom`);
  - `decisions.md` (taula del mapa);
  - `verification.md` (secció v0.15.0; A04, A05 i A19);
  - `deployment.md` («Upgrading to v0.15.0»: res manual).

  L'OpenAPI té 226 camins, recomptats des dels contractes. Res del codi no ha canviat des de l'OR-5. Proves 409/409,
  tipus nets, i l'e2e complet de l'OR-5 (527 en verd) continua sent vigent.
