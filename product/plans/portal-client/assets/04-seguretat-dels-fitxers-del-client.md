# 04 · Seguretat dels fitxers del client

Recerca del 2026-11-10 per al tiquet [04-seguretat-dels-fitxers-del-client](../decisions/04-seguretat-dels-fitxers-del-client.md). A la v0.6.0 els usuaris del portal (rol `client`, persones externes) podran pujar fitxers als seus projectes ([tiquet 03](../decisions/03-pujades-del-client.md)). Avui només l'equip intern puja versions de lliurables.

Tot el que no s'ha pogut comprovar porta la marca **UNVERIFIED**. Cap interpretació de llicències d'aquest document l'ha revisat un advocat.

## Fonts

- OWASP, [File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) (consultat el 2026-11-10). És la referència principal.
- MDN, [CSP `sandbox`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/sandbox).
- Microsoft, [XML file name extensions (Office 2007 Resource Kit)](https://learn.microsoft.com/en-us/previous-versions/office/office-2007-resource-kit/cc179191(v=office.12)) i [suport d'Office](https://support.microsoft.com/office/5200D93C-3449-4380-8E11-31EF14555B18): macros i extensions `x`/`m`.
- ClamAV: [releases a GitHub](https://github.com/Cisco-Talos/clamav/releases), [README (secció Licensing)](https://github.com/Cisco-Talos/clamav/blob/main/README.md), [carpeta `COPYING/`](https://github.com/Cisco-Talos/clamav/tree/main/COPYING) (llicència del repo segons l'API de GitHub: `GPL-2.0`), [Docker](https://docs.clamav.net/manual/Installing/Docker.html), [protocol de clamd](https://docs.clamav.net/manual/Usage/ClamdProtocol.html), [escaneig](https://docs.clamav.net/manual/Usage/Scanning.html), [política d'EOL](https://docs.clamav.net/faq/faq-eol.html), [FAQ de freshclam](https://docs.clamav.net/faq/faq-freshclam.html), [etiquetes a Docker Hub](https://hub.docker.com/r/clamav/clamav/tags) (API `hub.docker.com/v2/repositories/clamav/clamav/tags`, consultada el 2026-11-10).
- FSF, [GPL FAQ, `#MereAggregation`](https://www.gnu.org/licenses/gpl-faq.html#MereAggregation).
- Codi del repo: `server/services/files.ts`, `server/api/v1/deliverables/[id]/versions.post.ts`, `server/services/portal.ts`, `server/utils/handler.ts`, `server/services/access/rate-limit.ts`, `nuxt.config.ts`, `compose.yaml`, `AGENTS.md`.

## Punt de partida al repo

- **Tipus per contingut** (`files.ts`, `detectType`): se signatura PDF (`%PDF-`), PNG, JPEG, GIF, WebP i ZIP (`PK\x03\x04`). El text ha de ser UTF-8 vàlid i sense NUL. Si un ZIP porta l'extensió `docx/xlsx/pptx/odt/ods/odp`, rep el MIME d'Office. **Qualsevol altre ZIP s'accepta com a `application/zip`**. El MIME del text depèn de l'extensió (`md/csv/txt`), i qualsevol altra extensió (`.html`, `.svg`) acaba com a `text/plain`. **El nom original es conserva** (es neteja de control i cometes, màxim 200 caràcters) i és el nom amb què es descarrega.
- **Mida:** `MAX_FILE_BYTES` = 50 MB. `storeStream` escriu a un `.part` en streaming i calcula la mida, el SHA-256 i el tipus al vol. Si el fitxer passa del límit, buida el flux, esborra el parcial i retorna 413. El handler de versions rebutja per `Content-Length` abans de llegir res i comprova el permís (`assertCanAddVersion`) **abans** de llegir el cos. Busboy té els límits `files: 1`, `parts: 6`.
- **Emmagatzematge privat:** volum `app_files` (`FILES_DIR`). La clau és aleatòria (32 hex) i els fitxers tenen mode `0600`. Mai se serveixen de manera estàtica, sempre passen per un handler autoritzat (`files/[id].get.ts`, `portal/deliverable-versions/[id]/file.get.ts`).
- **Descàrrega** (`handler.ts`, `sendStoredFile`): `Content-Disposition: attachment` (amb `filename*` UTF-8), `Cache-Control: private, no-store` i `Content-Security-Policy: default-src 'none'; sandbox`. A tot el lloc (`nuxt.config.ts`): `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`. El portal només serveix versions `published` d'un projecte visible per al compte (`portalVersionFile`).
- **No hi ha:** quota per compte ni per projecte, comprovació d'espai lliure al volum, antivirus, buidat de metadades (EXIF), revisió prèvia per l'equip ni límit de ritme per a sessions de navegador. `rate-limit.ts` diu literalment *"Browser sessions are not limited here"*: el límit només s'aplica a tokens.

## Troballes

### 1. Riscos (OWASP)

OWASP llista com a amenaces: explotar el *parser* (un fitxer que ataca el programa que l'obre), *phishing*, bombes ZIP/XML, sobreescriure fitxers, contingut actiu al client (XSS, CSRF), DoS per moltes descàrregues grans i allotjar contingut il·legal.

- **Programari maliciós cap a l'equip.** És el risc nou més important. Fins ara els fitxers venien de l'equip mateix, i ara vindran d'una persona externa i els obrirà l'equip a l'escriptori. La UI del servidor no els executa mai, però el lector de PDF, l'Office o el SO sí.
- **Macros d'Office.** Segons Microsoft, els fitxers amb sufix `x` (`.docx`, `.xlsx`, `.pptx`) *no poden contenir* macros VBA/XLM, i els que en porten han de fer servir el sufix `m` (`.docm`…). A Whitespring, un `.docm`/`.xlsm` és un ZIP i **s'accepta** com a `application/zip` amb el nom original, així que es descarrega com a `.docm`. Els formats binaris antics (`.doc`, `.xls`, OLE) **no s'accepten** perquè no hi ha cap signatura que els reconegui. Què fa Office si un `.docm` es reanomena a `.docx`: **UNVERIFIED** (es creu que es nega a obrir-lo, però no s'ha provat).
- **ZIP arbitraris.** OWASP: *"ZIP files are not recommended since they can contain all types of files."* Avui un client podria pujar un ZIP amb un `.exe` o un `.js` a dins. El servidor **no descomprimeix res**, de manera que les bombes ZIP no afecten el servidor (no hi ha cap codi que descomprimeixi a `server/`). El risc passa a l'escriptori de qui l'obri.
- **Fitxers trampa / XSS a l'origen de l'app.** Un HTML o un SVG servit *inline* des de l'origen de l'app executaria script amb la sessió de qui el mira. Avui ho bloquegen tres capes: `attachment`, `nosniff` i CSP `sandbox`. Segons MDN, `sandbox` sense tokens bloqueja els scripts i tracta el recurs com d'origen opac (`null`), sense accés a cookies ni a `localStorage`. Un `.html` descarregat i obert des del disc ja no té l'origen de l'app. **Mitigació existent; cal mantenir-la per a qualsevol previsualització futura** (p. ex. no fer mai `<img src>` d'un fitxer del client a l'origen de l'app sense re-codificar-lo).
- **Ompliment del disc.** 50 MB per pujada, sense quota ni límit de ritme a la sessió: un compte client (o una sessió robada) pot omplir `app_files` i aturar tota l'app. OWASP demana límits de mida al servei de pujada **i** a les descàrregues.
- **Metadades / privacitat.** OWASP recomana re-codificar les imatges i treure'n les metadades. Avui es guarden tal qual: el GPS i el dispositiu de l'EXIF d'una foto del client. El risc és més per al client que per a l'empresa, i rellevant si l'equip reenvia el fitxer.
- **Signatura sola no és prou.** OWASP diu que la comprovació de signatura *"should not be used on its own"*: és un filtre, no una garantia (un PDF vàlid pot portar contingut maliciós).

### 2. Mitigacions: què hi ha i què falta

| Mitigació (OWASP) | Estat |
|---|---|
| Només usuaris autoritzats pugen; permís abans de llegir el cos | Hi és (versions). Cal replicar-ho a la ruta del client |
| Llista blanca de tipus per contingut | Parcial: accepta qualsevol ZIP i qualsevol extensió per a text |
| Llista blanca d'extensions (combinada amb el contingut) | Falta |
| Nom generat pel servidor, fora del webroot, permisos mínims | Hi és (clau aleatòria, volum privat, `0600`) |
| Límit de mida | Hi és (50 MB, streaming) |
| Descàrrega com a adjunt + `nosniff` + CSP `sandbox` | Hi és |
| Quota per compte/projecte i límit de ritme a sessions | Falta |
| Re-codificar imatges / treure metadades | Falta |
| CDR (*Content Disarm & Reconstruct*) | Falta |
| Antivirus o sandbox *"if available"* | Falta |
| Protecció CSRF a la pujada | Aplica la protecció general de sessió de Better Auth (**UNVERIFIED** per a multipart: cal una prova) |

### 3. ClamAV com a antivirus opcional

- **Versió:** 1.5.4 (2026-08-07), marcada *Latest* a GitHub. La LTS vigent és la **1.4** (1.4.6, 2026-08-07): rep pedaços fins al 2027-08-15 i té signatures fins al 2028-08-15. Les versions no LTS reben pedaços com a mínim 4 mesos després de la següent versió de funcionalitats. Les versions 0.105 i anteriors estan **bloquejades** i no poden baixar signatures, així que cal anar actualitzant la imatge.
- **Llicència:** **GPL-2.0** (README: *"licensed … under the GNU General Public License, Version 2 (GPLv2)"*; API de GitHub: `GPL-2.0`). Porta components amb altres llicències (`COPYING.LGPL`, `.unrar`, `.zlib`, `.bzip2`…). Si és "només v2" o "v2 o posterior": **UNVERIFIED** (el text de `COPYING.txt` inclou la clàusula 9 de la GPL, però no diu quina opció tria ClamAV).
- **Imatge oficial:** `clamav/clamav`. Etiquetes: `<versió>` (porta les signatures dins), `<versió>_base` (sense signatures, amb un volum a `/var/lib/clamav`), variants `-debian`/`-debian13-slim`, i `stable`/`latest`. La documentació recomana fixar una etiqueta de funcionalitat (`1.4`, `1.4_base`) en lloc de `latest`. Mides comprimides a Docker Hub (2026-11-09): `1.5.4` ≈ 156 MB, `1.5.4_base` ≈ 43 MB, `1.4.6-debian` ≈ 189 MB. La diferència suggereix ~110 MB de signatures comprimides. La mida descomprimida al disc: **UNVERIFIED**.
- **RAM:** la documentació oficial demana un **mínim de 3 GiB i en recomana 4 GiB**. Carregar les signatures ocupa més d'1,2 GiB, i durant una recàrrega pot passar de 2,4 GiB perquè conviuen el motor vell i el nou. Amb `ConcurrentDatabaseReload no` gasta menys, però els escanejos queden bloquejats durant la recàrrega. Sense prou memòria, el SO mata `clamd`. **Això multiplica la memòria que avui necessita una instal·lació de Whitespring** (app Node + Postgres; xifra exacta **UNVERIFIED**).
- **Signatures (freshclam):** al contenidor funciona com a dimoni i les revisa **un cop al dia** per defecte (`FRESHCLAM_CHECKS`). Es descarreguen incrementalment (CDIFF) des de la CDN de ClamAV (Cloudflare). Les IP de núvols compartits poden rebre 429 (*rate limited*), i l'eina recomanada per fer un mirall és `cvdupdate`. **Necessita sortida a internet**: és una dependència externa del contenidor opcional, no de l'app.
- **Protocol:** `clamd` escolta al **3310/TCP** (o un socket Unix). `INSTREAM`: s'envia `zINSTREAM\0`, després blocs amb una longitud de 4 bytes *big-endian* + les dades, i es tanca amb un bloc de longitud 0. La resposta és `stream: OK` o `stream: <Nom> FOUND`. Si es passa de `StreamMaxLength` (a `clamd.conf`) respon `INSTREAM size limit exceeded`. Hi ha `zPING\0` → `PONG` i `VERSION`. **És prou simple per implementar-lo amb `node:net` en poques desenes de línies, sense cap dependència nova.** `clamd` **no autentica ni xifra** el TCP: cal deixar-lo a la xarxa interna de Compose, sense publicar el port.
- **Llicència i Apache-2.0:** la FAQ de la FSF diu que *"pipes, sockets and command-line arguments are communication mechanisms normally used between two separate programs"*. Un "agregat" de programes separats es pot distribuir encara que les llicències siguin diferents. Whitespring no enllaça ni empaqueta ClamAV: només li parla per socket des d'un altre contenidor i, com a molt, `compose.yaml` en referencia la imatge oficial (no redistribueix binaris). Per tant, la regla d'`AGENTS.md` ("res de GPL/AGPL **al bundle**") es compleix, i el codi de Whitespring continua sent Apache-2.0. Matís de la mateixa FAQ: si la comunicació és "íntima" (estructures internes complexes), podrien ser un sol programa, però aquí només s'envien bytes i es rep un veredicte. *Interpretació no revisada per un advocat: **UNVERIFIED**.* Que sigui **opcional** (desactivat si no hi ha `CLAMD_HOST`) respecta l'invariant "cap dependència externa obligatòria".
- **Decisió que obre:** quan l'antivirus està activat i `clamd` no respon, cal decidir si la pujada es rebutja (*fail-closed*) o s'accepta marcada com a "no escanejada" (*fail-open*). També cal decidir si es tornen a escanejar fitxers antics quan arriben signatures noves. Eficàcia de detecció de ClamAV comparada amb antivirus comercials: **UNVERIFIED** (no s'ha trobat cap font primària).

### 4. Alternatives més lleugeres (sense contenidor nou)

- **Llista blanca més estricta** (OWASP: *"List allowed extensions"*, combinada amb la signatura). Per a fitxers del client: acceptar el ZIP només si l'extensió és d'Office/ODF sense macros (`docx/xlsx/pptx/odt/ods/odp`) i rebutjar `zip`, `docm/xlsm/pptm` i qualsevol altre ZIP. Per al text: només `txt/md/csv`. Fer que l'extensió del nom desat sigui coherent amb el tipus detectat. Cost: unes línies a `files.ts`.
- **Mai inline + capçaleres actuals.** Ja hi és. Cal fixar-ho com a regla per a qualsevol previsualització futura.
- **Neixen privats / pendents de revisió per l'equip** (invariant "tot neix privat"; és cosa del tiquet 03). No mitiga el programari maliciós, però evita que un fitxer d'una persona del compte arribi a les altres sense que l'equip l'hagi vist.
- **Quotes i espai:** quota per compte client (p. ex. un total de MB i un nombre de fitxers per dia) i rebuig amb un codi estable (`quota_exceeded`) si el volum passa d'un llindar d'espai lliure. Límit de ritme també per a sessions del portal a la ruta de pujada.
- **Re-codificar imatges / treure l'EXIF** (OWASP). Demana una llibreria d'imatge amb dependències natives (per exemple, `sharp` amb libvips; llicències i mida: **UNVERIFIED**, no estudiades). OWASP avisa que re-codificar no ho neteja tot. Per ara té una relació cost/benefici baixa: avisar el client a la UI pot ser suficient.
- **CDR** (reconstruir PDF/DOCX) seria un altre servei extern i pesat. No s'ha avaluat cap eina concreta: **UNVERIFIED**.
- **SHA-256 ja calculat:** permet bloquejar a mà un fitxer conegut o comparar-lo amb una llista. No és un antivirus.

## Recomanació (proposta: decideix el propietari)

**Opció A: només per defecte (INICIAL), sense antivirus.** Llista blanca estricta per a fitxers del client (sense ZIP genèric ni formats amb macros, text només `txt/md/csv`), mateixos 50 MB, descàrrega sempre com a adjunt amb `sandbox`, quota per compte, comprovació d'espai lliure, límit de ritme a la ruta de pujada del portal i fitxers que neixen pendents de revisió. Té cost zero d'operació, però l'únic control sobre el contingut és el tipus.

**Opció B (recomanada): A + ClamAV opcional.** Tot el que inclou A, més un client `INSTREAM` propi (`node:net`, sense dependència nova) activat per `CLAMD_HOST`/`CLAMD_PORT`. Un servei `clamav` comentat o en un perfil de Compose (`profiles: [antivirus]`) amb `clamav/clamav:1.4_base` (LTS) fixat a la versió exacta, un volum `clamav_db` i sense port publicat. Es documenta a `docs/deployment.md` que demana ~3–4 GiB de RAM i sortida a internet per a freshclam. Política INICIAL: amb l'antivirus activat, *fail-closed* (rebutjar amb `scan_unavailable`) i deixar el veredicte a l'auditoria. Sense l'antivirus, la UI de l'equip diu que el fitxer "no s'ha escanejat" (sense integració fictícia). Compleix "cap dependència obligatòria" i la regla de llicències (GPL fora del bundle, en un procés separat). Les instal·lacions grans hi guanyen, i les petites no paguen la RAM.

**Opció C: ClamAV obligatori.** Es descarta: incompleix "cap dependència externa obligatòria" i "funciona sense…" d'`AGENTS.md`, i multiplica els requisits de memòria de qualsevol instal·lació.

Abans de tancar el tiquet cal elevar al propietari: (1) A o B; (2) amb l'antivirus activat, *fail-closed* o *fail-open*; (3) la mida de la quota per defecte.
