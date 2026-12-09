// Fiche d'un sujet : l'enjeu en clair, chiffres sourcés, arguments des deux orientations,
// positions documentées des personnalités sur l'échelle du sujet, actualité liée.
import { html, raw, avatar, safeUrl } from "../util.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import { positionValue, choiceValue } from "../data.js";
import { newsCard, sectionHead, empty, sourceLink } from "../components.js";
import { bindTooltip } from "./polls.js";

export function view(model, { args }) {
  const t = model.topics.get(args[0]);
  if (!t) return { title: "Sujet introuvable", html: String(empty("Ce sujet n’existe pas.", html`<a class="btn" href="#/questionnaire">Questionnaire</a>`)) };
  const d = model.domains.find((x) => x.id === t.domain_id);
  const f = model.fiches.get(t.id);
  const src = (id) => model.implicationSources[id];
  const a = store.answer(t.id);
  const mine = choiceValue(model, t.id, a.stance);
  const myChoice = t.choices.find((c) => c.id === a.stance);
  const placed = model.candidates
    .map((c) => ({ c, p: c.positions.find((p) => p.topic_id === t.id) }))
    .filter((x) => x.p && positionValue(model, x.p) !== null)
    .map((x) => ({ ...x, v: positionValue(model, x.p) }))
    .sort((x, y) => x.v - y.v || x.c.name.localeCompare(y.c.name, "fr"));
  const news = model.news.filter((n) => n.topic_ids.includes(t.id));
  const prio = store.isPriority(t.id);
  const columns = [-2, -1, 0, 1, 2].map((v) => ({ v, label: t.choices.find((c) => c.value === v)?.label || "", people: placed.filter((x) => x.v === v) }));

  return {
    title: t.title,
    html: html`
    <a class="back" href="#/questionnaire/${t.id}">${raw(icon("back"))} Questionnaire</a>
    <header class="page-head">
      <div><p class="eyebrow">${d?.name || ""}</p><h1>${f?.emoji ? f.emoji + " " : ""}${t.title}</h1><p class="lede">${t.question}</p></div>
      <div class="head-actions">
        <button type="button" class="btn ${prio ? "" : "btn-ghost"}" data-action="priority" data-id="${t.id}" aria-pressed="${prio}">${raw(icon(prio ? "check" : "star"))} ${prio ? "Sujet prioritaire" : "Marquer comme prioritaire"}</button>
        <a class="btn btn-ghost" href="#/questionnaire/${t.id}">${myChoice ? "Modifier ma réponse" : "Répondre"}</a>
      </div>
    </header>
    ${myChoice ? html`<p class="my-answer">${raw(icon("check"))} Votre réponse : <strong>${myChoice.label}</strong></p>` : ""}

    <div class="topic-grid">
      <section class="card">
        <h2>L’enjeu en clair</h2>
        <p>${f?.en_bref || t.explanation}</p>
        ${f?.chiffres?.length ? html`<ul class="facts big">${f.chiffres.map((c) => html`<li><b>${c.valeur}</b><span>${c.libelle}${src(c.source) ? html` ${sourceLink("source", src(c.source).url)}` : ""}</span></li>`)}</ul>` : ""}
        ${f?.cout ? html`<p class="small"><strong>Ordre de grandeur :</strong> ${f.cout}</p>` : ""}
        ${f?.le_saviez_vous ? html`<p class="small muted">Le saviez-vous ? ${f.le_saviez_vous.texte}</p>` : ""}
      </section>
      ${f?.directions?.length ? html`<section class="card directions">
        <h2>Deux orientations opposées</h2>
        <div class="dir-cols">${f.directions.map((x) => html`<div class="dir"><h3>${x.titre}</h3>
          <p><strong>Y gagneraient plutôt :</strong> ${x.gagnants}</p><p><strong>Y perdraient plutôt :</strong> ${x.perdants}</p>
          <h4>Atouts avancés</h4><ul>${(x.atouts || []).map((s) => html`<li>${s}</li>`)}</ul>
          <h4>Risques avancés</h4><ul>${(x.risques || []).map((s) => html`<li>${s}</li>`)}</ul></div>`)}</div>
        <p class="small muted">Arguments présentés par les partisans de chaque orientation dans le débat public ; ni avis ni recommandation.</p>
      </section>` : ""}
    </div>

    <section class="card chart-card">
      ${sectionHead("Où se situent les personnalités ?", { sub: placed.length ? `${placed.length} positions sourcées sur l’échelle de ce sujet${mine !== null ? " ; votre réponse est encadrée" : ""}.` : "" })}
      ${placed.length ? html`<div class="spectrum">${columns.map((col) => html`<div class="sp-col ${mine === col.v ? "mine" : ""}"><p class="sp-label">${col.label}</p><div class="sp-people">${col.people.map((x) => html`<a href="#/candidat/${x.c.id}" data-tip="${x.c.name} : ${x.p.stance || ""}">${avatar(x.c, "sm")}<span>${x.c.name}</span></a>`)}</div></div>`)}</div>
      <details class="table-view"><summary>Détail des positions et sources</summary><ul class="positions">${placed.map((x) => html`<li class="position"><div class="pos-head"><a href="#/candidat/${x.c.id}"><strong>${x.c.name}</strong></a></div><p>${x.p.stance || ""}</p><p class="small muted">${sourceLink(x.p.source_title, x.p.source_url, x.p.source_date)}</p></li>`)}</ul></details>` : empty("Aucune position sourcée n’est encore placée sur ce sujet.")}
    </section>

    <section>
      ${sectionHead("Actualité liée", { link: news.length > 4 ? `#/actualite?sujet=${t.id}` : "", linkLabel: "Tout voir" })}
      ${news.length ? html`<div class="feed-grid">${news.slice(0, 4).map((n) => newsCard(model, n))}</div>` : empty("Aucun article relié à ce sujet pour l’instant.")}
    </section>
    ${f?.sources?.length ? html`<p class="small muted">Sources de la fiche : ${f.sources.map((id, i) => html`${i ? " · " : ""}${src(id) ? sourceLink(src(id).titre, src(id).url, src(id).date) : id}`)}</p>` : ""}`,
    mount: bindTooltip,
  };
}
