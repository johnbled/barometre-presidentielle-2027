// Petits utilitaires partagés : échappement HTML, dates en français, recherche sans accents.

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

/** Gabarit HTML : échappe les valeurs, sauf les tableaux (concaténés) et les objets marqués raw(). */
export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => {
    // Attribut ARIA booléen (aria-selected="${x}") : false doit s'écrire "false", pas disparaître.
    const aria = typeof v === "boolean" && /aria-[a-z]+="$/.test(strings[i]);
    out += (aria ? String(v) : render(v)) + strings[i + 1];
  });
  return { __html: out, toString() { return out; } };
}
function render(v) {
  if (v === null || v === undefined || v === false) return "";
  if (Array.isArray(v)) return v.map(render).join("");
  if (typeof v === "object" && "__html" in v) return v.__html;
  return esc(v);
}
export const raw = (s) => ({ __html: String(s), toString() { return String(s); } });

export const safeUrl = (url) => (/^https?:\/\//i.test(String(url || "")) ? String(url) : "");

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const MONTHS_LONG = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export function parseDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ""));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}
export function fmtDate(s, { long = false, year = "auto" } = {}) {
  const d = parseDate(s);
  if (!d) return String(s || "");
  const showYear = year === true || (year === "auto" && d.getFullYear() !== new Date().getFullYear());
  return `${d.getDate()}${d.getDate() === 1 ? "er" : ""} ${(long ? MONTHS_LONG : MONTHS)[d.getMonth()]}${showYear ? " " + d.getFullYear() : ""}`;
}
export function daysAgo(s) {
  const d = parseDate(s);
  if (!d) return Infinity;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((today - d) / 86400000);
}
export function relDate(s) {
  const n = daysAgo(s);
  if (n === 0) return "aujourd’hui";
  if (n === 1) return "hier";
  if (n > 1 && n < 7) return `il y a ${n} jours`;
  return fmtDate(s);
}
export function daysUntil(s) {
  return -daysAgo(s);
}

export const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const initials = (name) => String(name || "?").split(/[\s-]+/).filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

export const pct = (n, digits = 0) => (n === null || n === undefined || Number.isNaN(n) ? "—" : `${Number(n).toFixed(digits).replace(".", ",")}\u00a0%`);
export const num = (n) => (typeof n === "number" ? n.toLocaleString("fr-FR") : n ?? "");

export const plural = (n, one, many) => `${num(n)} ${n > 1 ? many : one}`;

export function debounce(fn, ms = 200) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

/** Avatar : portrait si disponible, initiales sinon (et en repli si l'image ne charge pas). */
export function avatar(c, size = "md") {
  const ini = initials(c?.name);
  const url = (c?.portrait_thumb && /^medias\/[\w-]+\.webp$/.test(c.portrait_thumb) ? c.portrait_thumb : "") || safeUrl(c?.portrait_url);
  return html`<span class="avatar avatar-${size}" aria-hidden="true" data-initials="${ini}">${url ? html`<img src="${url}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}<span>${ini}</span></span>`;
}
