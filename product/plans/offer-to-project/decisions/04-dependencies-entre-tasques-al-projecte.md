## Question

Si les dependències amb marge existeixen només en materialitzar o també al projecte creat, i què passa quan una tasca s'endarrereix.

## Done means

Està decidit si hi ha dependències reals entre tasques i com es reprogramen les següents.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-11)

## Blocked by

- [Què afegeix una plantilla de servei](./03-que-afegeix-una-plantilla-de-servei.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer
CONFIRMAT pel propietari (2026-12-11): **les dependències també existeixen al projecte.** Per defecte (CONFIRMAT pel propietari (2026-12-11: «agafar les de per defecte»)):

- Dependència final → inici entre tasques del mateix projecte, amb el marge; sense cicles.
- Si una tasca s'endarrereix, el projecte ofereix «Reprograma les N següents»: primer la vista prèvia del canvi
  (`preview`), després l'ordre explícita; mai es mou res sol i les tasques tancades no es mouen.
- Un marge obert deixa la tasca «per programar», visible a Avui i al projecte fins que algú li posa data.
