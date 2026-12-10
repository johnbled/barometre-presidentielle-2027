// « Sondages » : panorama du premier tour (points d'enquête, sans moyenne), évolution par personnalité,
// duels de second tour et liste des enquêtes avec leurs notices.
import { html, raw, fmtDate, pct, daysAgo, num, avatar, safeUrl } from "../util.js";
import { icon } from "../icons.js";
import { profile } from "../personalize.js";
import { sectionHead, followButton, tabs } from "../components.js";

const state = { window: 30, person: "" };

const scoreText = (s) => pct(s, s % 1 ? 1 : 0);

export function view(model) {
  const prof = profile(model);
  const mine = new Set([...prof.followed, ...prof.closest]);
  const recent = model.polls.filter((p) => daysAgo(p.date) <= state.window);
  const rows = panoramaRows(model, recent.length ? recent : model.polls.slice(0, 10));
  const axisMax = Math.max(10, Math.ceil(Math.max(...rows.map((r) => r.max), 0) / 10) * 10);
  if (!state.person) state.person = prof.followed.find((id) => rows.some((r) => r.c.id === id)) || rows[0]?.c.id || "";
  const latestDate = model.polls[0]?.date;
  const pm = model.pollingMethodology || {};
  const duelsHtml = String(duelsSection(model, mine) || "").trim() ? duelsSection(model, mine) : "";

  return {
    title: "Sondages",
    html: html`
    <header class="page-head">
      <div><p class="eyebrow">Intentions de vote</p><h1>Sondages</h1>
      <p class="lede">Chaque point est une enquête publiée, sans moyenne entre hypothèses différentes. Dernière publication : ${fmtDate(latestDate, { long: true })}.</p></div>
    </header>

    ${tabs("polls", [
      { key: "pano", label: "Premier tour", content: html`<section class="card chart-card" aria-labelledby="h-pano">
      <div class="section-head"><div><h2 id="h-pano">Premier tour : panorama</h2><p class="muted">Chaque point est le score d’une personnalité dans une hypothèse de sondage. Le trait relie le plus bas et le plus haut score relevés sur la période.</p></div>
        <div class="seg" role="group" aria-label="Période">${[14, 30, 60].map((d) => html`<button type="button" data-win="${d}" class="${state.window === d ? "on" : ""}">${d} j</button>`)}</div></div>
      <div class="legend"><span><i class="lg-dot latest"></i>Enquête la plus récente</span><span><i class="lg-dot"></i>Enquêtes précédentes</span>${mine.size ? html`<span><i class="lg-row"></i>Vos personnalités</span>` : ""}</div>
      <div class="strip-chart" role="table" aria-label="Scores par personnalité">
        <div class="strip-axis" aria-hidden="true"><span></span><div class="strip-ticks">${ticks(axisMax).map((t) => html`<span style="left:${(t / axisMax) * 100}%">${t} %</span>`)}</div><span></span></div>
        ${rows.map((r) => html`<div class="strip-row ${mine.has(r.c.id) ? "mine" : ""}" role="row">
          <span class="strip-label" role="rowheader"><a href="#/candidat/${r.c.id}">${avatar(r.c, "xs")}<span>${r.c.name}</span></a></span>
          <div class="strip-track" role="cell">
            ${ticks(axisMax).map((t) => html`<i class="grid" style="left:${(t / axisMax) * 100}%"></i>`)}
            <span class="range" style="left:${(r.min / axisMax) * 100}%;width:${((r.max - r.min) / axisMax) * 100}%"></span>
            ${r.points.map((p) => html`<button type="button" class="dot ${p.latest ? "latest" : ""}" style="left:${(p.score / axisMax) * 100}%" data-tip="${r.c.name} : ${scoreText(p.score)}\n${p.poll.institute} · ${fmtDate(p.poll.date)}\n${p.poll.hypothesis_label || ""}" aria-label="${r.c.name}, ${scoreText(p.score)}, ${p.poll.institute}, ${fmtDate(p.poll.date)}"></button>`)}
          </div>
          <span class="strip-val" role="cell">${r.min === r.max ? scoreText(r.max) : html`${String(r.min).replace(".", ",")}–${scoreText(r.max)}`}</span>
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
    ${pm.chart_rule ? html`<p class="small muted method">${raw(icon("info"))} ${pm.chart_rule}</p>` : ""}`,
    mount(root) {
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
      row.min = Math.min(row.min, r.score);
      row.max = Math.max(row.max, r.score);
      if (row.latestMax === null) row.latestMax = r.score; // polls triés du plus récent au plus ancien
      else if (latest) row.latestMax = Math.max(row.latestMax, r.score);
    }
  }
  return [...map.values()].filter((r) => r.max >= 1).sort((a, b) => b.latestMax - a.latestMax || b.max - a.max);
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
  return html`<div class="evo">
    <div class="evo-plot" role="img" aria-label="Scores de ${c?.name} dans ${pts.length} hypothèses de sondage">
      ${yt.map((t) => html`<i class="hgrid" style="top:${y(t)}%"><span>${t} %</span></i>`)}
      ${pts.map((p) => html`${p.ci_low != null && p.ci_high != null ? html`<i class="whisker" style="left:${x(p.poll.date)}%;top:${y(p.ci_high)}%;height:${y(p.ci_low) - y(p.ci_high)}%"></i>` : ""}<button type="button" class="dot" style="left:${x(p.poll.date)}%;top:${y(p.score)}%" data-tip="${scoreText(p.score)}${p.ci_low != null ? ` (${p.ci_low}–${p.ci_high})` : ""}\n${p.poll.institute} · ${fmtDate(p.poll.date)}\n${p.poll.hypothesis_label || ""}" aria-label="${scoreText(p.score)}, ${p.poll.institute}, ${fmtDate(p.poll.date)}"></button>`)}
    </div>
    <div class="evo-x" aria-hidden="true">${weekTicks.map((d) => html`<span style="left:${x(d.toISOString().slice(0, 10))}%">${d.getDate()} ${d.toLocaleDateString("fr-FR", { month: "short" })}</span>`)}</div>
  </div>
  <details class="table-view"><summary>Voir en tableau</summary><table><thead><tr><th>Publication</th><th>Institut</th><th>Hypothèse</th><th>Score</th></tr></thead><tbody>${pts.map((p) => html`<tr><td>${fmtDate(p.poll.date, { year: true })}</td><td>${p.poll.institute}</td><td>${p.poll.hypothesis_label || ""}</td><td>${scoreText(p.score)}</td></tr>`)}</tbody></table></details>`;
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
