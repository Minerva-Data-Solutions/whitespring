# Cas 01 · Portal de client: intuïció, UX, UI i claredat

**Encàrrec del propietari (2026-12-24):** «Mirem de millorar el portal de client: com funciona, com es prepara, què veu el client i què hi podem posar. […] que la intuïció, la UX, la UI i la claredat siguin un 9 de 10. […] tot molt visual i fàcil de gestionar tant per nosaltres com pel client.»

**Què es jutja:** una maqueta interactiva HTML (no és codi de producte): `product/design/portal-client/claude-r1.html`.
Paràmetres: `?s=c-home|c-all|c-review|c-files|c-chat|t-portal|t-setup|t-all`, `&theme=dark`, `&st=approved,changes,asking,photos,published,phone,open`, `&dlg=ask|photos|publish|request|reply|deliver|news|edit|mile|link|agent`, `&shot=1` (amaga el selector de pantalles).

**Captures:** `product/design/portal-client/claude-r1/*.png` (01–17 client, 20–29 equip; `mobil` = 390×844, la resta 1440). «Abans», l'app real d'avui: `product/design/portal-client/claude-r1/abans/*.png`.

**Qui ho fa servir**
- *Client* (Carla, propietària d'una fusteria): hi entra poc, sovint des de l'iPhone, no coneix cap argot de projectes. Ha d'entendre en 5 segons si li toca fer alguna cosa i com va el projecte.
- *Equip* (Marc, Anna; estudi petit): prepara i manté el portal en minuts, sense por de publicar res intern.

**Idea central:** una sola pàgina per als dos costats. L'equip edita a sobre del que veurà el client; els canvis queden en esborrany i es publiquen junts, amb un sol correu.

**Decisions fixes (no es discuteixen)**
- Estil «brutalisme suau» i paleta «Minerva afinada» (`app/assets/css/main.css`): tinta, paper, vores d'1,5 px, ombra dura només en el que s'acciona; DM Sans; clar i fosc.
- El portal no ensenya mai tasques, hores, costos ni imports. Tot neix privat; publicar és explícit.
- L'aprovació és per versió, reversible i no és una signatura. Textos en català planer.
- La marca que veu el client és la de l'empresa que opera (aquí «Estudi Nord», fictícia). Dades fictícies.
- És una maqueta: camps que no desen o botons secundaris sense resposta no són una troballa, tret que el *disseny* del recorregut quedi confús.
