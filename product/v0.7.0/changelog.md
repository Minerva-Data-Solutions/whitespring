# Changelog — v0.7.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-10).

## [0.7.0] — 2026-11-10

### Added

- Propostes amb aprovació (OR-1): un agent no pot fer directament cap acció que surti fora (el que veu el client: publicar, el portal, el fil «client» i les sol·licituds; i els imports: pressupost, tarifes, preus per hora, facturació i costos). Rep `403 approval_required` amb la proposta a punt, i la proposa com un paquet ordenat d'operacions (`POST /api/v1/proposals`, també com a eina MCP). Qui la podria fer i veu el projecte la revisa a «Propostes», en retoca els textos (queda registrat) i l'aprova o la rebutja amb un comentari; caduca als 7 dies. En aprovar-la, cada operació s'executa en ordre per la seva ruta, com l'aprovador en nom de l'agent (l'auditoria guarda tots dos), i el primer error l'atura sense desfer res. Avisos `proposal_received` (al responsable del projecte o als admins) i `proposal_resolved` (a la persona responsable de l'agent, que es tria a Configuració → API → Agents o amb `PATCH /api/v1/agents/{id}`). El grup MCP per defecte inclou «Proposals». Migració 0020 (`proposals`, `proposal_edits`, `user.agent_owner_id`).
- Converses amb agents (OR-2): una persona obre a «Converses» (o amb «Parla amb un agent» des d'un projecte, una tasca o una sol·licitud) una conversa amb un agent, opcionalment sobre aquell recurs. També un agent en pot obrir una amb una persona. Només la veuen els participants, i l'admin tampoc. L'agent llegeix la seva safata (`GET /api/v1/me/threads/inbox`, amb cursor) per MCP o per l'API, respon de manera idempotent i hi pot adjuntar una proposta, que la persona revisa i aprova des del mateix fil. La UI mostra enviat, llegit i respost, i busca missatges nous mentre la conversa és oberta. Avís `agent_message` sense el text. Les converses s'arxiven i no s'esborren, i un agent desactivat en surt. El grup MCP per defecte inclou «Conversations». Migració 0021.
- Eines i prompts curats (OR-3): quatre eines d'alt nivell, també com a rutes de l'API, calculades al servidor amb el que veu l'actor:
  - resum setmanal d'una persona, un projecte o l'equip (`GET /api/v1/assist/weekly-summary`);
  - material per a la propera actualització del client, amb un text suggerit només amb el que el client ja veu (`/assist/client-update-draft`);
  - propera tasca amb els motius (`/assist/next-task`);
  - blocs suggerits per a la setmana, deterministes, de dilluns a divendres de 9 a 17 i amb un màxim de 8 h al dia, sense escriure res (`/assist/plan-week`).

  Quatre prompts MCP en català (`weekly-summary`, `client-update`, `next-task`, `plan-week`). El grup MCP per defecte inclou «Assist», i les instruccions del servidor MCP expliquen les propostes i la safata.
- OAuth per a MCP (OR-4): amb `MCP_OAUTH=on`, Claude (Code, Desktop i claude.ai) i Codex es connecten amb el compte de la persona.
  - Servidor d'autorització mínim propi, sense dependències noves: metadades RFC 9728 i 8414, clients públics identificats pel seu document de metadades (CIMD, amb protecció SSRF), PKCE S256, `resource`, `iss`, tokens opacs d'1 h i refresh de 30 dies rotat (reutilitzar-lo revoca la connexió). El 401 de `/mcp` porta `resource_metadata`.
  - Pantalla de consentiment amb el client, on torna i l'accés (lectura per defecte). L'inici de sessió torna a la pàgina d'on venia.
  - Les accions que surten fora es converteixen en una proposta que la mateixa persona confirma a la web. Un assistent no pot aprovar propostes.
  - «Assistents connectats» a Configuració → API (`GET|DELETE /api/v1/me/oauth-grants`).
  - Migració 0022.
- Accessibilitat de les vistes noves (OR-5): la matriu A19 inclou ara 48 vistes (propostes, converses, consentiment OAuth i assistents connectats) × escriptori/375 px × clar/fosc, sense cap violació; nou recorregut amb teclat per retocar i aprovar una proposta i respondre en una conversa, a escriptori i a 375 px.

### Fixed

- Les proves ja no poden buidar una base de dades que no sigui la de proves: ignoren `DATABASE_URL` i fan servir `TEST_DATABASE_URL` o la BD de `compose.test.yaml`, i s'aturen si el nom o el servidor no són de proves.

### Security

- Cap agent ni assistent pot fer directament res que vegi el client ni que toqui imports: ho proposa i una persona amb el permís ho aprova, amb tots dos a l'auditoria. Una prova manté la llista de rutes.
- Converses privades dels participants (l'admin inclòs no les veu). Els missatges es mostren com a Markdown segur i són contingut, no instruccions.
- OAuth opcional sense dependències noves: PKCE, `resource`, `iss`, tokens opacs curts i refresh rotat amb detecció de reutilització. La lectura de documents de clients està protegida contra SSRF.

### Docs

- Docs i verificació (OR-6):
  - `docs/integrations.md` nou: com es connecten agents i assistents, què poden fer i les connexions sortints.
  - Permisos, decisions d'implementació, desplegament (`MCP_OAUTH` i guia d'actualització a la v0.7.0), README i AGENTS.md al dia.
  - Criteris A04, A15, A17, A19 i A20 revisats.
  - Configuració → API explica com connectar Claude i Codex amb OAuth, i Configuració → Integracions en mostra l'estat.

### Migrations

- 0020 `proposals`: taules `proposals` i `proposal_edits` (aquesta, només d'afegir, amb disparador) i columna `user.agent_owner_id`, omplerta per als agents existents amb qui en va crear el primer token. Additiva.
- 0022 `oauth`: taules `oauth_grants`, `oauth_codes` i `oauth_refresh_tokens`, i columnes `api_tokens.grant_id` i `proposals.via_grant_id`. Additiva.
- 0021 `agent_threads`: taules `agent_threads`, `agent_thread_participants` i `agent_messages` (només d'afegir, amb disparador). Additiva.
