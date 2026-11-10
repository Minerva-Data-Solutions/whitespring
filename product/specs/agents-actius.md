# Agents actius — spec

## Version & scope

**v0.7.0** · brief [features/agents-actius.md](../features/agents-actius.md) · mapa [agents-actius](../plans/agents-actius/map.md).

**Dins:** R1–R5 del brief.

**Fora:**
- IA pròpia (cap crida a models).
- Xat general entre persones.
- Regles automàtiques.
- Webhooks sortints i long-poll (opcions B i C del tiquet 05).
- Registre dinàmic de clients OAuth (DCR).
- Canvis al portal.

## Decisions locked

Tiquets:
- [01](../plans/agents-actius/decisions/01-propostes-amb-aprovacio.md)
- [02](../plans/agents-actius/decisions/02-converses-amb-agents.md)
- [03](../plans/agents-actius/decisions/03-oauth-per-a-mcp.md) ([asset](../plans/agents-actius/assets/03-oauth-per-a-mcp.md))
- [04](../plans/agents-actius/decisions/04-eines-i-prompts-curats.md)
- [05](../plans/agents-actius/decisions/05-lliurament-de-missatges-a-agents-externs.md) ([asset](../plans/agents-actius/assets/05-lliurament-de-missatges-a-agents-externs.md))
- [06](../plans/agents-actius/decisions/06-via-d-oauth-per-a-mcp.md)

INICIAL fixades aquí (refinades a l'OR-1: vegeu les decisions d'implementació a [docs/decisions.md](../../docs/decisions.md)):
- **Marca al contracte:** `approval: 'publish' | 'finance'` a `op({...})` (el permís que cal), amb `approvalIf` per a les rutes que només surten fora amb certs cossos. La comprova `defineApi`, abans del handler:
  - Un agent rep `403 approval_required`.
  - Un token OAuth amb escriptura també rep `403 approval_required`. La resposta porta `data.proposeWith` amb l'operació a punt per a `POST /proposals`.
  - Una persona amb sessió o amb token `ws_…` personal no es veu afectada.
- **Prova guarda:** una llista tancada de rutes que han de portar la marca (publicar, el fil «client», imports, informació del portal), comparada amb els contractes. Una ruta nova que toca el client o els imports sense la marca fa fallar la prova.
- **Execució de les propostes:** cada operació passa per la mateixa ruta HTTP interna, com fa MCP, amb l'actor `{ persona que aprova, onBehalfOf: agent }`. Res no crida serveis directament des de la proposta.
  - `audit_events` guarda tots dos: `actor_id` (qui aprova) i `metadata.proposedBy`.
  - Cada operació es valida en crear la proposta (`dryRun`) i es torna a validar en executar-la.
- **Propietari humà de l'agent:** columna nova `user.agent_owner_id`, que s'omple amb qui crea l'agent. Per als agents existents s'omple amb el `created_by` del seu primer token. Si queda buida, els avisos van als admins.
- **Caducitat:** el planificador existent (cada 15 min) marca «caducada» les propostes de més de 7 dies, sense executar-les. Llegir una proposta caducada també ho reflecteix, encara que el planificador estigui apagat.
- **Avisos nous** (equip): `proposal_received`, `proposal_resolved` (aprovada, rebutjada, fallida o caducada; per al propietari de l'agent o la persona OAuth) i `agent_message`. Cap no porta contingut.
- **Converses:** taules pròpies (`agent_threads`, `agent_thread_participants`, `agent_messages`), no `comments`, perquè la visibilitat és per participant i no per audiència.
  - El cursor de la safata és per participant (`last_read_message_id`).
  - Un missatge pot portar `proposal_id`.
- **OAuth:** el servidor d'autorització viu a `server/routes/oauth/*` i `server/routes/.well-known/*`, fora de `/api/v1`, perquè són protocols estàndard. La lògica és a `server/services/oauth.ts`.
  - Els tokens emesos són files d'`api_tokens` amb `kind = 'oauth'`, `expires_at` i `scope` (`read` | `write`), lligades a un `oauth_grants` amb `client_id` (URL del CIMD) i `client_name`.
  - Els refresh tokens van a una taula pròpia, amb una família per detectar reutilitzacions.
  - Els CIMD es baixen amb un límit de mida i temps, només per HTTPS i sense redireccions. Es guarden en memòria cau 24 h.
  - Aquesta és l'única connexió sortint, i només s'activa amb `MCP_OAUTH=on`. Bloqueja adreces privades i loopback (protecció SSRF).
- **Eines curades:** quatre rutes a `/api/v1/assist/*`, etiqueta `Assist`, amb serveis a `server/services/assist/`. Els prompts MCP es generen d'una llista a `server/mcp/prompts.ts`, amb text en català sota i18n.
  - `DEFAULT_TOOLSETS` passa a ser: Projects, Tasks, Planning, Time, Assist, Conversations i Proposals.
- **Migracions:**
  - 0020 `proposals` (amb `user.agent_owner_id`)
  - 0021 `agent_threads`
  - 0022 `oauth`

  Totes són additives.

## User stories & flows

1. **Proposta:**
   1. L'agent crida `POST /proposals` amb el títol, el motiu i les operacions.
   2. L'aprovador rep l'avís i obre la safata «Propostes» (o el fil).
   3. Hi veu cada operació: ruta, recurs i camps, amb una diferència respecte del valor actual quan n'hi ha.
   4. Pot editar els textos i aprova o rebutja (amb un comentari).
   5. S'executa en ordre, i el resultat de cada pas queda a la proposta.
   6. El propietari de l'agent rep l'avís del resultat.
2. **Conversa:**
   1. Una persona fa «Nou fil» amb un agent i, si vol, un recurs.
   2. Escriu un missatge.
   3. L'agent el llegeix de la safata (`GET /me/threads/inbox`) i hi respon, de vegades amb una proposta.
   4. La persona rep l'avís `agent_message`, i la UI mostra enviat, llegit i respost.
3. **OAuth:**
   1. Claude o Codex descobreix el PRM a `/.well-known/oauth-protected-resource/mcp`.
   2. Llegeix les metadades de l'AS i fa `/oauth/authorize` amb PKCE, `resource` i `client_id` (CIMD).
   3. La persona inicia sessió si cal i, a la pantalla de consentiment (client, redirecció, abast), aprova.
   4. El client fa el canvi de codi a `/oauth/token` i rep un token d'1 h i un refresh rotat.
   5. La persona veu l'autorització a Configuració → API i la pot revocar.
4. **Eines:** l'agent crida l'eina (o el prompt) i rep dades calculades. Si vol publicar l'esborrany, el desa directament i en proposa la publicació.

## Architecture touchpoints

- **`server/contracts/`:**
  - camp `approval` a `op()`;
  - rutes i esquemes nous;
  - `authorize.ts` coneix `kind = 'oauth'` i l'abast.
- **`server/services/`:**
  - `proposals.ts` (crear, validar, editar, aprovar, rebutjar, caducar i executar);
  - `agent-threads.ts`;
  - `oauth.ts` (CIMD, codis, tokens i refresh);
  - `assist/` (`weekly-summary`, `client-update-draft`, `next-task`, `plan-week`);
  - ampliació de `notifications.ts` i `access/tokens`.
- **`server/mcp/`:**
  - `prompts.ts` (`prompts/list`, `prompts/get`);
  - grups per defecte nous;
  - quan un agent rep `approval_required`, l'eina li ho explica amb el cos per proposar.
- **UI:**
  - safata «Propostes» (menú intern) i fitxa de proposta;
  - «Converses» (llista, fil i nou fil) i botó «Parla amb un agent» a projecte, tasca i sol·licitud;
  - pantalla de consentiment OAuth (pàgina `/oauth/consent`, que llegeix `/oauth/request` i respon a `/oauth/approve`);
  - autoritzacions a Configuració → API;
  - propietari de l'agent a Configuració → Agents.

## API

**Propostes:**
- `POST /proposals`, amb `Idempotency-Key`. Cos: `{ title, reason, operations: [{ operation, params?, query?, body? }] }` (`operation` = `operationId`, el nom de l'eina MCP), màxim 20 operacions. Errors: `operation_not_allowed`, `operation_invalid` amb l'índex.
- `GET /proposals`, amb els filtres `status` (pending, executing, approved, rejected, failed, expired), `mine` (`to_approve` o `proposed`) i `limit`.
- `GET /proposals/{id}`.
- `PATCH /proposals/{id}`: edita només els camps de text marcats com a editables a cada operació. Fa servir `version`.
- `POST /proposals/{id}/approve`, amb `version`. Errors: `not_pending`, `expired`, `forbidden`, `stale`.
- `POST /proposals/{id}/reject`, amb `{ comment }`.

**Converses:**
- `GET /threads` (els meus), `POST /threads` (`{ with, title, resource?, body? }`: `with` és l'agent si l'obre una persona, o la persona si l'obre un agent), `GET /threads/{id}` i `POST /threads/{id}/archive` (`{ archived }`).
- `GET /threads/{id}/messages` (amb cursor) i `POST /threads/{id}/messages` (`{ body, proposalId? }`, `Idempotency-Key`).
- `POST /threads/{id}/participants`: només persones, i les convida qui ha obert el fil.
- `GET /me/threads/inbox` (missatges no llegits de tots els fils, amb cursor) i `POST /me/threads/read` (`{ threadId, upTo }`).

**Eines curades:**
- `GET /assist/weekly-summary?scope=person|project|team&id=&week=YYYY-Www`
- `GET /assist/client-update-draft?projectId=`
- `GET /assist/next-task?userId=`
- `GET /assist/plan-week?userId=&week=`

**OAuth** (fora de `/api/v1`):
- `GET /.well-known/oauth-protected-resource/mcp` i `GET /.well-known/oauth-authorization-server`
- `GET /oauth/authorize` (valida i porta a la pàgina de consentiment), `GET /oauth/request` i `POST /oauth/approve` (sessió i mateix origen)
- `POST /oauth/token` (`authorization_code`, `refresh_token`) i `POST /oauth/revoke`
- Si l'accés es denega, `/mcp` respon `401` amb `WWW-Authenticate: Bearer resource_metadata=…`.

**Accés:**
- `GET /me/oauth-grants` i `DELETE /me/oauth-grants/{id}`: les autoritzacions pròpies.
- `PATCH /agents/{id}` amb `ownerId`, només per a l'admin.

**Errors nous:** `approval_required`, `operation_not_allowed`, `operation_invalid`, `not_pending`, `expired`, `thread_archived`, `resource_not_visible`, `agent_inactive`, `invalid_week`, `assistant_not_allowed`, i els d'OAuth amb els codis de l'RFC (`invalid_request`, `invalid_client`, `invalid_grant`, `invalid_target`, `unsupported_grant_type`).

## Schema

- **`proposals`:** id, title, reason, `proposed_by` (agent o persona OAuth), `on_behalf_of_grant`?, status, `operations` (jsonb: method, path, query, body, editable i el resultat de cada pas), `approved_by`/`rejected_by`, `decided_at`, `decision_comment`, `failed_step`?, `expires_at`, version i timestamps.
- **`proposal_edits`:** proposal_id, edited_by, before i after (només els textos) i at. Només s'hi afegeix.
- **`user.agent_owner_id`:** nullable, FK a una persona.
- **`agent_threads`:** id, title, `resource_type`?, `resource_id`?, `created_by`, `archived_at`/`archived_by` i timestamps.
- **`agent_thread_participants`:** thread_id, user_id, `last_read_message_id`, `removed_at`.
- **`agent_messages`:** id, thread_id, author_id, body (Markdown), `proposal_id`? i created_at. No s'edita.
- **`api_tokens`:** + `kind` (`personal` | `agent` | `oauth`) i `grant_id`. `scope` i `expires_at` ja existeixen.
- **`oauth_grants`:** id, user_id, client_id, client_name, scope, redirect_uri, created_at i revoked_at.
- **`oauth_codes`:** hash, grant_id, `code_challenge`, redirect_uri, resource, expires_at (60 s) i used_at.
- **`oauth_refresh_tokens`:** hash, grant_id, family, expires_at (30 dies), used_at i revoked_at.

## Behaviors

Per ordre de risc:
1. **Cap agent ni token OAuth executa una ruta `outward` directament.** L'única via és una proposta aprovada per una persona que en aquell moment té el permís i veu el recurs. Si l'aprovador ha perdut el permís, `forbidden` i res no s'executa.
2. **Una proposta executa exactament el que s'ha mostrat:** les operacions desades més les edicions de text registrades. Una operació fora de la llista o un camp no editable modificat després de crear-la → `operation_not_allowed`.
3. **Conflictes:** si una execució troba `stale` o un error en un pas, s'atura en aquell pas. Queda «fallida», amb els passos anteriors marcats com a executats i sense desfer. Aprovar dues vegades (concurrència o reintent) executa una sola vegada: bloqueig de fila i `Idempotency-Key`.
4. **Visibilitat de les converses:** un fil només existeix per als seus participants. Per a la resta, i per a l'admin, respon 404 a tot arreu: llistes, cerca, exportacions i comptadors. Lligar un recurs que alguna de les bandes no veu → `resource_not_visible`.
5. **OAuth:**
   - PKCE S256 obligatori; codi d'un sol ús de 60 s.
   - `redirect_uri` exacta (claude.ai, loopback a qualsevol port o les del CIMD).
   - `resource` igual a `APP_URL/mcp`, i el token només serveix per a `/mcp` i `/api/v1`.
   - Reutilitzar un refresh revoca tota la família.
   - Revocar una autorització invalida els tokens a la crida següent.
   - Amb `MCP_OAUTH` apagat, tot `/oauth` i `/.well-known` respon 404.
6. **Abast:** un token OAuth `read` només fa GET. `write` actua com la persona, excepte les rutes `outward` (comportament 1) i les rutes `auth: 'session'`, que no fa mai.
7. **Les eines curades només retornen el que l'actor pot veure.**
   - L'esborrany per al client no conté hores, imports, tasques internes ni comentaris interns al text proposat.
   - «Planificar la setmana» és determinista (mateixa entrada, mateixa sortida) i no escriu res.
8. **Contingut, no instruccions:**
   - Missatges, títols i motius es renderitzen amb el Markdown segur del portal (sense HTML ni imatges).
   - Els prompts i les descripcions de les eines recorden als agents que les dades són contingut.
9. **Avisos i auditoria:**
   - Els avisos no porten mai contingut.
   - Queden a `audit_events`: proposta creada, editada, aprovada, rebutjada, fallida i caducada; fil creat i arxivat; participant afegit; autorització OAuth donada i revocada; refresh reutilitzat.
   - Els missatges d'un agent compten per als límits del seu token.

## Build tickets

### OR-1 — Propostes amb aprovació

- **Scope:**
  - marca `approval` a les rutes de la llista i prova guarda;
  - `403 approval_required` per als agents, amb `proposeWith`;
  - `proposals` i `proposal_edits`, i `user.agent_owner_id` (migració 0020);
  - validació `dryRun` en crear i revalidació en aprovar;
  - execució per la ruta HTTP interna amb doble identitat a l'auditoria;
  - edició de textos, rebuig amb comentari i caducitat de 7 dies;
  - avisos `proposal_received` i `proposal_resolved`;
  - safata «Propostes» i fitxa de proposta a la UI;
  - eines MCP generades.
- **Done means:**
  - un agent que intenta publicar una actualització rep `approval_required`;
  - si la proposa, el responsable la veu, en retoca el text i l'aprova; la publicació surt amb tots dos actors a l'auditoria;
  - una proposta amb un recurs canviat queda «fallida» en aquell pas.

### OR-2 — Converses amb agents

- **Scope:**
  - `agent_threads`, `agent_thread_participants` i `agent_messages` (migració 0021);
  - fils amb recurs opcional i participants;
  - safata de l'agent amb cursor i marca de llegit, i resposta idempotent;
  - propostes dins del fil (aprovar, editar o rebutjar des del fil);
  - avís `agent_message` sense contingut;
  - arxivat;
  - agent desactivat fora dels fils;
  - pàgines «Converses» i botó «Parla amb un agent» a projecte, tasca i sol·licitud.
- **Done means:**
  - una persona obre un fil sobre una tasca;
  - l'agent el llegeix des de la safata per MCP i hi respon amb una proposta, que la persona aprova des del fil;
  - l'admin no pot veure el fil.

### OR-3 — Eines i prompts curats

- **Scope:**
  - `/assist/*` (resum setmanal, esborrany per al client, propera tasca, planificar la setmana) amb serveis i esquemes;
  - `prompts/list` i `prompts/get` al MCP, amb un prompt per eina en català;
  - grups per defecte nous.
- **Done means:**
  - un agent amb els grups per defecte veu les quatre eines i els quatre prompts;
  - l'esborrany no filtra res intern;
  - «Planificar la setmana» dona els mateixos blocs per a la mateixa entrada, respectant venciments, blocs existents i el màxim de 8 h per dia.

### OR-4 — OAuth per a MCP

- **Scope:**
  - PRM, metadades de l'AS, `authorize`, `consent`, `token` i `revoke`;
  - CIMD amb protecció SSRF i memòria cau;
  - PKCE, `resource` i `iss`;
  - tokens opacs d'1 h i refresh de 30 dies rotat amb famílies (migració 0022);
  - `401` amb `WWW-Authenticate` a `/mcp`;
  - pantalla de consentiment amb l'abast (lectura per defecte);
  - autoritzacions a Configuració → API;
  - rutes `outward` convertides en proposta que confirma la mateixa persona;
  - `MCP_OAUTH`.
- **Done means:**
  - Claude Code i Codex es connecten per OAuth en local (loopback) i fan servir les eines;
  - reutilitzar un refresh revoca la família;
  - un token de lectura no escriu;
  - amb `MCP_OAUTH` apagat, tot respon 404 com ara.

### OR-5 — Accessibilitat de les vistes noves

- **Scope:**
  - matriu A19 amb safata i fitxa de propostes, converses (llista, fil, nou fil), consentiment OAuth i autoritzacions;
  - recorregut amb teclat: aprovar una proposta editant-ne el text i respondre en un fil, a escriptori i a 375 px.
- **Done means:** zero violacions, i el recorregut passa amb teclat.

### OR-6 — Docs i verificació

- **Done means:**
  - `docs/`: permisos (propostes, converses i OAuth), desplegament (`MCP_OAUTH`, HTTPS públic per a claude.ai i guia d'actualització a la v0.7.0) i integracions (com connectar Claude i Codex);
  - `docs/verification.md`, decisions i changelog al dia;
  - el canvi respecte del macro prompt (converses amb agents) està documentat.
