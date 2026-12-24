# El portal de client, refet — brief

## Version

**v0.48.0** (minor, INICIAL). Hi ha funcions noves i una migració que només afegeix. Cap ruta de `/api/v1` canvia de forma
incompatible.

## Plan

[Mapa](../plans/client-portal/map.md) amb tres decisions tancades i la
[maqueta aprovada](../design/portal-client/claude-r6.html). [Spec](../specs/client-portal.md).

## Description

El client obre el portal i veu, per ordre: què li toca fer i fins quan, com va el projecte en una frase, en quin punt del
camí és, les novetats, amb qui pot parlar i els enllaços útils. Pot aprovar o demanar canvis, enviar fotos o un text que li
han demanat, trobar tots els fitxers i seguir les converses.

L'equip ho porta tot des de la pestanya «Portal» del projecte: a l'esquerra, el que li toca i el que espera del client; a la
dreta, el portal tal com quedarà o tal com el client el veu ara. Prepara esborranys, els revisa junts i els publica amb un sol
correu. Des de la pestanya «Portal» de la fitxa del client veu tots els seus projectes i qui hi entra.

## Value

Avui el portal és una llista de blocs: el client no sap si ha de fer res, i l'equip ha de passar per cinc pestanyes i publicar
peça a peça, amb un correu cada vegada. Això fa que les respostes acabin arribant per telèfon o per correu. Amb el portal nou
cada costat sap de qui és el torn, i l'equip veu exactament què ensenya abans d'ensenyar-ho.

## Primary User Stories

1. La Carla obre l'enllaç del correu al mòbil i veu «Et toca a tu · 2 coses» amb les dates. Obre la portada, demana canvis i
   veu que ara li toca a l'equip.
2. Li han demanat fotos del taller: en tria vuit, en falla una, envia les bones i torna a provar només la que no ha arribat.
3. En Marc puja la versió 3 de la portada, escriu una novetat i canvia la frase de «Com va». Ho revisa tot junt, ho publica i
   la Carla rep un sol correu.
4. En Marc s'adona que la versió 3 no era bona i la retira. Abans de fer-ho llegeix que la Carla tornarà a veure la 2 i que li
   tornarà a tocar respondre.
5. L'Anna obre la fitxa de Fusteria Pujol i veu quins projectes esperen l'equip, quins el client i quins no té encara oberts.
6. En Marc prepara un portal nou: escriu una frase, tria quines fites s'hi veuen, comprova qui hi entrarà i l'obre.
7. Un agent prepara la novetat de la setmana i en proposa la publicació; en Marc l'aprova.

## Requirements

**Client**

- R1. L'inici ordena per data tot el que li toca, també entre projectes, i diu quan no li toca res.
- R2. Cada projecte ensenya «Com va», el camí de fites compartides, les novetats, la persona de contacte i els enllaços.
- R3. Revisar una versió: veure-la gran, comparar-la amb l'anterior, comentar-la, i aprovar-la o demanar canvis. La resposta
  es pot canviar i queda dit qui i quan.
- R4. Contestar una petició amb fitxers, fotos o text, i retirar-ho mentre l'equip no ho hagi mirat.
- R5. Tots els fitxers i totes les converses de cada projecte, amb el que no s'ha llegit marcat.
- R6. Un projecte acabat es pot consultar i baixar; no s'hi pot escriure.
- R7. Tot es pot fer amb el mòbil i amb el teclat.

**Equip**

- R8. Una sola pestanya «Portal» al projecte, amb «Ens toca», «Esperem el client» i «Què hi vols posar?».
- R9. Previsualització fidel: «Com quedarà» i «Com ho veu ara», en ordinador i mòbil. Mirar-la no fa res en nom del client.
- R10. Publicació en bloc, amb un sol correu, i historial amb «Retira».
- R11. Peticions al client amb data, versions amb fitxer o web i aprovació opcional, enllaços fixos i persona de contacte.
- R12. Recordatori manual del que el client encara no ha contestat.
- R13. Preparar i obrir un portal en un sol pas; posar-lo en pausa i tornar-lo a obrir sense perdre res.
- R14. Sempre es diu qui ho veurà de debò: qui hi entra, qui té la invitació pendent, o ningú.
- R15. Pestanya «Portal» a la fitxa del client, amb qui hi entra i l'estat de cada projecte.

**Tots dos**

- R16. Tot és operable per API. Els agents preparen esborranys directament i proposen tot el que el client veurà.
- R17. No es perd res del que avui es pot fer amb actualitzacions, lliurables, sol·licituds i documents.

## Constraints

- El portal només ensenya projeccions explícites: mai tasques, hores, costos, imports, notes internes ni esborranys.
- Tot neix privat. Comentaris interns i de client són textos i audiències separades.
- Una aprovació és d'una versió, és reversible i no és una signatura.
- No es diu a l'equip quan ha entrat el client. Cap recordatori surt sol.
- Estil de l'app, sense secció nova al menú. Cap dependència nova.

## Dependencies

- Portal, invitacions, lliurables, sol·licituds i documents (v0.3.0 i v0.6.0), propostes d'agents (v0.7.0).
- SMTP opcional: sense, tot funciona amb els avisos del portal i es diu que no surt cap correu.

## Out of scope

Factures, pressupostos i hores al portal; última visita; recordatoris automàtics; push per als clients; signatura
electrònica; que un client en convidi un altre; miniatures dels PDF; edició d'imatges o anotacions a sobre del disseny.
