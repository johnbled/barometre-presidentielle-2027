/* Onglet « Mon profil » : situation du foyer, effets indicatifs des programmes, « où vont mes impôts » et « ce que je reçois ».
   Données : data/foyer.json (barèmes sourcés et mesures chiffrables), référentiel via `reference` (positions sourcées).
   Tout est calculé dans le navigateur. Rien n'est envoyé ; rien n'est conservé, sauf si la personne coche
   « Garder sur cet appareil » (stockage local, effaçable). Le module de calcul est aussi chargeable sous Node
   pour les vérifications (scripts/check-foyer.mjs). */
(function (root) {
  "use strict";

  /* ================= Calculs (sans DOM) ================= */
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

  const Calc = { parts, impotBareme, impot, revenuImposable, allocationsFamiliales, ars, mesure, bilan, eur, unitesConso, revenuDisponible, positionDecile, contexte, totalCandidat, foyerType, foyersDeComparaison, lecture };
  if (typeof module !== "undefined" && module.exports) module.exports = Calc;
  if (typeof window === "undefined" || typeof document === "undefined") return;

  /* ================= Interface ================= */
  const DATA_URL = "./data/foyer.json";
  const KEY = "barometre-presidentielle-2027.profil-foyer.v1";
  const RELEVANT = { impots_menages: "Impôts", salaires: "Salaires", retraites: "Retraites", famille: "Famille", logement: "Logement", temps_travail: "Temps de travail", chomage: "Chômage" };
  const STATUTS = { salarie: "Salarié·e", independant: "Indépendant·e", retraite: "Retraité·e", sans_emploi: "Sans emploi", etudiant: "Étudiant·e" };
  const LOGEMENTS = { locataire: "Locataire", proprietaire: "Propriétaire", accedant: "Propriétaire avec un crédit", heberge: "Hébergé·e" };
  let data = null, view = "foyer", ticketMode = "moi", guesses = {}, openCards = new Set();
  const h = s => (typeof esc === "function" ? esc(s) : String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const safeUrl = u => (/^https:\/\//.test(String(u || "")) ? u : "#");

  function defaultProfile() {
    return { couple: true, adultes: [{ age: "", statut: "salarie", net: "", partiel: false }, { age: "", statut: "salarie", net: "", partiel: false }], enfants: [], logement: "", rniConnu: "", irConnu: "", autresAides: "", garder: false };
  }
  let profile = (function () {
    try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s && s.garder) return Object.assign(defaultProfile(), s); } catch (e) { /* stockage indisponible */ }
    return defaultProfile();
  })();
  function persist() {
    try { if (profile.garder) localStorage.setItem(KEY, JSON.stringify(profile)); else localStorage.removeItem(KEY); } catch (e) { /* stockage indisponible */ }
  }
  function filled() { return activeAdults(profile).some(a => Number(a.net) > 0) || Number(profile.rniConnu) > 0 || Number(profile.irConnu) > 0 || profile.enfants.length > 0; }
  const srcDate = d => { const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(String(d || "")); if (!m) return ""; const mois = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]; return [m[3] ? String(Number(m[3])) : "", m[2] ? mois[Number(m[2]) - 1] : "", m[1]].filter(Boolean).join(" "); };
  function src(id, label) {
    const s = data && data.sources[id];
    const when = s ? srcDate(s.date) : "";
    return s ? `<a href="${h(safeUrl(s.url))}" target="_blank" rel="noopener" title="${h(s.titre)}">${h(label || "Source")}${when ? ` · ${h(when)}` : ""} ↗</a>` : "";
  }
  const ref = () => (typeof reference !== "undefined" && reference ? reference : null);

  /* ---------- Formulaire ---------- */
  function adultHtml(a, i) {
    const who = profile.couple ? (i === 0 ? "Adulte 1" : "Adulte 2") : "Toi";
    return `<fieldset class="pf-adult"><legend>${who}</legend>
      <label class="pf-field"><span>Âge</span><input type="number" inputmode="numeric" min="16" max="110" placeholder="ex. 38" data-pf="adultes.${i}.age" value="${h(a.age)}"></label>
      <label class="pf-field"><span>Situation</span><select data-pf="adultes.${i}.statut">${Object.entries(STATUTS).map(([k, v]) => `<option value="${k}"${a.statut === k ? " selected" : ""}>${v}</option>`).join("")}</select></label>
      <label class="pf-field pf-wide"><span>${a.statut === "retraite" ? "Pension nette par mois" : a.statut === "independant" ? "Revenu net par mois" : "Salaire net par mois"} <small>facultatif</small></span><span class="pf-euro"><input type="number" inputmode="decimal" min="0" step="10" placeholder="ex. 2 100" data-pf="adultes.${i}.net" value="${h(a.net)}"><i>€</i></span></label>
      ${a.statut === "salarie" ? `<label class="pf-check"><input type="checkbox" data-pf="adultes.${i}.partiel"${a.partiel ? " checked" : ""}><span>Temps partiel</span></label>` : ""}
    </fieldset>`;
  }
  function kidsHtml() {
    const k = profile.enfants;
    return `<div class="pf-kids-head"><span>Enfants à charge</span><div class="pf-stepper"><button type="button" data-pf-kids="-1" aria-label="Retirer un enfant"${k.length ? "" : " disabled"}>−</button><b aria-live="polite">${k.length}</b><button type="button" data-pf-kids="1" aria-label="Ajouter un enfant"${k.length >= 8 ? " disabled" : ""}>+</button></div></div>
      ${k.length ? `<div class="pf-kids">${k.map((age, i) => `<label class="pf-kid"><span aria-hidden="true">${age === "" ? "🧒" : Number(age) < 3 ? "👶" : Number(age) < 11 ? "🧒" : "🧑"}</span><span class="pf-kid-label">Âge de l'enfant ${i + 1}</span><input type="number" inputmode="numeric" min="0" max="25" data-pf="enfants.${i}" value="${h(age)}"><small>an${Number(age) > 1 ? "s" : ""}</small></label>`).join("")}</div>` : ""}`;
  }
  function formHtml() {
    const p = profile;
    return `<div class="pf-form" id="pfForm">
      <div class="pf-block"><h3><span aria-hidden="true">👪</span> Ton foyer</h3>
        <div class="pf-seg" role="radiogroup" aria-label="Situation du foyer">
          <button type="button" role="radio" aria-checked="${!p.couple}" data-pf-couple="0" class="${!p.couple ? "is-on" : ""}">Seul·e</button>
          <button type="button" role="radio" aria-checked="${p.couple}" data-pf-couple="1" class="${p.couple ? "is-on" : ""}">En couple</button></div>
        ${p.couple ? '<p class="pf-hint">Calcul pour une déclaration commune (mariage ou Pacs). En union libre, chacun déclare séparément : l\'impôt estimé est alors approximatif.</p>' : ""}
        <div id="pfKids">${kidsHtml()}</div>
      </div>
      <div class="pf-block"><h3><span aria-hidden="true">💼</span> Activité et revenus</h3><div id="pfAdults" class="pf-adults">${activeAdults(p).map(adultHtml).join("")}</div></div>
      <div class="pf-block"><h3><span aria-hidden="true">🏠</span> Logement</h3>
        <div class="pf-chips">${Object.entries(LOGEMENTS).map(([k, v]) => `<button type="button" class="pf-chip${p.logement === k ? " is-on" : ""}" aria-pressed="${p.logement === k}" data-pf-logement="${k}">${v}</button>`).join("")}</div></div>
      <details class="pf-block pf-avis"${p.rniConnu || p.irConnu || p.autresAides ? " open" : ""}><summary><span aria-hidden="true">🧾</span> J'ai mon avis d'impôt sous la main <small>facultatif, plus précis</small></summary>
        <p class="pf-hint">Pas besoin de téléverser ton avis : recopie seulement un ou deux montants. Ils remplacent l'estimation.</p>
        <div class="pf-grid2">
          <label class="pf-field"><span>Revenu fiscal de référence</span><span class="pf-euro"><input type="number" inputmode="decimal" min="0" data-pf="rniConnu" value="${h(p.rniConnu)}" placeholder="ex. 52 000"><i>€</i></span></label>
          <label class="pf-field"><span>Impôt sur le revenu net</span><span class="pf-euro"><input type="number" inputmode="decimal" min="0" data-pf="irConnu" value="${h(p.irConnu)}" placeholder="ex. 2 400"><i>€</i></span></label>
          <label class="pf-field"><span>Autres aides par mois <small>APL, prime d'activité…</small></span><span class="pf-euro"><input type="number" inputmode="decimal" min="0" data-pf="autresAides" value="${h(p.autresAides)}" placeholder="ex. 180"><i>€</i></span></label>
        </div></details>
      <div class="pf-privacy"><span aria-hidden="true">🔒</span><div><b>Rien ne quitte ton téléphone ou ton ordinateur.</b> Tout est calculé ici, rien n'est envoyé. Chaque case est facultative.
        <label class="pf-check"><input type="checkbox" data-pf="garder"${p.garder ? " checked" : ""}><span>Garder ces informations sur cet appareil pour ma prochaine visite</span></label>
        <button type="button" class="cp-link" data-pf-reset>Tout effacer</button></div></div>
    </div>`;
  }

  /* ---------- Résumé ---------- */
  function summaryHtml(b) {
    const k = profile.enfants.length;
    const who = (profile.couple ? "Couple" : "Personne seule") + (k ? ` · ${k} enfant${k > 1 ? "s" : ""}` : " · sans enfant");
    return `<div class="pf-summary" aria-live="polite">
      <div class="pf-sum-who"><span aria-hidden="true">${profile.couple ? "👫" : "🧍"}${"🧒".repeat(Math.min(k, 4))}</span><b>${h(who)}</b><small>${String(b.parts).replace(".", ",")} part${b.parts > 1 ? "s" : ""} fiscale${b.parts > 1 ? "s" : ""}</small></div>
      <div class="pf-stat"><small>Impôt sur le revenu ${b.irConnu ? "(ton avis)" : "estimé"}</small><b>${eur(b.ir)}</b><span>par an</span></div>
      <div class="pf-stat"><small>Allocations familiales estimées</small><b>${eur(b.af / 12)}</b><span>par mois</span></div>
      <div class="pf-stat"><small>Rentrée scolaire estimée</small><b>${eur(b.ars)}</b><span>en août</span></div>
    </div>`;
  }

  /* ---------- Programmes ---------- */
  function lastNameKey(name) { return String(name).split(" ").slice(1).join(" ").replace(/^(de|d'|du)\s+/i, "").toLocaleLowerCase("fr"); }
  function relevantTopics() {
    const adults = activeAdults(profile), t = new Set(["impots_menages", "retraites", "logement"]);
    if (adults.some(a => a.statut === "salarie" || a.statut === "independant")) { t.add("salaires"); t.add("temps_travail"); }
    if (adults.some(a => a.statut === "salarie" || a.statut === "sans_emploi")) t.add("chomage");
    if (profile.enfants.length) t.add("famille");
    return t;
  }
  function rangeHtml(r) {
    if (!r) return "";
    if (r.chiffre === false) return '<span class="pf-val is-na">Non chiffrable</span>';
    const lo = Math.round(r.min), hi = Math.round(r.max);
    const cls = hi > 0 ? "is-plus" : hi < 0 ? "is-minus" : "is-zero";
    if (r.upTo) return `<span class="pf-val ${cls}">jusqu'à ${eur(hi, true)}<small>/an</small></span>`;
    if (lo !== hi) return `<span class="pf-val ${cls}">${lo === 0 ? "de 0 à " + eur(hi, true) : eur(lo, true) + " à " + eur(hi, true)}<small>/an</small></span>`;
    return `<span class="pf-val ${cls}">${eur(hi, true)}<small>/an</small></span>`;
  }
  const LEANS = {
    modestes: ["is-modest", "Profite surtout aux foyers modestes"],
    aises: ["is-rich", "Profite surtout aux foyers aisés"],
    egal: ["is-even", "Effet comparable selon le revenu"],
    mixte: ["is-even", "Plus d'euros aux aisés, plus en part du revenu aux modestes"]
  };
  function placeHtml(me) {
    if (!filled() || !(me.nv > 0)) return `<div class="pf-place"><span class="eyebrow">TA PLACE PARMI LES FOYERS</span><p>Indique tes revenus dans « Mon foyer » pour situer ton foyer parmi les Français et comparer avec des foyers modestes, médians et aisés.</p></div>`;
    const P = data.parametres, pos = positionDecile(P, me.nv), D = P.niveaux_de_vie.deciles;
    const where = pos.dixieme === 1 ? "parmi les 10 % les plus modestes" : pos.dixieme === 10 ? "parmi les 10 % les plus aisés" : `dans le ${pos.dixieme}<sup>e</sup> dixième`;
    return `<div class="pf-place"><span class="eyebrow">TA PLACE PARMI LES FOYERS</span>
      <p>Niveau de vie estimé de ton foyer : <b>${eur(me.nv / 12)} par mois</b> et par unité de consommation. Tu te situes ${where} : environ <b>${pos.pct} %</b> des personnes vivent avec moins.</p>
      <div class="pf-scale" role="img" aria-label="Échelle des niveaux de vie en dix tranches, ton foyer est à environ ${pos.pct} %">${D.concat([null]).map((_, i) => `<i class="${i + 1 === pos.dixieme ? "is-me" : ""}"></i>`).join("")}<b style="left:${Math.min(98, Math.max(2, pos.pct))}%">Toi</b></div>
      <div class="pf-scale-legend"><span>10 % les plus modestes<br>&lt; ${eur(D[0] / 12)}/mois</span><span>Médiane<br>${eur(D[4] / 12)}/mois</span><span>10 % les plus aisés<br>&gt; ${eur(D[8] / 12)}/mois</span></div>
      <p class="pf-question">🤔 <b>Un programme ne touche pas tous les foyers de la même façon.</b> Pour chaque mesure chiffrable, compare l’effet estimé sur ton foyer avec celui de foyers de même composition situés à différents niveaux de vie. Tu peux ainsi regarder à la fois ton intérêt direct et la répartition des gains ou des coûts dans la société.</p>
      <p class="small">${h(P.niveaux_de_vie.note)} ${src(P.niveaux_de_vie.source, "Insee, déciles " + P.niveaux_de_vie.annee)}</p></div>`;
  }
  function compareHtml(me, rows) {
    const toi = { id: "toi", label: "Ton foyer", def: me.pos ? (me.pos.dixieme === 10 ? "parmi les 10 % les plus aisés" : me.pos.dixieme === 1 ? "parmi les 10 % les plus modestes" : `vers ${me.pos.pct} % de la distribution`) : "", t: me.t, dispo: me.dispo };
    const all = rows.slice();
    const at = me.pos ? all.findIndex(r => r.nvRef > me.nv) : -1;
    all.splice(at < 0 ? all.length : at, 0, toi);
    const max = Math.max(1, ...all.map(x => Math.abs(x.t.mid)));
    const fmt = t => (t.lo !== t.hi ? "≈ " : t.upTo ? "≤ " : "") + eur(t.mid, true);
    const others = rows.map(r => r.t.mid);
    const u = me.t.mid;
    const verdict = !filled() ? "" : u > Math.max(...others) + 50 ? "Ton foyer fait partie de ceux qui y gagnent le plus." : u < Math.min(...others) - 50 ? "Ton foyer y gagne moins que les autres tranches comparées." : "";
    return `<div class="pf-compare"><h4>Effet cumulé des mesures chiffrées : pour toi et pour les autres</h4>
      <ul>${all.map(x => `<li class="${x.id === "toi" ? "is-me" : ""}"><span class="pf-cmp-label"><b>${h(x.label)}</b><small>${h(x.def)}</small></span><span class="pf-cmp-bar"><i class="${x.t.mid < 0 ? "is-neg" : ""}" style="width:${(Math.abs(x.t.mid) / max * 100).toFixed(1)}%"></i></span><span class="pf-cmp-val">${fmt(x.t)}<small>${x.dispo > 0 ? (x.t.mid / x.dispo * 100).toFixed(1).replace(".", ",") + " % du revenu" : ""}</small></span></li>`).join("")}</ul>
      ${verdict ? `<p class="pf-detail">${verdict}</p>` : ""}
      <p class="pf-hint">Solde annuel estimé des seules mesures chiffrables, pour des foyers de même composition. Ce total ne représente pas l'ensemble du programme : son financement, les effets indirects sur les prix et l'emploi, les services publics et les mesures non chiffrées ne sont pas inclus.</p></div>`;
  }
  const SENS = { hausse: ["is-up", "Hausse d'impôt"], baisse: ["is-down", "Baisse d'impôt"], stable: ["is-flat", "Pas de hausse"] };
  function quiPaieHtml(autres, eco) {
    if (!autres.length && !eco.length) return "";
    const AF = data.autres_mesures_fiscales;
    return `<div class="pf-quipaie"><h4>Qui paie, qui gagne ? <small>non chiffré</small></h4>
      ${autres.length ? `<ul>${autres.map(x => `<li><span class="pf-sens ${SENS[x.sens][0]}">${SENS[x.sens][1]}</span><span><b>${h(x.titre)}</b><small>Vise ${h(AF.cibles[x.cible] || x.cible)} · ${src(x.source)}</small></span></li>`).join("")}</ul>` : ""}
      ${eco.length ? `<ul>${eco.map(x => `<li><span class="pf-sens is-eco">Finances publiques</span><span><b>${h(x.stance)}</b><small>Effet par tranche non détaillé · <a href="${h(safeUrl(x.source_url))}" target="_blank" rel="noopener">${h(x.source_title || "Source")} ↗</a></small></span></li>`).join("")}</ul>` : ""}
    </div>`;
  }
  /* Effet direct d’une mesure pour le foyer de la personne et quatre foyers repères de même composition. */
  function distributionMeasureHtml(m, own, refs, P, me) {
    const rows = [
      { id: "toi", label: "Ton foyer", def: "selon les informations que tu as renseignées", result: own, dispo: me.dispo },
      ...refs.map(f => ({ id: f.id, label: f.label, def: f.def, result: mesure(P, m, f.profil, f.ctx), dispo: f.dispo }))
    ];
    const shown = rows.map(x => {
      let value = "";
      let share = "";
      let isNA = false;
      if (x.id === "toi" && !filled()) {
        value = "Renseigne ton foyer pour voir ton effet";
        isNA = true;
      } else if (!x.result) {
        value = "Non concerné selon les critères modélisés";
        isNA = true;
      } else if (x.result.chiffre === false) {
        value = "Non chiffrable avec les informations publiées";
        isNA = true;
      } else {
        value = rangeHtml(x.result);
        if (x.dispo > 0) {
          const formatPct = n => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(1).replace(".", ",") + " %";
          const low = Number(x.result.min || 0) / x.dispo * 100;
          const high = Number(x.result.max || 0) / x.dispo * 100;
          if (x.result.upTo) share = "Jusqu’à " + formatPct(high) + " du revenu disponible";
          else if (Number(x.result.min) !== Number(x.result.max)) share = "De " + formatPct(low) + " à " + formatPct(high) + " du revenu disponible";
          else share = formatPct(high) + " du revenu disponible";
        }
      }
      return '<li class="' + (x.id === "toi" ? "is-me" : "") + '"><span class="pf-dist-label"><b>' + h(x.label) + '</b><small>' + h(x.def) + '</small></span><span class="pf-dist-value' + (isNA ? " is-na" : "") + '">' + value + (share ? '<small>' + h(share) + '</small>' : "") + '</span></li>';
    }).join("");
    return '<details class="pf-distribution"><summary>Voir l’effet de cette mesure selon le niveau de vie</summary><p class="pf-dist-intro">Même mesure, même composition de foyer, revenus différents. Le montant indique une variation annuelle estimée en euros ; le pourcentage la rapporte au revenu disponible actuel du foyer repère.</p><ul>' + shown + '</ul><p class="pf-dist-note">Le foyer repère parmi les 50 % les moins aisés est situé autour du 25e percentile : il ne représente pas chaque foyer de cette moitié de la population. Ces simulations portent sur l’effet direct chiffrable de cette mesure, pas sur le bien-être, la qualité de vie ni l’ensemble des effets économiques du programme. ' + src(P.niveaux_de_vie.source, "Seuils de niveau de vie Insee") + '.</p></details>';
  }

  function programmesHtml() {
    const R = ref();
    if (!R || !R.candidates) return '<p class="small">Chargement des positions des candidats…</p>';
    const P = data.parametres;
    const topics = relevantTopics();
    const me = contexte(P, profile);
    const ctx = me.ctx;
    const refs = foyersDeComparaison(P, profile);
    const cands = R.candidates.filter(c => c.status !== "retiré").map(c => {
      const mesuresC = data.mesures.filter(m => m.candidate_id === c.id);
      const t = totalCandidat(P, mesuresC, profile, ctx);
      const rows = refs.map(f => ({ id: f.id, label: f.label, def: f.def, dispo: f.dispo, nvRef: f.nv, t: totalCandidat(P, mesuresC, f.profil, f.ctx) }));
      const pos = (c.positions || []).filter(x => topics.has(x.topic_id) && x.source_url && /^https:/.test(x.source_url) && x.stance);
      const AF = data.autres_mesures_fiscales || { liste: [], cibles: {} };
      const autres = AF.liste.filter(x => x.candidate_id === c.id);
      const eco = (c.positions || []).filter(x => x.topic_id === "dette" && x.source_url && /^https:/.test(x.source_url) && x.stance);
      return { c, ms: t.res, t, rows, pos, autres, eco, any: rows.some(r => r.t.n) || t.n };
    }).filter(x => x.ms.length || x.pos.length || x.any || x.autres.length).sort((a, b2) => lastNameKey(a.c.name).localeCompare(lastNameKey(b2.c.name), "fr"));
    const cards = cands.map(({ c, ms, t, rows, pos, autres, eco, any }) => {
      const num = ms.filter(x => x.r.chiffre !== false);
      const total = num.length ? rangeHtml({ min: t.lo, max: t.hi, upTo: t.upTo }) : '<span class="pf-val is-na">Pas de montant chiffrable pour ton foyer</span>';
      const lean = any ? LEANS[lecture(rows[1], rows[3])] : null;
      const shownPos = pos.slice().sort((a, b2) => Object.keys(RELEVANT).indexOf(a.topic_id) - Object.keys(RELEVANT).indexOf(b2.topic_id));
      const words = c.name.split(" ").filter(w => /^[A-ZÀ-Ý]/.test(w)); const initials = (words[0] || "")[0] + ((words[words.length - 1] || "")[0] || "");
      return `<details class="pf-cand" data-pf-cand="${h(c.id)}"${openCards.has(c.id) ? " open" : ""}><summary>
          <span class="pf-avatar" aria-hidden="true">${c.portrait_url && /^https:/.test(c.portrait_url) ? `<img src="${h(c.portrait_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}<i>${h(initials)}</i></span>
          <span class="pf-cand-name"><b>${h(c.name)}</b><small>${h(c.party || "")}</small>${lean ? `<span class="pf-lean ${lean[0]}">${h(lean[1])}</span>` : ""}</span>
          <span class="pf-cand-total"><small>${num.length ? "Estimation annuelle" : "Non chiffrable"}</small>${total}</span></summary>
        <div class="pf-cand-body">
          ${any ? compareHtml({ t, dispo: me.dispo, nv: me.nv, pos: filled() ? positionDecile(P, me.nv) : null }, rows) : ""}
          ${quiPaieHtml(autres, eco)}
          ${ms.length ? `<h4>Pour ton foyer</h4><ul class="pf-measures">${ms.map(({ m, r }) => `<li><div><span class="pf-tag">${h(m.theme)}</span><b>${h(m.titre)}</b><p>${h(m.texte)}</p>${r.detail ? `<p class="pf-detail">${h(r.detail)}</p>` : ""}<span class="pf-src">${src(m.source)}${m.source2 ? " · " + src(m.source2, "Autre source") : ""}${m.verification ? ` <small class="pf-detail">⚠️ ${h(m.verification)}</small>` : ""}</span>${distributionMeasureHtml(m, r, refs, P, me)}</div>${rangeHtml(r)}</li>`).join("")}</ul>` : ""}
          ${shownPos.length ? `<h4>Ses engagements sur ce qui te concerne</h4><ul class="pf-stances">${shownPos.map(x => `<li><span class="pf-tag">${h(RELEVANT[x.topic_id])}</span><span>${h(x.stance)} <a href="${h(safeUrl(x.source_url))}" target="_blank" rel="noopener">${h(x.source_title || "Source")}${x.source_date ? ` · ${h(srcDate(x.source_date))}` : ""} ↗</a></span></li>`).join("")}</ul>` : ""}
        </div></details>`;
    }).join("");
    const quantifiedCount = cands.filter(x => x.ms.some(item => item.r.chiffre !== false)).length;
    const resultsHeader = `<div class="pf-results-head"><div><h3>Les effets estimés sur ton foyer</h3><p>Ouvre une carte pour consulter les mesures, les comparaisons entre niveaux de vie et les sources.</p></div><div class="pf-results-stats"><span><b>${cands.length}</b> personnalités</span><span><b>${quantifiedCount}</b> avec montant estimable</span></div></div>`;
    return `<div class="pf-prog-intro"><p><b>Impact estimé par personnalité.</b> Les montants annuels concernent les mesures publiées qui peuvent être chiffrées pour ton foyer. Les effets selon le niveau de vie sont détaillés dans chaque fiche. Le classement reste alphabétique, sans recommandation de vote.</p>
        <p class="pf-warn">⚖️ <b>Simulations indicatives</b>, fondées sur les mesures assez précises pour être chiffrées : un ordre de grandeur pour se repérer, pas une promesse. Les mesures peuvent interagir ; leur financement, les effets sur les prix et l'emploi, les services publics et les mesures encore floues ne sont pas chiffrés ici. Un candidat qui chiffre peu n'en propose pas moins.</p></div>
      ${filled() ? "" : '<p class="pf-empty">Renseigne au moins ton salaire ou tes enfants dans « Mon foyer » pour voir des montants.</p>'}
      ${placeHtml(me)}
      ${resultsHeader}
      <div class="pf-cands">${cards || '<p class="small">Aucune position documentée pour l\'instant.</p>'}</div>
      <p class="small">Positions issues du référentiel public du site ; mesures chiffrées et barèmes : <a href="./data/foyer.json" target="_blank" rel="noopener">data/foyer.json</a>. Une erreur ? <a href="https://github.com/johnbled/barometre-presidentielle-2027/issues" target="_blank" rel="noopener">Signale-la</a>.</p>`;
  }

  /* ---------- Où vont mes impôts ---------- */
  function impotsHtml(b) {
    const D = data.parametres.depenses_publiques;
    const total = D.postes.reduce((s, x) => s + x.md, 0);
    const mien = Math.round(b.ir);
    const montant = ticketMode === "moi" && mien > 0 ? mien : 1000;
    const perSec = D.total_md * 1e9 / (365.25 * 86400);
    const secs = montant / perSec;
    const lines = D.postes.map(x => {
      const v = montant * x.md / total, pct = x.md / total * 100;
      return `<li><span class="tk-emoji" aria-hidden="true">${x.emoji}</span><span class="tk-label"><b>${h(x.label)}</b><small>${h(x.detail)}</small><span class="tk-bar"><i style="width:${Math.max(1.5, pct / 41.5 * 100).toFixed(1)}%"></i></span></span><span class="tk-amount">${v < 10 ? v.toFixed(2).replace(".", ",") + " €" : eur(v)}<small>${pct.toFixed(1).replace(".", ",")} %</small></span></li>`;
    }).join("");
    const game = data.parametres.jeu.map(g => {
      const v = guesses[g.id];
      const revealed = v && v.done;
      const diff = revealed ? Math.abs(v.val - g.reponse) : 0;
      const verdict = !revealed ? "" : diff <= 2 ? "🎯 Dans le mille !" : diff <= 6 ? "👍 Pas loin !" : v.val > g.reponse ? "📉 C'est moins que ça." : "📈 C'est plus que ça.";
      return `<div class="pf-game-q${revealed ? " is-done" : ""}"><p><b>${h(g.q)}</b></p>
        <div class="pf-game-row"><input type="range" min="0" max="60" step="1" value="${v ? v.val : 10}" data-pf-guess="${h(g.id)}" aria-label="${h(g.q)}"${revealed ? " disabled" : ""}><output>${v ? v.val : 10} €</output>
        ${revealed ? "" : `<button type="button" class="cp-primary pf-small" data-pf-reveal="${h(g.id)}">Valider</button>`}</div>
        ${revealed ? `<p class="pf-game-answer">${verdict} Réponse : <b>${String(g.reponse).replace(".", ",")} €</b>. ${h(g.explication)}</p>` : ""}</div>`;
    }).join("");
    const score = data.parametres.jeu.filter(g => guesses[g.id] && guesses[g.id].done && Math.abs(guesses[g.id].val - g.reponse) <= 6).length;
    const doneAll = data.parametres.jeu.every(g => guesses[g.id] && guesses[g.id].done);
    return `<div class="pf-two">
      <div class="panel pf-game"><span class="eyebrow">LE JEU</span><h3>À ton avis ?</h3><p>Sur 100 € d'argent public dépensé, combien pour… Fais glisser, puis valide.</p>${game}
        ${doneAll ? `<p class="pf-game-score">Score : ${score} / ${data.parametres.jeu.length} réponses à moins de 6 € près. <button type="button" class="cp-link" data-pf-replay>Rejouer</button></p>` : ""}</div>
      <div class="pf-ticket-wrap"><div class="pf-ticket-switch" role="group" aria-label="Montant du ticket">
          <button type="button" data-pf-ticket="moi" aria-pressed="${ticketMode === "moi"}" class="${ticketMode === "moi" ? "is-on" : ""}"${mien > 0 ? "" : " disabled"}>Mon impôt${mien > 0 ? " (" + eur(mien) + ")" : ""}</button>
          <button type="button" data-pf-ticket="1000" aria-pressed="${ticketMode !== "moi" || mien <= 0}" class="${ticketMode !== "moi" || mien <= 0 ? "is-on" : ""}">Pour 1 000 €</button></div>
        <div class="pf-ticket" aria-label="Répartition de ${eur(montant)} selon les dépenses publiques">
          <div class="tk-head"><b>TICKET DE L'ARGENT PUBLIC</b><small>Répartition des dépenses publiques ${D.annee}</small></div>
          <ol>${lines}</ol>
          <div class="tk-total"><span>TOTAL</span><b>${eur(montant)}</b></div>
          <p class="tk-fun">⏱️ ${secs < 1 ? `Environ ${Math.max(1, Math.round(secs * 1000))} millième${Math.round(secs * 1000) > 1 ? "s" : ""} de seconde` : `Environ ${secs < 10 ? secs.toFixed(1).replace(".", ",") : Math.round(secs)} seconde${secs >= 2 ? "s" : ""}`} : c'est le temps qu'il faut au pays pour dépenser ${eur(montant)} d'argent public (${eur(perSec)} par seconde).</p>
          <p class="tk-foot">Source : ${src(D.source, "Insee, dépenses publiques par fonction " + D.annee)}. Toutes administrations confondues (État, Sécurité sociale, collectivités), ${D.total_md.toLocaleString("fr-FR")} Md€ au total.</p>
        </div>
        ${mien <= 0 ? '<p class="pf-hint">Pas d\'impôt sur le revenu estimé ? Tu contribues quand même : la TVA, la CSG ou les taxes sur l\'énergie financent aussi ce ticket.</p>' : `<p class="pf-hint">L'impôt sur le revenu (${data.parametres.ir_total_md.toLocaleString("fr-FR")} Md€ en 2025, ${src("ir_rendement")}) ne finance qu'environ ${Math.round(data.parametres.ir_total_md / D.total_md * 100)} % de ces dépenses : TVA, CSG, cotisations et impôts locaux font le reste.</p>`}
      </div></div>`;
  }

  /* ---------- Ce que je reçois ---------- */
  function recuHtml(b) {
    const S = data.parametres.services_recus, kids = kidsSorted(profile);
    const persons = (profile.couple ? 2 : 1) + kids.length;
    const sante = persons * S.sante_par_habitant * S.sante_part_publique;
    const ecoleItems = kids.map(a => a === null ? null : a >= 3 && a <= 10 ? ["🎒", "École maternelle ou élémentaire", S.eleve.premier_degre] : a >= 11 && a <= 14 ? ["📐", "Collège", S.eleve.college] : a >= 15 && a <= 17 ? ["🔬", "Lycée", S.eleve.lycee] : null).filter(Boolean);
    const ecole = ecoleItems.reduce((s, x) => s + x[2], 0);
    const autres = (Number(profile.autresAides) || 0) * 12;
    const argent = b.af + b.ars + autres;
    const nature = sante + ecole;
    const row = (emoji, label, montant, note, source) => `<li><span class="rc-emoji" aria-hidden="true">${emoji}</span><span><b>${h(label)}</b><small>${note}${source ? " · " + source : ""}</small></span><strong>${eur(montant)}</strong></li>`;
    return `<div class="pf-recu">
      <div class="pf-recu-hero"><div><span class="eyebrow">CE QUE TON FOYER REÇOIT, EN MOYENNE</span><h3>${eur(argent + nature)} <small>par an</small></h3><p>${eur(argent)} versés en argent et environ ${eur(nature)} en services publics (soins, école).</p></div>
        <div class="pf-recu-split" aria-hidden="true"><i style="flex:${Math.max(1, argent)}"></i><i style="flex:${Math.max(1, nature)}"></i></div></div>
      <div class="pf-two">
        <div class="panel"><h3>💶 En argent</h3><ul class="pf-rc-list">
          ${row("👨‍👩‍👧", "Allocations familiales", b.af, kids.length >= 2 ? eur(b.af / 12) + " par mois (à partir de 2 enfants)" : "Versées à partir de 2 enfants", src("caf_af", "Caf"))}
          ${row("✏️", "Allocation de rentrée scolaire", b.ars, kids.some(a => a >= 6 && a <= 18) ? "Enfants de 6 à 18 ans, sous plafond de ressources" : "Pour les enfants de 6 à 18 ans", src("sp_ars", "Service-Public"))}
          ${autres ? row("🧾", "Autres aides que tu as indiquées", autres, eur(autres / 12) + " par mois", "") : ""}
        </ul><p class="pf-hint">Aides au logement, prime d'activité, bourses : chaque situation est différente. Ton estimation officielle et gratuite : <a href="https://www.mesdroitssociaux.gouv.fr/" target="_blank" rel="noopener">mesdroitssociaux.gouv.fr ↗</a></p></div>
        <div class="panel"><h3>🏥 En services publics</h3><ul class="pf-rc-list">
          ${row("🩺", "Soins remboursés ou pris en charge", sante, `${persons} personne${persons > 1 ? "s" : ""} × ${eur(S.sante_par_habitant * S.sante_part_publique)} en moyenne (${eur(S.sante_par_habitant)} de soins par habitant, dont ${String(Math.round(S.sante_part_publique * 1000) / 10).replace(".", ",")} % financés par l'argent public)`, src("drees_csbm", "DREES") + " " + src("drees_panorama", "financement"))}
          ${ecoleItems.map(x => row(x[0], x[1], x[2], "Dépense moyenne par élève et par an, " + S.eleve.annee, src("depp_eleve", "DEPP"))).join("")}
        </ul><p class="pf-hint">Ce sont des moyennes nationales : un an sans médecin coûte bien moins, une hospitalisation bien plus.</p></div>
      </div>
      <div class="panel pf-balance"><h3>Et dans l'autre sens ?</h3>
        <p>Ton foyer verse ${b.ir > 0 ? `<b>${eur(b.ir)}</b> d'impôt sur le revenu par an` : "peu ou pas d'impôt sur le revenu"}, mais ce n'est qu'une partie de ce que chacun paie : TVA à chaque achat, CSG et cotisations sur les revenus, taxes sur l'énergie, impôts locaux. Comparer ce seul impôt aux aides reçues serait trompeur.</p>
        <p class="pf-fact">📊 ${h(data.parametres.redistribution.texte)} ${src(data.parametres.redistribution.source, "Insee")}</p></div>
    </div>`;
  }

  /* ---------- Rendu ---------- */
  const VIEWS = [["foyer", "👪", "Mon foyer"], ["programmes", "🗳️", "Ce que changent les programmes"], ["impots", "🧾", "Où vont mes impôts"], ["recu", "🎁", "Ce que je reçois"]];
  function render() {
    const rootEl = document.getElementById("profilContent");
    if (!rootEl) return;
    if (!data) { rootEl.innerHTML = '<div class="panel"><p class="small">Chargement…</p></div>'; return; }
    rootEl.innerHTML = `<div class="panel pf-hero"><div><span class="eyebrow">MON PROFIL · SIMULATIONS INDICATIVES</span><h2>Et pour mon foyer, ça change quoi ?</h2>
        <p>Renseigne quelques éléments facultatifs sur ton foyer. Tu peux estimer tes impôts et tes aides, puis comparer l’effet des mesures sur ta situation avec celui de foyers de même composition à différents niveaux de revenus. Pour voir qui gagne, qui perd et dans quelle proportion.</p></div>
        <div class="pf-lock" aria-hidden="true">🔒<small>Rien n'est envoyé</small></div></div>
      <div class="pf-tabs" role="tablist" aria-label="Rubriques de Mon profil">${VIEWS.map(([k, ic, lb]) => `<button type="button" role="tab" id="pfTab-${k}" aria-controls="pfView" aria-selected="${view === k}" class="${view === k ? "is-on" : ""}" data-pf-view="${k}"><span aria-hidden="true">${ic}</span>${lb}</button>`).join("")}</div>
      <div id="pfSummary"></div>
      <div id="pfView" role="tabpanel" aria-labelledby="pfTab-${view}"></div>
      <p class="pf-notice small">${h(data.notice)} Barèmes : ${data.parametres.ir.annee.toLowerCase()} ; allocations au ${new Date(data.parametres.allocations_familiales.date).toLocaleDateString("fr-FR")}. ${h(data.parametres.ir.note)} Pour un calcul officiel : <a href="https://www.impots.gouv.fr/simulateurs" target="_blank" rel="noopener">simulateurs d'impots.gouv.fr ↗</a></p>`;
    renderView();
  }
  function renderView() {
    const v = document.getElementById("pfView");
    if (!v) return;
    const b = bilan(data.parametres, profile);
    document.getElementById("pfSummary").innerHTML = summaryHtml(b);
    if (view === "foyer") {
      v.innerHTML = `<div class="pf-foyer">${formHtml()}<div class="pf-next panel"><h3>Ensuite</h3>${VIEWS.slice(1).map(([k, ic, lb]) => `<button type="button" class="pf-next-btn" data-pf-view="${k}"><span aria-hidden="true">${ic}</span><b>${lb}</b><i aria-hidden="true">→</i></button>`).join("")}</div></div>`;
    } else refreshResults(b);
  }
  function refreshResults(b) {
    const v = document.getElementById("pfView");
    if (!v || view === "foyer") { const s = document.getElementById("pfSummary"); if (s) s.innerHTML = summaryHtml(b || bilan(data.parametres, profile)); return; }
    b = b || bilan(data.parametres, profile);
    v.innerHTML = view === "programmes" ? programmesHtml() : view === "impots" ? impotsHtml(b) : recuHtml(b);
  }
  function setPath(path, value) {
    const keys = path.split(".");
    let o = profile;
    for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
    o[keys[keys.length - 1]] = value;
  }

  /* ---------- Événements ---------- */
  document.addEventListener("input", e => {
    const t = e.target;
    if (t.matches && t.matches("[data-pf-guess]")) { const o = t.parentElement.querySelector("output"); if (o) o.textContent = t.value + " €"; guesses[t.dataset.pfGuess] = { val: Number(t.value), done: false }; return; }
    if (!t.matches || !t.matches("[data-pf]") || t.type === "checkbox" || t.tagName === "SELECT") return;
    setPath(t.dataset.pf, t.value);
    persist();
    refreshResults();
    if (t.dataset.pf.startsWith("enfants.")) { const lab = t.closest(".pf-kid"); if (lab) { const ic = lab.querySelector("[aria-hidden]"); const a = Number(t.value); if (ic) ic.textContent = t.value === "" ? "🧒" : a < 3 ? "👶" : a < 11 ? "🧒" : "🧑"; } }
  });
  document.addEventListener("change", e => {
    const t = e.target;
    if (!t.matches || !t.matches("[data-pf]")) return;
    if (t.type === "checkbox") setPath(t.dataset.pf, t.checked);
    else if (t.tagName === "SELECT") {
      setPath(t.dataset.pf, t.value);
      const box = document.getElementById("pfAdults");
      if (box) box.innerHTML = activeAdults(profile).map(adultHtml).join("");
      const again = document.querySelector(`[data-pf="${CSS.escape(t.dataset.pf)}"]`); if (again) again.focus();
    } else return;
    persist();
    refreshResults();
  });
  document.addEventListener("toggle", e => {
    const d = e.target;
    if (d && d.matches && d.matches("details.pf-cand")) { if (d.open) openCards.add(d.dataset.pfCand); else openCards.delete(d.dataset.pfCand); }
  }, true);
  document.addEventListener("click", e => {
    const t = e.target.closest ? e.target.closest("[data-pf-view],[data-pf-couple],[data-pf-kids],[data-pf-logement],[data-pf-reset],[data-pf-ticket],[data-pf-reveal],[data-pf-replay]") : null;
    if (!t || !document.getElementById("profilContent").contains(t)) return;
    if (t.dataset.pfView) {
      view = t.dataset.pfView; render();
      const tab = document.getElementById("pfTab-" + view); if (tab) { tab.focus({ preventScroll: true }); tab.scrollIntoView({ block: "nearest", inline: "center" }); }
      const top = document.getElementById("profil"); if (top && t.classList.contains("pf-next-btn")) top.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (t.dataset.pfCouple) {
      profile.couple = t.dataset.pfCouple === "1";
      while (profile.adultes.length < 2) profile.adultes.push({ age: "", statut: "salarie", net: "", partiel: false });
      persist(); renderView();
      const b2 = document.querySelector(`[data-pf-couple="${t.dataset.pfCouple}"]`); if (b2) b2.focus();
      return;
    }
    if (t.dataset.pfKids) {
      if (t.dataset.pfKids === "1") profile.enfants.push(""); else profile.enfants.pop();
      const k = document.getElementById("pfKids"); if (k) k.innerHTML = kidsHtml();
      persist(); refreshResults();
      if (t.dataset.pfKids === "1") { const inputs = document.querySelectorAll("#pfKids input"); const last = inputs[inputs.length - 1]; if (last) last.focus(); }
      else { const btn = document.querySelector(`[data-pf-kids="-1"]`); if (btn && !btn.disabled) btn.focus(); else { const plus = document.querySelector(`[data-pf-kids="1"]`); if (plus) plus.focus(); } }
      return;
    }
    if (t.dataset.pfLogement) {
      profile.logement = profile.logement === t.dataset.pfLogement ? "" : t.dataset.pfLogement;
      document.querySelectorAll("[data-pf-logement]").forEach(b => { const on = b.dataset.pfLogement === profile.logement; b.classList.toggle("is-on", on); b.setAttribute("aria-pressed", on); });
      persist(); refreshResults(); return;
    }
    if (t.hasAttribute("data-pf-reset")) { profile = defaultProfile(); persist(); renderView(); return; }
    if (t.dataset.pfTicket) { ticketMode = t.dataset.pfTicket === "moi" ? "moi" : "1000"; refreshResults(); const again = document.querySelector(`[data-pf-ticket="${t.dataset.pfTicket}"]`); if (again) again.focus(); return; }
    if (t.dataset.pfReveal) {
      const id = t.dataset.pfReveal, input = document.querySelector(`[data-pf-guess="${CSS.escape(id)}"]`);
      guesses[id] = { val: input ? Number(input.value) : 10, done: true };
      refreshResults();
      const q = document.querySelector(`[data-pf-guess="${CSS.escape(id)}"]`); if (q) { const ans = q.closest(".pf-game-q").querySelector(".pf-game-answer"); if (ans) { ans.setAttribute("tabindex", "-1"); ans.focus({ preventScroll: true }); } }
      return;
    }
    if (t.hasAttribute("data-pf-replay")) { guesses = {}; refreshResults(); }
  });

  /* Raccourci depuis « Mon espace » (sur mobile, la barre du bas ne contient pas l'onglet). */
  function teaser() {
    const home = document.getElementById("companionToday");
    if (!home || document.getElementById("pfTeaser")) return;
    home.insertAdjacentHTML("afterend", `<button type="button" id="pfTeaser" class="pf-teaser" data-ui-tab="profil"><span class="pf-teaser-ico" aria-hidden="true">👪</span><span><small>NOUVEAU · MON PROFIL</small><b>Et pour mon foyer, ça change quoi ?</b><span>Impôt, aides, mesures des candidats, où va l'argent public : en quelques cases, sans rien envoyer.</span></span><i aria-hidden="true">→</i></button>`);
  }
  function start() {
    teaser();
    if (typeof showTab === "function") {
      const baseTab = window.showTab || showTab;
      window.showTab = function (t) { const r = baseTab.apply(this, arguments); if (t === "profil") render(); return r; };
    }
    render();
    fetch(DATA_URL, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(json => { data = json; render(); })
      .catch(() => { const el = document.getElementById("profilContent"); if (el) el.innerHTML = '<div class="panel"><p class="small">Données du profil indisponibles pour le moment.</p></div>'; });
  }
  /* Synthèse pour le tableau de bord de « Mon espace » (rien n'est envoyé). */
  function summary() {
    const b = data ? bilan(data.parametres, profile) : null;
    return { filled: filled(), kept: Boolean(profile.garder), couple: profile.couple, enfants: profile.enfants.length, logement: LOGEMENTS[profile.logement] || "", ir: b ? b.ir : null, irConnu: b ? b.irConnu : false, af: b ? b.af / 12 : null, ars: b ? b.ars : null, parts: b ? b.parts : null, eur };
  }
  root.Profil = { render, calc: Calc, summary };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(typeof window !== "undefined" ? window : globalThis);
