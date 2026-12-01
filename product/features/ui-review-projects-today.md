# Revisió d'UI i UX: Projectes i Avui

## Version

**v0.24.0** (CONFIRMAT pel propietari, 2026-12-01), amb el [modal de l'assistent](assistant-modal.md).

## Plan

- Petició del propietari (2026-12-01): que el nasty judge critiqui la UI i la UX de totes les pestanyes de Projectes i
  de la pàgina Avui, que posi nota i digui tot el que cal per arribar al 9/10 en les dues coses, aplicar-ho i tornar a
  passar la revisió.
- Revisions: [Projectes, ronda 1](../plans/ui-review-projects-today/assets/01-judge-projectes-ronda-1.md) (UI 6,5 · UX
  5,5) · [Avui, ronda 1](../plans/ui-review-projects-today/assets/02-judge-avui-ronda-1.md) (UI 6 · UX 5).

## Description

- **Avui** s'ordena per a la primera hora del matí: un resum del que necessita atenció (endarrerides, vencen avui,
  passos amb clients endarrerits, decisions, bloquejades), la tasca d'ara amb el seu motiu, la feina amb venciment per
  horitzó, l'agenda del dia amb els solapaments dits en paraules, les decisions, els clients i les bloquejades; després,
  els objectius en files compactes i la llista ràpida.
- **Projectes**: els canvis de la ronda 1 (navegació de la fitxa, economia amb cost incomplet, llista i tauler, mòbil,
  formularis a demanda…), detallats a la revisió.

## Requirements

- R1 Les xifres del resum d'Avui (endarrerides, avui, pròxims dies, passos endarrerits, temps planificat i de
  rellotge, solapaments) les calcula el servidor (`GET /api/v1/today` → `summary`).
- R2 Res no s'amaga només per color: endarrerit i solapament porten icona i text.
- R3 Controls de 36 px amb text de 14 px; accions secundàries en un menú «Accions» per fila.
- R4 Compleix A19 (axe a escriptori i 375 px, clar i fosc; teclat).
- R5 La segona ronda del jutge arriba al 9/10 en UI i en UX o diu exactament què falta.

## Constraints

- L'estil «brutalisme suau» i la paleta «Minerva afinada» no canvien.
- Cap regla de negoci nova al navegador; cap camp intern nou al portal.
