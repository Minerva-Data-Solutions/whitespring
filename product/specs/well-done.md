# Coses ben fetes — spec

## Version & scope

**v0.49.0** · brief [features/well-done.md](../features/well-done.md) · mapa
[well-done](../plans/well-done/map.md).

**Dins:** R1–R7 del brief. **Fora:** punts, ratxes i rànquings; fotos i adjunts; respostes a una carta; l'app de Mac;
el portal; exportar les cartes.

## Decisions locked

Del propietari, CONFIRMAT (2026-12-29):

- [01 Privacitat, propostes i reforç](../plans/well-done/decisions/01-privacitat-propostes-i-reforc.md): notes privades
  amb la contrasenya d'entrar i la clau recordada; qui rep decideix; una carta al dia i repàs del divendres.
- [02 Disseny de la carta](../plans/well-done/decisions/02-disseny-de-la-carta.md): Tira de desig.
- [03 Qui veu els comentaris de projecte](../plans/well-done/decisions/03-qui-veu-els-comentaris-de-projecte.md): qui
  veu el projecte.

Decisions de spec, INICIALS.

**Dues coses diferents.** Les *notes privades* són xifrades i només les llegeix qui les escriu. Les *cartes* (rebudes i de
projecte) són text normal a la base de dades: l'app no les ensenya a l'admin, però no estan xifrades. La pantalla ho ha
de dir: «Guardada per a mi» no és el mateix que «Privada».

**Notes privades**

- **Claus:** el navegador crea una clau de notes a l'atzar (AES-256-GCM). La desa al servidor embolcallada dues vegades:
  amb una clau treta de la contrasenya (PBKDF2-SHA-256, sal pròpia, 600.000 iteracions) i amb una treta del codi de
  recuperació (28 caràcters a l'atzar, 140 bits). Tot amb Web Crypto, sense cap biblioteca.
- **Cada nota:** IV nou per a cada desada, i l'id de la nota i el de la persona com a dades autenticades, perquè un text xifrat no es
  pugui canviar per un altre. El servidor sap que hi ha una nota, la data i la mida aproximada.
- **Primera nota:** demana la contrasenya un cop (el servidor la comprova amb `verifyPassword` de Better Auth), ensenya el
  codi de recuperació i no crea res fins que la persona confirma que l'ha desat (si recarrega la pàgina, torna a començar). El codi no es torna a ensenyar; se'n pot
  crear un de nou, que anul·la l'anterior quan es confirma.
- **Clau recordada:** es desa a IndexedDB com a `CryptoKey` no exportable, lligada a l'id de la persona. En entrar, el
  formulari ja té la contrasenya i la torna a obrir sola. S'esborra en tancar la sessió i si entra una altra persona, i les altres pestanyes es tornen a carregar: no hi queda res de ningú.
  Si no hi és, l'apartat demana la contrasenya.
- **Contrasenya nova:** avui només es canvia amb un enllaç de restabliment, on l'antiga no hi és. Les notes queden
  tancades i s'obren amb el codi de recuperació, que torna a embolcallar la clau amb la contrasenya nova. Sense el codi,
  es queden tancades; «Comença de nou» les esborra, amb confirmació. La pàgina de restabliment ho avisa abans.
- **Sense context segur:** Web Crypto només funciona amb HTTPS (o `localhost`). Si no, l'apartat ho explica i no deixa
  escriure notes privades: mai es desen sense xifrar.
- **Límit conegut:** el servidor rep la contrasenya en entrar i serveix el codi de l'app; qui el controlés del tot podria
  capturar-la. Es diu a la documentació i a l'ajuda de la pantalla. No es promet més.
- **Esborrar** una nota privada l'esborra de debò, amb confirmació: arxivar-la no serviria a ningú més.

**Cartes**

- Fins a 280 caràcters, text pla (sense Markdown ni enllaços actius). Cal un destinatari, un projecte o tots dos.
- **Destinatari:** una persona activa de l'equip, mai un agent, un client ni un mateix. Si hi ha projecte, l'ha de veure.
- **On va:** `tree` (penjada, la veu qui toca), `mine` (guardada, només per a mi, també al meu arbre) o `none`
  (descartada). Es pot canviar sempre. Qui l'ha escrita només veu «Lliurada» o «Penjada»: mai que s'ha descartat.
- **De projecte sense destinatari:** surt de seguida a la fitxa del projecte; qui la vulgui se la penja a l'arbre.
- **Editar:** qui l'escriu, mentre ningú l'ha penjada ni guardada. **Retirar:** qui l'escriu, si és pendent o de projecte sense
  destinatari; una carta acceptada ja és de qui la té.
- **Si es perd l'accés al projecte:** qui la va rebre, i qui l'hi va enviar, conserven el text, sense el nom del projecte; la resta
  deixa de veure-la. Una de projecte sense destinatari la perd també qui la va escriure.
- **Què veu l'equip:** en obrir l'arbre d'algú (Equip i bosc), les seves cartes penjades que qui mira pot veure. Si
  la persona amaga l'arbre a l'equip, tampoc surten, ni a la fitxa del projecte. Mai un recompte.
- **Agents d'empresa:** 403. Un reconeixement ve d'una persona. Els assistents que actuen per ella sí que en poden escriure.

**Avís:** `well_done_received`, a l'app i amb l'autor, sense el text de la carta ni el nom del projecte. Correu i push apagats per defecte
(es poden activar). `notify` avui envia correu per defecte a tots els tipus: cal una llista de tipus sense correu per defecte.

**A l'arbre**

- Fins a sis tires (quatre si el dibuix fa menys de 260 px d'alt): la carta del dia i les més recents. La resta, a l'apartat.
- Són botons HTML sobre el llenç, lligats a punts de la copa. Les de darrere queden sota el llenç, que és transparent.
  Es mouen en girar l'arbre i s'aturen: cap bucle d'animació; quietes amb «reduir el moviment».
- Un arbre sense copa encara (els primers nivells) les té en un bastonet clavat a l'herba.
- La mena es distingeix per la icona i la forma, no només pel color. Les privades es veuen lligades i s'obren en tocar-les.

**Reforç a Avui**

- **Carta del dia:** la tria el servidor, sempre la mateixa durant el dia, entre les penjades, guardades i privades de
  fa més de set dies; abans de repetir-ne una, passen totes. Si no n'hi ha cap, no surt res.
- **Repàs del divendres:** les rebudes de la setmana i un espai per escriure'n una, privada o per a algú. Es tanca per aquella setmana.
- Un sol interruptor a Configuració › Temps, al costat de l'arbre, amaga totes dues coses. L'apartat hi és sempre.

## User stories & flows

1. **Apartat** `/well-done`, al menú: «Per llegir» (pendents), i la col·lecció amb els filtres Totes · Rebudes · De
   projecte · Privades. «Escriu-ne una» pregunta per a qui: per a mi (privada), per a algú, o per a un projecte.
2. **Rebre:** avís → la tira s'obre → «Penja-la a l'arbre», «Guarda-la per a mi», «Descarta-la».
3. **Projecte:** una secció «Coses ben fetes» a la fitxa, amb «Escriu-ne una» i «Penja-la al meu arbre».
4. **Avui:** tocar una tira obre la carta; tocar l'arbre obre el detall de sempre.

## Architecture touchpoints

- `server/services/well-done/`: `cards.ts` (permisos i destí), `private-notes.ts` (només text xifrat), `daily.ts`.
- `app/utils/private-notes/`: `crypto.ts` (pur) i `key-store.ts` (IndexedDB). El text desxifrat mai va a `useRead` ni a cap
  memòria compartida, i es pinta com a text, mai com a HTML.
- `app/utils/work-tree/hangs.ts`: punts de la copa, pur. `WishStrip.vue` i `HungStrips.vue`, compartits per «Ara» i Equip.
- `login.vue` obre la clau després d'entrar; `useSignOut` (el mateix al portal) l'esborra; `reset/[token].vue` avisa,
  l'esborra i ho diu a les altres pestanyes.

## API

Etiqueta «Well done»; `auth: 'any'`, `personOnly` no (els assistents hi arriben); agents 403 al servei.

- `GET /api/v1/well-done?box=pending|collection|written` (`after` = l'última llegida) · `GET /api/v1/well-done/{id}` · `POST /api/v1/well-done` (`Idempotency-Key`; `{ body, recipientId?, projectId? }`)
- `PATCH /api/v1/well-done/{id}` (`version`) · `PUT /api/v1/well-done/{id}/place` (`{ place: 'tree' | 'mine' | 'none', placedAt, version }`, tots dos com
  els deia la carta: ningú penja un text que ha canviat després de llegir-lo, ni mou o descarta una carta que mentrestant
  s'ha mogut, encara que hagi tornat al mateix lloc; `none` porta `confirm: 'destructive'`)
- `POST /api/v1/well-done/{id}/withdraw` (`version`, `confirm: 'destructive'`)
- `GET /api/v1/projects/{id}/well-done` · `GET /api/v1/users/{id}/well-done` (només les que qui pregunta pot veure)
- `GET /api/v1/today` hi afegeix `wellDone`: carta del dia i, el divendres, el repàs. D'una nota privada, només l'id.

Notes privades, `auth: 'session'` i `personOnly`, perquè només el navegador les pot obrir (excepció a «tot operable per API»):

- `GET /api/v1/me/private-notes?vaultId=` (només les de la caixa de qui es té la clau; si no, `409 vault_changed`) ·
  `POST /api/v1/me/private-notes` · `PUT|DELETE /api/v1/me/private-notes/{id}` (`vaultId`, `version` i,
  en desar, el text xifrat)
- `GET|PUT /api/v1/me/private-vault` (claus embolcallades) i `POST …/restart` («Comença de nou»). Crear-lo, canviar-lo o
  esborrar-lo demana la contrasenya, que ha de ser encara la d'ara quan es fa. Canviar-lo diu quina caixa hi havia a la
  pantalla (`known`: `id` i `version`); esborrar-lo, també de quan és (`changedAt`, que canvia amb cada nota): una nota
  escrita en un altre navegador mentre es confirmava ho atura. Desar-lo diu de qui és (`userId`), perquè una pàgina d'abans no en creï un per
  a qui hagi entrat després.

Errors nous: `invalid_recipient`, `card_closed`, `vault_changed`, `vault_exists`, `wrong_password`; `stale` ja hi és. Un projecte
que no es veu respon 404, com arreu.

## Schema

Migració nova, no destructiva:

- `well_done_cards`: `id`, `author_id`, `recipient_id?`, `project_id?`, `body`, `discarded_at?`, `withdrawn_at?`,
  `taken_at?` (el primer cop que algú se la queda: ja no es pot editar mai més, i així l'autor no nota que s'ha deixat
  anar), `version`, dates. Check: destinatari o projecte, i autor diferent del destinatari.
- `well_done_hangs`: `card_id`, `user_id` (clau primària conjunta), `shared`, `shown_on?` (l'últim dia que va ser la carta
  del dia), dates. Amb fila i `shared`, és a l'arbre a
  la vista; sense `shared`, guardada. Pendent: té destinatari, cap fila i no descartada.
- `private_vaults`: `id`, `user_id` (únic), `by_password` i `by_recovery` (la clau embolcallada, amb la seva sal i iteracions),
  `version`, dates.
- `private_notes`: `id` (el tria el navegador, perquè va dins les dades autenticades), `vault_id`, `ciphertext` (amb límit de
  mida), `shown_on?`, `version`, dates. Penja de la caixa: «Comença de nou» l'esborra amb totes les notes, i una pestanya
  oberta amb la clau vella no hi pot desar res (`vault_changed`).
- `user.show_well_done` (per defecte `true`) i `user.well_done_week_closed` (data).

## Behaviors

Per ordre de risc:

1. **El servidor mai rep el text ni la clau d'una nota privada:** ni en peticions, ni en respostes, logs, auditoria o exportacions.
2. **Permisos:** una carta pendent o guardada és 404 per a tothom menys qui l'escriu i qui la rep, admin inclòs.
3. **Projecte:** la visibilitat es mira cada vegada; moure el projecte o tancar l'àrea la canvia a l'instant.
4. **No perdre notes:** contrasenya nova + codi = notes obertes. Un codi dolent no toca res.
5. **Tancar la sessió** esborra la clau del navegador; una altra persona al mateix navegador no obre res.
6. **Auditoria:** crear, penjar, despenjar i retirar cartes, sense el text. Guardar-la o descartar-la no hi queda: l'autor
   no ho ha de saber, i un admin tampoc. Les notes privades no s'auditen.
7. **Avui** funciona igual sense cap carta, amb les notes tancades o sense WebGL.
8. **Accessibilitat:** tot amb el teclat, focus visible, 360 px, i les tires són una llista per al lector de pantalla.

## Build tickets

### OR-1 — Cartes: model, permisos i API

- **Scope:** migració de cartes, servei, rutes, avís amb correu apagat per defecte, auditoria, contractes.
- **Deps:** cap.
- **Done means:** per API, una persona n'envia una a una altra; ningú més la veu fins que es penja, i una de projecte la veu només qui veu el projecte.
- **Checklist:** `tests/well-done.test.ts` (matriu de qui veu què, admin, agent, client, àrea només per a membres, projecte mogut); `contracts.test`; `assistant.test` (llista destructiva).

### OR-2 — L'apartat i la secció del projecte

- **Scope:** `/well-done`, menú, tira oberta, escriure, decidir, secció a la fitxa del projecte, i18n.
- **Deps:** OR-1.
- **Done means:** tot el recorregut d'enviar, llegir i decidir es fa des de la UI i amb el teclat.
- **Checklist:** e2e amb axe, 360 px, clar i fosc.

### OR-3 — Notes privades

- **Scope:** migració i rutes, xifratge, clau al navegador, codi de recuperació, contrasenya nova, «Comença de nou», avís a la pàgina de restabliment.
- **Deps:** OR-2.
- **Done means:** una nota escrita al navegador és il·legible a la base de dades, s'obre en tornar a entrar i es recupera amb el codi després de restablir la contrasenya.
- **Checklist:** proves del xifratge (anada i tornada, text manipulat, nota canviada per una altra), cap text en clar a peticions ni a la BD, tancar la sessió, segona persona; e2e del restabliment; revisió de seguretat abans de publicar.

### OR-4 — Tires a l'arbre

- **Scope:** punts de la copa a les cinc espècies, tires a «Ara» i a l'arbre dels altres, obrir-les.
- **Deps:** OR-2 (les privades, OR-3).
- **Done means:** les cartes pengen a les cinc espècies i a tots els nivells, giren amb l'arbre i s'obren amb ratolí, dit i teclat.
- **Checklist:** `work-tree-scene.test` (punts estables per persona), e2e, cap redibuix quan res canvia.

### OR-5 — Carta del dia i repàs del divendres

- **Scope:** `daily.ts`, `wellDone` a `GET /today`, bloc a Avui, interruptor a Configuració.
- **Deps:** OR-3.
- **Done means:** cada dia surt una carta que no canvia fins l'endemà, el divendres surt el repàs, i es pot amagar tot.
- **Checklist:** proves amb data fixada (divendres, zona horària, no repetir), sense cartes, notes tancades.

### OR-6 — Documentació i tancament

- **Scope:** `product-spec`, `decisions`, `data-model`, `permissions`, `verification`, i les dues excepcions a `AGENTS.md` (la clau al dispositiu; notes privades fora de l'API per a agents).
- **Deps:** OR-1 a OR-5.
- **Done means:** la documentació diu què protegeix el xifratge i què no, i cada comportament té una prova executada.
