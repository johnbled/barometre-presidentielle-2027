# Baromètre citoyen — Présidentielle 2027

Application web statique indépendante pour explorer les enjeux de la présidentielle 2027, renseigner ses préférences et comparer celles-ci aux positions publiques documentées.

## Publication

Le site est publié avec GitHub Pages depuis `main` via GitHub Actions :
https://johnbled.github.io/barometre-presidentielle-2027/

Pour la première mise en service, ouvrir **Settings → Pages** dans le dépôt et choisir **Source : GitHub Actions**. Ensuite, le workflow `Publish static site to GitHub Pages` déploie le site à chaque modification de la branche `main`.

## Données publiques

L'application charge automatiquement `data/referentiel.json` à son ouverture. Le JSON ne doit contenir que des informations publiques sourcées sur les candidats/personnalités et leurs positions documentées. Il ne contient jamais de réponses aux questionnaires.

Les réponses du questionnaire restent dans la mémoire de l'onglet du navigateur et ne sont ni stockées ni transmises.

## Actualisation

Publier un nouveau `data/referentiel.json` met automatiquement à jour les comparaisons à l'ouverture du site. Une veille quotidienne peut préparer le référentiel ; sa publication doit être assurée par un processus authentifié disposant des droits d'écriture sur ce dépôt. Aucun jeton GitHub ni donnée privée n'est stocké dans le site.

## Neutralité

Le site ne classe pas les candidats, ne calcule pas de recommandation et ne suggère pas de vote. Les positions absentes ou insuffisamment documentées doivent rester indiquées comme inconnues.
