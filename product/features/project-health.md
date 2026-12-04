# Salut dels projectes

## Version

**v0.30.0** (INICIAL, 2026-12-04): planificada com a v0.26.0, però de la v0.26.0 a la v0.28.0 són la comptabilitat i la
v0.29.0 la tresoreria (PR obert); és la següent funció del backlog (punt 11). Les nòmines (fase 4 de comptabilitat) encara
no tenen número: si es comencen abans, aquesta passa a la versió lliure següent.

## Plan

- Mapa: [plans/project-health/map.md](../plans/project-health/map.md) (decisions 01–04 tancades, 2026-12-01 i
  2026-12-02). Forge: TBD.
- Spec: [specs/project-health.md](../specs/project-health.md).

## Description

Whitespring diu de cada projecte actiu si va «En ordre», «En risc» o «Fora de pla», i per què: pressupost que es
consumeix per davant de l'avanç, fites vençudes, venciment a prop amb feina pendent, dues setmanes sense activitat,
sol·licituds del client sense resposta, tasques bloquejades, bossa d'hores esgotada o cost incomplet. Tot es calcula al
servidor amb regles explícites i es pot llegir per API, per MCP i des de l'assistent.

## Value

Avui, saber quins projectes es torcen vol obrir-los un per un i fer números. Una cartera ordenada per risc, amb el motiu
escrit, fa que el responsable i l'admin actuïn abans que el client ho noti, i que un agent pugui respondre «com van
els projectes?» amb dades, no amb impressions.

## Primary User Stories

1. Com a l'admin, obro Projectes → Cartera i veig primer els projectes fora de pla i en risc, cadascun amb els seus
   motius i des de quan.
2. Com a responsable, a Avui veig «Els teus projectes en risc» i rebo un avís quan un projecte meu hi entra o empitjora.
3. Com a responsable, reconec un senyal que ja tinc controlat («el client ha aprovat ampliar el pressupost») fins a una
   data; si empitjora abans, torna a comptar.
4. Com a agent, crido `GET /api/v1/projects/health` i preparo el resum de la setmana amb els projectes que han canviat
   d'estat.

## Requirements

- R1 Vuit senyals amb la font i el llindar del [tiquet 02](../plans/project-health/decisions/02-quins-senyals-de-risc-i-amb-quins-llindars.md);
  llindars per defecte que l'admin canvia a Configuració.
- R2 Avanç = estimació de les tasques fetes ÷ estimació total; mai a partir de les hores. Sense estimació, els senyals
  que el necessiten són «no avaluables».
- R3 Estat: «En ordre», «En risc», «Fora de pla» o «No avaluable», sempre amb els motius; greus: pressupost > 100 %,
  venciment passat amb feina oberta, bossa esgotada.
- R4 Reconèixer un senyal (responsable o admin), amb motiu i data final (14 dies per defecte, 30 com a màxim), auditat;
  torna a comptar si arriba la data o si empitjora.
- R5 Es desen els canvis d'estat (data i motius); l'avís al responsable surt en entrar en risc o fora de pla o en
  empitjorar, com a molt un al dia per projecte.
- R6 Es veu a Projectes → Cartera, a la llista de Projectes, al Resum del projecte i a Avui del responsable.
- R7 Activador d'automatització «un projecte entra en risc o fora de pla».
- R8 API (cartera, detall, reconeixements, llindars), eines MCP de lectura, l'assistent i el resum setmanal.

## Constraints

- Qui veu el projecte en veu la salut, calculada només amb el que aquella persona pot veure; imports i cost incomplet
  només amb permís d'economia. Res al portal.
- Desconegut ≠ sa: sense dades, «no avaluable», mai «en ordre» en silenci.
- Regles al servidor, sense model. Sense dependències noves.

## Dependencies

- Pressupostos i revisions, fites, tasques, temps, sol·licituds del client, bosses d'hores (v0.18.0), jornada i
  festius (v0.19.0), avisos i push (v0.5.0, v0.25.0), automatitzacions, resum setmanal (v0.7.0).
