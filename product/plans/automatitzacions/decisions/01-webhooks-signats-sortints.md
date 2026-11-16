## Question

Com es fan bé els webhooks sortints avui: signatura (Standard Webhooks, HMAC-SHA256, capçaleres, marca de temps i protecció contra repeticions), rotació de secrets, reintents i espera, idempotència per a qui rep (id d'esdeveniment), mida i forma del cos, què accepten n8n, Zapier, Make i un servidor propi, i quines llibreries amb llicència compatible ho fan (o si val més codi propi)?

## Done means

Asset amb l'estàndard recomanat, el format exacte de capçaleres i signatura, la política de reintents habitual i opcions d'implementació amb riscos, a punt per decidir els webhooks de Whitespring.

## Type

research

## Status

closed

## Claimed by

Claude (subagent de recerca, 2026-11-16)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

Asset: [01-webhooks-signats-sortints](../assets/01-webhooks-signats-sortints.md)

## Answer

Recerca feta (2026-11-16), vegeu l'asset. Les decisions les pren el propietari als tiquets següents. Resum:

- Estàndard: Standard Webhooks (Apache-2.0): capçaleres `webhook-id`, `webhook-timestamp` (segons Unix) i `webhook-signature: v1,<base64>`; HMAC-SHA256 sobre `id.timestamp.body` amb secret `whsec_` (24–64 bytes) per destinació; diverses signatures separades per espai per rotar; `v1a` ed25519 opcional.
- Repeticions: qui rep comprova la marca de temps (la llibreria de referència usa 5 min a les dues bandes) i desduplica per `webhook-id`, estable entre reintents; la signatura es recalcula a cada intent (com Stripe).
- Lliurament habitual: `2xx` = èxit, `3xx` = fallada (no seguir redireccions), `410` = desactivar, `429`/`502`/`504` = frenar i respectar `retry-after`; temps d'espera 15–30 s (GitHub 10 s, Svix 30 s); reintents amb espera exponencial i jitter durant ~3 dies (Stripe, spec); Svix desactiva després de 5 dies fallant; cap proveïdor garanteix l'ordre.
- Receptors: n8n, Zapier i Make no verifiquen HMAC d'entrada (n8n pot fer-ho a mà amb el node Crypto); sí que accepten capçalera secreta (n8n Header auth, Make `x-make-apikey`) o URL secreta (Zapier). Cal permetre capçaleres secretes per destinació i tractar la URL com a secret.
- Cos: JSON petit (< ~20 KB) amb `type` jeràrquic, `timestamp` i `data`; la tendència (Stripe) és el cos prim amb ids i lectura posterior per API, que encaixa amb les projeccions explícites de Whitespring.
- Implementació: codi propi sobre `node:crypto` (~100 línies) millor que `standardwebhooks` (MIT, però depèn de `fast-sha256` Unlicense sense manteniment) o `svix` (1,7 MB, orientat a servei extern).
- Riscos a tancar: `safeFetch` té una finestra de DNS rebinding (resol, valida i després `fetch` torna a resoldre) i `privateAddress` no cobreix tots els rangs reservats; per als webhooks, `maxRedirects: 0`, cua `SKIP LOCKED` amb concurrència limitada per destinació, secrets xifrats i mai als registres.
