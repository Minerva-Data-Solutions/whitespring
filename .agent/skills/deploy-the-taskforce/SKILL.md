---
name: deploy-the-taskforce 
description: Fes servir aquesta skill quan l'usuari et demani "desplegar les forces", "desplegar a l'equip" o "deploy the taskforce". Per realitzat tota una funcionalitat de principi a fi un cop ja ha passat per "pathfinding".
---

This skill is to start the production of a feature.

Based on the conversation with the user, you should be able to find a feature version that has already been specified and documented using the *pathfinding* skill (`../pathfinder/SKILL.md`). If the version is not present, you are not sure or there is no *pathfinder* and `/product/` documentation, stop and ask the user.

The use of this skill is simple: once the version and the feature/product documentation is found, you should do the following:
- do all the tickets using the skill *fire-in-the-hole* (`../fire-in-the-hole/SKILL.md`).
- once all the tickets are done, use the skill *release-refactor-review* (`../release-refactor-review/SKILL.md`).
- create a PR and hug it: use the skill *hug-pr* (`../hug-pr/SKILL.md`).
- while the PR is being hug (and some other review agents are reviewing the code), call the nasty judge (`../nasty-judge/SKILL.md`) and fix all it's findings.
- if you made it through 3 rounds with the nasty judge and it is still finding issues, stop and tell the user.

Once the feature is done, prepare a summary in chat for the user, explain interesting findings or things to take into account and extract one or two key technical points about the skill to improve the programming and software development intuition of the user. Use Feynmann's technique.

If, at any point, you need or you miss some piece of information don't hasistate to ask. The user is here to guide you, not the other way around.

Don't be afraid to use and orquestrate subagents: they have all the information they need inside the `/product` folder, and they are always welcome to ask :)
