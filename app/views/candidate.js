// Fiche d'une personnalité : statut, actualité, positions sourcées comparées à vos réponses, sondages, parcours.
import { html, raw, avatar, fmtDate, pct, safeUrl } from "../util.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import { positionValue, choiceValue } from "../data.js";
import { profile, latestPollScores, scoreNews } from "../personalize.js";
import { statusBadge, followButton, newsCard, sectionHead, sourceLink, empty } from "../components.js";
import { evolution, bindTooltip } from "./polls.js";

export function view(model, { args }) {
  const c = model.byId.get(args[0]);
  if (!c) return { title: "Introuvable", html: String(empty("Cette personnalité n’est pas dans le répertoire.", html`<a class="btn" href="#/candidats">Voir le répertoire</a>`)) };
  const prof = profile(model);
  const latest = latestPollScores(model).get(c.id);
  const match = prof.ranking.byId.get(c.id);
  const news = model.news.filter((n) => n.candidate_ids.includes(c.id));
  const hasPolls = model.polls.some((p) => p.results.some((r) => r.candidate_id === c.id));
  const pres = c.presentation || {};
  const posByTopic = new Map(c.positions.map((p) => [p.topic_id, p]));

  return {
    title: c.name,
    html: html`
    <a class="back" href="#/candidats">${raw(icon("back"))} Personnalités</a>
    <header class="profile-head card">
      ${avatar(c, "xl")}
      <div class="ph-main">
        <h1>${c.name}</h1>
        <p class="lede">${c.party || ""}${c.family && c.family !== c.party ? html` · <span class="muted">${c.family}</span>` : ""}</p>
        <div class="ph-badges">${statusBadge(c)}${followButton(c)}</div>
      </div>
      ${c.status_detail ? html`<p class="small muted ph-detail">${c.status_detail} ${sourceLink(c.source_title, c.source_url, c.source_date)}</p>` : ""}
      <dl class="ph-stats">
        <div><dt>Sondage</dt><dd>${latest ? (latest.min === latest.max ? pct(latest.max, latest.max % 1 ? 1 : 0) : `${String(latest.min).replace(".", ",")}–${pct(latest.max, latest.max % 1 ? 1 : 0)}`) : "—"}</dd><small>${latest ? `${latest.institute}, ${fmtDate(latest.date)}` : "aucun score publié"}</small></div>
        <div><dt>Accord</dt><dd>${match && match.compared >= 3 ? `${match.score} %` : "—"}</dd><small>${match && match.compared ? `sur ${match.compared} sujets comparés` : prof.answered ? "pas assez de sujets en commun" : "répondez au questionnaire"}</small></div>
        <div><dt>Positions</dt><dd>${c.positions.filter((p) => p.source_url).length}</dd><small>sourcées sur ${model.topics.size} sujets</small></div>
      </dl>
    </header>

    <nav class="subnav" aria-label="Sections de la fiche"><button type="button" data-scroll="s-news">Actualité <small>${news.length}</small></button><button type="button" data-scroll="s-pos">Positions</button>${hasPolls ? html`<button type="button" data-scroll="s-polls">Sondages</button>` : ""}<button type="button" data-scroll="s-bio">Parcours</button></nav>

    ${c.programme ? html`<section class="card programme"><h2>Programme</h2><p><strong>${c.programme.status_label || ""}</strong>${c.programme.title ? html` · ${c.programme.title}` : ""}${c.programme.date ? html` (${fmtDate(c.programme.date, { year: true })})` : ""}</p>${c.programme.summary ? html`<p class="muted">${c.programme.summary}</p>` : ""}${safeUrl(c.programme.url) ? html`<a class="link-more" href="${safeUrl(c.programme.url)}" target="_blank" rel="noopener">Consulter ${raw(icon("external"))}</a>` : ""}</section>` : ""}

    <section id="s-news" class="anchor">
      ${sectionHead("Actualité", { sub: news.length ? `${news.length} articles citant ${c.name}` : "", link: news.length > 4 ? `#/actualite?candidat=${c.id}` : "", linkLabel: "Tout le fil" })}
      ${news.length ? html`<div class="feed-grid">${news.slice(0, 4).map((n) => newsCard(model, n, { reasons: null }))}</div>` : empty("Aucun article recensé pour l’instant.")}
    </section>

    <section id="s-pos" class="anchor card">
      ${sectionHead("Positions sur les sujets du questionnaire", { sub: "Seules les positions publiques sourcées sont affichées. Un sujet vide n’est pas une position neutre : il n’est pas documenté." })}
      ${c.positions.length ? model.domains.map((d) => {
        const items = d.topics.filter((t) => posByTopic.has(t.id));
        if (!items.length) return "";
        return html`<details class="dom-group" ${c.positions.length <= 6 ? "open" : ""}><summary><span>${d.name}</span><small>${items.length} sujet${items.length > 1 ? "s" : ""}</small></summary><ul class="positions">${items.map((t) => positionRow(model, t, posByTopic.get(t.id)))}</ul></details>`;
      }) : empty("Aucune position individuelle suffisamment documentée n’est encore intégrée pour cette personnalité.")}
    </section>

    ${hasPolls ? html`<section id="s-polls" class="anchor card chart-card">${sectionHead("Sondages de premier tour", { link: "#/sondages", linkLabel: "Tous les sondages" })}${evolution(model, c.id)}</section>` : ""}

    <section id="s-bio" class="anchor card">
      ${sectionHead("Parcours")}
      ${pres.summary ? html`<p>${pres.summary}</p>` : html`<p class="muted">Présentation non renseignée.</p>`}
      ${pres.birth_year ? html`<p class="small muted">Né·e en ${pres.birth_year}${pres.birth_place ? ` à ${pres.birth_place}` : ""}${pres.education?.length ? ` · ${pres.education.join(", ")}` : ""}</p>` : ""}
      ${pres.career?.length ? html`<ol class="timeline">${pres.career.map((x) => html`<li><span>${x.period || ""}</span><strong>${x.label}</strong>${x.detail ? html`<small>${x.detail}</small>` : ""}</li>`)}</ol>` : ""}
      ${safeUrl(c.profile_url) ? html`<p class="small">${sourceLink("Fiche de référence", c.profile_url)}</p>` : ""}
    </section>`,
    mount(root) {
      bindTooltip(root);
      root.querySelectorAll("[data-scroll]").forEach((b) => b.addEventListener("click", () => document.getElementById(b.dataset.scroll)?.scrollIntoView({ behavior: "smooth", block: "start" })));
    },
  };
}

function positionRow(model, t, p) {
  const theirs = positionValue(model, p);
  const a = store.answer(t.id);
  const mine = choiceValue(model, t.id, a.stance);
  const agree = theirs !== null && mine !== null ? 1 - Math.abs(theirs - mine) / 4 : null;
  return html`<li class="position">
    <div class="pos-head"><a href="#/sujet/${t.id}"><strong>${t.title}</strong></a>${agree !== null ? html`<span class="agree ${agree >= 0.75 ? "hi" : agree <= 0.25 ? "lo" : "mid"}">${agree >= 0.75 ? "Proche de vous" : agree <= 0.25 ? "Éloigné de vous" : "Partiellement proche"}</span>` : ""}</div>
    <p>${p.stance || ""}</p>
    ${theirs !== null ? scale(t, theirs, mine) : ""}
    <p class="small muted">${sourceLink(p.source_title, p.source_url, p.source_date)}</p>
  </li>`;
}

/** Échelle −2…+2 du sujet : position de la personnalité (plein) et la vôtre (contour). */
export function scale(t, theirs, mine) {
  const pos = (v) => ((v + 2) / 4) * 100;
  const lo = t.choices.find((c) => c.value === -2)?.label || "";
  const hi = t.choices.find((c) => c.value === 2)?.label || "";
  return html`<div class="scale" role="img" aria-label="Position ${theirs} sur une échelle de −2 à +2${mine !== null ? `, la vôtre ${mine}` : ""}">
    <div class="scale-track">${[-2, -1, 0, 1, 2].map((v) => html`<i style="left:${pos(v)}%"></i>`)}<span class="mk theirs" style="left:${pos(theirs)}%"></span>${mine !== null ? html`<span class="mk mine" style="left:${pos(mine)}%" title="Votre réponse"></span>` : ""}</div>
    <div class="scale-ends"><span>${short(lo)}</span><span>${short(hi)}</span></div>
  </div>`;
}
const short = (s) => (s.length > 60 ? s.slice(0, 57).replace(/\s+\S*$/, "") + "…" : s);
