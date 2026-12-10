// « Méthode et neutralité » : comment Civik calcule, ce qu'il s'interdit, d'où viennent les données.
import { html, raw, fmtDate } from "../util.js";
import { icon } from "../icons.js";
import { tabs, rememberTab } from "../components.js";
import { SOLID_COMPARED, MIN_COMPARED, MIN_ANSWERS, PRIOR_TOPICS } from "../match.js";

export function view(model) {
  // #/methode#accord ouvre directement l'onglet « Calcul de l'accord ».
  const anchor = decodeURIComponent(location.hash).split("#")[2] || "";
  if (["charte", "accord", "sondages", "donnees"].includes(anchor)) rememberTab("methode", anchor);
  const pm = model.pollingMethodology || {};
  return {
    title: "Méthode et neutralité",
    html: html`
    <header class="page-head"><div><p class="eyebrow">Confiance</p><h1>Méthode et neutralité</h1>
      <p class="lede">Ce que Civik calcule, comment, et ce qu’il s’interdit. Tout est vérifiable : chaque chiffre renvoie à sa source.</p></div></header>

    ${tabs("methode", [
      { key: "charte", label: "Charte de neutralité", content: html`<section class="card" id="charte" aria-labelledby="h-charte">
        <h2 id="h-charte">Charte de neutralité</h2>
        <ul class="charter">
          <li><strong>Aucune consigne de vote.</strong> Civik informe ; il ne recommande personne et ne classe pas les programmes selon leur valeur.</li>
          <li><strong>Des sources pour chaque affirmation.</strong> Chaque position, article et sondage renvoie au document d’origine. Une position sans source n’est pas affichée.</li>
          <li><strong>Pas de moyenne de sondages.</strong> Chaque enquête est montrée telle qu’elle a été publiée, avec sa notice ; les hypothèses différentes ne sont pas mélangées dans un chiffre unique.</li>
          <li><strong>Un ordre neutre par défaut.</strong> L’annuaire des personnalités est trié par ordre alphabétique tant que vous n’avez rien renseigné.</li>
          <li><strong>Une absence n’est pas une position.</strong> Un sujet sans position documentée reste vide ; il ne compte ni pour ni contre, mais un score calculé sur peu de sujets est ramené vers 50 % (voir « Calcul de l’accord »).</li>
          <li><strong>Vos données restent chez vous.</strong> Pas de compte, pas de publicité, pas de mesure d’audience nominative : vos réponses ne quittent pas cet appareil.</li>
        </ul>
      </section>` },
      { key: "accord", label: "Calcul de l’accord", content: html`<section class="card" id="accord" aria-labelledby="h-accord">
        <h2 id="h-accord">Comment est calculé l’accord</h2>
        <ol class="steps-list">
          <li>Chaque réponse du questionnaire est placée sur une échelle de cinq crans, de la première à la dernière option proposée. « Compromis » et « sans avis » ne sont pas comptés.</li>
          <li>Chaque position publique sourcée d’une personnalité est placée sur la même échelle.</li>
          <li>Sur un sujet, l’accord vaut 100 % si vous êtes au même cran, 75 % à un cran d’écart, et ainsi de suite jusqu’à 0 % aux deux extrémités.</li>
          <li>On fait la moyenne de ces accords sur les sujets où la position de la personnalité est connue, pondérée par l’importance que vous donnez à chaque sujet (de « secondaire » à « décisive »). C’est l’accord « brut ».</li>
          <li>Pour que le nombre de positions connues compte, on ajoute à ce calcul l’équivalent de ${PRIOR_TOPICS} sujets fictifs à 50 % (ni d’accord, ni en désaccord). Plus il y a de sujets comparés, moins ils pèsent : sur 8 sujets comparés, ils comptent pour moitié ; sur 30, pour un cinquième environ. Exemple : 86 % sur 10 sujets donne 70 %, alors que 81 % sur 26 sujets donne 74 %. C’est ce score ajusté qui est affiché et qui sert au classement partout sur le site.</li>
          <li>Un score apparaît à partir de ${MIN_COMPARED} sujets en commun et de ${MIN_ANSWERS} réponses. En dessous de ${SOLID_COMPARED} sujets en commun, il est en plus marqué « base fragile ».</li>
        </ol>
        <p class="small muted">C’est une mesure de proximité avec des positions publiques, pas une prévision ni un jugement sur la sincérité des engagements.</p>
      </section>` },
      { key: "sondages", label: "Sondages", content: html`<section class="card" id="sondages" aria-labelledby="h-sond">
        <h2 id="h-sond">Les sondages</h2>
        <p>${pm.description || "Les enquêtes publiées sont reprises telles quelles, avec leur notice."}</p>
        ${pm.chart_rule ? html`<p class="small">${pm.chart_rule}</p>` : ""}
        ${pm.uncertainty ? html`<p class="small muted">${pm.uncertainty}</p>` : ""}
        <a class="link-more" href="#/sondages">Voir les sondages ${raw(icon("arrow"))}</a>
      </section>` },
      { key: "donnees", label: "Données", content: html`<section class="card" id="donnees" aria-labelledby="h-data">
        <h2 id="h-data">Les données</h2>
        <p class="small">${model.notice}</p>
        <p class="small muted">Dernière mise à jour : ${fmtDate(model.updatedAt, { long: true, year: true })}. Une vérification automatique contrôle chaque matin la fraîcheur et la cohérence des données.</p>
        <p class="small">Une erreur, une source manquante ? <a href="https://github.com/johnbled/barometre-presidentielle-2027/issues" target="_blank" rel="noopener">Signalez-la</a> : les corrections sont publiques.</p>
      </section>` },
    ], { cls: "boxed", initial: anchor })}`,
  };
}
