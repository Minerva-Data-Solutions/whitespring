# Cas 05 · Portal de client: intuïció, UX, UI i claredat (cinquena ronda)

**Encàrrec del propietari (2026-12-24):** millorar el portal de client («com funciona, com es prepara, què veu el client i què hi podem posar») fins que la intuïció, la UX, la UI i la claredat siguin un 9 de 10, «tot molt visual i fàcil de gestionar tant per nosaltres com pel client». Després de veure la ronda anterior ha afegit: «recorda sempre seguir i respectar l'estil de l'aplicació», sense cap secció nova al menú lateral; al portal s'hi arriba des del client.

**Què es jutja:** la maqueta interactiva HTML `product/design/portal-client/claude-r6.html` (no és codi de producte).
Paràmetres: `?s=c-home|c-all|c-review|c-files|c-chat|c-done|t-client|t-portal|t-setup`, `&theme=dark`, `&doc=cover|coberta`, `&pv=c-home|c-files|c-chat|c-review` (previsualització de l'equip), `&th=bizum|d-cover|tel`, `&st=approved,changes,asking,revise,v1,v3,v3draft,photos,sel,receipt,answered,seen,picked,picks,zero,sure,note,old,fail,published,allpub,live,page,phone,open,opened,paused`, `&dlg=ask|photos|upload|answer|sent|account|bell|menu|publish|peek|takeback|openIt|request|deliver|version|manage|access|person|invite|reply|look|history|say|news|mile|link|contact|agent`, `&arg=<id>`, `&shot=1` (amaga el selector de pantalles).
Obre-la amb un navegador (Playwright és a `node_modules`) i fes els recorreguts clicant, a 1440, 768 i 390.

**Captures:** `product/design/portal-client/claude-r6/*.png` (01–19 client, 20–38 equip; `mobil` = 390×844, `tauleta` = 768×1024, la resta 1440). L'app real d'avui, per comprovar que s'hi assembla: `product/design/portal-client/claude-r1/abans/*.png`.

**Qui ho fa servir**
- *Client* (Carla, propietària d'una fusteria): hi entra poc, sovint des de l'iPhone, no coneix cap argot de projectes. Ha d'entendre en 5 segons si li toca fer alguna cosa i com va el projecte.
- *Equip* (Marc, Anna; estudi petit): prepara i manté el portal en minuts, sense por de publicar res intern.

**Com s'hi arriba (equip):** Clients › Fusteria Pujol › pestanya «Portal» (els seus projectes, de qui és el torn, qui hi entra) → Projecte › pestanya «Portal» (una sola pàgina en lloc dels cinc submenús d'avui). «Sol·licituds», al menú, ja existeix i es manté.

**Decisions fixes (no es discuteixen)**
- Estil «brutalisme suau», paleta «Minerva afinada» i la carcassa de l'app (menú, barra de dalt, capçaleres i pestanyes).
- Cap secció nova al menú lateral.
- El portal no ensenya mai tasques, hores, costos, factures ni imports. Tot neix privat; publicar és explícit.
- L'equip pot demanar coses al client amb data límit, publicar enllaços i posar-hi una persona de contacte. Un sol correu per publicació. Els recordatoris són manuals. L'equip no veu quan ha entrat el client.
- L'aprovació és per versió, reversible i no és una signatura. Textos en català planer.
- Marca del client i dades, fictícies. És una maqueta: camps que no desen o botons secundaris sense resposta no són una troballa, tret que el *disseny* del recorregut quedi confús.
