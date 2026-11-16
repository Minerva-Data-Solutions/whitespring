# Changelog — v0.9.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-16).

## [0.9.0] — 2026-11-16

### Added

- Revisió d'UI/UX (publicada amb aquesta versió; detall a `product/plans/ui-ux/` i a `docs/verification.md`): tema «brutalisme suau» amb la paleta Minerva afinada, menú que mostra el que espera (sol·licituds, propostes i converses per decidir, comptades pel servidor) i rail d'icones, Configuració per seccions amb adreça pròpia, formularis d'un en un, errors de càrrega explicats i reintentables, diàleg de confirmació propi (cap `confirm()` del navegador), dates i imports en format humà.

- Automatitzacions: regles «quan passa X, fes Y» sobre tasques, portal, venciments, hores i programacions, amb accions de tasques, avisos, missatges a agents i webhooks signats ([brief](../features/automatitzacions.md)).
- Regles sobre tasques (OR-1): pestanya «Automatitzacions» al projecte (responsable i admin) i a Configuració (regles de tota la instal·lació, admin). Editor guiat amb plantilles; disparadors «es crea una tasca», «canvia d'estat» i «canvia de responsable»; condicions «és un de / no és cap de»; accions «avisa», «crea una tasca» i «canvia la tasca» amb marcadors com `{data.title}`. La regla neix desactivada, es prova en sec i té registre. Actua com qui la crea, amb els permisos revisats a cada execució; el que fa no dispara cap altra regla. API: `/api/v1/automations…` (10 rutes). Migració 0025.
- Portal i agents com a disparadors (OR-2): «el client aprova una versió o hi demana canvis», «arriba una sol·licitud nova», «una sol·licitud canvia d'estat», «el client puja un fitxer», «el client escriu un comentari» i «es resol una proposta d'un agent». Cap esdeveniment porta el text del client, comentaris ni noms de fitxer. Acció nova «escriu a un agent»: obre una conversa amb l'agent sobre la sol·licitud o el projecte (o escriu en una conversa teva), amb els valors escapats perquè no puguin afegir format ni enllaços. Plantilles noves: tasca de revisió quan el client demana canvis, avís de sol·licitud nova i passar-la a un agent.
- Regles programades, venciments i llindar d'hores (OR-3): «cada dia, setmana o mes» a una hora (en el fus de la instal·lació; dia 31 = últim dia del mes; si el servidor estava aturat, una sola execució en tornar si fa menys de 24 h); «una tasca està a punt de vèncer» (0–14 dies, revisat cada dia a les 08:00) i «ha vençut» (l'endemà), un cop per tasca i data; «un projecte arriba a un % de les hores» (1–200 %, sobre el pressupost en hores vigent, un cop per revisió; sense pressupost en hores, mai). Plantilles: venciments de demà, projecte al 80 % i resum setmanal amb un agent.
- Aturades, límits i retenció (OR-4): una regla es pausa sola si qui la va crear ja no pot (desactivat, ja no és responsable o ja no veu el projecte), si falla 10 cops seguits o si s'executa més de 100 cops en una hora (la sobrant queda «limitada»). El creador i els administradors que la veuen reben l'avís «S'ha aturat la regla» amb el motiu, i cal reactivar-la a mà; en fer-ho no s'executa res del que va passar mentre era aturada. El registre de cada regla es guarda 90 dies.
- Webhooks signats (OR-5): Configuració → Webhooks (administració) per donar d'alta destinacions https (n8n, Zapier, Make o un servidor propi), amb capçalera secreta opcional. Cada missatge va signat amb Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature`); el secret `whsec_` es mostra un sol cop i es pot rodar (l'antic signa 7 dies més). Acció nova «envia un webhook» a les regles. Reintents durant uns 3 dies (fins a 10 intents); una destinació que respon 410 o falla 3 dies seguits es desactiva i s'avisa l'administració. «Envia una prova» i registre d'enviaments. Cal la clau `ENCRYPTION_KEY` (o la del calendari); sense, els webhooks estan apagats i Integracions ho diu. Migració 0026.
- Agents i MCP (OR-6): els agents llegeixen les regles dels projectes on treballen, el seu registre i la prova en sec (grup d'eines MCP `Automations`, que cal activar). Per crear, editar o activar una regla en fan una proposta; l'aprova qui la podria crear (l'administració, o el responsable del projecte), en passa a ser el creador i la regla neix desactivada. La proposta mostra la regla en paraules abans d'aprovar-la.
- Accessibilitat (OR-7): les vistes noves (regles, editor, prova, registre, webhooks, proposta de regla) passen la matriu A19 a escriptori i a 375 px, en clar i en fosc, i hi ha un recorregut només amb teclat per crear, provar i activar una regla i per donar d'alta un webhook.
- Docs (OR-8): guia de desplegament amb `ENCRYPTION_KEY` i la verificació dels webhooks a n8n, Zapier i Make; especificació, model de dades, permisos, integracions i criteris d'acceptació al dia.

### Fixed

- Proves que fallaven de tant en tant: l'ordre dels participants d'una conversa (dos inserits al mateix instant) i la cua de webhooks amb el rellotge de PostgreSQL uns mil·lisegons avançat.

### Notes

- Migracions 0025 (regles, esdeveniments, execucions, marques) i 0026 (destinacions i enviaments de webhooks), no destructives. Cap dependència nova.
- `e2e`: `E2E_DB_NAME` i `E2E_PORT` per executar la suite al costat d'una altra còpia.
- Proves: `bun run test` 324/324 i `bun run test:e2e` 330 en verd (4 omeses a propòsit per mida de pantalla), tipus nets, sobre la versió fusionada amb el redisseny.
