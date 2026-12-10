// « Ma veille » : tableau de bord personnalisé. Pas de badges ni de séries : seulement de l'information utile.
import { html, raw, avatar, fmtDate, relDate, pct, daysUntil, daysAgo, plural, safeUrl } from "../util.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import { profile, personalizedNews, focusCandidates, latestPollScores, strengthLabel } from "../personalize.js";
import { followButton, meter, newsRow, newsVisual, newsTitle, pager, pageOf, storyCard, reasonText, candidateLink, tabs, historyLine } from "../components.js";
import { eur } from "../foyer.js";

export function view(model) {
  const prof = profile(model);
  const latest = latestPollScores(model);
  const personalized = prof.strength > 0;
  const showOnboarding = prof.answered === 0 && prof.priorities.length + prof.followed.length < 4;
  const firstVisit = prof.answered === 0 && prof.followed.length === 0;
  // Le journal : la « une » et trois articles, choisis dans le fil personnalisé (ou le plus récent),
  // en privilégiant un article illustré pour l'ouverture.
  const pool = personalized ? personalizedNews(model, prof, { limit: 40 }) : model.news.slice(0, 40).map((item) => ({ item, reasons: [] }));
  const fresh = pool.filter((x) => daysAgo(x.item.date) <= 10);
  const ranked = fresh.length >= 4 ? fresh : pool;
  const hasPic = (x) => x.item.image_url || x.item.video;
  const lead = ranked.slice(0, 5).find(hasPic) || ranked[0];
  const rest = ranked.filter((x) => x !== lead);
  const side = [...rest.slice(0, 7).filter(hasPic), ...rest.slice(0, 7).filter((x) => !hasPic(x))].slice(0, 5);
  const shown = new Set([lead, ...side].filter(Boolean).map((x) => x.item.id));
  const forYou = pool.filter((x) => !shown.has(x.item.id)).slice(0, 15);
  const recent = model.news.filter((n) => !shown.has(n.id)).slice(0, 15);
  const saved = new Set(store.savedNews());
  const savedItems = model.news.filter((n) => saved.has(n.id));
  const videos = model.news.filter((n) => (n.video || n.video_page) && !shown.has(n.id)).slice(0, 8);
  const edition = editionLine(model, prof);

  return {
    title: "Ma veille",
    html: html`
    <header class="dash-head journal-head">
      <div>
        <p class="eyebrow">${raw(icon("paper"))} ${new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })} · ${personalized ? "édition personnalisée" : "édition du jour"}${nextDate(model)}</p>
        <h1>${greeting()}</h1>
        <p class="dash-sub">${edition}</p>
      </div>
    </header>

    ${firstVisit ? startCard(model, prof) : whatsNew(model, prof)}

    <div class="kpis">
      ${firstVisit ? "" : kpiPerso(prof)}
      ${kpiPoll(model, prof)}
      ${kpiFoyer(model, prof)}
    </div>

    ${peopleStrip(model, prof, latest, shown)}

    ${lead ? html`<section class="journal card" aria-label="À la une de votre veille">
      ${leadStory(model, lead)}
      <div class="j-side">${side.map((x) => sideStory(model, x))}</div>
    </section>` : ""}

    ${videosBlock(model, videos)}


    ${showOnboarding && !firstVisit ? onboarding(model, latest) : ""}

    <div class="dash-grid">
      <section class="card panel-feed" aria-label="Fil d’actualité">
        ${tabs("home-feed", [
          personalized && { key: "pour", label: "Suite pour vous", content: paged("feed-pour", forYou, 5, (f) => newsRow(model, f.item, { reasons: f.reasons })) },
          { key: "recent", label: "Récent", content: paged("feed-recent", recent, 5, (n) => newsRow(model, n)) },
          { key: "gardes", label: "Gardés", count: savedItems.length, content: savedItems.length ? html`<div class="nlist">${savedItems.map((n) => newsRow(model, n))}</div>` : html`<p class="muted small pad">Touchez un article puis « Garder » pour le retrouver ici.</p>` },
        ])}
        <a class="panel-foot" href="#/actualite">Tout le fil, avec filtres ${raw(icon("arrow"))}</a>
      </section>

      <section class="card panel-side" aria-label="Mes repères">
        ${/* Deux blocs empilés plutôt que des onglets : la colonne a la même hauteur que le fil, sans vide. */ ""}
        ${prof.ranking.ready ? html`<h2 class="side-h">Proches de vos idées</h2>${resultsTeaser(prof)}` : model.foyer ? html`<h2 class="side-h">Mon foyer</h2>${foyerTeaser(model, prof)}` : ""}
        <h2 class="side-h">Dernier sondage</h2>${pollsTeaser(model, latest, prof)}
      </section>
    </div>`,
  };
}

// Premier passage : un seul appel à l'action, puis deux étapes facultatives.
function startCard(model, prof) {
  const foyerDone = prof.foyer?.filled;
  return html`<section class="card start" aria-labelledby="h-start">
    <div class="start-main">
      <p class="eyebrow">Pour commencer</p>
      <h2 id="h-start">Composez votre tableau de bord de la présidentielle</h2>
      <p class="muted">Répondez à quelques questions : votre veille, vos résultats et les comparaisons s’ajustent à vos idées. Aucun compte, rien ne quitte cet appareil, aucune consigne de vote.</p>
      <div class="btn-row"><a class="btn" href="#/questionnaire/express">Commencer : 12 questions · 3 min ${raw(icon("arrow"))}</a><a class="btn btn-ghost" href="#/questionnaire">Les 40 sujets</a></div>
    </div>
    <ol class="start-steps">
      <li class="${prof.answered ? "done" : ""}"><span>1</span><div><strong>Le questionnaire</strong><small>pour savoir qui est proche de vos idées</small></div></li>
      <li class="${prof.followed.length ? "done" : ""}"><a href="#/candidats"><span>2</span><div><strong>Suivre des personnalités</strong><small>leur actualité remonte en tête</small></div></a></li>
      ${model.foyer ? html`<li class="${foyerDone ? "done" : ""}"><a href="#/foyer"><span>3</span><div><strong>Décrire votre foyer</strong><small>l’effet des programmes sur votre budget</small></div></a></li>` : ""}
    </ol>
  </section>`;
}

function kpiPerso(prof) {
  return html`<a class="kpi" href="#/questionnaire">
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
  return html`<a class="kpi" href="#/sondages">
    <span class="kpi-label">Dernier sondage · ${poll.institute}</span>
    <ol class="kpi-list">${top.map((r) => html`<li><span>${model.byId.get(r.candidate_id)?.name || r.candidate_name}</span><b>${r.score_label || pct(r.score)}</b></li>`)}</ol>
    <span class="kpi-foot">publié ${fmtDate(poll.date)}</span>
  </a>`;
}

function kpiFoyer(model, prof) {
  if (!model.foyer) return "";
  const f = prof.foyer;
  if (!f.filled) return html`<a class="kpi kpi-cta" href="#/foyer"><span class="kpi-label">Mon foyer</span><span class="kpi-text">Estimez l’effet des programmes sur votre budget</span><span class="kpi-foot">Décrire mon foyer ${raw(icon("arrow"))}</span></a>`;
  const e = f.effects[0];
  return html`<a class="kpi" href="#/foyer/programmes">
    <span class="kpi-label">Mon foyer</span>
    <span class="kpi-value">${eur(f.sim.b.ir)}<small> d’impôt/an</small></span>
    <span class="kpi-foot">${e ? html`Plus fort effet : ${e.name.split(" ").slice(-1)[0]} ${eur(e.mid, true)}/an` : f.sim.pos ? `${f.sim.pos.pct} % vivent avec moins` : ""}</span>
  </a>`;
}

// « Depuis votre dernière visite » : nouveaux articles, sondages et changements chez vos personnalités.
function whatsNew(model, prof) {
  const since = store.lastVisit;
  if (!since) return "";
  const mine = new Set(prof.followed);
  const news = model.news.filter((n) => n.date > since);
  const newsMine = news.filter((n) => n.candidate_ids.some((id) => mine.has(id))).length;
  const polls = new Set(model.polls.filter((p) => p.date > since).map((p) => p.institute + p.date)).size + new Set(model.duels.filter((d) => d.date > since).map((d) => d.poll.institute + d.date)).size;
  const events = (model.history || []).filter((e) => e.date > since && !e.bulk);
  const evMine = events.filter((e) => mine.has(e.candidate_id));
  const shown = (evMine.length ? evMine : events).slice(0, 4);
  const when = fmtDate(since, { long: true });
  if (!news.length && !polls && !events.length) return html`<p class="whatsnew-none small muted">${raw(icon("check"))} Rien de nouveau depuis votre dernière visite (${when}).</p>`;
  return html`<section class="card whatsnew" aria-labelledby="h-new">
    <div class="wn-head">
      <h2 id="h-new">Depuis votre visite du ${when}</h2>
      <div class="wn-stats">
        <a href="#/actualite"><b>${news.length}</b><span>${news.length > 1 ? "articles" : "article"}${newsMine ? html` <small>dont ${newsMine} sur vos personnalités</small>` : ""}</span></a>
        <a href="#/sondages"><b>${polls}</b><span>${polls > 1 ? "sondages" : "sondage"}</span></a>
        <span><b>${evMine.length || events.length}</b><span>${evMine.length ? "changements chez vos personnalités" : "changements de position ou de statut"}</span></span>
      </div>
    </div>
    ${shown.length ? html`<ul class="hist-list compact">${shown.map((e) => historyLine(model, e))}</ul>` : ""}
  </section>`;
}

// Prochaine date de l'agenda : une mention discrète dans l'en-tête, pas un bloc entier.
// Vidéos : toujours une rangée pleine. Avec une ou deux vidéos, la place restante montre les prochaines dates.
// Liste courte paginée (5 lignes) dans un panneau.
function paged(group, items, size, row) {
  const pg = pageOf(group, items.length, size);
  return html`<div class="nlist" data-paged="${group}">${items.slice(pg.start, pg.end).map(row)}</div>${pager(group, pg, { label: "Pages d’articles" })}`;
}

function videosBlock(model, videos) {
  const upcoming = (model.calendar?.events || []).filter((e) => daysUntil(e.date) >= 0).slice(0, 4);
  if (!videos.length) return "";
  const shown = videos.slice(0, videos.length >= 3 ? 4 : 2);
  const filler = shown.length < 3 && upcoming.length;
  const cols = filler ? 3 : shown.length;
  return html`<section class="j-videos" aria-labelledby="h-vid">
    <h2 id="h-vid" class="j-rail-title">${raw(icon("play"))} Vidéos de campagne${filler ? html` <span class="muted">et prochaines dates</span>` : ""}</h2>
    <div class="vgrid" style="--cols:${cols}">
      ${shown.map((n) => html`<article class="v-card">${newsVisual(model, n, { size: "md" })}<a class="v-title" href="${safeUrl(n.url)}" target="_blank" rel="noopener">${newsTitle(n)}</a><span class="v-meta">${n.source_title} · ${relDate(n.date)}</span></article>`)}
      ${filler ? html`<aside class="card v-agenda" style="--span:${3 - shown.length}" aria-label="Prochaines dates">
        <p class="eyebrow">${raw(icon("calendar"))} À venir</p>
        <ol class="v-dates">${upcoming.map((e) => { const n = daysUntil(e.date); return html`<li><span class="v-j">${n === 0 ? "Auj." : `J−${n}`}</span><span><strong>${e.title}</strong><small>${fmtDate(e.date, { long: true })}</small></span></li>`; })}</ol>
        <a class="link-more" href="#/agenda">Tout l’agenda ${raw(icon("arrow"))}</a>
      </aside>` : ""}
    </div>
  </section>`;
}

function nextDate(model) {
  const next = (model.calendar?.events || []).find((e) => daysUntil(e.date) >= 0);
  if (!next) return "";
  const n = daysUntil(next.date);
  return html` · <a class="next-date" href="#/agenda" title="${next.title}">${n === 0 ? "aujourd’hui" : `J−${n}`} : ${next.title}</a>`;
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

function greeting() {
  const h = new Date().getHours();
  return h >= 18 || h < 5 ? "Bonsoir, voici votre journal" : "Bonjour, voici votre journal";
}

// Phrase qui dit sur quoi l'édition est construite : c'est elle qui rend la page « à soi ».
function editionLine(model, prof) {
  const parts = [];
  if (prof.answered) parts.push(plural(prof.answered, "réponse au questionnaire", "réponses au questionnaire"));
  const names = prof.followed.map((id) => model.byId.get(id)?.name).filter(Boolean);
  if (names.length) parts.push(names.length <= 2 ? `votre suivi de ${names.join(" et ")}` : `${names.length} personnalités suivies`);
  const prio = prof.priorities.map((t) => model.topics.get(t)?.title).filter(Boolean);
  if (prio.length) parts.push(prio.length <= 2 ? `vos priorités (${prio.join(", ").toLowerCase()})` : `${prio.length} sujets prioritaires`);
  if (prof.foyer?.filled) parts.push("votre foyer");
  if (!parts.length) return "Les dernières informations de la campagne, avec la source de chaque article.";
  const last = parts.pop();
  return `Composée d’après ${parts.length ? parts.join(", ") + " et " : ""}${last}.`;
}

function storyActions(item, short = false) {
  const saved = store.isSaved(item.id);
  return html`<div class="j-actions">
    <a class="btn btn-sm" href="${safeUrl(item.url)}" target="_blank" rel="noopener">${short ? "Lire l’article" : `Lire sur ${item.source_title}`} ${raw(icon("external"))}</a>
    <button type="button" class="btn btn-sm btn-ghost ${saved ? "on" : ""}" data-action="save" data-id="${item.id}" aria-pressed="${saved}">${raw(icon("bookmark"))} ${saved ? "Gardé" : "Garder"}</button>
  </div>`;
}

function kicker(model, item) {
  return html`<p class="j-kicker"><span class="cat">${model.categories[item.category] || item.category}</span><span>${item.source_title}</span><span aria-hidden="true">·</span><time datetime="${item.date}">${relDate(item.date)}</time></p>`;
}

function leadStory(model, { item, reasons }) {
  return html`<article class="j-lead">
    ${newsVisual(model, item, { size: "lg" })}
    <div class="j-lead-body">
      ${kicker(model, item)}
      <h2 class="j-title"><a href="${safeUrl(item.url)}" target="_blank" rel="noopener">${newsTitle(item)}</a></h2>
      ${reasons?.length ? html`<p class="j-why">${raw(icon("spark"))}<span>Pour vous : ${reasonText(reasons)}</span></p>` : ""}
      <p class="j-summary">${item.summary}</p>
      ${item.candidate_ids.length ? html`<div class="chips">${item.candidate_ids.slice(0, 4).map((id) => candidateLink(model, id))}</div>` : ""}
      ${storyActions(item, true)}
    </div>
  </article>`;
}

function sideStory(model, { item, reasons }) {
  return html`<article class="j-item">
    <div class="j-item-body">
      ${kicker(model, item)}
      <h3 class="j-item-title"><a href="${safeUrl(item.url)}" target="_blank" rel="noopener">${newsTitle(item)}</a></h3>
      ${reasons?.length ? html`<p class="j-why">${raw(icon("spark"))}<span>${reasonText(reasons)}</span></p>` : ""}
    </div>
    ${newsVisual(model, item, { size: "sm", play: false })}
  </article>`;
}

export function priorityChip(model, t) {
  const on = store.isPriority(t);
  return html`<button type="button" class="chip chip-toggle ${on ? "on" : ""}" data-action="priority" data-id="${t}" aria-pressed="${on}">${on ? raw(icon("check")) : ""}<span>${model.topics.get(t).title}</span></button>`;
}

// « Mes personnalités » en bandeau : une carte par personnalité suivie (ou proposée), avec ses chiffres
// et la dernière actualité qui la cite.
function peopleStrip(model, prof, latest, shown = new Set()) {
  const followed = prof.followed.map((id) => model.byId.get(id)).filter(Boolean);
  // Une rangée pleine : autant de cartes que de colonnes ; les places libres reçoivent des suggestions,
  // au-delà, une pagination (pas de rangée à moitié vide).
  const wide = typeof innerWidth === "number" ? innerWidth : 1440;
  const slots = wide > 760 && wide < 1250 ? 3 : 4;
  let list = followed.length ? followed : focusCandidates(model, prof, 8);
  const sugg = new Set();
  if (followed.length && followed.length % slots) {
    const extra = focusCandidates(model, prof, 20).filter((c) => !prof.followed.includes(c.id)).slice(0, slots - (followed.length % slots));
    extra.forEach((c) => sugg.add(c.id));
    list = [...list, ...extra];
  }
  if (!list.length) return "";
  const pg = pageOf("pstrip", list.length, slots);
  const pageList = wide > 760 ? list.slice(pg.start, pg.end) : list;
  return html`<section class="pstrip" aria-labelledby="h-pstrip">
    <div class="pstrip-head">
      <h2 id="h-pstrip">${followed.length ? "Mes personnalités" : "Personnalités à suivre"}${followed.length ? html` <small>${followed.length}</small>` : ""}</h2>
      <span class="pstrip-links">${list.length >= 2 ? html`<a class="link-more" href="#/comparer/${list.slice(0, 3).map((c) => c.id).join(",")}">Comparer</a>` : ""}<a class="link-more" href="#/candidats">${followed.length ? "Gérer" : "Toutes"} ${raw(icon("arrow"))}</a></span>
    </div>
    <div class="pstrip-rail" data-paged="pstrip">${(() => { const used = new Set(shown); return pageList.map((c) => personCard(model, c, latest, prof, used, sugg.has(c.id))); })()}</div>
    ${wide > 760 ? pager("pstrip", pg, { label: "Pages de personnalités" }) : ""}
  </section>`;
}

function personCard(model, c, latest, prof, shown, suggestion = false) {
  const poll = latest.get(c.id);
  const match = prof.ranking.ready ? prof.ranking.byId.get(c.id) : null;
  const news = model.news.filter((n) => n.candidate_ids.includes(c.id));
  const week = news.filter((n) => daysAgo(n.date) <= 7).length;
  // Dernier article qui n'est pas déjà à la une : évite de voir le même titre plusieurs fois.
  const last = news.find((n) => !shown.has(n.id));
  if (last) shown.add(last.id); // la carte suivante choisira un autre article
  const pollText = poll ? (poll.min === poll.max ? pct(poll.score, poll.score % 1 ? 1 : 0) : `${String(poll.min).replace(".", ",")}–${pct(poll.max, poll.max % 1 ? 1 : 0)}`) : "—";
  return html`<article class="pcard ${suggestion ? "pcard-sugg" : ""}">${suggestion ? html`<span class="pcard-tag">Suggestion</span>` : ""}
    <a class="pcard-id" href="#/candidat/${c.id}">${avatar(c, "lg")}<span><strong>${c.name}</strong><small>${c.party || c.family || ""}</small></span></a>
    ${followButton(c, { compact: true })}
    <dl class="pcard-stats">
      <div><dt>Sondage</dt><dd>${pollText}</dd></div>
      <div><dt>Accord</dt><dd>${match && match.score !== null ? `${match.score} %` : "—"}</dd></div>
      <div><dt>Articles 7 j</dt><dd>${week}</dd></div>
    </dl>
    ${last ? html`<a class="pcard-news" href="${safeUrl(last.url)}" target="_blank" rel="noopener"><small>${relDate(last.date)} · ${last.source_title}</small><span>${newsTitle(last)}</span></a>` : html`<p class="pcard-news muted small">Aucun article récent.</p>`}
  </article>`;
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

