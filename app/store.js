// État local de la personne : réponses au questionnaire, sujets prioritaires, personnalités suivies.
// Tout reste dans le stockage local du navigateur. Les clés des réponses et des favoris sont celles
// de l'ancienne version, pour que les réponses déjà saisies soient retrouvées.

const NS = "barometre-presidentielle-2027.";
export const KEYS = {
  answers: NS + "answers.v1",
  persistence: NS + "persistence.v1",
  collections: NS + "collections.v1",
  prefs: NS + "preferences.v2",
  seen: NS + "derniere-visite.v2",
};

const listeners = new Set();
export const onChange = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const emit = (what) => listeners.forEach((fn) => fn(what));

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

let persistence = (() => {
  try {
    return localStorage.getItem(KEYS.persistence) !== "off";
  } catch {
    return false;
  }
})();

const state = {
  answers: {},
  activeDomain: 0,
  collections: { favorites: [], compare: [] },
  prefs: { priorities: [], theme: "auto", onboarded: false },
  lastVisit: null,
};

function load() {
  const saved = read(KEYS.answers, null);
  if (persistence && saved && saved.app === "barometre-presidentielle-2027" && saved.answers && typeof saved.answers === "object") {
    state.answers = saved.answers;
    if (Number.isInteger(saved.active_domain)) state.activeDomain = saved.active_domain;
  }
  const col = read(KEYS.collections, {});
  state.collections = {
    favorites: Array.isArray(col.favorites) ? col.favorites.filter((f) => f && typeof f.key === "string" && ["candidate", "news"].includes(f.type)) : [],
    compare: Array.isArray(col.compare) ? col.compare.filter((x) => typeof x === "string") : [],
  };
  state.prefs = { ...state.prefs, ...read(KEYS.prefs, {}) };
  if (!Array.isArray(state.prefs.priorities)) state.prefs.priorities = [];
  const seen = read(KEYS.seen, null);
  // Dernière visite = le dernier jour de visite avant aujourd'hui.
  const today = new Date().toISOString().slice(0, 10);
  if (!seen || seen.current !== today) {
    state.lastVisit = seen?.current || null;
    write(KEYS.seen, { previous: seen?.current || null, current: today });
  } else state.lastVisit = seen.previous || null;
}
load();

function saveAnswers() {
  if (!persistence) return;
  write(KEYS.answers, {
    app: "barometre-presidentielle-2027",
    format_version: 1,
    saved_at: new Date().toISOString(),
    active_domain: state.activeDomain,
    answers: state.answers,
  });
}

export const store = {
  get answers() { return state.answers; },
  get prefs() { return state.prefs; },
  get lastVisit() { return state.lastVisit; },
  get persistence() { return persistence; },

  answer(id) { return state.answers[id] || {}; },
  setAnswer(id, patch) {
    const next = { ...(state.answers[id] || {}), ...patch };
    Object.keys(next).forEach((k) => (next[k] === undefined || next[k] === null || next[k] === "") && delete next[k]);
    if (Object.keys(next).length) state.answers[id] = next;
    else delete state.answers[id];
    saveAnswers();
    emit("answers");
  },
  replaceAnswers(answers) {
    state.answers = answers;
    saveAnswers();
    emit("answers");
  },
  setActiveDomain(i) { state.activeDomain = i; saveAnswers(); },
  get activeDomain() { return state.activeDomain; },

  isFollowed(id) { return state.collections.favorites.some((f) => f.type === "candidate" && f.key === id); },
  followed() { return state.collections.favorites.filter((f) => f.type === "candidate").map((f) => f.key); },
  toggleFollow(id) {
    const favs = state.collections.favorites;
    const i = favs.findIndex((f) => f.type === "candidate" && f.key === id);
    if (i >= 0) favs.splice(i, 1);
    else favs.push({ type: "candidate", key: id, added_at: new Date().toISOString() });
    write(KEYS.collections, state.collections);
    emit("follow");
  },
  isSaved(id) { return state.collections.favorites.some((f) => f.type === "news" && f.key === id); },
  savedNews() { return state.collections.favorites.filter((f) => f.type === "news").map((f) => f.key); },
  toggleSaved(id) {
    const favs = state.collections.favorites;
    const i = favs.findIndex((f) => f.type === "news" && f.key === id);
    if (i >= 0) favs.splice(i, 1);
    else favs.push({ type: "news", key: id, added_at: new Date().toISOString() });
    write(KEYS.collections, state.collections);
    emit("saved");
  },

  isPriority(topic) { return state.prefs.priorities.includes(topic); },
  togglePriority(topic) {
    const p = state.prefs.priorities;
    const i = p.indexOf(topic);
    if (i >= 0) p.splice(i, 1);
    else p.push(topic);
    write(KEYS.prefs, state.prefs);
    emit("prefs");
  },
  setPref(key, value) {
    state.prefs[key] = value;
    write(KEYS.prefs, state.prefs);
    emit("prefs");
  },

  setPersistence(on) {
    persistence = on;
    try {
      localStorage.setItem(KEYS.persistence, on ? "on" : "off");
      if (on) saveAnswers();
      else localStorage.removeItem(KEYS.answers);
    } catch { /* stockage indisponible */ }
    emit("persistence");
  },

  exportPayload() {
    return {
      app: "barometre-presidentielle-2027",
      format_version: 1,
      saved_at: new Date().toISOString(),
      active_domain: state.activeDomain,
      answers: state.answers,
      collections: state.collections,
      preferences: state.prefs,
    };
  },
  importPayload(payload, validIds) {
    if (!payload || payload.app !== "barometre-presidentielle-2027" || typeof payload.answers !== "object") throw new Error("Ce fichier n’est pas une sauvegarde du baromètre.");
    const clean = {};
    for (const [id, a] of Object.entries(payload.answers || {})) {
      if (!validIds.has(id) || !a || typeof a !== "object") continue;
      const item = {};
      if (typeof a.stance === "string") item.stance = a.stance;
      const imp = Number(a.importance);
      if (Number.isInteger(imp) && imp >= 1 && imp <= 5) item.importance = imp;
      if (typeof a.note === "string") item.note = a.note.slice(0, 2000);
      if (a.redline) item.redline = true;
      clean[id] = item;
    }
    state.answers = clean;
    if (payload.collections?.favorites) state.collections.favorites = payload.collections.favorites.filter((f) => f && typeof f.key === "string");
    if (Array.isArray(payload.preferences?.priorities)) state.prefs.priorities = payload.preferences.priorities.filter((t) => validIds.has(t));
    saveAnswers();
    write(KEYS.collections, state.collections);
    write(KEYS.prefs, state.prefs);
    emit("all");
  },
  clearAll() {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith(NS)).forEach((k) => localStorage.removeItem(k));
    } catch { /* rien */ }
    state.answers = {};
    state.collections = { favorites: [], compare: [] };
    state.prefs = { priorities: [], theme: "auto", onboarded: false };
    emit("all");
  },
};
