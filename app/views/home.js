// « Ma veille » : tableau de bord personnalisé. Pas de badges ni de séries : seulement de l'information utile.
import { html, raw, avatar, fmtDate, pct, daysUntil, plural } from "../util.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import { profile, personalizedNews, focusCandidates, latestPollScores, strengthLabel } from "../personalize.js";
import { sectionHead, followButton, meter, newsRow, tabs } from "../components.js";
import { eur } from "../foyer.js";

export function view(model) {
  const prof = profile(model);
  const latest = latestPollScores(model);
  const focus = focusCandidates(model, prof, 6);
  const newSince = store.lastVisit ? model.news.filter((n) => n.date > store.lastVisit).length : 0;
  const personalized = prof.strength > 0;
  const showOnboarding = prof.answered === 0 && prof.priorities.length + prof.followed.length < 4;
  const forYou = personalizedNews(model, prof, { limit: 8 });
  const recent = model.news.slice(0, 8);
  const saved = new Set(store.savedNews());
  const savedItems = model.news.filter((n) => saved.has(n.id));

  return {
    title: "Ma veille",
    html: html`
    <header class="dash-head">
      <div><p class="eyebrow">${new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</p><h1>Ma veille</h1></div>
      <p class="dash-sub muted small">${model.news.length} articles · ${model.polls.length} hypothèses de sondage${newSince ? html` · <strong class="new">${plural(newSince, "nouveau", "nouveaux")} depuis votre visite</strong>` : ""}</p>
    </header>

    <div class="kpis" role="list">
      ${kpiPerso(prof)}
      ${kpiPoll(model, prof)}
      ${kpiFoyer(model, prof)}
      ${kpiAgenda(model)}
    </div>

    ${showOnboarding ? onboarding(model, latest) : ""}

    <div class="dash-grid">
      <section class="card panel-feed" aria-label="Fil d’actualité">
        ${tabs("home-feed", [
          personalized && { key: "pour", label: "Pour vous", content: html`<div class="nlist">${forYou.map((f) => newsRow(model, f.item, { reasons: f.reasons }))}</div>` },
          { key: "recent", label: "Récent", content: html`<div class="nlist">${recent.map((n) => newsRow(model, n))}</div>` },
          { key: "gardes", label: "Gardés", count: savedItems.length, content: savedItems.length ? html`<div class="nlist">${savedItems.map((n) => newsRow(model, n))}</div>` : html`<p class="muted small pad">Touchez un article puis « Garder » pour le retrouver ici.</p>` },
        ])}
        <a class="panel-foot" href="#/actualite">Tout le fil, avec filtres ${raw(icon("arrow"))}</a>
      </section>

      <section class="card panel-side" aria-label="Mes repères">
        ${tabs("home-side", [
          { key: "people", label: prof.followed.length ? "Mes personnalités" : "À suivre", content: html`<ul class="people-list">${focus.map((c) => personRow(model, c, latest, prof))}</ul><a class="panel-foot" href="#/candidats">Toutes les personnalités ${raw(icon("arrow"))}</a>` },
          prof.ranking.ready && { key: "proches", label: "Proches de moi", content: resultsTeaser(prof) },
          model.foyer && { key: "foyer", label: "Mon foyer", content: foyerTeaser(model, prof) },
          { key: "sondage", label: "Sondage", content: pollsTeaser(model, latest, prof) },
        ])}
      </section>
    </div>`,
  };
}

function kpiPerso(prof) {
  return html`<a class="kpi" role="listitem" href="#/questionnaire">
    <span class="kpi-label">Personnalisation</span>
    <span class="kpi-value">${Math.round(prof.strength * 100)} %</span>
    ${meter(prof.strength * 100, { label: "Niveau de personnalisation" })}
    <span class="kpi-foot">${prof.answered}/${prof.total} sujets · ${prof.followed.length} suivi${prof.followed.length > 1 ? "s" : ""}</span>
  </a>`;
}

function kpiPoll(model, prof) {
  const poll = model.polls[0];
  if (!poll) return "";
  const top = [...poll.results].filter((r) => typeof r.score === "number").sort((a, b) => b.score - a.score).slice(0, 3);
  return html`<a class="kpi" role="listitem" href="#/sondages">
    <span class="kpi-label">Dernier sondage · ${poll.institute}</span>
    <ol class="kpi-list">${top.map((r) => html`<li><span>${model.byId.get(r.candidate_id)?.name || r.candidate_name}</span><b>${r.score_label || pct(r.score)}</b></li>`)}</ol>
    <span class="kpi-foot">publié ${fmtDate(poll.date)}</span>
  </a>`;
}

function kpiFoyer(model, prof) {
  if (!model.foyer) return "";
  const f = prof.foyer;
  if (!f.filled) return html`<a class="kpi kpi-cta" role="listitem" href="#/foyer"><span class="kpi-label">Mon foyer</span><span class="kpi-text">Estimez l’effet des programmes sur votre budget</span><span class="kpi-foot">Décrire mon foyer ${raw(icon("arrow"))}</span></a>`;
  const e = f.effects[0];
  return html`<a class="kpi" role="listitem" href="#/foyer/programmes">
    <span class="kpi-label">Mon foyer</span>
    <span class="kpi-value">${eur(f.sim.b.ir)}<small> d’impôt/an</small></span>
    <span class="kpi-foot">${e ? html`Plus fort effet : ${e.name.split(" ").slice(-1)[0]} ${eur(e.mid, true)}/an` : f.sim.pos ? `${f.sim.pos.pct} % vivent avec moins` : ""}</span>
  </a>`;
}

function kpiAgenda(model) {
  const next = (model.calendar?.events || []).find((e) => daysUntil(e.date) >= 0);
  if (!next) return "";
  return html`<a class="kpi" role="listitem" href="#/agenda">
    <span class="kpi-label">Prochaine date</span>
    <span class="kpi-value">J−${daysUntil(next.date)}</span>
    <span class="kpi-foot">${next.title}</span>
  </a>`;
}

function onboarding(model, latest) {
  const popular = ["retraites", "salaires", "immigration", "sante", "securite", "climat", "logement", "dette", "ecole", "ue", "defense", "nucleaire"].filter((t) => model.topics.has(t));
  const top = [...latest.entries()].sort((a, b) => b[1].score - a[1].score).slice(0, 8).map(([id]) => model.byId.get(id)).filter(Boolean);
  return html`<section class="card onboarding" aria-labelledby="h-onb">
    <h2 id="h-onb">Adaptez votre veille en 30 secondes</h2>
    <p class="muted small">Touchez des sujets et des personnalités : le fil s’ajuste aussitôt. Tout reste sur cet appareil.</p>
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
    return html`<div class="foyer-teaser"><p class="small muted">Estimez l’effet des mesures chiffrées des programmes sur votre budget. Votre veille mettra en avant ce qui touche votre foyer.</p><a class="btn btn-ghost" href="#/foyer">Décrire mon foyer ${raw(icon("arrow"))}</a></div>`;
  }
  const b = f.sim.b;
  return html`<div>
    <div class="stats3 compact"><div><small>Impôt estimé</small><b>${eur(b.ir)}</b><span>par an</span></div><div><small>Allocations</small><b>${eur(b.af / 12)}</b><span>par mois</span></div>${f.sim.pos ? html`<div><small>Niveau de vie</small><b>${f.sim.pos.pct} %</b><span>vivent avec moins</span></div>` : ""}</div>
    ${f.effects.length ? html`<p class="small muted" style="margin:10px 0 6px">Mesures chiffrées qui changeraient le plus votre budget :</p><ul class="effects">${f.effects.slice(0, 3).map((e) => html`<li><a href="#/candidat/${e.id}">${avatar(model.byId.get(e.id), "xs")}<span>${e.name}</span></a><b class="${e.mid >= 0 ? "pos" : "neg"}">${e.lo !== e.hi ? "≈ " : e.upTo ? "≤ " : ""}${eur(e.mid, true)}/an</b></li>`)}</ul>` : ""}
    <a class="panel-foot" href="#/foyer/programmes">Effet de tous les programmes ${raw(icon("arrow"))}</a>
  </div>`;
}

function resultsTeaser(prof) {
  if (!prof.ranking.ready) return "";
  const top = prof.ranking.ranked.slice(0, 5);
  return html`<div>
    <ol class="mini-rank">${top.map((r, i) => html`<li><span class="rank">${i + 1}</span>${avatar(r.candidate, "sm")}<a href="#/candidat/${r.candidate.id}">${r.candidate.name}</a><b>${r.score} %</b></li>`)}</ol>
    <p class="small muted">Accord sur vos ${prof.ranking.answered} réponses comparables. Ni prévision ni consigne de vote.</p>
    <a class="panel-foot" href="#/resultats">Détail des résultats ${raw(icon("arrow"))}</a>
  </div>`;
}

function pollsTeaser(model, latest, prof) {
  const poll = model.polls[0];
  if (!poll) return "";
  const rows = [...poll.results].filter((r) => typeof r.score === "number").sort((a, b) => b.score - a.score).slice(0, 6);
  const max = Math.max(...rows.map((r) => r.score), 1);
  const mine = new Set([...prof.followed, ...prof.closest]);
  return html`<div>
    <p class="small muted">${poll.institute} · publié le ${fmtDate(poll.date)}</p>
    <ul class="bars">${rows.map((r) => {
      const c = model.byId.get(r.candidate_id);
      return html`<li class="${mine.has(r.candidate_id) ? "mine" : ""}"><span class="bar-label">${c ? c.name : r.candidate_name}</span><span class="bar-track"><span style="width:${(r.score / max) * 100}%"></span></span><b>${r.score_label || pct(r.score)}</b></li>`;
    })}</ul>
    <p class="small muted">Hypothèse : ${poll.hypothesis_label || "—"}. Un sondage n’est pas une prévision.</p>
    <a class="panel-foot" href="#/sondages">Tous les sondages ${raw(icon("arrow"))}</a>
  </div>`;
}

