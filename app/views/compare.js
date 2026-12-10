// Comparateur face-à-face : deux ou trois personnalités côte à côte, sujet par sujet, avec vos réponses en regard.
// Neutre : on montre les positions sourcées et l'écart entre elles, sans classement ni recommandation.
import { html, raw, avatar, pct } from "../util.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import { positionValue, choiceValue } from "../data.js";
import { profile, latestPollScores } from "../personalize.js";
import { sourceLink, empty, followButton, pager, pageOf, setPage } from "../components.js";

// Sur petit écran, on commence par les sujets qui les distinguent : la liste complète fait 40 lignes.
const state = { filter: typeof matchMedia === "function" && matchMedia("(max-width: 760px)").matches ? "diff" : "all" };
const short = (c) => c.name.split(" ").slice(1).join(" ") || c.name;

export function view(model, { args }) {
  const prof = profile(model);
  const latest = latestPollScores(model);
  const byPoll = [...latest.entries()].sort((a, b) => b[1].score - a[1].score).map(([id]) => id);
  let ids = (args[0] || "").split(",").filter((id) => model.byId.has(id));
  if (!ids.length) {
    const pool = [...prof.followed, ...prof.closest, ...byPoll].filter((id) => model.byId.get(id)?.positions.length);
    ids = [...new Set(pool)].slice(0, 2);
  }
  ids = [...new Set(ids)].slice(0, 3);
  const people = ids.map((id) => model.byId.get(id));
  const options = [...model.candidates].filter((c) => c.positions.length).sort((a, b) => a.name.localeCompare(b.name, "fr"));

  // Une ligne par sujet : votre réponse et la position de chacun (valeur −2…+2 quand elle est sourcée).
  const rows = [];
  for (const d of model.domains) {
    for (const t of d.topics) {
      const mine = choiceValue(model, t.id, store.answer(t.id).stance);
      const cells = people.map((c) => {
        const p = c.positions.find((x) => x.topic_id === t.id);
        return { c, p, v: positionValue(model, p) };
      });
      const vals = cells.map((x) => x.v).filter((v) => v !== null);
      if (!cells.some((x) => x.p) && mine === null) continue;
      const spread = vals.length >= 2 ? Math.max(...vals) - Math.min(...vals) : null;
      rows.push({ d, t, mine, cells, spread, documented: vals.length });
    }
  }
  const shown = rows.filter((r) => (state.filter === "diff" ? r.spread !== null && r.spread >= 2 : state.filter === "mine" ? r.mine !== null : true));
  // Dix sujets par page : le tableau tient dans l’écran, la pagination remplace le long défilement.
  const pgC = pageOf("cmp", shown.length, 10);
  const diffCount = rows.filter((r) => r.spread !== null && r.spread >= 2).length;
  const mineCount = rows.filter((r) => r.mine !== null).length;

  // Accord deux à deux sur les sujets documentés pour les deux (même formule que le questionnaire).
  const pairs = [];
  for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
    const common = rows.filter((r) => r.cells[i].v !== null && r.cells[j].v !== null);
    if (common.length) pairs.push({ a: people[i], b: people[j], n: common.length, score: Math.round((common.reduce((s, r) => s + 1 - Math.abs(r.cells[i].v - r.cells[j].v) / 4, 0) / common.length) * 100) });
  }

  const picker = (k) => html`<label class="cmp-pick"><span class="sr-only">Personnalité ${k + 1}</span><select data-slot="${k}">
    ${k >= 2 ? html`<option value="">+ Ajouter une 3ᵉ personnalité</option>` : k >= people.length ? html`<option value="">Choisir…</option>` : ""}
    ${options.map((c) => html`<option value="${c.id}" ${ids[k] === c.id ? "selected" : ""}>${c.name}</option>`)}
  </select></label>`;

  return {
    title: "Comparer",
    html: html`
    <header class="page-head">
      <div><p class="eyebrow">Comparateur</p><h1>Face à face</h1>
      <p class="lede">Les positions publiques sourcées de deux ou trois personnalités, sujet par sujet, à côté de vos réponses. Aucun classement : à vous de juger.</p></div>
    </header>

    <div class="cmp-pickers">${[0, 1, 2].map(picker)}</div>

    ${people.length < 2 ? empty("Choisissez au moins deux personnalités à comparer.") : html`
    <div class="cmp-cards">${people.map((c, i) => {
      const poll = latest.get(c.id);
      const m = prof.ranking.ready ? prof.ranking.byId.get(c.id) : null;
      return html`<article class="card cmp-card cmp-c${i}">
        <a class="pcard-id" href="#/candidat/${c.id}">${avatar(c, "lg")}<span><strong>${c.name}</strong><small>${c.party || c.family || ""}</small></span></a>
        ${followButton(c, { compact: true })}
        <dl class="pcard-stats">
          <div><dt>Sondage</dt><dd>${poll ? (poll.min === poll.max ? pct(poll.score, poll.score % 1 ? 1 : 0) : `${String(poll.min).replace(".", ",")}–${pct(poll.max, poll.max % 1 ? 1 : 0)}`) : "—"}</dd></div>
          <div><dt>Accord</dt><dd>${m && m.score !== null ? `${m.score} %` : "—"}</dd></div>
          <div><dt>Positions</dt><dd>${c.positions.filter((p) => positionValue(model, p) !== null).length}/${model.topics.size}</dd></div>
        </dl>
      </article>`;
    })}</div>
    ${pairs.length ? html`<p class="cmp-pairs">${pairs.map((p) => html`<span><b>${p.score} %</b> d’accord entre ${short(p.a)} et ${short(p.b)} <small>(${p.n} sujets documentés pour les deux)</small></span>`)}</p>` : ""}

    <div class="toolbar cmp-tools">
      <div class="seg" role="group" aria-label="Sujets affichés">
        <button type="button" data-filter="all" class="${state.filter === "all" ? "on" : ""}" aria-pressed="${state.filter === "all"}">Tous <small>${rows.length}</small></button>
        <button type="button" data-filter="diff" class="${state.filter === "diff" ? "on" : ""}" aria-pressed="${state.filter === "diff"}">Où ils divergent <small>${diffCount}</small></button>
        <button type="button" data-filter="mine" class="${state.filter === "mine" ? "on" : ""}" aria-pressed="${state.filter === "mine"}">Mes réponses <small>${mineCount}</small></button>
      </div>
      <p class="small muted cmp-legend"><span class="scale-mini legend" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span> De gauche à droite : la première réponse proposée par le questionnaire jusqu’à la dernière. Touchez un sujet pour lire les positions et leurs sources.</p>
    </div>

    <div class="card cmp-table" data-paged="cmp" role="region" aria-label="Positions par sujet">
      <div class="cmp-row cmp-headrow" aria-hidden="true" style="--n:${people.length}">
        <span class="cmp-topic">Sujet</span>
        <span class="cmp-col me">Vous</span>
        ${people.map((c, i) => html`<span class="cmp-col cmp-c${i}">${avatar(c, "xs")}<span>${short(c)}</span></span>`)}
      </div>
      ${shown.length ? groupByDomain(shown.slice(pgC.start, pgC.end)).map(([d, list]) => html`<div class="cmp-domain" role="group" aria-label="${d.name}"><p class="cmp-dname" aria-hidden="true">${d.name}</p>${list.map((r) => row(model, r, people))}</div>`) : html`<p class="muted pad">Aucun sujet pour ce filtre.</p>`}
    </div>
    ${pager("cmp", pgC, { label: "Pages de sujets" })}
    <p class="small muted">Un sujet sans position sourcée apparaît vide : ce n’est pas une position neutre, seulement une absence de source. L’accord entre deux personnalités utilise la même règle que le questionnaire (<a href="#/methode#accord">comment c’est calculé</a>).</p>`}`,
    mount(root) {
      root.querySelectorAll("[data-slot]").forEach((sel) => sel.addEventListener("change", () => {
        const next = [...ids];
        const k = Number(sel.dataset.slot);
        if (sel.value) next[k] = sel.value; else next.splice(k, 1);
        location.hash = "#/comparer/" + [...new Set(next.filter(Boolean))].join(",");
      }));
      root.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => { state.filter = b.dataset.filter; setPage("cmp", 0); window.dispatchEvent(new Event("app:rerender")); }));
    },
  };
}

function groupByDomain(rows) {
  const out = new Map();
  for (const r of rows) (out.get(r.d) || out.set(r.d, []).get(r.d)).push(r);
  return [...out.entries()];
}

function dots(v, cls = "") {
  if (v === null) return html`<span class="scale-mini none ${cls}" aria-hidden="true">—</span>`;
  return html`<span class="scale-mini ${cls}" aria-hidden="true">${[-2, -1, 0, 1, 2].map((k) => html`<i class="${k === v ? "on" : ""}"></i>`)}</span>`;
}

function row(model, r, people) {
  const label = (v) => r.t.choices.find((c) => c.value === v)?.label || "";
  return html`<details class="cmp-item">
    <summary class="cmp-row" style="--n:${people.length}">
      <span class="cmp-topic">${r.t.title}${r.spread !== null && r.spread >= 2 ? html` <em class="cmp-diff">divergent</em>` : ""}</span>
      <span class="sr-only"> : vous, ${r.mine !== null ? label(r.mine) : "pas de réponse"} ; ${r.cells.map((x) => `${x.c.name}, ${x.v !== null ? label(x.v) : "position non documentée"}`).join(" ; ")}</span>
      <span class="cmp-col me" aria-hidden="true" title="${r.mine !== null ? label(r.mine) : "Pas de réponse"}"><span class="cmp-who">Vous</span>${dots(r.mine, "me")}</span>
      ${r.cells.map((x, i) => html`<span class="cmp-col cmp-c${i}" aria-hidden="true" title="${x.v !== null ? label(x.v) : "Position non documentée"}"><span class="cmp-who">${short(x.c)}</span>${dots(x.v)}</span>`)}
    </summary>
    <div class="cmp-detail">
      <p class="small"><strong>Vous :</strong> ${r.mine !== null ? label(r.mine) : html`<a href="#/questionnaire/${r.t.id}">répondre à ce sujet</a>`}</p>
      ${r.cells.map((x) => html`<div class="cmp-pos"><p><strong>${x.c.name}</strong>${x.v !== null ? html` · <span class="muted">${label(x.v)}</span>` : ""}</p>${x.p ? html`<p class="small">${x.p.stance || ""}</p><p class="small muted">${sourceLink(x.p.source_title, x.p.source_url, x.p.source_date)}</p>` : html`<p class="small muted">Pas de position sourcée sur ce sujet.</p>`}</div>`)}
      <a class="link-more small" href="#/sujet/${r.t.id}">Comprendre l’enjeu ${raw(icon("arrow"))}</a>
    </div>
  </details>`;
}
