# CIVIK — Présidentielle 2027

Outil de veille citoyenne indépendant pour la présidentielle 2027 : actualité sourcée, sondages, fiches des personnalités et questionnaire de 40 sujets. Plus la personne remplit le questionnaire (ou choisit ses sujets prioritaires et les personnalités qu'elle suit), plus le fil, les sondages et les fiches sont adaptés. Tout est calculé dans le navigateur ; rien n'est envoyé.

https://johnbled.github.io/barometre-presidentielle-2027/

## Structure (version 2, décembre 2026)

Site statique sans étape de compilation : HTML + modules JavaScript natifs + une feuille de style.

```
index.html              coquille de l'application (barre latérale sur ordinateur, barre d'onglets sur mobile)
app/main.js             navigation (#/actualite, #/sondages, #/candidat/<id>…) et actions communes
app/data.js             chargement et normalisation des fichiers data/
app/store.js            état local (réponses, sujets prioritaires, personnalités suivies)
app/personalize.js      pertinence des actualités et mise en avant selon le profil
app/match.js            calcul d'accord avec les positions sourcées
app/views/*.js          une vue par page : veille, actualité, sondages, personnalités, fiche,
                        questionnaire, mon foyer, résultats (Top 3 / Top 5, carte), sujet, agenda, mes données
app/foyer.js            profil du foyer et synthèses pour la veille
app/foyer-calc.js       calculs du simulateur (impôt, aides, effet des mesures), vérifiés par check-foyer.mjs
app/styles.css          thème clair/sombre, responsive mobile et ordinateur
data/questionnaire.json les 40 sujets, leurs choix et valeurs −2…+2 (sortis de l'ancien HTML)
service-worker.js       réseau d'abord, cache hors connexion seulement
ancienne-version.html   version précédente (transfert QR) le temps de la transition
```

L'ancienne adresse `barometre_preferences_presidentielle_2027_v2_2.html` redirige vers la nouvelle page. Les réponses déjà enregistrées dans le navigateur sont reprises (mêmes clés de stockage local).

Consignes pour les mises à jour automatiques de contenu : [AGENTS.md](AGENTS.md).

Tester en local : `python3 -m http.server` à la racine, puis ouvrir http://localhost:8000/.

## Publication

Le workflow `Publish static site to GitHub Pages` publie `main` à chaque modification : vérification (`scripts/validate-site.mjs`, `check-news.mjs`, `check-foyer.mjs`), puis déploiement. Les publications rapprochées s'annulent pour ne garder que la plus récente, et le déploiement est retenté une fois en cas d'incident GitHub. Les avertissements de `check-news.mjs` (sujet inconnu, doublon) ne bloquent plus la mise en ligne.

## Données publiques

L'application charge automatiquement `data/referentiel.json` à son ouverture. Le JSON ne doit contenir que des informations publiques sourcées sur les candidats/personnalités et leurs positions documentées. Il ne contient jamais de réponses aux questionnaires.

Les réponses du questionnaire sont conservées par défaut dans le stockage local du navigateur (désactivable dans le questionnaire, ce qui efface la copie locale). Elles ne sont jamais transmises à un serveur ni publiées dans le référentiel.

## Actualisation

Publier un nouveau `data/referentiel.json` met automatiquement à jour les comparaisons à l'ouverture du site. Une veille quotidienne peut préparer le référentiel ; sa publication doit être assurée par un processus authentifié disposant des droits d'écriture sur ce dépôt. Aucun jeton GitHub ni donnée privée n'est stocké dans le site.

## Fil d'actualité

L'onglet « Actualité » charge `data/actualites.json` : chaque entrée résume un article de presse identifié, renvoie vers lui et peut être filtrée par personnalité, thème, type et période. Les entrées sont reliées aux sujets du questionnaire (`topic_ids`). Format, règles éditoriales et routine de mise à jour : [docs/ACTUALITES.md](docs/ACTUALITES.md). Vérification : `node scripts/check-news.mjs`.

## Classement par accord avec vos réponses

La page « Mes résultats » classe les personnalités selon leur score d'accord avec les réponses du questionnaire. Le calcul est fait dans le navigateur ; les réponses ne sont pas transmises.

- Chaque réponse correspond à une valeur de −2 à +2 sur l'échelle propre au sujet. Les réponses « compromis » et « sans avis » ne sont pas comparées.
- Une position publique n'entre dans le calcul que si elle porte une `source_url` et une valeur sur la même échelle : `answer_value` (entier de −2 à +2) ou `choice` (clé de réponse du questionnaire, par ex. `"more"`).
- Accord sur un sujet = `1 − |réponse − position| / 4`. Le score est la moyenne de ces accords pondérée par l'importance déclarée (1 à 5, 3 par défaut).
- Les sujets sans position documentée ne comptent ni pour ni contre : ils sont exclus et la couverture (sujets comparés / sujets répondus) est affichée à côté du score.
- Le classement (Top 3, Top 5, liste complète) apparaît après 5 réponses comparables. Une personnalité y figure à partir de 3 sujets comparés ; en dessous de 8, son score est marqué « base fragile ». Un désaccord d'au moins deux crans sur une ligne rouge est signalé.

Exemple de position exploitable dans `data/referentiel.json` :

```json
{"topic_id": "retraites", "stance": "Retour de l'âge légal à 62 ans", "answer_value": 2, "source_title": "Programme 2027", "source_url": "https://…", "source_date": "2026-11-20"}
```

## Sources

Chaque information affichée renvoie à une source cliquable et datée, de préférence primaire (organismes publics, notices de la Commission des sondages, documents des candidats). Règles, audit du 6 décembre 2026 et liste de ce qui reste à vérifier : [docs/SOURCES.md](docs/SOURCES.md). Vérification : `node scripts/check-sources.mjs` (`--detail` pour la liste des positions non relues).

## Neutralité

Le classement reflète uniquement la proximité entre vos réponses et les positions publiques sourcées intégrées au référentiel ; ce n'est ni une recommandation ni une consigne de vote. Les positions absentes ou insuffisamment documentées restent indiquées comme inconnues et ne sont jamais traitées comme un accord ou un désaccord. Le placement d'une position sur l'échelle −2 à +2 doit pouvoir être justifié par la source citée.

## Carte politique

La page « Mes résultats » place les personnalités et l'utilisateur sur une carte économie × société et sur cinq axes thématiques (économie et social ; sécurité, immigration, mœurs ; Europe et international ; écologie ; institutions). Les coordonnées sont calculées dans le navigateur, jamais saisies à la main :

- chaque axe regroupe des sujets du questionnaire, avec un sens fixé dans `map_axes` (`x_topic_weights`, `y_topic_weights`, `dimensions[].topic_weights` : `+1` si une valeur positive tire vers l'extrémité droite/haute, `−1` sinon) ;
- la coordonnée est la moyenne simple des positions sourcées sur les sujets de l'axe, ramenée entre −1 et +1 ; un sujet sans position est ignoré, jamais compté comme neutre ;
- une personnalité n'est placée qu'à partir de `min_topics` sujets documentés (2) et son point est marqué « base fragile » en dessous de `reliable_topics` (4) ;
- l'utilisateur est placé de la même façon à partir de ses réponses (hors « compromis » et « sans avis ») ; à défaut, deux curseurs manuels servent de repère.

Ajouter des positions sourcées dans `positions[]` suffit à faire apparaître ou à affiner un placement.


## Ancienne version

`ancienne-version.html` et les fichiers `js/`, `css/`, `news-feed.*` restent publiés le temps de reprendre le transfert par QR code dans la nouvelle interface. Le badge, les séries et la « question du jour » de l'ancien tableau de bord ne sont pas repris : la veille se concentre sur l'information.

## Mon foyer

La page « Mon foyer » (`#/foyer`) estime l'impôt sur le revenu, les allocations familiales et l'allocation de rentrée, situe le foyer parmi les niveaux de vie (déciles Insee) et calcule, personnalité par personnalité (ordre alphabétique), l'effet des mesures chiffrables de `data/foyer.json`, comparé à quatre foyers repères de même composition. Deux autres onglets : « Où vont mes impôts » et « Ce que je reçois ».

Le foyer personnalise la veille : les sujets qui le concernent (impôts, famille, retraites, logement, chômage…) remontent dans « Ma veille » et l'actualité, ainsi que les personnalités dont les mesures chiffrées changeraient le plus son budget, avec la raison affichée. Le profil reste sur l'appareil (case « Garder ces informations », cochée par défaut, décochable) ; rien n'est envoyé.
