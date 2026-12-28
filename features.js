"use strict";

// Small, local-first additions to the existing collection schema.
function normalizeExtras(data) {
  const ids=new Set(data.games.map(g=>String(g.id)));
  data.collections=Array.isArray(data.collections)?data.collections.filter(c=>c&&typeof c.name==="string"&&c.name.trim()).map(c=>({id:String(c.id||uid()),name:c.name.trim().slice(0,70),gameIds:[...new Set((Array.isArray(c.gameIds)?c.gameIds:[]).map(String).filter(id=>ids.has(id)))]})):[];
  data.goals=Array.isArray(data.goals)?data.goals.filter(g=>g&&ids.has(String(g.gameId))&&/^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/.test(g.period)).map(g=>({id:String(g.id||uid()),gameId:String(g.gameId),period:g.period,target:g.target==="full"?"full":"story"})):[];
  return data;
}
const currentMonth=()=>today().slice(0,7);
const currentYear=()=>today().slice(0,4);
let filterGenre="Toutes",filterGroup="all",goalPeriod=null,rngLast="",rngFilter="all",annualYear=new Date().getFullYear(),historyFilter="all";
const extrasButton=(action,label,icon="plus",additional="")=>'<button class="btn small secondary" data-action="'+action+'" '+additional+'>'+ico(icon)+' '+esc(label)+'</button>';
const uniqueValues=(field)=>[...new Set(db.games.map(g=>String(g[field]||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr"));
function goalStatus(goal,g){
  let date=gameDate(g,goal.target);
  let completed=goal.target==="full"?isFull(g)||gameStatus(g)==="Jeu de base à 100 %":isFinished(g);
  if(!completed)return {label:"À faire",done:false};
  if(!date)return {label:"Date à préciser",done:false};
  if(date.startsWith(goal.period))return {label:"Réalisé",done:true};
  return {label:"Hors période",done:false};
}
function periodName(p){return p.length===4?p:new Date(+p.slice(0,4),+p.slice(5,7)-1,1).toLocaleDateString("fr-CH",{month:"long",year:"numeric"})}
function goalPanel(){
  const period=goalPeriod||currentMonth(),goals=db.goals.filter(o=>o.period===period).map(o=>({o,g:db.games.find(g=>g.id===o.gameId)})).filter(x=>x.g),done=goals.filter(({o,g})=>goalStatus(o,g).done).length;
  return '<section class="section"><div class="section-title"><h2>Mes objectifs</h2>'+extrasButton("goal-new","Ajouter","plus")+'</div><div class="glass panel"><div class="row-flex goal-controls"><select aria-label="Période des objectifs" id="goalPeriod">'+options([...new Set([currentMonth(),currentYear(),period,...db.goals.map(o=>o.period)])].sort((a,b)=>b.localeCompare(a)),period).replace(/>(\d{4}-\d{2})<\/option>/g,(_,p)=>'>'+periodName(p)+'</option>')+'</select>'+extrasButton("goal-period","Choisir une période","calendar")+'</div><div class="goal-summary"><strong>'+done+' / '+goals.length+'</strong><span>objectifs réalisés · '+esc(periodName(period))+'</span></div><div class="progress goal-progress"><div style="width:'+(goals.length?100*done/goals.length:0)+'%"></div></div>'+(goals.length?'<div class="goal-list">'+goals.map(({o,g})=>{let s=goalStatus(o,g);return '<div class="goal-row"><button class="goal-game" data-action="game" data-id="'+esc(g.id)+'">'+cover(g,isFull(g))+'<div class="goal-copy"><strong class="goal-row-title">'+esc(g.title)+'</strong><span class="caption">'+(o.target==="full"?"100 %":"Terminer l’histoire")+'</span><span class="tag '+(s.done?"green":"")+'">'+esc(s.label)+'</span></div></button><button class="iconbtn tiny" data-action="goal-edit" data-id="'+esc(o.id)+'" aria-label="Modifier l’objectif">'+ico("edit")+'</button></div>'}).join("")+'</div>':'<p class="caption empty-note">Aucun objectif pour cette période.</p>')+'</div></section>';
}
function periodFields(prefix,p){
  const years=Array.from({length:9},(_,i)=>String(new Date().getFullYear()-3+i)),year=p.slice(0,4),months=Array.from({length:12},(_,i)=>String(i+1).padStart(2,"0"));
  return '<div class="formgrid"><div class="field"><label for="'+prefix+'Year">Année</label><select id="'+prefix+'Year">'+options([...new Set([...years,year])].sort(),year)+'</select></div><div class="field"><label for="'+prefix+'Month">Période</label><select id="'+prefix+'Month"><option value="" '+(p.length===4?"selected":"")+'>Année entière</option>'+months.map(m=>'<option value="'+m+'" '+(m===p.slice(5)?"selected":"")+'>'+new Date(2024,+m-1,1).toLocaleDateString("fr-CH",{month:"long"})+'</option>').join("")+'</select></div></div>';
}
const readPeriod=prefix=>$(prefix+"Year").value+($(prefix+"Month").value?"-"+$(prefix+"Month").value:"");
function showGoalPeriod(){modal="goal-period";draft=null;showModal("Période des objectifs",periodFields("period",goalPeriod||currentMonth()),extrasButton("close","Annuler","x")+'<button class="btn primary" data-action="goal-period-save">Afficher</button>')}
function showGoal(id=""){
  const old=db.goals.find(o=>o.id===id);modal="goal";draft=null;
  const games=[...db.games].sort((a,b)=>a.title.localeCompare(b.title,"fr"));
  if(!games.length){showModal("Nouvel objectif",'<p>Ajoute d’abord un jeu à ta collection.</p>',extrasButton("add","Ajouter un jeu"));return}
  showModal(old?"Modifier l’objectif":"Nouvel objectif",'<div class="field"><label for="goalGame">Jeu</label><select id="goalGame">'+games.map(g=>'<option value="'+esc(g.id)+'" '+(old&&g.id===old.gameId?"selected":"")+'>'+esc(g.title)+'</option>').join("")+'</select></div><div class="field spaced"><label for="goalTarget">Objectif</label><select id="goalTarget"><option value="story" '+(old?.target!=="full"?"selected":"")+'>Terminer l’histoire</option><option value="full" '+(old?.target==="full"?"selected":"")+'>Atteindre 100 %</option></select></div><div class="spaced">'+periodFields("goal",old?.period||goalPeriod||currentMonth())+'</div>',(old?extrasButton("goal-delete","Supprimer","trash",'data-id="'+esc(old.id)+'"'):"")+'<button class="btn primary" data-action="goal-save" data-id="'+esc(id)+'">Enregistrer</button>');
}
function saveGoal(id){
  const gameId=$("goalGame").value,period=readPeriod("goal"),target=$("goalTarget").value;
  if(!db.games.some(g=>g.id===gameId))return;
  if(db.goals.some(o=>o.id!==id&&o.gameId===gameId&&o.period===period&&o.target===target)){toast("Cet objectif existe déjà.");return}
  const before=db.goals.slice(),record={id:id||uid(),gameId,period,target};db.goals=id?db.goals.map(o=>o.id===id?record:o):[...db.goals,record];
  if(!save()){db.goals=before;return}goalPeriod=period;closeModal();render();toast("Objectif enregistré");
}
function collectionPanel(){
  return '<section class="collection-panel"><div class="section-title"><h2>Mes collections</h2>'+extrasButton("group-new","Créer","plus")+'</div><div class="collection-cards">'+[{id:"all",name:"Tous les jeux",gameIds:db.games.map(g=>g.id)},{id:"favorites",name:"Favoris",gameIds:db.games.filter(g=>g.favorite).map(g=>g.id)},...db.collections].map(c=>{let games=c.gameIds.map(id=>db.games.find(g=>g.id===id)).filter(Boolean);return '<div class="collection-tile glass '+(filterGroup===c.id?"selected":"")+'"><button class="collection-open" data-action="group-filter" data-id="'+esc(c.id)+'"><div class="collection-art">'+(games.length?games.slice(0,3).map(g=>cover(g)).join(""):'<span class="collection-placeholder">'+ico(c.id==="favorites"?"star":"library")+'</span>')+'</div><strong class="collection-name">'+esc(c.name)+'</strong><span class="caption">'+games.length+' jeu'+(games.length===1?"":"x")+'</span></button>'+(!["all","favorites"].includes(c.id)?'<button class="iconbtn tiny collection-edit" data-action="group-edit" data-id="'+esc(c.id)+'" aria-label="Modifier '+esc(c.name)+'">'+ico("edit")+'</button>':"")+'</div>'}).join("")+'</div></section>';
}
function showGroup(id=""){
  const c=db.collections.find(c=>c.id===id);modal="group";draft=null;const games=[...db.games].sort((a,b)=>a.title.localeCompare(b.title,"fr"));
  showModal(c?"Modifier la collection":"Nouvelle collection",'<div class="field"><label for="groupName">Nom de la collection</label><input id="groupName" maxlength="70" value="'+esc(c?.name||"")+'" placeholder="Ex. Jeux coop"></div><div class="field spaced"><label for="groupSearch">Rechercher un jeu</label><input id="groupSearch" type="search" placeholder="Nom du jeu…"></div><div class="group-game-list">'+(games.length?games.map(g=>'<label class="group-game" data-search="'+esc(g.title.toLowerCase())+'"><input type="checkbox" name="groupGame" value="'+esc(g.id)+'" '+(c?.gameIds.includes(g.id)?"checked":"")+'>'+cover(g)+'<span>'+esc(g.title)+'</span></label>').join(""):'<p class="caption">Aucun jeu dans ta bibliothèque.</p>')+'</div>',(c?extrasButton("group-delete","Supprimer","trash",'data-id="'+esc(id)+'"'):"")+'<button class="btn primary" data-action="group-save" data-id="'+esc(id)+'">Enregistrer</button>');
}
function saveGroup(id){
  const name=$("groupName").value.trim();if(!name){toast("Indique un nom.");return}
  if(db.collections.some(c=>c.id!==id&&c.name.toLowerCase()===name.toLowerCase())){toast("Ce nom est déjà utilisé.");return}
  const record={id:id||uid(),name,gameIds:[...document.querySelectorAll('input[name="groupGame"]:checked')].map(e=>e.value)},before=db.collections.slice();
  db.collections=id?db.collections.map(c=>c.id===id?record:c):[...db.collections,record];
  if(!save()){db.collections=before;return}filterGroup=record.id;filterGenre="Toutes";filterPlat="Tous";filterStatus="Tous";filterSaga="Toutes";query="";view="collection";closeModal();render();toast("Collection enregistrée");
}
function groupMatches(g){return filterGroup==="all"||(filterGroup==="favorites"?g.favorite:db.collections.find(c=>c.id===filterGroup)?.gameIds.includes(g.id))}
function gameGroups(g){
  return db.collections.length?'<div class="collection-assignment field full"><label>Collections personnalisées</label><div class="inline-collection-list">'+db.collections.map(c=>'<label class="group-tag"><input type="checkbox" data-game-group="'+esc(c.id)+'" '+((g.collectionDraft||db.collections.filter(c=>c.gameIds.includes(g.id)).map(c=>c.id)).includes(c.id)?"checked":"")+'><span>'+esc(c.name)+'</span></label>').join("")+'</div></div>':"";
}
function applyGameGroups(g){
  if(!Array.isArray(g.collectionDraft))return;
  for(const c of db.collections){c.gameIds=c.gameIds.filter(x=>x!==g.id);if(g.collectionDraft.includes(c.id))c.gameIds.push(g.id)}
  delete g.collectionDraft;
}
function randomCandidates(){let list=db.games.filter(g=>["Pas commencé","En pause"].includes(gameStatus(g))&&(view!=="backlog"||backFilter==="Tous"||(backFilter==="Prioritaire"?g.priority==="Haute":gamePos(g,backFilter))));if(rngFilter==="owned")list=list.filter(g=>gameAccessible(g));if(rngFilter==="priority")list=list.filter(g=>g.priority==="Haute");return list}
function randomPanel(draw=true){
  modal="random";draft=null;const list=randomCandidates(),choices=list.filter(g=>g.id!==rngLast);if(draw)rngLast=(choices.length?choices[Math.floor(Math.random()*choices.length)]:list[0])?.id||"";const g=list.find(g=>g.id===rngLast);
  showModal("Que jouer ?",'<div class="field"><label for="randomFilter">Parmi les jeux à faire</label><select id="randomFilter">'+[['all','Tous les jeux'],['owned','Déjà accessibles'],['priority','Prioritaires']].map(([v,t])=>'<option value="'+v+'" '+(v===rngFilter?"selected":"")+'>'+t+'</option>').join("")+'</select></div><div class="random-reveal">'+(g?cover(g)+'<h2>'+esc(g.title)+'</h2><p class="caption">'+esc(displayPlatform(g))+' · '+(num(g.estimatedStory)!==null?format(+g.estimatedStory)+' h pour l’histoire':"Durée inconnue")+'</p>':'<p class="caption">Aucun jeu ne correspond.</p>')+'</div>',extrasButton("random-draw","Relancer","dice")+(g?'<button class="btn primary" data-action="game" data-id="'+esc(g.id)+'">Voir le jeu</button>':""));
}
function historyEvents(){
  const events=[];for(const g of db.games){let story=gameDate(g,"story"),full=gameDate(g,"full");if(story)events.push({g,date:story,target:"story"});if(full)events.push({g,date:full,target:"full"});}
  return events.filter(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.date)).sort((a,b)=>b.date.localeCompare(a.date)||Number(b.target==="full")-Number(a.target==="full"));
}
function historyPanel(){
  const events=historyEvents().filter(e=>historyFilter==="all"||e.target===historyFilter);
  const groups=[...new Set(events.map(e=>e.date.slice(0,7)))];
  return '<section class="section"><div class="section-title"><h2>Historique</h2><select id="historyFilter" aria-label="Filtrer l’historique">'+[['all','Tout'],['story','Histoire'],['full','100 %']].map(([v,t])=>'<option value="'+v+'" '+(v===historyFilter?"selected":"")+'>'+t+'</option>').join("")+'</select></div>'+(groups.length?groups.map(m=>'<div class="history-month"><h3>'+esc(periodName(m))+'</h3><div class="glass panel history-list">'+events.filter(e=>e.date.startsWith(m)).map(({g,date,target})=>'<button class="history-row" data-action="game" data-id="'+esc(g.id)+'"><span class="history-day">'+esc(date.slice(8))+'</span>'+cover(g,target==="full")+'<span class="history-copy"><strong class="history-title">'+esc(g.title)+'</strong><span class="caption">'+(target==="full"?"100 % atteint":"Histoire terminée")+'</span></span><span class="history-icon">'+ico(target==="full"?"trophy":"check")+'</span></button>').join("")+'</div></div>').join(""):'<div class="glass panel"><p class="caption">Tes jeux terminés apparaîtront ici dès que leur date sera renseignée.</p></div>')+'</section>';
}
function annualPanel(){
  let year=String(annualYear),events=historyEvents().filter(e=>e.date.startsWith(year)),story=events.filter(e=>e.target==="story"),full=events.filter(e=>e.target==="full"),games=[...new Map(events.map(e=>[e.g.id,e.g])).values()],hourVals=games.map(g=>gameAmount(g,"hours")??num(g.actualFull)??num(g.actualStory)).filter(v=>v!==null),rated=games.filter(g=>rating(g)!==null).sort((a,b)=>rating(b)-rating(a)),hard=games.filter(g=>num(g.personalFull)!==null).sort((a,b)=>b.personalFull-a.personalFull),months=Array.from({length:12},(_,i)=>{let p=year+"-"+String(i+1).padStart(2,"0");return {s:story.filter(e=>e.date.startsWith(p)).length,f:full.filter(e=>e.date.startsWith(p)).length}}),max=Math.max(1,...months.map(m=>m.s+m.f));
  let years=[...new Set([String(new Date().getFullYear()),...Array.from({length:12},(_,i)=>String(new Date().getFullYear()-i)),...historyEvents().map(x=>x.date.slice(0,4)),year])].sort((a,b)=>b.localeCompare(a));
  return '<section class="section"><div class="section-title"><h2>Bilan annuel</h2><select id="annualYear" aria-label="Année du bilan">'+options(years,year)+'</select></div><div class="metric-grid annual-metrics">'+metric("flag",story.length,"Histoires terminées")+metric("trophy",full.length,"100 % atteints")+metric("clock",hourVals.length?format(hourVals.reduce((a,b)=>a+b,0))+" h":"—","Temps renseigné de ces jeux")+metric("star",rated.length?format(avg(rated.map(rating)))+"/20":"—","Note moyenne")+'</div><div class="glass panel annual-chart"><h3>Complétions par mois</h3><div class="chart-months">'+months.map((m,i)=>'<div class="month"><span>'+ (m.s+m.f)+'</span><div class="stack-month" style="height:'+Math.max(3,105*(m.s+m.f)/max)+'px"><div style="flex:'+m.f+'" class="full-bar"></div><div style="flex:'+m.s+'" class="story-bar"></div></div><span>'+["J","F","M","A","M","J","J","A","S","O","N","D"][i]+'</span></div>').join("")+'</div><div class="chart-legend"><span><i></i> Histoires</span><span><i></i> 100 %</span></div><p class="caption">Les heures utilisent le temps renseigné pour chaque jeu terminé, pas un relevé des heures jouées durant l’année.</p></div><div class="grid-2 annual-ranks">'+rankList("Mieux notés de l’année",rated,g=>format(rating(g))+"/20",3)+rankList("Plus difficiles de l’année",hard,g=>format(+g.personalFull)+"/10",3)+'</div></section>';
}
function gap(a,b,unit=""){a=num(a);b=num(b);return a===null||b===null?"—":(a-b>0?"+":"")+format(a-b)+unit}
function updateComparisons(){if(!draft)return;for(const [id,a,b,u] of [["storyDiffGap","personalStory","communityStory",""],["diffGap","personalFull","communityFull",""],["storyTimeGap","actualStory","estimatedStory"," h"],["timeGap","actualFull","estimatedFull"," h"]])if($(id))$(id).textContent=gap(draft[a],draft[b],u)}
function communityFields(g,withPersonal=false){
  return field("estimatedStory","Histoire · moyenne communauté (h)",g.estimatedStory,"number",{step:.1})+
    (withPersonal?field("actualStory","Histoire · ton temps (h)",g.actualStory,"number",{step:.1}):"")+
    field("estimatedFull","100 % · moyenne communauté (h)",g.estimatedFull,"number",{step:.1})+
    (withPersonal?field("actualFull","100 % · ton temps (h)",g.actualFull,"number",{step:.1}):"");
}
function handleExtraAction(a,id){
  switch(a){
  case "goal-new":showGoal();return true;case "goal-edit":showGoal(id);return true;case "goal-save":saveGoal(id);return true;
  case "goal-delete":{let before=db.goals;db.goals=db.goals.filter(o=>o.id!==id);if(!save()){db.goals=before;return true}closeModal();render();toast("Objectif retiré");return true}
  case "goal-period":showGoalPeriod();return true;case "goal-period-save":goalPeriod=readPeriod("period");closeModal();render();return true;
  case "group-new":showGroup();return true;case "group-edit":showGroup(id);return true;case "group-save":saveGroup(id);return true;
  case "group-delete":{let before=db.collections;db.collections=db.collections.filter(c=>c.id!==id);if(!save()){db.collections=before;return true}if(filterGroup===id)filterGroup="all";closeModal();render();toast("Collection retirée, jeux conservés");return true}
  case "group-filter":filterGroup=id;filterGenre="Toutes";filterPlat="Tous";filterStatus="Tous";filterSaga="Toutes";query="";render();return true;
  case "random":rngFilter="all";rngLast="";randomPanel();return true;case "random-draw":randomPanel();return true;
  default:return false;
  }
}
function handleExtraChange(el){
  if(el.id==="goalPeriod"){goalPeriod=el.value;render()}
  if(el.id==="genreFilter"){filterGenre=el.value;$("collectionResults").innerHTML=collectionResults()}
  if(el.id==="annualYear"){annualYear=+el.value;render()}
  if(el.id==="historyFilter"){historyFilter=el.value;render()}
  if(el.id==="randomFilter"){rngFilter=el.value;randomPanel()}
  if(el.dataset.gameGroup&&draft){draft.collectionDraft=[...document.querySelectorAll("input[data-game-group]:checked")].map(x=>x.dataset.gameGroup)}
}
function handleExtraInput(el){if(el.id==="groupSearch"){let q=el.value.trim().toLowerCase();document.querySelectorAll(".group-game").forEach(e=>e.hidden=!e.dataset.search.includes(q))}}

// Keep words intact. Shrink labels to the available width instead of splitting
// the last letters across lines; exceptionally long strings are ellipsized.
let fitFrame=0;
const fitSelector=".brand>span,.game-name,.game-meta span,.list-content h3,.list-content p,.rank-item button span,.detail-banner h1,.detail-banner h2,.field>label,.detail-tabs button,.chip,select,.goal-row-title,.history-title,.collection-name,.group-game span,.random-reveal h2,.metric>span:last-child";
const fitCanvas=document.createElement("canvas");
function fitText(){
  fitFrame=0;
  let ctx=fitCanvas.getContext("2d");if(!ctx)return;
  for(const el of document.querySelectorAll(fitSelector)){
    el.style.fontSize="";
    let w=el.clientWidth;if(!w||!el.getClientRects().length)continue;
    let st=getComputedStyle(el),font=parseFloat(st.fontSize);
    if(!Number.isFinite(font))continue;
    let isSelect=el.tagName==="SELECT",single=isSelect||el.matches(".chip,.detail-tabs button,.brand>span"),t=(isSelect?el.selectedOptions[0]?.textContent:el.textContent)?.trim()||"";
    if(!t)continue;
    const available=w-parseFloat(st.paddingLeft||0)-parseFloat(st.paddingRight||0)-2;
    if(available<=0)continue;
    ctx.font=st.fontWeight+" "+font+"px "+st.fontFamily;
    let parts=single?[t]:t.split(/\s+/),max=Math.max(...parts.map(x=>ctx.measureText(x).width));
    if(max>available){let size=Math.max(Math.min(font,11),Math.floor(font*available/max*10)/10);el.style.fontSize=size+"px"}
  }
}
function scheduleTextFit(){if(!fitFrame)fitFrame=requestAnimationFrame(fitText)}
window.addEventListener("resize",scheduleTextFit);
document.addEventListener("change",scheduleTextFit);
new MutationObserver(scheduleTextFit).observe(document.body,{childList:true,subtree:true,characterData:true});
