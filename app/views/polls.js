// « Sondages » : panorama du premier tour (points d'enquête, sans moyenne), évolution par personnalité,
// duels de second tour et liste des enquêtes avec leurs notices.
import { html, raw, fmtDate, pct, daysAgo, num, avatar, safeUrl } from "../util.js";
import { icon } from "../icons.js";
import { profile } from "../personalize.js";
import { sectionHead, followButton, tabs } from "../components.js";

const state = { window: 30, person: "", hyp: 0 };

const scoreText = (s) => pct(s, s % 1 ? 1 : 0);
// `polls` contient aussi des duels de second tour : leurs points ont leur propre couleur.
const isRound2 = (poll) => /second/i.test(poll.round || "");
const hypText = (poll) => {
  const label = poll.hypothesis_label || "";
  return isRound2(poll) && !/second tour/i.test(label) ? `Second tour — ${label}` : label;
};

export function view(model) {
  const prof = profile(model);
  const mine = new Set([...prof.followed, ...prof.closest]);
  const recent = model.polls.filter((p) => daysAgo(p.date) <= state.window);
  const rows = panoramaRows(model, recent.length ? recent : model.polls.slice(0, 10));
  const hasRound2 = rows.some((r) => r.points.some((p) => isRound2(p.poll)));
  const axisMax = Math.max(10, Math.ceil(Math.max(...rows.flatMap((r) => r.points.map((p) => p.score)), 0) / 10) * 10);
  if (!state.person) state.person = prof.followed.find((id) => rows.some((r) => r.c.id === id)) || rows[0]?.c.id || "";
  const latestDate = model.polls[0]?.date;
  const pm = model.pollingMethodology || {};
  const duelsHtml = String(duelsSection(model, mine) || "").trim() ? duelsSection(model, mine) : "";

  return {
    title: "Sondages",
    html: html`
    <header class="page-head">
      <div><p class="eyebrow">Intentions de vote</p><h1>Sondages</h1>
      <p class="lede">Les intentions de vote publiées, telles quelles, avec leur notice et sans moyenne. Dernière publication : ${fmtDate(latestDate, { long: true })}. <a href="#/methode#sondages">Notre méthode</a></p></div>
    </header>

    ${tabs("polls", [
      { key: "last", label: "Dernière enquête", content: latestSection(model, mine) },
      { key: "pano", label: "Panorama", content: html`<section class="card chart-card" aria-labelledby="h-pano">
      <div class="section-head"><div><h2 id="h-pano">Premier tour : panorama</h2><p class="muted">Chaque point est le score d’une personnalité dans une hypothèse de sondage. Le trait relie le plus bas et le plus haut score${hasRound2 ? " de premier tour" : ""} relevés sur la période.</p></div>
        <div class="seg" role="group" aria-label="Période">${[14, 30, 60].map((d) => html`<button type="button" data-win="${d}" class="${state.window === d ? "on" : ""}">${d} j</button>`)}</div></div>
      <div class="legend"><span><i class="lg-dot latest"></i>${hasRound2 ? "Premier tour, enquête" : "Enquête"} la plus récente</span><span><i class="lg-dot"></i>${hasRound2 ? "Premier tour, enquêtes" : "Enquêtes"} précédentes</span>${hasRound2 ? html`<span><i class="lg-dot round2"></i>Second tour</span>` : ""}${mine.size ? html`<span><i class="lg-row"></i>Vos personnalités</span>` : ""}</div>
      <div class="strip-chart" role="table" aria-label="Scores par personnalité">
        <div class="strip-axis" aria-hidden="true"><span></span><div class="strip-ticks">${ticks(axisMax).map((t) => html`<span style="left:${(t / axisMax) * 100}%">${t} %</span>`)}</div><span></span></div>
        ${rows.map((r) => html`<div class="strip-row ${mine.has(r.c.id) ? "mine" : ""}" role="row">
          <span class="strip-label" role="rowheader"><a href="#/candidat/${r.c.id}">${avatar(r.c, "xs")}<span>${r.c.name}</span></a></span>
          <div class="strip-track" role="cell">
            ${ticks(axisMax).map((t) => html`<i class="grid" style="left:${(t / axisMax) * 100}%"></i>`)}
            ${r.max > r.min ? html`<span class="range" style="left:${(r.min / axisMax) * 100}%;width:${((r.max - r.min) / axisMax) * 100}%"></span>` : ""}
            ${r.points.map((p) => html`<button type="button" class="dot ${isRound2(p.poll) ? "round2" : p.latest ? "latest" : ""}" style="left:${(p.score / axisMax) * 100}%" data-tip="${r.c.name} : ${scoreText(p.score)}\n${p.poll.institute} · ${fmtDate(p.poll.date)}\n${hypText(p.poll)}" aria-label="${r.c.name}, ${scoreText(p.score)}, ${p.poll.institute}, ${fmtDate(p.poll.date)}${isRound2(p.poll) ? ", second tour" : ""}"></button>`)}
          </div>
          <span class="strip-val" role="cell">${r.max < r.min ? "–" : r.min === r.max ? scoreText(r.max) : html`${String(r.min).replace(".", ",")}–${scoreText(r.max)}`}</span>
        </div>`)}
      </div>
      <p class="small muted">${pm.uncertainty || "Une différence de quelques points peut se situer dans la marge d’erreur."}</p>
    </section>` },
      { key: "evo", label: "Évolution", content: html`<section class="card chart-card" aria-labelledby="h-evo">
      <div class="section-head"><div><h2 id="h-evo">Évolution d’une personnalité</h2><p class="muted">Scores de premier tour dans toutes les hypothèses où elle figure, avec l’intervalle de confiance quand la notice le donne.</p></div>
        <select id="evoPerson" aria-label="Personnalité">${rows.map((r) => html`<option value="${r.c.id}" ${r.c.id === state.person ? "selected" : ""}>${r.c.name}</option>`)}</select></div>
      <div id="evoChart"></div>
    </section>` },
      duelsHtml && { key: "duels", label: "Second tour", content: duelsHtml },
      { key: "list", label: "Enquêtes", count: model.polls.length, content: html`<section class="card" aria-labelledby="h-list">
      ${sectionHead("Toutes les enquêtes", { sub: `${model.polls.length} hypothèses de premier tour. Ouvrez une ligne pour voir les résultats et la notice.` })}
      <div class="poll-list">${groupByWave(model.polls).map((w) => waveItem(model, w, mine))}</div>
    </section>` },
    ], { cls: "boxed" })}
    ${pm.chart_rule ? html`<details class="method-box"><summary>${raw(icon("info"))} Méthode : comment lire ces sondages</summary><p class="small">${pm.chart_rule}</p><p class="small">Un sondage teste souvent plusieurs <strong>hypothèses</strong>, c’est-à-dire plusieurs listes de candidats. Le score d’une personnalité change selon les concurrents testés : il ne faut pas comparer deux chiffres issus d’hypothèses différentes comme une évolution.</p></details>` : ""}`,
    mount(root) {
      root.querySelectorAll("[data-hyp]").forEach((b) => b.addEventListener("click", () => { state.hyp = Number(b.dataset.hyp); window.dispatchEvent(new Event("app:rerender")); }));
      root.querySelectorAll("[data-win]").forEach((b) => b.addEventListener("click", () => { state.window = Number(b.dataset.win); window.dispatchEvent(new Event("app:rerender")); }));
      const sel = root.querySelector("#evoPerson");
      const drawEvo = () => (root.querySelector("#evoChart").innerHTML = String(evolution(model, sel.value)));
      sel.addEventListener("change", () => { state.person = sel.value; drawEvo(); });
      drawEvo();
      bindTooltip(root);
    },
  };
}

function panoramaRows(model, polls) {
  const latestByInstitute = polls[0];
  const map = new Map();
  for (const poll of polls) {
    for (const r of poll.results) {
      const c = model.byId.get(r.candidate_id);
      if (!c || typeof r.score !== "number") continue;
      if (!map.has(c.id)) map.set(c.id, { c, points: [], min: Infinity, max: -Infinity, latestMax: null });
      const row = map.get(c.id);
      const latest = poll.date === latestByInstitute.date && poll.institute === latestByInstitute.institute;
      row.points.push({ score: r.score, poll, latest });
      if (isRound2(poll)) continue; // trait, fourchette et classement : premier tour seulement
      row.min = Math.min(row.min, r.score);
      row.max = Math.max(row.max, r.score);
      if (row.latestMax === null) row.latestMax = r.score; // polls triés du plus récent au plus ancien
      else if (latest) row.latestMax = Math.max(row.latestMax, r.score);
    }
  }
  return [...map.values()].filter((r) => r.max >= 1 || r.points.some((p) => isRound2(p.poll))).sort((a, b) => b.latestMax - a.latestMax || b.max - a.max);
}

function ticks(max) {
  const step = max > 30 ? 10 : 5;
  const out = [];
  for (let t = 0; t <= max; t += step) out.push(t);
  return out;
}

export function evolution(model, id) {
  const pts = [];
  for (const poll of model.polls) for (const r of poll.results) if (r.candidate_id === id && typeof r.score === "number") pts.push({ poll, ...r });
  if (!pts.length) return html`<p class="muted">Pas de score publié.</p>`;
  const dates = model.polls.map((p) => +new Date(p.date));
  const t0 = Math.min(...dates) - 86400000 * 2;
  const t1 = Math.max(...dates) + 86400000 * 2;
  const yMax = Math.max(10, Math.ceil(Math.max(...pts.map((p) => p.ci_high ?? p.score)) / 5) * 5 + 5);
  const x = (d) => ((+new Date(d) - t0) / (t1 - t0)) * 100;
  const y = (v) => 100 - (v / yMax) * 100;
  const yt = ticks(yMax).filter((t) => t <= yMax);
  const months = [];
  for (let d = new Date(t0); d <= t1; d.setDate(d.getDate() + 1)) if (d.getDate() === 1 || +d === t0) months.push(new Date(d));
  const weekTicks = [];
  for (let d = new Date(t0); d <= t1; d.setDate(d.getDate() + 7)) weekTicks.push(new Date(d));
  const c = model.byId.get(id);
  return html`${pts.some((p) => isRound2(p.poll)) ? html`<div class="legend"><span><i class="lg-dot latest"></i>Premier tour</span><span><i class="lg-dot round2"></i>Second tour</span></div>` : ""}<div class="evo">
    <div class="evo-plot" role="img" aria-label="Scores de ${c?.name} dans ${pts.length} hypothèses de sondage">
      ${yt.map((t) => html`<i class="hgrid" style="top:${y(t)}%"><span>${t} %</span></i>`)}
      ${pts.map((p) => html`${p.ci_low != null && p.ci_high != null ? html`<i class="whisker" style="left:${x(p.poll.date)}%;top:${y(p.ci_high)}%;height:${y(p.ci_low) - y(p.ci_high)}%"></i>` : ""}<button type="button" class="dot ${isRound2(p.poll) ? "round2" : ""}" style="left:${x(p.poll.date)}%;top:${y(p.score)}%" data-tip="${scoreText(p.score)}${p.ci_low != null ? ` (${p.ci_low}–${p.ci_high})` : ""}\n${p.poll.institute} · ${fmtDate(p.poll.date)}\n${hypText(p.poll)}" aria-label="${scoreText(p.score)}, ${p.poll.institute}, ${fmtDate(p.poll.date)}${isRound2(p.poll) ? ", second tour" : ""}"></button>`)}
    </div>
    <div class="evo-x" aria-hidden="true">${weekTicks.map((d) => html`<span style="left:${x(d.toISOString().slice(0, 10))}%">${d.getDate()} ${d.toLocaleDateString("fr-FR", { month: "short" })}</span>`)}</div>
  </div>
  <details class="table-view"><summary>Voir en tableau</summary><table><thead><tr><th>Publication</th><th>Institut</th><th>Hypothèse</th><th>Score</th></tr></thead><tbody>${pts.map((p) => html`<tr><td>${fmtDate(p.poll.date, { year: true })}</td><td>${p.poll.institute}</td><td>${hypText(p.poll)}</td><td>${scoreText(p.score)}</td></tr>`)}</tbody></table></details>`;
}

function duelsSection(model, mine) {
  if (!model.duels.length) return "";
  const latest = new Map();
  for (const d of model.duels) if (!latest.has(d.key)) latest.set(d.key, { last: d, history: [] });
  for (const d of model.duels) latest.get(d.key).history.push(d);
  const items = [...latest.values()].sort((a, b) => (mine.has(b.last.b.id) || mine.has(b.last.a.id)) - (mine.has(a.last.b.id) || mine.has(a.last.a.id)) || b.last.date.localeCompare(a.last.date));
  return html`<section class="card" aria-labelledby="h-duels">
    ${sectionHead("Second tour : duels testés", { sub: "Dernière enquête publiée pour chaque duel. Les hypothèses de second tour ne disent pas qui sera qualifié." })}
    <div class="duels">${items.map(({ last, history }) => {
      const nameA = model.byId.get(last.a.id)?.name || last.a.name;
      const nameB = model.byId.get(last.b.id)?.name || last.b.name;
      return html`<article class="duel">
        <div class="duel-names"><span>${nameA}</span><span>${nameB}</span></div>
        <div class="duel-bar" role="img" aria-label="${nameA} ${scoreText(last.a.score)}, ${nameB} ${scoreText(last.b.score)}"><span class="a" style="width:${last.a.score}%">${scoreText(last.a.score)}</span><span class="b" style="width:${last.b.score}%">${scoreText(last.b.score)}</span></div>
        <p class="small muted">${last.poll.institute} · ${fmtDate(last.date)}${history.length > 1 ? html` · ${history.length} enquêtes` : ""}</p>
      </article>`;
    })}</div>
  </section>`;
}

// La dernière enquête publiée, une hypothèse à la fois : la lecture la plus simple pour un non-spécialiste.
function latestSection(model, mine) {
  const wave = groupByWave(model.polls)[0];
  if (!wave) return html`<p class="muted pad">Aucune enquête publiée.</p>`;
  const p = wave[0];
  const h = wave[Math.min(state.hyp, wave.length - 1)];
  const notice = safeUrl(p.notice_url || p.source_url);
  const res = [...h.results].filter((r) => typeof r.score === "number").sort((a, b) => b.score - a.score);
  const max = Math.max(...res.map((r) => r.score), 10);
  return html`<section class="card chart-card" aria-labelledby="h-last">
    <div class="section-head"><div><h2 id="h-last">${p.institute}${p.sponsor ? html` <small class="muted">pour ${p.sponsor}</small>` : ""}</h2>
      <p class="muted">Publié le ${fmtDate(p.date, { long: true })} · terrain du ${fmtDate(p.fieldwork_start)} au ${fmtDate(p.fieldwork_end)}${p.sample_size ? ` · ${num(p.sample_size)} personnes` : ""}${notice ? html` · <a href="${notice}" target="_blank" rel="noopener">notice ${p.notice_number || ""} ${raw(icon("external"))}</a>` : ""}</p></div></div>
    ${wave.length > 1 ? html`<p class="small hyp-help">Cette enquête teste ${wave.length} hypothèses (listes de candidats différentes). Choisissez-en une :</p>
    <div class="hyp-pick" role="group" aria-label="Hypothèse">${wave.map((x, i) => html`<button type="button" class="chip chip-toggle ${x === h ? "on" : ""}" aria-pressed="${x === h}" data-hyp="${i}">${x.hypothesis_label || `Hypothèse ${i + 1}`}</button>`)}</div>` : ""}
    <ul class="bars last-bars">${res.map((r) => {
      const c = model.byId.get(r.candidate_id);
      const ci = r.ci_low != null && r.ci_high != null ? ` (entre ${String(r.ci_low).replace(".", ",")} et ${scoreText(r.ci_high)})` : "";
      return html`<li class="${mine.has(r.candidate_id) ? "mine" : ""}"><span class="bar-label">${c ? html`<a href="#/candidat/${c.id}">${c.name}</a>` : r.candidate_name}</span><span class="bar-track" aria-hidden="true"><span style="width:${(r.score / max) * 100}%"></span></span><b title="${ci ? "Intervalle de confiance" + ci : ""}">${r.score_label || scoreText(r.score)}</b></li>`;
    })}</ul>
    <p class="small muted">${model.pollingMethodology?.uncertainty || "Une différence de quelques points peut se situer dans la marge d’erreur."}</p>
  </section>`;
}

function groupByWave(polls) {
  const waves = new Map();
  for (const p of polls) {
    const k = (p.notice_number || p.institute) + "|" + p.date;
    if (!waves.has(k)) waves.set(k, []);
    waves.get(k).push(p);
  }
  return [...waves.values()];
}

function waveItem(model, polls, mine) {
  const p = polls[0];
  const notice = safeUrl(p.notice_url || p.source_url);
  return html`<details class="poll-wave">
    <summary><span class="pw-date">${fmtDate(p.date)}</span><span class="pw-main"><strong>${p.institute}</strong><small>${p.sponsor ? "pour " + p.sponsor : ""}</small></span><span class="pw-meta">${polls.length > 1 ? `${polls.length} hypothèses` : "1 hypothèse"}${p.sample_size ? ` · ${num(p.sample_size)} pers.` : ""}</span></summary>
    <div class="pw-body">
      <p class="small muted">Terrain du ${fmtDate(p.fieldwork_start)} au ${fmtDate(p.fieldwork_end)}${p.mode ? " · " + p.mode : ""}${p.effective_sample_size ? ` · base utile ${num(p.effective_sample_size)}` : ""}${notice ? html` · <a href="${notice}" target="_blank" rel="noopener">notice ${p.notice_number || ""} ${raw(icon("external"))}</a>` : ""}</p>
      ${polls.map((h) => html`<div class="hyp"><h4>${h.hypothesis_label || "Hypothèse"}</h4><ul class="bars compact">${[...h.results].filter((r) => typeof r.score === "number").sort((a, b) => b.score - a.score).map((r) => html`<li class="${mine.has(r.candidate_id) ? "mine" : ""}"><span class="bar-label">${model.byId.get(r.candidate_id)?.name || r.candidate_name}</span><span class="bar-track"><span style="width:${Math.min(100, r.score * 2.5)}%"></span></span><b>${r.score_label || scoreText(r.score)}</b></li>`)}</ul></div>`)}
    </div>
  </details>`;
}

export function bindTooltip(root) {
  let tip = document.getElementById("tooltip");
  if (!tip) {
    tip = document.createElement("div");
    tip.id = "tooltip";
    tip.setAttribute("aria-hidden", "true"); // doublon visuel : le texte est déjà dans l'aria-label du point
    document.body.appendChild(tip);
  }
  const show = (el) => {
    tip.textContent = el.dataset.tip;
    tip.classList.add("on");
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth;
    const left = Math.min(window.innerWidth - tw - 8, Math.max(8, r.left + r.width / 2 - tw / 2));
    tip.style.left = left + "px";
    tip.style.top = Math.max(8, r.top - tip.offsetHeight - 10) + "px";
  };
  const hide = () => tip.classList.remove("on");
  root.addEventListener("pointerover", (e) => { const el = e.target.closest("[data-tip]"); if (el) show(el); });
  root.addEventListener("pointerout", (e) => { if (e.target.closest("[data-tip]")) hide(); });
  root.addEventListener("focusin", (e) => { const el = e.target.closest("[data-tip]"); if (el) show(el); });
  root.addEventListener("focusout", hide);
  window.addEventListener("scroll", hide, { passive: true });
}
