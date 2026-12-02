# App instal·lable (escriptori i mòbil) — spec

## Version & scope

**v0.25.0** · brief [features/installable-app.md](../features/installable-app.md) · mapa
[installable-app](../plans/installable-app/map.md).

**Dins:** R1–R9 del brief. **Fora** (mapa): apps natives, botigues i widgets (es torna a mirar amb ús real); push per
als clients del portal; una app separada per al portal; llegir o escriure sense connexió; el widget de Windows 11;
Electron.

**Ordre:** primer la part instal·lable (OR-1 a OR-4) i després el push (OR-5 a OR-7). El push es pot moure sencer a la
versió següent sense deixar res a mitges; en aquest cas el llindar de 100 ms decideix sol si hi ha service worker.

## Decisions locked

Tiquets:
- [01 Què pot fer una PWA a cada plataforma](../plans/installable-app/decisions/01-que-pot-fer-una-pwa-a-cada-plataforma.md): s'instal·la sense service worker; a iOS i Safari, a mà; cap widget; dreceres a tot arreu menys a iOS; insígnia a iOS, macOS i Windows; a iOS cal tornar a iniciar sessió.
- [02 Service worker i manifest amb Nuxt](../plans/installable-app/decisions/02-service-worker-i-manifest-amb-nuxt.md): escrit a mà, sense `@vite-pwa/nuxt`; el worker no accelera res; manifest des d'una ruta Nitro; una sola app.
- [03 Web Push sense serveis externs](../plans/installable-app/decisions/03-web-push-sense-serveis-externs.md): VAPID sense comptes de tercers; `web-push` descartat (MPL-2.0); codi propi amb `node:crypto`; llista tancada d'amfitrions.
- [04 Widgets i apps natives](../plans/installable-app/decisions/04-widgets-i-apps-natives.md): un widget vol codi natiu; res natiu en aquesta versió.
- [05 Què funciona sense connexió](../plans/installable-app/decisions/05-que-funciona-sense-connexio.md): l'app només ho diu (pàgina pròpia i franja); cap dada al dispositiu; llindar de 100 ms.
- [06 Notificacions push](../plans/installable-app/decisions/06-notificacions-push.md): push opcional per a l'equip, acceptat el pas xifrat per tercers; mana sobre el llindar; mateix titular; interruptor per tipus.
- [07 Identitat de l'app instal·lada](../plans/installable-app/decisions/07-identitat-de-l-app-instal-lada.md): icona pujada per l'administració o marca neutra; to de la superfície; nom curt opcional.
- [08 El portal de client també s'instal·la?](../plans/installable-app/decisions/08-el-portal-de-client-tambe-s-instal-la.md): una sola app per a tothom; push de clients, més endavant.
- [09 Apps natives i widgets després de la PWA](../plans/installable-app/decisions/09-apps-natives-i-widgets-despres-de-la-pwa.md): es decideix amb ús real; l'equip fa servir iPhone i Mac.

Decisions de spec, INICIALS (eren «encara no especificat» al mapa):
- **Què obre l'app:** `start_url` `/today`. Un client és redirigit a `/portal` pel middleware de sempre.
- **Dreceres de la icona:** «Avui» (`/today`), «Tasques» (`/tasks`), «Planificació» (`/planning`) i «Temps» (`/time`),
  en aquest ordre (Android en mostra 3; iOS, cap). Cap drecera inicia el temporitzador, perquè cal triar la tasca:
  «Avui» ja mostra la tasca d'ara amb el botó. Els noms surten d'i18n i són els del menú.
- **Insígnia:** el nombre d'avisos sense llegir, el mateix que la campaneta. Amb l'app oberta la posa
  `navigator.setAppBadge` cada cop que la campaneta es refresca; amb l'app tancada, el push la porta (`app_badge`).
  En llegir-los tots, es treu. On no hi ha Badging API no es fa res.
- **Com s'explica la instal·lació:** una entrada «Instal·la l'app» al menú del compte (i a la pàgina d'avisos del
  portal). Amb `beforeinstallprompt` capturat mostra un botó; a iOS, iPadOS i Safari de Mac, els passos escrits
  (Compartir → «Afegeix a la pantalla d'inici»; Fitxer → «Afegeix al Dock»). No es mostra si l'app ja corre
  instal·lada (`display-mode: standalone`). Cap finestra emergent ni avís que no s'hagi demanat.
- **Versió nova:** amb l'esdeveniment `app:manifest:update` de Nuxt, una franja discreta «Hi ha una versió nova» amb
  «Recarrega». No recarrega mai sola; el botó pregunta sempre abans (CONFIRMAT pel propietari, 2026-12-02): amb
  canvis sense desar coneguts (`useUnsaved`) ho diu, i a la resta de pàgines pregunta igualment.
- **On es registra el service worker:** variable `PWA_WORKER` = `all` | `push` | `off`. `all`: a tot arreu, després de
  la càrrega. `push`: només als dispositius amb el push activat. `off`: enlloc (i sense push). El valor per defecte el
  decideix la mesura d'OR-4: `all` si passa el llindar de 100 ms, `push` si no. Mai en desenvolupament.
- **Cos de la pujada de la icona:** JSON amb els quatre PNG en base64 (512, 192, 180 i «maskable» de 512), amb un límit
  de pes total de 1 MB. Són petits i així el contracte Zod els valida; el servidor llegeix la capçalera PNG (signatura
  i mides d'`IHDR`) sense cap biblioteca.
- **Subscripció lligada a la sessió:** `push_subscriptions.session_id` amb esborrat en cascada. Tancar la sessió o
  revocar-la treu la subscripció; l'enviament ignora les de sessions caducades.
- **Preferència de push per tipus:** columna `push` nul·lable a `notification_preferences`; nul vol dir «el valor per
  defecte del tipus» (activat per als nou tipus de la decisió 06, apagat per a la resta).
- **Compressió de l'HTML i de l'API:** no es fa a l'app. `docs/deployment.md` explica com activar-la al proxy;
  activar-la a la instal·lació de Minerva és cosa del propietari.

## User stories & flows

1. **Instal·lar:** menú del compte → «Instal·la l'app» → botó (Chrome, Edge) o passos (iOS, Safari) → l'app s'obre a
   «Avui» en finestra pròpia. A iOS demana iniciar sessió un cop.
2. **Identitat:** Configuració → General → «Icona de l'app» (tria una imatge quadrada, vista prèvia rodona i quadrada)
   i «Nom curt de l'app» → desa. «Treu la icona» torna a la marca de Whitespring.
3. **Sense xarxa:** amb l'app oberta surt la franja «Sense connexió»; en tornar, marxa i les dades es recarreguen. En
   obrir l'app sense xarxa, la pàgina «Sense connexió» amb «Torna-ho a provar».
4. **Push:** Configuració → Avisos → «Activa les notificacions en aquest dispositiu» → permís del navegador → apareix a
   «Els meus dispositius» → «Envia una prova». Sota, un interruptor de push per tipus, al costat del de correu.
5. **Rebre un avís:** notificació amb el titular de la campaneta → tocar-la obre o enfoca l'app a la pàgina del recurs.

## Architecture touchpoints

- **Manifest i identitat:** `server/services/app-identity.ts` (manifest, icona, colors) · `server/routes/manifest.webmanifest.get.ts`
  (públic, `application/manifest+json`) · `server/routes/app-icon/[file].get.ts` (públic, nom amb hash, `immutable`) ·
  icones per defecte a `public/icons/` · `app/app.vue` (`<link rel="manifest">`, `apple-touch-icon`, favicon,
  `theme-color` clar i fosc).
- **Instal·lació i estat:** `app/composables/useInstall.ts`, `InstallApp.vue` · `app/composables/useConnectivity.ts`,
  `ConnectionBanner.vue` i `NewVersionBanner.vue` als layouts `default` i `portal` · insígnia a `NotificationBell.vue`.
- **Service worker:** `public/sw.js` (navegacions amb *navigation preload* i `/offline`; `push`, `notificationclick`,
  `pushsubscriptionchange`) · `server/routes/offline.get.ts` (HTML autònom) · `app/plugins/sw.client.ts` (registre
  segons `PWA_WORKER`).
- **Push al servidor:** `server/services/push/` (`vapid.ts`, `encrypt.ts`, `hosts.ts`, `send.ts`, `subscriptions.ts`,
  `outbox.ts`) · `notify()` de `server/services/notifications.ts` encua el push · `server/plugins/outbox.ts` l'envia ·
  `scripts/vapid.ts` i `whitespring-vapid` a la imatge · `server/api/v1/integrations.get.ts` hi afegeix `push`.
- **Contractes:** rutes a `server/contracts/routes.ts` i respostes a `responses.ts`. Treure un dispositiu porta
  `confirm: 'destructive'` (llista de `tests/assistant.test.ts`). Registrar un dispositiu és `personOnly` i intern.
  Les rutes d'icona, `auth: 'session'` i `adminOnly`.
- **Configuració:** `PWA_WORKER`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` a `.env.example`,
  `compose.yaml` i `docs/deployment.md`.

## API

- `GET /manifest.webmanifest` i `GET /app-icon/{hash}-{size}.png`: fora de `/api/v1`, públics, sense galetes.
- `GET /api/v1/settings/public` afegeix `appShortName` i `appIcons` (adreces). `GET|PATCH /api/v1/settings` afegeixen
  `appShortName` (fins a 12 caràcters, nul·lable).
- `PUT /api/v1/settings/app-icon` (`{ png512, png192, png180, maskable512 }`) i `DELETE /api/v1/settings/app-icon`:
  només administració amb sessió; auditats. Errors: `invalid_icon` (no és PNG o la mida no és la dita), `icon_too_large`.
- `GET /api/v1/push/config` → `{ enabled, publicKey }`.
- `GET /api/v1/me/push-subscriptions` → `id`, `label`, `createdAt`, `lastSuccessAt`, `current` (és aquest dispositiu).
  Mai `endpoint` ni claus.
- `POST /api/v1/me/push-subscriptions` (`{ endpoint, keys: { p256dh, auth }, label? }`): registra o actualitza per
  `endpoint` (idempotent); `personOnly`; un client rep `403`. Errors: `push_not_configured`,
  `push_endpoint_not_allowed`, `invalid_subscription_keys`.
- `DELETE /api/v1/me/push-subscriptions/{id}` (`confirm: 'destructive'`) · `POST …/{id}/test`.
- `GET /api/v1/me/notification-preferences` i `PUT …/{kind}` porten i accepten `push` (canvi additiu).
- Les rutes noves `auth: 'any'`, internes i JSON surten com a eines MCP: cal revisar-ne `summary` i `errors`.

## Schema

Migració nova, no destructiva:
- `instance_settings`: `app_short_name text`, `app_icon_hash text`, `app_icon_updated_at timestamptz` (nul·lables). Els
  PNG, al volum de fitxers (`FILES_DIR/app-icon/`).
- `push_subscriptions`: `id`, `user_id` (FK, cascada), `session_id` (FK, cascada), `endpoint` (únic), `p256dh`, `auth`,
  `label`, `last_success_at`, `last_error`, marques de temps.
- `push_outbox`: `id`, `notification_id` (FK, cascada), `subscription_id` (FK, cascada), `status`
  (`pending` | `sent` | `failed` | `gone`), `attempts`, `next_attempt_at`, `expires_at`, `last_error`, `sent_at`.
- `notification_preferences.push boolean` (nul·lable).

## Behaviors

Per ordre de risc:
1. **Cap dada privada al dispositiu:** el worker només desa `/offline`; no intercepta `/api/**`, `/_nuxt/**` ni
   fitxers, i mai desa HTML d'una persona.
2. **Privadesa del push:** el text és el titular de l'avís (nom del recurs, mai contingut) i només per a qui ja rep
   l'avís. L'`endpoint` i les claus no surten als logs ni a cap resposta. Només s'envia a la llista tancada
   d'amfitrions, amb `safeFetch` i sense redireccions.
3. **Push opcional:** sense claus VAPID no surt cap petició cap a tercers, les rutes responen `push_not_configured`,
   la UI ho diu i la resta funciona igual.
4. **Permisos:** la icona, només administració amb sessió; cadascú veu i treu només els seus dispositius; un client o
   un agent no en pot registrar; desactivar un compte treu totes les seves subscripcions.
5. **Cicle de vida:** tancar o revocar la sessió treu la subscripció; un `404` o `410` del servei de push l'esborra; a
   iOS l'app comprova la subscripció cada cop que s'obre.
6. **Manifest públic i igual per a tothom:** res que depengui de qui el demana; cap nom intern a les dreceres.
7. **El servidor mana en el temps:** sense xarxa, iniciar o aturar falla amb l'error de sempre i no canvia res en
   local; en tornar, es rellegeix `GET /timer`.
8. **Res no es perd:** la franja no substitueix els errors de cada llista; la recàrrega en tornar la xarxa i l'avís de
   versió nova no descarten formularis amb canvis.
9. **Lliurament de millor esforç:** la cua reintenta amb espera i caduca (`TTL` de 24 h; 1 h per a la sessió massa
   llarga); la campaneta continua sent la referència.
10. **Rendiment:** el worker es registra després de la càrrega i segons `PWA_WORKER`; la mesura queda a
    `docs/verification.md`.
11. **Accessibilitat:** franges amb `role="status"`, text i icona; instal·lació, icona i avisos per teclat; 375 px.

## Build tickets

### OR-1 — Manifest i instal·lació

- **Goal:** que l'app es pugui instal·lar amb la identitat per defecte.
- **Scope:** ruta del manifest (nom de marca, colors de superfície, `start_url`, dreceres); icones per defecte de
  Whitespring; enllaços al `<head>` (manifest, `apple-touch-icon`, favicon, `theme-color`); «Instal·la l'app» amb botó
  o passos, també al portal; amagat en mode instal·lat.
- **Deps:** cap.
- **Done means:** Chrome ofereix instal·lar l'app i el panell *Application* no hi troba errors; al Mac s'obre a «Avui»
  en finestra pròpia amb la marca de Whitespring i les quatre dreceres.
- **Checklist:** `tests/app-identity.test.ts` (manifest públic, sense res d'usuari); e2e (enllaços al `<head>`, entrada
  d'instal·lació); tipus.

### OR-2 — Icona i nom curt de la instal·lació

- **Goal:** que cada empresa tingui la seva icona i el seu nom sense tocar el codi.
- **Scope:** migració; `appShortName`; pujar i treure la icona (validació de PNG, límit, hash, auditoria); servir-la
  en públic; formulari a Configuració amb les mides fetes al navegador i vista prèvia; text d'ajuda sobre les apps ja
  instal·lades.
- **Deps:** OR-1.
- **Done means:** una administradora puja una imatge quadrada i el manifest, el favicon i la icona d'iOS la porten;
  treure-la torna a la marca de Whitespring; un fitxer que no és PNG de la mida dita es rebutja.
- **Checklist:** proves (permisos, validació, hash nou en canviar, auditoria); `contracts.test`; e2e; tipus.

### OR-3 — Sense connexió amb l'app oberta, versió nova i insígnia

- **Goal:** que l'app digui què passa quan cau la xarxa o hi ha una versió nova.
- **Scope:** `useConnectivity` (esdeveniments i errors de xarxa, comprovació amb `/health`); franja; recàrrega de dades
  en tornar; franja de versió nova amb `useUnsaved`; insígnia des de la campaneta; als dos layouts.
- **Deps:** cap.
- **Done means:** tallant la xarxa surt la franja i el formulari obert conserva el text; en tornar, la franja marxa i
  les llistes es recarreguen soles; amb avisos sense llegir, la icona porta el número.
- **Checklist:** e2e amb la xarxa tallada (escriptori i 375 px, intern i portal); proves del composable; tipus.

### OR-4 — Service worker, pàgina «Sense connexió» i mesura

- **Goal:** tenir la pàgina pròpia sense xarxa i saber què costa.
- **Scope:** `public/sw.js` només amb navegacions; `/offline`; registre segons `PWA_WORKER`; mesura en un iPhone real
  amb worker i sense; valor per defecte de `PWA_WORKER` segons el resultat.
- **Deps:** OR-1.
- **Done means:** obrint l'app instal·lada sense xarxa es veu «Sense connexió» i es recupera en tornar; la memòria cau
  del worker només conté `/offline`; la mesura i el valor triat són a `docs/verification.md`.
- **Checklist:** e2e amb el build de producció (pàgina sense xarxa, contingut de la memòria cau); mesura manual; tipus.

### OR-5 — Push al servidor

- **Goal:** poder enviar un push xifrat sense cap dependència.
- **Scope:** VAPID (JWT ES256) i xifrat `aes128gcm` amb `node:crypto`; llista d'amfitrions i `safeFetch`; `push_outbox`
  amb reintents i caducitat al planificador; ordre `whitespring-vapid`; `GET /push/config`; estat a Integracions.
- **Deps:** cap.
- **Done means:** el xifrat reprodueix els vectors de l'RFC 8291; sense claus no surt cap petició; un `endpoint` fora
  de la llista es rebutja; un `410` marca la subscripció com a desapareguda.
- **Checklist:** `tests/push-crypto.test.ts` (vectors dels RFC 8291 i 8292), `tests/push.test.ts` (llista, cua,
  reintents, logs sense `endpoint`); `contracts.test`; tipus.

### OR-6 — Dispositius i preferències

- **Goal:** que cada persona tingui els seus dispositius i triï què rep.
- **Scope:** migració; registrar, llistar, treure i provar dispositius; lligam amb la sessió; `push` per tipus amb els
  valors per defecte; `notify()` encua per a cada dispositiu amb el tipus activat; auditoria; `confirm: 'destructive'`.
- **Deps:** OR-5.
- **Done means:** per API una persona registra un dispositiu, apaga un tipus i deixa de rebre'l; un client i un agent
  no en poden registrar; tancar la sessió treu la subscripció.
- **Checklist:** `tests/push-subscriptions.test.ts`, `api-access`, `assistant.test` (llista de destructives),
  `contracts.test`; tipus.

### OR-7 — Push a la interfície

- **Goal:** activar-lo i rebre'l des de l'app.
- **Scope:** Configuració → Avisos (activar en aquest dispositiu, dispositius, prova, interruptors per tipus;
  explicació a iOS i quan no està configurat); `push`, `notificationclick` i `pushsubscriptionchange` al worker; JSON
  declaratiu per a Safari; insígnia al push; comprovació de la subscripció en obrir.
- **Deps:** OR-4, OR-6.
- **Done means:** en un iPhone amb l'app instal·lada i en un Mac, activar les notificacions i assignar una tasca fa
  arribar l'avís amb el seu titular, i tocar-lo obre la tasca.
- **Checklist:** e2e de la pantalla (amb el push simulat); prova manual en dispositius reals; tipus.

### OR-8 — Accessibilitat

- **Goal:** complir A19.
- **Scope:** axe a les vistes noves (clar i fosc, escriptori i 375 px); instal·lació, icona i avisos només amb teclat;
  franges anunciades.
- **Deps:** OR-1–OR-7.
- **Done means:** 0 violacions i els recorreguts es fan amb teclat.
- **Checklist:** `e2e/a11y.spec.ts`, `e2e/installable.spec.ts › keyboard only`.

### OR-9 — Docs i verificació

- **Goal:** `docs/` al dia i la versió provada on es farà servir.
- **Scope:** `product-spec.md`, `integrations.md` (push i tercers), `permissions.md`, `data-model.md`, `decisions.md`,
  `deployment.md` (variables, claus VAPID, compressió al proxy), `verification.md`, `AGENTS.md` (stack i invariants);
  proves en un iPhone i un Mac reals: sessió a iOS, push, insígnia, pàgina sense xarxa, OAuth de Google Calendar des
  de l'app instal·lada, «Afegeix al Dock» i Chrome; la suite e2e sencera.
- **Deps:** OR-1–OR-8.
- **Done means:** els docs descriuen l'app instal·lable tal com funciona i cada prova en dispositiu real té el seu
  resultat anotat.
- **Checklist:** `bun run test`, `bun run typecheck`, `bun run build && bun run test:e2e`.
