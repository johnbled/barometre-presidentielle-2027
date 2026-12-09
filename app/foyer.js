// Profil du foyer (simulateur « Mon foyer ») : saisie, conservation facultative, synthèses.
// Rien n'est envoyé. Le profil reste en mémoire pendant la visite ; il n'est gardé sur l'appareil
// que si la case « Garder ces informations » est cochée (même clé que l'ancienne version).
import { Calc, activeAdults, kidsSorted } from "./foyer-calc.js";

const KEY = "barometre-presidentielle-2027.profil-foyer.v1";
const listeners = new Set();
export const onFoyerChange = (fn) => (listeners.add(fn), () => listeners.delete(fn));

export const STATUTS = { salarie: "Salarié·e", independant: "Indépendant·e", retraite: "Retraité·e", sans_emploi: "Sans emploi", etudiant: "Étudiant·e" };
export const LOGEMENTS = { locataire: "Locataire", proprietaire: "Propriétaire", accedant: "Propriétaire avec un crédit", heberge: "Hébergé·e" };

export function defaultProfile() {
  return { couple: true, adultes: [{ age: "", statut: "salarie", net: "", partiel: false }, { age: "", statut: "salarie", net: "", partiel: false }], enfants: [], logement: "", rniConnu: "", irConnu: "", autresAides: "", garder: true };
}

let profile = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved && typeof saved === "object") return { ...defaultProfile(), ...saved, adultes: Array.isArray(saved.adultes) && saved.adultes.length ? saved.adultes : defaultProfile().adultes, enfants: Array.isArray(saved.enfants) ? saved.enfants : [] };
  } catch { /* rien */ }
  return defaultProfile();
})();

function persist() {
  try {
    if (profile.garder) localStorage.setItem(KEY, JSON.stringify(profile));
    else localStorage.removeItem(KEY);
  } catch { /* stockage indisponible */ }
}

export const foyer = {
  get profile() { return profile; },
  set(path, value) {
    const keys = path.split(".");
    let o = profile;
    for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
    o[keys[keys.length - 1]] = value;
    if (path === "couple" && value && profile.adultes.length < 2) profile.adultes.push({ age: "", statut: "salarie", net: "", partiel: false });
    persist();
    listeners.forEach((fn) => fn(path));
  },
  reset() {
    profile = defaultProfile();
    persist();
    listeners.forEach((fn) => fn("reset"));
  },
};

export const adultsOf = (p = profile) => activeAdults(p);
export const kidsOf = (p = profile) => kidsSorted(p);

export function filled(p = profile) {
  return activeAdults(p).some((a) => Number(a.net) > 0) || Number(p.rniConnu) > 0 || Number(p.irConnu) > 0 || p.enfants.length > 0;
}

/** Sujets du questionnaire qui concernent directement le foyer, avec un poids de 0 à 1. */
export function foyerTopics(p = profile) {
  if (!filled(p)) return new Map();
  const adults = activeAdults(p);
  const t = new Map([["impots_menages", 0.7]]);
  const working = adults.some((a) => a.statut === "salarie" || a.statut === "independant");
  if (working) { t.set("salaires", 0.8); t.set("temps_travail", 0.5); }
  if (adults.some((a) => a.statut === "retraite")) t.set("retraites", 1);
  else if (adults.some((a) => Number(a.age) >= 50)) t.set("retraites", 0.8);
  else t.set("retraites", 0.4);
  if (adults.some((a) => a.statut === "sans_emploi")) t.set("chomage", 1);
  else if (adults.some((a) => a.statut === "salarie")) t.set("chomage", 0.3);
  if (adults.some((a) => a.statut === "etudiant")) t.set("enseignement_superieur", 0.8);
  if (adults.some((a) => a.statut === "independant")) t.set("impots_entreprises", 0.5);
  const kids = kidsSorted(p);
  if (kids.length) {
    t.set("famille", 1);
    if (kids.some((a) => a === null || (a >= 3 && a <= 17))) t.set("ecole", 0.7);
    if (kids.some((a) => a !== null && a >= 17)) t.set("enseignement_superieur", Math.max(t.get("enseignement_superieur") || 0, 0.6));
  }
  if (p.logement === "locataire" || p.logement === "accedant" || p.logement === "heberge") t.set("logement", 0.9);
  else if (p.logement) t.set("logement", 0.4);
  return t;
}

/** Bilan du foyer et effet estimé des mesures chiffrables, personnalité par personnalité. */
export function simulate(model, p = profile) {
  const F = model.foyer;
  if (!F) return null;
  const P = F.parametres;
  const b = Calc.bilan(P, p);
  const me = Calc.contexte(P, p);
  const pos = filled(p) && me.nv > 0 ? Calc.positionDecile(P, me.nv) : null;
  const refs = Calc.foyersDeComparaison(P, p);
  const AF = F.autres_mesures_fiscales || { liste: [], cibles: {} };
  const rows = model.candidates
    .filter((c) => c.status !== "retiré")
    .map((c) => {
      const mesures = F.mesures.filter((m) => m.candidate_id === c.id);
      const t = Calc.totalCandidat(P, mesures, p, me.ctx);
      const compare = refs.map((f) => ({ id: f.id, label: f.label, def: f.def, dispo: f.dispo, nvRef: f.nv, t: Calc.totalCandidat(P, mesures, f.profil, f.ctx) }));
      const autres = AF.liste.filter((x) => x.candidate_id === c.id);
      const any = compare.some((r) => r.t.n) || t.n;
      return { c, t, compare, autres, any, lean: any ? Calc.lecture(compare[1], compare[3]) : null, chiffre: t.res.filter((x) => x.r.chiffre !== false) };
    })
    .filter((x) => x.t.res.length || x.any || x.autres.length);
  return { b, me, pos, refs, rows, P };
}

/** Résumé utilisé par la veille : sujets concernés et personnalités dont les mesures touchent le plus le foyer. */
export function foyerSignals(model) {
  if (!filled() || !model.foyer) return { filled: false, topics: new Map(), effects: [] };
  const sim = simulate(model);
  const effects = sim.rows
    .filter((r) => r.chiffre.length && Math.abs(r.t.mid) >= 50)
    .map((r) => ({ id: r.c.id, name: r.c.name, mid: r.t.mid, lo: r.t.lo, hi: r.t.hi, upTo: r.t.upTo }))
    .sort((a, b) => Math.abs(b.mid) - Math.abs(a.mid));
  return { filled: true, topics: foyerTopics(), effects, sim };
}

export const eur = Calc.eur;
