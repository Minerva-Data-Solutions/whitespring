## Question

Whitespring crida un model (opció a, triada al tiquet 01): com es fa de manera real i mínima: Responses API d'OpenAI (function calling o
eina MCP remota), Messages API d'Anthropic, endpoints compatibles amb OpenAI (OpenRouter, Ollama, vLLM, model local);
bucle d'eines al servidor reutilitzant les definicions MCP o que el proveïdor connecti a `/mcp`; streaming; retenció de
dades; cost; llicències; riscos (clau, dades que surten, prompt injection, SSRF).

## Done means

Asset amb les vies reals i els seus riscos, a punt per triar el proveïdor i el patró del bucle d'eines.

## Type

research

## Status

closed

## Claimed by

Claude (subagent de recerca, 2026-11-24)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

Asset: [02-crida-a-un-model-des-del-servidor](../assets/02-crida-a-un-model-des-del-servidor.md)

## Answer

Recerca feta (2026-11-24), vegeu l'asset. Les tries passen als tiquets [El proveïdor](./08-el-proveidor.md) i [Les eines del model](./09-les-eines-del-model.md). Resum:
- **Bucle d'eines al servidor** (function calling / tool use), reutilitzant les definicions i la crida de `server/mcp/` amb l'actor de la persona: cap token surt cap al proveïdor i no cal exposar `/mcp`. Que el proveïdor connecti a `/mcp` (eina MCP remota d'OpenAI, MCP connector d'Anthropic) demana el servidor públic i es desaconsella.
- **Un client `openai` (Apache-2.0) amb `baseURL`** i Chat Completions + `tools` cobreix OpenAI, Azure, OpenRouter, Mistral, Ollama i vLLM; un model local no treu dades de la xarxa (qualitat d'eines UNVERIFIED). Alternativa: un adaptador per proveïdor (Responses + Messages).
- **Mida:** 223 eines MCP elegibles, 77 als grups per defecte (~17k tokens per crida, estimat). Els proveïdors recomanen menys de 20–30: cal un subconjunt curat, grups per pàgina o cerca d'eines.
- **Retenció:** OpenAI desa 30 dies si no hi ha `store:false` (més logs d'abús); Anthropic no reté per defecte. Les dades de clients surten cap al proveïdor (RGPD): s'eleva al tiquet 07.
- **Cost:** ~0,03–0,24 $ per torn amb 77 eines; cèntims amb ~20 (UNVERIFIED).
- **Xarxa:** `safeFetch` bloqueja adreces privades (un Ollama local no hi passaria); la `baseURL` ve d'una variable d'entorn, mai de la UI.
