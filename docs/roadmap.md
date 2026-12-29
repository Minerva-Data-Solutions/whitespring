# Full de ruta

Què s'ha publicat, què ve ara i què queda per més endavant. El comportament vigent és a [product-spec.md](product-spec.md); les decisions, a [decisions.md](decisions.md). Res d'aquesta pàgina és una promesa de data.

## Publicat

| Versió | Data | Tema |
|---|---|---|
| v0.1.0 | 2026-11-09 | Nucli intern en ús diari: projectes, tasques, planificació, temporitzador, ICS, Dokploy i còpies |
| v0.2.0 | 2026-11-09 | Accés per API i agents: tokens, comptes de servei, OpenAPI |
| v0.3.0 | 2026-11-09 | Economia operativa i portal de client; criteris A01–A20 |
| v0.4.0 | 2026-11-10 | Agents i MCP: servidor MCP, límits per token, esquemes de resposta |
| v0.5.0 | 2026-11-10 | Ús diari i pilot: correu, avisos, ⌘K, projectes per hores, importador CSV, accessibilitat automatitzada |
| v0.5.1 | 2026-11-10 | Contrast del color de marca |
| v0.6.0 | 2026-11-10 | Portal de client: aprovació de versions, sol·licituds, pujades del client, antivirus opcional |
| v0.7.0 | 2026-11-10 | Agents actius: propostes amb aprovació, converses, OAuth per a MCP, eines curades |
| v0.8.0 | 2026-11-11 | Calendari real: Google i iCloud/CalDAV, ocupació, publicació de blocs i sincronització en dos sentits |
| v0.8.1 | 2026-11-11 | Disseny neobrutalista, navegació amb icones i nova pàgina Avui |
| v0.8.2 | 2026-11-16 | Connexions sortints protegides contra DNS rebinding |
| v0.9.0 | 2026-11-16 | Automatitzacions (regles, programades, webhooks signats, propostes d'agents) i revisió d'UI/UX |
| v0.10.0 | 2026-11-17 | Clients i pipeline: kanban per etapa, seguiment, propers passos amb avís i projectes plantejats |
| v0.11.0 | 2026-11-17 | Llista ràpida a Avui (arrossegament, repeticions, convertir en tasca) i objectius setmanals o mensuals amb resum |
| v0.12.0 | 2026-11-18 | Editor de blocs a les descripcions de tasques i projectes, fitxa de tasca amb URL i «Demana a un agent» amb suggeriments revisables |
| v0.13.0 | 2026-11-18 | Tauler de tasques per estat al projecte i a Tasques: moure arrossegant o amb «Mou…», minimapa i pestanyes al mòbil |
| v0.14.0 | 2026-11-19 | Afegir temps fet repartit per dies, amb l'hora proposada al primer forat, vista prèvia i desament de tot o res; inici de jornada |
| v0.15.0 | 2026-11-20 | Calendari de planificació: setmana i dia amb l'aspecte nou, sessions i venciments, i crear blocs arrossegant, amb un clic o amb el teclat |
| v0.16.0 | 2026-11-23 | Canviar l'àrea d'un projecte des de la fitxa amb «Mou a una altra àrea…», amb un resum del servidor abans de confirmar; el mateix per API i agents, auditat |
| v0.17.0 | 2026-11-23 | Tancament del mes a Economia: què s'ha de facturar per client, tancar-ho perquè no canviï, marcar-ho enviat i exportar-ho en CSV, sense emetre factures |
| v0.18.0 | 2026-11-23 | Bosses d'hores: hores mensuals per una quota, sobrants un mes, hores de més al preu per hora, avisos al 80 i al 100 %, i tot sol al tancament del mes |
| v0.19.0 | 2026-11-24 | Previsió de capacitat: jornada, festius i absències, i una vista «Capacitat» a Planificació amb les hores disponibles contra les compromeses per persona i setmana |
| v0.49.0 | pendent de publicar | [Coses ben fetes](../product/v0.49.0/changelog.md): cartes entre persones i de projecte que pengen de l'arbre, notes privades xifrades al navegador, i una carta al dia a Avui |
| v0.48.0 | 2026-12-24 | [El portal de client, refet](../product/v0.48.0/changelog.md): el client veu què li toca i com va; l'equip ho prepara i ho publica des d'una sola pestanya |
| v0.39.0 | 2026-12-13 | [Factures recurrents](../product/v0.39.0/changelog.md) per contracte, extres revisables, autorització de l’emissió i el correu, avisos a persones i agents |
| v0.38.0 | 2026-12-12 | Redisseny visual: preus per hora heretats, risc i «Seguiment» al projecte, «Línia de temps» i «Equip», Avui en dues columnes, avisos amb ✓ i lliscant, i Clients amb Kanban, propers passos i fitxa |
| v0.37.0 | 2026-12-12 | De l'oferta al projecte: plantilles de servei amb fases, tasques encadenades i pla de cobrament; «Prepara el projecte» en guanyar una oferta; cadena viva al projecte amb reprogramar i cobraments a punt per facturar |
| v0.36.5 | 2026-12-11 | Menú lateral «Fitxa de pàgina»: la pàgina actual és una fitxa del color de la pàgina amb vora de tinta i ombra recta, també a la barra del mòbil |
| v0.36.4 | 2026-12-10 | Factures amb qualsevol data: emetre ja no exigeix una data igual o posterior a l'última de la sèrie; la numeració segueix consecutiva en l'ordre d'emissió |
| v0.36.3 | 2026-12-09 | Avisos al mòbil: la campana s'obre a l'iPhone i a Safari (no depèn del focus), «Recents / No llegits primer» i «Avisos» al menú «Més» |
| v0.36.2 | 2026-12-09 | Seguiment de colors v2: incidències en carmí, selector de persona i vel sense franja al mòbil, «Enganxa una llista» fins a 500 tasques i una guarda que para un canvi que buidi un document |
| v0.36.1 | 2026-12-08 | Colors i moviment: el flux de color de tota l'app ordenat a partir de Dracula i un moviment subtil, revisats fins al 9/10 en harmonia, tranquil·litat i facilitat visual |
| v0.36.0 | 2026-12-08 | Tasques i Projectes revisats fins al 9/10 en UI i en UX: llista i tauler de tasques, tasques del projecte, fitxa de tasca i Projectes; `GET /tasks/page` i cerca per paraules |
| v0.35.0 | 2026-12-08 | Inici de comptabilitat d'un cop d'ull: per cobrar i per pagar amb vençut per dies de retard, i un flux de caixa amb entrades amunt, sortides avall i la variació de caixa al mateix eix |
| v0.34.0 | 2026-12-07 | Temes: sis predeterminats (Dracula, Nord, Solarized i els de Whitespring), tema per persona i per defecte de la instal·lació, temes propis amb editor, vista prèvia, contrast comprovat al servidor i JSON (propi i DaisyUI 5); tot per API i MCP |
| v0.33.2 | 2026-12-07 | Marca nova de Whitespring, «Biaix»: la W plegada al menú, l'entrada, el portal i la landing, i com a icona per defecte de l'app instal·lable i `/favicon.ico` |
| v0.33.1 | 2026-12-07 | La pàgina de dreceres a l'app (`/shortcuts`, del mateix registre que `?`); a Avui, «Necessita atenció» com a botó amb comptador i la llista ràpida al costat d'«Ara», desplaçable |
| v0.30.0 | 2026-12-07 | Salut dels projectes: vuit senyals amb regles explícites, Cartera a Projectes, targeta al Resum amb reconeixements, projectes en risc a Avui, avís al responsable i activador `project.health_worsened`; llindars a Configuració i tot per API i MCP |
| v0.33.0 | 2026-12-07 | Tot amb el teclat: lletres i ⌘K que actuen sobre la tasca, fila activa, selecció i canvis en bloc a les llistes i el tauler, J/K al full, desfer amb ⌘Z, `?` amb cerca i dreceres d'una tecla apagables; `PATCH /tasks` en bloc per a agents |
| v0.32.0 | 2026-12-07 | App de Mac: el servidor accepta l'app nativa per entrar (OAuth amb esquema privat, `/api/v1` com a recurs) i enllaça la baixada; l'app 0.1.0, a la barra de menús, al repositori públic `whitespring-mac` |
| v0.31.2 | 2026-12-07 | La landing ensenya l'Avui nou real (captures de l'app amb dades de mostra) |
| v0.31.1 | 2026-12-07 | La versió de Whitespring al peu de Configuració i a `GET /settings` (`appVersion`) |
| v0.31.0 | 2026-12-07 | Avui, el dia d'un cop d'ull: Ara, Necessita atenció, el dia en una línia del temps per moure blocs amb el teclat, el ratolí o un diàleg (amb desfer), tasques, setmana i equip; tot per API |
| v0.28.1 | 2026-12-04 | La instal·lació a la seva pròpia adreça i whitespring.app com a web del producte, amb una landing nova (nasty judge: UI 9, UX 9) |
| v0.26.0 | 2026-12-02 | Comptabilitat 1: pressupostos i factures amb número, PDF, enviament, cobraments i rectificatives; per API, MCP i assistent, només amb la marca de comptabilitat |
| v0.25.1 | 2026-12-02 | Projectes i Avui: els enllaços d'Avui obren el conjunt exacte, esborranys protegits en conflictes, focus mai tapat per les barres (nasty judge: UI 9/10) |
| v0.25.0 | 2026-12-02 | App instal·lable: s'instal·la des del navegador a l'escriptori i al mòbil amb la icona i el nom de cada instal·lació, diu «Sense connexió» i envia notificacions push opcionals a l'equip |
| v0.24.0 | 2026-12-02 | Assistent en modal i barra ràpida (⌘J); Avui i Projectes revisats |
| v0.23.2 | 2026-12-01 | Rendiment: els fitxers estàtics surten comprimits (brotli o gzip) |
| v0.23.1 | 2026-12-01 | Correcció: l'assistent amb Codex (el ChatGPT de cada persona) funciona a la imatge de producció |
| v0.23.0 | 2026-11-30 | Plantilles de projecte: desar un projecte com a plantilla, compartir-la i començar-ne de nous (també en guanyar un plantejat) amb data d'inici, persona per rol i vista prèvia |
| v0.22.0 | 2026-11-30 | L'assistent ho fa tot amb una frase i, d'una transcripció de reunió enganxada, en treu els canvis per revisar i aplicar |
| v0.21.0 | 2026-11-30 | Xat amb l'assistent: demanar coses en una frase des de qualsevol pàgina i que l'assistent les faci com la persona, amb confirmació al fil per a imports, client i accions destructives; opcional (proveïdor compatible amb OpenAI o el ChatGPT de cada persona) |

Changelogs a `product/v<versió>/changelog.md`.

## Ara

**v0.39.0** (2026-12-13) · [Factures recurrents](../product/plans/recurring-invoices/map.md)
per a serveis amb termini o indefinits. Quotes fixes amb extres revisables, emissió automàtica, avisos a persones
i agents i enviament opcional del PDF amb autorització humana per contracte. Les bosses d’hores continuen al
tancament mensual.

Publicada el 2026-12-12: **v0.38.0, redisseny visual** ([mapa](../product/plans/visual-redesign/map.md) ·
[brief](../product/features/visual-redesign.md) · [spec](../product/specs/visual-redesign.md)): preus per hora de
l'empresa i dels clients que hereten els projectes nous; risc amb quatre senyals («Avís» i «En risc») i «Ho sé…» amb nota
opcional; una pestanya «Seguiment» al projecte amb comptador, acumulat setmanal i «Canvia el pressupost»; revisor
opcional a les tasques; Projectes › «Línia de temps»; Tasques › «Equip»; Avui en dues columnes; marcar un avís com a
llegit amb ✓ o lliscant; Clients amb Kanban (proper pas a cada targeta, paginador al telèfon), llista, propers passos
per dia i una fitxa amb pestanyes, el camí d'etapes i «Desfés». Tot per API i MCP. Migració additiva 0058
([changelog](../product/v0.38.0/changelog.md)).

Publicada el 2026-12-07: la v0.30.0 ([changelog](../product/v0.30.0/changelog.md)), la salut dels projectes: cartera amb motius, reconeixements, avisos i llindars. Publicada el 2026-12-07: la v0.33.0 ([changelog](../product/v0.33.0/changelog.md)), tot amb el teclat: lletres i ⌘K que actuen sobre la tasca, llistes amb fila activa i canvis en bloc (també per API), desfer i `?`. Publicades el 2026-12-07: la v0.31.1 ([changelog](../product/v0.31.1/changelog.md)), amb la versió a Configuració, i la v0.31.0 ([changelog](../product/v0.31.0/changelog.md)), el nou Avui. Publicada el 2026-12-04: la v0.28.1 ([changelog](../product/v0.28.1/changelog.md)), amb la instal·lació de Minerva a `whitespring.minerva-ds.com` i whitespring.app com a web del producte. Publicada el 2026-12-03: la v0.28.0 ([changelog](../product/v0.28.0/changelog.md)). Publicades el 2026-12-02: la v0.27.1 ([changelog](../product/v0.27.1/changelog.md)), la v0.27.0 ([changelog](../product/v0.27.0/changelog.md)), la v0.26.0 ([changelog](../product/v0.26.0/changelog.md)), la v0.25.1 ([changelog](../product/v0.25.1/changelog.md)), la v0.24.0 ([changelog](../product/v0.24.0/changelog.md)) i la v0.25.0
([changelog](../product/v0.25.0/changelog.md)); de la v0.25.0 falten les proves en dispositius reals
([verification](verification.md)).

Publicada el 2026-12-11: **v0.36.5**, menú lateral «Fitxa de pàgina»: la pàgina on ets deixa de ser un bloc de tinta i passa a ser una fitxa del color de la pàgina, igual en clar, en fosc i a la barra del mòbil ([changelog](../product/v0.36.5/changelog.md)).

Publicada el 2026-12-10: **v0.36.4**, factures amb qualsevol data: una factura o rectificativa es pot emetre amb una data anterior a l'última de la sèrie i rep igualment el número següent ([changelog](../product/v0.36.4/changelog.md)).

Publicada el 2026-12-09: **v0.36.3**, avisos al mòbil: la campana s'obre a l'iPhone, a Safari i a l'app de Mac perquè ja no depèn del focus del botó, amb un selector «Recents / No llegits primer» i «Avisos» al menú «Més» del mòbil ([changelog](../product/v0.36.3/changelog.md)).

Publicada el 2026-12-09: **v0.36.2**, seguiment de colors v2: incidències en carmí (no el corall de la marca), selector de persona i vel sense franja al mòbil, «Enganxa una llista» fins a 500 tasques i una guarda que para un canvi que buidi un document ([changelog](../product/v0.36.2/changelog.md)).

Publicada el 2026-12-08: **v0.36.1**, colors i moviment: el flux de color de tota l'app ordenat a partir de Dracula i un moviment subtil, revisats per tres expertes fins al 9/10 en harmonia, tranquil·litat i facilitat visual ([changelog](../product/v0.36.1/changelog.md)).

Publicada el 2026-12-08: **v0.36.0**, Tasques i Projectes revisats per dos jutges externs fins al 9/10 en UI i en UX: llista i tauler de tasques, tasques del projecte, fitxa de tasca i Projectes; `GET /tasks/page` i cerca per paraules ([brief](../product/features/ui-review-tasks-projects.md) · [changelog](../product/v0.36.0/changelog.md)).

Publicada el 2026-12-07: **v0.34.0**, temes ([changelog](../product/v0.34.0/changelog.md) · [brief](../product/features/themes.md) · [spec](../product/specs/themes.md)): sis predeterminats (Automàtic, Whitespring clar i fosc, Dracula, Nord i Solarized clar), tema per persona desat al servidor i per defecte de la instal·lació, temes propis privats o compartits amb editor, vista prèvia, contrast comprovat al servidor i JSON (propi i DaisyUI 5); tot per API i MCP (grup `Themes`). Migració additiva 0054.

Publicada el 2026-12-08: **v0.35.0**, l'Inici de comptabilitat d'un cop d'ull ([changelog](../product/v0.35.0/changelog.md)): per cobrar i per pagar a dalt i un flux de caixa amb entrades amunt, sortides avall i la variació de caixa al mateix eix.

Publicada el 2026-12-07: la v0.33.2 ([changelog](../product/v0.33.2/changelog.md)), la marca nova de Whitespring, «Biaix», al menú, l'entrada, el portal i la landing, i com a icona per defecte de l'app instal·lable i `/favicon.ico`.

Publicada el 2026-12-07: la v0.33.1 ([changelog](../product/v0.33.1/changelog.md)), la pàgina de dreceres a l'app i, a Avui, «Necessita atenció» com a botó i la llista ràpida al costat d'«Ara».

Publicada el 2026-12-07: la v0.32.0 ([changelog](../product/v0.32.0/changelog.md)), l'app de Mac (`whitespring-mac` 0.1.0) i el servidor que l'accepta. Per distribuir-la signada i notaritzada (i amb actualitzacions de Sparkle) falta el compte de desenvolupador d'Apple de Minerva.

**Comptabilitat** (prioritat 1 del propietari, 2026-12-01; [mapa `accounting`](../product/plans/accounting/map.md)),
en quatre versions:

1. **v0.26.0 `accounting-invoicing`** (publicada 2026-12-02): marca de comptabilitat, dades fiscals i plantilla de
   la societat, impostos, motius de «sense impost», sèries de numeració, catàleg; pressupostos amb revisions, acceptar i
   guanyar el plantejat i pla de fites; factures amb número consecutiu, PDF amb Typst, rectificatives, cobraments i
   venciments; enviament per correu amb el PDF adjunt i enllaços signats; la factura des del tancament del mes; tot per
   API, MCP i l'assistent, amb «Proposa línies» i l'enllaç de pujada del document de la proposta
   ([brief](../product/features/accounting-invoicing.md), [spec](../product/specs/accounting-invoicing.md)).
2. **v0.27.0 `accounting-expenses`** (publicada 2026-12-02): proveïdors, categories, despeses amb justificant
   tipificat, línies d'impost, inversió del subjecte passiu, retencions i moneda original; justificants des del mòbil,
   per API i per enllaç; cost directe automàtic; despeses recurrents amb avís push; llibre de rebudes i retencions
   exportables; període tancat per societat; per API, MCP i l'assistent, les dels agents per revisar
   ([brief](../product/features/accounting-expenses.md),
   [spec](../product/specs/accounting-expenses.md)).
3. **v0.28.0 `accounting-assets`** (publicada 2026-12-03): categories d'actiu, actius des d'una
   despesa (diversos, sense passar del seu cost) o a mà, quadre d'amortització lineal i informatiu calculat en llegir
   (prorrata per dies o mes sencer), revisions cap endavant, baixa amb resultat i factura de venda, actius anteriors,
   fitxers, període tancat, inversions i amortització al resum de despeses, registre d'actius i quadre exportables
   (CSV i JSON), per API, MCP i l'assistent, directes per als agents
   ([brief](../product/features/accounting-assets.md), [spec](../product/specs/accounting-assets.md)).
4. **v0.29.0 `accounting-treasury`** (publicada 2026-12-04): Comptabilitat com a grup del menú
   (Inici, Vendes, Despeses, Configuració; els enllaços antics redirigeixen), Inici com el d'Akaunting per meritació i
   per caixa calculat al servidor (ingressos, despeses i resultat, flux de caixa, per cobrar i per pagar d'avui amb
   antiguitat, despeses per categoria, ingressos per client, saldos i últims moviments, gràfics accessibles amb Unovis,
   sense convertir monedes), comptes de tresoreria (banc, caixa, targeta) amb saldo inicial, moviments derivats dels
   cobraments i les despeses pagades més transferències i ajustos, i registres de factures emeses, de cobraments i de
   moviments (CSV i JSON), per API, MCP i l'assistent, directes per als agents
   ([brief](../product/features/accounting-treasury.md), [spec](../product/specs/accounting-treasury.md)).
5. Nòmines i tarifes de cost ([brief](../product/features/accounting-assets-payroll.md)).

**v0.30.0, salut dels projectes:** publicada el 2026-12-07 ([changelog](../product/v0.30.0/changelog.md)): Cartera a Projectes, insígnia a la llista, targeta «Salut» al
Resum amb reconeixements, projectes en risc a Avui, avís al responsable, activador `project.health_worsened`, llindars a
Configuració, i tot per API, MCP, l'assistent i el resum setmanal ([mapa `project-health`](../product/plans/project-health/map.md) ·
[brief](../product/features/project-health.md) · [spec](../product/specs/project-health.md)).

Avui, el dia d'un cop d'ull (v0.31.0, CONFIRMAT): publicada el 2026-12-07
([mapa `today-cockpit`](../product/plans/today-cockpit/map.md) · [brief](../product/features/today-cockpit.md) ·
[spec](../product/specs/today-cockpit.md)). Els gràfics fan servir Unovis, a `main` des de la v0.29.0.

## Pendent del propietari

No són feina de desenvolupament, però en depenen funcions ja publicades:

- Provar el calendari amb comptes reals de Google i iCloud i decidir si s'activa a producció.
- Decidir si s'activen OAuth per a MCP i l'antivirus a producció.
- Text legal, SMTP i obertura del portal al client pilot (amb el portal nou de la v0.48.0).
- Provar el portal nou (v0.48.0) en un iPhone real, amb Safari: les proves són en Chromium amb mides de mòbil.
- Provar amb VoiceOver el menú `/` de l'editor de blocs i la revisió d'un suggeriment (v0.12.0).
- Provar a mà l'arrossegament de targetes del tauler amb un ratolí real (v0.13.0).
- App instal·lable (v0.25.0): les proves en un iPhone i un Mac reals i la mesura dels 100 ms del service worker
  ([verification.md](verification.md)); comprovar el push en un dispositiu (és actiu a producció des del 2026-12-02); decidir
  si el push ha de sobreviure a una sessió caducada (avui s'atura als 7 dies sense obrir l'app); decidir si s'activa
  la compressió al proxy.

## Més endavant (FUTUR)

- **Apps natives i widgets** (una app companya en Swift, primer a iOS): es decideix amb ús real unes quatre setmanes
  després de la v0.25.0 ([decisió 09](../product/plans/installable-app/decisions/09-apps-natives-i-widgets-despres-de-la-pwa.md)).
- **Push per als clients del portal** ([backlog](../product/backlog.md), punt 12).
- **Desplegador** sobre l'API de Dokploy, amb especificació pròpia ([ADR-2](decisions.md#adr-2--límit-del-futur-desplegador-futur)).
- **OAuth per a aplicacions de tercers** en general (avui només per a l'MCP).
- **Importador CSV genèric**, quan una altra empresa adopti Whitespring.
- **Integracions reals** amb Minervaly i Akaunting, quan hi hagi una API verificada; mentrestant, només enllaços externs.
- **Multimoneda** dins d'un projecte i hores publicades al client: fora fins que el propietari ho demani.

## Fora del producte

Comptabilitat formal (partida doble, llibres oficials, presentació d'impostos, càlcul de nòmines; el registre de gestió entra a la v0.26.0, els actius, amb amortització lineal i informativa, a la v0.28.0 i la tresoreria, sense connexió bancària ni conciliació, a la v0.29.0), passarel·les de pagament i subscripcions de pagament, CRM complet (el lleuger entra a la v0.10.0), signatura electrònica, IA pròpia (el xat amb un assistent extern opcional entra a la v0.21.0), xat general entre persones, multiempresa, plugins i control de presència ([AGENTS.md](../AGENTS.md#fora-del-mvp-no-construir-ni-taules-buides)).
