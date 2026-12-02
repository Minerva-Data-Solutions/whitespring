## Question

Què fa l'app instal·lada quan no hi ha connexió: només ho diu, deixa llegir el darrer que s'ha vist, o també deixa escriure (i el temporitzador)? I què passa amb el que s'ha escrit quan torna la connexió?

## Done means

Està decidit què es pot fer sense connexió i què no, i com ho veu la persona, sense trencar les regles del temps (rellotge del servidor, cap solapament).

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-01)

## Blocked by

- [Què pot fer una PWA a cada plataforma](./01-que-pot-fer-una-pwa-a-cada-plataforma.md)
- [Service worker i manifest amb Nuxt](./02-service-worker-i-manifest-amb-nuxt.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-01):

- **Sense connexió, l'app només ho diu.** No es desa cap dada al dispositiu, no es pot llegir res d'antic i no es pot
  escriure res per enviar-ho després. El servidor continua manant en temps i permisos.
- **Obrir l'app o canviar de pàgina sense xarxa:** una pàgina pròpia «Sense connexió» amb un botó per tornar-ho a
  provar. Demana un service worker mínim (només navegacions; res d'HTML, d'API ni de fitxers del build, com proposa la
  [recerca 02](./02-service-worker-i-manifest-amb-nuxt.md)).
- **El worker entra amb un llindar mesurat:** es mesura en un mòbil real quant triga a obrir-se l'app amb worker i sense.
  Si amb worker és més de **100 ms** més lenta, la v0.25.0 surt sense worker i sense connexió es veu la pàgina del
  navegador.
- **Amb l'app oberta:** una franja «Sense connexió» a dalt mentre no hi ha xarxa. Quan torna, desapareix i les dades es
  tornen a carregar soles. Els formularis segueixen com ara: conserven el que s'ha escrit i es pot reintentar
  (`e2e/resilience.spec.ts`). No es desactiva cap botó.

INICIAL (ajustable):

- **Temporitzador:** el comptador segueix pintant des de la marca d'inici del servidor (la sessió continua al servidor
  amb xarxa o sense). Iniciar, aturar o canviar sense xarxa falla amb l'error de sempre i no canvia res en local. En
  tornar la xarxa, es torna a llegir `GET /timer`.
- **Quan es considera que no hi ha xarxa:** `navigator.onLine` sol no és fiable (diu que sí en una xarxa sense
  internet). La franja surt amb l'esdeveniment `offline` o quan una petició falla per xarxa (no per un error HTTP), i
  marxa quan una petició torna a respondre (`/health` després de l'esdeveniment `online`).
- **Pàgina «Sense connexió»:** autònoma (no necessita `/_nuxt/`), amb el nom de la instal·lació, textos d'i18n, el botó
  i un reintent automàtic quan torna la xarxa. Cap dada de la persona.
- **Mesura:** la mediana de diverses obertures en fred en un mòbil real, amb `workerStart` i `fetchStart`, com descriu
  la recerca 02; el resultat va a `docs/verification.md`.
- **Portal de client:** el mateix comportament (franja i pàgina), perquè no mostra cap dada.
- **Accessibilitat:** la franja és un `role="status"` amb text i icona, no només color.
- **API i agents:** res de nou; no hi ha cap ruta ni regla nova.

Revisat pel propietari el mateix dia, a [Notificacions push](./06-notificacions-push.md): hi ha push i mana sobre el
llindar. Si la mesura supera els 100 ms, el worker es registra només als dispositius amb el push activat (INICIAL), i
la resta veuen la pàgina del navegador quan no hi ha xarxa. La mesura es fa i s'anota igualment.

Conseqüències:

- [Notificacions push](./06-notificacions-push.md) necessita el mateix worker (decidit després: vegeu la revisió).
- Llegir l'últim que s'ha vist i escriure sense connexió passen a «Fora d'abast» del mapa.
