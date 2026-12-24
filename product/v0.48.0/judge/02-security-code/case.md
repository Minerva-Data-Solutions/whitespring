# Cas 02 — Portal de client sencer (seguretat i qualitat del codi)

- **Abast:** `git diff main...HEAD -- . ':!product' ':!server/database/migrations/meta'`, amb més atenció a OR-6, OR-7, les correccions del [cas 01](../01-security-code/astra.md) i la fusió de totes tres coses.
- **Lents:** seguretat i qualitat del codi.
- **Jutge:** un de sol, per decisió del propietari. Segona ronda de tres com a màxim.
- **Decidit pel propietari o documentat, no és una troballa nova:** les fites compartides es continuen editant des de l'equip sense tornar a publicar; el portal d'un projecte en pausa respon 404; els límits coneguts de `docs/product-spec.md` › «Portal de client».
- **Regles:** `AGENTS.md` (invariants), `.agent/rules/`, `CODE-STYLE.md` i `SOFTWARE-DESIGN.md` de l'skill `refactor`, brief i spec.
