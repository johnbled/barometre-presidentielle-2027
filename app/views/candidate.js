// Fiche d'une personnalité : statut, actualité, positions sourcées comparées à vos réponses, sondages, parcours.
import { html, raw, avatar, fmtDate, pct, safeUrl } from "../util.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import { positionValue, choiceValue } from "../data.js";
import { profile, latestPollScores, scoreNews } from "../personalize.js";
import { statusBadge, followButton, newsRow, sourceLink, empty, tabs, historyLine, pager, pageOf } from "../components.js";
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
  const hist = (model.history || []).filter((e) => e.candidate_id === c.id);

  return {
    title: c.name,
    html: html`
    <a class="back" href="#/candidats">${raw(icon("back"))} Personnalités</a>
    <header class="profile-head card">
      ${avatar(c, "xl")}
      <div class="ph-main">
        <h1>${c.name}</h1>
        <p class="lede">${c.party || ""}${c.family && c.family !== c.party ? html` · <span class="muted">${c.family}</span>` : ""}</p>
        <div class="ph-badges">${statusBadge(c)}${followButton(c)}<a class="btn btn-sm btn-ghost" href="#/comparer/${[c.id, ...store.followed().filter((x) => x !== c.id)].slice(0, 2).join(",")}">${raw(icon("compare"))} Comparer</a></div>
      </div>
      <div class="ph-stats">
        <div><span class="ph-k">Sondage</span><strong class="ph-v">${latest ? (latest.min === latest.max ? pct(latest.max, latest.max % 1 ? 1 : 0) : `${String(latest.min).replace(".", ",")}–${pct(latest.max, latest.max % 1 ? 1 : 0)}`) : "—"}</strong><small>${latest ? `${latest.institute}, ${fmtDate(latest.date)}` : "aucun score publié"}</small></div>
        <div><span class="ph-k">Accord</span><strong class="ph-v">${match && match.compared >= 3 ? `${match.score} %` : "—"}</strong><small>${match && match.compared ? `sur ${match.compared} sujets comparés${match.compared >= 3 && match.raw !== match.score ? ` (${match.raw} % brut)` : ""}` : prof.answered ? "pas assez de sujets en commun" : "répondez au questionnaire"} · <a href="#/methode#accord">calcul</a></small></div>
        <div><span class="ph-k">Positions</span><strong class="ph-v">${c.positions.filter((p) => p.source_url).length}</strong><small>sourcées sur ${model.topics.size} sujets</small></div>
      </div>
    </header>

    ${tabs("cand", [
      { key: "news", label: "Actualité", count: news.length, content: news.length ? (() => {
        const pg = pageOf("cand-news-" + c.id, news.length, 6);
        return html`<div class="card nlist nlist-card" data-paged="cand-news-${c.id}">${news.slice(pg.start, pg.end).map((n) => newsRow(model, n))}</div>${pager("cand-news-" + c.id, pg, { label: "Pages d’articles" })}<a class="link-more" href="#/actualite?candidat=${c.id}">Tout le fil sur ${c.name}, avec filtres ${raw(icon("arrow"))}</a>`;
      })() : empty("Aucun article recensé pour l’instant.") },
      { key: "pos", label: "Positions", count: c.positions.length, content: html`<div class="card">
        <p class="small muted">Seules les positions publiques sourcées sont affichées. Un sujet vide n’est pas une position neutre : il n’est pas documenté.</p>
        ${c.positions.length ? html`<div class="dom-grid">${model.domains.map((d, i) => {
          const items = d.topics.filter((t) => posByTopic.has(t.id));
          if (!items.length) return "";
          return html`<details class="dom-group" ${i === 0 && c.positions.length <= 8 ? "open" : ""}><summary><span>${d.name}</span><small>${items.length}</small></summary><ul class="positions">${items.map((t) => positionRow(model, t, posByTopic.get(t.id)))}</ul></details>`;
        })}</div>` : empty("Aucune position individuelle suffisamment documentée n’est encore intégrée pour cette personnalité.")}
      </div>` },
      hasPolls && { key: "polls", label: "Sondages", content: html`<div class="card chart-card">${evolution(model, c.id)}<a class="link-more" href="#/sondages">Tous les sondages ${raw(icon("arrow"))}</a></div>` },
      { key: "hist", label: "Historique", count: hist.filter((e) => !e.bulk).length || undefined, content: html`<div class="card">
        <p class="small muted">Ce que le site a enregistré, date par date : changements de position, nouvelles positions sourcées, statut et programme. Les positions recensées lors de la constitution de la base sont regroupées en fin de liste.</p>
        ${hist.length ? html`<ul class="hist-list">${[...hist.filter((e) => !e.bulk), ...hist.filter((e) => e.bulk)].slice(0, 80).map((e) => historyLine(model, e, { withName: false }))}</ul>` : empty("Aucun changement enregistré pour l’instant.")}
      </div>` },
      { key: "bio", label: "Parcours et programme", content: html`<div class="bio-grid">
        <div class="card">
          <h3>Parcours</h3>
          ${pres.summary ? html`<p>${pres.summary}</p>` : html`<p class="muted">Présentation non renseignée.</p>`}
          ${pres.birth_year ? html`<p class="small muted">Né·e en ${pres.birth_year}${pres.birth_place ? ` à ${pres.birth_place}` : ""}${pres.education?.length ? ` · ${pres.education.join(", ")}` : ""}</p>` : ""}
          ${pres.career?.length ? html`<ol class="timeline">${pres.career.map((x) => html`<li><span>${x.period || ""}</span><strong>${x.label}</strong>${x.detail ? html`<small>${x.detail}</small>` : ""}</li>`)}</ol>` : ""}
        </div>
        <div class="card">
          ${c.programme ? html`<h3>Programme</h3><p><strong>${c.programme.status_label || ""}</strong>${c.programme.title ? html` · ${c.programme.title}` : ""}${c.programme.date ? html` (${fmtDate(c.programme.date, { year: true })})` : ""}</p>${c.programme.summary ? html`<p class="muted small">${c.programme.summary}</p>` : ""}${safeUrl(c.programme.url) ? html`<a class="link-more" href="${safeUrl(c.programme.url)}" target="_blank" rel="noopener">Consulter ${raw(icon("external"))}</a>` : ""}` : ""}
          <h3 style="margin-top:14px">Statut</h3>
          <p class="small">${c.status_label || c.status || ""}</p>
          ${c.status_detail ? html`<p class="small muted">${c.status_detail}</p>` : ""}
          <p class="small">${sourceLink(c.source_title, c.source_url, c.source_date)}${safeUrl(c.profile_url) ? html` · ${sourceLink("Fiche de référence", c.profile_url)}` : ""}</p>
        </div>
      </div>` },
    ], { cls: "boxed" })}`,
    mount(root) {
      bindTooltip(root);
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
