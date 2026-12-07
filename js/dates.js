/* Dates lisibles : les données publiques stockent les dates au format technique AAAA-MM-JJ
   (« 2026-12-07 »). Ce module les affiche en français (« 7 déc. 2026 ») partout dans la page,
   y compris dans le contenu ajouté plus tard (fiches, actualités, sondages), sans toucher
   aux données, aux champs de saisie ni aux liens. */
(function () {
  "use strict";
  const ISO = /\b(20\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g;
  const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "CODE", "PRE", "NOSCRIPT"]);
  const format = (_, y, m, d) => Number(d) + " " + MONTHS[Number(m) - 1] + " " + y;

  function fixText(node) {
    const text = node.nodeValue;
    if (!text || text.length < 10 || !/20\d\d-\d\d-\d\d/.test(text)) return;
    const parent = node.parentElement;
    if (!parent || SKIP.has(parent.tagName) || parent.isContentEditable) return;
    const next = text.replace(ISO, format);
    if (next !== text) node.nodeValue = next;
  }
  function fixTree(root) {
    if (!root) return;
    if (root.nodeType === 3) { fixText(root); return; }
    if (root.nodeType !== 1 || SKIP.has(root.tagName)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) fixText(n);
  }

  window.formatIsoDates = fixTree;

  function start() {
    fixTree(document.body);
    new MutationObserver(records => {
      for (const r of records) {
        if (r.type === "characterData") fixText(r.target);
        else r.addedNodes.forEach(fixTree);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
