// « Personnalités » : répertoire filtrable, trié selon le profil (suivies, proximité, sondages).
import { html, raw, fold, debounce, pct, safeUrl, initials } from "../util.js";
import { icon } from "../icons.js";
import { profile, latestPollScores } from "../personalize.js";
import { statusBadge, followButton, empty, pager, pageOf, setPage } from "../components.js";

const state = { q: "", status: "actifs", family: "", sort: "" };

export function view(model) {
  const prof = profile(model);
  const latest = latestPollScores(model);
  // Par défaut : ordre alphabétique (neutre). « Pour moi » dès qu'on a répondu ou suivi quelqu'un.
  if (!state.sort) state.sort = prof.ranking.ready || prof.followed.length ? "perso" : "az";
  const families = [...new Set(model.candidates.map((c) => c.family).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  const counts = { actifs: model.candidates.filter((c) => c.status !== "retiré").length, déclaré: model.candidates.filter((c) => c.status === "déclaré").length, pressenti: model.candidates.filter((c) => c.status === "pressenti").length, retiré: model.candidates.filter((c) => c.status === "retiré").length };

  return {
    title: "Personnalités",
    html: html`
    <header class="page-head">
      <div><p class="eyebrow">Répertoire</p><h1>Personnalités</h1>
      <p class="lede">${model.candidates.length} profils suivis : candidatures déclarées, pressenties ou retirées. Ce n’est pas la liste officielle du Conseil constitutionnel, qui sera publiée après les parrainages.</p></div>
      <div class="head-actions"><a class="btn btn-ghost" href="#/comparer">${raw(icon("compare"))} Comparer des personnalités</a></div>
    </header>
    <div class="toolbar sticky-tools">
      <label class="search">${raw(icon("search"))}<input id="cq" type="search" placeholder="Nom, parti, idée…" value="${state.q}" aria-label="Rechercher une personnalité"></label>
      <select id="cfam" aria-label="Famille politique"><option value="">Toutes les familles</option>${families.map((f) => html`<option ${state.family === f ? "selected" : ""}>${f}</option>`)}</select>
      <select id="csort" aria-label="Tri">
        <option value="perso" ${state.sort === "perso" ? "selected" : ""}>Pour moi</option>
        <option value="polls" ${state.sort === "polls" ? "selected" : ""}>Sondages</option>
        <option value="news" ${state.sort === "news" ? "selected" : ""}>Les plus citées</option>
        <option value="az" ${state.sort === "az" ? "selected" : ""}>A → Z</option>
      </select>
    </div>
    <div class="chips wrap filter-chips" role="group" aria-label="Statut">
      ${[["actifs", "En lice"], ["déclaré", "Déclarées"], ["pressenti", "Pressenties"], ["retiré", "Retirées"], ["suivies", "Suivies"]].map(([k, v]) => html`<button type="button" class="chip chip-toggle ${state.status === k ? "on" : ""}" data-st="${k}">${v}${counts[k] !== undefined ? html` <small>${counts[k]}</small>` : html` <small>${prof.followed.length}</small>`}</button>`)}
    </div>
    <h2 class="sr-only">Liste des personnalités</h2><p class="muted small" id="ccount" aria-live="polite"></p><div id="clist" class="portrait-grid" data-paged="people"></div><div id="cpager"></div>`,
    mount(root) {
      const list = root.querySelector("#clist");
      // Deux rangées pleines par page (trois rangées de deux sur mobile) : pas de longue liste à faire défiler.
      const perPage = () => {
        if (matchMedia("(max-width: 760px)").matches) return 6;
        const cols = Math.max(2, Math.floor((list.clientWidth + 14) / (210 + 14)));
        return cols * 2;
      };
      const draw = (reset = false) => {
        if (reset) setPage("people", 0);
        const items = filter(model, prof, latest);
        const pg = pageOf("people", items.length, perPage());
        root.querySelector("#ccount").textContent = `${items.length} personnalité${items.length > 1 ? "s" : ""}` + (pg.pages > 1 ? ` · page ${pg.page + 1} sur ${pg.pages}` : "");
        list.innerHTML = items.length ? items.slice(pg.start, pg.end).map((c) => String(card(model, c, latest, prof))).join("") : String(empty("Aucune personnalité ne correspond."));
        root.querySelector("#cpager").innerHTML = String(pager("people", pg, { label: "Pages de personnalités" }));
      };
      draw();
      root.querySelector("#cq").addEventListener("input", debounce((e) => { state.q = e.target.value; draw(true); }, 120));
      root.querySelector("#cfam").addEventListener("change", (e) => { state.family = e.target.value; draw(true); });
      root.querySelector("#csort").addEventListener("change", (e) => { state.sort = e.target.value; draw(true); });
      root.querySelectorAll("[data-st]").forEach((b) => b.addEventListener("click", () => {
        state.status = b.dataset.st;
        root.querySelectorAll("[data-st]").forEach((x) => x.classList.toggle("on", x === b));
        draw(true);
      }));
    },
  };
}

function filter(model, prof, latest) {
  const q = fold(state.q.trim());
  const newsCount = new Map();
  for (const n of model.news) for (const id of n.candidate_ids) newsCount.set(id, (newsCount.get(id) || 0) + 1);
  let items = model.candidates.filter((c) => {
    if (state.status === "actifs" && c.status === "retiré") return false;
    if (["déclaré", "pressenti", "retiré"].includes(state.status) && c.status !== state.status) return false;
    if (state.status === "suivies" && !prof.followed.includes(c.id)) return false;
    if (state.family && c.family !== state.family) return false;
    if (q) {
      const hay = fold([c.name, c.party, c.family, c.status_label, ...(c.key_ideas || []).map((k) => (typeof k === "string" ? k : k.label || k.title || ""))].join(" "));
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  });
  const poll = (c) => latest.get(c.id)?.max ?? -1;
  const match = (c) => (prof.ranking.ready ? prof.ranking.byId.get(c.id)?.score ?? -1 : -1);
  const az = (a, b) => a.name.localeCompare(b.name, "fr");
  const sorters = {
    az,
    polls: (a, b) => poll(b) - poll(a) || a.statusRank - b.statusRank || az(a, b),
    news: (a, b) => (newsCount.get(b.id) || 0) - (newsCount.get(a.id) || 0) || az(a, b),
    perso: (a, b) => prof.followed.includes(b.id) - prof.followed.includes(a.id) || match(b) - match(a) || poll(b) - poll(a) || az(a, b),
  };
  return items.sort(sorters[state.sort] || az);
}

function card(model, c, latest, prof) {
  const p = latest.get(c.id);
  const m = prof.ranking.ready ? prof.ranking.byId.get(c.id) : null;
  const documented = c.positions.filter((x) => x.source_url).length;
  const url = (c.portrait_thumb && /^medias\/[\w-]+\.webp$/.test(c.portrait_thumb) ? c.portrait_thumb : "") || safeUrl(c.portrait_url);
  return html`<article class="pcard2">
    <a href="#/candidat/${c.id}" class="pc2-photo" tabindex="-1" aria-hidden="true" data-initials="${initials(c.name)}">${url ? html`<img src="${url}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}<span>${initials(c.name)}</span></a>
    ${followButton(c, { compact: true })}
    <div class="pc2-body">
      <h3><a href="#/candidat/${c.id}">${c.name}</a></h3>
      <p class="pc2-party" title="${c.party || ""}${c.family && c.family !== c.party ? " · " + c.family : ""}">${c.party || c.family || ""}</p>
      ${statusBadge(c)}
      <dl class="pc2-stats">
        <div><dt>Sondage</dt><dd>${p ? (p.min === p.max ? pct(p.max, p.max % 1 ? 1 : 0) : `${String(p.min).replace(".", ",")}–${pct(p.max, p.max % 1 ? 1 : 0)}`) : "—"}</dd></div>
        <div><dt>Accord</dt><dd>${m && m.score !== null ? `${m.score} %` : "—"}</dd></div>
        <div><dt>Positions</dt><dd>${documented}</dd></div>
      </dl>
    </div>
  </article>`;
}
