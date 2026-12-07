/* Compagnon citoyen : accueil guidé, « Ton point du jour », question du jour et calendrier « Comment voter ».
   Données : data/calendrier.json (dates sourcées), data/actualites.json via NewsFeed, référentiel via `reference`.
   Tout l'état est conservé dans le stockage local de l'appareil ; rien n'est transmis.
   Dépend des globales du script principal : questions, domains, answers, tailoredChoices, choices, esc,
   getA, updateProgress, renderQuestions, snapshotProgress, celebrateProgress, selectDomain, showTab, answeredCount. */
(function () {
  "use strict";
  const CAL_URL = "./data/calendrier.json";
  const K = {
    visit: "barometre-presidentielle-2027.compagnon.visite.v1",
    onboarding: "barometre-presidentielle-2027.compagnon.accueil.v1",
    daily: "barometre-presidentielle-2027.compagnon.question-du-jour.v1",
    checklist: "barometre-presidentielle-2027.compagnon.pret-a-voter.v1"
  };
  const GOALS = {
    comprendre: { icon: "💡", label: "Comprendre un sujet", text: "Une question, des explications claires et des sources." },
    situer: { icon: "📍", label: "Construire mes repères", text: "Exprimer mes idées et découvrir mes proximités." },
    profil: { icon: "👤", label: "Voir ce qui me concerne", text: "Explorer les effets possibles des mesures sur mon foyer." },
    decouvrir: { icon: "◉", label: "Découvrir les personnalités", text: "Parcourir les profils, les idées et les programmes." },
    suivre: { icon: "📰", label: "Suivre la campagne", text: "Ce qui bouge, chaque jour, avec les sources." },
    voter: { icon: "🗳️", label: "Préparer mon vote", text: "Dates clés, inscription, procuration." }
  };
  let calendar = null;

  const h = s => (typeof esc === "function" ? esc(s) : String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const safeUrl = u => (/^https:\/\//.test(String(u || "")) ? u : "#");
  const read = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v ?? fallback; } catch (e) { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* stockage indisponible */ } };
  const ref = () => (typeof reference !== "undefined" ? reference : null);
  const qs = () => (typeof questions !== "undefined" ? questions : []);
  const ans = () => (typeof answers !== "undefined" ? answers : {});

  function localDay(date = new Date()) {
    const p = n => String(n).padStart(2, "0");
    return date.getFullYear() + "-" + p(date.getMonth() + 1) + "-" + p(date.getDate());
  }
  const today = () => localDay();
  function daysUntil(iso) {
    const [y, m, d] = String(iso).split("-").map(Number);
    const now = new Date();
    return Math.round((new Date(y, m - 1, d) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
  }
  function longDate(iso) {
    const [y, m, d] = String(iso).split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }
  function shortDate(iso) {
    const [y, m, d] = String(iso).split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  }
  function countdownLabel(n) { return n === 0 ? "Aujourd'hui" : n === 1 ? "Demain" : n > 0 ? "J-" + n : "Passé"; }
  function hash(str) { let x = 0; for (const c of str) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; }
  const srcDate = d => { const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(String(d || "")); if (!m) return ""; const mois = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]; return [m[3] ? String(Number(m[3])) : "", m[2] ? mois[Number(m[2]) - 1] : "", m[1]].filter(Boolean).join(" "); };
  function sourceLink(id, label) {
    const s = calendar && calendar.sources[id];
    const when = s && !label ? srcDate(s.date) : "";
    return s ? `<a href="${h(safeUrl(s.url))}" target="_blank" rel="noopener" title="${h(s.titre)}">${h(label || "Source")}${when ? ` · ${h(when)}` : ""} ↗</a>` : "";
  }

  /* ---------- Visites ---------- */
  const visit = (function () {
    const v = read(K.visit, {});
    const t = today();
    if (v.current !== t) { v.last = v.current || null; v.current = t; write(K.visit, v); }
    return v;
  })();

  /* ---------- Priorités et données ---------- */
  function priorityTopics() {
    const a = ans();
    return new Set(Object.keys(a).filter(id => a[id]?.stance && ((Number(a[id].importance) || 3) >= 4 || a[id].redline)));
  }
  function newsItems() { return window.NewsFeed && typeof NewsFeed.items === "function" ? NewsFeed.items() : []; }
  function nextEvent() {
    if (!calendar) return null;
    return calendar.events.filter(e => daysUntil(e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
  }
  function firstRound() { return calendar && calendar.events.find(e => e.id === "tour1"); }

  /* ---------- Prochaine étape ---------- */
  function nextStep() {
    const goal = read(K.onboarding, {}).goal;
    const done = typeof answeredCount === "function" ? answeredCount() : 0;
    const total = qs().length || 40;
    const a = ans();
    if (done === 0) {
      if (goal === "suivre") return { icon: "📰", title: "Découvre ce qui a bougé dans la campagne", text: "Les dernières annonces, résumées et sourcées. Tu pourras ensuite filtrer sur tes sujets.", cta: "Ouvrir le fil", action: "tab:news" };
      if (goal === "voter") return { icon: "🗳️", title: "Prépare ton vote en 6 étapes", text: "Inscription, procuration, dates clés : coche ce qui est fait, on garde la liste sur ton appareil.", cta: "Je suis prêt·e ?", action: "tab:civic" };
      if (goal === "profil") return { icon: "👤", title: "Découvre ce que les mesures changeraient pour ton foyer", text: "Renseigne quelques informations facultatives pour explorer des simulations indicatives et leur répartition selon les niveaux de revenus.", cta: "Voir Mon profil", action: "tab:profil" };
      if (goal === "decouvrir") return { icon: "◉", title: "Fais connaissance avec les personnalités", text: "Parcours leurs profils, leurs positions documentées et les programmes disponibles.", cta: "Voir les personnalités", action: "tab:candidates" };
      if (goal === "comprendre") return { icon: "💡", title: "Commence par la question du jour", text: "Un sujet, 30 secondes, puis une fiche claire sur ce que chaque choix implique.", cta: "Voir la question", action: "daily" };
      return { icon: "📍", title: "Construis tes repères à ton rythme", text: "Commence par un thème de 5 questions. Pas de bonne ou de mauvaise réponse : seulement ton avis.", cta: "Commencer", action: "quiz:0" };
    }
    const doms = typeof domains !== "undefined" ? domains : [];
    const open = doms.map((d, i) => ({ d, i, left: qs().filter(q => q.domain_id === d.id && !a[q.id]?.stance).length, started: qs().some(q => q.domain_id === d.id && a[q.id]?.stance) }));
    if (done < 10) {
      const target = open.find(o => o.started && o.left) || open.find(o => o.left);
      if (target) return { icon: "🔥", title: "Continue sur « " + target.d.name + " »", text: "Encore " + target.left + " sujet" + (target.left > 1 ? "s" : "") + " dans ce thème. À partir de 10 réponses, la comparaison devient parlante.", cta: "Reprendre", action: "quiz:" + target.i };
    }
    const weighted = qs().filter(q => a[q.id]?.stance && a[q.id]?.importance).length;
    if (weighted < 3) return { icon: "🎚️", title: "Dis ce qui compte le plus pour toi", text: "Indique l'importance de quelques sujets : ton point du jour et le fil d'actualité se concentreront dessus.", cta: "Choisir mes priorités", action: "quiz:" + Math.max(0, open.findIndex(o => o.started)) };
    if (done < total) return { icon: "⇄", title: "Découvre qui est proche de tes réponses", text: "Tu as répondu à " + done + " sujets sur " + total + ". Le classement compare tes choix aux positions publiques sourcées, sans consigne de vote.", cta: "Voir la comparaison", action: "tab:compare" };
    return { icon: "⌖", title: "Regarde où tu te situes sur la carte", text: "Tes 40 réponses te placent parmi les personnalités, sur l'économie, la société et cinq grands axes.", cta: "Ouvrir la carte", action: "tab:maps" };
  }

  /* ---------- Question du jour ---------- */
  function dailyState() {
    const s = read(K.daily, {});
    const t = today();
    const list = qs();
    if (s.day !== t || !list.some(q => q.id === s.topic)) {
      const pool = list.filter(q => !ans()[q.id]?.stance);
      const from = pool.length ? pool : list;
      s.day = t;
      s.topic = from.length ? from[hash(t) % from.length].id : null;
      s.revisit = !pool.length;
      s.reviewed = false;
      write(K.daily, s);
    }
    return s;
  }
  function streakInfo() {
    const s = read(K.daily, {});
    if (!s.lastAnswerDay) return 0;
    const gap = -daysUntil(s.lastAnswerDay);
    return gap <= 1 ? (s.streak || 0) : 0;
  }
  function answerDaily(topic, key) {
    const before = typeof snapshotProgress === "function" ? snapshotProgress() : null;
    getA(topic).stance = key;
    const s = read(K.daily, {});
    const t = today();
    if (s.lastAnswerDay !== t) {
      s.streak = s.lastAnswerDay && -daysUntil(s.lastAnswerDay) === 1 ? (s.streak || 0) + 1 : 1;
      s.lastAnswerDay = t;
    }
    write(K.daily, s);
    if (typeof renderQuestions === "function") renderQuestions();
    updateProgress();
    if (before && typeof celebrateProgress === "function") celebrateProgress(before, snapshotProgress());
    if (s.streak > 1 && typeof showCelebration === "function") showCelebration("🔥 " + s.streak + " jours d'affilée : belle régularité !", false);
  }
  function positionsCount(topic) {
    return (ref()?.candidates || []).filter(c => (c.positions || []).some(p => p.topic_id === topic && p.source_url)).length;
  }
  function dailyHtml() {
    const s = dailyState();
    const q = qs().find(x => x.id === s.topic);
    if (!q) return "";
    const a = ans()[q.id] || {};
    const options = (typeof tailoredChoices !== "undefined" && tailoredChoices[q.id]) || (typeof choices !== "undefined" ? choices : []);
    const streak = streakInfo();
    const head = `<div class="cp-daily-head"><span class="eyebrow">QUESTION DU JOUR · 30 S</span>${streak ? `<span class="cp-streak" title="Jours d'affilée avec une question du jour">🔥 ${streak} jour${streak > 1 ? "s" : ""}</span>` : ""}</div>
      <p class="cp-daily-domain">${h(q.domain)}</p><h3 id="cpDailyTitle" tabindex="-1">${h(q.title)}</h3><p class="cp-daily-q">${h(q.question)}</p>`;
    if (a.stance && !(s.revisit && !s.reviewed)) {
      const label = options.find(o => o[0] === a.stance)?.[1] || "Réponse enregistrée";
      const n = positionsCount(q.id);
      return `<div class="cp-daily is-done" id="cpDaily">${head}
        <div class="cp-daily-answer"><span>Ta réponse</span><b>${h(label)}</b></div>
        <div data-implication="${h(q.id)}"></div>
        <div class="cp-daily-actions">${n ? `<button type="button" class="cp-link" data-cp-action="tab:compare">${n} personnalité${n > 1 ? "s ont" : " a"} une position sourcée sur ce sujet →</button>` : ""}<button type="button" class="cp-link" data-cp-action="topic:${h(q.id)}">Nuancer ou changer ma réponse</button></div>
        <p class="cp-daily-next">Prochaine question demain. Ta réponse rejoint tes repères, sur cet appareil uniquement.</p></div>`;
    }
    const intro = s.revisit ? `<p class="cp-daily-revisit">Tu as répondu aux 40 sujets. Toujours du même avis qu'avant ? Réponds à nouveau ou garde ton choix.</p>` : "";
    return `<div class="cp-daily" id="cpDaily">${head}${intro}
      <div class="cp-options" role="group" aria-labelledby="cpDailyTitle">${options.map(([key, text]) => `<button type="button" class="cp-option${a.stance === key ? " is-current" : ""}" data-cp-answer="${h(key)}">${h(text)}</button>`).join("")}</div>
      ${s.revisit && a.stance ? `<button type="button" class="cp-link" data-cp-action="keep">Garder ma réponse</button>` : ""}</div>`;
  }

  /* ---------- Depuis ta dernière visite ---------- */
  function sinceHtml() {
    const items = newsItems();
    if (!items.length) return "";
    const prio = priorityTopics();
    const since = visit.last;
    let list = since ? items.filter(n => String(n.date || "") > since) : [];
    const firstTime = !since;
    if (!list.length) list = items.slice(0, 3);
    const mine = n => (n.topic_ids || []).some(t => prio.has(t));
    list = list.slice().sort((x, y) => Number(mine(y)) - Number(mine(x)) || String(y.date).localeCompare(String(x.date)));
    const shown = list.slice(0, 4);
    const fresh = since ? items.filter(n => String(n.date || "") > since) : [];
    const mineCount = fresh.filter(mine).length;
    const newPositions = since ? (ref()?.candidates || []).reduce((sum, c) => sum + (c.positions || []).filter(p => String(p.source_date || "") > since && p.source_date !== "non datée" && (!prio.size || prio.has(p.topic_id))).length, 0) : 0;
    let title, lead;
    if (firstTime) { title = "Les dernières nouvelles"; lead = "Reviens demain : ici, tu verras ce qui a changé depuis ta visite, en commençant par tes sujets prioritaires."; }
    else if (fresh.length) {
      title = "Depuis ta dernière visite";
      lead = (fresh.length + " actualité" + (fresh.length > 1 ? "s" : "") + " depuis le " + shortDate(since) + (prio.size ? ", dont " + mineCount + " sur tes sujets prioritaires" : "")).replace(/\.?$/, ".") + (newPositions ? " " + newPositions + " position" + (newPositions > 1 ? "s" : "") + " sourcée" + (newPositions > 1 ? "s" : "") + " ajoutée" + (newPositions > 1 ? "s" : "") + (prio.size ? " sur tes sujets" : "") + "." : "");
    } else { title = "Depuis ta dernière visite"; lead = ("Rien de nouveau depuis le " + shortDate(since)).replace(/\.?$/, ".") + " Voici les dernières actualités."; }
    const qById = id => qs().find(q => q.id === id);
    return `<div class="cp-since"><div class="cp-section-head"><div><span class="eyebrow">LE FIL POUR TOI</span><h3>${h(title)}</h3><p>${h(lead)}</p></div><button type="button" class="cp-link" data-cp-action="tab:news">Tout le fil →</button></div>
      <ul class="cp-news">${shown.map(n => `<li class="${mine(n) ? "is-mine" : ""}">${mine(n) ? '<span class="cp-mine">★ Ton sujet</span>' : ""}<a href="${h(safeUrl(n.url))}" target="_blank" rel="noopener"><b>${h(n.title)}</b></a><small>${h(n.source_title || "Source")} · ${h(n.date ? shortDate(n.date) : "")}${(n.topic_ids || []).slice(0, 2).map(t => qById(t) ? " · " + h(qById(t).title) : "").join("")}</small></li>`).join("")}</ul></div>`;
  }

  /* ---------- Bloc accueil ---------- */
  function greeting() {
    const hr = new Date().getHours();
    return hr < 5 ? "Bonsoir" : hr < 18 ? "Bonjour" : "Bonsoir";
  }
  function renderToday() {
    const root = document.getElementById("companionToday");
    if (!root) return;
    const home = document.getElementById("home");
    if (home) home.classList.add("has-companion");
    const step = nextStep();
    const ev = nextEvent();
    const t1 = firstRound();
    const t1n = t1 ? daysUntil(t1.date) : null;
    const goal = GOALS[read(K.onboarding, {}).goal];
    const keepOpen = [...root.querySelectorAll("details.impl[open]")].map(d => d.getAttribute("data-impl"));
    root.innerHTML = `<div class="cp-hello"><div class="cp-hello-main"><img class="cp-prisme" src="./assets/marque/prisme-192.png" alt="" width="72" height="68"><div><span class="eyebrow">TON POINT DU JOUR · ${h(new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }).toUpperCase())}</span>
        <h2>${greeting()} 👋</h2><p>${goal ? "Ton objectif : " + goal.icon + " " + h(goal.label.toLowerCase()) + ". " : ""}Voici ce que je te propose aujourd'hui.</p></div></div>
        ${t1n !== null && t1n >= 0 ? `<button type="button" class="cp-countdown" data-cp-action="tab:civic" aria-label="${t1n} jours avant le premier tour, voir le calendrier"><b>J-${t1n}</b><span>avant le 1er tour</span></button>` : ""}</div>
      <div class="cp-grid">
        <div class="cp-step"><span class="cp-step-icon" aria-hidden="true">${h(step.icon)}</span><span class="eyebrow">TA PROCHAINE ÉTAPE</span><h3>${h(step.title)}</h3><p>${h(step.text)}</p><button type="button" class="cp-primary" data-cp-action="${h(step.action)}">${h(step.cta)} <span aria-hidden="true">→</span></button>
          ${ev ? `<button type="button" class="cp-deadline" data-cp-action="tab:civic"><span>${h(ev.emoji)}</span><span><small>Prochaine date clé · ${h(countdownLabel(daysUntil(ev.date)))}</small><b>${h(ev.title)}</b><small>${ev.precision ? h(ev.precision) + " le " : ""}${h(longDate(ev.date))}</small></span><i aria-hidden="true">→</i></button>` : ""}
        </div>
        ${dailyHtml()}
      </div>
      ${sinceHtml()}
      <p class="cp-foot"><button type="button" class="cp-link" data-cp-action="onboarding">Revoir la présentation</button><span>🔒 Ton parcours reste sur cet appareil. Aucun compte, aucune consigne de vote.</span></p>`;
    keepOpen.forEach(id => { const d = root.querySelector(`details.impl[data-impl="${CSS.escape(id)}"]`); if (d) d.open = true; });
    if (window.Implications) Implications.refresh();
    document.dispatchEvent(new CustomEvent("compagnon:rendu"));
  }

  /* ---------- Rubrique « Voter » ---------- */
  function renderCivic() {
    const root = document.getElementById("civicContent");
    if (!root) return;
    if (!calendar) { root.innerHTML = '<p class="small">Chargement du calendrier…</p>'; return; }
    const done = read(K.checklist, {});
    const doneCount = calendar.checklist.filter(c => done[c.id]).length;
    const total = calendar.checklist.length;
    const next = nextEvent();
    const t1 = firstRound();
    const t1n = t1 ? daysUntil(t1.date) : null;
    const events = calendar.events.slice().sort((a, b) => a.date.localeCompare(b.date));
    root.innerHTML = `<div class="panel cv-hero"><div><span class="eyebrow">PRÉSIDENTIELLE 2027 · COMMENT VOTER</span><h2>Prêt·e à voter ?</h2><p>Les dates à retenir et les démarches, en clair. Chaque information renvoie à une source officielle ou de référence.</p></div>
        ${t1n !== null && t1n >= 0 ? `<div class="cv-count"><b>${t1n}</b><span>jour${t1n > 1 ? "s" : ""} avant le premier tour</span><small>${h(longDate(t1.date))}</small></div>` : ""}</div>
      <div class="cv-grid">
        <div class="panel cv-check"><div class="cp-section-head"><div><span class="eyebrow">MA CHECK-LIST</span><h3>Suis-je prêt·e à voter ?</h3><p>Coche au fur et à mesure. La liste reste sur cet appareil.</p></div><span class="cv-score">${doneCount} / ${total}</span></div>
          <div class="mini-progress cv-progress"><i style="width:${Math.round(doneCount / total * 100)}%"></i></div>
          <ul>${calendar.checklist.map(c => `<li class="${done[c.id] ? "is-done" : ""}"><label><input type="checkbox" data-cv-check="${h(c.id)}" ${done[c.id] ? "checked" : ""}><span><b>${h(c.title)}</b><small>${h(c.text)} ${sourceLink(c.source, "En savoir plus")}</small></span></label></li>`).join("")}</ul>
          ${doneCount === total ? '<p class="cv-ready">🎉 Tout est prêt. Il ne reste plus qu\'à te faire ton propre avis : Civik est là pour ça.</p>' : ""}
        </div>
        <div class="panel cv-timeline"><div class="cp-section-head"><div><span class="eyebrow">CALENDRIER</span><h3>Les dates clés</h3><p>${h(calendar.notice)}</p></div></div>
          <ol>${events.map(e => { const n = daysUntil(e.date); const state = n < 0 ? "is-past" : next && e.id === next.id ? "is-next" : ""; return `<li class="cv-ev cv-${h(e.kind)} ${state}"><span class="cv-dot" aria-hidden="true">${h(e.emoji)}</span><div><small class="cv-when">${e.precision ? h(e.precision) + " · " : ""}${h(longDate(e.date))} · <b>${h(countdownLabel(n))}</b></small><b>${h(e.title)}</b><p>${h(e.text)}</p><span class="cv-links">${e.action ? sourceLink(e.action.source, e.action.label) : ""}${sourceLink(e.source)}</span></div></li>`; }).join("")}</ol>
          <p class="small">Les débats télévisés seront ajoutés dès leur annonce officielle.</p>
        </div>
      </div>
      <div class="panel cv-faq"><span class="eyebrow">LES BASES</span><h3>Comment ça marche ?</h3>${calendar.faq.map(f => `<details><summary>${h(f.q)}</summary><p>${h(f.a)}</p></details>`).join("")}
        <p class="small">Mis à jour le ${h(longDate(calendar.updated_at))}. Une erreur ? <a href="https://github.com/johnbled/barometre-presidentielle-2027/issues" target="_blank" rel="noopener">Signale-la</a>.</p></div>`;
  }

  /* ---------- Accueil guidé : 4 cartes à faire glisser ---------- */
  let lastFocus = null;
  let obIndex = 0;
  const OB_COUNT = 4;
  const OB_VERSION = 2;
  const obPlace = (icon, name, text, tab) => `<li><button type="button" class="ob-place" data-ob-tab="${tab}"><span class="ob-ico" aria-hidden="true">${icon}</span><span><b>${name}</b><small>${text}</small></span></button></li>`;
  function onboardingSlides(goal) {
    return [
      `<div class="ob-art" aria-hidden="true"><img src="./assets/marque/prisme-192.png" alt="" width="96" height="91"></div>
        <span class="ob-kicker">1 · Bienvenue</span>
        <h2 id="obTitle0">La présidentielle 2027, en clair et à ton rythme.</h2>
        <p>CIVIK t’aide à découvrir les personnalités, comprendre les programmes et comparer les positions publiques. Tu n’as rien à remplir pour commencer : explore librement et construis tes propres repères.</p>
        <ul class="ob-chips"><li><span aria-hidden="true">⚖️</span><b>Neutre</b><small>aucune consigne de vote</small></li><li><span aria-hidden="true">🔒</span><b>Privé</b><small>pas de compte, rien n'est envoyé</small></li><li><span aria-hidden="true">📚</span><b>Sourcé</b><small>chaque info a sa source</small></li></ul>`,
      `<span class="ob-kicker">2 · Toi d'abord</span>
        <h2 id="obTitle1">Deux espaces pour mieux comprendre ton point de vue et ta situation</h2>
        <ol class="ob-fill">
          <li><span class="ob-ico" aria-hidden="true">☷</span><div><b>Le questionnaire</b><small>Exprime ton avis sur 40 sujets répartis en 8 thèmes. Tu peux répondre à ton rythme, préciser tes priorités et ajouter des nuances.</small><em>→ Tes repères, tes proximités et les comparaisons avec les positions publiques sourcées.</em></div></li>
          <li><span class="ob-ico" aria-hidden="true">€</span><div><b>Mon profil</b><small>Renseigne, si tu le souhaites, quelques éléments sur ton foyer, le logement et les revenus.</small><em>→ Les effets possibles des mesures pour ton foyer, mais aussi leur répartition entre foyers modestes, médians et aisés.</em></div></li>
        </ol>
        <p class="ob-note">🔒 Ces deux démarches sont facultatives. Les calculs se font dans ton navigateur ; certaines informations ne sont conservées sur cet appareil que si tu le demandes. <b>Mon espace</b> rassemble ta progression et tes sélections.</p>`,
      `<span class="ob-kicker">3 · Où trouver quoi</span>
        <h2 id="obTitle2">Ce que tu trouveras, et où</h2>
        <ul class="ob-places">
          ${obPlace("⌂", "Mon espace", "Ton tableau de bord : tout ce que tu as rempli.", "home")}
          ${obPlace("◉", "Personnalités", "Les fiches et positions sourcées de chacun.", "candidates")}
          ${obPlace("👤", "Mon profil", "Les effets possibles des mesures sur ton foyer et selon le niveau de revenus.", "profil")}
          ${obPlace("⇄", "Comparer", "Tes réponses face aux positions publiques documentées.", "compare")}
          ${obPlace("⌖", "Cartes", "Lire les positions sur plusieurs grands thèmes.", "maps")}
          ${obPlace("✦", "Actualité", "Ce qui bouge dans la campagne, résumé et sourcé.", "news")}
          ${obPlace("🗳️", "Préparer à voter", "Dates clés, inscription, procuration.", "civic")}
        </ul>
        <p class="ob-note ob-mobile-only">📱 Sur téléphone : la barre du bas donne accès aux rubriques principales. <b>Plus</b> regroupe Mon profil, Actualité, Voter, Cartes et les sources.</p>`,
      `<span class="ob-kicker">4 · C'est parti</span>
        <h2 id="obTitle3">Qu’aimerais-tu faire en premier ?</h2>
        <p>Il n’y a pas de parcours obligatoire. Choisis une porte d’entrée ; tu pourras explorer le reste ensuite.</p>
        <div class="ob-goals">${Object.entries(GOALS).map(([k, g]) => `<button type="button" class="ob-goal${goal === k ? " is-on" : ""}" data-ob-goal="${k}"><span aria-hidden="true">${g.icon}</span><b>${h(g.label)}</b><small>${h(g.text)}</small></button>`).join("")}</div>
        <p class="ob-note">Tu pourras revoir cette présentation depuis <b>Mon espace</b>.</p>`
    ];
  }
  function onboardingHtml(goal) {
    const slides = onboardingSlides(goal);
    return `<div class="ob-top"><div class="ob-dots" role="tablist" aria-label="Cartes de présentation">${slides.map((_, i) => `<button type="button" role="tab" data-ob-dot="${i}" aria-label="Carte ${i + 1} sur ${OB_COUNT}"><i></i></button>`).join("")}</div><button type="button" class="cp-link ob-skip" data-ob="skip">Passer</button></div>
      <div class="ob-track" tabindex="-1">${slides.map((s, i) => `<section class="ob-slide" role="group" aria-roledescription="carte" aria-label="${i + 1} sur ${OB_COUNT}" data-ob-slide="${i}">${s}</section>`).join("")}</div>
      <div class="ob-actions"><button type="button" class="cp-link ob-prev" data-ob="prev">← Retour</button><span class="ob-swipe" aria-hidden="true">Fais glisser →</span><button type="button" class="cp-primary ob-next" data-ob="next">Suivant <span aria-hidden="true">→</span></button></div>`;
  }
  function openOnboarding() {
    let dlg = document.getElementById("companionOnboarding");
    if (!dlg) {
      dlg = document.createElement("div");
      dlg.id = "companionOnboarding";
      dlg.className = "ob-backdrop";
      dlg.innerHTML = '<div class="ob-card" role="dialog" aria-modal="true" aria-labelledby="obTitle0"></div>';
      document.body.appendChild(dlg);
      dlg.addEventListener("click", onOnboardingClick);
      dlg.addEventListener("keydown", e => {
        if (e.key === "Escape") { closeOnboarding(); return; }
        if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && !e.target.closest(".ob-goals")) { e.preventDefault(); goTo(obIndex + (e.key === "ArrowRight" ? 1 : -1)); return; }
        if (e.key === "Tab") {
          const f = [...dlg.querySelectorAll("button")].filter(b => !b.closest("[inert]") && b.offsetParent !== null);
          if (!f.length) return;
          if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
        }
      });
    }
    lastFocus = document.activeElement;
    const card = dlg.querySelector(".ob-card");
    card.innerHTML = onboardingHtml(read(K.onboarding, {}).goal);
    const track = card.querySelector(".ob-track");
    let t = null;
    track.addEventListener("scroll", () => {
      clearTimeout(t);
      t = setTimeout(() => { const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); if (i !== obIndex) setIndex(i, false); }, 90);
    }, { passive: true });
    dlg.classList.add("is-open");
    document.body.classList.add("ob-lock");
    obIndex = 0;
    track.scrollLeft = 0;
    setIndex(0, true);
  }
  function setIndex(i, focus) {
    const card = document.querySelector("#companionOnboarding .ob-card");
    if (!card) return;
    obIndex = Math.max(0, Math.min(OB_COUNT - 1, i));
    card.dataset.step = obIndex;
    card.setAttribute("aria-labelledby", "obTitle" + obIndex);
    card.querySelectorAll("[data-ob-slide]").forEach((s, k) => { const on = k === obIndex; s.toggleAttribute("inert", !on); s.setAttribute("aria-hidden", on ? "false" : "true"); s.scrollTop = 0; });
    card.querySelectorAll("[data-ob-dot]").forEach((d, k) => { d.classList.toggle("is-on", k === obIndex); d.setAttribute("aria-selected", k === obIndex ? "true" : "false"); });
    const prev = card.querySelector(".ob-prev"), next = card.querySelector(".ob-next");
    prev.style.visibility = obIndex === 0 ? "hidden" : "visible";
    next.style.display = obIndex === OB_COUNT - 1 ? "none" : "";
    card.querySelector(".ob-swipe").style.visibility = obIndex === 0 ? "visible" : "hidden";
    const a = document.activeElement;
    if (!focus && (!a || !card.contains(a) || a.hidden || a.closest("[inert]"))) focus = true;
    if (focus) { const f = obIndex === OB_COUNT - 1 ? card.querySelector(".ob-goal.is-on, .ob-goal") : next; if (f) f.focus({ preventScroll: true }); }
  }
  function goTo(i) {
    const card = document.querySelector("#companionOnboarding .ob-card");
    if (!card) return;
    const target = Math.max(0, Math.min(OB_COUNT - 1, i));
    const track = card.querySelector(".ob-track");
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({ left: target * track.clientWidth, behavior: smooth ? "smooth" : "auto" });
    setIndex(target, true);
  }
  function closeOnboarding(action) {
    const s = read(K.onboarding, {});
    s.done = true;
    s.version = OB_VERSION;
    write(K.onboarding, s);
    const dlg = document.getElementById("companionOnboarding");
    if (dlg) dlg.classList.remove("is-open");
    document.body.classList.remove("ob-lock");
    renderToday();
    if (action) run(action); else if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function onOnboardingClick(e) {
    if (e.target.id === "companionOnboarding") { closeOnboarding(); return; }
    const g = e.target.closest("[data-ob-goal]");
    if (g) { const s = read(K.onboarding, {}); s.goal = g.dataset.obGoal; write(K.onboarding, s); closeOnboarding(nextStep().action); return; }
    const p = e.target.closest("[data-ob-tab]");
    if (p) { closeOnboarding("tab:" + p.dataset.obTab); return; }
    const d = e.target.closest("[data-ob-dot]");
    if (d) { goTo(Number(d.dataset.obDot)); return; }
    const b = e.target.closest("[data-ob]");
    if (!b) return;
    const v = b.dataset.ob;
    if (v === "skip") closeOnboarding();
    else if (v === "next") goTo(obIndex + 1);
    else if (v === "prev") goTo(obIndex - 1);
  }

  /* ---------- Actions ---------- */
  function run(action) {
    const [kind, arg] = String(action).split(":");
    if (kind === "tab") { showTab(arg); return; }
    if (kind === "quiz") { if (typeof selectDomain === "function") selectDomain(Number(arg) || 0); showTab("quiz"); return; }
    if (kind === "topic") { if (window.NewsFeed && NewsFeed.openTopic) NewsFeed.openTopic(arg); else showTab("quiz"); return; }
    if (kind === "onboarding") { openOnboarding(); return; }
    if (kind === "keep") { const s = read(K.daily, {}); s.reviewed = true; write(K.daily, s); renderToday(); return; }
    if (kind === "daily") {
      showTab("home");
      requestAnimationFrame(() => { const d = document.getElementById("cpDaily"); if (d) { d.scrollIntoView({ behavior: "smooth", block: "center" }); const t = document.getElementById("cpDailyTitle"); if (t) t.focus({ preventScroll: true }); } });
    }
  }
  document.addEventListener("click", e => {
    const t = e.target.closest ? e.target.closest("[data-cp-action],[data-cp-answer]") : null;
    if (!t) return;
    e.preventDefault();
    if (t.dataset.cpAnswer) {
      const s = dailyState();
      write(K.daily, Object.assign(read(K.daily, {}), { reviewed: true }));
      answerDaily(s.topic, t.dataset.cpAnswer);
      requestAnimationFrame(() => { const d = document.getElementById("cpDailyTitle"); if (d) d.focus({ preventScroll: true }); });
      return;
    }
    run(t.dataset.cpAction);
  });
  document.addEventListener("change", e => {
    const c = e.target.closest ? e.target.closest("[data-cv-check]") : null;
    if (!c) return;
    const s = read(K.checklist, {});
    if (c.checked) s[c.dataset.cvCheck] = true; else delete s[c.dataset.cvCheck];
    write(K.checklist, s);
    renderCivic();
    const again = document.querySelector(`[data-cv-check="${CSS.escape(c.dataset.cvCheck)}"]`);
    if (again) again.focus();
    if (calendar && calendar.checklist.every(x => s[x.id]) && typeof showCelebration === "function") showCelebration("🗳️ Check-list complète : tu es prêt·e à voter !", true);
  });

  /* ---------- Démarrage ---------- */
  function start() {
    if (typeof renderDashboard === "function") {
      const base = renderDashboard;
      window.renderDashboard = function () { const r = base.apply(this, arguments); try { renderToday(); } catch (err) { console.error(err); } return r; };
    }
    if (typeof showTab === "function") {
      const baseTab = showTab;
      window.showTab = function (t) { const r = baseTab.apply(this, arguments); if (t === "civic") renderCivic(); return r; };
    }
    renderToday();
    renderCivic();
    fetch(CAL_URL, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(json => { calendar = json; renderToday(); renderCivic(); })
      .catch(() => { const root = document.getElementById("civicContent"); if (root) root.innerHTML = '<p class="small">Calendrier indisponible pour le moment.</p>'; });
    const ob = read(K.onboarding, {});
    const params = new URLSearchParams(location.search);
    if (ob.version !== OB_VERSION && !params.has("sans-accueil")) setTimeout(openOnboarding, 400);
  }
  /* Synthèse pour le tableau de bord de « Mon espace ». */
  function status() {
    const t1 = firstRound(), ev = nextEvent(), d = dailyState();
    const q = qs().find(x => x.id === d.topic);
    const done = read(K.checklist, {});
    const list = calendar ? calendar.checklist : [];
    return {
      step: nextStep(), event: ev ? { title: ev.title, emoji: ev.emoji, days: daysUntil(ev.date), label: countdownLabel(daysUntil(ev.date)) } : null,
      daysToFirstRound: t1 ? daysUntil(t1.date) : null,
      daily: q ? { title: q.title, answered: Boolean(ans()[q.id]?.stance) && (!d.revisit || Boolean(d.reviewed)), revisit: Boolean(d.revisit) } : null,
      streak: streakInfo(), checklist: { done: list.filter(c => done[c.id]).length, total: list.length },
      goal: GOALS[read(K.onboarding, {}).goal] || null
    };
  }
  window.Compagnon = { render: renderToday, renderCivic, openOnboarding, status, run };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
