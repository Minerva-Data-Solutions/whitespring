# Permisos i privacitat (v0.1.0)

Vigent per a la v0.1.0. Font de les decisions: [visibilitat de l'admin](../product/plans/primer-llancament/decisions/05-visibilitat-de-l-administrador-sobre-arees-privades.md), [macro prompt §5](../product/source/macro-prompt-v0.1.md).

## Principi

Tot es decideix al servidor. L'únic propietari de «què pot veure aquesta persona» és `server/services/access/scope.ts`. Llistes, cerques, Avui, resums, exportacions CSV/ICS i accessos per identificador hi passen tots. Un recurs no visible respon **404**, no 403: no se'n revela l'existència. El navegador no pot fixar `role`, l'usuari ni l'àmbit. La funció i els permisos es llegeixen de la BD a cada petició.

## Qui veu el contingut d'una àrea

| Àrea | Qui en veu projectes, tasques, blocs i hores |
|---|---|
| Personal (una per usuari) | Només la persona propietària. Ningú més, administració inclosa. No admet membres ni participants de projecte. |
| D'empresa, visibilitat «només membres» (per defecte) | Membres de l'àrea, i participants explícits d'un projecte concret (només aquell projecte). La participació no obre mai una àrea personal: si un projecte s'hi mou, en perd els participants. |
| D'empresa, visibilitat «tot l'equip intern» | Tots els usuaris interns. |

L'administració **no és especial** pel que fa al contingut.

## Matriu

| Acció | Administració | Membre intern |
|---|---|---|
| Configuració, marca, entitats de facturació | Sí | No |
| Convidar persones, canviar funció i permisos, desactivar | Sí (auditat; sempre ha de quedar una administració activa) | No |
| Veure nom i membres de totes les àrees d'empresa | Sí | Només les seves |
| Gestionar membres d'una àrea d'empresa, inclosa la pròpia incorporació | Sí (auditat i visible als membres) | No |
| Veure el contingut d'una àrea d'empresa | Només si n'és membre | Només si n'és membre |
| Veure l'àrea personal d'un altre | Mai | Mai |
| Clients i contactes | Sí (són de tota l'empresa; els projectes del client segueixen l'àmbit) | Sí |
| Crear projectes | A àrees on té contingut visible | Igual |
| Veure i introduir l'import acordat | Amb permís «Imports» | Amb permís «Imports» |
| Registrar hores pròpies | Sí | Sí |
| Crear, editar o eliminar hores d'una altra persona | Amb permís «Edita hores alienes»: motiu obligatori, auditat, i només en projectes que veu | Igual |
| Planificar blocs per a una altra persona | En tasques que veu | Igual |

Les noves administracions tenen per defecte els permisos «Imports», «Publicació» i «Edita hores alienes». Els membres no en tenen cap.

## Accés perdut i conflictes

- Si algú perd l'accés a un projecte, les seves pròpies hores i blocs continuen comptant, però el nom de la tasca i del projecte se substitueix per «(sense accés)» a la UI, a l'API, al CSV i a l'ICS.
- Un error de solapament (409) només detalla les sessions o els blocs que l'actor pot veure. Si el conflicte és amb activitat que no veu (per exemple, l'àrea personal d'una altra persona), rep un error genèric sense horaris ni identificadors.

## Dades financeres

`agreedAmount` només surt a les respostes, els CSV i els resums si l'actor té `canViewFinance`. Canviar la moneda d'un projecte també demana aquest permís, i no es pot fer si ja té algun import. Els ICS i el feed de calendari mai contenen imports, costos ni notes.

## Sessions i accés

- Accés per invitació (enllaç d'un sol ús, caducitat de 7 dies, mostrat una vegada) o bootstrap del primer admin (1 hora, només sense cap admin).
- Sense registre públic (`/api/auth/sign-up/email` desactivat).
- Desactivar una persona tanca les seves sessions i impedeix obrir-ne de noves. El seu historial es conserva.
- No s'utilitza el plugin `admin` de Better Auth perquè exposa la suplantació d'usuaris (`impersonate-user`), que trencaria la privacitat de l'àrea personal.
- CSRF: les mutacions de `/api/v1` rebutgen `Origin` aliè i `Sec-Fetch-Site: cross-site`. Better Auth protegeix `/api/auth`.
- Límit de peticions: inici de sessió (Better Auth, emmagatzemat a BD, només en producció), acceptació d'invitacions i feed ICS (en memòria, vàlid per a una sola rèplica).

## Feed de calendari

La URL del feed és una credencial de lectura que només veu els blocs propis entre −14 i +60 dies. Es pot regenerar (invalida l'anterior) i revocar. Un token desconegut, revocat o d'una persona desactivada respon igual (404).

## Límit honest

Qui opera el servidor (base de dades, còpies, variables) té accés tècnic a tot. La privacitat de l'àrea personal és una garantia de l'aplicació, no davant de l'operador. L'auditoria (`audit_events`) és traçabilitat de l'aplicació, no un registre legalment inalterable.
