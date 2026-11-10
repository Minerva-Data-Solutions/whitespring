## Question

On i com aporta fitxers el client: a un projecte (espai «Documents del client»), a una sol·licitud o a un comentari; tipus i mida (els mateixos 50 MB i tipus per contingut?), quota per compte, si neixen pendents de revisió per l'equip o visibles de seguida per a tot el compte, i si l'equip els pot moure a un lliurable o tasca?

## Done means

Lloc, límits, quota, estat inicial i què en pot fer l'equip decidits.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- [Sol·licituds del client](./02-sollicituds-del-client.md)
- [Seguretat dels fitxers del client](./04-seguretat-dels-fitxers-del-client.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10):
- **On:** un espai «Documents del client» a cada projecte del portal, i adjunts en obrir o respondre una [sol·licitud](./02-sollicituds-del-client.md). Als comentaris dels lliurables no se'n poden adjuntar.
- **Seguretat: opció B** de l'[asset](../assets/04-seguretat-dels-fitxers-del-client.md):
  - Llista estricta de tipus, quota, límit de ritme i revisió.
  - ClamAV **opcional**, en un contenidor separat amb un perfil de Compose i la imatge LTS fixada; s'activa amb `CLAMD_HOST`. Whitespring hi parla pel protocol INSTREAM amb un client propi, sense cap dependència nova.
- **Antivirus que no respon: fail-closed.** La pujada es rebutja (`scan_unavailable`) i el client ho torna a provar; no entra res sense analitzar. Sense antivirus configurat, l'equip veu «no analitzat».
- **Quota per defecte: 1 GB per compte de client**, que l'admin pot canviar.

INICIAL (ajustable):
- **Tipus admesos per als fitxers del client:**
  - PDF.
  - Imatges PNG, JPEG, GIF i WebP.
  - Ofimàtica OOXML/ODF sense macros (`docx`, `xlsx`, `pptx`, `odt`, `ods`, `odp`).
  - Text `txt`, `md` i `csv`.
  - El tipus es decideix pel contingut. No s'admeten ZIP genèrics ni `.docm/.xlsm/.pptm`. Màxim 50 MB per fitxer, en streaming com a la v0.5.0.
- La quota es compta per compte de client. La configura l'admin: hi ha un valor general i un valor propi opcional per a cada client. Una pujada que la superaria es rebutja abans de llegir el cos (`quota_exceeded`) si `Content-Length` ho permet, i si no, en passar-se'n.
- Límit de ritme: 30 pujades per hora i usuari client. També es comprova que quedi espai lliure al volum abans d'acceptar.
- **Estat inicial «pendent de revisió»:**
  - El fitxer és visible de seguida per a l'usuari que l'ha pujat i per a la resta del compte que veu el projecte.
  - L'equip el veu marcat com a pendent, amb el veredicte de l'antivirus o «no analitzat», i el marca com a revisat.
  - Descarregar-lo és sempre com a adjunt amb `sandbox` i `nosniff`.
- **Què en pot fer l'equip:**
  - Marcar-lo com a revisat.
  - Enllaçar-lo a una o més tasques internes.
  - Arxivar-lo: deixa de veure's al portal i es conserva.
  - No es converteix en lliurable: els lliurables són la feina de l'equip.
- El client pot retirar un fitxer seu. Es fa per arxivat, no per esborrat (arxivar abans d'esborrar).
- Les metadades EXIF **no** es netegen en aquesta versió, perquè caldria una dependència nova. La UI ho avisa en pujar imatges.
- Auditoria de cada pujada, revisió, arxivat i veredicte. Operable per API i MCP: el client per `/api/v1/portal/*`, l'equip per les rutes internes.
