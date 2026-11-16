# Automatitzacions

## Destination

Brief + spec slim de la **v0.9.0 `automatitzacions`**, sense decisions obertes: regles «quan passa X, fes Y» dins de
Whitespring, amb disparadors del portal, de tasques, de temps i venciments i programats, accions sobre tasques, avisos,
missatges a agents i webhooks signats, sempre amb els permisos de qui les crea i operables per API i MCP.

## Notes

- Versió: **v0.9.0** (tema CONFIRMAT pel propietari, 2026-11-11; abans, els documents `product-spec`, `data-model` i
  `roadmap`, fets el 2026-11-16).
- CONFIRMAT (2026-11-16):
  - Disparadors: **portal del client** (aprovació o petició de canvis, sol·licitud, fitxer), **tasques** (estat,
    responsable, tasca nova), **temps i venciments** (venciment proper o passat, hores sobre un % del pressupost) i
    **programats** (cada dia, setmana o mes).
  - Accions: **crear o canviar tasques**, **avisar persones** (app i correu), **missatge a un agent** (conversa) i
    **webhook signat** a una URL https externa.
  - Qui: **l'admin** totes; **un responsable de projecte**, les dels seus projectes. Mai més del que la persona podria
    fer a mà.
  - Identitat: la regla actua **com a qui la va crear**, amb els seus permisos; si els perd, la regla s'atura;
    auditoria «via automatització».
  - Agents (2026-11-16): **llegeixen** regles i registres i **proposen** regles noves o canvis; una persona que
    podria crear aquella regla (admin, o responsable del projecte) l'aprova i en passa a ser la creadora. INICIAL:
    la regla aprovada neix desactivada; les destinacions de webhook no es poden proposar (només l'admin, amb sessió).
- Invariants que no canvien: tot passa per `server/services` i `/api/v1` (la regla és un actor més, no una drecera);
  el que veu el client continua necessitant publicar amb permís; desconegut ≠ zero (sense pressupost no hi ha %);
  l'app funciona sense cap destinació externa; cap secret en clar ni als logs; feina asíncrona en cua sobre PostgreSQL
  (com `email_outbox` i `calendar_jobs`); webhooks amb el `safeFetch` de `server/services/net.ts` (https, sense IPs
  privades).
- Base: avisos (v0.5.0), portal (v0.6.0), propostes i converses (v0.7.0), cua i treballador del calendari (v0.8.0).
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.

## Decisions so far

- [Webhooks signats sortints](./decisions/01-webhooks-signats-sortints.md) ([asset](./assets/01-webhooks-signats-sortints.md)) — recerca: Standard Webhooks tal qual (`webhook-id`/`-timestamp`/`-signature`, HMAC-SHA256, `whsec_`), codi propi sobre `node:crypto`; cua amb ~10 intents en ~3 dies i desactivació; n8n, Zapier i Make no verifiquen HMAC sols → capçalera secreta opcional; DNS rebinding de `net.ts` tancat a la v0.8.2.
- [Models de regles en eines comparables](./decisions/02-models-de-regles-en-eines-comparables.md) ([asset](./assets/02-models-de-regles-en-eines-comparables.md)) — recerca: disparador → condicions (AND) → accions ordenades; cap regla en dispara una altra per defecte (Jira, GitHub); registre per regla; permisos del creador revalidats a cada execució; regles noves desactivades i prova amb `dryRun`.
- [Catàleg d'esdeveniments](./decisions/03-cataleg-d-esdeveniments.md) — 14 tipus en cinc grups (portal amb comentaris i canvis d'estat de sol·licituds, tasques, venciments i llindar d'hores, proposta resolta, programades); sobre comú amb `id`, `actor` i `origin`; ids + camps segurs, mai text del client, imports ni hores per persona; la regla només veu el que el seu creador veu.
- [Forma d'una regla](./decisions/04-forma-d-una-regla.md) — àmbit de projecte o d'instal·lació; disparador + filtres amb I (`in`/`not_in` sobre camps tancats) + 1–5 accions en ordre (crear o canviar tasca, avís, missatge a agent, webhook); cap regla en dispara una altra; una fallada atura les següents; marcadors `{camp}` sense lògica; neix desactivada i es prova en sec.
- [Execució, fiabilitat i registre](./decisions/05-execucio-fiabilitat-i-registre.md) — esdeveniment a la mateixa transacció i cua sobre PostgreSQL; una execució per regla i esdeveniment; el creador es revalida cada cop; només els webhooks es reintenten; pausa per permisos, 10 fallades seguides o més de 100 execucions/hora, amb avís al creador i als admins; registre de 90 dies.
- [Webhooks: destinacions, secrets i contingut](./decisions/06-webhooks-destinacions-secrets-i-contingut.md) — només l'admin dona d'alta destinacions (https públic, mai xarxa interna); Standard Webhooks amb `whsec_` mostrat un cop, rotació de 7 dies i capçalera secreta opcional, tot xifrat (`ENCRYPTION_KEY`, sense clau no hi ha webhooks); s'envia el sobre sencer del catàleg; ~10 intents en ~3 dies, desactivació per `410` o 3 dies fallant; botó de prova.
- [Regles programades i llindars](./decisions/07-regles-programades-i-llindars.md) — dia, setmana o mes a una hora, en el fus de la instal·lació; dia 31 = últim dia; una sola recuperació si s'ha perdut en 24 h; venciments a N dies (0–14) avaluats a les 08:00, un cop per tasca i data; llindar d'hores 1–200% sobre la revisió vigent, un cop per revisió.

## Not yet specified

- Editor de regles a la UI (formulari guiat, plantilles de regles habituals): detall de la fase B (spec), no cal tiquet. Destinació assolida (2026-11-16).

## Out of scope

- Executar codi o scripts arbitraris dins d'una regla.
- Cridar models d'IA des de Whitespring (els agents continuen fora).
- Webhooks d'entrada genèrics (els avisos de Google Calendar ja tenen la seva ruta).
