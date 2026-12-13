# Autorització de l’emissió i de l’enviament

## Question

Com s’autoritza i es revoca l’automatització d’un contracte? Ja està confirmat que es pot emetre automàticament
i que l’enviament automàtic del PDF al client exigeix autorització humana per contracte.

- **INICIAL.** Començar en esborrany. Permetre activar l’emissió sola o amb enviament, amb vista prèvia de la
  primera quota, condicions, destinataris i text del correu. Diferenciar data d’alta i primera execució.
- Determinar què pot preparar un agent i què proposa amb `approval: 'accounting'`. Cap canvi fet per un agent
  pot ampliar indirectament allò autoritzat. Distingir a l’auditoria qui ho proposa, qui ho aprova i qui ho executa.
- Si canvien el correu de facturació, el preu, els extres, el compte bancari o els permisos de qui ho va activar,
  què s’atura i què s’ha de tornar a autoritzar? Incloure la revocació amb correu encara a la cua.

## Done means

Una taula d’accions per persona, agent i planificador diu què es pot fer directament, què exigeix aprovació
i quan caduca. El cas d’un canvi de destinatari determina si el PDF pot sortir i a quina adreça.

## Type

grilling

## Status

closed

## Claimed by

Codex · delegació del propietari, 2026-12-13

## Blocked by

- [Alta del contracte i relació amb altres factures](./03-contract-origin.md)
- [Quota, prorrateig i revisió dels extres](./04-pricing-and-extras.md)

## Forge

- Gitea: tiquet local
- GitHub: tiquet local

## Answer

**INICIAL** · Esborrany per defecte. Una persona amb comptabilitat pot autoritzar emissió o emissió i enviament al correu confirmat. L’agent ho proposa. Un canvi econòmic exigeix reautorització, un extra passa per revisió manual. Destinatari diferent o pèrdua de permisos impedeixen l’enviament. Revocació fins a l’encàrrec a la cua.
