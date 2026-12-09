// « Ma veille » : tableau de bord personnalisé. Pas de badges ni de séries : seulement de l'information utile.
import { html, raw, avatar, fmtDate, pct, daysUntil, plural } from "../util.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import { profile, personalizedNews, focusCandidates, latestPollScores, strengthLabel } from "../personalize.js";
import { newsCard, sectionHead, followButton, statusBadge, meter } from "../components.js";
import { eur } from "../foyer.js";

export function view(model) {
  const prof = profile(model);
  const feed = personalizedNews(model, prof, { limit: 9 });
  const latest = latestPollScores(model);
  const focus = focusCandidates(model, prof, 6);
  const newSince = store.lastVisit ? model.news.filter((n) => n.date > store.lastVisit).length : 0;
  const personalized = prof.strength > 0;
  const showOnboarding = prof.answered === 0 && prof.priorities.length + prof.followed.length < 4;

  return {
    title: "Ma veille",
    html: html`
    <header class="page-head home-head">
      <div>
        <p class="eyebrow">${new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1>Ma veille présidentielle</h1>
        <p class="lede">${model.news.length} articles sourcés, ${model.polls.length} hypothèses de sondage et ${model.candidates.filter((c) => c.status !== "retiré").length} personnalités suivies.${newSince ? html` <strong>${plural(newSince, "nouvel article", "nouveaux articles")} depuis votre dernière visite.</strong>` : ""}</p>
      </div>
      ${personalizationCard(prof)}
    </header>

    ${showOnboarding ? onboarding(model, latest) : ""}

    <div class="home-grid">
      <section class="home-main" aria-labelledby="h-feed">
        ${sectionHead(personalized ? "À la une pour vous" : "À la une", { sub: personalized ? "Classé selon vos sujets, vos personnalités suivies et la fraîcheur de l’information." : "Les articles les plus récents. Répondez à quelques questions pour un fil adapté.", link: "#/actualite", linkLabel: "Tout le fil" })}
        <div class="feed">
          ${feed.slice(0, 1).map((f) => newsCard(model, f.item, { reasons: personalized ? f.reasons : null, lead: true }))}
          <div class="feed-grid">${feed.slice(1).map((f) => newsCard(model, f.item, { reasons: personalized ? f.reasons : null }))}</div>
        </div>
      </section>

      <aside class="home-side">
        ${resultsTeaser(prof)}
        ${foyerTeaser(model, prof)}
        <section class="card" aria-labelledby="h-people">
          ${sectionHead(prof.followed.length ? "Mes personnalités" : "Personnalités à suivre", { link: "#/candidats", linkLabel: "Toutes" })}
          <ul class="people-list">${focus.map((c) => personRow(model, c, latest, prof))}</ul>
        </section>
        ${pollsTeaser(model, latest, prof)}
        ${agendaTeaser(model)}
      </aside>
    </div>`,
  };
}

function personalizationCard(prof) {
  const pctDone = Math.round((prof.answered / prof.total) * 100);
  return html`<div class="card perso-card">
    <div class="perso-top"><span class="perso-label">${strengthLabel(prof.strength)}</span>${meter(prof.strength * 100, { label: "Niveau de personnalisation" })}</div>
    <p class="muted small">${prof.answered ? html`${prof.answered} sujets sur ${prof.total} renseignés (${pctDone} %)` : "Aucune réponse pour l’instant"} · ${plural(prof.priorities.length, "sujet prioritaire", "sujets prioritaires")} · ${plural(prof.followed.length, "personnalité suivie", "personnalités suivies")}</p>
    <a class="btn ${prof.answered ? "btn-ghost" : ""}" href="#/questionnaire">${prof.answered ? (prof.answered < prof.total ? "Continuer le questionnaire" : "Revoir mes réponses") : "Commencer le questionnaire"} ${raw(icon("arrow"))}</a>
  </div>`;
}

function onboarding(model, latest) {
  const popular = ["retraites", "salaires", "immigration", "sante", "securite", "climat", "logement", "dette", "ecole", "ue", "defense", "nucleaire"].filter((t) => model.topics.has(t));
  const top = [...latest.entries()].sort((a, b) => b[1].score - a[1].score).slice(0, 8).map(([id]) => model.byId.get(id)).filter(Boolean);
  return html`<section class="card onboarding" aria-labelledby="h-onb">
    <h2 id="h-onb">Adaptez votre veille en 30 secondes</h2>
    <p class="muted">Choisissez les sujets qui comptent pour vous et les personnalités à suivre. Le fil, les sondages et les fiches s’ajustent aussitôt. Tout reste sur cet appareil.</p>
    <div class="onb-cols">
      <div><h3>Mes sujets prioritaires</h3><div class="chips wrap">${popular.map((t) => priorityChip(model, t))}</div><a class="small link-more" href="#/questionnaire">Voir les 40 sujets ${raw(icon("arrow"))}</a></div>
      <div><h3>Personnalités à suivre</h3><div class="chips wrap">${top.map((c) => html`<button type="button" class="chip chip-toggle ${store.isFollowed(c.id) ? "on" : ""}" data-action="follow" data-id="${c.id}" aria-pressed="${store.isFollowed(c.id)}">${avatar(c, "xs")}<span>${c.name}</span></button>`)}</div><a class="small link-more" href="#/candidats">Toutes les personnalités ${raw(icon("arrow"))}</a></div>
    </div>
  </section>`;
}

export function priorityChip(model, t) {
  const on = store.isPriority(t);
  return html`<button type="button" class="chip chip-toggle ${on ? "on" : ""}" data-action="priority" data-id="${t}" aria-pressed="${on}">${on ? raw(icon("check")) : ""}<span>${model.topics.get(t).title}</span></button>`;
}

function personRow(model, c, latest, prof) {
  const poll = latest.get(c.id);
  const match = prof.ranking.ready ? prof.ranking.byId.get(c.id) : null;
  return html`<li class="person-row">
    <a href="#/candidat/${c.id}" class="person-main">${avatar(c, "md")}<span><strong>${c.name}</strong><small>${c.party || c.family || ""}</small></span></a>
    <span class="person-stats">
      ${poll ? html`<span title="Dernier sondage ${poll.institute}, ${fmtDate(poll.date)}"><b>${poll.min === poll.max ? pct(poll.score, poll.score % 1 ? 1 : 0) : `${String(poll.min).replace(".", ",")}–${pct(poll.max, poll.max % 1 ? 1 : 0)}`}</b><small>sondage</small></span>` : ""}
      ${match && match.score !== null ? html`<span><b>${match.score} %</b><small>accord</small></span>` : ""}
    </span>
    ${followButton(c, { compact: true })}
  </li>`;
}

function foyerTeaser(model, prof) {
  if (!model.foyer) return "";
  const f = prof.foyer;
  if (!f.filled) {
    return html`<section class="card foyer-teaser"><h3>Et pour mon foyer ?</h3><p class="small muted">Estimez l’effet des mesures chiffrées des programmes sur votre budget. Votre veille mettra en avant ce qui touche votre foyer.</p><a class="btn btn-ghost" href="#/foyer">Décrire mon foyer ${raw(icon("arrow"))}</a></section>`;
  }
  const b = f.sim.b;
  return html`<section class="card">
    ${sectionHead("Mon foyer", { link: "#/foyer/programmes", linkLabel: "Effet des programmes" })}
    <div class="stats3 compact"><div><small>Impôt estimé</small><b>${eur(b.ir)}</b><span>par an</span></div><div><small>Allocations</small><b>${eur(b.af / 12)}</b><span>par mois</span></div>${f.sim.pos ? html`<div><small>Niveau de vie</small><b>${f.sim.pos.pct} %</b><span>vivent avec moins</span></div>` : ""}</div>
    ${f.effects.length ? html`<p class="small muted" style="margin:10px 0 6px">Mesures chiffrées qui changeraient le plus votre budget :</p><ul class="effects">${f.effects.slice(0, 3).map((e) => html`<li><a href="#/candidat/${e.id}">${avatar(model.byId.get(e.id), "xs")}<span>${e.name}</span></a><b class="${e.mid >= 0 ? "pos" : "neg"}">${e.lo !== e.hi ? "≈ " : e.upTo ? "≤ " : ""}${eur(e.mid, true)}/an</b></li>`)}</ul>` : ""}
  </section>`;
}

function resultsTeaser(prof) {
  if (!prof.ranking.ready) return "";
  const top = prof.ranking.ranked.slice(0, 3);
  return html`<section class="card">
    ${sectionHead("Proches de vos réponses", { link: "#/resultats", linkLabel: "Top 5 et détail" })}
    <ol class="mini-rank">${top.map((r, i) => html`<li><span class="rank">${i + 1}</span>${avatar(r.candidate, "sm")}<a href="#/candidat/${r.candidate.id}">${r.candidate.name}</a><b>${r.score} %</b></li>`)}</ol>
    <p class="small muted">Accord calculé sur vos ${prof.ranking.answered} réponses comparables et les positions sourcées. Ce n’est pas une consigne de vote.</p>
  </section>`;
}

function pollsTeaser(model, latest, prof) {
  const poll = model.polls[0];
  if (!poll) return "";
  const rows = [...poll.results].filter((r) => typeof r.score === "number").sort((a, b) => b.score - a.score).slice(0, 6);
  const max = Math.max(...rows.map((r) => r.score), 1);
  const mine = new Set([...prof.followed, ...prof.closest]);
  return html`<section class="card">
    ${sectionHead("Dernier sondage", { sub: `${poll.institute} · publié le ${fmtDate(poll.date)}`, link: "#/sondages", linkLabel: "Tous" })}
    <ul class="bars">${rows.map((r) => {
      const c = model.byId.get(r.candidate_id);
      return html`<li class="${mine.has(r.candidate_id) ? "mine" : ""}"><span class="bar-label">${c ? c.name : r.candidate_name}</span><span class="bar-track"><span style="width:${(r.score / max) * 100}%"></span></span><b>${r.score_label || pct(r.score)}</b></li>`;
    })}</ul>
    <p class="small muted">Hypothèse : ${poll.hypothesis_label || "—"}. Un sondage n’est pas une prévision.</p>
  </section>`;
}

function agendaTeaser(model) {
  const events = (model.calendar?.events || []).filter((e) => daysUntil(e.date) >= 0).slice(0, 3);
  if (!events.length) return "";
  return html`<section class="card">
    ${sectionHead("Prochaines dates", { link: "#/agenda", linkLabel: "Agenda" })}
    <ul class="dates">${events.map((e) => html`<li><span class="date-box"><b>${new Date(e.date).getDate()}</b><small>${new Date(e.date).toLocaleDateString("fr-FR", { month: "short" })}</small></span><span><strong>${e.title}</strong><small>${e.precision ? e.precision + " · " : ""}dans ${daysUntil(e.date)} jours</small></span></li>`)}</ul>
  </section>`;
}
