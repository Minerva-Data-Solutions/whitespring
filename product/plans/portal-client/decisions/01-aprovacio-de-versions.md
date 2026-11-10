## Question

Com aprova o demana canvis el client sobre una versió de lliurable: quins estats hi ha (aprovada, canvis demanats), qui del client pot decidir (qualsevol usuari amb accés o un de designat), si una decisió es pot canviar o retirar, què passa amb la decisió quan es publica una versió nova o es retira la versió, i què veu i rep l'equip (avís, tasca)?

## Done means

Estats, qui decideix, reversibilitat, efecte de versions noves o retirades i reacció interna fixats; el text a la UI deixa clar que no és una signatura legal.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10):
- **Qui:** qualsevol usuari client que veu el projecte al portal; queda registrat qui decideix.
- **Una decisió per versió:** estat únic `pendent` → `aprovada` | `canvis_demanats`; mana la darrera, i totes queden a l'historial amb actor, data i comentari.
- **Reversible mentre la versió és publicada:** es pot passar d'aprovada a canvis demanats o al revés. Si l'equip retira la versió, la decisió queda congelada i es conserva.
- **Reacció interna:** avís al responsable del projecte i a qui va publicar la versió; l'estat es veu al lliurable. No es creen tasques automàticament.

INICIAL (ajustable):
- Només es pot decidir sobre la **darrera versió publicada** d'un lliurable; publicar-ne una de nova la deixa `pendent` i les anteriors conserven la seva decisió.
- Comentari **obligatori** en demanar canvis i opcional en aprovar; es desa al fil «client» del lliurable lligat a la decisió, de manera que l'equip el veu on ja conversa amb el client.
- Només decideixen usuaris client; l'equip i els agents ho veuen (UI interna i API) però no poden decidir en nom del client.
- Cada decisió queda a `audit_events`. La UI diu «aprovació registrada», mai «signatura»: no és una signatura legal.
