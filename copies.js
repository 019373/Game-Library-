"use strict";
const COPY_FIELDS=["platform","edition","possession","status","hours","price","startDate","endDate","fullDate","lastDate","baseDone","baseTotal","dlcDone","dlcTotal","tasks"];
const COPY_PROGRESS_FIELDS=new Set(COPY_FIELDS);
const COMPLETED_STATUSES=["Histoire terminée","Jeu de base à 100 %","100 % avec les DLC"];
const STATUS_LEVEL={"Abandonné":0,"Pas commencé":1,"En pause":2,"En cours":3,"Histoire terminée":4,"Jeu de base à 100 %":5,"100 % avec les DLC":6};
let activeCopy=0;
function makeCopy(extra={}){return {id:uid(),platform:"À préciser",edition:"",possession:"À préciser",status:"Pas commencé",hours:null,price:null,startDate:"",endDate:"",fullDate:"",lastDate:"",baseDone:null,baseTotal:null,dlcDone:null,dlcTotal:null,tasks:[],...extra}}
function normalizeCopy(c={}){
  const copy=makeCopy({...c});
  copy.platform=PLATFORMS.includes(copy.platform)?copy.platform:"À préciser";
  copy.possession=POSSESSION.includes(copy.possession)?copy.possession:"À préciser";
  copy.status=STATUSES.includes(copy.status)?copy.status:"Pas commencé";
  copy.edition=String(copy.edition||"");
  copy.tasks=Array.isArray(copy.tasks)?copy.tasks:[];
  return copy;
}
function allCopies(g){return [g,...(Array.isArray(g.copies)?g.copies:[])]}
function selectedCopy(g=draft){return allCopies(g)[activeCopy]||g}
function normalizeCopies(data){
  for(const g of data.games){g.copies=Array.isArray(g.copies)?g.copies.filter(c=>c&&typeof c==="object").map(c=>normalizeCopy(c)):[];g.edition ||= "";if(!PLATFORMS.includes(g.platform))g.platform="À préciser"}
}
function actualCopy(g){return Object.fromEntries(COPY_FIELDS.map(k=>[k,structuredClone(g[k]??(k==="tasks"?[]:null))]))}
function singleIsFull(c){const p=singleCompletion(c);return c.status==="100 % avec les DLC"||(c.status==="Jeu de base à 100 %"&&!(num(c.dlcTotal)>0)&&!(c.tasks||[]).some(t=>(t.scope||(t.group==="Jeu de base"?"base":"dlc"))==="dlc"))||(p.total>0&&p.done>=p.total&&p.known)}
function singleIsFinished(c){return COMPLETED_STATUSES.includes(c.status)||singleIsFull(c)}
function statusForCopy(c){if(singleIsFull(c))return "100 % avec les DLC";return c.status||"Pas commencé"}
function gameStatus(g){return allCopies(g).map(c=>singleIsFull(c)&&!COMPLETED_STATUSES.includes(c.status)?"100 % avec les DLC":c.status||"Pas commencé").reduce((best,s)=>STATUS_LEVEL[s]>STATUS_LEVEL[best]?s:best,"Abandonné")}
function copyHasPlatform(c,p){return c.platform===p||(p==="PC"&&["Steam","Epic Games","GOG","Ubisoft Connect","EA app","Battle.net","Microsoft Store"].includes(c.platform))}
function gamePlatform(g,p){return p==="Tous"||allCopies(g).some(c=>copyHasPlatform(c,p))}
function gamePos(g,p){return allCopies(g).some(c=>c.possession===p)}
function gameAccessible(g){return allCopies(g).some(c=>["Possédé","Abonnement","Emprunté"].includes(c.possession))}
function displayPlatform(g){let p=[...new Set(allCopies(g).map(c=>c.platform).filter(v=>v&&v!=="À préciser"))];return p.length>1?p.length+" plateformes":p[0]||"À préciser"}
function gameAmount(g,key){let a=allCopies(g).map(c=>num(c[key])).filter(v=>v!==null);return a.length?a.reduce((a,b)=>a+b,0):null}
function gameDate(g,target){let eligible=allCopies(g).filter(c=>target==="full"?(singleIsFull(c)||c.status==="Jeu de base à 100 %"):singleIsFinished(c)),field=target==="full"?"fullDate":"endDate";return eligible.map(c=>c[field]).filter(d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)).sort()[0]||""}
function mostRecent(g){return allCopies(g).map(c=>c.lastDate||"").sort().pop()||g.addedAt||""}
function bestCompletion(g){
  let list=allCopies(g).map(c=>({p:singleCompletion(c),full:singleIsFull(c)}));
  list.sort((a,b)=>Number(b.full)-Number(a.full)||(b.p.p??-1)-(a.p.p??-1)||Number(b.p.known)-Number(a.p.known)||b.p.done-a.p.done);
  const x=list[0];return x.full?{...x.p,p:100,known:true}:x.p;
}
function copySelector(g){
  const copies=allCopies(g);
  return '<div class="copy-tabs">'+copies.map((c,i)=>'<button type="button" class="copy-tab '+(i===activeCopy?"active":"")+'" data-action="copy-select" data-id="'+i+'"><strong>'+esc(c.platform==="À préciser"?"Exemplaire "+(i+1):c.platform)+'</strong><span>'+esc(c.edition?c.edition:c.status)+'</span></button>').join("")+'<button type="button" class="copy-tab add-copy" data-action="copy-add">'+ico("plus")+'<span>Ajouter un exemplaire</span></button></div>';
}
function copyEditor(g){
  let c=selectedCopy(g);
  return '<div class="detail-section versions-section"><h3>Mes exemplaires</h3>'+copySelector(g)+'<div class="formgrid version-fields">'+field("platform","Plateforme / boutique",c.platform,"text",{options:PLATFORMS})+field("edition","Édition ou précision (facultatif)",c.edition)+field("possession","Possession",c.possession,"text",{options:POSSESSION})+field("status","Progression",c.status,"text",{options:STATUSES})+field("hours","Heures de jeu",c.hours,"number",{step:.1})+field("price","Prix payé (CHF)",c.price,"number",{step:.05})+field("startDate","Date de début",c.startDate,"date")+field("endDate","Histoire terminée le",c.endDate,"date")+field("fullDate","100 % atteint le",c.fullDate,"date")+field("lastDate","Dernière session",c.lastDate,"date")+'</div>'+(allCopies(g).length>1?'<button class="btn danger small version-remove" data-action="copy-remove">'+ico("trash")+' Retirer cet exemplaire</button>':"")+'</div>';
}
function syncCopyDates(g,prior){
  const previous=prior?allCopies(prior):[];
  for(let i=0;i<allCopies(g).length;i++){
    let c=allCopies(g)[i],old=i===0?prior:previous.find(x=>x.id===c.id);
    if(singleIsFinished(c)&&!c.endDate&&(!old||!singleIsFinished(old)))c.endDate=today();
    if((singleIsFull(c)||c.status==="Jeu de base à 100 %")&&!c.fullDate&&(!old||!(singleIsFull(old)||old.status==="Jeu de base à 100 %")))c.fullDate=today();
    if(c.status==="En cours"&&!c.startDate)c.startDate=today();
  }
}
function invalidCopy(g){return allCopies(g).some(c=>(num(c.baseTotal)!==null&&num(c.baseDone)!==null&&+c.baseDone>+c.baseTotal)||(num(c.dlcTotal)!==null&&num(c.dlcDone)!==null&&+c.dlcDone>+c.dlcTotal))}
function copyAction(a,id){
  if(!draft||modal!=="game")return false;
  if(a==="copy-select"){activeCopy=clamp(Number(id)||0,0,allCopies(draft).length-1);showDetail();return true}
  if(a==="copy-add"){draft.copies ||= [];draft.copies.push(makeCopy());activeCopy=draft.copies.length;detailTab="overview";showDetail();return true}
  if(a==="copy-remove"){
    if(allCopies(draft).length<=1)return true;
    if(!confirm("Retirer cet exemplaire ? Le jeu restera dans ta bibliothèque."))return true;
    if(activeCopy===0){const next=draft.copies.shift();for(const k of COPY_FIELDS)draft[k]=structuredClone(next[k])}
    else draft.copies.splice(activeCopy-1,1);
    activeCopy=0;showDetail();return true;
  }
  return false;
}
function isBlankPrimary(g){return g.platform==="À préciser"&&g.possession==="À préciser"&&g.status==="Pas commencé"&&!g.edition&&g.hours==null&&g.price==null&&g.baseDone==null&&g.baseTotal==null&&g.dlcDone==null&&g.dlcTotal==null&&!(g.tasks||[]).length&&!g.startDate&&!g.endDate&&!g.fullDate&&!g.lastDate}
function joinCopy(existing,copy){
  const c=normalizeCopy({...actualCopy(copy),id:uid()});
  if(isBlankPrimary(existing)){for(const k of COPY_FIELDS)existing[k]=structuredClone(c[k]);return}
  existing.copies ||= [];existing.copies.push(c);
}
function mergeNewEntry(existing,newEntry){
  // Preserve shared personal information; add each platform as its own record.
  joinCopy(existing,newEntry);
  for(const c of newEntry.copies||[])joinCopy(existing,c);
  if(!existing.image&&newEntry.image)existing.image=newEntry.image;
  if(!existing.saga&&newEntry.saga)existing.saga=newEntry.saga;
  if(!existing.genre&&newEntry.genre)existing.genre=newEntry.genre;
  if(!existing.note&&newEntry.note)existing.note=newEntry.note;
  if(!Object.keys(existing.ratings||{}).length&&Object.keys(newEntry.ratings||{}).length)existing.ratings=structuredClone(newEntry.ratings);
  if(existing.manualRating==null&&newEntry.manualRating!=null)existing.manualRating=newEntry.manualRating;
  existing.favorite ||= !!newEntry.favorite;
}
function mergeExistingTitles(data){
  const found=new Map(),redirect=new Map(),unique=[];
  for(const g of data.games){const key=titleKey(g.title);if(!found.has(key)){found.set(key,g);unique.push(g)}else{let old=found.get(key);mergeNewEntry(old,g);redirect.set(g.id,old.id)}}
  if(!redirect.size)return;
  data.games=unique;
  for(const c of data.collections||[])c.gameIds=[...new Set(c.gameIds.map(id=>redirect.get(id)||id))];
  for(const goal of data.goals||[])goal.gameId=redirect.get(goal.gameId)||goal.gameId;
  data.goals=[...new Map((data.goals||[]).map(g=>[g.gameId+"|"+g.period+"|"+g.target,g])).values()];
}
