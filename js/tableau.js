/* Tableau de bord de « Mon espace » : tout ce que la personne a rempli,
   d'un coup d'œil, en cartes compactes qui mènent au détail.
   Lit uniquement l'état local (réponses, foyer, favoris, compagnon) : rien n'est envoyé. */
(function () {
  "use strict";
  const h = s => (typeof esc === "function" ? esc(s) : String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const has = name => typeof window[name] === "function";
  const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
  const plural = (n, one, many) => n + " " + (n > 1 ? many : one);
  const DETAILS = {
    companionToday: "Ton point du jour",
    homeFavorites: "Mes favoris",
    dashboardBadges: "Mes badges",
    priorities: "Mes sujets clés",
    trCard: "Mes données"
  };

  /* ---------- Journal personnel, facultatif et local ---------- */
  const ACTIVITY_KEY = "barometre-presidentielle-2027.activity.v1";
  const ACTIVITY_CONSENT_KEY = "barometre-presidentielle-2027.activity-enabled.v1";
  const ACTIVITY_LIMIT = 100;
  const ACTIVITY_TITLES = {
    enabled: "Journal personnel activé",
    home: "Espace personnel consulté",
    candidates: "Répertoire des personnalités consulté",
    news: "Actualité consultée",
    profil: "Simulation personnelle consultée",
    civic: "Préparation du vote consultée",
    quiz: "Questionnaire consulté",
    compare: "Comparateur consulté",
    maps: "Cartes interactives consultées",
    update: "Données et sources consultées",
    answer: "Réponse au questionnaire mise à jour",
    priority: "Importance d’un sujet ajustée",
    redline: "Ligne rouge mise à jour",
    favorite: "Favoris modifiés",
    comparison: "Sélection de comparaison modifiée",
    biography: "Fiche de personnalité consultée",
    source: "Source consultée",
    checklist: "Check-list de préparation mise à jour",
    household: "Simulation personnelle modifiée",
    daily: "Question du jour traitée",
    export: "Données personnelles exportées",
    import: "Données personnelles importées",
    answersCleared: "Réponses du questionnaire effacées",
    favoritesCleared: "Favoris effacés",
    comparisonCleared: "Sélection de comparaison effacée",
    profileReset: "Simulation personnelle réinitialisée",
    print: "Espace personnel imprimé ou enregistré"
  };
  const ACTIVITY_ALLOWED_TITLES = new Set(Object.values(ACTIVITY_TITLES));
  const ACTIVITY_NAV = new Set(["home","candidates","news","profil","civic","quiz","compare","maps","update"]);

  function activityEnabled() {
    try { return localStorage.getItem(ACTIVITY_CONSENT_KEY) === "on"; }
    catch (e) { return false; }
  }
  function readActivity() {
    try {
      const raw = JSON.parse(localStorage.getItem(ACTIVITY_KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw.filter(x => x && Number.isFinite(Number(x.at)) && ACTIVITY_ALLOWED_TITLES.has(x.title))
        .slice(-ACTIVITY_LIMIT);
    } catch (e) { return []; }
  }
  function recordActivity(kind) {
    if (!activityEnabled() || !ACTIVITY_TITLES[kind]) return;
    try {
      const entries = readActivity();
      const now = Date.now(), title = ACTIVITY_TITLES[kind], last = entries[entries.length - 1];
      if (last && last.title === title && now - Number(last.at) < 8000) return;
      entries.push({ at: now, title });
      localStorage.setItem(ACTIVITY_KEY, JSON.stringify(entries.slice(-ACTIVITY_LIMIT)));
      renderActivity();
    } catch (e) { /* Le journal reste facultatif si le stockage est indisponible. */ }
  }
  function activityDate(value) {
    return new Date(Number(value)).toLocaleString("fr-FR", {
      day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit"
    });
  }
  function activityMarkup() {
    const enabled = activityEnabled(), entries = readActivity().slice().reverse();
    const status = enabled ? "Activé sur cet appareil" : "Désactivé";
    const rows = items => items.map(item =>
      '<li><span class="tb-activity-dot" aria-hidden="true"></span><span class="tb-activity-copy"><b>' + h(item.title) + '</b><small>' + h(activityDate(item.at)) + '</small></span></li>'
    ).join("");
    const list = entries.length
      ? '<ol class="tb-activity-list">' + rows(entries.slice(0, 6)) + '</ol>' +
        (entries.length > 6 ? '<details class="tb-activity-more"><summary>Voir les ' + (entries.length - 6) + ' autres actions</summary><ol class="tb-activity-list">' + rows(entries.slice(6)) + '</ol></details>' : '')
      : '<p class="tb-activity-empty">' + (enabled
          ? "Ton journal commencera à se remplir au fil de tes prochaines actions."
          : "Active le journal pour retrouver ici les principales rubriques consultées et les actions effectuées.") + '</p>';
    const controls = enabled
      ? '<div class="tb-activity-actions"><button type="button" class="tb-activity-link" data-tb-activity-action="export" ' + (entries.length ? "" : "disabled") + '>Exporter le journal</button><button type="button" class="tb-activity-link" data-tb-activity-action="clear" ' + (entries.length ? "" : "disabled") + '>Effacer l’historique</button><button type="button" class="tb-activity-link is-muted" data-tb-activity-action="disable">Désactiver et effacer</button></div>'
      : '<button type="button" class="tb-activity-enable" data-tb-activity-action="enable">Activer mon journal <span aria-hidden="true">→</span></button>';
    return '<section class="tb-activity" aria-labelledby="tbActivityTitle"><div class="tb-activity-head"><div><span class="eyebrow">MÉMOIRE DE VOTRE ESPACE</span><h3 id="tbActivityTitle">Mon activité</h3><p>Jusqu’aux 100 dernières actions utiles pour retrouver où tu en es.</p></div><span class="tb-activity-status ' + (enabled ? "is-on" : "") + '">' + status + '</span></div>' +
      list + controls +
      '<p class="tb-activity-privacy"><span aria-hidden="true">🔒</span> Facultatif et conservé uniquement sur cet appareil. CIVIK ne journalise pas tes réponses politiques, tes notes, tes recherches, les noms consultés ni les données de ton foyer.</p></section>';
  }
  function renderActivity() {
    const root = document.getElementById("tbActivityHost");
    if (root) root.innerHTML = activityMarkup();
  }
  function enableActivity() {
    try {
      localStorage.setItem(ACTIVITY_CONSENT_KEY, "on");
      localStorage.setItem(ACTIVITY_KEY, JSON.stringify([{ at: Date.now(), title: ACTIVITY_TITLES.enabled }]));
      renderActivity();
    } catch (e) {
      try { localStorage.removeItem(ACTIVITY_CONSENT_KEY); localStorage.removeItem(ACTIVITY_KEY); } catch (ignore) {}
      alert("Le stockage local n’est pas disponible dans ce navigateur. Le journal n’a pas été activé.");
    }
  }
  function clearActivity() {
    if (!confirm("Effacer tout l’historique de ton activité sur cet appareil ?")) return;
    try { localStorage.removeItem(ACTIVITY_KEY); } catch (e) {}
    renderActivity();
  }
  function disableActivity() {
    if (!confirm("Désactiver le journal et effacer définitivement son historique sur cet appareil ?")) return;
    try {
      localStorage.removeItem(ACTIVITY_KEY);
      localStorage.removeItem(ACTIVITY_CONSENT_KEY);
    } catch (e) {}
    renderActivity();
  }
  function exportActivity() {
    const payload = {
      app: "CIVIK",
      format_version: 1,
      exported_at: new Date().toISOString(),
      note: "Historique local des catégories d’actions. Aucune réponse politique, note personnelle ou donnée de foyer n’est incluse.",
      entries: readActivity()
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "civik-journal-activite.json";
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    recordActivity("export");
  }
  function bindActivityTracking() {
    if (document.documentElement.dataset.tbActivityBound === "1") return;
    document.documentElement.dataset.tbActivityBound = "1";
    document.addEventListener("click", event => {
      const target = event.target;
      if (!target || !target.closest) return;
      const nav = target.closest("[data-ui-tab]");
      if (nav && ACTIVITY_NAV.has(nav.dataset.uiTab)) { recordActivity(nav.dataset.uiTab); return; }
      const collection = target.closest("[data-collection-action]");
      if (collection) {
        if (collection.dataset.collectionAction === "favorite") recordActivity("favorite");
        if (collection.dataset.collectionAction === "compare") recordActivity("comparison");
        return;
      }
      const localAction = target.closest("[data-local-action]");
      if (localAction) {
        if (localAction.dataset.localAction === "clear-favorites") recordActivity("favoritesCleared");
        if (localAction.dataset.localAction === "clear-compare") recordActivity("comparisonCleared");
        return;
      }
      if (target.closest("[data-importance]")) { recordActivity("priority"); return; }
      if (target.closest("[data-ui-action='export-answers']")) { recordActivity("export"); return; }
      if (target.closest("[data-ui-action='import']")) { recordActivity("import"); return; }
      if (target.closest("[data-ui-action='clear-answers']")) { recordActivity("answersCleared"); return; }
      if (target.closest("[data-ui-action='print']")) { recordActivity("print"); return; }
      if (target.closest("[data-cp-answer]")) { recordActivity("daily"); return; }
      if (target.closest("[data-pf-view]")) { recordActivity("profil"); return; }
      if (target.closest("[data-pf-couple],[data-pf-kids],[data-pf-logement],[data-pf-reset],[data-pf-ticket],[data-pf-reveal]")) {
        recordActivity(target.closest("[data-pf-reset]") ? "profileReset" : "household"); return;
      }
      if (target.closest("a.nf-source,a.nf-spotlight-link")) { recordActivity("source"); return; }
    });
    document.addEventListener("change", event => {
      const target = event.target;
      if (!target) return;
      if (target.matches && target.matches('input[name^="s_"]')) { recordActivity("answer"); return; }
      if (target.matches && target.matches('[id^="r_"]')) { recordActivity("redline"); return; }
      if (target.matches && target.matches("[data-cv-check]")) { recordActivity("checklist"); return; }
      if (target.closest && target.closest("#profilContent")) recordActivity("household");
    });
    document.addEventListener("toggle", event => {
      const target = event.target;
      if (target && target.matches && target.matches("details.person-details") && target.open) recordActivity("biography");
    }, true);
    document.addEventListener("click", event => {
      const button = event.target && event.target.closest ? event.target.closest("[data-tb-activity-action]") : null;
      if (!button) return;
      const action = button.dataset.tbActivityAction;
      if (action === "enable") enableActivity();
      else if (action === "clear") clearActivity();
      else if (action === "disable") disableActivity();
      else if (action === "export") exportActivity();
    });
  }


  /* ---------- Données ---------- */
  function quizInfo() {
    const total = typeof questions !== "undefined" ? questions.length : 40;
    const done = has("answeredCount") ? answeredCount() : 0;
    const level = has("progressLevel") ? progressLevel(done) : [0, "", "🌱"];
    const themes = typeof domains !== "undefined" && has("domainProgress")
      ? domains.map(d => { const p = domainProgress(d.id); return { name: d.name, done: p.done, total: p.total }; }) : [];
    return { done, total, level, themes };
  }
  function priorities() {
    if (typeof questions === "undefined" || typeof answers === "undefined") return { top: [], high: 0, redlines: 0 };
    const answered = questions.filter(q => answers[q.id]?.stance);
    const imp = q => Number(answers[q.id]?.importance) || 3;
    const high = answered.filter(q => imp(q) >= 4).sort((a, b) => imp(b) - imp(a));
    const redlines = answered.filter(q => answers[q.id]?.redline);
    const top = redlines.concat(high.filter(q => !answers[q.id]?.redline)).slice(0, 3);
    return { top, high: high.length, redlines: redlines.length };
  }
  function ranking() {
    if (!has("computeRanking") || typeof reference === "undefined" || !reference) return null;
    const r = computeRanking();
    const solidMin = typeof RANKING_SOLID_COMPARED !== "undefined" ? RANKING_SOLID_COMPARED : 8;
    return { comparable: r.comparable.length, top: r.ranked.filter(x => x.compared >= solidMin).slice(0, 3), solidMin };
  }
  function mapInfo() {
    if (!has("computeClassicMap") || typeof reference === "undefined" || !reference) return null;
    try {
      const m = computeClassicMap();
      if (!m.user || !m.user.fromAnswers) return { placed: false, min: m.cfg.min };
      const d = p => Math.hypot(p.x.value - m.user.x, p.y.value - m.user.y);
      const near = m.placed.slice().sort((a, b) => d(a) - d(b)).slice(0, 3);
      return { placed: true, x: m.user.x, y: m.user.y, near, others: m.placed };
    } catch (e) { return null; }
  }
  function polls() {
    if (!has("pollAverage") || typeof reference === "undefined" || !reference) return null;
    try {
      const A = pollAverage();
      if (!A || !A.rows.length) return { rows: [] };
      const d = x => x.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
      const first = new Date(A.kept[A.kept.length - 1].publication_date + "T12:00:00Z");
      return { rows: A.rows.slice(0, 5), top: Math.max(...A.rows.map(r => r.avg), 1), institutes: A.kept.length, from: d(first), to: d(A.last) };
    } catch (e) { return null; }
  }
  function favorites() {
    const all = typeof readLocalCollections === "function" ? readLocalCollections().favorites || [] : [];
    const people = all.filter(f => f.type === "candidate");
    const byId = new Map(((typeof reference !== "undefined" && reference && reference.candidates) || []).map(c => [c.id, c]));
    return { count: all.length, people: people.map(f => byId.get(f.key)).filter(Boolean).slice(0, 4), news: all.filter(f => f.type === "news").length };
  }
  function badges() {
    if (!has("badgeDefinitions")) return { won: 0, total: 0, list: [] };
    const list = badgeDefinitions().map(([icon, title, , cur, target]) => ({ icon, title, ok: cur >= target }));
    return { won: list.filter(b => b.ok).length, total: list.length, list };
  }
  const initials = name => String(name || "?").split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();

  /* ---------- Cartes ---------- */
  function card({ cls = "", tab, detail, action, icon, kicker, title, body, cta }) {
    const attr = tab ? `data-ui-tab="${tab}"` : detail ? `data-tb-detail="${detail}"` : `data-tb-action="${h(action)}"`;
    return `<button type="button" class="tb-card ${cls}" ${attr}>
      <span class="tb-kicker"><span aria-hidden="true">${icon}</span>${h(kicker)}</span>
      ${title ? `<b class="tb-title">${title}</b>` : ""}${body || ""}
      ${cta ? `<span class="tb-cta">${h(cta)} <span aria-hidden="true">→</span></span>` : ""}</button>`;
  }
  const bar = (v, max) => `<span class="tb-bar" aria-hidden="true"><i style="width:${pct(v, max)}%"></i></span>`;

  function render() {
    const root = document.getElementById("tableauBord");
    if (!root) return;
    const st = window.Compagnon && Compagnon.status ? Compagnon.status() : null;
    const q = quizInfo(), pr = priorities(), rk = ranking(), mp = mapInfo(), fav = favorites(), bd = badges();
    const foyer = window.Profil && Profil.summary ? Profil.summary() : null;
    const cards = [];

    if (st && st.step) cards.push(card({ cls: "tb-wide tb-step", action: st.step.action, icon: st.step.icon || "✦", kicker: "Ta prochaine étape", title: h(st.step.title), cta: st.step.cta || "J'y vais" }));

    cards.push(card({ tab: "quiz", icon: q.level[2], kicker: "Questionnaire",
      title: `${q.done}<small>/${q.total}</small>`,
      body: `${bar(q.done, q.total)}<span class="tb-sub">${h(q.level[1])} · ${q.themes.filter(t => t.total && t.done === t.total).length}/${q.themes.length} thèmes</span>`,
      cta: q.done === 0 ? "Commencer" : q.done < q.total ? "Continuer" : "Revoir" }));

    cards.push(card({ detail: "priorities", icon: "🎯", kicker: "Mes sujets clés",
      title: `${pr.high}<small> priorité${pr.high > 1 ? "s" : ""}</small>`,
      body: `<span class="tb-sub">${pr.redlines ? `🚩 ${plural(pr.redlines, "ligne rouge", "lignes rouges")}` : "Aucune ligne rouge"}</span>${pr.top.length ? `<span class="tb-list">${pr.top.slice(0, 2).map(x => `<span>${h(x.title)}</span>`).join("")}</span>` : ""}`,
      cta: "Détail" }));

    if (rk) {
      const body = rk.top.length
        ? `<ol class="tb-rank">${rk.top.map(r => `<li><span class="tb-av">${h(initials(r.candidate.name))}</span><span class="tb-name">${h(r.candidate.name)}</span><b>${r.score} %</b></li>`).join("")}</ol><span class="tb-note">Proximité avec tes réponses, d'après les positions sourcées. Pas une consigne de vote.</span>`
        : `<span class="tb-sub">${rk.comparable ? `Pas encore assez de sujets comparables (il en faut ${rk.solidMin}).` : "Réponds au questionnaire pour voir de qui tu es le plus proche."}</span>`;
      cards.push(card({ cls: "tb-wide", tab: "compare", icon: "⇄", kicker: "Mes proximités", body, cta: "Voir le classement complet" }));
    }

    const pl = polls();
    if (pl) {
      const fmt = v => String(v).replace(".", ",") + " %";
      const body = pl.rows.length
        ? `<span class="tb-sub">Moyenne de ${plural(pl.institutes, "institut", "instituts")} · du ${h(pl.from)} au ${h(pl.to)}</span><ol class="tb-polls">${pl.rows.map(r => `<li><span class="tb-name">${h(r.name)}</span><span class="tb-pbar" aria-hidden="true"><i style="width:${(r.avg / pl.top * 100).toFixed(1)}%"></i></span><b>${fmt(r.avg)}</b></li>`).join("")}</ol><span class="tb-note">Intentions de vote au 1er tour. Un sondage mesure un rapport de force à un moment donné, pas un résultat.</span>`
        : `<span class="tb-sub">Aucune enquête de premier tour disponible pour le moment.</span>`;
      cards.push(card({ cls: "tb-wide tb-pollcard", action: "polls", icon: "📊", kicker: "Sondages", body, cta: "Tous les sondages et leurs sources" }));
    }

    if (mp) {
      const pos = v => ((v + 1) * 50).toFixed(1);
      const body = mp.placed
        ? `<span class="tb-map" aria-hidden="true">${mp.others.map(p => `<i style="left:${pos(p.x.value)}%;top:${100 - pos(p.y.value)}%"></i>`).join("")}<b style="left:${pos(mp.x)}%;top:${100 - pos(mp.y)}%"></b></span><span class="tb-sub">Près de ${mp.near.map(p => h(p.candidate.name.split(" ").slice(-1)[0])).join(", ")}</span>`
        : `<span class="tb-sub">Encore quelques réponses en économie et société pour te placer.</span>`;
      cards.push(card({ tab: "maps", icon: "⌖", kicker: "Ma carte", body, cta: "Ouvrir" }));
    }

    if (foyer) {
      const who = (foyer.couple ? "Couple" : "Seul·e") + (foyer.enfants ? ` · ${plural(foyer.enfants, "enfant", "enfants")}` : "");
      const body = foyer.filled
        ? `<span class="tb-sub">${h(who)}</span>${foyer.ir !== null ? `<span class="tb-fig"><small>Impôt ${foyer.irConnu ? "" : "estimé"}</small><b>${h(foyer.eur(foyer.ir))}</b><small>/an</small></span>` : ""}${foyer.kept ? "" : `<span class="tb-note">Non gardé sur cet appareil</span>`}`
        : `<span class="tb-sub">Pas encore rempli. 2 minutes pour voir ce que changent les programmes pour toi.</span>`;
      cards.push(card({ tab: "profil", icon: "👪", kicker: "Mon foyer", title: foyer.filled ? "" : "", body, cta: foyer.filled ? "Voir l'impact" : "Remplir" }));
    }

    if (st) {
      const c = st.checklist;
      cards.push(card({ tab: "civic", icon: "🗳️", kicker: "Prêt·e à voter",
        title: c.total ? `${c.done}<small>/${c.total}</small>` : "—",
        body: `${c.total ? bar(c.done, c.total) : ""}<span class="tb-sub">${st.event ? `${h(st.event.emoji || "📅")} ${h(st.event.title)} · ${h(st.event.label)}` : "Calendrier en chargement"}</span>`,
        cta: "Ma check-list" }));
      if (st.daily) cards.push(card({ detail: "companionToday", icon: st.daily.answered ? "✅" : "💬", kicker: "Question du jour",
        title: h(st.daily.title),
        body: `<span class="tb-sub">${st.daily.answered ? "Répondue aujourd'hui" : "30 secondes"}${st.streak ? ` · 🔥 ${plural(st.streak, "jour", "jours")}` : ""}</span>`,
        cta: st.daily.answered ? "Mon point du jour" : "Répondre" }));
    }

    cards.push(card({ detail: "homeFavorites", icon: "☆", kicker: "Mes favoris",
      title: `${fav.count}`,
      body: fav.people.length ? `<span class="tb-avs">${fav.people.map(c => `<span class="tb-av" title="${h(c.name)}">${h(initials(c.name))}</span>`).join("")}</span>` : `<span class="tb-sub">${fav.count ? plural(fav.news, "actualité", "actualités") : "Ajoute des profils ou des actus en favoris"}</span>`,
      cta: "Voir" }));

    cards.push(card({ detail: "dashboardBadges", icon: "🏅", kicker: "Mes badges",
      title: `${bd.won}<small>/${bd.total}</small>`,
      body: `<span class="tb-badges" aria-hidden="true">${bd.list.map(b => `<span class="${b.ok ? "is-on" : ""}">${b.icon}</span>`).join("")}</span>`,
      cta: "Voir" }));

    cards.push(card({ cls: "tb-wide tb-data", detail: "trCard", icon: "📲", kicker: "Mes données",
      body: `<span class="tb-sub">Tout reste sur cet appareil. Passe-les sur ton téléphone ou ton ordinateur, ou télécharge-les.</span>`,
      cta: "Transférer ou télécharger" }));

    const days = st && st.daysToFirstRound !== null && st.daysToFirstRound >= 0 ? st.daysToFirstRound : null;
    const view = (document.getElementById("home") || {}).dataset ? document.getElementById("home").dataset.tbView : "";
    root.innerHTML = `<div class="tb-head">
        <div><span class="eyebrow">MON ESPACE</span><h2>Mon tableau de bord</h2><p>Tout ce que tu as rempli, d'un coup d'œil. Touche une carte pour le détail.</p></div>
        ${days !== null ? `<button type="button" class="tb-count" data-ui-tab="civic"><b>J-${days}</b><span>1er tour</span></button>` : ""}
      </div>
      <div class="tb-back-bar"><button type="button" class="tb-back" data-tb-back>← Mon tableau de bord</button><b class="tb-back-title">${h(DETAILS[view] || "")}</b></div>
      <div class="tb-grid">${cards.join("")}</div>
      <div id="tbActivityHost" aria-live="polite">${activityMarkup()}</div>
      <p class="tb-privacy"><span>🔒 Calculé sur cet appareil, rien n'est envoyé.</span>${window.Compagnon && Compagnon.openOnboarding ? `<button type="button" class="tb-replay" data-tb-action="onboarding"><span aria-hidden="true">💡</span> Revoir la présentation</button>` : ""}</p>`;
  }

  /* ---------- Vue détail (mobile) ---------- */
  function detailEl(id) {
    if (id === "priorities") { const p = document.querySelector("#home .dashboard-lower-grid"); return p; }
    return document.getElementById(id);
  }
  function openDetail(id, push = true) {
    const home = document.getElementById("home");
    const el = detailEl(id);
    if (!home || !el) return;
    home.querySelectorAll(".tb-shown").forEach(x => x.classList.remove("tb-shown"));
    el.classList.add("tb-shown");
    if (id === "trCard") { const r = home.querySelector(".dashboard-report-actions"); if (r) r.classList.add("tb-shown"); }
    home.classList.add("tb-detail");
    home.dataset.tbView = id;
    const t = document.querySelector("#tableauBord .tb-back-title");
    if (t) t.textContent = DETAILS[id] || "";
    if (push && window.matchMedia("(max-width:760px)").matches) { try { if (history.state && history.state.tbDetail) history.replaceState({ tbDetail: id }, ""); else history.pushState({ tbDetail: id }, ""); } catch (e) { /* ignoré */ } }
    const target = window.matchMedia("(max-width:760px)").matches ? document.getElementById("tableauBord") : el;
    target.scrollIntoView({ behavior: "auto", block: "start" });
    const back = document.querySelector("#tableauBord [data-tb-back]");
    if (back && window.matchMedia("(max-width:760px)").matches) back.focus({ preventScroll: true });
  }
  function closeDetail(fromPop, keepHistory) {
    const home = document.getElementById("home");
    if (!home || !home.classList.contains("tb-detail")) return;
    const id = home.dataset.tbView;
    home.classList.remove("tb-detail");
    home.querySelectorAll(".tb-shown").forEach(x => x.classList.remove("tb-shown"));
    delete home.dataset.tbView;
    if (!fromPop && !keepHistory && history.state && history.state.tbDetail) { try { history.back(); } catch (e) { /* ignoré */ } }
    const root = document.getElementById("tableauBord");
    if (root) root.scrollIntoView({ behavior: "auto", block: "start" });
    const card = root && root.querySelector(`[data-tb-detail="${CSS.escape(id || "")}"]`);
    if (card) card.focus({ preventScroll: true });
  }
  window.addEventListener("popstate", () => closeDetail(true));

  document.addEventListener("click", e => {
    if (!e.target.closest) return;
    const d = e.target.closest("[data-tb-detail]");
    if (d) { e.preventDefault(); openDetail(d.dataset.tbDetail); return; }
    if (e.target.closest("[data-tb-back]")) { e.preventDefault(); closeDetail(false); return; }
    const a = e.target.closest("[data-tb-action]");
    if (a) { e.preventDefault(); if (a.dataset.tbAction === "polls") { openPolls(); return; } if (window.Compagnon && Compagnon.run) Compagnon.run(a.dataset.tbAction); }
  });

  /* Ouvre la rubrique des sondages (dans Personnalités), positionnée sur la moyenne. */
  function openPolls() {
    if (has("showTab")) showTab("candidates");
    const first = document.getElementById("pollFirstTab");
    if (first && first.getAttribute("aria-selected") === "false") first.click();
    setTimeout(() => {
      const t = document.getElementById("pollFirstSnapshot");
      const block = t && (t.closest(".panel") || t);
      if (!block) return;
      block.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      const title = block.querySelector("h2");
      if (title) { title.setAttribute("tabindex", "-1"); title.focus({ preventScroll: true }); }
    }, 120);
  }

  /* ---------- Démarrage ---------- */
  function start() {
    const home = document.getElementById("home");
    if (!home) return;
    if (!document.getElementById("tableauBord")) home.insertAdjacentHTML("afterbegin", '<div id="tableauBord" class="panel tableau-bord" aria-label="Mon tableau de bord"></div>');
    home.classList.add("tb-on");
    bindActivityTracking();
    if (has("renderDashboard")) {
      const base = window.renderDashboard;
      window.renderDashboard = function () { const r = base.apply(this, arguments); try { render(); } catch (err) { console.error(err); } return r; };
    }
    if (has("showTab")) {
      const baseTab = window.showTab;
      window.showTab = function (t) {
        const fav = t === "home-favorites";
        if (fav && window.matchMedia("(max-width:760px)").matches) { const r0 = baseTab.apply(this, arguments); document.body.dataset.tab = "home"; openDetail("homeFavorites"); return r0; }
        if (t === "home") closeDetail(false, true);
        const r = baseTab.apply(this, arguments);
        document.body.dataset.tab = fav ? "home" : t;
        return r;
      };
    }
    const visible = [...document.querySelectorAll("main>section[id]")].find(x => !x.classList.contains("hidden"));
    if (visible) document.body.dataset.tab = visible.id;
    document.addEventListener("compagnon:rendu", () => { try { render(); } catch (err) { console.error(err); } });
    render();
  }
  window.Tableau = { render, openDetail, closeDetail, recordActivity };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
