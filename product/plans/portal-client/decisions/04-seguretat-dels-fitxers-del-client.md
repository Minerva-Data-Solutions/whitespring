## Question

Quins riscos afegeix acceptar fitxers d'usuaris externs (programari maliciós, fitxers trampa, ompliment del disc) i quines opcions hi ha sense dependència externa obligatòria: detecció per contingut (ja existent), descàrrega sempre com a adjunt, quotes, i un antivirus opcional (p. ex. ClamAV com a contenidor separat) amb la seva llicència i cost d'operació?

## Done means

Asset amb riscos, opcions i recomanació basada en fonts primàries (llicències, imatges, mida, actualització de signatures) a punt per decidir el tiquet de pujades.

## Type

research

## Status

closed

## Claimed by

Claude (subagent de recerca, 2026-11-10)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

Asset: [04-seguretat-dels-fitxers-del-client](../assets/04-seguretat-dels-fitxers-del-client.md)

## Answer

Recerca feta (2026-11-10), vegeu l'asset. Resum de la proposta, que el propietari decideix al tiquet [Pujades del client](./03-pujades-del-client.md):
- **A, sense antivirus:** llista blanca estricta per als fitxers del client (sense ZIP genèric ni Office amb macros `.docm/.xlsm/.pptm`; text només `txt/md/csv`), descàrrega sempre com a adjunt amb `sandbox` (ja hi és), quota per compte, comprovació d'espai lliure, límit de ritme a la pujada del portal i fitxers que neixen pendents de revisió.
- **B, recomanada:** A + ClamAV **opcional** (contenidor separat en un perfil de Compose, `clamav/clamav:1.4_base` LTS fixat, client INSTREAM propi activat per `CLAMD_HOST`). En un procés separat, la GPL-2.0 de ClamAV no afecta l'Apache-2.0 de Whitespring (FAQ de la FSF, «mere aggregation»; sense revisió jurídica). Demana 3–4 GiB de RAM i internet per a les signatures.
- **C, antivirus obligatori:** descartada (dependència externa obligatòria, contra AGENTS.md).
- Forats d'avui, també per a les pujades internes: s'accepta qualsevol ZIP (macros incloses), no hi ha quota ni límit de ritme a les sessions de navegador, i l'EXIF no es neteja.
