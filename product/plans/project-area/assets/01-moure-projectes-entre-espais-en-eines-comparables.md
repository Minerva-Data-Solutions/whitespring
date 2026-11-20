# Moure projectes entre espais en eines comparables

Data: 2026-11-20 · Recerca per a `project-area` · Fonts primàries (centres d'ajuda i documentació d'API oficials).

**Llegenda:** ✔ verificat a font primària · ~ resum de cercador sobre la font oficial (pàgina bloquejada a la descàrrega directa) · ? no verificat / la font no ho diu.

## Resum per eina

### Asana: projecte → un altre equip
- **Qui:** ~ cal ser membre de l'equip de destí («només pots moure un projecte a equips dels quals ets membre»), via *Edit project details → Select a team* [A1]. Permís sobre el projecte: ? (la comunitat diu editor/propietari; no és font primària).
- **Diàleg:** ? Segons la comunitat, Asana avisa que «els permisos de compartició no han canviat». No verificat a font primària.
- **Conseqüències:** l'equip i l'accés estan desacoblats: el projecte canvia d'equip, però la compartició (membres, equips que hi tenen accés) es gestiona a part [A2 ✔, model de *memberships*]. Tasques, hores, regles, convidats: ?.
- **Desfer / auditoria:** ?
- **API:** ✔ «Currently, the team of a project cannot be changed via the API»; el camp `team` d'actualització està *deprecated*; per compartir amb un equip, `POST /memberships` [A2].

### Linear: issues entre equips (i projectes multiequip)
- **Model:** ✔ un projecte pot pertànyer a diversos equips, amb un *lead team*; no hi ha «moure projecte», sinó afegir/treure equips [L1]. ✔ Si es treuen tots els equips públics d'un projecte compartit amb un equip privat, «it will become private and only visible to members of the private team» [L3].
- **Qui:** ? qualsevol membre que vegi la issue; triatge: si el destí en té i qui mou no és de l'equip, la issue va a triatge ✔ [L2].
- **Diàleg / avís:** ~ el changelog diu que moure issues a un equip privat mostra un avís si l'assignat no n'és membre [L3 via cerca]. No hi ha previsualització de conseqüències documentada.
- **Conseqüències:** ✔ ID i URL nous (els antics redirigeixen); s'esborren etiquetes d'equip i el projecte (recomanen afegir l'equip al projecte abans); el cicle es pot buidar; l'estat es mapeja al més proper; les relacions i la prioritat es mantenen [L2]. ✔ Quan un equip passa a privat, els no-membres es desassignen de les issues actives i se'ls dessubscriu [L3]. Integracions (GitHub, Sheets, Intercom…) ja no veuen issues d'equips privats; API, Zapier i webhooks poden exposar-ne títols [L3 ✔].
- **Desfer:** ✔ `Cmd/Ctrl Z`, però «changes to labels, subscribers, estimates, or access-related assignments may remain» [L2].
- **API:** ? (GraphQL `issueUpdate` amb `teamId`, no verificat en aquesta recerca).

### ClickUp: List/Folder → un altre Space
- **Qui:** ~ els convidats no poden moure Folders; no hi ha un permís «moure» separat, va lligat a l'edició de la configuració [C1, C2]. Rol mínim exacte: ?.
- **Diàleg:** ? Per a la llista no documentat. Contrast útil: moure un *Custom Field* mostra abans quantes ubicacions, automatitzacions, formularis, filtres i tasques queden afectades [C3 ~].
- **Conseqüències:** ~ moure d'un Space privat a un de públic fa públiques les tasques que conté [C4]. Estats, camps i automatitzacions en moure una llista sencera: ?.
- **Desfer / auditoria / API:** ? (l'API pública documenta moure tasques, no llistes).

### Jira: issues entre projectes (*spaces*)
- **Qui:** ✔ permís *Move work items* a l'origen + *Create work items* al destí; en massa, a més, el global *Make bulk changes*. En projectes *team-managed* el permís és *Move any work item* (Member i Administrator per defecte) [J1, J2].
- **Diàleg:** ✔ assistent en passos: destí i tipus → **mapatge d'estats** → valors dels camps obligatoris («Retain» només si el camp és idèntic) → notificacions per correu sí/no → **resum de canvis** → *Confirm* → *Acknowledge*. Avisa que es poden perdre dades si els fluxos difereixen; les subtasques han de moure's amb el pare [J1].
- **Conseqüències:** ✔ claus noves amb redirecció. Entre *company-* i *team-managed* es perden sprints, components, versions, story points i informes; els camps personalitzats s'han de recrear [J3]. Assignats sense accés al destí: ?.
- **Desfer / auditoria:** no hi ha desfer; ~ el registre d'auditoria global no llista «work item moved»; queda a l'historial de la issue [J4].
- **API:** ✔ `POST /rest/api/3/bulk/issues/move`, asíncron (task id), mateixos permisos que la UI, fins a 1.000 issues [J5].

### Notion: pàgina → un altre teamspace / Privat
- **Qui:** ~ cal *Full access* a la pàgina [N1].
- **Diàleg:** ? no documentat a l'ajuda.
- **Conseqüències:** ✔ moure una pàgina compartida a *Private* «will remove everyone else's access on that page», però els permisos explícits de les subpàgines es mantenen [N1]. Entre teamspaces: la font no ho diu explícitament; les pàgines noves hereten els permisos del teamspace [N1].
- **API:** ✔ `POST /v1/pages/{page_id}/move` (pare = pàgina o *data source*; cal accés d'edició al nou pare; teamspace com a pare: ?) [N2].

### Basecamp
- No es pot moure un projecte sencer (es mouen eines i elements). ✔ Només administradors, propietaris i el creador del projecte poden moure una eina a un altre projecte; els elements moguts conserven comentaris, adjunts i historial [B1]. Assignats, clients, avís, desfer: ?.

### Monday.com: board → un altre workspace
- **Qui:** ~ només propietaris del board i administradors, i només cap a workspaces dels quals són membres; els convidats no accedeixen a workspaces [M1].
- **Diàleg / conseqüències** (permisos, automatitzacions, integracions dins del mateix compte): ?. Entre comptes (copiador): les automatitzacions passen excepte les que tenen integracions; les integracions s'han de tornar a autenticar [M2 ~].
- **API:** ✔ `update_board` amb `workspace_id`; eina MCP `move_object` amb `workspaceId` [M3].

### Teamwork.com: tasques i llistes → un altre projecte (l'anàleg més proper)
- **Projecte:** categoria canviable des de *Settings → General* o arrossegant; canviar d'empresa no és un moviment, només en copiar ~ [T3].
- **Llista de tasques:** ✔ «all comments and time logged on the tasks will also be moved»; si l'assignat no és membre del projecte de destí, la tasca es reassigna a *Anyone* [T1].
- **Tasca:** ✔ comentaris, hores i fitxers es mouen (fitxers només si el destí té l'eina activa); etiquetes i camps personalitzats es queden enrere [T2].
- **Qui / diàleg / desfer:** ? (només un modal per triar copiar/moure i destí).
- **API:** ✔ `PUT /tasklist/{id}/move.json` [T4]; ~ v1 permet moure un registre d'hores canviant-ne el projecte.

### Harvest (opcional, hores)
- ✔ Canviar el client d'un projecte conserva hores i despeses (passen a mostrar el nou client), però abans cal desvincular les factures; algunes no es poden desvincular. Les hores facturades estan bloquejades i només els administradors les poden moure en bloc [H1, H2]. Productive.io: no investigat.

## Taula comparativa

| Eina | Qui pot moure | Previsualització | Assignats sense accés | Hores | Desfer | API |
|---|---|---|---|---|---|---|
| Asana | membre del destí (+editor?) | ? | ? | n/a | ? | **no** |
| Linear | membre | avís d'assignat (equip privat) | es mantenen? / avís | n/a | sí, parcial | ? |
| ClickUp | editors, no convidats | ? | ? | ? | ? | no (llistes) |
| Jira | Move (origen) + Create (destí) | **assistent + resum** | ? | ? | no | sí, asíncron |
| Notion | Full access | ? | n/a (perden accés) | n/a | ? | sí |
| Basecamp | admin, propietari, creador | ? | ? | n/a | ? | ? |
| Monday | propietari del board o admin, membre del destí | ? | ? | n/a | ? | sí |
| Teamwork | ? | no | **→ «Anyone»** | **es mouen** | ? | sí |
| Harvest | admin (hores facturades) | bloqueja si hi ha factures | n/a | es conserven | — | — |

**Patrons:** (1) permís a **origen i destí** (Jira, Asana, Monday); (2) qui mou ha de ser membre del destí; (3) només Jira ensenya un **resum previ** real; (4) l'accés perdut es resol **desassignant** (Teamwork, Linear amb equips privats) o deixant que la persona perdi accés en silenci (Notion); (5) les hores van amb la feina, i el que bloqueja són els vincles financers (Harvest); (6) gairebé ningú no ofereix desfer complet ni deixa el moviment a l'auditoria global.

## Fonts

- [A1] https://help.asana.com/s/article/team-basics · https://help.asana.com/s/article/understanding-projects
- [A2] https://developers.asana.com/reference/updateproject
- [L1] https://linear.app/docs/projects · [L2] https://linear.app/docs/creating-issues · https://linear.app/docs/editing-issues · [L3] https://linear.app/docs/private-teams · https://linear.app/changelog
- [C1] https://help.clickup.com/hc/en-us/articles/6308813317271-Move-a-Folder · [C2] https://help.clickup.com/hc/en-us/articles/6309221065495-Permissions-in-detail · [C3] https://help.clickup.com/hc/en-us/articles/14277098696599-Move-Custom-Fields · [C4] https://help.clickup.com/hc/en-us/articles/7255448709655-Make-Spaces-Folders-Lists-and-tasks-private
- [J1] https://support.atlassian.com/jira-software-cloud/docs/move-multiple-issues/ · [J2] https://support.atlassian.com/jira-cloud-administration/docs/work-item-permissions/ · https://support.atlassian.com/jira-software-cloud/docs/next-gen-permissions/ · [J3] https://support.atlassian.com/jira-software-cloud/docs/migrate-between-team-managed-and-company-managed-projects/ · [J4] https://support.atlassian.com/jira-cloud-administration/docs/audit-activities-in-jira-applications/ · [J5] https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-bulk-operations/
- [N1] https://www.notion.com/help/sharing-and-permissions · https://www.notion.com/help/intro-to-teamspaces · [N2] https://developers.notion.com/reference/move-page
- [B1] https://5.basecamp-help.com/article/1134-moving-copying
- [M1] https://support.monday.com/hc/en-us/articles/360010785460-Getting-started-with-workspaces · [M2] https://support.monday.com/hc/en-us/articles/360007913040-How-to-copy-boards-and-dashboards-between-accounts · [M3] https://developer.monday.com/api-reference/docs/move-object
- [T1] https://support.teamwork.com/projects/project-sections/move-or-copy-a-task-list · [T2] https://support.teamwork.com/projects/project-sections/moving-or-copying-a-task-to-another-project · [T3] https://support.teamwork.com/projects/glossary/categories · [T4] https://apidocs.teamwork.com/docs/teamwork/endpoints-by-object/task-lists/put-tasklist-id-move-json
- [H1] https://support.getharvest.com/hc/en-us/articles/360056621491-How-can-I-change-the-client-for-a-project-or-an-invoice · [H2] https://support.getharvest.com/hc/en-us/articles/360056572791-How-do-I-move-time-that-s-already-been-invoiced

## Recomanació per a Whitespring

- **Qui:** qui pot gestionar el projecte (propietari o admin) **i** és membre de l'àrea de destí (patró Jira/Monday/Asana). Moure a una àrea personal: només el propietari d'aquesta àrea, i només si el projecte és seu. Treure un projecte d'una àrea privada exigeix poder gestionar-lo a l'origen. Els agents, pels mateixos serveis i permisos.
- **Previsualització al servidor obligatòria:** `POST /api/v1/projects/{id}/move` amb `dryRun: true` retorna l'impacte sense canviar res: persones que perden accés, tasques assignades a aquestes persones, blocs planificats futurs, sessions o hores registrades, publicacions o portal actiu, automatitzacions afectades. La UI i els agents fan servir aquest mateix *dry run* (proposar ≠ executar). L'execució passa `version` (409 `stale`) i `Idempotency-Key`.
- **Bloquejar:** moure a una àrea personal un projecte amb client, portal actiu, contingut publicat o hores d'altres persones (l'àrea personal és invisible per a tothom: deixaria dades de client i hores alienes amagades); moure si hi ha un temporitzador obert d'algú que perdria accés. Codis `data.code` estables.
- **Avisar i netejar (com Teamwork):** les tasques assignades a qui perd accés queden sense assignar; els blocs planificats futurs d'aquestes persones s'eliminen (o s'alliberen); els participants que no són a l'àrea de destí es treuen del projecte. Tot llistat al diàleg abans de confirmar.
- **Conservar:** les hores registrades no s'esborren ni es mouen d'usuari: segueixen al projecte (com Teamwork i Harvest), i la persona les conserva als seus informes propis encara que perdi l'accés al projecte. «Revocar accés no esborra historial.»
- **Automatitzacions i integracions:** desactivar (no esborrar) les que deixin de ser vàlides a la nova àrea i dir-ho al diàleg; cap regla no ha de continuar actuant amb accés que ja no correspon.
- **Diàleg:** origen → destí; nombre de persones que perden accés (amb noms); N tasques que es desassignen; N blocs que s'eliminen; hores (es conserven); portal i automatitzacions; bloquejos amb el motiu. Botó de confirmació explícit; el teclat i el lector de pantalla també hi arriben.
- **Auditoria:** `audit_events` amb actor (persona o agent), origen, destí i resum de la neteja; és un canvi d'accés. Sense «desfer» automàtic (cap eina no el fa bé): tornar a moure ho reverteix només en part, i el diàleg ho ha de dir.
- **Contracte:** ruta nova amb contracte, esquema de resposta per al *dry run*, `personOnly` si el destí és una àrea personal, i eina MCP generada automàticament.
