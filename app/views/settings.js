// « Mes données » : sujets prioritaires, personnalités suivies, sauvegarde, export/import, effacement, méthode.
import { html, raw, avatar, fmtDate } from "../util.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import { priorityChip } from "./home.js";
import { sectionHead, tabs } from "../components.js";
import { foyer } from "../foyer.js";
import { hasBackup, undoImport } from "../transfer.js";
import * as notify from "../notify.js";

export function view(model) {
  const followed = store.followed().map((id) => model.byId.get(id)).filter(Boolean);
  const answered = Object.values(store.answers).filter((a) => a?.stance).length;
  return {
    title: "Mes données",
    html: html`
    <header class="page-head"><div><p class="eyebrow">Réglages</p><h1>Mes données</h1><p class="lede">Tout ce que vous renseignez reste dans ce navigateur. Aucun compte, aucun envoi à un serveur.</p></div></header>
    ${tabs("settings", [
      { key: "prio", label: "Mes priorités", count: store.prefs.priorities.length, content: html`<section class="card">
        ${sectionHead("Mes sujets prioritaires", { sub: "Ils remontent en tête de votre veille, même sans avoir répondu au questionnaire." })}
        ${model.domains.map((d) => html`<h3 class="dom-title">${d.short}</h3><div class="chips wrap">${d.topics.map((t) => priorityChip(model, t.id))}</div>`)}
      </section>` },
      { key: "suivies", label: "Personnalités suivies", count: followed.length, content: html`<section class="card">
          ${sectionHead("Personnalités suivies", { link: "#/candidats", linkLabel: "Ajouter" })}
          ${followed.length ? html`<ul class="people-list">${followed.map((c) => html`<li class="person-row"><a href="#/candidat/${c.id}" class="person-main">${avatar(c, "sm")}<span><strong>${c.name}</strong><small>${c.party || ""}</small></span></a><button type="button" class="btn-text" data-action="follow" data-id="${c.id}">Ne plus suivre</button></li>`)}</ul>` : html`<p class="muted">Aucune pour l’instant.</p>`}
        </section>` },
      { key: "appareils", label: "Appareils et alertes", content: html`<div class="settings-grid"><section class="card">
          ${sectionHead("Sur un autre appareil")}
          <p class="small">Retrouvez vos réponses, vos personnalités suivies, vos priorités et votre foyer sur votre téléphone ou votre ordinateur, par QR code ou par lien. Aucun compte, aucun serveur.</p>
          <div class="btn-row"><button type="button" class="btn" data-action="transfer">${raw(icon("external"))} Transférer vers un autre appareil</button>${hasBackup() ? html`<button type="button" class="btn btn-ghost" id="undo">Annuler le dernier transfert reçu</button>` : ""}</div>
        </section><section class="card">
          ${sectionHead("Notifications")}
          ${notify.supported() ? html`
          <p class="small">Recevez une alerte quand un nouveau sondage paraît ou qu’un article cite une personnalité que vous suivez${followed.length ? "" : " (sans personnalité suivie : tous les nouveaux articles)"}. Facultatif, sans compte : c’est votre navigateur qui vérifie les données publiques.</p>
          <label class="switch"><input type="checkbox" id="notif" ${notify.enabled() ? "checked" : ""}><span>Me prévenir des nouveautés</span></label>
          <div class="btn-row" id="notif-test" ${notify.enabled() ? "" : "hidden"}><button type="button" class="btn btn-ghost btn-sm" id="notif-try">Envoyer une notification d’essai</button></div>
          <p class="small muted" id="notif-msg" aria-live="polite"></p>` : html`<p class="small muted">Ce navigateur ne permet pas les notifications de sites. Le bloc « Depuis votre visite » de votre veille résume les nouveautés à chaque ouverture.</p>`}
        </section></div>` },
      { key: "sauvegarde", label: "Sauvegarde et méthode", content: html`<div class="settings-grid"><section class="card">
          ${sectionHead("Sauvegarde")}
          <p>${answered} réponses enregistrées.</p>
          <label class="switch"><input type="checkbox" id="persist" ${store.persistence ? "checked" : ""}><span>Conserver mes réponses sur cet appareil</span></label>
          <div class="btn-row">
            <button type="button" class="btn btn-ghost" id="exp">Exporter (fichier)</button>
            <label class="btn btn-ghost">Importer<input type="file" id="imp" accept=".json,application/json" hidden></label>
            <button type="button" class="btn btn-danger" id="clr">Tout effacer</button>
          </div>
          <p class="small muted" id="msg" aria-live="polite">Le fichier sert de sauvegarde ; pour changer d’appareil, le transfert (onglet « Appareils et alertes ») est plus simple.</p>
        </section><section class="card">
          ${sectionHead("Méthode et sources")}
          <p class="small">${model.notice}</p>
          <p class="small muted">Données mises à jour le ${fmtDate(model.updatedAt, { long: true, year: true })}. Signaler une erreur : <a href="https://github.com/johnbled/barometre-presidentielle-2027/issues" target="_blank" rel="noopener">ouvrir un ticket</a>.</p>
          <p class="btn-row"><a class="btn btn-ghost" href="#/methode">Méthode et charte de neutralité</a><button type="button" class="btn btn-ghost" data-action="welcome">Revoir la présentation du site</button></p>
          <p class="small"><a href="./ancienne-version.html">Ancienne version du site</a></p>
        </section></div>` },
    ], { cls: "boxed" })}`,
    mount(root) {
      const msg = root.querySelector("#msg");
      root.querySelector("#undo")?.addEventListener("click", () => { if (confirm("Revenir aux données présentes avant le dernier transfert ?")) undoImport(); });
      const nbox = root.querySelector("#notif");
      if (nbox) {
        const nmsg = root.querySelector("#notif-msg");
        const explain = async () => {
          if (!notify.enabled()) { nmsg.textContent = Notification.permission === "denied" ? "Les notifications sont bloquées pour ce site dans les réglages du navigateur." : ""; return; }
          const cap = await notify.capability();
          nmsg.textContent = cap === "background"
            ? "Activé. Votre navigateur vérifie les nouveautés environ une fois par jour, même Civik fermé."
            : "Activé. Sur cet appareil, les alertes arrivent tant qu’un onglet Civik reste ouvert (vérification toutes les deux heures). Pour les recevoir Civik fermé, installez le site comme application dans Chrome ou Edge.";
        };
        explain();
        nbox.addEventListener("change", async () => {
          if (nbox.checked) {
            const r = await notify.enable(model);
            if (!r.ok) nbox.checked = false;
          } else await notify.disable(model);
          root.querySelector("#notif-test").hidden = !notify.enabled();
          explain();
        });
        root.querySelector("#notif-try").addEventListener("click", () => notify.test().catch(() => { nmsg.textContent = "La notification d’essai n’a pas pu s’afficher."; }));
      }
      root.querySelector("#persist").addEventListener("change", (e) => store.setPersistence(e.target.checked));
      root.querySelector("#exp").addEventListener("click", () => {
        const blob = new Blob([JSON.stringify(store.exportPayload(), null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `civik-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      });
      root.querySelector("#imp").addEventListener("change", async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          store.importPayload(JSON.parse(await file.text()), new Set(model.topics.keys()));
        } catch (err) {
          msg.textContent = "Import impossible : " + err.message;
        }
      });
      root.querySelector("#clr").addEventListener("click", () => {
        if (confirm("Effacer toutes vos réponses, votre foyer, vos préférences et personnalités suivies sur cet appareil ?")) { foyer.reset(); store.clearAll(); }
      });
    },
  };
}
