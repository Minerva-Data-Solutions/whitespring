## Question

Com es reparteix i com es manté: a mà dia per dia, uniforme entre una data d'inici i el venciment, només dies laborables (i quins), o automàtic segons el que la persona ja té planificat? Què passa quan canvia el total, el venciment o la persona, quan passa un dia sense haver-hi treballat, i quan les hores registrades superen les del dia?

## Done means

Hi ha decidit com es crea el repartiment, què es recalcula sol i què no, i què es fa amb els dies passats i amb les hores ja registrades.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-18)

## Blocked by

- [Què és un repartiment](./02-que-es-un-repartiment.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

> **Invalidat (2026-11-19).** El propietari ha aclarit que la petició no és planificar hores per dies sinó **registrar
> temps oblidat** repartit en dies, amb hora d'inici (vegeu el [mapa](../map.md#notes)). Aquesta resposta queda com a
> registre i no s'aplica.

CONFIRMAT pel propietari (2026-11-18):

- **«Reparteix» i després a mà.** Un botó reparteix el que falta per igual, de dilluns a divendres, entre avui i el
  venciment, en trams de 15 minuts. Després cada dia es pot canviar a mà.
- **Res es recalcula sol.** Si canvien l'estimació, el venciment o la persona responsable, la fitxa diu què no quadra
  («2 dies després del venciment», «eren d'una altra persona», «repartit 10 h de 12 h») i ofereix «Torna a repartir»
  només els dies que queden.
- **Els dies passats es queden com eren.** No s'editen ni es mouen sols. Les hores no fetes només es mouen amb «Torna
  a repartir», que les posa als dies que queden.
- **Les hores registrades van a part.** No redueixen el pla de cap dia. La fitxa mostra l'estimació, el repartit i el
  fet, i «queden» = estimació − fet, només si hi ha estimació.

INICIAL (proposta, ajustable):

- «Reparteix» i «Torna a repartir» són la mateixa acció: substitueixen els dies d'avui endavant i no toquen els
  passats. El que es reparteix és «queden» (estimació − fet). Sense estimació, la persona hi escriu el total. El
  resultat es mostra abans de desar (`dryRun`), i els minuts que sobren de l'arrodoniment van al primer dia perquè la
  suma quadri exacta.
- Sense venciment, «fins a» és obligatori (per defecte, 5 dies laborables). Un venciment passat o d'avui ho reparteix
  tot avui, i la fitxa ho diu.
- A mà es poden posar hores en caps de setmana. No hi ha calendari de festius ni capacitat per persona a la v0.14.0:
  els festius es treuen a mà.
- Una tasca feta o cancel·lada conserva els dies, però els futurs deixen de comptar a la càrrega. Si es reobre, tornen
  a comptar.

