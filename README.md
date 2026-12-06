# CIVIK — Présidentielle 2027

CIVIK est un compagnon citoyen indépendant, incarné par sa mascotte Civik, un prisme.

Application web statique indépendante pour explorer les enjeux de la présidentielle 2027, renseigner ses préférences et comparer celles-ci aux positions publiques documentées.

## Marque

Les éléments de marque sont dans `assets/marque/` : logo texte « Civik » vectoriel, points des « i » vert CIVIK, dessiné à partir de la police libre Plus Jakarta Sans (`civik.svg`, `civik-blanc.svg` pour les fonds foncés), mascotte Civik détourée (`prisme.png`, `prisme-192.png`) et icônes d'application (`icon-192/512.png`, versions `maskable` pour Android, `apple-touch-icon.png` pour iPhone, `favicon-32.png`). Ils sont tirés de la planche de marque CIVIK. Après un changement d'icône, augmenter le `?v=` des liens dans le HTML et le manifeste et la version du cache dans `service-worker.js`.

## Publication

Le site est publié avec GitHub Pages depuis `main` via GitHub Actions :
https://johnbled.github.io/barometre-presidentielle-2027/

Pour la première mise en service, ouvrir **Settings → Pages** dans le dépôt et choisir **Source : GitHub Actions**. Ensuite, le workflow `Publish static site to GitHub Pages` déploie le site à chaque modification de la branche `main`.

## Données publiques

L'application charge automatiquement `data/referentiel.json` à son ouverture. Le JSON ne doit contenir que des informations publiques sourcées sur les candidats/personnalités et leurs positions documentées. Il ne contient jamais de réponses aux questionnaires.

Les réponses du questionnaire sont conservées par défaut dans le stockage local du navigateur (désactivable dans le questionnaire, ce qui efface la copie locale). Elles ne sont jamais transmises à un serveur ni publiées dans le référentiel.

## Transfert entre appareils (PC et mobile)

Dans « Mon espace », la carte « Mes données sur un autre appareil » copie les données locales (réponses, profil foyer s'il est gardé, favoris, parcours du compagnon) d'un appareil à l'autre, sans compte ni serveur. Les données sont compressées puis placées après le `#` d'un lien (`…html#transfert=…`), partie de l'adresse que le navigateur n'envoie jamais au serveur ; ce lien est affiché en QR code (`js/vendor/qrcode.js`, qrcode-generator, licence MIT). L'appareil qui reçoit affiche un résumé, demande confirmation, remplace ses données et garde une copie de l'état précédent pour pouvoir annuler. C'est une copie ponctuelle : il n'y a pas de synchronisation automatique. Code : `js/transfert.js`, `css/transfert.css`.

## Actualisation

Publier un nouveau `data/referentiel.json` met automatiquement à jour les comparaisons à l'ouverture du site. Une veille quotidienne peut préparer le référentiel ; sa publication doit être assurée par un processus authentifié disposant des droits d'écriture sur ce dépôt. Aucun jeton GitHub ni donnée privée n'est stocké dans le site.

## Fil d'actualité

L'onglet « Actualité » charge `data/actualites.json` : chaque entrée résume un article de presse identifié, renvoie vers lui et peut être filtrée par personnalité, thème, type et période. Les entrées sont reliées aux sujets du questionnaire (`topic_ids`). Format, règles éditoriales et routine de mise à jour : [docs/ACTUALITES.md](docs/ACTUALITES.md). Vérification : `node scripts/check-news.mjs`.

## Classement par accord avec vos réponses

L'onglet « Comparer » classe les personnalités selon leur score d'accord avec les réponses du questionnaire. Le calcul est fait dans le navigateur ; les réponses ne sont pas transmises.

- Chaque réponse correspond à une valeur de −2 à +2 sur l'échelle propre au sujet. Les réponses « compromis » et « sans avis » ne sont pas comparées.
- Une position publique n'entre dans le calcul que si elle porte une `source_url` et une valeur sur la même échelle : `answer_value` (entier de −2 à +2) ou `choice` (clé de réponse du questionnaire, par ex. `"more"`).
- Accord sur un sujet = `1 − |réponse − position| / 4`. Le score est la moyenne de ces accords pondérée par l'importance déclarée (1 à 5, 3 par défaut).
- Les sujets sans position documentée ne comptent ni pour ni contre : ils sont exclus et la couverture (sujets comparés / sujets répondus) est affichée à côté du score.
- Une personnalité entre dans le classement principal à partir de 8 sujets comparés. Entre 3 et 7, son score est affiché à part, sans rang, comme « score indicatif » ; en dessous de 3, elle est listée sans score. Un désaccord d'au moins deux crans sur une ligne rouge est signalé.

Exemple de position exploitable dans `data/referentiel.json` :

```json
{"topic_id": "retraites", "stance": "Retour de l'âge légal à 62 ans", "answer_value": 2, "source_title": "Programme 2027", "source_url": "https://…", "source_date": "2026-11-20"}
```

## Sources

Chaque information affichée renvoie à une source cliquable et datée, de préférence primaire (organismes publics, notices de la Commission des sondages, documents des candidats). Règles, audit du 6 décembre 2026 et liste de ce qui reste à vérifier : [docs/SOURCES.md](docs/SOURCES.md). Vérification : `node scripts/check-sources.mjs` (`--detail` pour la liste des positions non relues).

## Neutralité

Le classement reflète uniquement la proximité entre vos réponses et les positions publiques sourcées intégrées au référentiel ; ce n'est ni une recommandation ni une consigne de vote. Les positions absentes ou insuffisamment documentées restent indiquées comme inconnues et ne sont jamais traitées comme un accord ou un désaccord. Le placement d'une position sur l'échelle −2 à +2 doit pouvoir être justifié par la source citée.

## Carte politique

L'onglet « Cartes » place les personnalités et l'utilisateur sur une carte économie × société et sur cinq axes thématiques (économie et social ; sécurité, immigration, mœurs ; Europe et international ; écologie ; institutions). Les coordonnées sont calculées dans le navigateur, jamais saisies à la main :

- chaque axe regroupe des sujets du questionnaire, avec un sens fixé dans `map_axes` (`x_topic_weights`, `y_topic_weights`, `dimensions[].topic_weights` : `+1` si une valeur positive tire vers l'extrémité droite/haute, `−1` sinon) ;
- la coordonnée est la moyenne simple des positions sourcées sur les sujets de l'axe, ramenée entre −1 et +1 ; un sujet sans position est ignoré, jamais compté comme neutre ;
- une personnalité n'est placée qu'à partir de `min_topics` sujets documentés (2) et son point est marqué « base fragile » en dessous de `reliable_topics` (4) ;
- l'utilisateur est placé de la même façon à partir de ses réponses (hors « compromis » et « sans avis ») ; à défaut, deux curseurs manuels servent de repère.

Ajouter des positions sourcées dans `positions[]` suffit à faire apparaître ou à affiner un placement.

## Compagnon citoyen

`js/compagnon.js` transforme l'accueil en compagnon de campagne, sans compte et sans rien transmettre :

- **Accueil guidé** à la première visite (3 écrans : bienvenue, objectif, promesses de neutralité, confidentialité et sources). Ajouter `?sans-accueil` à l'URL pour le désactiver.
- **Ton point du jour** en tête de « Mon espace » : la prochaine étape conseillée selon la progression et l'objectif choisi, la prochaine date clé, et « Depuis ta dernière visite » (actualités et positions sourcées ajoutées depuis la visite précédente, sujets prioritaires en premier).
- **Question du jour** : un sujet non répondu tiré chaque jour, la réponse rejoint le questionnaire, suivie de la fiche « Ce que ça implique » ; série de jours d'affilée.
- **Rubrique « Voter »** : compte à rebours, dates clés sourcées et check-list « Suis-je prêt·e à voter ? », alimentées par `data/calendrier.json`. Mettre à jour ce fichier (dates, sources, débats) suffit à actualiser la rubrique.

L'état (dernière visite, objectif, question du jour, check-list) est conservé dans le stockage local de l'appareil.

## Mon profil

`js/profil.js` ajoute l'onglet « Mon profil » (raccourci aussi depuis « Mon espace ») : la personne décrit son foyer (seul·e ou en couple, âges, enfants, activité, salaire net, logement), toutes les cases étant facultatives.

- **Confidentialité** : tout est calculé dans le navigateur ; rien n'est envoyé. Rien n'est conservé non plus, sauf si la case « Garder ces informations sur cet appareil » est cochée (stockage local, « Tout effacer » le supprime). Aucun avis d'impôt n'est téléversé : il suffit d'en recopier un montant (revenu fiscal de référence, impôt net).
- **Estimations** : impôt sur le revenu (barème 2026, quotient familial plafonné, décote), allocations familiales et allocation de rentrée scolaire, à partir des barèmes officiels de `data/foyer.json`.
- **Ce que changent les programmes** : pour chaque personnalité, par ordre alphabétique et sans classement, les mesures assez précises pour être chiffrées (`mesures[]` de `data/foyer.json`, chacune sourcée) puis ses positions sourcées du référentiel sur les sujets qui concernent le foyer. Le financement des mesures et leurs effets indirects ne sont pas comptés ; les fourchettes signalent les mesures dont le périmètre n'est pas encore publié.
- **Pour toi et pour les autres** : le foyer est situé parmi les Français (niveau de vie par unité de consommation, déciles Insee 2024), et chaque carte montre l'effet des mêmes mesures, en euros et en part du revenu, sur des foyers de même composition dans quatre tranches : 10 % les plus modestes, 50 % les moins aisés, classes moyennes, 10 % les plus aisés. Une étiquette neutre résume à qui les mesures chiffrées profitent le plus. Les hausses d'impôts chiffrables (barème de l'impôt sur le revenu à 14 tranches de LFI) sont comptées, en négatif pour les tranches qui paieraient plus ; les autres mesures fiscales (ISF, successions, flat tax…) et les plans d'économies sont listés dans « Qui paie, qui gagne ? » avec la tranche qu'ils visent, sans montant (`autres_mesures_fiscales` de `data/foyer.json`).
- **Où vont mes impôts** : ticket de caisse de l'argent public (dépenses publiques par fonction, Insee) et petit jeu « À ton avis ? ».
- **Ce que je reçois** : aides estimées et valeur moyenne des services publics (soins, école), avec les sources DREES et DEPP.

Mettre à jour les barèmes ou ajouter une mesure se fait dans `data/foyer.json`. Vérification : `node scripts/check-foyer.mjs`.

## Fluidité du parcours

`js/parcours.js` et `css/parcours.css` :

- **Menu « Plus » sur mobile** : la barre du bas garde 6 entrées ; « Plus » ouvre Actualité, Cartes, Voter, Mes favoris, le transfert entre appareils et Données.
- **Page « Comparer »** : sommaire (classement, mes réponses, sujet par sujet, par personnalité) ; les sujets, les thèmes de la synthèse et les personnalités sont repliés et s'ouvrent d'un toucher. Les scores calculés sur 3 à 7 sujets comparés sont présentés à part, sans rang, avec la mention « Base fragile ».
- **Portraits** : si une photo ne charge pas (hors ligne, hébergeur indisponible), les initiales la remplacent.
- **Personnalités** : affichage par lots (8 sur mobile, 24 sur ordinateur) tant qu'aucune recherche n'est faite.

### Mobile aligné sur l'ordinateur

Sur téléphone, la barre des rubriques de l'ordinateur (mêmes libellés, même ordre) reste en haut de l'écran pendant la navigation ; la barre du bas reprend les mêmes noms (Personnalités, Mon profil). Les 8 thèmes du questionnaire, les 4 onglets de « Mon profil » et les filtres de l'Actualité sont visibles d'un coup, sans défilement horizontal. Sur la carte, les noms sont raccourcis et écartés pour ne plus se chevaucher.

## Tableau de bord de « Mon espace »

`js/tableau.js` et `css/tableau.css` : en tête de « Mon espace », des cartes de synthèse résument ce que la personne a rempli (prochaine étape, questionnaire, sujets clés, proximités, carte, foyer, check-list « Prêt·e à voter », question du jour, favoris, badges, données). Chaque carte ouvre la rubrique ou le détail correspondant. Sur mobile, seul le tableau de bord est affiché ; le détail d'une carte s'ouvre à sa place avec un bouton (et le geste) retour. Tout est lu dans le stockage local, rien n'est envoyé. `Compagnon.status()` et `Profil.summary()` fournissent les synthèses.
