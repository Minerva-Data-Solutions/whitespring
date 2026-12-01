## Question

Com funcionen les notificacions push web sense cap servei de pagament: què veuen Apple, Google, Mozilla i Microsoft, què cal a cada plataforma (iOS només amb l'app instal·lada?), quina biblioteca amb llicència compatible o quant codi propi cal al servidor, i com es protegeixen les crides sortints?

## Done means

Hi ha un asset amb fonts primàries, la llicència de cada opció i una proposta amb el cost de fer-ho a la v0.25.0.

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

Recerca feta (2026-12-01): [asset](../assets/03-web-push-sense-serveis-externs.md). Cap push real provat; cap
biblioteca auditada. UNVERIFIED: l'estat a la UE de les web apps d'iOS, quants push silenciosos tolera Safari, els
límits de FCM i WNS, el servei de push d'Edge fora de Windows i de Brave, Opera, Vivaldi i Samsung, i si
`clients.openWindow` funciona a iOS.

- **Sense comptes ni claus de tercers:** amb un parell de claus VAPID generades per la instal·lació n'hi ha prou (Apple
  i Google ho diuen explícitament).
- **Què veuen Apple, Google, Mozilla o Microsoft:** la IP del servidor, la clau pública i el contacte VAPID, a quin
  dispositiu va, quan, la mida i les capçaleres `TTL`, `Urgency` i `Topic`. El text va xifrat d'extrem a extrem i no
  el poden llegir.
- **Llicències:** `web-push` i `web-push-neo` són MPL-2.0 i queden descartades. Recomanació: codi propi amb
  `node:crypto` (60–80 línies, comprovables amb els vectors de l'RFC 8291), sense dependència nova. Alternativa:
  `@block65/webcrypto-web-push` (MIT).
- **iOS:** només amb l'app a la pantalla d'inici (16.4+) i el permís demanat des d'un gest; no hi ha
  `pushsubscriptionchange`, així que l'app ha de comprovar la subscripció cada cop que s'obre. Enviar sempre el JSON
  declaratiu (Safari 18.4+).
- **Sense push silenciós:** cada push ha de mostrar una notificació.
- **Crides sortints:** llista tancada d'amfitrions (`fcm.googleapis.com`, `jmt17.google.com`,
  `updates.push.services.mozilla.com`, `*.push.apple.com`, `*.notify.windows.com`) abans de `safeFetch`. L'`endpoint`
  és una credencial: ni als logs ni a l'API.
- **Lliurament de millor esforç:** cua a PostgreSQL com la del correu; `404`/`410` esborra la subscripció. Canviar les
  claus VAPID trenca totes les subscripcions.
- **Proposta INICIAL:** fer-ho a la v0.25.0 com a darrers 3–4 talls, opcional i apagat sense claus VAPID; taules
  `push_subscriptions` i `push_outbox`, columna `push` a les preferències i cinc rutes a `/api/v1`. Es pot moure sencer
  a la versió següent.
- **Preguntes que passen a [Notificacions push](./06-notificacions-push.md):** text amb el nom del recurs o genèric a
  la pantalla de bloqueig; claus per variable d'entorn o desades; què passa amb la subscripció quan caduca la sessió;
  portal de client dins o fora; quins avisos venen activats.
