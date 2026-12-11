# De l'oferta al projecte: plantilles de servei

## Destination

Brief + spec slim de **`offer-to-project`**, sense decisions obertes: una plantilla defineix un servei (fases, tasques
encadenades amb marges, pla de cobrament en percentatges i, si cal, línies de pressupost); es tria en plantejar l'oferta
al client; en guanyar-la, una pantalla «Prepara el projecte» deixa fixar l'inici i retocar dates i tasques abans de
crear-lo; el projecte queda lligat a l'oferta, al pressupost i al client. Tot per API, MCP i assistent. El retoc del menú lateral surt abans (v0.36.5); el redisseny visual
(Projectes, Tasques, Avui, economia del projecte, Clients) va a la v0.38.0 ([`visual-redesign`](../visual-redesign/map.md)).

## Notes

- Demanat pel propietari el 2026-12-11 (xat): estandarditzar com es fan ofertes i projectes, no deixar-se res i fer
  l'onboarding de persones més fàcil. Exemple: una formació amb dos cobraments del 50 % (en tancar i en acabar) i les
  tasques «Validació de l'índex», «Elaboració del temari» (després del primer cobrament, ~1–1,5 setmanes després de la
  validació), «Impartició» (sense marge fix), «Certificats», «Tancament».
- Versió: **v0.37.0**, slug `offer-to-project` (CONFIRMAT pel propietari, 2026-12-11). El retoc del menú surt abans, a la v0.36.5.
- Base que ja existeix (no duplicar):
  - plantilles de projecte (v0.23.0, [mapa](../project-templates/map.md)): fites i tasques amb dies relatius des de
    l'inici, rols, pressupost i contracte, automatitzacions en pausa; es trien en crear un projecte o en guanyar un
    plantejat; el projecte recorda `template_id`;
  - projectes plantejats (v0.10.0, [mapa](../clients-pipeline/map.md)): `idea → sent → won | lost`, import i hores
    estimats; guanyar crea el projecte en esborrany i el lliga (`planned_projects.project_id`);
  - pressupostos (v0.26.0, [mapa](../accounting/map.md)): lligats a un plantejat i a un projecte, amb **pla de
    facturació** (`quote_milestones`: etiqueta, % o import, data prevista) i factura per fita;
  - **cap dependència entre tasques** ni marge entre elles: avui les dates només surten de l'inici.
- Col·lisió de noms: «Propostes» al menú és la safata d'aprovació de propostes dels agents (v0.7.0).
- Invariants: permisos al servidor; la marca de comptabilitat és una paret (els membres del projecte no veuen factures);
  imports amb permís i, per als agents, via proposta; desconegut ≠ zero; tot per API i agents.
- Retoc del menú: propostes en HTML de Grok 4.7, GPT 6.2 i Claude a `product/design/sidebar-botons/` (2026-12-11).
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.

## Decisions so far

- [Ofertes, plantilles i projectes en eines comparables](./decisions/01-ofertes-plantilles-i-projectes-en-eines-comparables.md) ([asset](./assets/01-ofertes-plantilles-i-projectes-en-eines-comparables.md)) — servei = plantilla triada a l'oferta; marge amb mínim i màxim; proposar i no moure; cobrament en % = «a punt per facturar»; cap eina bloqueja per cobrament.
- [Què és una oferta i com es diu](./decisions/02-que-es-una-oferta-i-com-es-diu.md) — el projecte plantejat, rebatejat «Oferta» a la UI (API igual); el tipus és la plantilla; bloc «Origen» al projecte.
- [Què afegeix una plantilla de servei](./decisions/03-que-afegeix-una-plantilla-de-servei.md) — fites → fases; «després de» amb marge mínim/màxim o obert; pla de cobrament en % amb moment; línies de pressupost opcionals; compatible amb la v0.23.0.
- [Dependències entre tasques al projecte](./decisions/04-dependencies-entre-tasques-al-projecte.md) — dependències reals al projecte; «Reprograma les N següents» amb vista prèvia, mai sol; marge obert = «per programar».
- [Prepara el projecte en guanyar](./decisions/05-prepara-el-projecte-en-guanyar.md) — plantilla triada a l'oferta; pantalla editable (inici, dates, marges, tasques, rols) i tot o res; actiu amb data d'inici.
- [Cobraments i execució](./decisions/06-cobraments-i-execucio.md) — la tasca que espera un cobrament avisa i no bloqueja; fase acabada → fita «a punt per facturar» i avís a comptabilitat; res es factura sol.
- [API, agents i abast](./decisions/07-api-agents-i-abast.md) — tot per API/MCP/assistent amb `preview`; imports per proposta; plantilla «Formació» d'exemple per API a producció; v0.37.0.
- [Prototip del flux](./decisions/08-prototip-del-flux.md) ([r2 de Claude](./assets/08-prototip-r2-claude.html)) — una cadena vertical que és alhora calendari i llista; cobraments clavats a la franja de fases; tasques en paral·lel en un segon carril (i sense conflicte a Avui); pressupost acceptat, desmarcat; guanyar sense crear demana la data d'arrencada; fases amb els tons de l'app.
- [Botons del menú lateral](./decisions/09-botons-del-menu-lateral.md) — «Fitxa de pàgina» (claude-2): la pàgina actual és una fitxa del color de la pàgina amb vora de tinta i ombra recta de 2 px; la resta sense caixa i el hover subratlla (CONFIRMAT 2026-12-11).

## Not yet specified

<!-- buit: destinació assolida (2026-12-11). El text o les condicions comercials a la plantilla queden fora (INICIAL, per defecte; vegeu Out of scope). -->

## Out of scope

- Text o condicions comercials de l'oferta dins la plantilla de servei (INICIAL, 2026-12-11).

- Redisseny visual de Projectes, Tasques, Avui, economia del projecte i Clients: v0.38.0, [`visual-redesign`](../visual-redesign/map.md) (separat el 2026-12-11).

- Aplicar una plantilla a un projecte que ja existeix (fora des de la v0.23.0; es revisa a la pregunta 22).
- Signatura electrònica de l'oferta, passarel·les de pagament, facturar sol sense una persona.
