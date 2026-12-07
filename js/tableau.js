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
    homeFavorites: "Mes favoris",
    dashboardBadges: "Mes badges",
    priorities: "Mes sujets clés",
    trCard: "Mes données"
  };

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


    cards.push(card({ cls: "tb-quizcard", tab: "quiz", icon: q.level[2], kicker: "Questionnaire",
      title: `${q.done}<small>/${q.total}</small>`,
      body: `${bar(q.done, q.total)}<span class="tb-sub">${h(q.level[1])} · ${q.themes.filter(t => t.total && t.done === t.total).length}/${q.themes.length} thèmes</span>`,
      cta: q.done === 0 ? "Commencer" : q.done < q.total ? "Continuer" : "Revoir" }));

    cards.push(card({ cls: "tb-prioritycard", detail: "priorities", icon: "🎯", kicker: "Mes sujets clés",
      title: `${pr.high}<small> priorité${pr.high > 1 ? "s" : ""}</small>`,
      body: `<span class="tb-sub">${pr.redlines ? `🚩 ${plural(pr.redlines, "ligne rouge", "lignes rouges")}` : "Aucune ligne rouge"}</span>${pr.top.length ? `<span class="tb-list">${pr.top.slice(0, 2).map(x => `<span>${h(x.title)}</span>`).join("")}</span>` : ""}`,
      cta: "Détail" }));

    if (rk) {
      const body = rk.top.length
        ? `<ol class="tb-rank">${rk.top.map(r => `<li><span class="tb-av">${h(initials(r.candidate.name))}</span><span class="tb-name">${h(r.candidate.name)}</span><b>${r.score} %</b></li>`).join("")}</ol><span class="tb-note">Proximité avec tes réponses, d'après les positions sourcées. Pas une consigne de vote.</span>`
        : `<span class="tb-sub">${rk.comparable ? `Pas encore assez de sujets comparables (il en faut ${rk.solidMin}).` : "Réponds au questionnaire pour voir de qui tu es le plus proche."}</span>`;
      cards.push(card({ cls: "tb-wide tb-proximitycard", tab: "compare", icon: "⇄", kicker: "Mes proximités", body, cta: "Voir le classement complet" }));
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
      cards.push(card({ cls: "tb-mapcard", tab: "maps", icon: "⌖", kicker: "Ma carte", body, cta: "Ouvrir" }));
    }

    if (foyer) {
      const who = foyer.couple ? "Couple" : "Personne seule";
      const childLabel = foyer.enfants ? plural(foyer.enfants, "enfant", "enfants") : "sans enfant";
      const familyIcons = `${foyer.couple ? "👫" : "🧑"}${"🧒".repeat(Math.min(foyer.enfants || 0, 5))}`;
      const body = foyer.filled
        ? `<span class="tb-family-intro">${h(who)} <i>·</i> ${h(childLabel)}</span>
          <span class="tb-family-people" aria-hidden="true">${familyIcons}<small>Votre foyer en un coup d’œil</small></span>
          <span class="tb-family-taxbox">
            <small>Votre impôt sur le revenu · ${foyer.irConnu ? "déclaré" : "estimé"}</small>
            <strong>${h(foyer.eur(foyer.ir))}<em>/an</em></strong>
            <span>Une première mesure de votre situation fiscale</span>
          </span>
          <span class="tb-family-metrics">
            <span><small>Parts fiscales</small><b>${foyer.parts != null ? String(foyer.parts).replace(".", ",") : "—"}</b></span>
            <span><small>Logement</small><b>${h(foyer.logement || "Non précisé")}</b></span>
          </span>
          ${foyer.af !== null && foyer.af > 0 ? `<span class="tb-family-allowance"><span>Allocations familiales estimées</span><b>${h(foyer.eur(foyer.af))}<em>/mois</em></b></span>` : ""}
          <span class="tb-family-hint">Et si un programme changeait les règles ? Compare les effets possibles sur ton foyer.</span>
          ${foyer.kept ? "" : `<span class="tb-note">Profil conservé uniquement sur cet appareil</span>`}`
        : `<span class="tb-sub">Renseigne ta situation pour comprendre ce que les propositions pourraient changer dans ton quotidien.</span>
          <span class="tb-family-empty">👫　👧　👦<b>Famille, impôts, pouvoir d’achat…</b><small>Un aperçu adapté à ta situation</small></span>`;
      cards.push(card({ cls: "tb-familycard", tab: "profil", icon: "👪", kicker: "Mon foyer", body, cta: foyer.filled ? "Explorer les impacts" : "Créer mon profil" }));
    }

    if (st) {
      const c = st.checklist;
      cards.push(card({ cls: "tb-votecard", tab: "civic", icon: "🗳️", kicker: "Prêt·e à voter",
        title: c.total ? `${c.done}<small>/${c.total}</small>` : "—",
        body: `${c.total ? bar(c.done, c.total) : ""}<span class="tb-sub">${st.event ? `${h(st.event.emoji || "📅")} ${h(st.event.title)} · ${h(st.event.label)}` : "Calendrier en chargement"}</span>`,
        cta: "Ma check-list" }));
    }

    cards.push(card({ cls: "tb-favcard", detail: "homeFavorites", icon: "☆", kicker: "Mes favoris",
      title: `${fav.count}`,
      body: fav.people.length ? `<span class="tb-avs">${fav.people.map(c => `<span class="tb-av" title="${h(c.name)}">${h(initials(c.name))}</span>`).join("")}</span>` : `<span class="tb-sub">${fav.count ? plural(fav.news, "actualité", "actualités") : "Ajoute des profils ou des actus en favoris"}</span>`,
      cta: "Voir" }));

    cards.push(card({ cls: "tb-badgecard", detail: "dashboardBadges", icon: "🏅", kicker: "Mes badges",
      title: `${bd.won}<small>/${bd.total}</small>`,
      body: `<span class="tb-badges" aria-hidden="true">${bd.list.map(b => `<span class="${b.ok ? "is-on" : ""}">${b.icon}</span>`).join("")}</span>`,
      cta: "Voir" }));

    cards.push(card({ cls: "tb-wide tb-data", detail: "trCard", icon: "📲", kicker: "Mes données",
      body: `<span class="tb-sub">Tout reste sur cet appareil. Passe-les sur ton téléphone ou ton ordinateur, ou télécharge-les.</span>`,
      cta: "Transférer ou télécharger" }));

    const view = (document.getElementById("home") || {}).dataset ? document.getElementById("home").dataset.tbView : "";
    root.innerHTML = `<div class="tb-head">
        <div><span class="eyebrow">MON ESPACE</span><h2>Mon tableau de bord</h2><p>Ton point du jour, tes repères et l’actualité : tout au même endroit.</p></div>
      </div>
      <div id="companionToday" class="tb-companion-host companion-today" aria-label="Ton point du jour"></div>
      <div id="homeFeaturedNews" class="home-featured-host tb-featured-host" aria-label="À la une · dernière actualité de la campagne" aria-live="polite"></div>
      <div class="tb-back-bar"><button type="button" class="tb-back" data-tb-back>← Mon tableau de bord</button><b class="tb-back-title">${h(DETAILS[view] || "")}</b></div>
      <div class="tb-grid">${cards.join("")}</div>
      <p class="tb-privacy"><span>🔒 Calculé sur cet appareil, rien n'est envoyé.</span>${window.Compagnon && Compagnon.openOnboarding ? `<button type="button" class="tb-replay" data-tb-action="onboarding"><span aria-hidden="true">💡</span> Revoir la présentation</button>` : ""}</p>`;
    // Ces deux modules remplacent leur point de montage lors du rendu du tableau.
    // On les réinjecte ensuite, sans reconstituer de cartes redondantes.
    if (window.Compagnon && typeof window.Compagnon.render === "function") {
      window.Compagnon.render();
    }
    if (window.NewsFeed && typeof window.NewsFeed.renderFeatured === "function") {
      window.NewsFeed.renderFeatured();
    }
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
    if (window.showMobilePane) showMobilePane("candidates", "polls");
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
    render();
  }
  window.Tableau = { render, openDetail, closeDetail };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
