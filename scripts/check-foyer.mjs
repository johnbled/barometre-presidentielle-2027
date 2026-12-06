// Vérifie data/foyer.json et les calculs de js/profil.js sur des cas de référence.
// Usage : node scripts/check-foyer.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const root = new URL("../", import.meta.url);
const data = JSON.parse(readFileSync(new URL("data/foyer.json", root), "utf8"));
const ref = JSON.parse(readFileSync(new URL("data/referentiel.json", root), "utf8"));
const C = require(new URL("js/profil.js", root).pathname);
const P = data.parametres;
let errors = 0;
const check = (label, fn) => { try { fn(); console.log("ok  " + label); } catch (e) { errors++; console.error("ERR " + label + "\n    " + e.message); } };

check("sources : URL https et titre", () => {
  for (const [id, s] of Object.entries(data.sources)) assert.ok(/^https:\/\//.test(s.url) && s.titre, id);
});
check("mesures : source connue et candidat du référentiel", () => {
  const ids = new Set(ref.candidates.map(c => c.id));
  for (const m of data.mesures) {
    assert.ok(data.sources[m.source], m.id + " source");
    if (m.source2) assert.ok(data.sources[m.source2], m.id + " source2");
    assert.ok(ids.has(m.candidate_id), m.id + " candidat");
  }
});
check("dépenses publiques : la somme des postes correspond au total à 1 Md€ près", () => {
  const sum = P.depenses_publiques.postes.reduce((s, x) => s + x.md, 0);
  assert.ok(Math.abs(sum - P.depenses_publiques.total_md) <= 1, String(sum));
});

const couple2 = (R, ages = [8, 5]) => ({ couple: true, adultes: [], enfants: ages, rniConnu: R });
check("parts : couple 2 enfants = 3 ; 3 enfants = 4 ; parent isolé 1 enfant = 2", () => {
  assert.equal(C.parts(couple2(0)), 3);
  assert.equal(C.parts(couple2(0, [1, 2, 3])), 4);
  assert.equal(C.parts({ couple: false, enfants: [4] }), 2);
  assert.equal(C.parts(couple2(0), { partPleine2e: true }), 3.5);
});
check("barème : célibataire 30 000 € = 2 104 € avant décote", () => {
  assert.equal(Math.round(C.impotBareme(P, 30000, 1)), 2104);
});
check("impôt : célibataire 30 000 € = 2 103 € (pas de décote au-dessus de 1 982 €)", () => {
  assert.equal(C.impot(P, { couple: false, enfants: [], rniConnu: 30000 }), 2103);
});
check("impôt : couple 2 enfants 60 000 € ≈ 2 543 € (quotient + décote)", () => {
  assert.equal(C.impot(P, couple2(60000)), 2543);
});
check("impôt : plafonnement du quotient familial à 1 807 € par demi-part", () => {
  const R = 200000, sans = C.impot(P, { couple: true, enfants: [], rniConnu: R }), avec = C.impot(P, couple2(R));
  assert.equal(sans - avec, 2 * 1807);
});
check("impôt : nul sous le seuil de recouvrement", () => {
  assert.equal(C.impot(P, { couple: false, enfants: [], rniConnu: 13000 }), 0);
});
check("allocations familiales : 2 enfants sous plafond = 152,25 € par mois", () => {
  assert.equal(Math.round(C.allocationsFamiliales(P, couple2(50000), 50000) / 12 * 100), 15225);
  assert.equal(Math.round(C.allocationsFamiliales(P, couple2(150000), 150000) / 12 * 100), Math.round(152.25 / 4 * 100));
  assert.equal(C.allocationsFamiliales(P, couple2(50000, [5]), 50000), 0);
});
check("allocation de rentrée : 2 enfants de 8 et 12 ans sous plafond", () => {
  assert.equal(Math.round(C.ars(P, couple2(30000, [8, 12]), 30000) * 100), Math.round((426.87 + 450.41) * 100));
  assert.equal(C.ars(P, couple2(60000, [8, 12]), 60000), 0);
});
check("mesures : toutes calculables sans erreur sur un foyer type", () => {
  const p = { couple: true, adultes: [{ age: 28, statut: "salarie", net: 1550 }, { age: 34, statut: "salarie", net: 2600 }], enfants: [1, 6], rniConnu: "" };
  const b = C.bilan(P, p);
  const ctx = { R: b.R, per: b.per, irEstime: b.irEstime, af: b.af };
  for (const m of data.mesures) {
    const r = C.mesure(P, m, p, ctx);
    if (r && r.chiffre !== false) assert.ok(Number.isFinite(r.min) && Number.isFinite(r.max), m.id);
  }
});

check("comparaison distributive : les mesures sont calculables sur les quatre foyers repères", () => {
  const p = { couple: true, adultes: [{ age: 38 }, { age: 35 }], enfants: [7, 3] };
  const refs = C.foyersDeComparaison(P, p);
  assert.deepEqual(refs.map(x => x.id), ["modeste", "moitie", "median", "aise"]);
  for (const m of data.mesures) {
    for (const f of refs) {
      const r = C.mesure(P, m, f.profil, f.ctx);
      if (r && r.chiffre !== false) {
        assert.ok(Number.isFinite(r.min), m.id + " / " + f.id + " min");
        assert.ok(Number.isFinite(r.max), m.id + " / " + f.id + " max");
      }
    }
  }
});

check("unités de consommation : couple + 2 enfants de moins de 14 ans = 2,1 ; un ado compte 0,5", () => {
  assert.equal(Math.round(C.unitesConso(P, couple2(0)) * 10), 21);
  assert.equal(Math.round(C.unitesConso(P, couple2(0, [15, 5])) * 10), 23);
});
check("place dans la distribution : la médiane Insee tombe à 50 %", () => {
  assert.equal(C.positionDecile(P, P.niveaux_de_vie.deciles[4]).pct, 50);
  assert.equal(C.positionDecile(P, P.niveaux_de_vie.deciles[8] * 2).dixieme, 10);
});
check("foyers de comparaison : niveau de vie atteint à 50 € près", () => {
  const p = { couple: true, adultes: [{ age: 36 }, { age: 34 }], enfants: [7, 2] };
  for (const f of C.foyersDeComparaison(P, p)) assert.ok(Math.abs(f.nv - [13970, 19340, 26740, 48580][["modeste", "moitie", "median", "aise"].indexOf(f.id)]) < 50, f.id + " " + f.nv);
});
check("lecture : une hausse du SMIC profite surtout aux foyers modestes", () => {
  const p = { couple: true, adultes: [{ age: 40 }, { age: 40 }], enfants: [] };
  const ms = data.mesures.filter(m => m.id === "melenchon-smic");
  const rows = C.foyersDeComparaison(P, p).map(f => ({ t: C.totalCandidat(P, ms, f.profil, f.ctx), dispo: f.dispo }));
  assert.equal(C.lecture(rows[1], rows[3]), "modestes");
});

check("autres mesures fiscales : source, candidat, sens et cible connus", () => {
  const ids = new Set(ref.candidates.map(c => c.id));
  const A = data.autres_mesures_fiscales;
  for (const x of A.liste) {
    assert.ok(data.sources[x.source], x.titre + " source");
    assert.ok(ids.has(x.candidate_id), x.titre + " candidat");
    assert.ok(["hausse", "baisse", "stable"].includes(x.sens), x.titre + " sens");
    assert.ok(A.cibles[x.cible], x.titre + " cible");
  }
});
check("barème à 14 tranches : baisse sous ~4 000 € nets (personne seule), hausse au-dessus", () => {
  const m = data.mesures.find(x => x.id === "melenchon-ir-14-tranches");
  const gain = net => { const p = { couple: false, adultes: [{ statut: "salarie", net }], enfants: [] }; const c = C.contexte(P, p); return C.mesure(P, m, p, c.ctx).min; };
  assert.ok(gain(2000) > 0 && gain(3800) > 0, "baisse attendue");
  assert.ok(gain(4500) < 0 && gain(10000) < 0, "hausse attendue");
});

if (errors) { console.error(`\n${errors} vérification(s) en échec`); process.exit(1); }
console.log("\nToutes les vérifications du profil foyer passent.");
