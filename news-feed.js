/* Fil d'actualité de la présidentielle 2027.
 * Données : data/actualites.json (source de vérité du fil).
 * Dépend des globales du script principal : reference, questions, domains, explanations,
 * answers, esc, collectionButton, showTab, selectDomain, goToQuestion, domainQuestions.
 */
(function(){
 "use strict";
 const NEWS_URL="./data/actualites.json";
 const PAGE=(window.matchMedia&&window.matchMedia("(max-width:760px)").matches)?6:10;
 const state={data:null,loading:null,limit:PAGE,limitKey:"",filters:{q:"",candidate:"all",domain:"all",category:"all",period:"all",priorities:false}};
 const DEFAULT_CATEGORIES={candidatures:"Candidatures",programmes:"Programmes",propositions:"Propositions",alliances:"Alliances et primaires",campagne:"Vie de campagne"};
 const CATEGORY_ICONS={candidatures:"✋",programmes:"📘",propositions:"💡",alliances:"🤝",campagne:"📣"};

 const ref=()=>window.reference||(typeof reference!=="undefined"?reference:null);
 const escape=s=>typeof esc==="function"?esc(s):String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const norm=s=>String(s||"").toLocaleLowerCase("fr").normalize("NFD").replace(/[̀-ͯ]/g,"");
 const categories=()=>Object.assign({},DEFAULT_CATEGORIES,state.data?.categories||{});
 const questionById=id=>(typeof questions!=="undefined"?questions:[]).find(q=>q.id===id);
 const candidateById=id=>(ref()?.candidates||[]).find(c=>c.id===id);

 function items(){
  // Le fil dédié prime ; les éventuelles entrées restées dans le référentiel complètent sans doublon.
  const own=state.data?.items||[];
  const seen=new Set(own.map(n=>n.url));
  const legacy=(ref()?.news||[]).filter(n=>n&&n.url&&!seen.has(n.url));
  return own.concat(legacy).slice().sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
 }

 function attach(o){
  // Appelé par loadRef : fusionne le fil dédié dans reference.news pour les fiches et le graphique des sondages.
  if(o&&state.data){
   const own=state.data.items||[],seen=new Set(own.map(n=>n.url));
   o.news=own.concat((o.news||[]).filter(n=>n&&n.url&&!seen.has(n.url)));
  }
  return o;
 }

 function load(force=false){
  if(state.loading&&!force)return state.loading;
  state.loading=fetch(NEWS_URL+(force?"?t="+Date.now():""),{cache:force?"no-store":"default"})
   .then(r=>{if(!r.ok)throw Error("HTTP "+r.status);return r.json()})
   .then(data=>{
    if(!data||!Array.isArray(data.items))throw Error("Format invalide");
    state.data=data;
    const r=ref();if(r)attach(r);
    renderFeatured();
    if(typeof renderCandidates==="function")renderCandidates();
    if(typeof renderPollChart==="function")renderPollChart();
    if(typeof renderDashboard==="function")renderDashboard();
    render();
   })
   .catch(()=>{render()});
  return state.loading;
 }

 function priorityTopics(){
  const a=typeof answers!=="undefined"?answers:{};
  return new Set(Object.keys(a).filter(id=>a[id]?.stance&&((Number(a[id].importance)||3)>=4||a[id].redline)));
 }

 function domainOf(topicId){return questionById(topicId)?.domain_id||null}

 function matches(n,f,prio){
  if(f.candidate!=="all"&&!(n.candidate_ids||[]).includes(f.candidate))return false;
  if(f.category!=="all"&&n.category!==f.category)return false;
  if(f.domain!=="all"&&!(n.topic_ids||[]).some(t=>domainOf(t)===f.domain))return false;
  if(f.priorities&&prio.size&&!(n.topic_ids||[]).some(t=>prio.has(t)))return false;
  if(f.period!=="all"){
   const latest=state.data?.updated_at||items()[0]?.date;
   if(latest&&n.date){const days=(new Date(latest+"T12:00:00Z")-new Date(n.date+"T12:00:00Z"))/864e5;if(days>Number(f.period))return false}
  }
  if(f.q){
   const names=(n.candidate_ids||[]).map(id=>candidateById(id)?.name||id).join(" ");
   const topics=(n.topic_ids||[]).map(id=>questionById(id)?.title||id).join(" ");
   if(!norm([n.title,n.summary,n.source_title,names,topics].join(" ")).includes(norm(f.q)))return false;
  }
  return true;
 }

 function formatDay(date){
  if(!date)return "Date non précisée";
  const d=new Date(date+"T12:00:00Z");
  return d.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Europe/Paris"});
 }

 // Mise en avant compacte sur l'accueil : toujours le premier article du fil trié par date.
 function renderFeatured(){
  const host=document.getElementById("homeFeaturedNews");if(!host)return;
  const latest=items()[0];
  if(!latest){host.innerHTML="";return}
  const cats=categories();
  const media=latest.image_url
   ? '<img src="'+escape(latest.image_url)+'" alt="'+escape(latest.image_alt||"")+'" loading="eager" decoding="async" onerror="this.remove()">'
   : '<span class="home-featured-fallback" aria-hidden="true">CIVIK · 2027</span>';
  const credit=latest.image_credit?'<small class="home-featured-credit">'+escape(latest.image_credit)+'</small>':"";
  host.innerHTML='<article class="home-featured">'+
   '<a class="home-featured-media" href="'+escape(latest.url||"#")+'" target="_blank" rel="noopener" aria-label="Ouvrir l’article : '+escape(latest.title||"Actualité")+'">'+media+'<span class="home-featured-label">À LA UNE</span>'+credit+'</a>'+
   '<div class="home-featured-copy"><div class="home-featured-meta"><span>'+(cats[latest.category]?escape(cats[latest.category]):"Actualité")+'</span><time datetime="'+escape(latest.date||"")+'">'+escape(formatDay(latest.date))+'</time></div>'+
   '<h2><a id="homeFeaturedTitle" href="'+escape(latest.url||"#")+'" target="_blank" rel="noopener">'+escape(latest.title||"Actualité")+'</a></h2>'+
   '<p>'+escape(latest.summary||"Les dernières informations de la campagne présidentielle.")+'</p>'+
   '<div class="home-featured-footer"><span>'+escape(latest.source_title||"Source")+'</span><a href="'+escape(latest.url||"#")+'" target="_blank" rel="noopener">Lire l’article <span aria-hidden="true">↗</span></a></div></div></article>';
 }

 function personChips(n){
  return (n.candidate_ids||[]).map(id=>{
   const c=candidateById(id);if(!c)return "";
   const img=c.portrait_url?'<img src="'+escape(c.portrait_url)+'" alt="" loading="lazy" onerror="this.remove()">':'<span aria-hidden="true">'+escape(c.name.charAt(0))+'</span>';
   return '<button type="button" class="nf-person" data-collection-action="open-candidate" data-collection-key="'+escape(id)+'" title="Voir la fiche de '+escape(c.name)+'">'+img+escape(c.name)+'</button>';
  }).join("");
 }

 function topicBlock(n,prio){
  const topics=(n.topic_ids||[]).map(questionById).filter(Boolean);
  if(!topics.length)return "";
  const chips=topics.map(q=>'<button type="button" class="nf-topic'+(prio.has(q.id)?" is-priority":"")+'" data-news-topic="'+escape(q.id)+'" title="Ouvrir ce sujet dans le questionnaire">'+(prio.has(q.id)?"★ ":"")+escape(q.title)+' →</button>').join("");
  const learn=topics.filter(q=>typeof explanations!=="undefined"&&explanations[q.id]).slice(0,3).map(q=>'<div class="nf-learn-item"><strong>'+escape(q.title)+'</strong><p>'+escape(explanations[q.id])+'</p><button type="button" class="nf-learn-cta" data-news-topic="'+escape(q.id)+'">Donner mon avis sur ce sujet →</button></div>').join("");
  return '<div class="nf-topics"><span class="nf-label">Sujets du questionnaire</span>'+chips+'</div>'+(learn?'<details class="nf-learn"><summary>Comprendre l’enjeu en 1 minute</summary>'+learn+'</details>':"");
 }

 function explainerBlock(n){
  const x=n.explainer;if(!x)return "";
  const sections=[["Ce qui s’est passé",x.what],["Ce que cela signifie",x.meaning],["Les positions rapportées",x.positions],["Ce qu’il faut surveiller",x.watch],["Point de méthode",x.caveat]];
  return '<details class="nf-explainer"><summary><span>Comprendre en 2 minutes</span><small>Décryptage · faits et analyse distingués</small></summary><div class="nf-explainer-body">'+sections.filter(v=>v[1]).map(v=>'<section><h4>'+escape(v[0])+'</h4><p>'+escape(v[1])+'</p></section>').join("")+'</div></details>';
 }

 function card(n,prio){
  const cats=categories(),cat=n.category&&cats[n.category]?n.category:"";
  const related=(n.candidate_ids||[]).map(candidateById).filter(c=>c&&c.portrait_url).slice(0,3);
  const visual=related.length?'<div class="news-visual" aria-hidden="true">'+related.map(c=>'<div class="news-visual-person"><img loading="lazy" src="'+escape(c.portrait_url)+'" alt=""><span>'+escape(c.name)+'</span></div>').join("")+'</div>':'<div class="news-visual news-visual-abstract" aria-hidden="true"><span>'+escape((categories()[cat]||"Actualité").toUpperCase())+'<br>2027</span><i>✦</i></div>';
  return '<article class="news-card nf-card'+(cat?" nf-cat-"+cat:"")+'" id="actu-'+escape(n.id||"")+'">'+visual+'<div class="news-card-body">'+
   '<div class="nf-card-top">'+(cat?'<span class="nf-badge">'+(CATEGORY_ICONS[cat]||"")+' '+escape(cats[cat])+'</span>':"")+'<span class="news-date">'+escape(n.date||"")+'</span>'+(typeof collectionButton==="function"?collectionButton("favorite","news",n.url):"")+'</div>'+
   '<h3 class="news-title">'+escape(n.title||"Actualité")+'</h3><p class="small">'+escape(n.summary||"")+'</p>'+explainerBlock(n)+
   ((n.candidate_ids||[]).length?'<div class="nf-people">'+personChips(n)+'</div>':"")+
   topicBlock(n,prio)+
   '<a class="nf-source" href="'+escape(n.url||"#")+'" target="_blank" rel="noopener">Lire la source : '+escape(n.source_title||"article")+' ↗</a>'+
   '</div></article>';
 }

 function fillSelect(sel,options,current){
  if(!sel)return;
  sel.innerHTML=options.map(([v,l])=>'<option value="'+escape(v)+'"'+(v===current?" selected":"")+'>'+escape(l)+'</option>').join("");
 }

 function renderControls(all){
  const f=state.filters;
  const countBy=fn=>{const m=new Map();all.forEach(n=>fn(n).forEach(k=>m.set(k,(m.get(k)||0)+1)));return m};
  const byCand=countBy(n=>n.candidate_ids||[]);
  const candOptions=[...byCand.entries()].map(([id,c])=>[id,(candidateById(id)?.name||id)+" ("+c+")"]).sort((a,b)=>a[1].localeCompare(b[1],"fr"));
  fillSelect(document.getElementById("newsCandidate"),[["all","Toutes les personnalités"]].concat(candOptions),f.candidate);
  const byDomain=countBy(n=>[...new Set((n.topic_ids||[]).map(domainOf).filter(Boolean))]);
  const doms=(typeof domains!=="undefined"?domains:[]).filter(d=>byDomain.has(d.id)).map(d=>[d.id,d.name+" ("+byDomain.get(d.id)+")"]);
  fillSelect(document.getElementById("newsDomain"),[["all","Tous les thèmes"]].concat(doms),f.domain);
  const cats=categories(),byCat=countBy(n=>n.category?[n.category]:[]);
  const chips=document.getElementById("newsCategories");
  if(chips){
   chips.innerHTML=[["all","Tout",all.length]].concat(Object.keys(cats).filter(k=>byCat.has(k)).map(k=>[k,(CATEGORY_ICONS[k]?CATEGORY_ICONS[k]+" ":"")+cats[k],byCat.get(k)]))
    .map(([k,l,c])=>'<button type="button" class="nf-chip'+(f.category===k?" is-active":"")+'" data-news-category="'+escape(k)+'" aria-pressed="'+(f.category===k)+'">'+escape(l)+' <small>'+c+'</small></button>').join("");
  }
  const prioBtn=document.getElementById("newsPriorities");
  if(prioBtn){prioBtn.classList.toggle("is-active",f.priorities);prioBtn.setAttribute("aria-pressed",String(f.priorities))}
  const period=document.getElementById("newsPeriod");if(period)period.value=f.period;
 }

 function renderOverview(all,shown,prio){
  const host=document.getElementById("newsOverview");if(!host)return;
  const cats=categories(),latest=all[0],people=new Set(all.flatMap(n=>n.candidate_ids||[]));
  const topicCount=new Set(all.flatMap(n=>n.topic_ids||[])).size;
  if(!latest){host.innerHTML="";return}
  const leadPeople=(latest.candidate_ids||[]).map(candidateById).filter(Boolean).slice(0,3);
  const portraits=leadPeople.map(c=>c.portrait_url?'<img src="'+escape(c.portrait_url)+'" alt="" loading="lazy">':'<span>'+escape((c.name||"?").slice(0,1))+'</span>').join("");
  const other=all.slice(1,3).map(n=>'<a class="nf-brief-item" href="#actu-'+escape(n.id||"")+'"><span class="nf-brief-date">'+escape(n.date||"")+' · '+escape(cats[n.category]||"Actualité")+'</span><strong>'+escape(n.title||"")+'</strong><small>'+escape(n.source_title||"Source non précisée")+'</small></a>').join("");
  host.innerHTML='<div class="nf-stats">'+
   '<div><strong>'+all.length+'</strong><span>informations suivies</span></div>'+
   '<div><strong>'+people.size+'</strong><span>personnalités citées</span></div>'+
   '<div><strong>'+topicCount+'</strong><span>sujets reliés</span></div>'+
   '<div><strong>'+Object.keys(cats).length+'</strong><span>rubriques éditoriales</span></div></div>'+
   '<div class="nf-spotlight"><div class="nf-spotlight-copy"><span class="nf-kicker">À LA UNE · '+escape(cats[latest.category]||"ACTUALITÉ").toUpperCase()+'</span>'+
   '<span class="nf-spotlight-date">'+escape(formatDay(latest.date))+'</span><h3>'+escape(latest.title||"Actualité")+'</h3><p>'+escape(latest.summary||"")+'</p>'+
   '<div class="nf-spotlight-meta">'+(portraits?'<span class="nf-spotlight-portraits">'+portraits+'</span>':"")+'<span>'+escape(latest.source_title||"Source non précisée")+'</span></div>'+
   '<a href="'+escape(latest.url||"#")+'" target="_blank" rel="noopener" class="nf-spotlight-link">Lire l’article source ↗</a></div>'+
   '<div class="nf-brief-list"><span class="nf-kicker">À SUIVRE AUSSI</span>'+(other||'<p class="small">Les prochaines informations apparaîtront ici.</p>')+'</div></div>';
 }
 
 function render(){ 
  const feed=document.getElementById("newsFeed");if(!feed)return;
  const all=items(),prio=priorityTopics(),f=state.filters;
  renderControls(all);
  const shown=all.filter(n=>matches(n,f,prio));
  renderOverview(all,shown,prio);
  const meta=document.getElementById("newsMeta");
  if(meta){
   const updated=state.data?.updated_at||ref()?.updated_at;
   const sources=new Set(all.map(n=>n.source_title)).size;
   meta.textContent=shown.length+" actualité(s) affichée(s) sur "+all.length+" · "+sources+" médias cités · fil vérifié le "+(updated||"date non précisée");
  }
  const prioNote=document.getElementById("newsPrioritiesNote");
  if(prioNote)prioNote.textContent=f.priorities?(prio.size?"Filtré sur vos "+prio.size+" sujet(s) d’importance 4 ou 5 ou en ligne rouge.":"Indiquez une importance de 4 ou 5 à des sujets du questionnaire pour activer ce filtre."):"";
  if(!all.length){feed.innerHTML='<p class="small">Le fil d’actualité n’a pas encore pu être chargé.</p>';return}
  if(!shown.length){feed.innerHTML='<div class="nf-empty"><b>Aucune actualité ne correspond à ces filtres.</b><button type="button" class="secondary" data-news-reset>Réinitialiser les filtres</button></div>';return}
  // Affichage par paquets de 10 : la page restait interminable sur téléphone (33 articles dépliés).
  const key=JSON.stringify(f);if(key!==state.limitKey){state.limitKey=key;state.limit=PAGE}
  if(/^#actu-/.test(location.hash||""))state.limit=Infinity;
  const rest=Math.max(0,shown.length-state.limit);
  const groups=[];shown.slice(0,state.limit).forEach(n=>{const g=groups[groups.length-1];if(g&&g.date===n.date)g.items.push(n);else groups.push({date:n.date,items:[n]})});
  feed.innerHTML=groups.map(g=>'<section class="nf-day"><h3 class="nf-day-title">'+escape(formatDay(g.date))+'</h3><div class="news-grid">'+g.items.map(n=>card(n,prio)).join("")+'</div></section>').join("")+(rest?'<div class="nf-more"><button type="button" class="secondary" data-news-more>Voir plus d’actualités <small>('+rest+' restantes)</small></button></div>':"");
 }

 function renderPreview(targetId,limit=3){
  const host=document.getElementById(targetId);if(!host)return;
  const latest=items().slice(0,limit),prio=priorityTopics();
  host.innerHTML=latest.map(n=>card(n,prio)).join("")||'<p class="small">Aucune actualité récente intégrée.</p>';
 }

 function openTopic(topicId){
  const q=questionById(topicId);if(!q||typeof showTab!=="function")return;
  showTab("quiz");
  const di=domains.findIndex(d=>d.id===q.domain_id);
  if(di<0)return;
  selectDomain(di);
  const qi=domainQuestions(di).findIndex(x=>x.id===topicId);
  if(qi>=0)requestAnimationFrame(()=>goToQuestion(qi));
 }

 function bind(){
  const on=(id,ev,fn)=>{const el=document.getElementById(id);if(el)el.addEventListener(ev,fn)};
  on("newsSearch","input",e=>{state.filters.q=e.target.value.trim();render()});
  on("newsCandidate","change",e=>{state.filters.candidate=e.target.value;render()});
  on("newsDomain","change",e=>{state.filters.domain=e.target.value;render()});
  on("newsPeriod","change",e=>{state.filters.period=e.target.value;render()});
  on("newsPriorities","click",()=>{state.filters.priorities=!state.filters.priorities;render()});
  document.addEventListener("click",e=>{
   const fav=e.target.closest?e.target.closest('#newsFeed [data-collection-action="favorite"]'):null;
   if(fav){setTimeout(render,0);return}
   const t=e.target.closest?e.target.closest("[data-news-topic],[data-news-category],[data-news-reset],[data-news-more]"):null;if(!t)return;
   if(t.hasAttribute("data-news-more")){state.limit+=PAGE;render();return}
   if(t.dataset.newsTopic){e.preventDefault();openTopic(t.dataset.newsTopic);return}
   if(t.dataset.newsCategory){state.filters.category=t.dataset.newsCategory;render();return}
   if(t.hasAttribute("data-news-reset")){state.filters={q:"",candidate:"all",domain:"all",category:"all",period:"all",priorities:false};const s=document.getElementById("newsSearch");if(s)s.value="";render()}
  });
 }

 window.NewsFeed={load,render,renderPreview,renderFeatured,attach,openTopic,items};
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{bind();load()});else{bind();load()}
})();
