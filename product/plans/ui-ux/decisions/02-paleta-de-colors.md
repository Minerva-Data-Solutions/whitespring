## Question

Quina paleta de colors ha de tenir Whitespring per defecte? Minerva treballa amb la de minerva-ds.com/brand; el propietari demana tres o quatre combinacions més «perquè no es noti que són IA».

## Done means

Proposta amb les opcions aplicades sobre l'app real, comprovades (contrast i separació entre tons), revisades amb el `nasty-judge` i amb una recomanació. El propietari en tria una.

## Type

design

## Status

closed

## Claimed by

Claude (sessió 2026-11-16)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Proposta: [`product/design/paletes/index.html`](../../../design/paletes/index.html) (dades a `palettes.json`, generador i controls a `build.mjs`, captures de l'app real a `captures/`).

CONFIRMAT pel propietari (2026-11-16): **Minerva afinada**. Aplicada al tema per defecte (`app/assets/css/main.css`, clar i fosc):

- Tons de categoria: sàlvia `#C6D9BA`, lila `#E1C4E5` i turquesa `#A7D7D3` (abans `#CFD8BE`, `#D6D1EA`, `#BFDCD8`); blau, sorra i rosa no canvien. El parell més proper passa de 0,020 a 0,050 (OKLab).
- Tons en fosc amb color propi: `#324A63`, `#3C4E31`, `#5D4D2D`, `#603E33`, `#553E58`, `#205050`.
- Focus de teclat en indi pissarra `#4D5575` (`#A9B1D3` en fosc) en lloc de corall. El corall queda per a les incidències: vençuda, pressupost superat i, ara també, el contorn d'un bloc solapat (`--late`).
- Fons, paper, tinta, acció i senyal no canvien. La barra de progrés de navegació fa servir el color d'acció.

Les altres opcions es queden a la proposta com a alternatives documentades.

| Opció | Jutge | Què és |
|---|---|---|
| Minerva afinada | 8,7 | La paleta de marca amb tres tons moguts perquè les sis categories es distingeixin (a l'actual, blau i lila queden a 0,020 de distància OKLab; llindar 0,045) i el focus de teclat en indi en lloc de corall |
| Plànol | 8,4 | Paper neutre, tinta tècnica blava `#20334A`, acció `#315B83`, llapis vermell `#C44736` |
| Taller | 8,1 | Gris massilla, negre i groc de senyal `#F4C71C` només als botons de crear o confirmar |
| Minerva (actual) | 8,0 | Referència |
| Pirineu | 7,5 | Liquen, verd d'avet `#245B57`, vermell de moixera |

Retirades després de la primera ronda del jutge: «Cianotip» (tot en blau: semblava un tema corporatiu) i «Arxiu» (primer un filtre sèpia, després redundant amb Minerva afinada).

Verificació de l'aplicació: vegeu `docs/verification.md`.
