// Agenda de l'élection : dates clés sourcées, check-list « prêt·e à voter », questions fréquentes.
import { html, raw, fmtDate, daysUntil, safeUrl } from "../util.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import { empty, sourceLink, tabs, pager, pageOf, setPage } from "../components.js";

let agendaOpened = false;

export function view(model) {
  const cal = model.calendar;
  if (!cal) return { title: "Agenda", html: String(empty("Calendrier indisponible pour le moment.")) };
  const src = (id) => cal.sources?.[id];
  const done = new Set(store.prefs.checklist || []);
  const next = cal.events.find((e) => daysUntil(e.date) >= 0);
  // Six dates par page ; on ouvre sur la page qui contient la prochaine échéance.
  const nextIdx = Math.max(0, cal.events.indexOf(next));
  if (!agendaOpened) { setPage("agenda", Math.floor(nextIdx / 6)); agendaOpened = true; }
  const pgA = pageOf("agenda", cal.events.length, 6);
  const pageEvents = cal.events.slice(pgA.start, pgA.end);
  return {
    title: "Agenda",
    html: html`
    <header class="page-head"><div><p class="eyebrow">Agenda de l’élection</p><h1>Les dates clés</h1><p class="lede">${cal.notice || ""}</p></div>
    ${next ? html`<div class="card countdown"><b>${daysUntil(next.date)}</b><span>jours avant : ${next.title}</span></div>` : ""}</header>
    ${tabs("agenda", [
      { key: "dates", label: "Dates", count: cal.events.length, content: html`<section class="card" data-paged="agenda"><h2 class="sr-only">Calendrier</h2><ol class="agenda">${pageEvents.map((e) => {
        const n = daysUntil(e.date);
        const s = src(e.source);
        const act = e.action && src(e.action.source);
        return html`<li class="${n < 0 ? "past" : ""} ${e === next ? "next" : ""}"><span class="date-box"><b>${new Date(e.date).getDate()}</b><small>${new Date(e.date).toLocaleDateString("fr-FR", { month: "short", year: "2-digit" })}</small></span>
          <div><h3>${e.title}${e.precision ? html` <small class="muted">(${e.precision})</small>` : ""}</h3><p>${e.text || ""}</p>
          <p class="small">${s ? sourceLink(s.titre, s.url) : ""}${act && safeUrl(act.url) ? html` · <a href="${safeUrl(act.url)}" target="_blank" rel="noopener">${e.action.label} ${raw(icon("external"))}</a>` : ""}</p></div></li>`;
      })}</ol>${pager("agenda", pgA, { label: "Pages du calendrier" })}</section>` },
      cal.checklist?.length && { key: "ready", label: "Prêt·e à voter", content: html`${cal.checklist?.length ? html`<section class="card"><h2>Prêt·e à voter ?</h2><ul class="checklist">${cal.checklist.map((c) => html`<li><label><input type="checkbox" data-check="${c.id}" ${done.has(c.id) ? "checked" : ""}><span><strong>${c.title}</strong><small>${c.text || ""} ${src(c.source) ? sourceLink("En savoir plus", src(c.source).url) : ""}</small></span></label></li>`)}</ul></section>` : ""}` },
      cal.faq?.length && { key: "faq", label: "Questions", content: html`${cal.faq?.length ? html`<section class="card"><h2>Questions fréquentes</h2>${cal.faq.map((q) => html`<details class="faq"><summary>${q.q}</summary><p>${q.a}</p></details>`)}</section>` : ""}` },
    ], { cls: "boxed" })}
`,
    mount(root) {
      root.addEventListener("change", (e) => {
        const id = e.target.dataset.check;
        if (!id) return;
        const set = new Set(store.prefs.checklist || []);
        e.target.checked ? set.add(id) : set.delete(id);
        store.setPref("checklist", [...set]);
      });
    },
  };
}
