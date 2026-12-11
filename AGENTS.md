# Consignes pour les mises à jour automatiques (veille, actualités, sondages)

Ce fichier s'adresse aux assistants et robots qui mettent à jour le site (ChatGPT, Claude, Codex…).

## Ce qu'il faut modifier

Le site lit uniquement les fichiers de `data/`. **Une mise à jour d'actualité ou de sondage ne touche qu'aux fichiers JSON** :

| Contenu | Fichier | Champ |
|---|---|---|
| Articles de presse | `data/actualites.json` | `items[]` (format : `docs/ACTUALITES.md`) |
| Sondages 1er tour | `data/referentiel.json` | `polls[]` |
| Sondages 2nd tour | `data/referentiel.json` | `second_round_polls[]` |
| Statuts, positions des personnalités | `data/referentiel.json` | `candidates[]` |
| Dates clés | `data/calendrier.json` | `events[]` |

- Mettre à jour `updated_at` du fichier modifié.
- Il n'est **plus nécessaire** de recopier les actualités dans `referentiel.json` (`news[]`) : le site lit `actualites.json` en priorité et fusionne les deux sans doublon.
- Il n'est **plus nécessaire** d'incrémenter un numéro de version (`?v=`) ni le cache du service worker : les données sont revalidées à chaque visite.
- Ne pas modifier `index.html`, `app/` ni `ancienne-version.html` pour une mise à jour de contenu.
- Ne pas créer ni commiter `data/medias.json` : il est généré à chaque publication (images des articles). Pour une vidéo, ajouter `video_url` à l'actualité (voir `docs/ACTUALITES.md`).
- Ne pas commiter le dossier `medias/` : la publication y crée des vignettes WebP (articles en 960 et 240 px, portraits en 384 px) avec `sharp`, installé seulement pendant la publication. Sans `sharp`, le site garde les images d’origine.
- Accessibilité : avant de publier une nouvelle vue, la passer à axe-core (0 violation attendue). Les attributs `aria-*` booléens s’écrivent `aria-x="${bool}"` : le gabarit `html` rend alors `"false"` au lieu d’effacer la valeur.

## Identifiants valides

- Sujets (`topic_ids`) : les `id` de `data/questionnaire.json` (40 sujets : `dette`, `retraites`, `immigration`, `ue`, `defense`…). Un sujet inconnu (par ex. `institutions`, `finances-publiques`) est ignoré à l'affichage et signalé en avertissement.
- Personnalités (`candidate_ids`, `candidate_id`) : les `id` de `data/referentiel.json` → `candidates[]`.

## Avant de pousser

```bash
node scripts/validate-site.mjs   # bloquant : JSON lisible, code de l'application valide
node scripts/check-news.mjs      # avertissements à corriger si possible
node scripts/check-sources.mjs   # bloquant : chaque chiffre a une source datée (un score « - » ou null fait échouer)
node scripts/check-freshness.mjs # fraîcheur et cohérence des sondages (totaux, dates, notices)
```

Regrouper une mise à jour en **un seul commit** quand c'est possible. Si plusieurs commits partent à la suite, seul le dernier déploiement est conservé (les précédents sont annulés, ce n'est pas une erreur).

**Ne jamais pousser sur `main` une donnée qui fait échouer `check-sources`** : la vérification planifiée toutes les 3 h ne publie plus rien tant qu'un script échoue sur `main` (c'est ce qui a bloqué l'actualité le 11 décembre 2026). Dans un sondage, une personnalité notée « - » sans score chiffré n'est pas reprise.

## Publication des vérifications planifiées

La vérification planifiée ouvre une PR `claude/verification-AAAA-MM-JJ-HHhMM`. `.github/workflows/merge-veille.yml` la fusionne automatiquement (à l'ouverture, puis en rattrapage toutes les heures) si elle ne touche qu'à `data/*.json` et `docs/SOURCES.md`, n'a pas de conflit et passe `validate-site`, `check-news`, `check-sources` et `check-foyer` ; il relance ensuite la publication. Une PR en conflit ou en échec reste ouverte et sera reprise au passage suivant.

## Notifications facultatives

Dans « Mes données », la personne peut activer des alertes (nouveaux sondages, articles sur ses personnalités suivies). Pas de serveur d'envoi : `app/notify.js` garde dans le cache `civik-veille-etat` ce qui a déjà été vu, et `service-worker.js` compare avec les fichiers de `data/` (synchronisation périodique si le site est installé dans Chrome ou Edge, sinon toutes les deux heures tant qu'un onglet est ouvert). Rien à faire côté données : un nouvel article ou sondage publié suffit.

## Veille automatique

Chaque matin, `.github/workflows/data-watch.yml` lance `scripts/check-freshness.mjs`. Si l'actualité n'a pas été mise à jour depuis plus de 2 jours, le référentiel depuis plus de 4 jours, ou si un sondage est incohérent (total au-delà des arrondis, dates, notice manquante, personnalité en double), une issue « Alerte données » est ouverte. Elle se ferme d'elle-même à la vérification suivante réussie.
