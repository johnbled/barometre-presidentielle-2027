# Fil d'actualité : format et mise à jour

Le fil de l'onglet « Actualité » est alimenté par `data/actualites.json`. Ce fichier est séparé du référentiel des candidats (`data/referentiel.json`) pour que la veille d'actualité puisse être mise à jour sans toucher aux positions utilisées par le comparateur.

## Format d'une entrée

```json
{
  "id": "2026-11-18-edouard-philippe-presente-le-premier-volume",
  "date": "2026-11-18",
  "category": "programmes",
  "title": "Édouard Philippe présente le premier volume de son programme",
  "summary": "Résumé factuel de 2 à 4 phrases, en discours rapporté.",
  "candidate_ids": ["edouard-philippe"],
  "topic_ids": ["securite", "immigration", "dette"],
  "source_title": "LCP — Assemblée nationale",
  "url": "https://…",
  "checked_at": "2026-12-05"
}
```

- `date` : date de publication de l'article (pas de l'événement s'il est plus ancien).
- `category` : `candidatures`, `programmes`, `propositions`, `alliances` ou `campagne`.
- `candidate_ids` : identifiants de `data/referentiel.json` (les personnalités citées).
- `topic_ids` : identifiants des 40 sujets de `data/questionnaire.json` (ex. `retraites`, `otan`). Ils créent les liens « Sujets du questionnaire » et l'encart « Comprendre l'enjeu ». Laisser vide pour une actualité purement tactique (primaire, ralliement…).
- `checked_at` : date à laquelle l'URL a été ouverte et le résumé relu.
- Facultatif, `image_url` / `image_alt` / `image_credit` : illustration de l'article (URL `https`). Inutile en général : à chaque publication, le site relève lui-même l'image Open Graph de la page source (`scripts/fetch-medias.mjs` → `data/medias.json`, généré, non versionné). À renseigner seulement pour remplacer une image inadaptée.
- Facultatif, `video_url` : lien d'une vidéo YouTube, Dailymotion ou Vimeo liée à l'article (reportage, interview). Elle s'affiche dans le bloc « Vidéos de campagne » de « Ma veille », avec un lecteur chargé seulement au clic. Une page vidéo de ces plateformes peut aussi être l'`url` de l'actualité elle-même.

## Règles éditoriales

1. Une entrée = un article réellement consulté, publié par un média identifié, avec une URL `https` directe. Aucune actualité sans source, aucune source reconstituée de mémoire.
2. Le résumé rapporte ce que dit l'article (« X propose… », « selon Y… ») sans jugement ni prévision.
3. Une proposition rapportée dans le fil n'entre pas dans le score du comparateur. Pour cela, il faut ajouter une position sourcée dans `data/referentiel.json`.
4. Les statuts incertains (retrait envisagé, candidature conditionnelle) sont présentés comme tels.
5. On privilégie les médias d'information généralistes ou parlementaires (LCP, Public Sénat, AFP et ses reprises, Le Monde, Le Figaro, franceinfo, TF1 Info…). Pour une annonce, la source primaire du candidat peut compléter, sans remplacer, un article de presse.

## Vérification automatique

```bash
node scripts/check-news.mjs
```

Le script bloque seulement sur ce qui empêcherait l'affichage (titre, URL https, date). Les identifiants inconnus, doublons et catégories inconnues sont des avertissements : le site les ignore à l'affichage. `--strict` rend les avertissements bloquants. Il tourne sur chaque pull request qui modifie le fil (`.github/workflows/check-news.yml`) et avant chaque déploiement.

## Routine de mise à jour proposée

Une veille planifiée (par exemple chaque lundi et jeudi matin) peut préparer la mise à jour **sans la publier** :

1. rechercher les articles parus depuis `updated_at` sur les personnalités suivies ;
2. ouvrir chaque article retenu et rédiger l'entrée selon les règles ci-dessus ;
3. lancer `node scripts/check-news.mjs` ;
4. ouvrir une pull request « Actualité du … » listant les sources ajoutées.

La publication reste humaine : la fusion de la pull request déclenche le déploiement GitHub Pages. Aucun jeton n'est stocké dans le site.
