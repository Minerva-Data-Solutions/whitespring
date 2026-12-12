# Changelog — v0.36.6

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **construïda** (pendent de publicar).

## [0.36.6] — 2026-12-11

### Changed

- **⌘K tolera errors de teclejar:** a les paraules de 5 lletres o més, «formulri» troba «Formulari…»,
  «contatce» troba «contacte» i «fomulari valdacio» troba «Formulari … validació» (cada paraula per separat). Les
  coincidències aproximades surten sempre després de les exactes, i només es busquen si les exactes no omplen la llista;
  les paraules més curtes continuen sent literals.
- **Paraules en qualsevol ordre:** «validacio formulari» troba «Formulari de contacte amb validació».
- **Tasques, el que és viu primer:** en curs, després pendents i preparades, bloquejades, i a baix en revisió, fetes i
  cancel·lades. Dins de cada estat, el títol que millor coincideix i després la tasca tocada més recentment. En surten
  fins a 10.
- **Clients:** primer els actius, després els que tenen una proposta enviada, en conversa, potencials, en pausa i
  perduts; els inactius al final. La paleta ensenya l'etapa al costat del nom.
- **Projectes:** primer els actius; la paleta ensenya l'estat quan no ho són.
- **Més ràpida:** índexs de trigrames a PostgreSQL; la paleta espera menys (60 ms), cancel·la la petició anterior,
  recorda les respostes mentre és oberta i ja no es buida a cada tecla: s'estreny amb les files que encara coincideixen.
- **API:** `GET /api/v1/search` (i l'eina MCP `search`) afegeix `status` i `stage` als clients i `status` als
  projectes; el resum del contracte explica l'ordre i la tolerància.

### Operació

- La migració 0055 instal·la l'extensió `pg_trgm` (contrib, a la imatge oficial de PostgreSQL, com `unaccent`). Si la
  base de dades no la té, la migració s'atura amb un missatge clar.
