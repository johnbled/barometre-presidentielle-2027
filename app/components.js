// Composants d'interface réutilisés par plusieurs vues.
import { html, raw, avatar, fmtDate, relDate, safeUrl, esc } from "./util.js";
import { icon } from "./icons.js";
import { store } from "./store.js";

const eurSigned = (n) => { const v = Math.round(Number(n) || 0); return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toLocaleString("fr-FR") + " €"; };

export const STATUS = {
  déclaré: { label: "Candidature déclarée", cls: "st-declared" },
  pressenti: { label: "Pressenti·e", cls: "st-potential" },
  retiré: { label: "Retiré·e", cls: "st-withdrawn" },
};

export function statusBadge(c) {
  const s = STATUS[c.status] || { label: c.status_label || c.status || "Statut inconnu", cls: "" };
  return html`<span class="badge ${s.cls}">${s.label}</span>`;
}

export function followButton(c, { compact = false } = {}) {
  const on = store.isFollowed(c.id);
  return html`<button type="button" class="btn-follow ${on ? "on" : ""} ${compact ? "compact" : ""}" data-action="follow" data-id="${c.id}" aria-pressed="${on}" aria-label="${on ? "Suivi : ne plus suivre" : "Suivre"} ${c.name}">${raw(icon(on ? "check" : "star"))}<span>${on ? "Suivi" : "Suivre"}</span></button>`;
}

export function candidateLink(model, id) {
  const c = model.byId.get(id);
  if (!c) return "";
  return html`<a class="chip chip-person" href="#/candidat/${c.id}">${avatar(c, "xs")}<span>${c.name}</span></a>`;
}

export function topicChip(model, id, { emphasis = false } = {}) {
  const t = model.topics.get(id);
  if (!t) return "";
  return html`<a class="chip chip-topic ${emphasis ? "chip-em" : ""}" href="#/sujet/${t.id}">${t.title}</a>`;
}

export function reasonLine(reasons) {
  if (!reasons?.length) return "";
  const parts = reasons.slice(0, 2).map((r) => {
    if (r.kind === "topic") return `${r.label} ${r.priority ? "(sujet prioritaire)" : r.foyer ? "(concerne votre foyer)" : r.weight >= 0.8 ? "(important pour vous)" : "(sujet renseigné)"}`;
    if (r.kind === "followed") return `vous suivez ${r.label}`;
    if (r.kind === "foyer") return `les mesures de ${r.label} changeraient votre budget (${eurSigned(r.effect?.mid)}/an estimés)`;
    return `${r.label} est proche de vos réponses`;
  });
  return html`<p class="why">${raw(icon("spark"))}<span>Pour vous : ${parts.join(" · ")}</span></p>`;
}

export function newsCard(model, item, { reasons = null, compact = false, lead = false } = {}) {
  const url = safeUrl(item.url);
  const saved = store.isSaved(item.id);
  const cat = model.categories[item.category] || item.category;
  return html`<article class="news-card ${compact ? "compact" : ""} ${lead ? "lead" : ""}">
    <div class="news-top"><div class="news-meta"><span class="cat cat-${item.category}">${cat}</span><span>${item.source_title}</span><span aria-hidden="true">·</span><time datetime="${item.date}" title="${fmtDate(item.date, { long: true, year: true })}">${relDate(item.date)}</time></div>
      <div class="news-actions">
        <button type="button" class="icon-btn sm ${saved ? "on" : ""}" data-action="save" data-id="${item.id}" aria-pressed="${saved}" aria-label="${saved ? "Retirer de ma liste" : "Garder pour plus tard"}">${raw(icon("bookmark"))}</button>
        <a class="icon-btn sm" href="${url}" target="_blank" rel="noopener" aria-label="Lire l’article sur ${esc(item.source_title)}">${raw(icon("external"))}</a>
      </div></div>
    <h3 class="news-title"><a href="${url}" target="_blank" rel="noopener">${newsTitle(item)}</a></h3>
    ${compact ? "" : html`<p class="news-summary">${item.summary}</p>`}
    ${reasons ? reasonLine(reasons) : ""}
    ${item.candidate_ids.length || item.topic_ids.length ? html`<div class="news-foot chips">${item.candidate_ids.slice(0, compact ? 3 : 5).map((id) => candidateLink(model, id))}${compact ? "" : item.topic_ids.slice(0, 3).map((t) => topicChip(model, t))}</div>` : ""}
  </article>`;
}

export function sectionHead(title, { sub = "", link = "", linkLabel = "Tout voir" } = {}) {
  return html`<div class="section-head"><div><h2>${title}</h2>${sub ? html`<p class="muted">${sub}</p>` : ""}</div>${link ? html`<a class="link-more" href="${link}">${linkLabel} ${raw(icon("arrow"))}</a>` : ""}</div>`;
}

export function empty(text, action = "") {
  return html`<div class="empty"><p>${text}</p>${action}</div>`;
}

export function meter(value, { label = "", tone = "" } = {}) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return html`<span class="meter ${tone}" role="img" aria-label="${label || v + " %"}"><span style="width:${v}%"></span></span>`;
}

export function sourceLink(title, url, date) {
  const u = safeUrl(url);
  if (!u) return html`<span class="source">${title || "Source non précisée"}</span>`;
  return html`<a class="source" href="${u}" target="_blank" rel="noopener">${title || u}${date && /^\d{4}/.test(date) ? html` · ${fmtDate(date, { year: true })}` : ""}</a>`;
}

/** Sous-navigation « Mes choix » : questionnaire, foyer, résultats (utile surtout sur mobile). */
export function choicesNav(active) {
  const items = [["quiz", "#/questionnaire", "Questionnaire"], ["foyer", "#/foyer", "Mon foyer"], ["results", "#/resultats", "Mes résultats"]];
  return html`<nav class="choices-nav" aria-label="Mes choix">${items.map(([id, href, label]) => html`<a href="${href}" class="${id === active ? "on" : ""}" ${id === active ? raw('aria-current="page"') : ""}>${label}</a>`)}</nav>`;
}

/* ---------- Actualité en ligne compacte : le résumé s'ouvre au toucher ---------- */
export function newsRow(model, item, { reasons = null } = {}) {
  const url = safeUrl(item.url);
  const saved = store.isSaved(item.id);
  const cat = model.categories[item.category] || item.category;
  const people = item.candidate_ids.map((id) => model.byId.get(id)).filter(Boolean);
  const why = reasons?.length ? reasonText(reasons) : "";
  return html`<details class="nrow">
    <summary>
      <span class="nrow-main">
        <span class="nrow-meta"><span class="cat">${cat}</span><span>${item.source_title}</span><span aria-hidden="true">·</span><time datetime="${item.date}">${relDate(item.date)}</time></span>
        <span class="nrow-title">${newsTitle(item)}</span>
        ${why ? html`<span class="nrow-why">${raw(icon("spark"))}<span>${why}</span></span>` : ""}
      </span>
      ${item.image_url || item.video?.thumb ? html`<span class="nrow-thumb ${item.video ? "is-video" : ""}" aria-hidden="true"><img src="${item.image_sm || item.video.thumb_sm || item.video.thumb}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.remove()">${item.video ? raw(icon("play")) : ""}</span>` : people.length ? html`<span class="stack" aria-hidden="true">${people.slice(0, 3).map((c) => avatar(c, "xs"))}${people.length > 3 ? html`<span class="stack-more">+${people.length - 3}</span>` : ""}</span>` : ""}
    </summary>
    <div class="nrow-body">
      <p>${item.summary}</p>
      ${item.candidate_ids.length || item.topic_ids.length ? html`<div class="chips">${item.candidate_ids.slice(0, 6).map((id) => candidateLink(model, id))}${item.topic_ids.slice(0, 4).map((t) => topicChip(model, t))}</div>` : ""}
      <div class="nrow-actions">
        <a class="btn btn-sm" href="${url}" target="_blank" rel="noopener">Lire sur ${item.source_title} ${raw(icon("external"))}</a>
        <button type="button" class="btn btn-sm btn-ghost ${saved ? "on" : ""}" data-action="save" data-id="${item.id}" aria-pressed="${saved}">${raw(icon("bookmark"))} ${saved ? "Gardé" : "Garder"}</button>
      </div>
    </div>
  </details>`;
}

export function reasonText(reasons) {
  return reasons.slice(0, 2).map((r) => {
    if (r.kind === "topic") return `${r.label}${r.priority ? " (prioritaire)" : r.foyer ? " (votre foyer)" : ""}`;
    if (r.kind === "followed") return `vous suivez ${r.label}`;
    if (r.kind === "foyer") return `${r.label} : ${eurSigned(r.effect?.mid)}/an pour votre foyer`;
    return `${r.label}, proche de vos réponses`;
  }).join(" · ");
}

/* ---------- Pagination : des pages qui tiennent dans l'écran plutôt qu'une longue liste ---------- */
const pageMemory = new Map();
export function pageOf(group, total, size) {
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(0, pageMemory.get(group) || 0), pages - 1);
  return { page, pages, start: page * size, end: page * size + size };
}
export function setPage(group, page) {
  pageMemory.set(group, page);
}
/** Barre « ‹ 1 2 3 › » ; le clic est géré une fois pour tout le site (main.js). */
export function pager(group, { page, pages }, { label = "Pages" } = {}) {
  if (pages <= 1) return "";
  const nums = [];
  for (let i = 0; i < pages; i++) {
    if (pages <= 7 || i === 0 || i === pages - 1 || Math.abs(i - page) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }
  return html`<nav class="pager" aria-label="${label}">
    <button type="button" class="pg-btn" data-pg="${group}" data-p="${page - 1}" ${page === 0 ? "disabled" : ""} aria-label="Page précédente">${raw(icon("back"))}</button>
    ${nums.map((n) => (n === "…" ? html`<span class="pg-gap" aria-hidden="true">…</span>` : html`<button type="button" class="pg-num ${n === page ? "on" : ""}" data-pg="${group}" data-p="${n}" ${n === page ? raw('aria-current="page"') : ""} aria-label="Page ${n + 1}">${n + 1}</button>`))}
    <button type="button" class="pg-btn" data-pg="${group}" data-p="${page + 1}" ${page >= pages - 1 ? "disabled" : ""} aria-label="Page suivante">${raw(icon("arrow"))}</button>
  </nav>`;
}

/* ---------- Article en carte magazine : grande image, titre, source ---------- */
export function storyCard(model, item, { reasons = null, feature = false } = {}) {
  const url = safeUrl(item.url);
  const saved = store.isSaved(item.id);
  const cat = model.categories[item.category] || item.category;
  const why = reasons?.length ? reasonText(reasons) : "";
  return html`<article class="story ${feature ? "story-feature" : ""}">
    ${newsVisual(model, item, { size: feature ? "lg" : "md", play: feature })}
    <div class="story-body">
      <p class="story-kicker"><span class="cat">${cat}</span><span>${item.source_title}</span><span aria-hidden="true">·</span><time datetime="${item.date}" title="${fmtDate(item.date, { long: true, year: true })}">${relDate(item.date)}</time></p>
      <h3 class="story-title"><a href="${url}" target="_blank" rel="noopener">${newsTitle(item)}</a></h3>
      ${why ? html`<p class="story-why">${raw(icon("spark"))}<span>${why}</span></p>` : ""}
      ${item.summary ? html`<p class="story-summary">${item.summary}</p>` : ""}
      <div class="story-foot">
        ${item.candidate_ids.length ? html`<span class="stack" aria-hidden="true">${item.candidate_ids.slice(0, 3).map((id) => model.byId.get(id)).filter(Boolean).map((c) => avatar(c, "xs"))}</span>` : html`<span></span>`}
        <button type="button" class="icon-btn sm ${saved ? "on" : ""}" data-action="save" data-id="${item.id}" aria-pressed="${saved}" aria-label="${saved ? "Retirer de ma liste" : "Garder pour plus tard"} : ${item.title}">${raw(icon("bookmark"))}</button>
      </div>
    </div>
  </article>`;
}

/* ---------- Onglets : un seul panneau visible, le choix est gardé pendant la visite ---------- */
const tabMemory = new Map();
export function tabs(group, items, { initial = null, cls = "" } = {}) {
  const list = items.filter(Boolean);
  const active = list.some((t) => t.key === tabMemory.get(group)) ? tabMemory.get(group) : initial && list.some((t) => t.key === initial) ? initial : list[0]?.key;
  return html`<div class="tabset ${cls}" data-tabset="${group}">
    <div class="tablist" role="tablist">${list.map((t) => html`<button type="button" role="tab" id="tab-${group}-${t.key}" aria-controls="panel-${group}-${t.key}" aria-selected="${t.key === active}" tabindex="${t.key === active ? "0" : "-1"}" class="${t.key === active ? "on" : ""}" data-tab="${t.key}">${t.label}${t.count !== undefined ? html` <small>${t.count}</small>` : ""}</button>`)}</div>
    ${list.map((t) => html`<div class="tabpanel" role="tabpanel" id="panel-${group}-${t.key}" aria-labelledby="tab-${group}-${t.key}" data-panel="${t.key}" ${t.key === active ? "" : "hidden"}>${t.content}</div>`)}
  </div>`;
}
export function rememberTab(group, key) {
  tabMemory.set(group, key);
}

// Visuel d'un article : photo de la source, vignette vidéo (lecteur chargé seulement au clic),
// ou, à défaut, une composition avec les portraits des personnalités citées.
/** Titre d'article, avec la mention « EN » et la langue déclarée pour les lecteurs d'écran s'il est en anglais. */
export function newsTitle(item) {
  return item.lang === "en" ? html`<abbr class="lang-badge" title="Article en anglais">EN</abbr><span lang="en">${item.title}</span>` : html`${item.title}`;
}

export function newsVisual(model, item, { size = "md", play = true } = {}) {
  const people = item.candidate_ids.map((id) => model.byId.get(id)).filter(Boolean);
  const small = size === "sm" || size === "xs";
  const img = (small ? item.image_sm || item.video?.thumb_sm : "") || item.image_url || item.video?.thumb || "";
  const cat = model.categories[item.category] || item.category || "";
  const fallback = html`<span class="nv-fallback nv-${String(item.category || "campagne").replace(/[^a-z]/g, "")}"><span class="nv-faces">${people.slice(0, 3).map((c) => avatar(c, size === "lg" ? "xl" : "lg"))}</span><span class="nv-cat">${cat}</span></span>`;
  const credit = item.image_credit ? html`<small class="nv-credit">${item.image_credit}</small>` : "";
  if (item.video && play) {
    return html`<div class="nv nv-${size} is-video">
      ${img ? html`<img src="${img}" alt="${item.image_alt || ""}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}${img ? "" : fallback}
      <button type="button" class="nv-play" data-play="${item.video.embed}" data-title="${item.title}" aria-label="Vidéo · ${item.video.provider} : lire « ${item.title} »">${raw(icon("play"))}<span>Vidéo · ${item.video.provider}</span></button>
    </div>`;
  }
  return html`<div class="nv nv-${size} ${item.video || item.video_page ? "is-video" : ""}">
    ${fallback}${img ? html`<img src="${img}" alt="${item.image_alt || ""}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}
    ${item.video || item.video_page ? html`<span class="nv-badge">${raw(icon("play"))} Vidéo</span>` : ""}${credit}
  </div>`;
}

// Une ligne d'historique : changement de position, nouvelle position, statut ou programme.
export function historyLine(model, e, { withName = true } = {}) {
  const c = model.byId.get(e.candidate_id);
  const t = e.topic_id ? model.topics.get(e.topic_id) : null;
  const label = (v) => t?.choices.find((x) => x.value === v)?.label || "";
  const who = withName && c ? html`<a href="#/candidat/${c.id}">${c.name}</a> ` : "";
  let what;
  if (e.kind === "changement") what = html`${who}a changé de position sur <a href="#/sujet/${t.id}">${t.title}</a> : <span class="muted">${label(e.from)}</span> → <strong>${label(e.to)}</strong>`;
  else if (e.kind === "nouvelle-position") what = html`${who}${e.bulk ? "position recensée" : "nouvelle position"} sur <a href="#/sujet/${t.id}">${t.title}</a>${e.to !== null && e.to !== undefined ? html` : <strong>${label(e.to)}</strong>` : ""}`;
  else if (e.kind === "statut") what = html`${who}statut : <strong>${e.to}</strong>`;
  else if (e.kind === "programme") what = html`${who}publie un programme : <strong>${e.to}</strong>`;
  else return "";
  return html`<li class="hist hist-${e.kind}">
    <time datetime="${e.date}">${fmtDate(e.date)}</time>
    <div><p>${what}</p>${e.stance && e.kind !== "statut" ? html`<p class="small muted">« ${e.stance} »${e.source_url ? html` · ${sourceLink(e.source_title || "source", e.source_url, e.source_date)}` : ""}</p>` : e.source_url ? html`<p class="small">${sourceLink("Voir la source", e.source_url)}</p>` : ""}</div>
  </li>`;
}
