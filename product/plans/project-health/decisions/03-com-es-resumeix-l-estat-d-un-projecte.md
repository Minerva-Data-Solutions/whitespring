## Question

Com es resumeixen els senyals en l'estat d'un projecte: una llista de motius sense nota, uns quants nivells (en ordre,
en risc, crític) amb regles explícites, o un estat que declara el responsable amb els senyals al costat. Si una
persona pot reconèixer o silenciar un risc (fins quan, amb quin motiu, auditat) i què passa quan el motiu canvia.

## Done means

Està decidit com es mostra l'estat d'un projecte, qui el pot matisar i com queda registrat.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-02)

## Blocked by

- [Quins senyals de risc i amb quins llindars](./02-quins-senyals-de-risc-i-amb-quins-llindars.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-02): les cinc propostes per defecte, tal com es van presentar.

- **Nivells:** l'estat es calcula amb regles fixes: «En ordre», «En risc», «Fora de pla» i un gris, «No avaluable»
  (projecte en pausa o esborrany, o cap senyal avaluable). Sempre surt amb la llista de motius. Un «En ordre» amb
  senyals no avaluables ho diu («En ordre · 2 senyals no avaluables»): desconegut ≠ sa.
- **Greus:** passen a «Fora de pla» el consum de pressupost > 100 %, el venciment del projecte passat amb feina oberta i
  la bossa d'hores esgotada. Qualsevol altre senyal actiu fa «En risc».
- **Sense estat declarat** a la v0.30.0 (FUTUR): només l'estat calculat, com a les eines de l'asset 01, que mai
  combinen els dos per fórmula.
- **Reconèixer un senyal:** el responsable del projecte o l'admin, amb motiu obligatori i una data final (per defecte 14
  dies, com a molt 30). Auditat. El senyal es continua veient marcat «reconegut», però no compta per a l'estat. Torna a
  comptar en arribar la data, o abans si empitjora: el senyal puja de nivell (de risc a fora de pla) o hi entra un
  element nou (una altra fita vençuda, una altra sol·licitud sense resposta). Es pot retirar en qualsevol moment.
- **Històric:** només els canvis d'estat, amb data i motius («en risc des del 12/11»). Sense gràfica de tendència
  (FUTUR).
