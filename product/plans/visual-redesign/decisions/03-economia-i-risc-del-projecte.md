## Question

Com se simplifica l'economia del projecte (hores, preu per hora, pressupost) i quan un projecte està en risc, perquè
deixin de sortir projectes en risc que no ho estan, i com es veu el seguiment d'hores, molt visual?

## Done means

Està decidit el model simplificat (hores, preu/hora heretat, import), els senyals de risc i el disseny del seguiment,
amb una maqueta per sobre del 9/10 segons els crítics.

## Type

grilling + prototype

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-11)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-11):

- **Pressupost = hores + preu/hora.** El projecte porta hores pressupostades i un preu per hora; l'import surt sol (hores ×
  preu). En preu tancat, l'import es pot fixar a mà i les hores queden com a límit intern.
- **Tarifa heretada:** un preu/hora general de l'empresa (Configuració) i, opcional, un per client; el projecte l'hereta
  en crear-se i es pot canviar. Canviar una tarifa no recalcula els projectes existents (invariant).
- **Senyals de risc que es queden:** hores gastades vs pressupostades (només si n'hi ha; avís al 80 %, risc al 100 %,
  sense comparar amb l'avenç estimat), terminis (venciment o fites vençudes amb feina pendent), bloquejos i client
  (tasques bloquejades, sol·licituds sense resposta) i sense activitat. **Surten** del risc: «pressupost per davant de
  l'avenç» (substituït per hores vs pressupost), «cost incomplet» i «bossa exhaurida» (la bossa ja avisa al 80 i al 100 %
  a la seva targeta).
- Disseny: Claude dissenya, Grok 4.7 i GPT 6.2 Astra critiquen fins a superar el 9/10.

Tancat (2026-12-11). Maqueta validada: [projecte-economia/claude-final.html](../../../design/projecte-economia/claude-final.html)
(6 rondes + final; crítics GPT 9,3 i Grok 9,1). Valors per defecte (INICIAL):

- Nivells: «Avís» al 80 %, «En risc» al 100 % o amb el venciment passat; cada causa porta el seu nivell i la seva acció.
- «Ho sé…»: data fins a quan + nota opcional; la nota (i qualsevol motiu de revisió) només la veu qui té permís
  d'economia; la resta veu qui, fins quan i que hi ha nota.
- Sense estimació del que queda ni previsió; marge i cost intern només al Resum econòmic.
- Pressupost editable lliurement fins a la primera sessió; després cada canvi és una revisió amb motiu; un pressupost
  idèntic al vigent no es desa.
- Canvi de tarifa d'empresa o client: els projectes existents la mantenen i mostren una línia discreta «Aplica …».
- Bossa d'hores: condicions versionades per mes (autor, motiu); cada mes conserva la seva tarifa; només l'última
  revisió futura és «Programada», les anteriors «Substituïda».
- «Sense activitat»: 14 dies sense hores.
- Decimals amb coma o punt («48,50» = «48.50»); «2.400» es rebutja per ambigu (cal «2400»).
- Una pestanya «Seguiment» substitueix Hores / Economia / Pressupost i contracte.
