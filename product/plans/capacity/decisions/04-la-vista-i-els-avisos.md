## Question

On es veu la previsió (Planificació, pàgina pròpia), amb quin horitzó i granularitat (setmanes, 4–8), què es considera sobrecàrrega o marge (llindars), qui veu la capacitat de qui (tothom, admins, per àrees), quins avisos hi ha i a qui. Cal prototip?

## Done means

Està decidit on viu la previsió, què mostra, a qui i quins avisos hi ha.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-23)

## Blocked by

- [La disponibilitat](./02-la-disponibilitat.md)
- [El compromís](./03-el-compromis.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-23):

- **On:** una tercera vista de Planificació, «Capacitat», al costat de Setmana i Dia: una fila per persona i una columna
  per setmana.
- **Horitzó:** 6 setmanes des de la setmana en curs, triable de 4 a 8; obrir una setmana d'una persona en mostra els
  dies.
- **Estats:** menys del 85 % «Lliure», del 85 al 100 % «Ple», més del 100 % «Sobrecarregat» amb «+X h»; sense
  disponibilitat, «No disponible»; sense jornada, «Desconeguda». Sempre amb text, no només color.
- **Qui:** tot l'equip intern veu la capacitat de tothom, només en hores; la feina d'àrees que qui mira no veu compta
  però sense dir què és; la de l'àrea personal d'una altra persona compta sense cap detall. Els clients no hi accedeixen.
- **Avisos:** a la persona, quan una setmana seva de l'horitzó passa a «Sobrecarregat» (una vegada per setmana).

INICIAL (no preguntat): la jornada i els festius de l'empresa es configuren a Configuració → Temps; la jornada pròpia i
les absències, a les preferències de cada persona (l'administració les pot posar a qualsevol); sense prototip, amb
l'estil de Planificació.

