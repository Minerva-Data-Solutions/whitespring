## Question

Com és una vista molt visual de Projectes (quins es fan, la durada marcada i per on anem: Gantt o millor, navegable fins
a les tasques) i de Tasques (què s'ha de fer, què es fa i què li toca a cadascú), amb només la informació necessària?

## Done means

El propietari ha triat una proposta (Grok 4.7, GPT 6.2 Astra o Claude Opus 5.5, iterades amb un jutge fins a 9/10) i
els detalls; queda dins de la v0.38.0.

## Type

prototype

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-11)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Encàrrec del propietari (2026-12-11, xat): aprofitar aquesta versió per iterar la UI i la UX de Projectes amb una vista
molt visual i, de retruc, la de Tasques. Tres propostes en marxa a `product/design/vista-projectes/`.

Ronda 1 (2026-12-11, [comparativa](../../../design/vista-projectes/index.html)): Claude 7/10, Grok 6, GPT 6; el jutge
s'encalla i es contradiu sobre l'avenç dins o fora de la barra. CONFIRMAT pel propietari (2026-12-11):

- **Direcció:** la de Claude (Projectes › «Línia de temps»; Tasques › «Equip»). Es continua iterant fins al 9.
- **Avenç:** **dins la barra**, ben diferenciat del temps: la barra és inici → venciment i a dins una franja més fina
  amb les tasques fetes, perquè es vegi d'un cop d'ull si es va per davant o per darrere d'avui.
- **Càlcul:** tasques fetes / tasques totals (sense les cancel·lades); mai hores.
- **Revisor:** camp opcional «revisor» a la tasca; en revisió, la tasca surt a la fila del revisor (sense revisor, a
  la del responsable).

Tancat (2026-12-11). Maqueta validada: [vista-projectes/claude-final.html](../../../design/vista-projectes/claude-final.html)
(7 rondes; crítics GPT 9,4 i Grok 9,3). El propietari dona per bona qualsevol maqueta per sobre del 8,5 i encarrega la
construcció (2026-12-11). Valors per defecte (INICIAL, preguntats i sense resposta):

- Projecte amb inici i sense entrega: claudàtor d'inici a la barra + «inici 30 de nov., sense entrega».
- Escriptori, Equip: resum plegat «N fetes aquesta setmana» sota el nom de cada persona (com al mòbil).
- Projectes en espera o esborrany: xip «En espera» / «Esborrany» i tasques ordenades després de la feina activa.
- Projecte d'un sol dia: rombe + «inici i entrega avui» (mai un percentatge del termini).
