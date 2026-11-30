# 02 · Què li falta al xat per cobrir-ho tot (recerca)

Recerca per al [tiquet 02](../decisions/02-que-li-falta-al-xat-per-cobrir-ho-tot.md). Estat del codi: v0.21.0 (`f5c3b35`).
Fonts del repo: `server/contracts/routes.ts`, `server/assistant/tools.ts`, `server/mcp/tools.ts`, `server/mcp/server.ts`,
`server/services/assistant/{loop,codex,hold}.ts`.

## Com funciona avui (llegit del codi)

- Eines = rutes de `/api/v1` que passen `toolsFor`: `auth: 'any'`, audiència `internal`, JSON (ni `produces` ni
  `multipart`), no `personOnly` per a l'assistent, no etiqueta `Assistant`, ni `openapi`/`exportData`.
- Cada torn: **nucli de 26 eines** + `loadToolset` + els grups carregats al fil (màxim **3**). El grup de la pàgina
  (`Projects`/`Clients`/`Tasks`/`Goals`) entra sol i **ocupa una de les 3 places** (`loop.ts:158`, `:200`).
- Via API: un grup carregat amb `loadToolset` ja es pot fer servir **dins el mateix torn** (les eines es recalculen a
  cada pas, `loop.ts:235`).
- Via Codex: `enabled_tools` s'escriu a `config.toml` a l'inici del torn; un grup carregat **només arriba al missatge
  següent** de la persona (`server/mcp/server.ts`, descripció de `loadToolset`).
- `approval` → targeta de proposta; `confirm: 'destructive'` → acció pendent al fil (les dues, confirmació de la persona).

## 1. Peticions típiques → rutes → abast avui

Llegenda: **N** = al nucli · **G:Tag** = només amb `loadToolset` d'aquest grup · **✗** = no arriba a l'assistent.
`fin`/`pub` = `approval` finance/publish (`?` = depèn del cos o de dades) · `conf` = `confirm` destructiu.

| # | Petició | Rutes (operationId) | Abast |
|---|---------|---------------------|-------|
| 1 | «Busca Acme / què tenim d'Acme» | `search`, `getClient` | N |
| 2 | «Hem fet una reunió amb Acme amb la Maria» | `createClientActivity` (+ `nextStep` dins el cos) | G:Pipeline |
| 3 | «Passa Acme a proposta enviada / en pausa» | `moveClientStage` (cal `version` de `getClient`) | G:Pipeline |
| 4 | «Recorda'm trucar-los dijous» | `createNextStep` (o `nextStep` de l'activitat) | G:Pipeline |
| 5 | «Planteja-li un web de 12.000 €» | `createPlannedProject` | G:Pipeline, `fin?` (amb import) |
| 6 | «Ja l'he enviada» | `sendPlannedProject` (no mou el client) | G:Pipeline |
| 7 | «L'hem guanyat» | `winPlannedProject` (+ `listAreas` N) | G:Pipeline, `fin?` (si té import) |
| 8 | «Han dit que no, per preu» | `losePlannedProject` / `moveClientStage` `lost` | G:Pipeline |
| 9 | «Com va el pipeline? Quins passos tinc?» | `getPipeline`, `listNextSteps` | G:Pipeline |
| 10 | «Fes que en Joan porti Acme» | `updateClientSales` + `listUsers` | G:Pipeline + G:Access (2 grups) |
| 11 | «Nou client Beta SL» | `createClient` | N |
| 12 | «Afegeix la Maria com a contacte d'Acme» | `createContact` / `updateContact` | G:Clients |
| 13 | «Desactiva el client Gamma» | `updateClient` | G:Clients, `conf?` |
| 14 | «Crea el projecte Web Acme amb 40 h» | `createProject` | N, `fin?` |
| 15 | «Afegeix una fita de llançament el 15/1» | `createMilestone` | G:Projects |
| 16 | «Posa la Laia al projecte» | `addProjectMember` + `listUsers` | G:Projects + G:Access, `conf` |
| 17 | «Crea aquestes 6 tasques» | `createTasksFromLines` (o 6× `createTask` N) | G:Tasks |
| 18 | «Marca la tasca X com a feta / reassigna» | `updateTask` | N |
| 19 | «Comença el temporitzador a X / canvia a Y» | `startTimer` N · `switchTimer` | N · G:Time |
| 20 | «Ahir vaig fer 2 h a Acme» | `createEntry` / `addWorkedTime` | N |
| 21 | «Corregeix / esborra l'entrada d'ahir» | `listEntries`, `updateEntry`, `deleteEntry` | G:Time, `conf` (esborrar) |
| 22 | «Què he fet avui / aquesta setmana?» | `today`, `dailyTotals` | G:Time |
| 23 | «Planifica 3 h dimarts / mou el bloc» | `createBlock` N · `updateBlock`, `copyBlock` | N · G:Planning |
| 24 | «La setmana vinent faig vacances» | `createAbsence` | G:Planning |
| 25 | «Objectiu: 3 clients nous aquest mes / +1» | `createGoal`, `countGoal`, `doneGoal` | G:Goals |
| 26 | «Tanca l'objectiu i passa'l al mes vinent» | `closeGoal`, `carryGoal` | ✗ `personOnly` |
| 27 | «Apunta: enviar factura a Acme demà» | `createQuickItem`, `completeQuickItem` | G:QuickList |
| 28 | «Quines peticions té Acme? Fes-ne tasca» | `listRequests`, `createTaskFromRequest` | G:Requests |
| 29 | «Respon a la petició del client» | `commentOnRequest`, `setRequestStatus` | G:Requests, `pub` |
| 30 | «Publica una actualització al portal» | `createUpdate`, `publishUpdate` | G:Publishing, `pub` |
| 31 | «Puja la versió 2 de l'entregable» | `addVersion` | ✗ multipart |
| 32 | «Convida la Maria al portal d'Acme» | `inviteClientUser`, `setClientAccess` | ✗ `auth: 'session'` |
| 33 | «Afegeix 300 € de llicències com a cost» | `addDirectCost` | N, `fin` |
| 34 | «Puja el pressupost a 50 h / tarifa hora» | `reviseBudget` N · `createHourlyRate`, `setBilling` | N · G:Economics, `fin` |
| 35 | «Tanca el mes de novembre» | `getMonthCloseGroup`, `closeMonthGroup` | G:Economics, `fin?` |
| 36 | «Què tinc pendent d'aprovar?» | `listProposals`, `getProposal`, `myAttention` | N |
| 37 | «Aprova la proposta de l'agent» | `approveProposal`, `rejectProposal`, `editProposal` | ✗ `personOnly` (per disseny) |
| 38 | «Escriu a l'agent X / quines converses tinc» | `postThreadMessage`, `threadInbox` | G:Conversations |
| 39 | «Exporta les hores en CSV / ICS» | `exportEntries`, `exportEntriesIcs` | ✗ `produces` |
| 40 | «Sincronitza el meu calendari» | `syncMyCalendar` | ✗ `personOnly` |

Rutes internes fora de l'abast de l'assistent (sense `Assistant`, portal ni públiques): **39** `auth: 'session'`
(administració, tokens, invitacions, accés del client, webhooks, `updateSettings`, `rotateFeed`…), **15** `personOnly`
(`requestDescription`, `accept/rejectDescriptionSuggestion`, `archiveThread`, `addThreadParticipant`,
`edit/approve/rejectProposal`, `disable/archiveAutomation`, `closeGoal`, `carryGoal`, `updateMyPreferences`,
`reopenMonthClose`, `syncMyCalendar`) i **12** de fitxer (11 `produces` + `addVersion` multipart).

## 2. Eines elegibles per grup (administrador, escriptura)

Calculat executant `toolsFor` amb un actor `{kind:'person', role:'admin', scope:'write', assistant:true}` sobre tots
els grups (script de scratchpad, no versionat). Mida = JSON de `modelTools` (≈ caràcters/4 en tokens, **aproximat**).

| Grup | Eines | | Grup | Eines |
|------|------:|-|------|------:|
| Economics | 24 | | Requests | 8 |
| Pipeline | 22 | | Publishing | 8 |
| Planning | 20 | | Deliverables | 8 |
| Projects | 15 | | Client documents | 5 |
| Goals | 13 | | Areas | 5 |
| QuickList | 11 | | Assist | 4 |
| Clients | 11 | | Notifications | 4 |
| Time | 11 | | Proposals | 3 |
| Conversations | 10 | | Settings | 3 |
| Automations | 9 | | Tasks, Exports, Access | 6, 2, 2 |
| | | | Calendar, Client access, Search, Imports | 1 cadascun |

- **Total: 208** eines (+ `loadToolset`); un membre no administrador en té ~202 (perd `createArea`, `updateArea`,
  `add/removeAreaMember`, `setClientQuota`, `listLegalEntities`).
- Nucli: 26 eines ≈ 28 k caràcters (~7 k tokens). Nucli + Pipeline = 48 (~54 k car.); nucli + Economics = 48.
  Tot el catàleg ≈ 197 k caràcters (~50 k tokens).
- Amb 3 grups grans (p. ex. Pipeline + Planning + Economics) el model veuria ~92 eines: 3–4× la recomanació d'OpenAI.

## 3. «Hem fet una reunió amb Acme i li passarem proposta…» avui

Recorregut via API (un sol missatge):

1. `search` / `getClient` (N) → id, `stage`, `version`, contactes (ids per a `contactIds`).
2. `loadToolset('Pipeline')` → +22 eines al mateix torn (via Codex: **no** fins al missatge següent; la persona ho ha
   de tornar a demanar).
3. `createClientActivity` `kind:'meeting'` + `contactIds` + `nextStep` (passos i assignat per defecte = responsable
   comercial o qui crida). Directa, sense confirmació.
4. `moveClientStage` → `talking` o `proposal_sent` (el model ha de triar; «li passarem» no és «enviada»). Directa.
5. `createPlannedProject`: sense import, directa; amb `estimatedAmount` → **proposta `finance`** (targeta al fil).
6. Quan s'enviï: `sendPlannedProject` (registra la data, **no** mou el client: cal també el pas 4).

Bloquejos i fregaments:
- **Cap ruta falta**; el bloqueig és que tot el CRM és fora del nucli (cal `loadToolset`), i a Codex costa un missatge.
- Si la reunió és des d'una pàgina de projecte o tasca, el grup de la pàgina ja ocupa 1 de les 3 places.
- Noms de persones de l'equip (`userIds`, `assigneeId`) → `listUsers` és al grup `Access`: un segon grup.
- `moveClientStage` demana `version`; si el pas 3 o 5 toca el client, pot donar `stale` (**UNVERIFIED** si l'activitat
  o el projecte plantejat incrementen la `version` del client; guanyar-lo sí que ho fa).
- Una petició composta = 4–6 crides directes + 1 targeta `finance`: no hi ha cap revisió conjunta abans d'executar
  (és el tema del tiquet 04).

## 4. Opcions per oferir-ho tot sense passar de ~25–40 eines

Fonts primàries:
- OpenAI, function calling: «Aim for fewer than 20 functions available at the start of a turn» (diu que és un
  suggeriment suau). https://developers.openai.com/api/docs/guides/function-calling
- Ídem: «Use namespaces to group related tools by domain, such as `crm`, `billing`».
- OpenAI, tool search: «Client-executed tool search gives your application full control over how tool discovery
  works»; namespaces de «fewer than 10 functions»; «only `gpt-5.4` and later models support `tool_search`» (Responses
  API; Chat Completions no s'hi esmenta → **UNVERIFIED** que hi funcioni).
  https://developers.openai.com/api/docs/guides/tools-tool-search
- Anthropic, tool search: «Claude's ability to pick the right tool degrades once you exceed 30–50 available tools»;
  «Keep your 3–5 most frequently used tools non-deferred»; permet cerca pròpia retornant `tool_reference`.
  https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool
- Límit dur de Chat Completions: 128 funcions (Azure ho documenta; error `array_above_max_length` vist a tercers).
  **UNVERIFIED** a la referència d'OpenAI. https://learn.microsoft.com/en-us/azure/ai-foundry/openai/latest
- Codex: `enabled_tools` és «Tool allow list»; la doc de MCP no fixa cap màxim d'eines.
  https://learn.chatgpt.com/docs/extend/mcp.md?surface=cli · Que Codex CLI faci tool search per defecte ho diu només un
  blog de tercers: **UNVERIFIED**.

| Opció | Com | A favor | En contra |
|-------|-----|---------|-----------|
| A. Nucli més gran | ~40 eines fixes (afegir `createClientActivity`, `moveClientStage`, `createNextStep`, `createPlannedProject`, `listUsers`, `createQuickItem`, `createGoal`, `countGoal`, `today`, `switchTimer`…) | Trivial; Codex igual; cobreix el «cada dia» | Passa de 20 (OpenAI); la resta segueix darrere `loadToolset`; ~10 k tokens fixos per torn |
| B. Grups per intenció al servidor | Abans del torn, paraules clau o un classificador barat sobre el missatge (+ pàgina) carreguen 1–2 grups | El model no ha de saber que falta; funciona a Codex (es decideix abans d'escriure `enabled_tools`) | Falsos negatius en frases ambigües; un pas més (cost/latència si és un model); grups grans (Pipeline 22, Economics 24) segueixen sent grans |
| C. Meta-eines `searchTools` / `describeTool` | El model cerca per text (nom, `summary`, tag; BM25 o embeddings locals) i rep 3–5 eines que s'afegeixen al torn | Patró que recomanen OpenAI i Anthropic; escala a 208+; granularitat d'eina, no de grup | Un salt extra per petició; a Codex les eines noves només valen al missatge següent (com ara) llevat que tool search natiu hi funcioni (**UNVERIFIED**); cal bones descripcions |
| D. Subagents per domini | Un agent «CRM», «Temps», «Economia» amb les seves eines; un coordinador delega | Cada subagent < 25 eines | Més crides de model i cost (límits mensuals), traçabilitat i confirmacions més complexes, propostes repartides; més codi |
| (Mixta) A' + C | Nucli ~30 orientat a frases típiques + `searchTools` que afegeix eines concretes al fil (substitueix `loadToolset`) | Dins els 25–40; sense límit de 3 grups | Igual que C a Codex |

Altres notes:
- La regla de confirmació no canvia amb cap opció: és per ruta (`approval`, `confirm`) i la fa complir `/api/v1`.
- Una prova de cobertura (tiquet «Not yet specified» del mapa) es pot fer sense model: per cada frase de la taula 1,
  comprovar que les seves operacions són elegibles i accessibles amb la política triada.

## 5. Recomanació

- **A' + C**: nucli de ~30 orientat a les frases d'aquesta taula (afegir com a mínim `createClientActivity`,
  `moveClientStage`, `createNextStep`, `createPlannedProject`, `listUsers`, `createQuickItem`, `today`) i substituir
  `loadToolset` per `searchTools(query)` que afegeix al fil fins a ~5 eines concretes per crida (tope total ~40),
  amb cerca local sobre `summary`/nom/tag (sense dependència externa).
- **B lleuger** per a Codex: precarregar per paraules clau i pàgina abans d'escriure `enabled_tools`, perquè allà una
  eina trobada a mig torn no serveix fins al missatge següent.
- D (subagents) queda per a més endavant: més cost i més complexitat de confirmacions sense necessitat amb 208 eines.
- Les 15 `personOnly`, les de sessió i les de fitxer queden fora per disseny; l'assistent ha de dir «això ho has de fer
  tu a la pàgina X» (cal un mapa operació → pàgina; **UNVERIFIED** si ja existeix).
