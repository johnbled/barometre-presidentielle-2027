# Sources et provenance des informations

Chaque information affichée par le site doit renvoyer à une source **cliquable et datée**. Le script `node scripts/check-sources.mjs` le vérifie à chaque PR qui touche `data/` (workflow « Check sources ») et affiche la provenance des sources par famille (officielle, candidat ou presse, agrégateur, archive). `--detail` liste en plus les positions qui n'ont pas encore été relues sur leur source.

## Règles

1. **Source primaire d'abord.** Chiffres publics : Insee, DGFiP, DREES, DEPP, Cour des comptes, ministères, Service-Public.fr, Caf, Eurostat. Sondages : notice déposée à la Commission des sondages (lien `medias/fichiers/open/…`), jamais un agrégateur seul. Positions des candidats : programme, site ou discours du candidat ; à défaut, article de presse qui rapporte ses propos datés.
2. **Agrégateurs** (PresiTracker2027, programmes-presidentielle-2027.fr, La Petite Boussole…) : utiles pour repérer une information, pas comme source finale. Quand ils sont gardés, le lien vers la source primaire est ajouté (champ `secondary_source_url` pour les sondages).
3. **Dates.** `source_date` = date de publication. Une page de candidat sans date garde `"non datée"` (valeur utilisée par le compagnon) et reçoit `consulted_at`, affichée « consultée le … ».
4. **Relecture.** Une position relue sur sa source porte `verified_at`. Une mesure chiffrée de « Mon profil » relue porte `verifie_le` ; sinon `verification` explique pourquoi elle n'a pas pu l'être, et l'avertissement s'affiche sous la mesure.
5. **Neutralité.** Même traitement pour tous : toutes les hypothèses publiées d'une notice de sondage sont reprises, pas seulement certaines ; l'échantillon de relecture compte une position par personnalité.
6. **Ce qui n'a pas pu être lu n'est pas inventé** : il est signalé ci-dessous.

## Audit du 6 décembre 2026

### Vérifié et conforme

- **Barèmes de « Mon profil »** : barème IR 2026 (Service-Public, loi n° 2026-103), plafonds du quotient familial, décote et abattements (aide-mémoire impots.gouv), allocations familiales au 1er avril 2026 (Caf), allocation de rentrée 2026 (Service-Public), SMIC au 1er décembre 2026, dépenses publiques par fonction 2024 (Insee Première n° 2093), dépense par élève 2025 (DEPP n° 26.42), CSBM par habitant 2024 (DREES), 56 % de bénéficiaires nets (Insee). Toutes les valeurs du fichier sont exactes.
- **Calendrier** : dates des tours (Service-Public, 2 juillet 2026, désormais source principale), inscription jusqu'au 12 mars 2027 et cas dérogatoires jusqu'au 8 avril (Service-Public, vérifié le 20 novembre 2026), échéances légales prévisionnelles (Toute l'Europe, 7 octobre 2026).
- **Sondages** : les 11 hypothèses déjà publiées correspondent exactement aux notices 10405 (Ifop), 10404 (Cluster17), 10400 (OpinionWay), 10393 (Harris) et 10375 (Elabe), ainsi que les duels 10362, 10393 et 10405.
- **Sondages, 7 décembre 2026** : notice Ipsos bva n° 10415 (Enquête électorale française, vague 4, diffusée le 6 décembre) relue sur le site de la Commission des sondages et intégrée avec ses cinq hypothèses de premier tour (pas de second tour dans la notice).
- **Sondages, 11 décembre 2026** : notice OpinionWay n° 10424 (Présitrack vague 5, Les Echos et Radio Classique, terrain 8-9 décembre, diffusée le 10 décembre) relue sur le site de la Commission des sondages et intégrée avec ses trois hypothèses de premier tour, colonne « publié » (pas de second tour dans la notice) ; scores de l'hypothèse 3 recoupés avec la dépêche AFP du 10 décembre.
- **Sondages, 16 décembre 2026** : notice OpinionWay n° 10433 (CNews, terrain 14-15 décembre, diffusée le 15 décembre) relue sur le site de la Commission des sondages et intégrée avec sa question de premier tour et ses trois duels face à Marine Le Pen, colonne publiée ; Nathalie Arthaud publiée à « < 1 % », reprise telle quelle.
- **Sondages, 21 décembre 2026** : notice Toluna Harris Interactive n° 10442 (M6, RTL et L'Express, terrain 15-17 décembre, diffusée le 21 décembre) relue sur le site de la Commission des sondages et intégrée avec ses trois hypothèses de premier tour et ses deux duels de second tour (Le Pen – Mélenchon, Lisnard – Le Pen).
- **Calendrier, 18 décembre 2026** : date limite de dépôt des procurations (vendredi précédant chaque tour à minuit, soit les 16 et 30 avril 2027), d'après l'actualité Service-Public du 11 décembre 2026 (décret n° 2026-1137 du 9 décembre 2026) ; ajout de deux échéances et correction de l'étape « procuration » de la liste à faire.
- **Sondages, 19 décembre 2026** : notice OpinionWay n° 10433, Nathalie Arthaud « < 1 % » remise à 0,5 avec son libellé (convention du 18 décembre 2026 : jamais de score null pour « < 1 % »), après un retour à null le 19 décembre au matin.
- **Statut, 22 décembre 2026** : Matthieu Pigasse passe de « pressenti » à « retiré », d'après ses propos du 20 décembre 2026 sur Sud Radio (« je ne suis pas candidat »), recoupés avec la dépêche AFP reprise par Orange Actualités.
- **Position, 23 décembre 2026** : Raphaël Glucksmann sur la proportionnelle, modalités précisées d'après son entretien au Grand Continent du 18 décembre 2026 (scrutin régional, loi ordinaire avant toute dissolution, référendum à défaut d'accord) ; remplace l'article de presse du 8 décembre comme source.
- **Calendrier, 23 décembre 2026** : scrutin avancé aux 11 et 25 avril 2027 (annonce de l'Élysée du 23 décembre ; info.gouv.fr, page « les dates officielles » du même jour, et LCP). Échéances dérivées décalées d'une semaine : inscription et parrainages au 5 mars, cas dérogatoires au 1er avril, liste des candidats prévue le 9 mars et au plus tard le 19 mars, campagne officielle le 29 mars, procurations les 9 et 23 avril (blog juridique Landot & associés du 23 décembre, recoupé avec Toute l'Europe et L'Express/6Médias). Les pages Service-Public lues ce jour affichaient encore l'ancien calendrier : les reprendre comme source dès leur mise à jour, ainsi que le décret de convocation (au plus tard le 31 janvier 2027).
- **Calendrier, 24 décembre 2026** : les pages Service-Public sont à jour et confirment les échéances. Elles redeviennent la source de l'inscription (5 mars et 1er avril 2027, fiche F34240 vérifiée le 23 décembre) et des procurations (9 et 23 avril, actualité A19184 mise à jour le 23 décembre), à la place du blog juridique, conservé pour les parrainages et la liste des candidats. Aucune date modifiée.
- **Positions, 24 décembre 2026** : Delphine Batho, premières positions (agriculture, santé) d'après son entretien du 24 décembre 2026 sur Sud Radio, recoupé avec la dépêche AFP reprise par Boursorama ; sans score, faute de détail suffisant.
- **Position, 25 décembre 2026** : Bruno Retailleau sur la laïcité, d'après la page de son projet (mesure publiée le 11 septembre 2026, mise à jour le 22 septembre). Placement à −2 au titre de l'extension de la neutralité aux usagers du service public ; la mention des racines judéo-chrétiennes n'est pas prise en compte dans le placement.
- **Position, 26 décembre 2026** : Teddy Riner, première position (Outre-mer) d'après son entretien à France-Antilles du 25 décembre 2026, recoupé avec Politique Matin et Entrevue du 26 décembre ; sans score, faute de détail suffisant.
- **Statut et programme, 26 décembre 2026** : Teddy Riner, la déclaration de candidature est désormais sourcée par son site de campagne (page du 11 novembre 2026) à la place de l'agrégateur PresiTracker, et ses dix engagements prioritaires (riner2027.fr, page non datée, consultée le 26 décembre) sont signalés dans sa fiche ; trop généraux pour être placés sur l'échelle du questionnaire.
- **Position, 28 décembre 2026** : Teddy Riner sur l'Outre-mer, complétée d'après le compte rendu du meeting du 26 décembre par RCI (27 décembre 2026), recoupé avec ETV et Karibinfo du même jour ; toujours sans score, faute de financement et de niveau de plafonds connus.
- **Position, 30 décembre 2026** : Jean-Luc Mélenchon sur « Égalité et discriminations », désormais sourcée par son plan « enfance » (melenchon2027.fr, publié le 19 novembre 2026, modifié le 11 décembre) à la place de l'archive du programme 2025 ; durée du congé d'accueil de l'enfant précisée (vingt semaines par parent), placement inchangé.
- **Statut, 31 décembre 2026** : Xavier Bertrand, statut « pressenti » inchangé, désormais sourcé par LCP (27 août 2026) à la place de l'agrégateur PresiTracker : il a confirmé qu'il serait candidat, sans se déclarer. Déclaration attendue en janvier selon Sud Radio (31 décembre 2026).
- **Mesures chiffrées des candidats** (Mon profil) : 11 sur 12 relues sur leur source (Le Pen ×2, Retailleau ×2, Philippe ×2, Attal, Mélenchon, Arthaud, Tondelier, Dupont-Aignan, Kazib).
- **Positions** : 19 positions relues, au moins une par personnalité qui en a.

### Corrigé

| Où | Avant | Après | Source |
|---|---|---|---|
| Sondages | liens vers un agrégateur ou une page générique | lien direct vers chaque notice officielle | Commission des sondages |
| Sondages | effectifs d'inscrits : OpinionWay 1 020, Harris et Elabe non renseignés | 912, 2 088 (sur 2 378), 1 391 | notices 10400, 10393, 10375 |
| Sondages | Karim Bouamrane sans score chez OpinionWay | 0 % | notice 10400 |
| Sondages | numérotation des hypothèses Ifop différente de la notice | alignée sur la notice, avec la page | notice 10405 |
| Sondages | 3 enquêtes d'intentions de vote absentes ; une seule hypothèse reprise pour Cluster17, Harris et Elabe | Ifop 18 nov. (n° 10384), YouGov 19 nov. (n° 10382), Ifop pour Sud Radio (n° 10392), toutes les hypothèses et tous les duels publiés | notices correspondantes |
| Fiche Formation | « 3 Md€ d'aides détournées » | 1,5 à 3 Md€ exposés à des fraudes ou abus (risque, pas fraude constatée) | Cour des comptes, 25 nov. 2026 |
| Fiche Santé | « 6 millions sans médecin traitant » | 6,3 millions au 30 juin 2025 | Cour des comptes, 30 sept. 2026 |
| Fiche Justice | 137 % d'occupation au 1er février 2026 (presse) | 143 % au 1er octobre 2026 (90 937 détenus, 63 452 places) | ministère de la Justice |
| Fiche Commerce | « moins de 70 Md€ » | 69,2 Md€ | Douane, 9 févr. 2026 |
| Fiches | 10 chiffres sourcés par la presse ou des blogs | sources officielles : DGFiP, Douane, Cour des comptes (×2), DREES, ministère de la Justice, EDF, Eurostat, DGEF | voir `data/implications.json` |
| Fiche Justice | « Le saviez-vous ? » sur la condamnation par la CEDH sourcé par un article sur les chiffres | arrêt J.M.B. et autres c. France du 30 janvier 2020 | CEDH, via l'Agence des droits fondamentaux de l'UE |
| Mon profil | rendement de l'IR sourcé par un site tiers | DGFiP Statistiques n° 53 | impots.gouv.fr |
| Mon profil | Retailleau « par une baisse des cotisations salariales » | cotisations salariales et patronales ; 500 € = exemple au salaire médian | site du candidat + échange sur LCI du 20 nov. 2026 |
| Mon profil | Kazib « 2 000 € nets » | net ou brut non précisé par la source (calcul en net signalé) | Révolution permanente |
| Positions | 5 positions sourcées uniquement par PresiTracker | sources primaires ou presse relues (Le Pen et Philippe sur le ZAN, Roussel sur la petite enfance, Villepin sur l'OTAN) ; Mélenchon sur le cannabis : programme archivé, signalé non relu | voir `data/referentiel.json` |
| Positions | Philippe : « 30 000 places de prison, courtes peines dès la première infraction » ; Glucksmann : « renouvelables plus que doublées d'ici 2035 » | chiffres absents de la source citée, retirés | Public Sénat |
| Positions | Le Pen, commerce : livret non daté | marqué « version 2022 », à confirmer pour 2027 | livret RN |
| Fiches | les deux orientations d'une fiche portaient le même côté (`cote`) | `moins` / `plus` | — |

### Affichage

- Les liens « Source » des fiches, de « Mon profil » et du calendrier affichent la date de la source (« Source · 29 sept. 2026 »).
- Les positions affichent leur titre de source et leur date partout (comparaison, cartes, fiches personnalités) ; les pages non datées affichent « consultée le ».
- Une mesure de « Mon profil » non revérifiée affiche pourquoi.

## Reste à vérifier

- **Statuts des 74 personnalités** (déclaré, pressenti, retiré) : une seule source, l'agrégateur PresiTracker2027. Chantier prioritaire : ajouter pour chaque personnalité déclarée la déclaration de candidature (site, réseau social, presse datée).
- **284 positions** non encore relues une à une (liste : `node scripts/check-sources.mjs --detail`). Elles ont toutes un lien et une date, mais leur placement sur l'échelle −2…+2 n'a été contrôlé que par échantillon.
- **30 positions de Jean-Luc Mélenchon** pointent vers web.archive.org, inaccessible au contrôle automatique : à comparer au programme 2026 (dossier de presse du 7 novembre 2026).
- **Sites qui bloquent la lecture automatique** : pcf.fr (mesure SMIC de Fabien Roussel et 12 positions), lesecologistes.fr (programme PDF), avecretailleau.fr (page Agriculture en erreur), site d'Eurostat (chiffre 2025 relevé via l'iFRAP), immigration.interieur.gouv.fr. Les chiffres concernés sont gardés tels quels et à relire à la main.
- **Fiches encore sourcées par la presse** : charge de la dette dans le PLF 2027, budget Culture 2027, aide publique au développement 2025, artificialisation 2024, coût de la suspension de la réforme des retraites. Une source officielle reste à trouver.
- **Biographies** : 105 sources sans date de publication (date de consultation présente).
