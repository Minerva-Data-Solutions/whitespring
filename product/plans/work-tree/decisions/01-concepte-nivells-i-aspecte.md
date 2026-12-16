# 01 — Concepte, nivells i aspecte de l'arbre

**Estat:** tancat (2026-12-16) · **Tipus:** grill + prototip

**Fet quan:** hi ha un concepte, uns llindars i un aspecte triats pel propietari, prou concrets per construir-los.

## Pregunta

Què creix a l'espai buit de «Ara», sota els botons (captura del propietari, 2026-12-16), i com?

## Opcions que es van mirar

- **A. Arbre del dia:** una llavor cada matí que creix amb les hores d'avui.
- **B. Bonsai pomodoro:** creix només mentre corre el temporitzador, per trams de 25 minuts.
- **C. Com Forest:** l'arbre es mor si es deixa una sessió a mitges. Descartat: castiga, i a la feina interrompre és normal.
- **D. Una altra cosa** (terrari, cristall, ciutat).

## Resposta

Del propietari, CONFIRMAT:

- «Que tingui diferents nivells, i que vagi creixent amb el **total d'hores** (que un arbre molt gran vulgui dir que
  porta moltes hores treballades a l'empresa).»
- Llindars: **0 · 5 · 25 · 75 · 200 · 500 · 1.000 · 2.000 · 4.000 · 8.000 h** («em sembla bé»). Noms: Llavor, Brot,
  Plançó, Arbret, Arbre jove, Arbre, Arbre gran, Arbre madur, Arbre vell, Arbre centenari. Cada nivell hi afegeix
  alguna cosa: tija, primera copa, branques, copa plena, flors, fruits, arrels, pedres i molsa, fulles daurades.
- En 3D i que es pugui girar arrossegant.
- Després del prototip v1 (Three.js): «un model una mica més simplificat però més maco, més agradable, que carregui
  ràpid». Després de la v2: «una simplificació extra». **Triat el prototip v3.**

INICIAL (proposats al xat i no contradits):

- **Fulles d'avui:** una fulla verd llima per cada 15 minuts registrats avui, perquè un arbre gran gairebé no canvia en
  un dia. La més nova creix mentre corre el temporitzador.
- **Què compta:** totes les hores registrades de la persona (també les afegides a mà), fins ara, menys les de la seva
  àrea personal. Una hora esborrada o editada es nota a l'arbre.
- **Qui el veu:** només la persona. Els agents d'empresa no en tenen; un assistent connectat per la persona sí.
- **Es pot amagar** a Configuració › Temps. Per defecte es veu.
- **Sense biblioteques:** un WebGL propi d'uns 8 KB, en un fitxer que es carrega a part. Dibuixa només quan alguna cosa
  canvia.
- **API:** `GET /api/v1/me/tree`, i el mateix objecte a `GET /today` (`tree`), perquè la pàgina no faci una petició més.

## Evidència

- [Prototip v1](../assets/prototype-v1-threejs.html), [v2](../assets/prototype-v2.html), [v3](../assets/prototype-v3.html).
