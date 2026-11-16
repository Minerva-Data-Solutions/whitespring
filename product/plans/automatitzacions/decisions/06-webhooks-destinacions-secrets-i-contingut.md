## Question

Política de webhooks decidida (destinacions, secrets, contingut i proves), a punt per a l'spec.

## Done means



## Type

- Webhooks signats sortints
- Catàleg d'esdeveniments

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-16)

## Blocked by

Com es configuren els webhooks a Whitespring: qui pot afegir una destinació, com es mostra i rota el secret, quins esdeveniments i quines dades s'envien (cos mínim amb ids o dades completes segons permisos), i com es comprova i es prova una destinació?

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-16): **només l'admin** dona d'alta destinacions; **qualsevol https públic** (amb la
protecció de `net.ts`); **capçalera secreta opcional** per destinació; s'envia **l'esdeveniment sencer** del catàleg
(ids + camps segurs). La resta és INICIAL, sobre la [recerca](../assets/01-webhooks-signats-sortints.md).

### Destinacions

- Les crea, edita, prova, desactiva i arxiva l'admin (rutes d'administració, `auth: 'session'`, auditades). Els
  responsables només les **trien** a l'acció `webhook` de les seves regles (en veuen el nom, no la URL ni els secrets).
- Camps: `name`, `url` (https, validada en desar i a cada connexió: mai adreces internes, sense redireccions),
  `status` (`enabled`, `disabled` amb motiu, `archived`), capçalera opcional (`headerName` + valor secret).
- **Secret de signatura** `whsec_…` (Standard Webhooks, un per destinació): es mostra **un sol cop**, en crear-la o en
  rotar-lo. En rotar, l'anterior continua signant **7 dies** (la capçalera porta dues signatures `v1`), i després
  desapareix. El valor de la capçalera secreta tampoc es torna a mostrar mai.
- Tots dos secrets es guarden **xifrats** (AES-256-GCM, el mateix mòdul que el calendari, amb l'identificador de clau a
  la fila). Clau: `ENCRYPTION_KEY`, i si no hi és, `CALENDAR_ENCRYPTION_KEY` (una sola clau d'instal·lació per a tots
  els secrets). **Sense clau, els webhooks estan apagats** i la UI ho explica; la resta de les automatitzacions
  funcionen igual.

### Què s'envia

```http
POST <url>
content-type: application/json
user-agent: Whitespring-Webhooks/<versió>
webhook-id: <id de l'esdeveniment>
webhook-timestamp: <segons Unix de l'intent>
webhook-signature: v1,<base64(HMAC-SHA256(secret, "<id>.<timestamp>.<cos>"))>
<capçalera opcional>: <valor>

{ "type": "task.status_changed", "timestamp": "2026-11-16T10:00:00Z", "data": { …el sobre del catàleg… } }
```

- El cos és el **sobre sencer** del [catàleg](./03-cataleg-d-esdeveniments.md): mai text del client, comentaris
  interns, imports ni hores per persona. Més un `ruleId` i el nom de la regla que l'envia.
- `webhook-id` és el mateix en tots els reintents (qui rep descarta duplicats); la marca de temps i la signatura es
  calculen a cada intent. Cap garantia d'ordre.

### Lliurament

- Cua pròpia sobre PostgreSQL (`webhook_deliveries`), separada de l'execució de la regla.
- Èxit = qualsevol `2xx`. Tota la resta (inclosos `3xx` i temps esgotat de **15 s**) és fallada.
- Reintents amb espera exponencial i jitter, uns **10 intents en ~3 dies**, respectant `retry-after` (amb un màxim).
- Un `410 Gone` **desactiva la destinació** de seguida; també quan tots els lliuraments hi han fallat durant **3 dies**
  seguits. S'avisa els admins (`webhook_disabled`). Mentre està desactivada, l'acció `webhook` falla amb
  `webhook_destination_disabled` i no s'encua res.
- Registre per destinació (90 dies, com el de les regles): instant, esdeveniment, intent, codi HTTP o error, durada.
  **Mai** es desa el cos de la resposta ni cap capçalera.

### Provar

- «Envia una prova» (`POST /api/v1/webhooks/{id}/test`, admin) envia un esdeveniment `webhook.test` signat i mostra el
  codi i la durada de la resposta, sense reintents.
- La prova en sec d'una regla (tiquet 04) mostra el cos que s'enviaria, però no l'envia.
