## Question

Com resolen la previsió de capacitat Float, Resource Guru, Harvest Forecast, Productive, Runn, Teamwork (workload), Kantata i similars: d'on surten les hores disponibles (jornada per persona, dies laborables, festius, absències), què compta com a compromès (assignacions planificades, estimacions pendents, bosses), com es mostra la sobrecàrrega, quin horitzó i quina granularitat, i què es veu de les absències d'altres persones?

## Done means

Hi ha un asset amb fonts primàries que respon les preguntes i una proposta per a Whitespring.

## Type

research

## Status

closed

## Claimed by

Claude (recerca, 2026-11-23)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Recerca feta (2026-11-23): [asset](../assets/01-la-capacitat-en-eines-comparables.md). Harvest, Asana i part dels
permisos i APIs: pàgines no llegibles automàticament, marcades «(fragment)» o UNVERIFIED.

- **Disponible = jornada − festius − absències:** jornada per dia de la setmana, de l'empresa amb excepció per persona
  (Kantata, amb data d'efecte); festius per calendaris (país o regió, importats i a mà); absències per dies o hores, amb
  aprovació opcional; una pendent no resta.
- **Compromès:** assignacions planificades; les eines per tasques reparteixen l'estimació a parts iguals fins al
  venciment (Productive salta els dies sense disponibilitat); sense dates, a una safata «Unplanned»; Teamwork resta el
  temps registrat. Provisional i calendari extern, opcionals. Ningú documenta com evita comptar dues vegades.
- **Sobrecàrrega:** compromès > disponible, en vermell amb «+X h»; només Runn publica llindars; Harvest envia un resum
  setmanal.
- **Privacitat:** ningú amaga el tipus d'absència a l'administració; Toggl mostra «Time off» genèric.
- **Proposta INICIAL:** jornada en minuts per dia de la setmana (empresa i persona, amb data d'efecte); festius a mà o
  per API/CSV; absències «No disponible» sense tipus ni aprovació, nota privada; compromès = blocs + estimació pendent
  (estimació − registrat − blocs futurs) repartida per disponibilitat fins al venciment; sense data o estimació, a part;
  calendari extern opcional; vista setmanal amb detall de dia, 6 setmanes (4–8); Lliure/Ple/Sobrecarregat (85 %, 100 %);
  avís en passar a sobrecarregat; sense fitxatges ni comparació amb hores reals.

