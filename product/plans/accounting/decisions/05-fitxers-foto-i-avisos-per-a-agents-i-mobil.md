## Question

Com pot un client MCP (Claude al mòbil o a l'escriptori) pujar a Whitespring la foto d'un tiquet o un document de proposta si les eines MCP no accepten multipart (contingut en base64 a l'eina, URL de pujada d'un sol ús, recursos MCP)? Com rep la persona un enllaç per baixar el PDF al telèfon (enllaç signat amb caducitat)? Què cal perquè l'assistent intern llegeixi una imatge (visió a Chat Completions) i n'extregui una despesa? Què cal per tenir notificacions push reals (PWA, service worker, VAPID, límits d'iOS, biblioteca i llicència)?

## Done means

Hi ha un asset amb fonts primàries (especificació MCP, documentació dels clients, MDN/WebKit sobre Web Push, codi actual de Whitespring) que respon cada pregunta i proposa el camí mínim per a cada peça.

## Type

research

## Status

closed

## Claimed by

Claude (recerca, 2026-12-01)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Recerca feta (2026-12-01): [asset](../assets/05-fitxers-foto-i-avisos-per-a-agents-i-mobil.md). Res provat en
dispositius reals; el que fa cada client MCP amb els adjunts al mòbil, UNVERIFIED.

- **MCP no té entrada binària** i un connector personalitzat de Claude no rep fitxers (la transferència de fitxers de
  Claude és beta i només per a connectors del directori amb una URL única). ChatGPT sí, amb una extensió pròpia.
- **Tiquet per foto amb un agent extern:** l'agent llegeix la foto amb la seva visió, crea la despesa amb camps
  estructurats i Whitespring li torna un **enllaç de pujada d'un sol ús** (15–30 min) que la persona obre al telèfon
  per afegir-hi el comprovant. El mateix per al document original d'una proposta.
- **Foto → despesa amb comprovant en un sol pas:** només a l'assistent intern (pujada multipart, part `image_url`,
  `extract()` com a esborrany que la persona confirma). Cal obrir `ChatMessage` a parts de contingut.
- **Baixar el PDF:** el mínim és un enllaç autenticat amb la sessió del telèfon. L'enllaç signat amb caducitat és
  possible (`newToken()`/`hashToken()`, patró del feed ICS), però és una URL preautenticada que passa pel model:
  PENDENT del propietari.
- **Push:** primer, avisos nous per `notify()` + planificador (dins l'app i correu). Web Push és viable (PWA, service
  worker, VAPID; a l'iPhone només amb l'app a la pantalla d'inici), però `web-push` és **MPL-2.0**, fora de les
  llicències admeses: alternativa MIT/ISC o codi propi amb `node:crypto`.
- **Correu amb adjunt:** `email_outbox` desa una referència al fitxer i el worker el llegeix del disc; sense SMTP no
  s'envia res i la UI ho ha de dir.
- `files.owner_type` no té `CHECK` a la BD: afegir-hi tipus nous no toca dades.
