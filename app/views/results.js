// « Mes résultats » : Top 3 / Top 5 des personnalités les plus proches, détail par sujet, carte politique.
import { html, raw, avatar, plural } from "../util.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import { rankCandidates, axisScore, SOLID_COMPARED, MIN_COMPARED, MIN_ANSWERS } from "../match.js";
import { positionValue, choiceValue } from "../data.js";
import { meter, followButton, statusBadge, empty, choicesNav, tabs } from "../components.js";
import { bindTooltip } from "./polls.js";

const state = { top: 3, showAll: false };

export function view(model) {
  const r = rankCandidates(model, store.answers);
  if (!r.ready) {
    return {
      title: "Mes résultats",
      html: html`${choicesNav("results")}<header class="page-head"><div><p class="eyebrow">Mes résultats</p><h1>Qui est proche de mes idées ?</h1></div></header>
      ${empty(`Répondez à au moins ${MIN_ANSWERS} sujets (hors « compromis » et « sans avis ») pour voir votre Top 3 et votre Top 5. Vous en êtes à ${r.answered}.`, html`<a class="btn" href="#/questionnaire">Continuer le questionnaire ${raw(icon("arrow"))}</a>`)}`,
    };
  }
  const list = state.showAll ? r.ranked : r.ranked.slice(0, state.top);
  return {
    title: "Mes résultats",
    html: html`
    ${choicesNav("results")}
    <header class="page-head">
      <div><p class="eyebrow">Mes résultats</p><h1>Qui est proche de mes idées ?</h1>
      <p class="lede">Accord entre vos ${r.answered} réponses et les positions publiques sourcées, pondéré par l’importance de chaque sujet. Ni prévision, ni consigne de vote. <a href="#/methode#accord">Comment c’est calculé</a></p></div>
      <div class="head-actions"><a class="btn btn-ghost" href="#/comparer/${r.ranked.slice(0, 3).map((x) => x.candidate.id).join(",")}">Comparer mon top 3</a><button type="button" class="btn btn-ghost" data-export>Télécharger mes résultats</button><button type="button" class="btn btn-ghost" onclick="window.print()">Imprimer</button></div>
    </header>

    ${tabs("results", [
      { key: "rank", label: "Classement", content: html`<div class="seg big" role="group" aria-label="Taille du classement">
      <button type="button" data-top="3" aria-pressed="${!state.showAll && state.top === 3}" class="${!state.showAll && state.top === 3 ? "on" : ""}">Top 3</button>
      <button type="button" data-top="5" aria-pressed="${!state.showAll && state.top === 5}" class="${!state.showAll && state.top === 5 ? "on" : ""}">Top 5</button>
      <button type="button" data-top="all" aria-pressed="${state.showAll}" class="${state.showAll ? "on" : ""}">Tout (${r.ranked.length})</button>
    </div>

    <h2 class="sr-only">Classement</h2><ol class="ranking">${list.map((row, i) => rankCard(model, row, i, r.answered))}</ol>
    <p class="small muted">Le score tient compte du nombre de sujets comparés : moins une personnalité a de positions documentées sur vos réponses, plus son score est ramené vers 50 %. Une personnalité apparaît à partir de ${MIN_COMPARED} sujets comparés ; en dessous de ${SOLID_COMPARED}, elle est marquée « base fragile ». <a href="#/methode#accord">Détail du calcul</a></p>` },
      { key: "map", label: "Carte politique", content: mapSection(model) },
    ], { cls: "boxed" })}`,
    mount(root) {
      root.querySelectorAll("[data-top]").forEach((b) => b.addEventListener("click", () => {
        state.showAll = b.dataset.top === "all";
        if (!state.showAll) state.top = Number(b.dataset.top);
        window.dispatchEvent(new Event("app:rerender"));
      }));
      root.querySelector("[data-export]")?.addEventListener("click", () => {
        const payload = { ...store.exportPayload(), ranking: r.ranked.map((x, i) => ({ rank: i + 1, id: x.candidate.id, name: x.candidate.name, score: x.score, raw: x.raw, compared: x.compared })) };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `civik-resultats-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      });
      bindTooltip(root);
    },
  };
}

function rankCard(model, row, i, answered) {
  const c = row.candidate;
  const best = row.details.slice(0, 3);
  const worst = [...row.details].sort((a, b) => a.agreement - b.agreement).slice(0, 3).filter((d) => d.agreement < 0.75);
  return html`<li class="rank-card card ${i < 3 && !state.showAll ? "podium" : ""}">
    <div class="rc-head">
      <span class="rank-num">${i + 1}</span>
      ${avatar(c, "lg")}
      <div class="rc-id"><a href="#/candidat/${c.id}"><h3>${c.name}</h3></a><p class="muted small">${c.party || c.family || ""}</p>${statusBadge(c)}</div>
      <div class="rc-score"><b>${row.score} %</b><small>${row.compared} sur ${answered} sujets comparés</small></div>
    </div>
    ${meter(row.score, { label: `${row.score} % d’accord` })}
    ${row.raw !== row.score ? html`<p class="small muted rc-raw">${row.raw} % d’accord sur les ${row.compared} sujets où sa position est connue, ajusté à ${row.score} % car sa position n’est connue que sur ${row.compared} de vos ${answered} réponses.</p>` : ""}
    ${row.compared < SOLID_COMPARED ? html`<p class="flag">Base fragile : peu de positions documentées en commun avec vos réponses.</p>` : ""}
    ${row.redlineConflicts.length ? html`<p class="flag warn">Ligne rouge franchie : ${row.redlineConflicts.map((d) => d.topic.title).join(", ")}.</p>` : ""}
    <details class="rc-detail"><summary>Pourquoi ce score ?</summary>
      <div class="rc-cols">
        <div><h4>Le plus proche</h4><ul>${best.map((d) => detailLine(d))}</ul></div>
        ${worst.length ? html`<div><h4>Le plus éloigné</h4><ul>${worst.map((d) => detailLine(d))}</ul></div>` : ""}
      </div>
    </details>
    <div class="rc-foot">${followButton(c, { compact: true })}<a class="link-more" href="#/candidat/${c.id}">Fiche complète ${raw(icon("arrow"))}</a></div>
  </li>`;
}

function detailLine(d) {
  return html`<li><a href="#/sujet/${d.topic.id}">${d.topic.title}</a> <span class="muted">· ${Math.round(d.agreement * 100)} %</span><small>${d.position?.stance || ""}</small></li>`;
}

function mapSection(model) {
  const axes = model.mapAxes?.classic;
  if (!axes) return "";
  const min = Number(model.mapAxes.min_topics) || 2;
  const reliable = Number(model.mapAxes.reliable_topics) || 4;
  const pts = [];
  for (const c of model.candidates) {
    const pos = new Map(c.positions.map((p) => [p.topic_id, p]));
    const v = (t) => positionValue(model, pos.get(t));
    const x = axisScore(v, axes.x_topic_weights, min);
    const y = axisScore(v, axes.y_topic_weights, min);
    if (x && y) pts.push({ c, x: x.value, y: y.value, fragile: Math.min(x.n, y.n) < reliable });
  }
  const mv = (t) => choiceValue(model, t, store.answer(t).stance);
  const mx = axisScore(mv, axes.x_topic_weights, 1);
  const my = axisScore(mv, axes.y_topic_weights, 1);
  const followed = new Set(store.followed());
  const P = (v) => 7 + ((v + 1) / 2) * 86;
  return html`<section class="card chart-card" aria-labelledby="h-map">
    <div class="section-head"><div><h2 id="h-map">${axes.title || "Carte économie × société"}</h2><p class="muted">Coordonnées calculées à partir des seules positions sourcées. Les regroupements de sujets sont un choix éditorial publié, pas une mesure d’identité politique.</p></div></div>
    <div class="map">
      <div class="map-plot" role="img" aria-label="Carte politique : ${pts.length} personnalités placées${mx && my ? ", et vous" : ""}">
        <i class="map-h"></i><i class="map-v"></i>
        <span class="map-lab top">${axes.y_top}</span><span class="map-lab bottom">${axes.y_bottom}</span><span class="map-lab left">${axes.x_left}</span><span class="map-lab right">${axes.x_right}</span>
        ${pts.map((p) => html`<a href="#/candidat/${p.c.id}" class="map-pt ${p.fragile ? "fragile" : ""} ${followed.has(p.c.id) ? "mine" : ""}" style="left:${P(p.x)}%;top:${100 - P(p.y)}%" data-tip="${p.c.name}${p.fragile ? " (base fragile)" : ""}" aria-label="${p.c.name}">${avatar(p.c, "sm")}</a>`)}
        ${mx && my ? html`<span class="map-pt me" style="left:${P(mx.value)}%;top:${100 - P(my.value)}%" data-tip="Vous" tabindex="0"><span>Vous</span></span>` : ""}
      </div>
    </div>
    <p class="small muted">Point en pointillés : moins de ${reliable} sujets documentés sur un axe. ${mx && my ? "" : "Répondez à des sujets économiques et de société pour apparaître sur la carte."}</p>
  </section>`;
}
