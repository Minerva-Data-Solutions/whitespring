## Question

Quines eines veu el model de les 223 elegibles (77 als grups per defecte): un subconjunt curat de 15–30 per a les peticions habituals (crear projecte, registrar despesa, consultar client, temps, tasques), grups segons la pàgina des d'on s'obre el xat, o una eina de cerca d'eines; com es manté quan s'afegeixen rutes noves; i si les escriptures es confirmen a la UI abans d'executar-les (`dryRun` primer) a més de les propostes.

## Done means

Està decidit el conjunt d'eines, com creix amb les rutes noves i quines crides demanen confirmació abans d'executar-se.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-25)

## Blocked by

- [Crida a un model des del servidor](./02-crida-a-un-model-des-del-servidor.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-25):

- **Nucli curat + carregar grups:** l'assistent comença amb un nucli de ~25 eines per al dia a dia (cercar, crear
  projecte i tasca, registrar temps i despeses, consultar un client, planificar) i una eina «carrega el grup X» per
  demanar la resta de grups quan li calguin. Les rutes noves hi arriben soles a través del seu grup.
- **Confirmació abans d'executar**, a més de les propostes (imports, client; [tiquet 05](./05-identitat-i-permisos-de-l-agent.md)):
  les accions que treuen coses de la vista (arxivar, cancel·lar, esborrar) surten com a targeta «Confirma» amb vista
  prèvia. Crear i editar es fa directament.

INICIAL (ajustable):

- **Nucli:** una llista tancada de noms d'operació al codi (vegeu l'[spec](../../../specs/agent-chat.md)), amb una prova que falla si un nom deixa d'existir o deixa de ser elegible.
  Es fixa a la fase B.
- **Carregar grups:** `loadToolset({ name })` amb els noms de grup i una línia de descripció de cadascun a la seva
  pròpia definició; afegeix les eines del grup al fil des del torn següent (màxim 3 grups carregats alhora). Mai
  eines `auth: 'session'`, de portal ni de client; per a la via de Codex, el mateix conjunt via `?toolsets=`.
- **Context de pàgina:** el grup de la pàgina des d'on s'obre el panell (Clients → Pipeline, economia d'un projecte →
  Economics) ve carregat de sortida.
- **Confirmació:** les rutes amb una marca nova al contracte (`confirm: 'destructive'`: arxivar, cancel·lar,
  esborrar, desactivar) no s'executen al primer intent: el servidor fa `dryRun` si la ruta en té, o en descriu
  l'efecte, i retorna una targeta; la persona confirma amb la seva sessió. Una prova llista les rutes marcades.
- **Elegibilitat:** les mateixes regles que l'MCP (`auth: 'any'`, internes, JSON) i els mateixos permisos de la
  persona; com un assistent OAuth, les rutes `personOnly` (aprovar propostes, preferències) en queden fora (corregit a la fase B, 2026-11-25).
