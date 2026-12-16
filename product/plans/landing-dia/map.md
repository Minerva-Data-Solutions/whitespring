# Landing: un dia amb Whitespring (v0.43.0)

**Objectiu:** que el web del producte ensenyi tot el que Whitespring fa avui, amb l'arbre de la feina com a porta d'entrada,
i que «sigui xula» (propietari, 2026-12-16). El propietari va delegar-ne el disseny: «la landing, el que consideris, confio
en tu». Les decisions d'aquest mapa són, per tant, **INICIAL**: les va acceptar en bloc i es poden ajustar.

## Decisions

| # | Decisió | Estat |
|---|---|---|
| 1 | La pàgina explica **un dia de feina** d'una persona d'un estudi petit: Matí (Avui) → Feina (temps i planificació) → Projectes → Client (CRM i portal) → Diners (comptabilitat) → Agents → Al seu gust (temes, teclat, mòbil i Mac) | INICIAL |
| 2 | **L'arbre de la feina** fa de portada: el mateix dibuix de l'app (WebGL propi, sense biblioteques), que es gira i té una barra d'hores per veure'l créixer. Només es carrega al navegador, i sense WebGL queda una imatge | INICIAL |
| 3 | **Funcions d'un cop d'ull** en una graella de 12 peces de mides diferents (*bento*), per a qui no llegeix la història | INICIAL |
| 4 | **Novetats**: les últimes cinc versions, amb data i una línia, i un enllaç a totes les versions a GitHub | INICIAL |
| 5 | **Captures noves** de la build de producció amb dades fictícies, en clar i en fosc, retallades a la part que explica cada capítol; i dos vídeos curts, sense so, que només es reprodueixen si es veuen i mai amb «moviment reduït» | INICIAL |
| 6 | **Català i anglès**: `/` en català i `/en` en anglès, amb el mateix disseny. L'anglès viu en un fitxer de traducció propi de la landing; la resta de l'app continua només en català | INICIAL |
| 7 | La comptabilitat es presenta «pensada per a Andorra (IGI, CASS)», sense prometre presentació d'impostos | INICIAL |
| 8 | Procés: Claude dissenya la maqueta; Grok 4.7 i GPT 6.2 Astra la critiquen, ronda rere ronda, fins a més de 9/10 | CONFIRMAT (2026-12-11, per a totes les maquetes) |

## Peces

- Maqueta i crítiques: [assets/mockup](assets/mockup/index.html) (les captures de les rondes no es desen a git).
- Implementació: `app/pages/index.vue` i `app/pages/en.vue`, components `Landing*`, textos a `i18n/locales/{ca,en}.json`.

## Com es va tancar

- **Rondes de crítica:** r1 Grok 5,7 · GPT 6,5; r2 Grok 6,4 · GPT 7,4. Coincidien en el mateix: el dia no quadrava amb
  les captures (eren de la tarda, i el clar i el fosc de minuts diferents). Es va corregir amb captures d'un matí real
  (08:40, temporitzador engegat a les 08:36) fetes amb el rellotge del navegador aturat, perquè clar i fosc siguin el
  mateix segon; la Carla aprova la maqueta de debò al portal; retalls més a prop del que explica cada capítol.
- **Decisió del propietari (2026-12-16):** «pots acabar la landing tal com està». No hi ha ronda 3: es publica la
  versió 2 amb aquestes correccions i els textos que van assenyalar (l'aprova, 49 h 30 min, el primer botó «Mira un
  dia de feina», el «Detall de l'API» plegat, «Vídeo» a la cerca, GitHub dins el «Menú» al mòbil). CONFIRMAT.

## L'arbre d'Avui, més net (mateixa versió)

Encàrrec del propietari (2026-12-16, amb una captura): treure de la targeta «Ara» el text sobre l'arbre, la barra del
nivell i la caixa d'hores; donar-li més espai; i que en clicar l'arbre es vegi tot a part. Proposta revisada per GPT 6.3
Astra (7/10), amb els seus canvis aplicats:

| Decisió | Estat |
|---|---|
| A «Ara» només hi ha l'arbre (més alt: 220 px al mòbil, 260 px a l'escriptori) | CONFIRMAT |
| Un toc o clic a l'arbre obre el detall; arrossegar-lo només el gira (gira a partir de 6 px amb ratolí i 10 px amb el dit) | CONFIRMAT (clic) · INICIAL (llindars) |
| Botó «Detall» sempre visible a la cantonada (el clic sobre un dibuix que es gira no es descobreix sol) | INICIAL (Astra) |
| El detall és un diàleg al mig a l'escriptori i un full des de baix al mòbil: les hores d'avui, el nivell, les hores a l'empresa, les fulles d'avui, la barra fins al nivell següent i els deu nivells plegats | INICIAL |
| Els avisos de la jornada (sense jornada definida, o planificat per sobre) es queden a la targeta | INICIAL (Astra) |
| El doble clic ja no recentra (el primer clic obre el detall); Inici ho continua fent | INICIAL |
| Amb l'arbre amagat, la targeta continua com abans, amb la caixa d'hores | INICIAL |
