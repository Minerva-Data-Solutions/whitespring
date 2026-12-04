# Salut dels projectes

## Destination

Brief + spec slim de **`project-health`**, sense decisions obertes: una vista de cartera amb els projectes en risc i el
motiu de cada risc (pressupost que es consumeix per davant de l'avanç, fites vençudes, cap activitat en dues setmanes,
sol·licituds del client sense resposta…), calculada al servidor i disponible també per API i per als agents.

## Notes

- Versió: **v0.30.0**. El propietari l'havia confirmada com a v0.25.0 (2026-12-01), però el mateix dia va donar la
  v0.25.0 a l'app instal·lable ([mapa `installable-app`](../installable-app/map.md)); aquesta passa a la següent
  (INICIAL: v0.26.0), i la v0.26.0 se l'emporta la comptabilitat, que es publica abans (2026-12-02): INICIAL v0.27.0. La
  v0.27.0 la pren la fase 2 de comptabilitat (despeses), CONFIRMAT pel propietari (2026-12-02): v0.28.0. La v0.28.0 la
  prenen els actius i amortitzacions (CONFIRMAT 2026-12-03): v0.29.0. La v0.29.0 la pren la tresoreria (PR obert,
  2026-12-03): INICIAL v0.30.0 (2026-12-04).
- Demanat pel propietari (`product/backlog.md`, punt 11): «una vista de cartera amb els projectes en risc i el motiu
  (pressupost cremat per davant de l'avanç, fites vençudes, cap activitat en dues setmanes, sol·licituds del client
  sense resposta), també per API per als agents».
- Base (v0.24.0):
  - projectes amb estat, responsable, dates d'inici i venciment, tipus de contracte, pressupost amb revisions (import i
    minuts), preus per hora, bosses d'hores, costos directes;
  - fites amb venciment; tasques amb estat, estimació, venciment, bloquejades;
  - sessions de temps tancades i en marxa; resum de seguiment a la llista de Projectes (`tracking`: hores tancades,
    tasques obertes i bloquejades, consum respecte del pressupost) i a Hores (consum i desviació prevista amb
    l'estimació pendent);
  - sol·licituds del client (estat, darrera activitat), actualitzacions publicades, portal;
  - notificacions, automatitzacions (activadors de venciment i de llindar d'hores), assistent i MCP.
- Invariants que pesen aquí:
  - **No inferir progrés de les hores consumides** (AGENTS.md): «l'avanç» ha de venir d'una altra font (tasques,
    estimació pendent, fites) o declarar-se desconegut.
  - Desconegut ≠ zero: sense pressupost o sense estimació, el senyal és «no es pot avaluar», mai «sa».
  - Permisos al servidor: imports només amb permís d'economia; un projecte que no es veu no compta; el portal no rep
    res d'això.
  - Tot per API i agents; el que calcula la salut viu a `server/services`.
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.

## Decisions so far

- [La salut de projectes en eines comparables](./decisions/01-la-salut-de-projectes-en-eines-comparables.md) ([asset](./assets/01-la-salut-de-projectes-en-eines-comparables.md)) — recerca: estat declarat o calculat (mai combinats per fórmula); en ordre / en risc / fora de pla + gris; avanç per tasques fetes, no per hores; ningú silencia riscos calculats ni exposa el motiu per API; les sol·licituds sense resposta no les fa servir ningú.
- [Quins senyals de risc i amb quins llindars](./decisions/02-quins-senyals-de-risc-i-amb-quins-llindars.md) — avanç = estimació feta ÷ total (sense estimació, «no avaluable»); vuit senyals (pressupost per davant de l'avanç, fita vençuda, venciment, inactivitat 14 dies, sol·licituds sense resposta, bloquejades, bossa esgotada, cost incomplet); llindars per defecte editables per l'admin (CONFIRMAT 2026-12-01).
- [Com es resumeix l'estat d'un projecte](./decisions/03-com-es-resumeix-l-estat-d-un-projecte.md) — en ordre / en risc / fora de pla + «no avaluable», sempre amb motius; greus: pressupost > 100 %, venciment passat, bossa esgotada; sense estat declarat; reconèixer un senyal amb motiu i data (14 dies, màx. 30), torna si empitjora; només es desen els canvis d'estat (CONFIRMAT 2026-12-02).
- [On es veu, qui ho veu i com avisa](./decisions/04-on-es-veu-qui-ho-veu-i-com-avisa.md) — Cartera a Projectes, insígnia a la llista, targeta al Resum, bloc a Avui; qui veu el projecte en veu la salut (imports només amb economia); avís al responsable un cop al dia com a molt; activador d'automatització; API, MCP, assistent i resum setmanal (CONFIRMAT 2026-12-02).

## Not yet specified

Res: destinació assolida (2026-12-02). Brief [features/project-health.md](../../features/project-health.md) i spec
[specs/project-health.md](../../specs/project-health.md).

## Out of scope

- Previsió de facturació o de tresoreria (és economia, no salut).
- Puntuacions automàtiques fetes per un model: la salut es calcula amb regles explícites al servidor.
- Estat declarat pel responsable i gràfica de tendència: FUTUR ([tiquet 03](./decisions/03-com-es-resumeix-l-estat-d-un-projecte.md)).
