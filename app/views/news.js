// « Actualité » : tout le fil, filtrable, avec un tri « pour moi » fondé sur le profil local.
import { html, raw, fold, debounce, daysAgo, plural } from "../util.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import { profile, scoreNews } from "../personalize.js";
import { storyCard, empty, pager, pageOf, setPage } from "../components.js";

const state = { q: "", candidate: "", domain: "", category: "", period: "all", sort: "perso", saved: false };

export function view(model, { query }) {
  if (query.get("candidat")) state.candidate = query.get("candidat");
  if (query.get("sujet")) state.domain = "t:" + query.get("sujet");
  const prof = profile(model);
  if (prof.strength <= 0 && state.sort === "perso") state.sort = "date";
  const people = model.candidates.filter((c) => model.news.some((n) => n.candidate_ids.includes(c.id))).sort((a, b) => a.name.localeCompare(b.name, "fr"));

  return {
    title: "Actualité",
    html: html`
    <header class="page-head">
      <div><p class="eyebrow">Le fil de la campagne</p><h1>Actualité</h1>
      <p class="lede">Chaque article vient d’un média identifié ; le titre ouvre la source.</p></div>
    </header>
    <div class="toolbar news-tools">
      <label class="search">${raw(icon("search"))}<input id="nq" type="search" placeholder="Rechercher : retraites, primaire, OTAN…" value="${state.q}" aria-label="Rechercher dans l’actualité"></label>
      <button type="button" class="filters-toggle" aria-expanded="false" aria-controls="ncand">${raw(icon("filter"))} Filtres${state.candidate || state.domain || state.period !== "all" ? html` <small>actifs</small>` : ""}</button>
      <select class="opt-filter" id="ncand" aria-label="Personnalité"><option value="">Toutes les personnalités</option>
        ${prof.followed.length ? html`<option value="@suivies" ${state.candidate === "@suivies" ? "selected" : ""}>Mes personnalités suivies</option>` : ""}
        ${people.map((c) => html`<option value="${c.id}" ${state.candidate === c.id ? "selected" : ""}>${c.name}</option>`)}</select>
      <select class="opt-filter" id="ndom" aria-label="Thème"><option value="">Tous les thèmes</option>
        ${prof.priorities.length ? html`<option value="@prio" ${state.domain === "@prio" ? "selected" : ""}>Mes sujets prioritaires</option>` : ""}
        ${model.domains.map((d) => html`<optgroup label="${d.short}"><option value="d:${d.id}" ${state.domain === "d:" + d.id ? "selected" : ""}>${d.name} (tout)</option>${d.topics.map((t) => html`<option value="t:${t.id}" ${state.domain === "t:" + t.id ? "selected" : ""}>${t.title}</option>`)}</optgroup>`)}</select>
      <select class="opt-filter" id="nper" aria-label="Période"><option value="all">Toute la période</option><option value="7" ${state.period === "7" ? "selected" : ""}>7 derniers jours</option><option value="30" ${state.period === "30" ? "selected" : ""}>30 derniers jours</option></select>
    </div>
    <div class="chips wrap filter-chips" role="group" aria-label="Type et tri">
      <button type="button" class="chip chip-toggle ${!state.category ? "on" : ""}" data-cat="">Tout</button>
      ${Object.entries(model.categories).map(([k, v]) => html`<button type="button" class="chip chip-toggle ${state.category === k ? "on" : ""}" data-cat="${k}">${v}</button>`)}
      <span class="sep" aria-hidden="true"></span>
      <button type="button" class="chip chip-toggle ${state.sort === "perso" ? "on" : ""}" data-sort="perso" ${prof.strength <= 0 ? "disabled title=\"Répondez au questionnaire ou choisissez des sujets pour activer ce tri\"" : ""}>${raw(icon("spark"))}<span>Pour moi</span></button>
      <button type="button" class="chip chip-toggle ${state.sort === "date" ? "on" : ""}" data-sort="date">Plus récent</button>
      <button type="button" class="chip chip-toggle ${state.saved ? "on" : ""}" data-saved>${raw(icon("bookmark"))}<span>Gardés (${store.savedNews().length})</span></button>
    </div>
    <p class="muted small" id="ncount" aria-live="polite"></p>
    <h2 class="sr-only">Articles</h2><div id="nlist" class="magazine" data-paged="news"></div>
    <div id="npager"></div>`,
    mount(root) {
      const list = root.querySelector("#nlist");
      const count = root.querySelector("#ncount");
      // Une page = une « une » + cinq articles (quatre sur mobile) : tout tient dans un à deux écrans.
      const size = matchMedia("(max-width: 760px)").matches ? 5 : 6;
      const draw = (reset = false) => {
        if (reset) setPage("news", 0);
        const items = filter(model, prof);
        const pg = pageOf("news", items.length, size);
        count.textContent = plural(items.length, "article", "articles") + (state.sort === "perso" ? " · classés selon vos sujets et personnalités" : " · du plus récent au plus ancien") + (pg.pages > 1 ? ` · page ${pg.page + 1} sur ${pg.pages}` : "");
        list.innerHTML = items.length ? items.slice(pg.start, pg.end).map((x, i) => String(storyCard(model, x.item, { reasons: state.sort === "perso" ? x.reasons : null, feature: i === 0 }))).join("") : String(empty("Aucun article ne correspond à ces filtres."));
        root.querySelector("#npager").innerHTML = String(pager("news", pg, { label: "Pages d’articles" }));
      };
      draw();
      root.querySelector(".filters-toggle").addEventListener("click", (e) => {
        const open = root.querySelector(".news-tools").classList.toggle("show-filters");
        e.currentTarget.setAttribute("aria-expanded", open);
      });
      root.querySelector("#nq").addEventListener("input", debounce((e) => { state.q = e.target.value; draw(true); }, 150));
      root.querySelector("#ncand").addEventListener("change", (e) => { state.candidate = e.target.value; draw(true); });
      root.querySelector("#ndom").addEventListener("change", (e) => { state.domain = e.target.value; draw(true); });
      root.querySelector("#nper").addEventListener("change", (e) => { state.period = e.target.value; draw(true); });
      root.querySelector(".filter-chips").addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b || b.disabled) return;
        if ("cat" in b.dataset) state.category = b.dataset.cat;
        else if (b.dataset.sort) state.sort = b.dataset.sort;
        else if ("saved" in b.dataset) state.saved = !state.saved;
        else return;
        root.querySelectorAll(".filter-chips [data-cat]").forEach((x) => x.classList.toggle("on", x.dataset.cat === state.category));
        root.querySelectorAll(".filter-chips [data-sort]").forEach((x) => x.classList.toggle("on", x.dataset.sort === state.sort));
        root.querySelector(".filter-chips [data-saved]").classList.toggle("on", state.saved);
        draw(true);
      });
    },
  };
}

function filter(model, prof) {
  const q = fold(state.q.trim());
  const saved = new Set(store.savedNews());
  let topicSet = null;
  if (state.domain === "@prio") topicSet = new Set(prof.priorities);
  else if (state.domain.startsWith("d:")) topicSet = new Set(model.domains.find((d) => d.id === state.domain.slice(2))?.topics.map((t) => t.id));
  else if (state.domain.startsWith("t:")) topicSet = new Set([state.domain.slice(2)]);
  const cands = state.candidate === "@suivies" ? new Set(prof.followed) : state.candidate ? new Set([state.candidate]) : null;
  const out = [];
  for (const item of model.news) {
    if (state.saved && !saved.has(item.id)) continue;
    if (state.category && item.category !== state.category) continue;
    if (state.period !== "all" && daysAgo(item.date) > Number(state.period)) continue;
    if (cands && !item.candidate_ids.some((id) => cands.has(id))) continue;
    if (topicSet && !item.topic_ids.some((t) => topicSet.has(t))) continue;
    if (q) {
      const hay = fold([item.title, item.summary, item.source_title, ...item.candidate_ids.map((id) => model.byId.get(id)?.name), ...item.topic_ids.map((t) => model.topics.get(t)?.title)].join(" "));
      if (!q.split(/\s+/).every((w) => hay.includes(w))) continue;
    }
    out.push({ item, ...scoreNews(model, prof, item) });
  }
  if (state.sort === "perso") out.sort((a, b) => b.score - a.score);
  return out;
}
