// « Mon foyer » : simulateur indicatif (impôt, aides, niveau de vie) et effet des mesures chiffrables
// des programmes sur le foyer et sur des foyers repères. Les résultats alimentent aussi la veille.
import { html, raw, avatar, safeUrl } from "../util.js";
import { icon } from "../icons.js";
import { foyer, simulate, filled, foyerTopics, kidsOf, adultsOf, STATUTS, LOGEMENTS, eur } from "../foyer.js";
import { empty, choicesNav } from "../components.js";

const TABS = [
  ["", "Mon foyer"],
  ["programmes", "Effet des programmes"],
  ["impots", "Où vont mes impôts"],
  ["recu", "Ce que je reçois"],
];
const LEANS = {
  modestes: ["lean-modest", "Profite surtout aux foyers modestes"],
  aises: ["lean-rich", "Profite surtout aux foyers aisés"],
  egal: ["lean-even", "Effet comparable selon le revenu"],
  mixte: ["lean-even", "Plus d’euros aux aisés, plus en part du revenu aux modestes"],
  neutre: ["lean-even", "Effet faible quel que soit le revenu"],
};
const SENS = { hausse: ["up", "Hausse d’impôt"], baisse: ["down", "Baisse d’impôt"], stable: ["flat", "Pas de hausse"] };

export function view(model, { args }) {
  const tab = TABS.some(([k]) => k === (args[0] || "")) ? args[0] || "" : "";
  if (!model.foyer) return { title: "Mon foyer", html: String(empty("Les données du simulateur sont indisponibles pour le moment.")) };
  return {
    title: "Mon foyer",
    html: html`
    ${choicesNav("foyer")}
    <header class="page-head">
      <div><p class="eyebrow">Simulateur indicatif</p><h1>Et pour mon foyer, ça change quoi ?</h1>
      <p class="lede">Décrivez votre foyer, toutes les cases sont facultatives. Le site estime vos impôts et vos aides, puis l’effet des mesures chiffrables de chaque programme. Votre veille met ensuite en avant l’actualité qui vous concerne.</p></div>
      <div class="card lock">${raw(icon("info"))}<span><strong>Rien n’est envoyé.</strong> Tout est calculé dans votre navigateur.</span></div>
    </header>
    <nav class="seg big tabs-foyer" aria-label="Rubriques du simulateur">${TABS.map(([k, label]) => html`<a href="#/foyer${k ? "/" + k : ""}" class="${tab === k ? "on" : ""}" ${tab === k ? raw('aria-current="page"') : ""}>${label}</a>`)}</nav>
    <div id="ftab" data-live-foyer></div>`,
    mount(root) {
      const box = root.querySelector("#ftab");
      const draw = () => {
        box.innerHTML = String(tab === "" ? formTab(model) : tab === "programmes" ? programmesTab(model) : tab === "impots" ? impotsTab(model) : recuTab(model));
      };
      const drawSummary = () => {
        const s = box.querySelector("#fsum");
        if (s) s.innerHTML = String(summary(model));
      };
      draw();
      box.addEventListener("input", (e) => {
        const path = e.target.dataset.f;
        if (!path || e.target.type === "checkbox" || e.target.tagName === "SELECT") return;
        foyer.set(path, e.target.value);
        drawSummary();
      });
      box.addEventListener("change", (e) => {
        const path = e.target.dataset.f;
        if (!path) return;
        if (e.target.type === "checkbox") foyer.set(path, e.target.checked);
        else foyer.set(path, e.target.value);
        if (e.target.tagName === "SELECT") draw();
        else drawSummary();
      });
      box.addEventListener("click", (e) => {
        const b = e.target.closest("[data-fa]");
        if (!b) return;
        const p = foyer.profile;
        const a = b.dataset.fa;
        if (a === "couple") foyer.set("couple", b.dataset.v === "1");
        else if (a === "kid+") foyer.set("enfants", [...p.enfants, ""]);
        else if (a === "kid-") foyer.set("enfants", p.enfants.slice(0, -1));
        else if (a === "logement") foyer.set("logement", p.logement === b.dataset.v ? "" : b.dataset.v);
        else if (a === "ticket") { ticketMode = b.dataset.v; }
        else if (a === "reset") { if (confirm("Effacer toutes les informations du foyer ?")) foyer.reset(); }
        else return;
        draw();
      });
    },
  };
}

let ticketMode = "moi";

/* ---------- Onglet « Mon foyer » ---------- */
function formTab(model) {
  const p = foyer.profile;
  return html`<div class="foyer-grid">
    <section class="card foyer-form">
      <h2>Votre foyer</h2>
      <div class="seg" role="radiogroup" aria-label="Situation du foyer">
        <button type="button" role="radio" aria-checked="${!p.couple}" class="${!p.couple ? "on" : ""}" data-fa="couple" data-v="0">Seul·e</button>
        <button type="button" role="radio" aria-checked="${p.couple}" class="${p.couple ? "on" : ""}" data-fa="couple" data-v="1">En couple</button>
      </div>
      ${p.couple ? html`<p class="small muted">Calcul pour une déclaration commune (mariage ou Pacs). En union libre, chacun déclare séparément : l’impôt estimé est alors approximatif.</p>` : ""}
      <div class="kids">
        <div class="kids-head"><span>Enfants à charge</span><div class="stepper"><button type="button" data-fa="kid-" aria-label="Retirer un enfant" ${p.enfants.length ? "" : "disabled"}>−</button><b aria-live="polite">${p.enfants.length}</b><button type="button" data-fa="kid+" aria-label="Ajouter un enfant" ${p.enfants.length >= 8 ? "disabled" : ""}>+</button></div></div>
        ${p.enfants.length ? html`<div class="kids-ages">${p.enfants.map((age, i) => html`<label class="field"><span>Âge de l’enfant ${i + 1}</span><input type="number" inputmode="numeric" min="0" max="25" data-f="enfants.${i}" value="${age}" placeholder="ex. 8"></label>`)}</div>` : ""}
      </div>
      <h3>Activité et revenus</h3>
      <div class="adults">${adultsOf(p).map((a, i) => html`<fieldset class="adult"><legend>${p.couple ? `Adulte ${i + 1}` : "Vous"}</legend>
        <label class="field"><span>Âge</span><input type="number" inputmode="numeric" min="16" max="110" data-f="adultes.${i}.age" value="${a.age}" placeholder="ex. 38"></label>
        <label class="field"><span>Situation</span><select data-f="adultes.${i}.statut">${Object.entries(STATUTS).map(([k, v]) => html`<option value="${k}" ${a.statut === k ? "selected" : ""}>${v}</option>`)}</select></label>
        <label class="field wide"><span>${a.statut === "retraite" ? "Pension nette par mois" : a.statut === "independant" ? "Revenu net par mois" : "Salaire net par mois"} <small>facultatif</small></span><span class="euro"><input type="number" inputmode="decimal" min="0" step="10" data-f="adultes.${i}.net" value="${a.net}" placeholder="ex. 2 100"><i>€</i></span></label>
        ${a.statut === "salarie" ? html`<label class="switch"><input type="checkbox" data-f="adultes.${i}.partiel" ${a.partiel ? "checked" : ""}><span>Temps partiel</span></label>` : ""}
      </fieldset>`)}</div>
      <h3>Logement</h3>
      <div class="chips wrap">${Object.entries(LOGEMENTS).map(([k, v]) => html`<button type="button" class="chip chip-toggle ${p.logement === k ? "on" : ""}" aria-pressed="${p.logement === k}" data-fa="logement" data-v="${k}">${v}</button>`)}</div>
      <details class="avis" ${p.rniConnu || p.irConnu || p.autresAides ? "open" : ""}><summary>J’ai mon avis d’impôt sous la main <small class="muted">facultatif, plus précis</small></summary>
        <p class="small muted">Inutile de téléverser l’avis : recopiez un ou deux montants, ils remplacent l’estimation.</p>
        <div class="grid3">
          <label class="field"><span>Revenu fiscal de référence</span><span class="euro"><input type="number" inputmode="decimal" min="0" data-f="rniConnu" value="${p.rniConnu}" placeholder="ex. 52 000"><i>€</i></span></label>
          <label class="field"><span>Impôt sur le revenu net</span><span class="euro"><input type="number" inputmode="decimal" min="0" data-f="irConnu" value="${p.irConnu}" placeholder="ex. 2 400"><i>€</i></span></label>
          <label class="field"><span>Autres aides par mois <small>APL, prime d’activité…</small></span><span class="euro"><input type="number" inputmode="decimal" min="0" data-f="autresAides" value="${p.autresAides}" placeholder="ex. 180"><i>€</i></span></label>
        </div>
      </details>
      <div class="privacy">
        <label class="switch"><input type="checkbox" data-f="garder" ${p.garder ? "checked" : ""}><span>Garder ces informations sur cet appareil pour ma prochaine visite</span></label>
        <button type="button" class="btn-text" data-fa="reset">Tout effacer</button>
      </div>
    </section>
    <aside id="fsum" class="foyer-side">${summary(model)}</aside>
  </div>`;
}

function summary(model) {
  const sim = simulate(model);
  const { b, me, pos, P } = sim;
  const p = foyer.profile;
  const k = p.enfants.length;
  const who = (p.couple ? "Couple" : "Personne seule") + (k ? ` · ${k} enfant${k > 1 ? "s" : ""}` : " · sans enfant");
  const topics = [...foyerTopics().entries()].sort((a, c) => c[1] - a[1]).map(([id]) => model.topics.get(id)).filter(Boolean);
  const D = P.niveaux_de_vie.deciles;
  const effects = sim.rows.filter((r) => r.chiffre.length && Math.abs(r.t.mid) >= 50).sort((a, c) => Math.abs(c.t.mid) - Math.abs(a.t.mid)).slice(0, 3);
  return html`<section class="card">
      <p class="eyebrow">${who} · ${String(b.parts).replace(".", ",")} part${b.parts > 1 ? "s" : ""}</p>
      <div class="stats3">
        <div><small>Impôt sur le revenu ${b.irConnu ? "(votre avis)" : "estimé"}</small><b>${eur(b.ir)}</b><span>par an</span></div>
        <div><small>Allocations familiales</small><b>${eur(b.af / 12)}</b><span>par mois</span></div>
        <div><small>Rentrée scolaire</small><b>${eur(b.ars)}</b><span>en août</span></div>
      </div>
    </section>
    ${pos ? html`<section class="card">
      <h3>Votre place parmi les foyers</h3>
      <p class="small">Niveau de vie estimé : <strong>${eur(me.nv / 12)} par mois</strong> et par unité de consommation. Environ <strong>${pos.pct} %</strong> des personnes vivent avec moins.</p>
      <div class="decile" role="img" aria-label="Votre foyer se situe vers ${pos.pct} % de la distribution des niveaux de vie">${D.concat([null]).map((_, i) => html`<i class="${i + 1 === pos.dixieme ? "me" : ""}"></i>`)}<b style="left:${Math.min(97, Math.max(3, pos.pct))}%">Vous</b></div>
      <div class="decile-legend"><span>10 % les plus modestes</span><span>Médiane ${eur(D[4] / 12)}/mois</span><span>10 % les plus aisés</span></div>
    </section>` : ""}
    <section class="card">
      <h3>Ce qui change dans votre veille</h3>
      ${filled() ? html`<p class="small">Ces sujets remontent dans « Ma veille » et l’actualité :</p><div class="chips wrap">${topics.map((t) => html`<a class="chip chip-topic" href="#/sujet/${t.id}">${t.title}</a>`)}</div>
        ${effects.length ? html`<p class="small" style="margin-top:12px">Mesures chiffrées qui changeraient le plus votre budget (estimation annuelle) :</p><ul class="effects">${effects.map((r) => html`<li><a href="#/candidat/${r.c.id}">${avatar(r.c, "xs")}<span>${r.c.name}</span></a><b class="${r.t.mid >= 0 ? "pos" : "neg"}">${r.t.lo !== r.t.hi ? "≈ " : r.t.upTo ? "≤ " : ""}${eur(r.t.mid, true)}</b></li>`)}</ul>` : ""}
        <a class="link-more" href="#/foyer/programmes">Voir l’effet de tous les programmes ${raw(icon("arrow"))}</a>` : html`<p class="small muted">Indiquez au moins un revenu ou vos enfants : la veille mettra en avant les sujets qui touchent votre foyer (impôts, famille, retraites, logement…).</p>`}
    </section>`;
}

/* ---------- Onglet « Effet des programmes » ---------- */
function programmesTab(model) {
  const sim = simulate(model);
  const F = model.foyer;
  const lastName = (n) => String(n).split(" ").slice(1).join(" ").replace(/^(de|d'|du)\s+/i, "").toLocaleLowerCase("fr");
  const rows = [...sim.rows].sort((a, b) => lastName(a.c.name).localeCompare(lastName(b.c.name), "fr"));
  const isFilled = filled();
  return html`
    <div class="notice-box"><strong>Simulations indicatives.</strong> Seules les mesures assez précises pour être chiffrées sont calculées : un ordre de grandeur, pas une promesse. Leur financement et leurs effets sur les prix, l’emploi ou les services publics ne sont pas comptés. Personnalités classées par ordre alphabétique.</div>
    ${isFilled ? "" : html`<div class="empty"><p>Renseignez au moins un revenu ou vos enfants pour voir des montants pour votre foyer. Les comparaisons entre foyers repères restent visibles.</p><a class="btn" href="#/foyer">Décrire mon foyer</a></div>`}
    <div class="prog-list">${rows.map((r) => progCard(model, r, sim, isFilled))}</div>
    <p class="small muted">${F.notice} Barèmes et mesures : <a href="./data/foyer.json" target="_blank" rel="noopener">data/foyer.json</a>.</p>`;
}

function range(r) {
  if (!r) return "";
  if (r.chiffre === false) return html`<span class="val na">Non chiffrable</span>`;
  const lo = Math.round(r.min);
  const hi = Math.round(r.max);
  const cls = hi > 0 ? "pos" : hi < 0 ? "neg" : "zero";
  if (r.upTo) return html`<span class="val ${cls}">jusqu’à ${eur(hi, true)}<small>/an</small></span>`;
  if (lo !== hi) return html`<span class="val ${cls}">${lo === 0 ? "de 0 à " + eur(hi, true) : eur(lo, true) + " à " + eur(hi, true)}<small>/an</small></span>`;
  return html`<span class="val ${cls}">${eur(hi, true)}<small>/an</small></span>`;
}

function srcLink(model, id, label) {
  const s = model.foyer.sources?.[id];
  if (!s || !safeUrl(s.url)) return "";
  return html`<a href="${safeUrl(s.url)}" target="_blank" rel="noopener">${label || s.titre} ${raw(icon("external"))}</a>`;
}

function progCard(model, r, sim, isFilled) {
  const { c, t, compare, autres, lean, chiffre } = r;
  const AF = model.foyer.autres_mesures_fiscales || { cibles: {} };
  const total = chiffre.length && isFilled ? range({ min: t.lo, max: t.hi, upTo: t.upTo }) : html`<span class="val na">${chiffre.length ? "—" : "Pas de montant chiffrable"}</span>`;
  const meRow = { id: "toi", label: "Votre foyer", def: sim.pos ? `vers ${sim.pos.pct} % de la distribution` : "", t, dispo: sim.me.dispo };
  const all = isFilled ? [...compare] : compare;
  if (isFilled) {
    const at = sim.pos ? all.findIndex((x) => x.nvRef > sim.me.nv) : -1;
    all.splice(at < 0 ? all.length : at, 0, meRow);
  }
  const max = Math.max(1, ...all.map((x) => Math.abs(x.t.mid)));
  const L = lean ? LEANS[lean] : null;
  return html`<details class="card prog">
    <summary>${avatar(c, "md")}<span class="prog-name"><strong>${c.name}</strong><small>${c.party || ""}</small>${L ? html`<span class="lean ${L[0]}">${L[1]}</span>` : ""}</span><span class="prog-total"><small>${isFilled && chiffre.length ? "Pour votre foyer" : ""}</small>${total}</span></summary>
    <div class="prog-body">
      ${r.any ? html`<h4>Effet cumulé des mesures chiffrées, selon le niveau de vie</h4>
        <ul class="cmp">${all.map((x) => html`<li class="${x.id === "toi" ? "me" : ""}"><span class="cmp-label"><b>${x.label}</b><small>${x.def}</small></span><span class="cmp-bar"><i class="${x.t.mid < 0 ? "neg" : ""}" style="width:${((Math.abs(x.t.mid) / max) * 100).toFixed(1)}%"></i></span><span class="cmp-val">${x.t.lo !== x.t.hi ? "≈ " : x.t.upTo ? "≤ " : ""}${eur(x.t.mid, true)}<small>${x.dispo > 0 ? ((x.t.mid / x.dispo) * 100).toFixed(1).replace(".", ",") + " % du revenu" : ""}</small></span></li>`)}</ul>
        <p class="small muted">Solde annuel estimé des seules mesures chiffrables, pour des foyers de même composition à différents niveaux de vie.</p>` : ""}
      ${t.res.length ? html`<h4>Mesures prises en compte</h4><ul class="measures">${t.res.map(({ m, r: res }) => html`<li><div><span class="tag">${m.theme}</span><strong>${m.titre}</strong><p>${m.texte}</p>${res?.detail ? html`<p class="small muted">${res.detail}</p>` : ""}<p class="small">${srcLink(model, m.source, "Source")}</p></div>${isFilled ? range(res) : ""}</li>`)}</ul>` : ""}
      ${autres.length ? html`<h4>Qui paie, qui gagne ? <small class="muted">non chiffré</small></h4><ul class="measures">${autres.map((x) => html`<li><div><span class="sens ${SENS[x.sens]?.[0] || ""}">${SENS[x.sens]?.[1] || x.sens}</span><strong>${x.titre}</strong><p class="small muted">Vise ${AF.cibles?.[x.cible] || x.cible} · ${srcLink(model, x.source, "Source")}</p></div></li>`)}</ul>` : ""}
      <a class="link-more" href="#/candidat/${c.id}">Fiche de ${c.name} ${raw(icon("arrow"))}</a>
    </div>
  </details>`;
}

/* ---------- Onglet « Où vont mes impôts » ---------- */
function impotsTab(model) {
  const sim = simulate(model);
  const P = model.foyer.parametres;
  const D = P.depenses_publiques;
  const total = D.postes.reduce((s, x) => s + x.md, 0);
  const mien = Math.round(sim.b.ir);
  const mode = ticketMode === "moi" && mien > 0 ? "moi" : "1000";
  const montant = mode === "moi" ? mien : 1000;
  const maxPct = Math.max(...D.postes.map((x) => x.md / total));
  return html`<div class="foyer-grid">
    <section class="card ticket">
      <div class="seg" role="group" aria-label="Montant">
        <button type="button" data-fa="ticket" data-v="moi" class="${mode === "moi" ? "on" : ""}" ${mien > 0 ? "" : "disabled"}>Mon impôt${mien > 0 ? ` (${eur(mien)})` : ""}</button>
        <button type="button" data-fa="ticket" data-v="1000" class="${mode === "1000" ? "on" : ""}">Pour 1 000 €</button>
      </div>
      <h2>Où va ${mode === "moi" ? "votre impôt" : "1 000 € d’argent public"} ?</h2>
      <ul class="bars ticket-bars">${D.postes.map((x) => html`<li><span class="bar-label"><span aria-hidden="true">${x.emoji}</span> ${x.label}<small>${x.detail}</small></span><span class="bar-track"><span style="width:${((x.md / total / maxPct) * 100).toFixed(1)}%"></span></span><b>${eur((montant * x.md) / total)}</b></li>`)}</ul>
      <p class="small muted">Répartition des dépenses publiques ${D.annee}, toutes administrations (État, Sécurité sociale, collectivités) : ${D.total_md.toLocaleString("fr-FR")} Md€. ${srcLink(model, D.source, "Source Insee")}</p>
    </section>
    <aside class="foyer-side"><section class="card"><h3>À savoir</h3>
      <p class="small">${mien > 0 ? `L’impôt sur le revenu (${P.ir_total_md ? P.ir_total_md + " Md€ par an" : ""}) ne finance qu’une partie de la dépense publique : TVA, CSG, cotisations et taxes y contribuent aussi.` : "Pas d’impôt sur le revenu estimé ? Vous contribuez quand même : la TVA, la CSG ou les taxes sur l’énergie financent aussi ces dépenses."}</p>
      <p class="small">${P.redistribution?.texte || ""} ${P.redistribution ? srcLink(model, P.redistribution.source, "Insee") : ""}</p>
    </section></aside>
  </div>`;
}

/* ---------- Onglet « Ce que je reçois » ---------- */
function recuTab(model) {
  const sim = simulate(model);
  const b = sim.b;
  const S = model.foyer.parametres.services_recus;
  const p = foyer.profile;
  const kids = kidsOf(p);
  const persons = (p.couple ? 2 : 1) + kids.length;
  const sante = persons * S.sante_par_habitant * S.sante_part_publique;
  const ecole = kids.map((a) => (a === null ? null : a >= 3 && a <= 10 ? ["École maternelle ou élémentaire", S.eleve.premier_degre] : a >= 11 && a <= 14 ? ["Collège", S.eleve.college] : a >= 15 && a <= 17 ? ["Lycée", S.eleve.lycee] : null)).filter(Boolean);
  const ecoleTotal = ecole.reduce((s, x) => s + x[1], 0);
  const autres = (Number(p.autresAides) || 0) * 12;
  const argent = b.af + b.ars + autres;
  const nature = sante + ecoleTotal;
  const row = (label, montant, note) => html`<li><span><strong>${label}</strong><small>${note}</small></span><b>${eur(montant)}</b></li>`;
  return html`<section class="card recu-hero"><p class="eyebrow">Ce que votre foyer reçoit, en moyenne</p><h2>${eur(argent + nature)} <small class="muted">par an</small></h2><p>${eur(argent)} versés en argent et environ ${eur(nature)} en services publics (soins, école).</p></section>
  <div class="foyer-grid even">
    <section class="card"><h3>En argent</h3><ul class="recu">
      ${row("Allocations familiales", b.af, kids.length >= 2 ? eur(b.af / 12) + " par mois" : "Versées à partir de 2 enfants")}
      ${row("Allocation de rentrée scolaire", b.ars, "Enfants de 6 à 18 ans, sous plafond de ressources")}
      ${autres ? row("Autres aides indiquées", autres, eur(autres / 12) + " par mois") : ""}
    </ul><p class="small muted">Aides au logement, prime d’activité, bourses : estimation officielle sur <a href="https://www.mesdroitssociaux.gouv.fr/" target="_blank" rel="noopener">mesdroitssociaux.gouv.fr</a>.</p></section>
    <section class="card"><h3>En services publics</h3><ul class="recu">
      ${row("Soins pris en charge", sante, `${persons} personne${persons > 1 ? "s" : ""} × ${eur(S.sante_par_habitant * S.sante_part_publique)} en moyenne`)}
      ${ecole.map((x) => row(x[0], x[1], "Dépense moyenne par élève et par an, " + S.eleve.annee))}
    </ul><p class="small muted">Moyennes nationales (DREES, DEPP). ${srcLink(model, S.eleve.source, "Source DEPP")}</p></section>
  </div>`;
}
