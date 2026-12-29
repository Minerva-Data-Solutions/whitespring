# Resposta al cas 03

Tercera ronda. El propietari va demanar aturar-se si encara hi havia troballes, les va veure i el 2026-12-29 va demanar
corregir-les i fer un [repàs més](../04-security-performance-code-ui/case.md), amb el rendiment inclòs. Totes corregides menys F5.

| Troballa | Què s'ha fet |
|---|---|
| F1 | La caixa diu de quan és (`changedAt`), i cada nota escrita, canviada o esborrada ho mou: «Comença de nou» s'atura amb `409 stale` |
| F2 | Les notes es demanen dient la caixa (`vaultId`); si ja és una altra, `409 vault_changed` i el navegador torna a buscar caixa i clau. Desar o esborrar una nota no la diu: el seu id ja és d'una sola caixa, i quan aquesta desapareix la nota també (404) |
| F3 | La carta diu quan la vas posar on és (`placedAt`, només a qui la té), i moure-la o descartar-la ho ha de dir igual. Substitueix `from` |
| F4 | Restablir la contrasenya tanca les notes, treu la clau i ho diu a les altres pestanyes. També quan l'app troba que la sessió ha caducat |
| F5 | **No es fa.** L'estil de l'app (Tailwind 4) ja demana Safari 16.4, Chrome 111 o Firefox 128, i tots tenen `BroadcastChannel`: un navegador sense no hi arriba |
| F6 | Un sol `useSignOut` per a l'equip i el portal: si el servidor no tanca la sessió, ho diu i no se'n va; les notes sí que queden tancades |
| F7 | L'editor es tanca, i ho diu, si la nota s'esborra en una altra pestanya. Si s'ha canviat, el text escrit es queda i desar diu que hi ha una versió nova |
| F8 | Una resposta que arriba quan ja hi ha hagut un altre canvi no es pinta: es torna a llegir |
| F9 | La contrasenya es comprova i, dins la mateixa transacció que fa el canvi, es mira que encara sigui la mateixa |
| F10 | La llista torna a començar i ho diu |
| F11 | «Edita» obre l'editor |
| F12 | Sortir a mitges treu el codi i la contrasenya de la pàgina |
| F13, F14, F15 | L'ajuda de teclat va amb el dibuix; dues tires amb el mateix nom porten un número; reduir el moviment es mira a cada dibuix |
| F16 | Afegit a `docs/verification.md` |
