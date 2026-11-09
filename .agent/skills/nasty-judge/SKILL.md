---
name: nasty-judge
description: Invoke when the user tells you to "call the nasty judge", "do a judgement" or "review with judge/codex". It will review a PR, a version or the last commits.
---

# Review amb Codex CLI

1. Comprova que `codex` estigui instal·lat i autenticat.
2. Determina l’abast:
   - PR: identifica el PR i la seva branca base.
   - Versió: identifica la versió actual i la versió anterior que cal comparar.
   - Si “l’últim” és ambigu —per exemple, últim PR creat o últim actualitzat—, pregunta a l'usuari per clarificar.
3. Assegura’t que Codex revisarà els canvis reals del PR o de la versió, no només l’estat actual del checkout.
   No canviïs de branca ni alteris el worktree de l’usuari sense permís.
4. Executa Codex en mode de només lectura. Demana-li defectes concrets, regressions i riscos, amb fitxer/línia i justificació.
5. Retorna les troballes prioritzades. No apliquis correccions ni publiquis comentaris al PR.

Si el checkout ja és a la branca del PR:
`codex exec --sandbox read-only review --base <branca-base>`

Per a altres casos, prepara una branca temporal amb els canvis exactes del PR o de la versió abans de fer la revisió.

## Comunicació
MAI assumeixis que saps alguna cosa, si tens qualsevol dubte o hi ha alguna cosa que tingui marge d'ambigüetat, pregunta-ho a l'usuari.
Pren decisions basades en el codi i els documents del producte. No imaginis el que fa el producte, si no queda clar pregunta.
Fes les preguntes que creguis necessaries fins a estar segur de que la teva versió de la tasca i la versió de la tasca de l'usuari son exactament la mateixa.
