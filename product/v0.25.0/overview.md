# v0.25.0 — App instal·lable a l'escriptori i al mòbil

**Tema:** Whitespring s'instal·la des del navegador a Mac, Windows, iPhone, iPad i Android amb la icona i el nom de
cada instal·lació, diu quan no hi ha connexió i pot avisar amb notificacions push; el mateix per API.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `installable-app` | [mapa](../plans/installable-app/map.md) | [brief](../features/installable-app.md) | [spec](../specs/installable-app.md) |

**Estat:** construïda i sense publicar. Falten les proves en dispositius reals i la mesura del service worker
([verification](../../docs/verification.md)); `PWA_WORKER` queda en `push` fins que es mesuri.

## Constraints

- Cap dada privada al dispositiu: el service worker només desa la pàgina «Sense connexió».
- El push és opcional i apagat sense claus VAPID. Amb el push activat, els avisos passen xifrats pels servidors
  d'Apple, Google, Mozilla o Microsoft (acceptat pel propietari, 2026-12-01).
- Sense dependències noves. Res d'una empresa concreta al codi.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- Avisos i preferències per persona (v0.5.0), configuració de marca, `server/services/net.ts` (v0.8.2) i `useUnsaved`
  (v0.24.0).
- Es construeix després de la v0.24.0. La salut dels projectes passa a la v0.26.0.

## Fora

- Apps natives, botigues i widgets (es torna a mirar amb ús real); push per als clients del portal.
