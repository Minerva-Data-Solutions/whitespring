# Resposta al cas 03

Tercera i última ronda: encara hi ha troballes, i el propietari va demanar aturar-se aquí. **Cap de codi no s'ha corregit**; decideix
ell. La lectura de sota és del codi, sense haver reproduït els casos.

| Troballa | És certa? | Què costa |
|---|---|---|
| F1 — «Comença de nou» confirmat en un navegador esborra notes escrites mentrestant en un altre | Sí. Fan falta dos navegadors i la confirmació oberta | Petit: comptar també els canvis de notes |
| F2 — Una clau vella amb les notes d'una caixa nova: es veuen com a il·legibles i es poden esborrar | Sí, entre dos navegadors i durant uns minuts | Petit: dir la caixa en llegir i en desar |
| F3 — Una confirmació vella de treure una carta la treu encara que s'hagi tornat a guardar | Sí. És la F10 del cas 02, que ara té més dany perquè descartar és definitiu | Mitjà: un comptador nou a la base de dades |
| F4 — Canviar la contrasenya tanca les sessions, però no les notes obertes en altres pestanyes | Sí. És la que té més sentit corregir | Molt petit |
| F5 — Navegadors sense `BroadcastChannel` | Sí, però tots els actuals el tenen (Safari des del 2022) | Petit |
| F6 — Si el servidor falla en sortir, sembla que s'ha sortit i no | Sí. La pantalla ja feia veure que s'havia sortit abans d'aquesta versió; ara, a més, les altres pestanyes es tornen a obrir | Petit |
| F7, F8, F9 — Edicions i contrasenyes que canvien a mig camí | Sí, en marges de segons | Petit |
| F10 — Si es retira l'última carta de la pàgina, «Mostra'n més» falla fins que es recarrega | Sí; el missatge en català sí que hi és | Molt petit |
| F11 — «Edita» que no fa res en obrir una carta pròpia per l'enllaç | Sí, només amb un enllaç escrit a mà | Molt petit |
| F12 — Tancar la finestra a mig preparar les notes deixa el codi de recuperació a la pàgina | Sí, dins la sessió de la mateixa persona | Molt petit |
| F13, F14, F15 — Ajuda de teclat sense arbre, dues tires amb el mateix nom, reduir el moviment sense recarregar | Sí | Molt petit |
| F16 — Falta el registre a `docs/verification.md` | Sí. Afegit | Fet |
