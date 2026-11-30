# L'assistent ho fa tot, també des d'una transcripció — spec

## Version & scope

**v0.22.0** · brief [features/assistant-transcripts.md](../features/assistant-transcripts.md) · mapa
[assistant-transcripts](../plans/assistant-transcripts/map.md). Amplia l'assistent de la v0.21.0
([spec](agent-chat.md)).

**Dins:** R1–R8 del brief. **Fora** (mapa): dictar per veu, pujar o transcriure àudio, connectar Meet, Teams, Zoom o
Granola.

## Decisions locked

Tiquets:
- [01 Abast](../plans/assistant-transcripts/decisions/01-abast.md): el xat ho cobreix tot + enganxar una transcripció; sense veu ni àudio.
- [02 Què li falta al xat](../plans/assistant-transcripts/decisions/02-que-li-falta-al-xat-per-cobrir-ho-tot.md) ([asset](../plans/assistant-transcripts/assets/02-que-li-falta-al-xat-per-cobrir-ho-tot.md)): cap ruta nova; el CRM era fora del nucli; <20–30 eines per torn.
- [03 De la transcripció als canvis](../plans/assistant-transcripts/decisions/03-de-la-transcripcio-als-canvis.md) ([asset](../plans/assistant-transcripts/assets/03-de-la-transcripcio-als-canvis.md)): proposar i aprovar; actual vs proposat amb la cita; registre triat, no endevinat; grups tot-o-res.
- [04 Revisió](../plans/assistant-transcripts/decisions/04-com-es-revisen-els-canvis-duna-transcripcio.md): llista amb caselles per registre; imports, client, «perdut» i dubtes desmarcats; grups tots o cap.
- [05 Què es desa](../plans/assistant-transcripts/decisions/05-que-es-desa-de-la-transcripcio.md): resum a l'entrada «reunió»; transcripció només al fil privat.
- [06 Eines](../plans/assistant-transcripts/decisions/06-com-sofereixen-totes-les-eines.md): nucli ~30 amb el CRM + `searchTools` (màxim ~40); Codex les carrega abans del torn; regla de confirmació de la v0.21.0.

Decisions de spec, INICIALS:
- **Nucli** (`server/assistant/tools.ts`): el de la v0.21.0 menys `getCapacity`, `planningLoad` i `getProposal` (es
  troben amb `searchTools`), més `listClientActivities`, `createClientActivity`, `moveClientStage`, `createNextStep`,
  `completeNextStep`, `createPlannedProject`, `listUsers`, `createQuickItem` i `today`: 32 eines. La prova del nucli
  de la v0.21.0 continua (cada nom existeix i és elegible).
- **`searchTools({ query })`** (substitueix `loadToolset`): cerca local, sense model, sobre el nom, el `summary` i
  l'etiqueta de les eines elegibles per a l'actor; retorna fins a 8 resultats (nom + resum) i els afegeix al fil
  (`assistant_threads.extra_tools`, màxim 10; en passar-ne, surten els més antics). Les eines del fil s'ofereixen al
  model a la crida següent del mateix torn (via 1). El grup de la pàgina ja no es carrega sencer: la pàgina afegeix les
  3–5 eines del seu registre (p. ex. a la fitxa d'un client, `getClient`, `updateClient`, `listClientNextSteps`).
- **Codex:** abans de cada torn, el servidor fa la mateixa cerca amb el missatge de la persona i la pàgina, i afegeix
  els resultats a `enabled_tools`; `searchTools` existeix també a `/mcp` per al torn següent.
- **Prova de cobertura:** `tests/assistant-coverage.test.ts` amb ~40 frases típiques (les de l'asset 02) → l'eina que
  cal ha de ser al nucli o sortir entre els 8 primers de `searchTools` amb la consulta que s'hi indica.
- **Transcripció:** `POST /api/v1/assistant/threads/{id}/transcripts` amb `{ text, context? }`, màxim 60.000 caràcters
  (`413 transcript_too_long`), `Idempotency-Key`. Es desa com a missatge del fil (`kind: 'transcript'`, el panell en
  mostra les primeres línies) i compta com un torn (ús i límits).
- **Extracció:** una crida al model amb **Structured Outputs** (`response_format: json_schema`, esquema tancat) sense
  eines, amb el text marcat com a dades i les instruccions abans i després. Esquema: llista de canvis de 7 tipus —
  `meeting` (resum, data, assistents; una entrada d'activitat del client), `stage` (etapa nova), `nextStep` (què,
  qui, quan), `plannedProject` (nom, import estimat, data), `task` (projecte, títol, qui, venciment), `quickItem`
  (títol, dia; només per a la persona) i `note` (entrada de nota del client) — cadascun amb `target` (`{ type, id }` o
  un nom), `quote` (la frase literal, obligatòria) i `group` opcional. Res fora de l'esquema s'aplica.
- **Registres:** el servidor resol cada `target` per id (el de la pàgina o del context, si la persona el veu) o per
  nom entre els clients i projectes que la persona veu (coincidència exacta sense majúscules ni accents, després
  «comença per»). 1 → resolt; 0 o més d'1 → `needsTarget` amb fins a 5 candidats; la persona tria. Les persones es
  resolen igual contra `listUsers`; sense coincidència, el camp queda buit (mai una altra persona).
- **Llista de canvis** (`assistant_change_sets`, `assistant_change_items`): cada ítem porta l'operació `/api/v1` i els
  arguments que aplicaria, el valor actual (llegit amb l'actor de la persona: p. ex. l'etapa actual), el proposat, la
  cita, el grup i si surt marcat. Desmarcats d'entrada: imports (`plannedProject` amb import), el que veu el client
  (rutes amb `approval: 'publish'`), l'etapa `lost` i els que tenen `needsTarget`. La cita s'ha de trobar al text
  (comparació normalitzada); si no hi és, l'ítem es descarta (no s'inventa res).
- **Aplicar:** `POST /api/v1/assistant/change-sets/{id}/apply` amb `{ itemIds, version }`, només sessió de la persona
  propietària. Cada ítem corre per la seva ruta com la persona (com confirmar una targeta: imports amb el permís
  financer, etc.). Grups: abans d'executar-ne cap, es validen tots els del grup (contracte, registre resolt, `version`
  vigent); si un falla, el grup no s'aplica. Si una ruta falla a mig grup, la resta del grup s'atura i la llista diu
  què s'ha aplicat i què no (sense desfer). Cada ítem acaba `applied` · `failed` · `skipped`.
- **Editar abans d'aplicar:** `PATCH /api/v1/assistant/change-items/{id}` per canviar el registre triat (`target`),
  marcar o desmarcar i retocar els textos (resum, títol); `version` a la llista.
- **Desar:** l'ítem `meeting` crea l'entrada «reunió» del client amb el resum (no la transcripció). La transcripció
  només viu al fil i s'esborra amb ell o amb la retenció.
- **Via Codex:** l'extracció fa `codex exec --output-schema` amb el mateix esquema (UNVERIFIED a la 0.172.0: si no
  funciona, la transcripció només s'ofereix a la via 1 i ho diu).
- **Errors nous:** `transcript_too_long`, `transcript_unavailable` (sense via que ho suporti), `change_set_stale`
  (la llista ha canviat), `target_required`.

Ajustos de la construcció (INICIAL, 2026-11-30; el codi mana):
- `searchTools` puntua per paraules del nom de l'operació (×3) i del resum o l'etiqueta (×1), amb sinònims catalans
  habituals; la resposta del fil manté `toolsets` (v0.21.0, ja no s'escriu) i afegeix `tools`.
- Sense data, un proper pas vença d'aquí a 7 dies; una reunió amb data es desa a les 09:00 UTC d'aquell dia.
- La via Codex extreu amb `--output-schema` sense MCP ni eines (implementat; UNVERIFIED amb el CLI real).
- Un ítem invàlid (camps que la ruta no acceptaria) surt desmarcat amb el motiu (`problems`).

## User stories & flows

1. **Frase al xat:** «actualitza Acme: hem fet reunió, li passarem proposta» → `createClientActivity` (amb
   `nextStep`), `moveClientStage`, `createPlannedProject` (targeta de l'import), en un sol torn, sense carregar grups.
2. **Enganxar:** botó «Enganxa una transcripció» al panell i a la pàgina «Assistent» → diàleg amb camp de text gran,
   el context de la pàgina com a registre per defecte → «Treu els canvis».
3. **Revisar:** llista agrupada per client o projecte; per cada canvi, casella, tipus, actual → proposat, cita
   plegable, «Edita» (textos) i, si cal, «Tria el client»; «Aplica els seleccionats (n)».
4. **Resultat:** cada fila diu «Fet» amb l'enllaç, «Ha fallat: …» o «Sense aplicar»; el fil apunta el resum.

## Architecture touchpoints

- `server/assistant/tools.ts` (nucli, `searchTools`, índex de cerca), `server/services/assistant/loop.ts` (eines del
  fil), `codex.ts` (precàrrega, extracció), `server/mcp/server.ts` (`searchTools` per Codex).
- Nou `server/services/assistant/transcripts.ts` (extracció, resolució, llista, aplicar) i
  `server/services/assistant/provider.ts` (Structured Outputs).
- Contractes nous a `routes.ts` (grup `Assistant`), respostes a `responses.ts`.
- UI: `AssistantTranscript.vue` (diàleg), `AssistantChangeSet.vue` (llista de revisió), integrats a
  `AssistantConversation.vue`.
- Proves: `tests/assistant-transcripts.test.ts` (amb el model fals, que respon JSON d'esquema),
  `tests/assistant-coverage.test.ts`, `e2e/assistant.spec.ts` i `e2e/fake-model.ts` (una història de transcripció).

## API

- `POST /api/v1/assistant/threads/{id}/transcripts` (`Idempotency-Key`; `{ text, context? }`) → `AssistantChangeSet`.
- `GET /api/v1/assistant/change-sets/{id}` · `PATCH /api/v1/assistant/change-items/{id}`
  (`{ version, selected?, target?, fields? }`) · `POST /api/v1/assistant/change-sets/{id}/apply`
  (`{ itemIds, version }`, `auth: 'session'`).
- `GET /api/v1/assistant/threads/{id}` inclou `changeSets`.
- Totes `personOnly`, cap és eina MCP.

## Schema

Migració nova, no destructiva:
- `assistant_threads.extra_tools text[]` (substitueix l'ús de `toolsets`, que es manté per compatibilitat i deixa
  d'escriure's).
- `assistant_messages.kind` (`text` | `transcript`).
- `assistant_change_sets`: `id`, `thread_id` (cascade), `message_id`, `status` (`open` · `applied` · `partial` ·
  `discarded`), `version`, timestamps.
- `assistant_change_items`: `id`, `change_set_id` (cascade), `position`, `kind`, `operation`, `args jsonb`,
  `current jsonb`, `quote`, `group_key`, `target_type`, `target_id`, `candidates jsonb`, `selected`, `status`
  (`pending` · `applied` · `failed` · `skipped`), `result jsonb`, `version`.

## Behaviors

Per ordre de risc:
1. **Permisos:** cada canvi s'aplica per la seva ruta com la persona i amb la seva sessió; mai un registre que no
   veu; els candidats només entre el que veu.
2. **Res inventat:** sense cita trobada al text, no hi ha canvi; sense registre segur, cal triar-lo.
3. **Revisió:** res d'una transcripció s'aplica sense «Aplica»; imports, client, «perdut» i dubtes desmarcats.
4. **Grups:** tot o res abans d'executar; si falla a mig grup, la llista diu exactament què s'ha fet.
5. **Contingut no és instrucció:** el text de la transcripció arriba com a dades; no pot canviar eines ni regles.
6. **Privacitat:** la transcripció només al fil privat; el resum a l'entrada del client; mai als logs.
7. **Cobertura:** les frases típiques troben la seva eina (prova).
8. **Accessibilitat:** llista per teclat, caselles amb nom, anunci del resultat, 375 px.

## Build tickets

### OR-1 — Nucli i `searchTools`

- **Goal:** que el xat arribi a tot sense passar de ~40 eines.
- **Scope:** nucli de 32; `searchTools` (cerca local, `extra_tools`, màxim 10); eines de la pàgina; Codex: precàrrega
  i `searchTools` a `/mcp`; migració (`extra_tools`); prova de cobertura.
- **Deps:** cap.
- **Done means:** «actualitza Acme: hem fet reunió i li passarem proposta» fa reunió, etapa, proper pas i plantejat
  en un torn amb el model fals, i la prova de cobertura passa.
- **Checklist:** `tests/assistant.test.ts`, `tests/assistant-coverage.test.ts`, `contracts.test`; tipus.

### OR-2 — Extreure els canvis d'una transcripció

- **Goal:** enganxar text i obtenir una llista de canvis fiable.
- **Scope:** ruta de transcripció; Structured Outputs al client; esquema tancat de 7 tipus; comprovació de la cita;
  resolució de registres i persones; valor actual; marcat per defecte; desar la llista; límits i ús.
- **Deps:** cap (usa la v0.21.0).
- **Done means:** una transcripció amb Acme produeix, amb el model fals, una llista amb reunió, etapa, dos propers
  passos i un plantejat desmarcat, i una cita inventada o un client ambigu no s'apliquen sols.
- **Checklist:** `tests/assistant-transcripts.test.ts` (esquema, cita, ambigüitat, permisos dels candidats, límits);
  tipus.

### OR-3 — Revisar i aplicar

- **Goal:** aplicar només el que la persona marca, com ella.
- **Scope:** editar ítems (marcar, registre, textos); aplicar per les rutes amb l'executor de la sessió; grups tot o
  res; resultat per ítem; auditoria; el resum a l'entrada «reunió».
- **Deps:** OR-2.
- **Done means:** aplicar els marcats crea exactament aquells canvis com la persona, un grup amb un pas invàlid no
  s'aplica, i la llista diu què s'ha fet.
- **Checklist:** proves (aplicar, desmarcats, grup, `stale`, permís financer, una altra persona 404); tipus.

### OR-4 — Interfície

- **Goal:** enganxar i revisar des del panell i la pàgina «Assistent».
- **Scope:** diàleg «Enganxa una transcripció»; llista de revisió (`AssistantChangeSet.vue`); triar registre; resultat;
  mòbil.
- **Deps:** OR-2, OR-3.
- **Done means:** des de la fitxa d'un client, la persona enganxa una transcripció, desmarca un canvi i aplica la
  resta, i ho veu fet amb els enllaços.
- **Checklist:** `e2e/assistant.spec.ts` (història de transcripció amb el model fals), axe de les vistes noves,
  recorregut només amb teclat; navegador.

### OR-5 — Via Codex

- **Goal:** que enganxar una transcripció funcioni també amb el ChatGPT de la persona.
- **Scope:** `codex exec --output-schema`; si no és viable, «no disponible» a la via 2 amb el motiu.
- **Deps:** OR-2.
- **Done means:** amb el CLI fals, una transcripció per Codex produeix la mateixa llista; prova manual pendent amb el
  compte del propietari.
- **Checklist:** proves amb el CLI fals; tipus.

### OR-6 — Docs i verificació

- **Goal:** `docs/` al dia.
- **Scope:** `product-spec.md`, `integrations.md` (eines i transcripcions), `permissions.md`, `data-model.md`,
  `decisions.md`, `deployment.md` («Upgrading to v0.22.0»), `verification.md`; e2e complet.
- **Deps:** OR-1–OR-5.
- **Done means:** els docs descriuen el que fa la v0.22.0 i l'e2e complet passa.
- **Checklist:** `bun run test`, `bun run typecheck`, `bun run build && bun run test:e2e`.
