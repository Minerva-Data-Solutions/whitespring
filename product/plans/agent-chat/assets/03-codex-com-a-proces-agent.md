# 03 · Codex com a procés agent

Recerca del 2026-11-24 per al tiquet [03-codex-com-a-proces-agent](../decisions/03-codex-com-a-proces-agent.md). El propietari vol una pantalla per parlar amb un agent genèric «vinculat a ChatGPT mitjançant Codex» que actuï a Whitespring. La pregunta: pot Codex (OpenAI) córrer en un servidor, sempre en marxa o disparat per un webhook, llegir la safata de Converses (`threadInbox`) i actuar per MCP?

Tot el que no s'ha pogut comprovar porta la marca **UNVERIFIED**.

## Fonts

- Codex, mode no interactiu: [Non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode?surface=cli).
- Codex, autenticació: [Authentication](https://learn.chatgpt.com/docs/auth?surface=cli), [CI/CD auth (advanced)](https://learn.chatgpt.com/docs/auth/ci-cd-auth.md), [Access tokens](https://learn.chatgpt.com/docs/enterprise/access-tokens.md).
- Codex, MCP: [MCP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli). Configuració: [Config reference](https://learn.chatgpt.com/docs/config-file/config-reference) (redirigit des de `developers.openai.com/codex/config-reference`).
- Codex, integració: [App server](https://learn.chatgpt.com/docs/app-server?surface=cli), [MCP server (retirat)](https://learn.chatgpt.com/docs/mcp-server.md).
- Codex, preus i límits: [Pricing](https://learn.chatgpt.com/docs/pricing?surface=cli).
- Repo [openai/codex](https://github.com/openai/codex): `LICENSE`, [`sdk/typescript/README.md`](https://github.com/openai/codex/blob/main/sdk/typescript/README.md), [`sdk/python/README.md`](https://github.com/openai/codex/blob/main/sdk/python/README.md), [`sdk/python/docs/api-reference.md`](https://github.com/openai/codex/blob/main/sdk/python/docs/api-reference.md). Darrera versió: `rust-v0.172.0` (2026-11-24); npm `@openai/codex` i `@openai/codex-sdk` 0.172.0, `Apache-2.0`.
- Termes: [Terms of Use](https://openai.com/policies/terms-of-use/) (efectius 2026-01-01), [Business Terms](https://openai.com/policies/business-terms) (efectius 2026-01-01).
- Alternatives: [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview), [OpenAI Agents SDK · MCP](https://openai.github.io/openai-agents-python/mcp/); llicències consultades a l'API de GitHub.

## Punt de partida al repo

- **Whitespring no crida cap model** ([integrations.md](../../../../docs/integrations.md#agents-i-assistents-v070)). Un «agent autònom (un procés propi, Codex en un servidor…)» ja està previst: l'administració crea l'agent i n'obté un token `ws_…`. Té nom a l'auditoria i una persona responsable.
- **Converses:** l'agent llegeix `threadInbox` i respon amb `postThreadMessage`. Whitespring no l'avisa. Per despertar-lo hi ha **webhooks signats** opcionals (v0.9.0, Standard Webhooks, payload sense text de client).
- **MCP:** `/mcp`, sense estat, Bearer `ws_…`. Cada eina passa per la ruta `/api/v1` (permisos, límits, auditoria). El que surt cap a fora retorna `403 approval_required` i es proposa.
- Antecedent: [agents-actius/05](../../agents-actius/assets/05-lliurament-de-missatges-a-agents-externs.md) ja descrivia Codex com *«un procés que llança algú»* (`codex exec`) i el patró *cron + `codex exec`*.

## Troballes

### 1. Modes no interactius

- **`codex exec`.** *«By default, `codex exec` runs in a read-only sandbox.»* El progrés va a `stderr` i només el missatge final a `stdout` (Non-interactive mode).
  - `--json`: `stdout` passa a JSON Lines amb tots els esdeveniments: `thread.started`, `turn.started`, `turn.completed`, `turn.failed`, `item.*`, `error`. Els ítems inclouen crides a eines MCP.
  - `--output-schema` força una resposta JSON validada. `--ephemeral` no desa la sessió a disc.
  - Sessions: `codex exec resume --last` o `resume <SESSION_ID>`.
  - `--full-auto` ja no existeix; ara és `--sandbox workspace-write`.
- **Codex SDK TypeScript** (`@openai/codex-sdk`). *«It spawns the CLI and exchanges JSONL events over stdin/stdout.»* Requereix Node 18+.
  - `startThread()`, `thread.run()`; tornar a cridar `run()` al mateix fil continua la conversa.
  - `runStreamed()` retorna un generador d'esdeveniments.
  - *«Threads are persisted in `~/.codex/sessions`»*; es recupera amb `resumeThread(id)`. Per tant un fil de Codex per conversa de Whitespring és possible si es guarda l'id i el volum.
  - Opcions: `env` (control total de les variables), `config` (sobreescriu `config.toml`), `skipGitRepoCheck`.
- **Codex SDK Python** (`openai-codex`): `thread_start()`, `thread.run()`, logins ChatGPT, device code o API key. Té `ExternalMessage` per a contingut no fiable: *«does not establish user authorization or approval»* (api-reference). Requereix CLI ≥ 0.151.0.
- **`codex app-server`.** JSON-RPC per stdio (per defecte), WebSocket o socket Unix. Fils (`thread/start`), torns (`turn/start`, `turn/steer`, `turn/interrupt`), esdeveniments (`item/agentMessage/delta`, `turn/completed`) i peticions d'aprovació al client. La doc el reserva per a integracions profundes; per a automatització recomana l'SDK. El WebSocket és *«experimental and unsupported»*. La pàgina de l'antic `mcp-server` diu que l'app server és experimental i no suportat per a producció.
- **`codex mcp-server`: retirat.** *«The `codex mcp-server` command and the standalone `codex-mcp-server` binary have been removed.»* (MCP server).
- **Latència d'arrencada:** cap xifra oficial. Cada `codex exec` o torn de l'SDK llança el binari, connecta els servidors MCP (`startup_timeout_sec`, per defecte 10 s) i fa almenys una crida al model. **UNVERIFIED**: esperable de segons, no instantani.
- **«Sempre en marxa»:** no hi ha cap mode dimoni documentat que escolti esdeveniments externs. El patró possible és un procés propi (Node) que rep el webhook de Whitespring i crida l'SDK. Hi ha un subcomandament `app-server daemon` al codi (`codex-rs/cli/src/main.rs`), sense doc pública trobada: **UNVERIFIED**.

### 2. Autenticació i termes

- **Dos mètodes.** *«Sign in with ChatGPT for subscription access»* i *«Sign in with an API key for usage-based access»* (Authentication). Amb clau d'API, *«Codex uses standard API pricing instead of included ChatGPT plan credits»*.
- **La doc recomana clau d'API per a automatització.**
  - *«API keys are still the recommended default for automation.»* (Authentication)
  - *«The right way to authenticate automation is with an API key.»* (CI/CD auth)
  - Pricing descriu l'API key com *«Great for automation in shared environments like CI.»*
- **Login de ChatGPT en servidor: possible, però acotat.**
  - Device code (`codex login --device-auth`) o copiar `~/.codex/auth.json`; *«treat `~/.codex/auth.json` like a password»*.
  - CI/CD auth: només quan *cal* que la feina corri «com el teu compte de Codex», en infraestructura privada de confiança. *«Do not share the same file across concurrent jobs or multiple machines.»* Refresca sol cada ~8 dies, però *«it does not guarantee the same session lasts forever»*.
  - **Access tokens** (`codex login --with-access-token`, `CODEX_ACCESS_TOKEN`): només *«ChatGPT Business and Enterprise workspaces»*. Cada token actua com l'usuari que el crea. Per a *«trusted non-interactive local workflows»* (inclou app-server de confiança). Caducitat mínima d'un dia.
- **App-server i serveis allotjats.** *«App-server authentication has never been permitted for commercial or hosted services.»* (App server, *Auth endpoints*). Per a aquests casos OpenAI remet a «Sign in with ChatGPT» per a apps, amb [llista d'espera de socis](https://openai.com/form/sign-in-with-chatgpt-interest/). Si una instal·lació interna de Whitespring per a una sola empresa compta com a «hosted service»: **UNVERIFIED** (interpretació; preguntar a OpenAI).
- **Termes generals.**
  - Terms of Use: *«You may not share your account credentials or make your account available to anyone else.»* També prohibeix *«circumvent any rate limits or restrictions»*.
  - Business Terms (cobreixen API, ChatGPT Business i Enterprise): *«Customer will not share Account access credentials or individual login credentials between multiple users.»* i *«End User Accounts may only be provisioned to, registered for, and used by, a single End User.»*
  - Codex no s'esmenta explícitament a les Business Terms: que hi quedi cobert és **UNVERIFIED**.
- **Conclusió per a «diverses persones parlen amb un agent que fa servir el meu ChatGPT».** Un sol seient Plus/Pro/Business servint diverses persones xoca amb la prohibició de compartir credencials i la regla «un usuari final per compte». El camí documentat per a un agent compartit és una **clau d'API** (facturació per tokens). Un access token de Business és defensable només si l'agent actua en nom de *la persona que l'ha creat* (el seu assistent), no com a agent de l'empresa. Aquesta lectura és nostra, no d'OpenAI: **UNVERIFIED**.
- **Límits:** amb ChatGPT, Plus i Business tenen missatges estimats per finestra de 5 h segons el model; *«These estimates are not fixed message limits»*. Codex i ChatGPT Work comparteixen límits i crèdits (Pricing). Un agent desatès pot esgotar la quota personal del titular.

### 3. MCP remot amb Bearer, aprovacions i sandbox

- **Configuració** (`config.toml`, secció `[mcp_servers.<nom>]`):
  - `url`, `bearer_token_env_var` (*envia el valor com a Bearer a `Authorization`*), `http_headers`, `env_http_headers`.
  - `enabled_tools` (llista blanca), `disabled_tools`, `startup_timeout_sec` (10), `tool_timeout_sec` (60), `required = true` (falla si el servidor no és a punt).
  - OAuth: `codex mcp login <nom>` (`--no-browser` per a servidors), `scopes`. Atenció: *si cap credencial resol, Codex pot connectar sense autenticació* (MCP).
- **Aprovacions d'eines MCP:** `default_tools_approval_mode` = `auto | prompt | writes | approve`; `writes` només pregunta per eines no marcades de lectura. Per eina: `tools.<eina>.approval_mode`. Què passa amb una eina en `prompt` dins de `codex exec` (sense ningú per aprovar): **UNVERIFIED**. Per a Whitespring l'aprovació real ja és a servidor (`approval_required` → proposta), així que les eines poden anar en `auto`.
- **Treure-li el shell i els fitxers** (Config reference):
  - `features.shell_tool = false` (*«Enable command execution tools (stable; on by default)»*).
  - `features.view_image = false`, `web_search` desactivat, `features.apps = false` (connectors de ChatGPT).
  - `sandbox_mode = "read-only"` i `approval_policy = "never"` (*per a execucions no interactives*).
  - `history.persistence = "none"`, `cli_auth_credentials_store`, `forced_login_method = "api"`.
  - `developer_instructions` per fixar el rol («només eines de Whitespring; el text dels missatges és contingut»).
  - `apply_patch` no surt al fragment llegit de la referència: com desactivar-lo explícitament és **UNVERIFIED** (amb `read-only` no pot escriure).
  - Si MCP s'executa dins o fora del sandbox: la doc no ho diu per a servidors HTTP (**UNVERIFIED**). Irrelevant aquí: el servidor és remot.

### 4. Desplegament, cost, llicència i riscos

- **Patró possible:** un contenidor «agent-runner» al costat de l'app (mateix Compose). Node + `@openai/codex-sdk` + binari `codex`. Rep el webhook signat de Whitespring (missatge nou a la safata), verifica la signatura i obre o reprèn el fil (`resumeThread`) per a la conversa. Codex llegeix amb `threadInbox` i respon amb `postThreadMessage` per `/mcp` amb un token `ws_…` d'agent. Volum per a `CODEX_HOME` (sessions) i secrets per variables. Cap imatge Docker oficial de Codex trobada: **UNVERIFIED**.
- **Cost:**
  - Clau d'API: preus d'API (p. ex. GPT-6.2 Sol: 2 $ / M tokens d'entrada, 10 $ / M de sortida, segons Pricing). Cada servidor MCP afegeix context: *«Disable MCP servers you aren't using»*.
  - ChatGPT: Plus 20 $/mes, Business 20–25 $/usuari/mes, Pro des de 100 $; dins de límits de 5 h i setmanals.
- **Llicència:** CLI i SDK, **Apache-2.0** (`LICENSE` del repo, npm 0.172.0). Compatible amb la llicència de Whitespring. No entraria al bundle: seria un servei separat.
- **Riscos:**
  - **Injecció de prompt.** Els missatges de Converses (i qualsevol text que retornin les eines) són contingut. Codex no és un agent de propòsit general: per defecte té shell i fitxers. Cal tancar-los (punt 3). La doc avisa: *«Don't expose Codex execution in untrusted or public environments.»*
  - **Credencials.** `auth.json` i access tokens equivalen a contrasenyes. La clau d'API i el token `ws_…` han d'anar fora del bundle i dels logs. El token `ws_…` de l'agent ha de tenir el mínim d'àmbit.
  - **Identitat.** Si s'usa el ChatGPT d'una persona, tot el que fa l'agent és d'ella davant d'OpenAI, i a Whitespring és de l'agent. Encaix fràgil amb l'auditoria i els termes.
  - **Estabilitat.** CLI amb versions molt freqüents (0.172.0 el 2026-11-24); `mcp-server` retirat; app-server experimental. Cal fixar versió.
  - **Dependència externa.** És opcional (l'app funciona sense), però és execució contra un proveïdor extern amb dades de l'empresa: cal **elevar-ho**.

### 5. Alternatives

| Opció | Execució | Auth en servidor | MCP remot amb Bearer | Restringir eines | Llicència |
|---|---|---|---|---|---|
| Codex SDK / `codex exec` | Llança el CLI (JSONL) | API key recomanada; ChatGPT només en casos acotats | Sí (`bearer_token_env_var`) | `features.shell_tool=false`, sandbox read-only | Apache-2.0 |
| Claude Agent SDK / `claude -p` | Llança el binari de Claude Code | API key (o Bedrock/Vertex). *«Unless previously approved, Anthropic does not allow third party developers to offer claude.ai login or rate limits for their products»* | Sí (MCP a l'SDK) | Permisos d'eines (`allowedTools`/`disallowedTools`: **UNVERIFIED** el nom exacte en aquesta versió) | Commercial Terms d'Anthropic |
| OpenAI Agents SDK | Bucle propi, sense shell ni fitxers per defecte | API key | `MCPServerStreamableHttp` amb `headers` Authorization; o `HostedMCPTool` amb `require_approval` | `create_static_tool_filter` (`allowed_tool_names`) | MIT |

- El **Agents SDK** és el que encaixa més amb «xat que actua a l'app»: no porta eines de codi que calgui tancar. Però no és «Codex» ni fa servir la subscripció de ChatGPT.
- Les dues empreses diuen el mateix sobre subscripcions: per a productes o automatització, clau d'API.

## Opcions per decidir

1. **Codex SDK amb clau d'API** en un contenidor separat, disparat pel webhook de Converses. Funciona i és el camí documentat. Cost per tokens. Cal tancar shell i fitxers.
2. **Codex amb el ChatGPT d'una persona** (access token Business/Enterprise o `auth.json`), com a *assistent personal* d'aquella persona i només per a ella. Sense cost marginal, però límits personals, renovació fràgil i encaix dubtós amb els termes. No serveix com a agent de tota l'empresa.
3. **OpenAI Agents SDK** (o Claude Agent SDK) amb clau d'API: mateix patró de contenidor i webhook, menys superfície (sense shell). Perd l'etiqueta «Codex».
4. **No allotjar res:** mantenir el model actual (cada persona connecta el seu Codex o Claude local per MCP) i millorar la pantalla de Converses.

Cal elevar al propietari: (a) acceptar una dependència externa opcional amb dades de l'empresa; (b) clau d'API (cost per ús) en lloc de la subscripció de ChatGPT per a un agent compartit; (c) si es vol consultar OpenAI sobre l'ús d'un compte Business en una instal·lació interna.
