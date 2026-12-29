# Cas 01 — Coses ben fetes sencer

- **Abast:** `git diff origin/main...HEAD -- . ':!server/database/migrations/meta'` (PR #36).
- **Lents:** seguretat i privacitat, qualitat del codi, comportament de la interfície i accessibilitat.
- **Jutge:** un de sol (Codex), com diu la skill del repositori. Primera ronda de tres com a màxim.
- **Decidit pel propietari, no és una troballa nova:** les notes s'obren amb la contrasenya d'entrar i la clau es recorda
  al navegador fins a tancar la sessió; el servidor rep la contrasenya en entrar (límit documentat); les notes privades
  no surten a l'API d'agents; les cartes són text normal a la base de dades; les de projecte les veu qui veu el projecte.
- **Invariants a trencar:** el servidor mai rep el text, la clau ni el codi d'una nota; qui escriu una carta mai sap que
  s'ha descartat; cap carta pendent o guardada és visible per a tercers, admin inclòs; una contrasenya nova no perd notes.
- **Regles:** `AGENTS.md`, `.agent/rules/`, `CODE-STYLE.md` i `SOFTWARE-DESIGN.md` de l'skill `refactor`, el
  [brief](../../../features/well-done.md) i l'[spec](../../../specs/well-done.md).
