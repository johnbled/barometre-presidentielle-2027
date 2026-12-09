// Calculs du simulateur « Mon foyer » (sans DOM) : impôt sur le revenu, allocations, niveau de vie,
// effet des mesures chiffrables des programmes. Repris tel quel de js/profil.js (ancienne interface),
// sous forme de module. Vérifié par scripts/check-foyer.mjs.
/* eslint-disable */
const round = n => Math.round(n);
const ageOf = v => (v === "" || v == null || isNaN(Number(v)) ? null : Number(v));
/* Enfants du plus âgé au plus jeune ; un âge non renseigné vaut null (compté dans les parts, ignoré pour les règles d'âge). */
function kidsSorted(p) { return (p.enfants || []).map(ageOf).filter(a => a === null || (a >= 0 && a < 26)).sort((a, b) => (b ?? -1) - (a ?? -1)); }
function isParentIsole(p) { return !p.couple && kidsSorted(p).length > 0; }
function baseParts(p) { return p.couple ? 2 : 1; }
function parts(p, opts = {}) {
  const n = kidsSorted(p).length;
  let x = baseParts(p);
  for (let i = 0; i < n; i++) x += i < 2 ? 0.5 : 1;
  if (opts.partPleine2e && n >= 2) x += 0.5;
  if (isParentIsole(p)) x += 0.5;
  return x;
}
function impotBareme(P, revenu, nbParts, tranches) {
  if (revenu <= 0) return 0;
  const q = revenu / nbParts;
  let prev = 0, t = 0;
  for (const [plafond, taux] of tranches || P.ir.tranches) {
    const haut = plafond == null ? Infinity : plafond;
    if (q > prev) t += (Math.min(q, haut) - prev) * taux;
    prev = haut;
  }
  return t * nbParts;
}
function adultIncome(P, a) {
  const net = Math.max(0, Number(a.net) || 0) * 12;
  if (a.statut === "salarie") {
    const brut = net * P.ir.net_imposable_sur_net_paye;
    const ab = P.ir.abattement_salaires;
    return brut > 0 ? Math.max(0, brut - Math.min(ab.max, Math.max(ab.min, brut * ab.taux))) : 0;
  }
  if (a.statut === "independant") return net;
  if (a.statut === "retraite") return net * P.ir.net_imposable_sur_net_paye; /* abattement appliqué au niveau du foyer */
  return 0;
}
function revenuImposable(P, p) {
  const adults = (p.adultes || []).slice(0, p.couple ? 2 : 1);
  const per = adults.map(a => adultIncome(P, a));
  const pensions = adults.reduce((s, a, i) => s + (a.statut === "retraite" ? per[i] : 0), 0);
  let total = per.reduce((s, x) => s + x, 0);
  if (pensions > 0) { const ab = P.ir.abattement_pensions; total -= Math.min(pensions, Math.min(ab.max, Math.max(ab.min, pensions * ab.taux))); }
  const known = Number(p.rniConnu);
  if (p.rniConnu !== "" && p.rniConnu != null && known >= 0) return { total: known, per, connu: true };
  return { total: Math.max(0, total), per, connu: false };
}
function impot(P, p, opts = {}) {
  const R = opts.revenu != null ? opts.revenu : revenuImposable(P, p).total;
  const full = parts(p, opts), base = baseParts(p);
  const tFull = impotBareme(P, R, full, opts.tranches), tBase = impotBareme(P, R, base, opts.tranches);
  const halves = Math.round((full - base) * 2);
  let plafond;
  if (isParentIsole(p)) plafond = P.ir.plafond_parent_isole + Math.max(0, halves - 2) * P.ir.plafond_demi_part;
  else plafond = halves * P.ir.plafond_demi_part;
  let ir = Math.max(tFull, tBase - plafond);
  const d = P.ir.decote, seuil = p.couple ? d.seuil_couple : d.seuil_seul, forfait = p.couple ? d.forfait_couple : d.forfait_seul;
  if (ir < seuil) ir = Math.max(0, ir - Math.max(0, forfait - d.taux * ir));
  if (ir < 61) ir = 0; /* seuil de mise en recouvrement */
  return Math.floor(ir);
}
function impotRetenu(P, p) {
  const connu = Number(p.irConnu);
  if (p.irConnu !== "" && p.irConnu != null && connu >= 0) return { montant: connu, connu: true, estime: impot(P, p) };
  const e = impot(P, p);
  return { montant: e, connu: false, estime: e };
}
function allocationsFamiliales(P, p, R) {
  const A = P.allocations_familiales;
  const kids = kidsSorted(p).filter(a => a === null || a <= A.age_max);
  const n = kids.length;
  if (n < 2) return 0;
  let m = A.deux_enfants + (n - 2) * A.par_enfant_sup;
  kids.forEach((age, i) => { if (age !== null && age >= 14 && !(n === 2 && i === 0)) m += A.majoration_14; });
  const extra = (n - 2) * A.plafond_par_enfant_sup;
  const f = R <= A.plafond_taux_plein_2 + extra ? 1 : R <= A.plafond_taux_median_2 + extra ? 0.5 : 0.25;
  return m * f * 12;
}
function ars(P, p, R) {
  const A = P.ars, kids = kidsSorted(p);
  if (!kids.length) return 0;
  if (R > A.plafond_1 + (kids.length - 1) * A.plafond_par_enfant_sup) return 0;
  return kids.reduce((s, a) => s + (a >= 6 && a <= 10 ? A.montants["6-10"] : a >= 11 && a <= 14 ? A.montants["11-14"] : a >= 15 && a <= 18 ? A.montants["15-18"] : 0), 0);
}
function smicNet(P) { return P.smic.net_mensuel; }
function activeAdults(p) { return (p.adultes || []).slice(0, p.couple ? 2 : 1); }

/* Chaque mesure renvoie null (non concernée) ou { min, max, upTo, detail, chiffre:false si non chiffrable } en € par an. */
function mesure(P, m, p, ctx) {
  const kids = kidsSorted(p), adults = activeAdults(p), prm = m.params || {};
  const salaries = adults.filter(a => a.statut === "salarie");
  switch (m.type) {
    case "ir_part_pleine_2e_enfant": {
      if (kids.length < 2) return null;
      const avec = impot(P, p, { partPleine2e: true, revenu: ctx.R });
      const g = Math.max(0, ctx.irEstime - avec);
      return { min: g, max: g, detail: g > 0 ? `Impôt estimé : ${eur(ctx.irEstime)} → ${eur(avec)}` : "Ton impôt estimé est déjà nul ou n'est pas modifié." };
    }
    case "ir_exo_moins_30": {
      const jeunes = adults.map((a, i) => ({ a, i })).filter(x => Number(x.a.age) > 0 && Number(x.a.age) <= prm.age_max);
      if (!jeunes.length) return null;
      if (ctx.irEstime <= 0) return { min: 0, max: 0, detail: "Ton impôt estimé est déjà nul." };
      const plafond = prm.plafond_smic * smicNet(P) * 12;
      const eligibles = jeunes.filter(x => (Number(x.a.net) || 0) * 12 <= plafond);
      if (!eligibles.length) return { min: 0, max: 0, detail: "Revenus au-dessus de 4 SMIC." };
      const totalPer = ctx.per.reduce((s, x) => s + x, 0);
      const share = adults.length === eligibles.length ? 1 : totalPer > 0 ? eligibles.reduce((s, x) => s + ctx.per[x.i], 0) / totalPer : 0;
      if (!share && !(adults.length === eligibles.length)) return { chiffre: false, detail: "Indique le salaire de chaque adulte pour estimer la part concernée." };
      const g = ctx.irEstime * share;
      return { min: g, max: g, detail: share < 1 ? `Part des revenus du foyer concernée : ${Math.round(share * 100)} %` : "Tout le foyer a moins de 30 ans." };
    }
    case "ir_bareme": {
      if (!(ctx.R > 0)) return null;
      const apres = impot(P, p, { tranches: prm.tranches, revenu: ctx.R });
      const g = ctx.irEstime - apres;
      return { min: g, max: g, detail: `Impôt estimé : ${eur(ctx.irEstime)} → ${eur(apres)}${g < 0 ? " (hausse)" : g > 0 ? " (baisse)" : ""}` };
    }
    case "prime_par_salarie": {
      if (!salaries.length) return null;
      const g = salaries.length * prm.montant_an;
      return { min: g, max: g, detail: `${salaries.length} salarié·e${salaries.length > 1 ? "s" : ""} dans le foyer` };
    }
    case "revenu_familial": {
      const mineurs = kids.filter(a => a === null || a <= prm.age_max);
      if (!mineurs.length) return null;
      let mensuel = 0;
      mineurs.forEach((_, i) => { mensuel += prm.par_enfant_mois * (i + 1 >= prm.rang_double ? 2 : 1); });
      const brut = mensuel * 12, g = brut - ctx.af;
      return { min: g, max: g, upTo: true, detail: `${eur(mensuel)} par mois versés, moins ${eur(ctx.af)} d'allocations familiales estimées aujourd'hui` };
    }
    case "ir_zero_naissance": {
      if (!kids.some(a => a !== null && a <= prm.age_max)) return null;
      if (!adults.some(a => a.statut === "salarie" || a.statut === "independant")) return { chiffre: false, detail: "La mesure vise les familles qui travaillent." };
      if (ctx.irEstime <= 0) return { min: 0, max: 0, detail: "Ton impôt estimé est déjà nul." };
      const lo = Math.min(prm.reduction_aises, ctx.irEstime);
      const D = P.niveaux_de_vie && P.niveaux_de_vie.deciles;
      if (D && ctx.nv > 0) {
        /* Classes moyennes : du 4e au 6e dixième et début du 7e (lu ici jusqu'au milieu du 7e dixième). */
        if (ctx.nv > D[2] && ctx.nv <= (D[5] + D[6]) / 2) return { min: ctx.irEstime, max: ctx.irEstime, detail: "Chaque année jusqu'aux 3 ans de l'enfant. Ton niveau de vie estimé te place parmi les classes moyennes visées : impôt supprimé." };
        if (ctx.nv > (D[5] + D[6]) / 2) return { min: lo, max: lo, detail: "Chaque année jusqu'aux 3 ans de l'enfant. Au-dessus des classes moyennes visées : réduction de 3 000 € (lecture du seuil « début du 7e décile »)." };
      }
      return { min: lo, max: ctx.irEstime, detail: "Chaque année jusqu'aux 3 ans de l'enfant. Fourchette : réduction de 3 000 € ou impôt entièrement supprimé, selon ta place dans les déciles de revenus." };
    }
    case "csg_salaires": {
      if (!salaries.length) return null;
      const g = salaries.reduce((s, a) => { const brut = (Number(a.net) || 0) / prm.net_sur_brut; return s + Math.min(prm.plafond_mois, brut * prm.assiette * prm.taux_csg) * 12; }, 0);
      return { min: prm.complet ? g : 0, max: g, detail: "Avant effet sur l'impôt sur le revenu (une partie de la CSG est aujourd'hui déductible)." };
    }
    case "smic_cible": {
      if (!salaries.length) return null;
      const cible = prm.net || prm.brut * P.smic.net_mensuel / P.smic.brut_mensuel;
      let g = 0, partiel = false, concerne = 0;
      salaries.forEach(a => {
        const net = Number(a.net) || 0;
        if (!net || net >= cible) return;
        if (a.smicHoraire && net < P.smic.net_mensuel) { g += net * (cible / P.smic.net_mensuel - 1) * 12; concerne++; return; }
        if (a.partiel) { partiel = true; return; }
        g += (cible - net) * 12; concerne++;
      });
      if (!concerne && !partiel) return { min: 0, max: 0, detail: `Salaire${salaries.length > 1 ? "s" : ""} déjà au-dessus de ${eur(cible)} nets : pas d'effet direct (effet d'entraînement non compté).` };
      if (!concerne && partiel) return { chiffre: false, detail: "Temps partiel : le gain serait proportionnel à ton temps de travail." };
      return { min: g, max: g, detail: `Salaire porté à ${eur(cible)} nets par mois${partiel ? " (temps partiel non compté)" : ""}` };
    }
    case "qualitatif_famille":
      return kids.length ? { chiffre: false, detail: "" } : null;
    default:
      return null;
  }
}

function bilan(P, p) {
  const ri = revenuImposable(P, p);
  const irR = impotRetenu(P, p);
  const af = allocationsFamiliales(P, p, ri.total);
  const rentree = ars(P, p, ri.total);
  return { R: ri.total, per: ri.per, rniConnu: ri.connu, parts: parts(p), ir: irR.montant, irConnu: irR.connu, irEstime: irR.estime, af, ars: rentree };
}

/* ---------- Comparaison avec d'autres foyers ---------- */
function unitesConso(P, p) {
  const U = (P.niveaux_de_vie || {}).uc || { premier_adulte: 1, autre_14_ans_et_plus: 0.5, enfant_moins_14: 0.3 };
  const adults = p.couple ? 2 : 1;
  return U.premier_adulte + (adults - 1) * U.autre_14_ans_et_plus + kidsSorted(p).reduce((s, a) => s + (a !== null && a >= 14 ? U.autre_14_ans_et_plus : U.enfant_moins_14), 0);
}
/* Revenu disponible annuel : revenus nets + prestations estimées − impôt sur le revenu. */
function revenuDisponible(P, p, b) {
  let gains = activeAdults(p).reduce((s, a) => s + (["salarie", "independant", "retraite"].includes(a.statut) ? (Number(a.net) || 0) * 12 : 0), 0);
  if (!gains && b.rniConnu) gains = b.R / (P.ir.net_imposable_sur_net_paye * (1 - P.ir.abattement_salaires.taux));
  return Math.max(0, gains + b.af + b.ars + (Number(p.autresAides) || 0) * 12 - b.ir);
}
/* Place dans la distribution : part approximative de la population au niveau de vie inférieur (interpolation entre déciles). */
function positionDecile(P, nv) {
  const D = P.niveaux_de_vie.deciles;
  if (!(nv > 0)) return null;
  if (nv < D[0]) return { pct: Math.max(1, Math.round(10 * nv / D[0])), dixieme: 1 };
  for (let i = 0; i < D.length - 1; i++) if (nv < D[i + 1]) return { pct: Math.round(10 * (i + 1) + 10 * (nv - D[i]) / (D[i + 1] - D[i])), dixieme: i + 2 };
  return { pct: Math.min(99, Math.round(90 + 10 * (nv - D[8]) / D[8])), dixieme: 10 };
}
function contexte(P, p) {
  const b = bilan(P, p);
  const dispo = revenuDisponible(P, p, b);
  const nv = dispo / unitesConso(P, p);
  return { b, dispo, nv, ctx: { R: b.R, per: b.per, irEstime: b.irConnu ? b.ir : b.irEstime, af: b.af, nv } };
}
/* Total d'un candidat : les baisses d'impôt sur le revenu ne peuvent pas dépasser l'impôt lui-même. */
function totalCandidat(P, mesures, p, ctx) {
  const res = mesures.map(m => ({ m, r: mesure(P, m, p, ctx) })).filter(x => x.r);
  const num = res.filter(x => x.r.chiffre !== false);
  const isIr = x => x.m.theme === "Impôt";
  const irLo = num.filter(isIr).reduce((s, x) => s + x.r.min, 0), irHi = num.filter(isIr).reduce((s, x) => s + x.r.max, 0);
  const oLo = num.filter(x => !isIr(x)).reduce((s, x) => s + (x.r.upTo ? x.r.max : x.r.min), 0), oHi = num.filter(x => !isIr(x)).reduce((s, x) => s + x.r.max, 0);
  const lo = Math.min(irLo, ctx.irEstime) + oLo, hi = Math.min(irHi, ctx.irEstime) + oHi;
  return { res, n: num.length, lo, hi, mid: (lo + hi) / 2, upTo: num.some(x => x.r.upTo) && lo === hi };
}
/* Foyer de même composition, tout en salaires, dont le niveau de vie vaut `cible`. */
function foyerType(P, p, cible) {
  const n = p.couple ? 2 : 1;
  const ages = activeAdults(p).map(a => Number(a.age) || 40);
  const make = total => ({ couple: p.couple, enfants: (p.enfants || []).slice(), rniConnu: "", irConnu: "", autresAides: "",
    adultes: Array.from({ length: n }, (_, i) => ({ age: ages[i] || 40, statut: "salarie", net: total / n, partiel: total / n < P.smic.net_mensuel, smicHoraire: true })) });
  let lo = 0, hi = 60000;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (contexte(P, make(mid)).nv < cible) lo = mid; else hi = mid; }
  return make(Math.round((lo + hi) / 2));
}
function foyersDeComparaison(P, p) {
  const D = P.niveaux_de_vie.deciles;
  return [["modeste", "Foyer repère des 10 % les plus modestes", "au seuil d’entrée du 1er décile", D[0]], ["moitie", "Foyer repère parmi les 50 % les moins aisés", "autour du 25e percentile ; ce n’est pas la moyenne de tout le groupe", (D[1] + D[2]) / 2], ["median", "Foyer repère au niveau médian", "au 5e décile", D[4]], ["aise", "Foyer repère des 10 % les plus aisés", "au seuil d’entrée du dernier décile", D[8]]]
    .map(([id, label, def, nv]) => { const fp = foyerType(P, p, nv); return { id, label, def, profil: fp, ...contexte(P, fp) }; });
}
/* Lecture neutre : à qui la mesure profite-t-elle le plus, en part du revenu disponible ? */
function lecture(modeste, aise) {
  const rm = modeste.t.mid / Math.max(1, modeste.dispo), ra = aise.t.mid / Math.max(1, aise.dispo);
  if (Math.abs(modeste.t.mid) < 50 && Math.abs(aise.t.mid) < 50) return "neutre";
  if (rm > ra * 1.5 + 0.002) return aise.t.mid > modeste.t.mid * 1.2 + 50 ? "mixte" : "modestes";
  if (ra > rm * 1.5 + 0.002) return "aises";
  return "egal";
}

const eur = (n, sign) => {
  const v = Math.round(Number(n) || 0);
  const s = Math.abs(v).toLocaleString("fr-FR") + " €";
  return sign ? (v > 0 ? "+" : v < 0 ? "−" : "") + s : (v < 0 ? "−" : "") + s;
};

export const Calc = { parts, impotBareme, impot, revenuImposable, allocationsFamiliales, ars, mesure, bilan, eur, unitesConso, revenuDisponible, positionDecile, contexte, totalCandidat, foyerType, foyersDeComparaison, lecture };
export default Calc;
export { kidsSorted, activeAdults };
