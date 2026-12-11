## Question

Com és la materialització: quan es tria la plantilla, què es pot editar abans de crear (inici, dates, marges, tasques, rols), en quin estat neix el projecte i com es lliga amb el pressupost acceptat.

## Done means

Està decidit el recorregut des de guanyar l'oferta fins al projecte creat.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-11)

## Blocked by

- [Què és una oferta i com es diu](./02-que-es-una-oferta-i-com-es-diu.md)
- [Què afegeix una plantilla de servei](./03-que-afegeix-una-plantilla-de-servei.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer
CONFIRMAT pel propietari (2026-12-11: «agafar les de per defecte»):

- **Quan:** la plantilla es tria en crear l'oferta (opcional) i es pot canviar fins a guanyar-la; en guanyar surt triada.
- **«Prepara el projecte»:** data d'inici, línia de temps de fases i tasques amb les dates calculades, canviar la data o
  el marge de qualsevol tasca (les següents es recalculen), afegir, treure o reanomenar tasques, persona per rol. Tot amb
  teclat, sense arrossegar; «Crea» és tot o res (`Idempotency-Key`).
- **Estat en néixer:** actiu si té data d'inici; esborrany si no.
- **Pressupost i oferta:** acceptar el pressupost ofereix guanyar l'oferta, i guanyar-la ofereix marcar el pressupost
  acceptat; mai sol.
