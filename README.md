# Baromètre citoyen — Présidentielle 2027

Application web statique indépendante pour explorer les enjeux de la présidentielle 2027, renseigner ses préférences et comparer celles-ci aux positions publiques documentées.

## Publication

Le site est publié avec GitHub Pages depuis `main` via GitHub Actions :
https://johnbled.github.io/barometre-presidentielle-2027/

Pour la première mise en service, ouvrir **Settings → Pages** dans le dépôt et choisir **Source : GitHub Actions**. Ensuite, le workflow `Publish static site to GitHub Pages` déploie le site à chaque modification de la branche `main`.

## Données publiques

L'application charge automatiquement `data/referentiel.json` à son ouverture. Le JSON ne doit contenir que des informations publiques sourcées sur les candidats/personnalités et leurs positions documentées. Il ne contient jamais de réponses aux questionnaires.

Les réponses du questionnaire sont conservées par défaut dans le stockage local du navigateur (désactivable dans le questionnaire, ce qui efface la copie locale). Elles ne sont jamais transmises à un serveur ni publiées dans le référentiel.

## Actualisation

Publier un nouveau `data/referentiel.json` met automatiquement à jour les comparaisons à l'ouverture du site. Une veille quotidienne peut préparer le référentiel ; sa publication doit être assurée par un processus authentifié disposant des droits d'écriture sur ce dépôt. Aucun jeton GitHub ni donnée privée n'est stocké dans le site.

## Classement par accord avec vos réponses

L'onglet « Comparer » classe les personnalités selon leur score d'accord avec les réponses du questionnaire. Le calcul est fait dans le navigateur ; les réponses ne sont pas transmises.

- Chaque réponse correspond à une valeur de −2 à +2 sur l'échelle propre au sujet. Les réponses « compromis » et « sans avis » ne sont pas comparées.
- Une position publique n'entre dans le calcul que si elle porte une `source_url` et une valeur sur la même échelle : `answer_value` (entier de −2 à +2) ou `choice` (clé de réponse du questionnaire, par ex. `"more"`).
- Accord sur un sujet = `1 − |réponse − position| / 4`. Le score est la moyenne de ces accords pondérée par l'importance déclarée (1 à 5, 3 par défaut).
- Les sujets sans position documentée ne comptent ni pour ni contre : ils sont exclus et la couverture (sujets comparés / sujets répondus) est affichée à côté du score.
- Une personnalité n'est classée qu'à partir de 3 sujets comparés ; les autres sont listées à part, sans rang. Un désaccord d'au moins deux crans sur une ligne rouge est signalé.

Exemple de position exploitable dans `data/referentiel.json` :

```json
{"topic_id": "retraites", "stance": "Retour de l'âge légal à 62 ans", "answer_value": 2, "source_title": "Programme 2027", "source_url": "https://…", "source_date": "2026-11-20"}
```

## Neutralité

Le classement reflète uniquement la proximité entre vos réponses et les positions publiques sourcées intégrées au référentiel ; ce n'est ni une recommandation ni une consigne de vote. Les positions absentes ou insuffisamment documentées restent indiquées comme inconnues et ne sont jamais traitées comme un accord ou un désaccord. Le placement d'une position sur l'échelle −2 à +2 doit pouvoir être justifié par la source citée.
