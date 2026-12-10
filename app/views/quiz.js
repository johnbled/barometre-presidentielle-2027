// Questionnaire : une question à la fois, navigation libre entre thèmes, enregistrement immédiat.
// Chaque réponse ajuste aussitôt la veille, le tri des personnalités et le classement.
import { html, raw, esc } from "../util.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import { rankCandidates } from "../match.js";
import { meter, choicesNav } from "../components.js";

const IMPORTANCE = { 1: "Secondaire", 2: "Modérée", 3: "Importante", 4: "Très importante", 5: "Décisive" };

// Mode express : 12 sujets parmi les plus structurants, couvrant les 8 thèmes.
export const EXPRESS = ["retraites", "salaires", "dette", "immigration", "securite", "sante", "ecole", "climat", "nucleaire", "ue", "defense", "logement"];

export function view(model, { args }) {
  const express = args[0] === "express";
  if (express) args = args.slice(1);
  const full = model.domains.flatMap((d) => d.topics);
  const all = express ? EXPRESS.map((id) => model.topics.get(id)).filter(Boolean) : full;
  const base = express ? "#/questionnaire/express/" : "#/questionnaire/";
  let current = all.find((t) => t.id === args[0]);
  if (!current) current = all.find((t) => !store.answer(t.id).stance) || all[0];

  return {
    title: "Questionnaire",
    html: html`
    ${choicesNav("quiz")}
    <header class="page-head">
      <div><p class="eyebrow">Mes choix</p><h1>${express ? "Les 12 questions clés" : "Questionnaire"}</h1>
      <p class="lede">${express ? html`Environ 3 minutes pour un premier résultat. Vous pourrez ensuite <a href="#/questionnaire">compléter les ${full.length} sujets</a>.` : html`${full.length} sujets en 8 thèmes, dans l’ordre que vous voulez. Pressé·e ? <a href="#/questionnaire/express">Les 12 questions clés</a>.`} Rien n’est envoyé.</p></div>
    </header>
    <div class="quiz-layout" data-live-quiz>
      <div class="quiz-main"><div id="qcard"></div></div>
      <aside class="quiz-side"><div id="qside"></div></aside>
    </div>`,
    mount(root) {
      const draw = () => {
        root.querySelector("#qcard").innerHTML = String(questionCard(model, current, all, express));
        root.querySelector("#qside").innerHTML = String(side(model, current));
      };
      const go = (t) => {
        current = t;
        history.replaceState(null, "", base + t.id);
        draw();
        const top = root.querySelector(".quiz-layout").getBoundingClientRect().top + window.scrollY - 80;
        if (window.scrollY > top) window.scrollTo({ top, behavior: "smooth" });
      };
      draw();
      root.addEventListener("change", (e) => {
        const el = e.target;
        if (el.name === "stance") store.setAnswer(current.id, { stance: el.value, importance: store.answer(current.id).importance || 3 });
        else if (el.name === "importance") store.setAnswer(current.id, { importance: Number(el.value) });
        else if (el.name === "redline") store.setAnswer(current.id, { redline: el.checked || undefined });
        else return;
        draw();
      });
      root.addEventListener("input", (e) => {
        if (e.target.name === "note") store.setAnswer(current.id, { note: e.target.value.slice(0, 2000) });
      });
      root.addEventListener("click", (e) => {
        const b = e.target.closest("[data-q]");
        if (b) {
          const t = all.find((x) => x.id === b.dataset.q);
          if (t) go(t);
          else location.hash = "#/questionnaire/" + b.dataset.q; // sujet hors des questions clés
          return;
        }
        const nav = e.target.closest("[data-nav]");
        if (!nav) return;
        const i = all.indexOf(current);
        if (nav.dataset.nav === "next") {
          if (i < all.length - 1) go(all[i + 1]);
          else location.hash = "#/resultats";
        } else if (nav.dataset.nav === "prev" && i > 0) go(all[i - 1]);
        else if (nav.dataset.nav === "next-open") {
          const next = all.slice(i + 1).concat(all.slice(0, i)).find((t) => !store.answer(t.id).stance);
          if (next) go(next);
          else location.hash = "#/resultats";
        } else if (nav.dataset.nav === "clear") {
          store.setAnswer(current.id, { stance: undefined, importance: undefined, redline: undefined, note: undefined });
          draw();
        }
      });
    },
  };
}

function questionCard(model, t, all, express = false) {
  const a = store.answer(t.id);
  const d = model.domains.find((x) => x.id === t.domain_id);
  const i = all.indexOf(t);
  const fiche = model.fiches.get(t.id);
  const remaining = all.filter((x) => !store.answer(x.id).stance).length;
  return html`<article class="card question" aria-labelledby="qt">
    <p class="eyebrow">${express ? "Questions clés" : d.name} · ${i + 1} sur ${all.length}</p>
    <h2 id="qt">${t.title}</h2>
    <p class="q-text">${t.question}</p>
    <details class="explain"><summary>${raw(icon("info"))} Comprendre l’enjeu</summary>
      <div class="explain-body">
        <p>${fiche?.en_bref || t.explanation}</p>
        ${fiche?.chiffres?.length ? html`<ul class="facts">${fiche.chiffres.map((c) => html`<li><b>${c.valeur}</b><span>${c.libelle}${model.implicationSources[c.source] ? html` · <a href="${model.implicationSources[c.source].url}" target="_blank" rel="noopener">source</a>` : ""}</span></li>`)}</ul>` : ""}
        <a class="link-more" href="#/sujet/${t.id}">Fiche complète : arguments, gagnants et perdants, positions ${raw(icon("arrow"))}</a>
      </div>
    </details>
    <fieldset class="choices"><legend class="sr-only">Votre position</legend>
      ${t.choices.filter((c) => c.value !== null).map((c) => html`<label class="choice ${a.stance === c.id ? "on" : ""}"><input type="radio" name="stance" value="${c.id}" ${a.stance === c.id ? "checked" : ""}><span>${c.label}</span></label>`)}
      <div class="choices-alt">${t.choices.filter((c) => c.value === null).map((c) => html`<label class="choice-mini ${a.stance === c.id ? "on" : ""}"><input type="radio" name="stance" value="${c.id}" ${a.stance === c.id ? "checked" : ""}><span>${c.label}</span></label>`)}</div>
    </fieldset>
    ${a.stance ? html`<div class="q-extra">
      <fieldset class="importance"><legend>Importance pour vous</legend>
        <div class="seg">${[1, 2, 3, 4, 5].map((n) => html`<label class="${Number(a.importance || 3) === n ? "on" : ""}"><input type="radio" name="importance" value="${n}" ${Number(a.importance || 3) === n ? "checked" : ""}><span>${IMPORTANCE[n]}</span></label>`)}</div>
      </fieldset>
      <label class="switch"><input type="checkbox" name="redline" ${a.redline ? "checked" : ""}><span>Ligne rouge : signaler les personnalités qui s’en écartent nettement</span></label>
      <details class="note" ${a.note ? "open" : ""}><summary>Ajouter une nuance</summary><textarea name="note" rows="3" maxlength="2000" placeholder="Votre nuance, gardée sur cet appareil">${a.note || ""}</textarea></details>
    </div>` : ""}
    <div class="q-nav">
      <button type="button" class="btn btn-ghost" data-nav="prev" aria-label="Question précédente" ${i === 0 ? "disabled" : ""}>${raw(icon("back"))} <span class="q-prev-l">Précédente</span></button>
      ${a.stance ? html`<button type="button" class="btn-text" data-nav="clear">Effacer</button>` : ""}
      <button type="button" class="btn" data-nav="${a.stance ? "next-open" : "next"}">${a.stance ? (remaining ? "Question suivante" : "Voir mes résultats") : "Passer"} ${raw(icon("arrow"))}</button>
    </div>
  </article>`;
}

function side(model, current) {
  const ranking = rankCandidates(model, store.answers);
  const answered = Object.values(store.answers).filter((a) => a?.stance).length;
  return html`<div class="card">
    <div class="perso-top"><strong>${answered} / ${model.topics.size} sujets</strong>${meter((answered / model.topics.size) * 100, { label: "Progression" })}</div>
    <div class="q-map">${model.domains.map((d) => html`<div class="q-dom"><span class="q-dom-name">${d.short}</span><div class="q-dots">${d.topics.map((t) => {
      const a = store.answer(t.id);
      return html`<button type="button" data-q="${t.id}" class="q-dot ${a.stance ? "done" : ""} ${t.id === current.id ? "cur" : ""} ${store.isPriority(t.id) ? "prio" : ""}" title="${t.title}" aria-label="${t.title}${a.stance ? " (répondu)" : ""}"></button>`;
    })}</div></div>`)}</div>
  </div>
  <div class="card live-rank">
    <h3>Proches de vos réponses</h3>
    ${ranking.ready ? html`<ol class="mini-rank">${ranking.ranked.slice(0, 3).map((r, i) => html`<li><span class="rank">${i + 1}</span><a href="#/candidat/${r.candidate.id}">${r.candidate.name}</a><b>${r.score} %</b></li>`)}</ol><a class="link-more" href="#/resultats">Top 5 et détail ${raw(icon("arrow"))}</a>` : html`<p class="small muted">Le classement apparaît après ${Math.max(0, 5 - ranking.answered)} réponse${5 - ranking.answered > 1 ? "s" : ""} de plus (hors « compromis » et « sans avis »).</p>`}
  </div>`;
}
