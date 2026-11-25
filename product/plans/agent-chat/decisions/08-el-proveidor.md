## Question

Quin proveïdor i com: un sol client compatible amb OpenAI amb `baseURL`, clau i model per variables d'entorn (OpenAI, Azure, OpenRouter, Mistral, Ollama/vLLM), o un adaptador per proveïdor (OpenAI Responses + Anthropic Messages); model per defecte; `store:false` sempre; si un model a la xarxa privada (Ollama, vLLM) ha de poder passar la protecció d'adreces privades de `server/services/net.ts` i amb quina variable; timeouts i límit de crides per torn.

## Done means

Estan decidits el client, les variables d'entorn, el model per defecte, la retenció i el tracte de les adreces privades.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-25)

## Blocked by

- [Crida a un model des del servidor](./02-crida-a-un-model-des-del-servidor.md)
- [Codex com a procés agent](./03-codex-com-a-proces-agent.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-24/25). Dues vies darrere del mateix xat, totes dues opcionals:

1. **Client compatible amb OpenAI** (via de la instal·lació): un sol client (SDK `openai`, Apache-2.0) amb URL, clau i
   model per variables d'entorn. Serveix per a OpenAI, Azure, OpenRouter, Mistral i models locals (Ollama, vLLM). Bucle
   d'eines al servidor ([recerca 02](../assets/02-crida-a-un-model-des-del-servidor.md)). **Model per defecte:
   `gpt-6.2-sol`** quan només hi ha la clau d'OpenAI.
2. **Codex amb la subscripció de cada persona** (via personal): cada persona connecta el **seu** ChatGPT des de
   Configuració → El meu compte, i el servidor llança Codex només per a ella, sense shell ni fitxers i amb només les
   eines de Whitespring. Mai un compte compartit. Un avís diu que l'ús és responsabilitat de l'empresa davant
   d'OpenAI: la doc de Codex diu «App-server authentication has never been permitted for commercial or hosted
   services» i no sabem si una instal·lació interna compta com a «hosted» ([recerca 03](../assets/03-codex-com-a-proces-agent.md)).
   En paral·lel, el propietari ho consulta a OpenAI.

- **Models a la xarxa privada:** permesos només amb una variable d'entorn explícita de l'operador (mai des de la UI),
  que deixa que l'adreça del model sigui privada; per defecte es manté la protecció de `server/services/net.ts`.

INICIAL (ajustable):

- **Variables (via 1):** `AI_BASE_URL` (per defecte l'API d'OpenAI), `AI_API_KEY`, `AI_MODEL` (per defecte
  `gpt-6.2-sol` si la URL és la d'OpenAI; altrament obligatori), `AI_ALLOW_PRIVATE_ADDRESS=on` per a un model intern,
  `AI_PRICE_INPUT`/`AI_PRICE_OUTPUT` per milió (tiquet 07). `store:false` sempre que el proveïdor ho accepti. Les
  connexions van pel `fetch` protegit de `net.ts` (https, sense redireccions; http només amb l'adreça privada
  permesa).
- **Codex (via 2):** Codex SDK (Apache-2.0) que llança el CLI fixat a la imatge; un `CODEX_HOME` per persona amb la
  credencial xifrada amb `ENCRYPTION_KEY` (com els secrets de calendari i webhooks). Login per *device code* (o
  access token de Business/Enterprise). Configuració tancada: `features.shell_tool=false`, sandbox de només lectura en
  un directori buit, web, imatges i apps desactivats, un sol servidor MCP: el `/mcp` de Whitespring amb un token
  intern de curta durada que actua com la persona (tiquet 05). L'administració activa aquesta via a part. Si el login
  caduca o s'esgota la quota, el xat ho diu i ofereix tornar a connectar.
- **Tria:** si hi ha totes dues, la persona tria al panell; per defecte, la seva subscripció si l'ha connectada.
- **Dades (via 2):** van al compte de ChatGPT de la persona, amb les seves condicions (en plans personals poden servir
  per entrenar): l'avís ho diu. El límit de cost del tiquet 07 no hi aplica (és la subscripció de la persona); es
  compten els torns.
- **Temps:** connexió 10 s, resposta 120 s per crida al model, màxim de crides d'eines per missatge (tiquet 07).
- A la fase B: `AGENTS.md` (stack: `openai`, `@openai/codex-sdk` + CLI a la imatge) i `docs/integrations.md`
  (connexions sortints).
