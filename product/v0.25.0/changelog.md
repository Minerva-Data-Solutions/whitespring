# Changelog — v0.25.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **en curs** (construïda, sense publicar; falten les
proves en dispositius reals).

## [0.25.0] — sense publicar

### Added

- **App instal·lable:** Whitespring s'instal·la des del navegador a Mac, Windows, iPhone, iPad i Android, amb finestra
  pròpia i dreceres a Avui, Tasques, Planificació i Temps. «Instal·la l'app» (fila del compte i pàgina d'avisos del
  portal) ofereix el botó o els passos escrits segons el navegador ([brief](../features/installable-app.md)).
- **Identitat de cada instal·lació:** a Configuració → General, l'administració puja una icona quadrada i tria un nom
  curt; sense icona, la marca neutra de Whitespring. La mateixa icona fa de favicon.
- **Sense connexió:** una franja a dalt quan la xarxa cau amb l'app oberta (res no es perd ni es desa en local) i, on
  hi ha service worker, una pàgina pròpia en obrir l'app sense xarxa. Totes dues es recuperen soles.
- **Versió nova:** una franja amb «Recarrega», que mai recarrega sola i sempre pregunta abans de recarregar.
- **Insígnia** amb els avisos sense llegir a la icona de l'app, on la plataforma ho admet.
- **Notificacions push opcionals per a l'equip:** amb les claus de la mateixa instal·lació i sense cap compte amb
  tercers. A Configuració → Avisos, «Notificacions en aquest dispositiu» les activa i les desactiva, diu amb paraules
  per què no es poden activar quan és el cas (instal·lació sense claus, navegador, iPhone sense l'app instal·lada,
  permís blocat), llista «Els meus dispositius» i envia una prova; cada tipus d'avís té un interruptor «Push» al
  costat del de «Correu». Tocar una notificació porta l'app a la pàgina del recurs. Apagades sense claus.

### Added (API)

- `GET /manifest.webmanifest`, `GET /app-icon/{hash}-{mida}.png` i `GET /offline`: públics, fora de `/api/v1`.
- `GET /api/v1/settings/public` → `appShortName`, `appIcons` i `pwaWorker`. `GET|PATCH /api/v1/settings` →
  `appShortName` i `appIconUpdatedAt`.
- `PUT|DELETE /api/v1/settings/app-icon` (administració amb sessió; `invalid_icon`, `icon_too_large`).
- `GET /api/v1/push/config`; `GET|POST /api/v1/me/push-subscriptions`, `DELETE …/{id}` i `POST …/{id}/test`
  (`push_not_configured`, `push_endpoint_not_allowed`, `invalid_subscription_keys`, `too_many_push_devices`, `push_device_unknown`).
- `GET /api/v1/me/notification-preferences` i `PUT …/{kind}` porten i accepten `push` (canvi additiu).
- `GET /api/v1/me/notifications/unread-count` i `GET /api/v1/portal/notifications/unread-count` → `{ unread }`: el
  total d'avisos sense llegir (el número de la campaneta i de la insígnia).
- `POST /api/v1/me/push-subscriptions` accepta `refresh: true` (només actualitza un dispositiu conegut).
- `GET /api/v1/integrations` → `push`.

### Notes

- Migració 0046, additiva. Variables noves i opcionals: `PWA_WORKER` (per defecte `push`), `VAPID_PUBLIC_KEY`,
  `VAPID_PRIVATE_KEY` i `VAPID_SUBJECT`. Ordre nova a la imatge: `whitespring-vapid`. Cap dependència nova.
- Un dispositiu amb push viu el que viu la seva sessió: passats 7 dies sense obrir l'app, cal tornar a entrar.
- La icona de l'app no surt a l'exportació JSON (és al volum de fitxers).
- Pendent: proves en un iPhone i un Mac reals i la mesura del service worker ([verification](../../docs/verification.md)).
