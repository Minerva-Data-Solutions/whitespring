## Question

Què pot fer avui una PWA instal·lada a iOS, Android, macOS i Windows: com s'instal·la, què rep (finestra, icona, dreceres, insígnia, push), si pot tenir widgets, quins límits té una app amb sessió (emmagatzematge, galetes, sessió separada del navegador) i com li arriben les actualitzacions?

## Done means

Hi ha un asset amb fonts primàries que respon les preguntes per plataforma i diu què es pot prometre i què no.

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

Recerca feta (2026-12-01): [asset](../assets/01-que-pot-fer-una-pwa-a-cada-plataforma.md). Res provat en dispositius
reals. UNVERIFIED: si una PWA de Chromium comparteix sessió amb el navegador (s'espera que sí), com s'actualitza el
manifest a les web apps de Safari a macOS, i l'estat a la UE després del març de 2024.

- **Instal·lar:** cal HTTPS i, a Chrome i Edge, un manifest (nom, icones de 192 i 512 px, `start_url`, `display`). El
  service worker **no** cal per instal·lar. A iOS, iPadOS i Safari de macOS la instal·lació és sempre manual; només
  Chrome i Edge tenen botó programàtic.
- **Widgets:** no a iOS, iPadOS, macOS ni Android. A Windows 11 només amb Edge, experimental, amb Adaptive Cards i
  descrit com a distribuït amb un paquet de la Microsoft Store: no encaixa amb una instal·lació per empresa.
- **Alternatives, no uniformes:** dreceres de la icona a tot arreu menys a iOS; insígnia a iOS, macOS i Windows, no a
  Android ni a Linux; push a tot arreu, però a iOS només amb l'app a la pantalla d'inici.
- **Sessió:** a iOS l'app instal·lada no comparteix sessió amb Safari (cal tornar a entrar); a macOS, Safari copia les
  galetes un sol cop en crear-la. La regla dels 7 dies de Safari no toca la galeta de sessió.
- **Fora de l'àmbit:** els enllaços externs s'obren en un navegador intern; a iOS `window.open()` retorna `null`. Cal
  provar la connexió OAuth de Google Calendar des de l'app instal·lada.
- **Segon pla:** Safari no té Background Sync ni Periodic Sync.
- **Actualitzacions:** el service worker es comprova a cada navegació; el nom i la icona no s'actualitzen sols (a iOS
  cal reinstal·lar; a Chrome la persona ho accepta, i la URL de la icona ha de canviar).
- **Proposta INICIAL:** manifest servit pel servidor amb `id` estable, nom, icones, colors i `shortcuts`; sense
  `widgets` ni la resta d'extres; botó «Instal·la» on es pot i passos escrits a iOS i Safari.
