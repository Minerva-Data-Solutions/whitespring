## Question

Què cal a cada plataforma per tenir un widget del temporitzador (veure'l i aturar-lo) i una app nativa: quin codi natiu és inevitable, què costen els embolcalls (Tauri, Capacitor), què diuen les botigues d'una app que obre un servidor propi de cada empresa, i quins costos fixos hi ha?

## Done means

Hi ha un asset amb fonts primàries, les opcions ordenades per esforç i una proposta de camí després de la PWA.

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

Recerca feta (2026-12-01): [asset](../assets/04-widgets-i-apps-natives.md). Les xifres d'esforç són estimacions de la
recerca, no fets. UNVERIFIED: si el widget d'una PWA a Windows funciona sense la Microsoft Store, si Capacitor i Tauri
conserven una extensió de widget afegida a mà, la inscripció d'una empresa andorrana al programa d'Apple, i si Apple o
Google tenen una posició escrita sobre apps que demanen l'adreça d'un servidor propi.

- **Què demana un widget del temporitzador:** iOS i iPadOS, una app nativa amb una extensió WidgetKit en Swift (botons
  des d'iOS 17; Live Activity de fins a 8 h); Android, un widget en Kotlin i una notificació en curs amb cronòmetre i
  accions; macOS, WidgetKit o una icona a la barra de menús (el widget de l'iPhone ja es veu al Mac per Continuïtat).
- **El comptador corre sol;** el problema és el desfasament quan el temporitzador s'atura des d'un altre lloc (a iOS,
  40–70 refrescos al dia sense push).
- **Els embolcalls no estalvien el codi natiu del widget:** Capacitor diu que carregar una adreça remota no és per a
  producció; Tauri diu que no suporta SSR; TWA i PWABuilder empaqueten un sol domini, i aquí n'hi ha un per empresa.
- **Botigues:** Apple demana més que una web empaquetada (4.2) i un compte de demostració amb servidor engegat (2.1).
  Nextcloud i Home Assistant mostren que «posa l'adreça del teu servidor» s'accepta quan hi ha funció nativa.
- **Costos fixos:** Apple 99 USD l'any (organització: entitat legal i D-U-N-S); Google Play 25 USD un cop; Microsoft
  Store sense quota.
- **Push natiu:** APNs i FCM són de qui publica l'app, no de cada instal·lació: cal un servei central de relleu, o cap
  push. És una dependència externa.
- **Inici de sessió:** l'OAuth actual només accepta redireccions `https` o locals; una app nativa necessitaria un
  esquema propi o un token `ws_…` llegit amb un codi QR.
- **Camí més barat creïble (estimació):** una app companya petita (sessió, temporitzador i widget) contra
  `/api/v1/timer`, amb la PWA com a app principal: iOS 4–6 setmanes d'una persona, Android 3–5, Mac 1–2 més, relleu de
  push 2–3 més.
- **Proposta INICIAL:** primer esprémer la PWA; després, app companya a iOS si l'equip fa servir iPhone (per TestFlight
  intern) o a Android si no; començar sense push; no fer embolcalls amb l'app a dins.
- **Passa a [Apps natives i widgets després de la PWA](./09-apps-natives-i-widgets-despres-de-la-pwa.md):** quins
  dispositius fa servir l'equip, a nom de qui es publica, i si s'accepta un relleu de push i una instància de
  demostració.
