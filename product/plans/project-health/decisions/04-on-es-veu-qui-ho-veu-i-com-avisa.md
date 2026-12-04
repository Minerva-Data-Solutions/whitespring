## Question

On es veu la salut (una vista «Cartera» a Projectes, una columna a la llista, la capçalera de la fitxa, Avui del
responsable), qui la veu (responsable, membres, admin; els senyals d'imports només amb permís d'economia), si avisa
(notificació en entrar en risc, a qui, amb quina freqüència; activador d'automatització «un projecte entra en risc») i
què exposen l'API, l'MCP i l'assistent.

## Done means

Està decidit on apareix la salut, per a qui, si genera avisos o activa regles, i quin contracte d'API té.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-02)

## Blocked by

- [Com es resumeix l'estat d'un projecte](./03-com-es-resumeix-l-estat-d-un-projecte.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-02): les cinc propostes per defecte, tal com es van presentar.

- **On:** una pestanya «Cartera» a Projectes (els que tenen risc primer), una insígnia d'estat a la llista de
  Projectes, una targeta al Resum de cada projecte i, a Avui, un bloc «Els teus projectes en risc» per al responsable.
- **Qui:** qui veu el projecte en veu la salut, calculada només amb el que aquella persona pot veure. Els senyals amb
  imports (pressupost en diners) i el de cost incomplet només per a qui té permís d'economia. El portal no en rep res.
- **Avisos:** al responsable del projecte, a l'app (i per push o correu segons les seves preferències), quan el projecte
  entra «En risc» o «Fora de pla» o empitjora; com a molt un al dia per projecte, cap mentre es manté igual. L'admin no
  rep avisos: ho veu a Cartera.
- **Automatitzacions:** un activador nou, «un projecte entra en risc o fora de pla».
- **API, agents i assistent:** `GET /api/v1/projects/health` (cartera, filtres per estat i responsable) i
  `GET /api/v1/projects/{id}/health` (detall: per senyal, codi, nivell, valor, llindar, des de quan i si està
  reconegut); reconèixer i retirar el reconeixement per API. Les lectures surten com a eines MCP i l'assistent les fa
  servir per a «com van els projectes?». El resum setmanal hi afegeix els projectes que han canviat d'estat.
