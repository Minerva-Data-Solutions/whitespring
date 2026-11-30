# 01 — Les plantilles de projecte en eines comparables

> Recerca per al pla `project-templates`, tiquet 01. Data: 2026-11-24. Fonts primàries: centres d'ajuda i documentació d'API oficials. `help.clickup.com`, `support.monday.com` i `support.getharvest.com` retornen 403, i l'article d'Asana no es pot llegir de manera automàtica: el que se'n diu surt dels fragments indexats de les pàgines oficials i es marca **(fragment)**. El que no s'ha pogut comprovar porta **UNVERIFIED**. Scoro, Paymo i Wrike no s'han revisat perquè no aporten res que les altres no cobreixin.

## Resum

- **Una plantilla és l'estructura, no la història.** Totes copien llistes, tasques, subtasques, descripcions i fites. Cap no copia el temps registrat, les factures, els comentaris de l'historial ni les assignacions de planificació. Productive ho diu explícitament: «Budgets, invoices, and time entries are not saved in the project template». Float: «Allocations are not saved in project templates».
- **Persones = marcadors de posició.** Teamwork («Choose later»), Productive (*Assignee placeholder*), Asana (*requested_roles*, *variable assignees*) i Kantata (rols de *Settings › Roles*) fan que la plantilla porti un **rol amb nom** que es tradueix en una persona real en crear el projecte. Si no s'hi posa ningú, la tasca queda sense responsable (Productive, Asana).
- **Dates relatives a una àncora.** Teamwork («Day 1, Day 2…», àncora d'inici **o** de final), Asana (des de la data d'inici **o** de venciment, mai totes dues), Productive (desplaçament en dies o setmanes respecte a una data amb nom), Basecamp (respecte a l'inici, ancorat al diumenge de la setmana) i Float (durades de fase i inici). **Dies laborables**: Teamwork ofereix tres modes (permetre caps de setmana, no comptar-los, o comptar-los i passar al dilluns). Productive i Asana ofereixen «Skip weekends». Cap eina té en compte els festius. ClickUp no té dates relatives: desa dates reals i ofereix «remap» en aplicar la plantilla.
- **Pressupost: a part o amb permís.** Productive no el desa a la plantilla: en crear el projecte, demana crear-ne un, copiar-ne un o fer servir una *budget template*. Kantata té plantilles «Budgeted» que només poden crear i fer servir els *Project Lead* o superiors. Teamwork permet triar un tipus de pressupost (fix, T&M, retainer) a la plantilla. A Harvest, en duplicar un projecte, les tarifes personalitzades **no** es copien (fragment).
- **Des d'un projecte i des de zero, i sense vincle.** Productive, Float, Teamwork, Kantata, Basecamp i Asana permeten totes dues coses. En totes, el projecte creat és **independent**: Kantata ho diu així, «edits… in the new project will not affect the original template», i Float, que esborrar la plantilla no afecta els projectes. L'única excepció són les *managed templates* de monday (Enterprise), que propaguen canvis (fragment).
- **CRM:** Productive, en guanyar un *deal*, ofereix crear el projecte des de zero, des d'una còpia o des d'una plantilla, però el vincle amb el *deal* s'ha de fer a mà. Accelo converteix un pressupost acceptat en projecte (fites, tasques, pressupostos i responsables) i permet triar una plantilla en crear-lo. Teamwork converteix el pressupost en projecte i, amb HubSpot, crea projectes *tentative* que segueixen l'etapa del *deal*. Cap eina documenta que guanyar un *deal* triï automàticament una plantilla.
- **API:** Asana (`instantiateProject`, asíncron, amb `requested_dates` i `requested_roles`), Basecamp (`project_constructions` amb `start_date`, asíncron), Productive (`POST /projects/copy` amb ~30 indicadors `copy_*` i `copy_as_template`), Float (llistar i crear un projecte des d'una plantilla, però no editar-la), ClickUp (crear una carpeta o una llista des d'una plantilla, amb opcions de remap, fragment), monday (`create_board` amb `template_id`, `duplicate_board`) i Teamwork (només `GET /projects/api/v2/projects/templates.json` documentat). Harvest i Forecast no en tenen.

## Taula comparativa

| Eina | Què copia | Què no copia | Persones | Dates | Origen / vincle | Pressupost | Permisos | API |
|---|---|---|---|---|---|---|---|---|
| Productive | Pestanyes, carpetes, llistes, tasques, dependències, camps, equips, plantilles de tasca, automatitzacions | Pressupost, factures, temps | Placeholders d'assignat i subscriptor | Placeholders de data ± dies/setmanes; *Skip weekends* | Projecte o zero; sense vincle declarat | A part: nou, còpia o *budget template* | No documentat (aplicar pestanyes: «Add, edit, delete projects») | `projects/copy`, `copy_as_template` |
| Teamwork | Tasques, fites, membres, automatitzacions (elements triats amb caselles) | Temps, Gantt i xat no existeixen a la plantilla | «Choose later» → assignat en crear | «Day N» des de l'inici o el final; 3 modes de cap de setmana; vista prèvia | Projecte o zero | Tipus de pressupost a la plantilla; còpia: UNVERIFIED | Admin, o «Add projects» + «Access project templates» | Llistat v2; crear: UNVERIFIED |
| Asana | Tasques, seccions, adjunts (fragment) | Comentaris, plantilles de tasca, tasques completades, etiquetes (fragment) | `requested_roles` | Des de l'inici **o** del venciment; saltar caps de setmana | Projecte o zero; plantilla pública per a l'equip | — | UNVERIFIED | `instantiateProject` (job) |
| ClickUp | A escollir: responsables, adjunts, checklists, camps, dependències, dates, durada, estimació | Camps de fórmula (fragment) | Responsables reals (opcional) | Dates reals + remap en aplicar; subtasques segueixen el pare | Espai, carpeta, llista o tasca | — | UNVERIFIED | Carpeta o llista des de plantilla (fragment) |
| monday | Estructura del tauler, elements (fragment) | UNVERIFIED | — | — | Desar tauler; *managed templates* propaguen canvis (fragment) | — | Només el propietari del tauler (fragment) | `create_board(template_id)`, `duplicate_board` |
| Basecamp | Tot el contingut: missatges, esdeveniments, tasques, documents | UNVERIFIED | Persones a la plantilla | Relatives a la setmana d'inici (diumenge) | Projecte o zero | — | UNVERIFIED | `project_constructions` (`start_date`) |
| Kantata | Tasques, rols de recurs, assignacions | Tasques arxivades; dependències circulars bloquegen | Rols → persona o recurs sense nom | Inici relatiu; caps de setmana opcionals | Projecte o zero; **independent** | Plantilla *Budgeted* només amb *Financials* | Project Creator; *Budgeted*: Project Lead | UNVERIFIED |
| Accelo | Pla del projecte, preferències de facturació | UNVERIFIED | UNVERIFIED | UNVERIFIED | Plantilla en crear; conversió de pressupost | Opcions de facturació de la plantilla | UNVERIFIED | UNVERIFIED |
| Float | Fases, tasques, fites, equip, durades, pressupost per fase | Assignacions, codis de projecte | Equip | Inici + durades i desplaçaments | Projecte o zero; esborrar no afecta | Per fase (fix en hores o import) | Permís «Manage templates» (crear, editar, esborrar; tots o només els propis) | Llegir i crear projecte; no editar |
| Harvest | Duplicar projecte (sense plantilles) | Tarifes personalitzades (fragment) | Cal revisar l'equip | — | Duplicar | Cal confirmar l'import | — | — |

## 1. Què copia i què no

- **Productive**: la plantilla desa pestanyes, tasques, llistes, carpetes, camps personalitzats, equips per defecte, plantilles de tasca, automatitzacions (beta) i dependències. Pressupostos, factures i temps queden fora ([setting up](https://help.productive.io/en/articles/2179607-setting-up-project-templates)). En crear el projecte es tria «Everything» o «I Want to Choose What to Include», i els camps del projecte es copien sempre ([using](https://help.productive.io/en/articles/16880831-using-project-templates)). L'API fa explícit el detall: `copy_task_comments`, `copy_task_attachments`, `copy_estimate`, `copy_date`, `copy_assignees`, `copy_memberships`, `copy_automations`, `copy_budgets`, `copy_deals`… tots `false` per defecte. Els documents i formularis es copien només si qui fa la còpia els pot veure, sense les respostes, i les automatitzacions multiprojecte se salten ([API](https://developer.productive.io/reference/actions/projects-copy-copy)).
- **Teamwork**: en crear el projecte, una pantalla de caselles mostra només els tipus d'element presents a la plantilla. Les tasques i les fites hi passen amb les dates recalculades, i també els membres i les automatitzacions ([creating from](https://support.teamwork.com/projects/project-templates/creating-a-project-from-a-template)). Una plantilla no té temps registrat, Gantt ni xat ([creating templates](https://support.teamwork.com/projects/project-templates/creating-project-templates)).
- **Asana**: els comentaris, les tasques completades i les plantilles de tasca no es copien. Els adjunts sí (fragment, [fòrum oficial](https://forum.asana.com/t/copying-comments-from-template/35290)).
- **Kantata**: desar un projecte com a plantilla en clona les tasques, els rols i les assignacions. Cal desarxivar abans les tasques arxivades que s'hi vulguin incloure (fragment, [Templates](https://knowledge.kantata.com/hc/en-us/sections/200022149-Templates)). Una plantilla amb dependències circulars no es pot aplicar ([create from template](https://knowledge.kantata.com/hc/en-us/articles/203685644)).
- **Float**: fases, tasques, fites, equip i durades, fins a 400 tasques i 200 fites. Les assignacions no s'hi desen: per conservar-les cal duplicar el projecte ([templates](https://support.float.com/en/articles/5908484-project-templates)).
- **Basecamp**: copia tot el contingut de la plantilla ([anunci](https://signalvnoise.com/svn3/new-in-basecamp-3-project-templates/)).

## 2. Dates

- **Teamwork**: es fan servir dies relatius. En crear el projecte es tria una **data d'àncora d'inici o de final** i un dels tres modes de cap de setmana, i es pot veure una vista prèvia de les dates ([font](https://support.teamwork.com/projects/project-templates/creating-a-project-from-a-template)).
- **Asana**: «From project start date» o «From project due date», amb opció de saltar els caps de setmana. Una plantilla té una sola àncora (fragment, [help](https://help.asana.com/s/article/project-templates)). Per API, `requested_dates` amb el gid `1` per a l'inici i el `2` per al venciment ([API](https://developers.asana.com/docs/project-templates)).
- **Productive**: dates amb nom («kickoff») i un desplaçament de N dies o setmanes, abans o després, amb «Skip weekends». En crear el projecte es demana a quina data real correspon cada data amb nom.
- **Basecamp**: les dates són relatives a la primera setmana i s'ancoren al diumenge anterior o igual a `start_date`. Si no se n'indica, s'agafa la setmana en curs ([bc3-api](https://github.com/basecamp/bc3-api/blob/master/sections/templates.md)).
- **Float**: data d'inici i durades. Les dates es poden ajustar després. **Kantata**: «relative start date» i caps de setmana com a laborables opcionals.
- **ClickUp**: desa dates absolutes i ofereix «remap» en aplicar la plantilla. Una tasca que només té una de les dues dates no rep l'altra (fragment, [remap](https://help.clickup.com/hc/en-us/articles/6326168424471)).
- **Festius**: cap de les eines revisades els fa servir per calcular les dates de la plantilla.

## 3. Origen, edició i vincle

- **Des d'un projecte o des de zero**: Productive («Save as template» o *Template Center*, en blanc, des d'un projecte o des d'una plantilla), Float («Create template from project» o «New template»), Teamwork, Kantata, Basecamp i Asana (fragment). Productive marca la plantilla en edició amb una barra negra, perquè ningú es confongui amb un projecte actiu.
- **Vincle**: el projecte és independent a Kantata, Float i Odoo. Productive i Teamwork no en documenten cap. A l'API de Productive, la plantilla és un projecte amb un registre `Template` enllaçat (`copy_as_template`). Teamwork també fa servir aquest model: un projecte de tipus `projects-template` ([SDK](https://pkg.go.dev/github.com/teamwork/twapi-go-sdk@v0.0.6/projects)). La propagació de canvis només existeix a les *managed templates* de monday (fragment, [monday](https://support.monday.com/hc/en-us/articles/18229256953234)).

## 4. Permisos i visibilitat

- **Teamwork**: els *site admins* hi tenen accés. La resta d'usuaris necessiten «Add projects» i «Access project templates».
- **Kantata**: cal *Project Creator* per a les plantilles sense pressupost i *Project Lead* per crear o fer servir plantilles *Budgeted*.
- **Float**: el permís «Manage templates» es pot limitar a crear, editar o esborrar, i a tots els projectes o només als propis. Els *Managers* poden fer servir les plantilles dels altres però no editar-les.
- **Asana**: la plantilla és `public` o no per a l'equip ([API](https://developers.asana.com/docs/project-templates)).
- **monday**: només el propietari del tauler el pot desar com a plantilla (fragment).
- **Productive**: avisa que aplicar pestanyes pot afegir pestanyes que qui les aplica no té permís per veure.

## 5. CRM i API

- **CRM**: per a Productive, veure el resum. A Accelo, un pressupost acceptat passa al pla del projecte, i el projecte es pot crear amb una plantilla i lligat a la venda (*Related to Sale*) ([convert quote](https://help.accelo.com/guides/user/modules/sales/quotes/convert-quote-to-project/), [add project](https://help.accelo.com/guides/user/modules/projects/adding-a-project/)). Teamwork converteix les línies del pressupost en tasques, assignacions o despeses amb tarifes ([pipeline to project](https://www.teamwork.com/solutions/pipeline-to-project/)). Productive, en guanyar un *deal*, permet crear el pressupost a partir dels serveis del *deal* ([winning a deal](https://help.productive.io/en/articles/2179570-winning-a-deal)).
- **API**: veure el resum. Hi ha dos patrons. **(a)** «Instanciar» una plantilla amb àncores i rols, normalment de manera **asíncrona**: Asana amb un *job*, Basecamp amb una *construction* que es consulta. **(b)** Copiar un projecte amb indicadors (Productive). Teamwork, Kantata i Accelo: endpoint de creació UNVERIFIED.

## Proposta INICIAL per a Whitespring

**Model.** Una entitat pròpia, `project_templates`, i **no** un projecte marcat com a plantilla. Així no apareix a llistes, capacitat, informes, cerca, automatitzacions ni portal, i no pot rebre temps.
- **Estructura:** fites (títol, ordre, desplaçament en dies) i tasques amb subtasques (títol, descripció, prioritat, estimació en minuts, fita, desplaçaments d'inici i venciment, rol opcional).
- **Rols:** marcadors amb nom («Responsable», «Disseny») que es tradueixen en persones en crear el projecte. Un rol sense persona deixa la tasca **sense responsable**.
- **Condicions:** moneda, tipus de contracte, increment de facturació i pressupost en minuts, tot opcional. Desconegut ≠ zero: un camp buit queda absent, no 0.
- **Condicions econòmiques** (import del pressupost, preus per hora, condicions de bossa): són un bloc a part, **només visible i editable amb permís financer**.

**Què no es copia mai:** temps i sessions, blocs planificats, comentaris, adjunts i fitxers, revisions del pressupost (només el valor vigent, com a pressupost inicial), costos directes, client, membres concrets, publicacions, seguiment publicat, vincles amb el CRM, auditoria i historial. **Res del portal:** les fites es creen sempre privades (`shared` = fals), encara que l'original fos compartida. Les automatitzacions del projecte queden fora de la v1 (FUTUR: copiar-les desactivades).

**Dates.** Desplaçaments en **dies naturals** respecte a la **data d'inici del projecte** (una sola àncora, com Asana i Basecamp). En crear el projecte es demana la data d'inici (per defecte, avui). Si una data cau en un dia no laborable de la jornada i els festius per defecte de l'empresa (v0.19.0), passa al dia laborable següent, i això es pot desactivar (tercer mode de Teamwork). La resposta `dryRun` retorna les dates calculades, com a vista prèvia. Si no hi ha data d'inici, les tasques es creen sense dates; mai amb dates inventades.

**Origen, edició i vincle.**
- **Origen:** «Desa com a plantilla» des d'un projecte, triant amb caselles què s'hi inclou (tasques obertes, tancades, estimacions, rols a partir dels responsables, condicions) i amb `dryRun` per veure-ho abans. També es pot crear des de zero.
- **Edició:** les plantilles són editables amb `version` (409 `stale`). Es poden arxivar abans d'esborrar-les.
- **Vincle:** el projecte desa `template_id` només com a procedència. Editar o arxivar la plantilla **no toca** els projectes creats.

**Permisos (sempre al servidor).**
- **Gestió:** gestionen plantilles l'administració i qui pot gestionar projectes. Les fan servir els qui poden crear projectes a l'àrea de destinació.
- **Desar des d'un projecte:** cal poder llegir-lo. Desar les condicions econòmiques requereix permís financer.
- **Àrea personal:** una plantilla desada des d'un projecte d'àrea personal **neix personal**, invisible per a tothom excepte el seu propietari (ni existència ni comptadors). Una plantilla d'àrea privada només la veuen els membres de l'àrea.
- **Agents:** crear un projecte amb condicions econòmiques porta `approval: 'finance'` (`approvalIf` segons el cos), de manera que l'agent rep `403 approval_required` i ho proposa. Sense imports, l'agent ho pot executar directament. Els rols només s'assignen a persones, mai a agents (`personOnly` per a la propietat).

**CRM.** Un projecte plantejat pot portar `templateId` (opcional). `winPlanned` accepta `templateId`, `startDate` i el mapa de rols. Aplica la plantilla a l'esborrany i hi manté el que ja fa (nom, descripció, moneda). **L'estimació del plantejat té prioritat** sobre el pressupost en minuts de la plantilla. L'import continua necessitant permís financer, o una proposta si qui guanya és un agent.

**API (`/api/v1`, contracte Zod, eines MCP automàtiques).**
- `GET/POST /project-templates`, `GET/PATCH /project-templates/{id}`, `POST /project-templates/{id}/archive`.
- `POST /projects/{id}/save-as-template`.
- `POST /project-templates/{id}/instantiate` amb `startDate`, `roles`, `areaId`, `clientId`, `skipNonWorkingDays` i `dryRun`. És síncron dins d'una transacció i accepta `Idempotency-Key`.
- Exportació i importació JSON de plantilles: FUTUR. Les plantilles compartides entre instal·lacions queden fora d'abast.
