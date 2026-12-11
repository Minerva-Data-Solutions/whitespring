## Question

Maqueta HTML del recorregut oferta → guanyar → «Prepara el projecte» → projecte amb origen, per reaccionar-hi abans de l'spec.

## Done means

El propietari ha vist la maqueta i n'ha dit els canvis.

## Type

prototype

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-11)

## Blocked by

- [Prepara el projecte en guanyar](./05-prepara-el-projecte-en-guanyar.md)
- [Cobraments i execució](./06-cobraments-i-execucio.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Ronda 1: [08-prototip-del-flux.html](../assets/08-prototip-del-flux.html) (Claude). Al propietari li agrada l'aspecte però
el vol més intuïtiu, senzill i visual. Ronda 2: Claude, Grok 4.7 i GPT 6.2 ([comparativa](../assets/08-comparativa.html)).

CONFIRMAT pel propietari (2026-12-11): **[08-prototip-r2-claude.html](../assets/08-prototip-r2-claude.html)**
(«clarament»). Una sola cadena vertical fa de línia de temps i de llista (l'alçada d'un marge = dies laborables; fix =
línia, rang = franja suau, obert = tram ratllat; fases = color del carril); franja de fases amb els cobraments clavats
a sobre; camí curt: servei en targetes → «Guanyada» → data → «Crea el projecte»; editar és secundari i es desfà.

Respostes a les preguntes de la ronda 2 (CONFIRMAT, 2026-12-11):

1. **Tasques en paral·lel:** sí. Una plantilla (i un projecte) pot tenir branques: dues tasques que van després de la
   mateixa es dibuixen en un segon carril. A més, a **Avui**, dues tasques (o els seus blocs) marcades com a
   paral·leles no surten com a conflicte quan se solapen a la planificació (INICIAL: una marca «en paral·lel» explícita;
   no afecta les sessions de temps reals, que continuen sense solapaments).
2. **Acceptar el pressupost en crear el projecte:** la casella surt **desmarcada**; la marca la persona.
3. **Guanyar sense crear el projecte:** sí, però demanant la **data d'arrencada**. No es creen tasques que potser no es
   faran, i tampoc no queda en un estat buit. INICIAL: el projecte neix en esborrany amb la data d'inici, el client, la
   plantilla i les fases (sense tasques), i porta «Prepara el projecte» com a acció pendent, que també surt a Avui del
   responsable quan s'acosta la data.
4. **Colors de les fases:** sí, els tons de l'app (`--tone-*`).

Defectes de la ronda 1 que també queden (per defecte): cadena com a llista amb «després de … · marge»; posar data a una
tasca «per programar» mostra «Programa les N següents»; reprogramar un rang manté la distància si hi cap, si no l'ajusta
al límit; treure una tasca enganxa les següents a la seva predecessora amb un avís; una data posada a mà en un dia no
laborable es manté amb un avís.
