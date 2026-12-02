## Question

Després de la PWA, es fan apps natives o widgets? Si sí: quina opció (widget de Windows des del manifest, app petita només amb el widget, embolcall amb l'app a dins), a quina plataforma primer i quan?

## Done means

Està decidit si hi haurà un mapa nou per a natives i widgets, amb quina opció i plataforma primer, o si es descarta de moment.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-01)

## Blocked by

- [Widgets i apps natives](./04-widgets-i-apps-natives.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-01):

- **Es decideix amb ús real.** Ara no s'obre cap mapa d'apps natives ni de widgets. L'equip fa servir la PWA
  (dreceres, insígnia i push) i, si el widget del temporitzador es troba a faltar de debò, llavors s'obre un mapa nou.
- **Dispositius de l'equip:** iPhone i Mac. Ni Android ni Windows.

INICIAL (ajustable):

- **Si es fa, quina opció i on primer:** una app companya petita (inici de sessió, temporitzador i widget) contra
  `/api/v1/timer`, amb la PWA com a app principal. Primer iOS, en Swift; el mateix codi dona després el widget i la
  icona de la barra de menús del Mac, i el widget de l'iPhone ja es veu al Mac per Continuïtat. Android i Windows no
  es plantegen. Els embolcalls amb l'app a dins (Tauri, Capacitor) i les apps natives completes queden descartats
  ([recerca 04](./04-widgets-i-apps-natives.md)).
- **Quan es torna a mirar:** unes quatre setmanes després de publicar la v0.25.0, amb el que l'equip hagi trobat a
  faltar. Apuntat a `product/backlog.md`.
- **Res natiu a la v0.25.0:** tampoc es prepara l'API per a clients natius; `/api/v1/timer` ja dona el que caldria.
- **El que el mapa nou hauria de decidir, si s'obre:** a nom de qui es publica i si una empresa andorrana es pot
  inscriure al programa d'Apple (UNVERIFIED a la recerca); com inicia sessió una app nativa (redirecció OAuth amb
  esquema propi o un token llegit amb un codi QR); començar sense push natiu (el relleu central és una dependència
  externa); primera entrega per TestFlight intern; i la instància de demostració que demana la revisió d'Apple.

Conseqüència per a la v0.25.0: amb iPhone i Mac, les dreceres de la icona només es veuen al Mac (iOS no en té), la
insígnia funciona a tots dos, i les proves en dispositius reals són a l'iPhone (Safari) i al Mac (Safari «Add to
Dock» i Chrome).
