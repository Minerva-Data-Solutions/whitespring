## Question

Com es diu i quina icona té l'app instal·lada a cada instal·lació: d'on surt la icona (avui només hi ha una URL de logotip), què passa si l'empresa no en posa cap, i quins colors fa servir la finestra?

## Done means

Està decidit d'on surten el nom, la icona i els colors de l'app instal·lada, i què es mostra per defecte, sense res d'una empresa concreta al codi.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-01)

## Blocked by

- [Service worker i manifest amb Nuxt](./02-service-worker-i-manifest-amb-nuxt.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-01):

- **Icona:** la puja l'administració a Configuració, com una imatge quadrada, i l'app en fa les mides que calen. Si no
  se'n puja cap, la icona és la marca neutra de Whitespring (la W de `BrandMark`). Res d'una empresa concreta al codi.
- **Colors de la finestra:** el to de la superfície de l'app (la capçalera clara, i el fosc en mode fosc), perquè la
  barra de títol i la barra d'estat es fonguin amb l'app. El color de marca no s'hi fa servir.

INICIAL (ajustable):

- **Nom:** `name` és el nom de marca de la instal·lació (`brandName`). Sota la icona del mòbil hi caben uns 12
  caràcters, així que hi ha un camp nou i opcional, «Nom curt de l'app», que per defecte és el nom de marca.
- **Pujada:** PNG, JPEG o WebP quadrat d'almenys 512 px. El navegador de l'administració en genera els PNG de 512, 192
  i 180 px (aquest per a iOS) i una versió «maskable» amb la icona al 80 % sobre el to de la superfície; el servidor
  comprova que són PNG de la mida dita i en limita el pes. No s'accepta SVG. Cap dependència nova.
- **On viu:** al volum de fitxers, amb les metadades a la configuració de la instal·lació. Se serveix sense sessió
  (la demanen la pàgina d'inici de sessió i el sistema operatiu), en una adreça que canvia quan canvia la icona.
- **Per defecte:** PNG de la marca de Whitespring a `public/`.
- **Favicon:** la mateixa icona, també a la pestanya del navegador (avui no n'hi ha cap).
- **Colors exactes:** `theme_color` i `background_color` del manifest, `#fbf8f2`; `<meta name="theme-color">` amb el fosc
  `#24211e` quan el sistema va en mode fosc. Si canvia la paleta de `main.css`, canvien amb ella.
- **Permís i API:** pujar o treure la icona, com la resta de la configuració: només l'administració amb sessió
  (`auth: 'session'`, `adminOnly`), per `/api/v1`, i auditat. Treure-la torna a la marca de Whitespring.
- **Avís a la pantalla:** una app ja instal·lada no canvia de nom ni d'icona sola (a iOS cal reinstal·lar-la; a Chrome
  la persona ho ha d'acceptar). Ho diu el text d'ajuda del camp.
- **El logotip de dins l'app** (`logoUrl`, a la capçalera del menú) queda com ara.

PENDENT:

- Nom i icona del portal de client: a [El portal de client també s'instal·la?](./08-el-portal-de-client-tambe-s-instal-la.md).
