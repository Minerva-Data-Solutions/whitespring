# Resposta al cas 04

Astra demana corregir F1 abans de publicar i F2–F7 abans d'obrir les notes. Corregides totes menys F6. No hi ha hagut una
altra ronda que ho confirmi.

| Troballa | Què s'ha fet |
|---|---|
| F1 — Una sessió acabada des d'un altre lloc deixa les notes a la vista | Qualsevol lectura de l'app que rep «no has entrat» tanca les notes, treu la clau i ho diu a les altres pestanyes. La pàgina no es torna a carregar sola: s'enduria el que algú estigués escrivint |
| F2 — Un codi cancel·lat mentre es feia | Deixar-lo també anul·la el que encara s'està fent: ni es veu ni es guarda |
| F3 — Una resposta lenta tancava el text següent | Només tanca el diàleg qui l'ha obert. Mentre s'envia, el text no es pot canviar |
| F4 — Una resposta vella per sobre d'una lectura nova | Cada lectura que es pinta també compta com un canvi: la resposta que arriba després torna a llegir |
| F5 — «Avui» obert hores ensenya notes esborrades | Es comproven quan «Avui» es torna a llegir, si fa més de cinc minuts, i de seguida si la nota del dia no hi és |
| F6 — Treure una carta de projecte esborra de quan era | **No es fa.** La pantalla vella diu «no la tens», que és cert, i «Penja-la» fa el que diu. Es desfà amb un clic; guardar-ne la història demanaria files de cartes que ningú té |
| F7 — Una nota amb l'id d'una altra caixa | Desar i esborrar diuen la caixa (`vaultId`): `409 vault_changed` si és una altra |
| F8 — Totes les notes de cop | Es pinten de 50 en 50, i si la caixa no ha canviat (`changedAt`) no es tornen a baixar ni a desxifrar. Baixar-les per pàgines queda per quan algú en tingui milers: 1.000 són 366 KB i 18 ms |
| F9 — L'arbre es dibuixava cada segon, i sense parar amb el dit quiet | Les tires només canvien quan canvien, i cada estirada compta un sol cop. Una prova compta els dibuixos: zero quan no passa res |
| F10 — Una petició més cada cop que «Avui» es llegeix | Les tires es tornen a llegir només quan es fa alguna cosa amb una carta o es torna a la pestanya |
| F11 — El focus es perdia | Es queda a la carta, a la que n'ocupa el lloc o al títol |
| F12 — Set tires sense WebGL | Sis com a màxim als dos llocs |
| F13 — Falta el registre | Hi és: el material que se li va passar no l'incloïa. La prova de la caixa nova ara n'obre una amb una nota a dins |
