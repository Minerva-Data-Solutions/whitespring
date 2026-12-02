## Question

Com es fa la capa PWA en una app Nuxt 4 amb SSR i sessió: quin service worker mínim (què desa i què no), com s'actualitza amb cada desplegament, com se serveix un manifest amb el nom, la icona i els colors de cada instal·lació, si el personal i el portal poden ser dues apps al mateix domini, i si val més escriure-ho a mà o fer servir `@vite-pwa/nuxt`?

## Done means

Hi ha un asset amb fonts primàries, una recomanació (a mà o mòdul) i una proposta de fitxers, estratègies de memòria cau i mesures de rendiment.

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

Recerca feta (2026-12-01): [asset](../assets/02-service-worker-i-manifest-amb-nuxt.md). Res executat ni mesurat per la
recerca. UNVERIFIED: el cost real del worker al mòbil, si Chrome d'escriptori actualitza la icona d'una app
instal·lada, les icones SVG al manifest a Android i iOS, i `@vite-pwa/nuxt` 2.x amb Nuxt 4.6.4.

- **Escrit a mà, no `@vite-pwa/nuxt`:** el mòdul serveix per desar els fitxers del build i per a un manifest fix; aquí
  el manifest surt de la configuració de cada instal·lació i no hi ha res a desar. La 2.0.x té dues setmanes i demana
  `@nuxt/kit ^4.7.0` (el repositori fixa Nuxt 4.6.4).
- **El service worker no cal per instal·lar i no fa l'app més ràpida:** `/_nuxt/` ja surt amb
  `max-age=31536000, immutable`, l'HTML porta dades de la persona i l'API és `no-store`. Només aporta una pàgina
  «sense connexió» pròpia i la base per al push. Arrencar-lo costa uns 50 ms a l'escriptori i uns 250 ms al mòbil
  (web.dev): cal mesurar-ho.
- **Si n'hi ha, mínim:** `public/sw.js`, només navegacions (xarxa amb *navigation preload*; si falla, `/offline`
  desada). No toca `/api/**`, `/_nuxt/**` ni fitxers. Sense versions ni avisos: `skipWaiting` i `clients.claim`.
  L'avís de versió nova surt del que Nuxt ja porta (`app:manifest:update`).
- **Manifest:** ruta Nitro `/manifest.webmanifest` amb la configuració pública (nom, colors), pública i sense galetes.
- **Icona:** `logoUrl` no serveix (forma desconeguda). Opcions sense dependències: (A) icones neutres de Whitespring a
  `public/`; (B) un PNG quadrat pujat per l'administració; (C) una icona generada (lletra en SVG, o PNG llis amb
  `node:zlib`). `sharp` (libvips, LGPL), `@resvg/resvg-js` i `satori` (MPL-2.0) no encaixen amb la regla de llicències.
- **Personal i portal al mateix domini:** dues apps són possibles amb `id` diferents, però web.dev ho desaconsella i
  `/login` queda fora de l'àmbit del portal. Proposta: una sola app (`scope` `/`, `start_url` `/today`); el client ja
  és redirigit a `/portal`.
- **Troballa de rendiment, comprovada a producció (2026-12-01):** whitespring.app serveix el JavaScript i l'HTML
  **sense comprimir** (un fitxer de 214 KB que amb gzip en faria 75 i amb brotli 66; cap `Content-Encoding`).
  `compressPublicAssets` no està activat i Traefik no comprimeix. Arreglar-ho estalvia més que qualsevol worker.
- **Mesura:** Lighthouse ja no té categoria PWA (12.0); es comprova al panell *Application* de DevTools i comparant
  `workerStart` amb i sense worker.
- **Passen a decisió:** [Identitat de l'app instal·lada](./07-identitat-de-l-app-instal-lada.md) (opció d'icona),
  [El portal de client també s'instal·la?](./08-el-portal-de-client-tambe-s-instal-la.md) (una app o dues) i
  [Què funciona sense connexió](./05-que-funciona-sense-connexio.md) (si hi ha worker a la v0.25.0).
