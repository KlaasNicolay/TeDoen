/*
 * De interface van TeDoen, overgenomen uit het artifact in Claude. De pagina kent alleen het
 * vaste takenformaat en de functies van `Store`; die opslaglaag staat in ../lib/notion.ts en
 * leest en schrijft in Notion, in dezelfde databases als het artifact.
 *
 * Afwijkingen van het artifact zijn gemarkeerd met "TeDoen:". Het gaat om de naam, de mapkleuren,
 * project aanmaken en verwijderen, taak verwijderen, en de verbinding met Notion onderaan dit bestand.
 */
import {DAYS, MONTHS, MON, WAIT, BUSY, $, h, pad, iso, fromIso, addDays, today, nextWeekday, nextMonday, shortDate, dayDiff, dueInfo, slug, lkey, isWaitLabel, isBusyLabel, isDeadlineLabel, Repeat, parseQuick} from "./core.js";
import {makeStore, oldBackup} from "../lib/notion";

var Store=makeStore(Repeat);
/* ================= app ================= */
var ICO={
  inbox:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 13l2.5-7h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M4 13h4.5a3.5 3.5 0 0 0 7 0H20"/></svg>',
  today:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9h16"/><circle cx="12" cy="14.5" r="1.6" fill="currentColor" stroke="none"/></svg>',
  up:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9h16M8 13h2M12 13h2M16 13h.5M8 16.5h2M12 16.5h2"/></svg>',
  wait:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/></svg>',
  nodate:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M9 11l6 6M15 11l-6 6"/></svg>',
  flag:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M6 20V5h11l-2 4 2 4H6"/></svg>',
  tag:'<svg class="i" viewBox="0 0 24 24"><path d="M4 5h7l9 9-7 7-9-9z"/><circle cx="8.5" cy="9.5" r="1.3"/></svg>',
  cal:'<svg class="i" viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9h16M8 3v4M16 3v4"/></svg>',
  edit:'<svg viewBox="0 0 24 24"><path d="M5 19h3l10-10-3-3L5 16z"/></svg>',
  ext:'<svg viewBox="0 0 24 24"><path d="M10 5H5v14h14v-5M14 4h6v6M20 4l-9 9"/></svg>',
  check:'<svg viewBox="0 0 12 12"><path d="M2.5 6.5l2.3 2.2 4.7-5"/></svg>',
  x:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  up2:'<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  down2:'<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  subs:'<svg class="i" viewBox="0 0 24 24"><path d="M6 4v8a3 3 0 0 0 3 3h9M15 12l3 3-3 3"/></svg>',
  menu:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  trash:'<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7"/></svg>'
};
var S={ready:false,loading:true,error:null,tasks:[],projects:[],view:"vandaag",q:"",board:{},collapsed:{},allProjects:false,loadedAt:null,dragTask:null,dragProj:null,dragSec:null,todayProj:null,upWeek:0,upSel:null,adding:null,theme:"auto",sample:null,desktop:null,canInstall:false};
function ls(k,v){try{if(v===undefined)return localStorage.getItem("et-"+k);localStorage.setItem("et-"+k,v);}catch(e){return null;}}

/* ---------- gegevens ---------- */
function taskById(id){for(var i=0;i<S.tasks.length;i++)if(S.tasks[i].id===id)return S.tasks[i];return null;}
function projById(id){for(var i=0;i<S.projects.length;i++)if(S.projects[i].id===id)return S.projects[i];return null;}
function kidsOf(t){return S.tasks.filter(function(x){return x.parent===t.id;});}
function projKids(p){return S.projects.filter(function(x){return x.parent===p.id;});}
function isMap(p){return String(p.id).indexOf("map:")===0;} /* TeDoen: een map uit Notion, ook als hij leeg is */
function isFolder(p){return isMap(p)||projKids(p).length>0;}
function rootOf(p){var x=p,n=0;while(x&&x.parent&&n++<20){var y=projById(x.parent);if(!y)break;x=y;}return x;}
function projColor(p){var r=rootOf(p),k=lkey(r?r.name:"");return k==="freelance"?"var(--p2)":k==="areas"?"var(--p3)":"var(--today)" /* TeDoen: Freelance oranje, Areas blauw, de rest groen */;}
function isUnder(p,ancestorId){var x=p,n=0;while(x&&x.parent&&n++<20){if(x.parent===ancestorId)return true;x=projById(x.parent);}return false;}
function cmpProj(a,b){var x=a.order===null?Infinity:a.order,y=b.order===null?Infinity:b.order;if(x!==y)return x<y?-1:1;return a.name.localeCompare(b.name,"nl");}
function orderProjects(){
  var by={},out=[];
  S.projects.forEach(function(p){by[p.id]=p;});
  S.projects.forEach(function(p){if(!p.parent||!by[p.parent]||p.parent===p.id)p.parent=null;});
  S.projects.forEach(function(p){var seen={},x=p;while(x&&x.parent){if(seen[x.id]){p.parent=null;break;}seen[x.id]=1;x=by[x.parent];}});
  (function walk(id,d){S.projects.filter(function(p){return p.parent===id;}).sort(cmpProj).forEach(function(p){p.depth=d;p.slug=slug(p.name);out.push(p);walk(p.id,d+1);});})(null,0);
  S.projects=out;
}
function pickProjects(){return S.projects.filter(function(p){return!p.done&&!isFolder(p);});}
function allLabels(){
  var seen={},out=[];
  S.tasks.forEach(function(t){t.labels.forEach(function(l){if(!seen[lkey(l)]){seen[lkey(l)]=1;out.push(l);}});});
  return out.sort(function(a,b){return a.localeCompare(b,"nl");});
}
function hasLabel(t,l){return t.labels.some(function(x){return lkey(x)===lkey(l);});}
function isWaiting(t){return t.labels.some(isWaitLabel)||/^wachten op/i.test(t.title);}
function isMilestone(t){return t.labels.some(isDeadlineLabel);}
function sortTasks(a){
  return a.slice().sort(function(x,y){
    if(x.due!==y.due){if(!x.due)return 1;if(!y.due)return-1;return x.due<y.due?-1:1;}
    if((x.time||"")!==(y.time||""))return(x.time||"99")<(y.time||"99")?-1:1;
    if(x.prio!==y.prio)return x.prio-y.prio;
    return x.title.localeCompare(y.title,"nl");
  });
}
function plural(n){return n+(n===1?" taak":" taken");}

/* ---------- meldingen ---------- */
var toastTimer=null;
function toast(msg,actLabel,act,sticky){
  var t=$("toast");t.textContent="";
  t.appendChild(h("span",null,msg));
  if(actLabel)t.appendChild(h("button",{type:"button",onclick:function(){t.classList.remove("show");act();}},actLabel));
  t.classList.add("show");clearTimeout(toastTimer);
  if(!sticky)toastTimer=setTimeout(function(){t.classList.remove("show");},7000);
}
function fail(e){
  if(Store.ambiguous(e))toast("Onzeker of dit is opgeslagen. Ververs en controleer voor je het opnieuw probeert.","Verversen",function(){load();},true);
  else toast(Store.errText(e));
}

/* ---------- laden ---------- */
function load(silent){
  silent=silent===true;
  if(!silent){S.loading=true;S.error=null;render();}
  var stamp=Store.writes();
  return Store.load().then(function(d){
    if(silent&&(stamp!==Store.writes()||!quiet()))return;
    S.tasks=d.tasks;S.projects=d.projects;orderProjects();
    S.loading=false;S.loadedAt=new Date();render();
  }).catch(function(e){if(silent)return;S.loading=false;S.error=e||{};render();});
}
function quiet(){
  var a=document.activeElement,typing=a&&/^(input|textarea|select)$/i.test(a.tagName);
  return S.ready&&!S.loading&&!S.error&&!document.hidden&&!$("dlg").open&&!document.querySelector(".pop,.addbox,.ren-inp,.sugs")&&!S.dragTask&&!S.dragProj&&!S.dragSec&&!typing&&!$("chat").classList.contains("open");
}
setInterval(function(){if(quiet()&&S.loadedAt&&Date.now()-S.loadedAt.getTime()>55000)load(true);},60000);
document.addEventListener("visibilitychange",function(){if(quiet()&&S.loadedAt&&Date.now()-S.loadedAt.getTime()>15000)load(true);});

/* ---------- acties ---------- */
function complete(t,rowEl){
  if(rowEl)rowEl.classList.add("gone");
  if(t.rep){
    var n=Store.nextDate(t.due,t.rep);
    if(!n){if(rowEl)rowEl.classList.remove("gone");toast(Store.errText({code:"rep_unknown"}));return;}
    var prev={recurred:true,due:t.due,time:t.time};
    var job=Store.complete(t);   /* eerst wegschrijven op basis van de oude datum, dan pas lokaal doorschuiven */
    t.due=n.due;t.time=n.time||t.time;setTimeout(render,180);
    job.then(function(){
      toast("Afgerond. Volgende keer: "+dueInfo(t.due).txt.toLowerCase(),"Ongedaan maken",function(){
        var cur={due:t.due,time:t.time};t.due=prev.due;t.time=prev.time;render();
        Store.reopen(t,prev).catch(function(e){t.due=cur.due;t.time=cur.time;render();fail(e);});
      });
    }).catch(function(e){t.due=prev.due;t.time=prev.time;render();fail(e);});
    return;
  }
  var group=[t].concat(kidsOf(t)),failed=false; /* TeDoen: zonder verbinding mislukt het direct; dan niet alsnog weghalen */
  setTimeout(function(){if(failed)return;S.tasks=S.tasks.filter(function(x){return group.indexOf(x)<0;});render();},180);
  Promise.all(group.map(function(x){return Store.complete(x);})).then(function(){
    toast(group.length>1?"Taak en "+(group.length-1)+" subtaken afgerond":"Taak afgerond","Ongedaan maken",function(){
      group.forEach(function(x){if(S.tasks.indexOf(x)<0)S.tasks.push(x);});render();
      Promise.all(group.map(function(x){return Store.reopen(x);})).catch(fail);
    });
  }).catch(function(e){failed=true;group.forEach(function(x){if(S.tasks.indexOf(x)<0)S.tasks.push(x);});render();fail(e);});
}
/* v: velden die moeten wijzigen. Past lokaal toe en schrijft weg. */
function saveTask(t,v,msg){
  var ch={},prev={},k,keys=["title","notes","prio","project","section","due","time","rep","deadline"];
  keys.forEach(function(k){if(k in v&&(v[k]||null)!==(t[k]||null)&&!(k==="prio"&&v[k]===t[k])){ch[k]=v[k];}});
  if("labels" in v&&v.labels.join("|")!==t.labels.join("|"))ch.labels=v.labels;
  if("rep" in ch&&ch.rep&&!Repeat.valid(ch.rep)){toast(Store.errText({code:"rep_unknown"}));delete ch.rep;}
  if("project" in ch&&!("section" in ch)&&t.section)ch.section="";
  var any=false;for(k in ch){any=true;prev[k]=t[k];t[k]=ch[k];}
  if(!any)return Promise.resolve(t);
  t.inbox=!t.project;
  var kids=kidsOf(t);
  if("project" in ch)kids.forEach(function(c){c.project=t.project;c.inbox=!t.project;});
  render();
  var calls=[Store.update(t,ch,t)];
  if("project" in ch&&!Store.isTriage(t))kids.forEach(function(c){calls.push(Store.update(c,{project:t.project},c));});
  return Promise.all(calls).then(function(r){
    var nid=r[0];
    if(nid&&nid!==t.id){kids.forEach(function(c){c.parent=nid;});t.id=nid;t.triage=false;t.sug=null;}
    if(msg)toast(msg);render();return t;
  }).catch(function(e){
    for(var k in prev)t[k]=prev[k];t.inbox=!t.project;
    if(e&&e.code==="link_failed"&&e.newId){t.id=e.newId;t.triage=false;}
    render();fail(e);throw e;
  });
}
function addTask(v){
  if(v.rep&&!Repeat.valid(v.rep)){toast(Store.errText({code:"rep_unknown"}));return Promise.resolve(null);}
  if(v.rep&&!v.due){var f=Repeat.first(v.rep);if(f){v.due=f.due;if(f.time)v.time=f.time;}}
  var t={id:"tmp-"+Date.now()+Math.random(),title:v.title,notes:v.notes||"",due:v.due||null,time:v.time||null,rep:v.rep||"",prio:v.prio||4,project:v.project||null,
    section:v.section||"",parent:v.parent||null,labels:(v.labels||[]).slice(),deadline:v.deadline||null,ext:"",pending:true};
  if(t.parent){var par=taskById(t.parent);if(par){t.project=par.project;}}
  t.inbox=!t.project;
  S.tasks.push(t);render();
  return Store.add(t).then(function(id){
    if(!id)return load();
    t.id=id;t.pending=false;t.triage=!t.project&&!t.parent;render();
    var p=t.project&&projById(t.project);
    toast(t.parent?"Subtaak toegevoegd":"Toegevoegd aan "+(p?p.name:"Inbox"));
    return t;
  }).catch(function(e){S.tasks=S.tasks.filter(function(x){return x!==t;});render();fail(e);return null;});
}
function setDue(t,due){
  if(t.due===due)return;
  var prev={due:t.due,time:t.time};t.due=due;if(!due)t.time=null;render();
  (due?Store.reschedule(t,due,t.time):Store.clearDue(t)).then(function(){
    toast(due?"Gepland op "+dueInfo(due).txt.toLowerCase():"Datum verwijderd");
  }).catch(function(e){t.due=prev.due;t.time=prev.time;render();fail(e);});
}
function moveProject(id,targetId,zone){
  var p=projById(id),t=projById(targetId);
  if(!p||!t||p===t||isUnder(t,p.id))return;
  var newParent=zone==="in"?t.id:t.parent;
  var sib=S.projects.filter(function(x){return x.parent===newParent&&x.id!==id;});
  var idx=zone==="in"?sib.length:sib.indexOf(t)+(zone==="after"?1:0);
  var snap=S.projects.map(function(x){return{p:x,order:x.order,parent:x.parent};});
  var prev=sib[idx-1],next=sib[idx],mid=null,renum=sib.some(function(x){return x.order===null;});
  if(!renum){mid=prev&&next?(prev.order+next.order)/2:prev?prev.order+10:next?next.order-10:10;if(prev&&next&&(mid===prev.order||mid===next.order))renum=true;}
  var writes=[],parentChanged=p.parent!==newParent;
  if(renum){sib.splice(idx,0,p);sib.forEach(function(x,i){var o=(i+1)*10;if(x.order!==o||x===p){x.order=o;writes.push(x);}});}
  else{p.order=mid;writes.push(p);}
  p.parent=newParent;
  if(zone==="in"){delete S.collapsed[t.id];ls("collapsed",JSON.stringify(S.collapsed));}
  orderProjects();render();
  var i=0,bad=null;
  function worker(){if(bad||i>=writes.length)return Promise.resolve();var x=writes[i++];return Store.moveProject(x.id,x.parent,x.order,x===p&&parentChanged).then(worker,function(e){bad=e;});}
  Promise.all([worker(),worker(),worker(),worker()]).then(function(){
    if(!bad)return;
    snap.forEach(function(s){s.p.order=s.order;s.p.parent=s.parent;});orderProjects();render();fail(bad);
  });
}
function renameProject(p,h1){
  var inp=h("input",{type:"text",id:"proj-name",class:"ren-inp","aria-label":"Projectnaam",value:p.name,autocomplete:"off"}),done=false;
  function finish(save){
    if(done)return;done=true;
    var v=inp.value.trim(),prev=p.name;
    if(!save||!v||v===prev){inp.remove();render();return;}
    p.name=v;p.slug=slug(v);inp.remove();go("project-"+p.slug);
    Store.renameProject(p.id,v).then(function(){toast("Naam gewijzigd in "+v);}).catch(function(e){p.name=prev;p.slug=slug(prev);go("project-"+p.slug);fail(e);});
  }
  inp.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();finish(true);}else if(e.key==="Escape"){e.preventDefault();finish(false);}});
  inp.addEventListener("blur",function(){finish(true);});
  h1.replaceWith(inp);inp.focus();inp.select();
}
function addSection(p,name){
  name=name.replace(/,/g," ").trim();
  if(!name||p.sections.some(function(s){return lkey(s)===lkey(name);}))return;
  p.sections.push(name);render();
  Store.addSection(p.id,p.sections).then(function(){toast("Sectie "+name+" toegevoegd");}).catch(function(e){p.sections.pop();render();fail(e);});
}
/* sectie verslepen: nieuwe volgorde gaat als geheel naar het veld Secties van het project */
function moveSection(p,secs,name,target,after){
  if(!p||name===target)return;
  var list=secs.filter(function(s){return s!==name;}),i=list.indexOf(target);if(i<0)return;
  list.splice(i+(after?1:0),0,name);
  if(list.join("|")===secs.join("|"))return;
  var prev=p.sections.slice();p.sections=list;render();
  Store.addSection(p.id,list).then(function(){toast("Volgorde van secties opgeslagen");}).catch(function(e){p.sections=prev;render();fail(e);});
}
function clearSecDrop(){Array.prototype.forEach.call(document.querySelectorAll(".sdrop-before,.sdrop-after,.dragging"),function(x){x.classList.remove("sdrop-before","sdrop-after","dragging");});}
function secDrag(el,head,g,V,horiz){
  if(!g.secName||!head||!V.proj)return;
  head.setAttribute("draggable","true");head.title="Sleep om de volgorde van secties te wijzigen";
  head.addEventListener("dragstart",function(e){e.stopPropagation();S.dragSec=g.secName;e.dataTransfer.setData("text/plain","sectie");e.dataTransfer.effectAllowed="move";el.classList.add("dragging");});
  head.addEventListener("dragend",function(){S.dragSec=null;clearSecDrop();});
  el.addEventListener("dragover",function(e){
    if(!S.dragSec||S.dragSec===g.secName)return;
    e.preventDefault();var r=el.getBoundingClientRect(),after=horiz?(e.clientX-r.left)>r.width/2:(e.clientY-r.top)>r.height/2;
    el.classList.remove("sdrop-before","sdrop-after");el.classList.add(after?"sdrop-after":"sdrop-before");el.dataset.after=after?"1":"";
  });
  el.addEventListener("dragleave",function(e){if(!el.contains(e.relatedTarget))el.classList.remove("sdrop-before","sdrop-after");});
  el.addEventListener("drop",function(e){
    if(!S.dragSec)return;
    e.preventDefault();var name=S.dragSec,after=el.dataset.after==="1";S.dragSec=null;clearSecDrop();
    moveSection(V.proj,V.secs||[],name,g.secName,after);
  });
}

/* ---------- slim invulveld met kleuren en suggesties ---------- */
function parseCtx(baseline){return{labels:allLabels(),projects:pickProjects(),baseline:baseline||""};}
function smart(o){
  var wrap=h("div",{class:"smart"+(o.cls?" "+o.cls:"")}),hl=h("div",{class:"hl","aria-hidden":"true"});
  var inp=h("input",{type:"text",id:o.id,placeholder:o.placeholder||"",value:o.value||"",autocomplete:"off",spellcheck:"false","aria-label":o.label||o.placeholder});
  var box=null,items=[],sel=0;
  function parsed(){return parseQuick(inp.value,parseCtx(o.baseline));}
  function paint(){
    var p=parsed(),t=inp.value,pos=0;hl.textContent="";
    p.spans.forEach(function(s){hl.appendChild(document.createTextNode(t.slice(pos,s[0])));hl.appendChild(h("span",{class:s[2]},t.slice(s[0],s[1])));pos=s[1];});
    hl.appendChild(document.createTextNode(t.slice(pos)));hl.scrollLeft=inp.scrollLeft;
    return p;
  }
  function closeSug(){if(box){box.remove();box=null;}items=[];}
  function draw(){
    if(!items.length){closeSug();return;}
    if(!box){box=h("div",{class:"sugs",role:"listbox"});wrap.appendChild(box);}
    box.textContent="";
    items.forEach(function(it,i){box.appendChild(h("button",{type:"button",class:i===sel?"on":"",role:"option",onmousedown:function(e){e.preventDefault();choose(it);}},it.label,it.hint?h("span",null,it.hint):null));});
  }
  function suggest(){
    var caret=inp.selectionStart,before=inp.value.slice(0,caret),m,q,list=[];
    if((m=before.match(/(^|\s)@([^\s]*)$/))){
      q=lkey(m[2]);var from=caret-m[2].length-1;
      if(!q||"wachtenop".indexOf(q)===0||"waitingfor".indexOf(q)===0)list.push({label:WAIT,insert:"@wachtenop",from:from});
      allLabels().forEach(function(l){if(!isWaitLabel(l)&&(!q||lkey(l).indexOf(q)>=0))list.push({label:l,insert:"@"+l.replace(/\s+/g,"_"),from:from});});
      if(!q||"bezig".indexOf(q)===0)if(!list.some(function(x){return x.label===BUSY;}))list.push({label:BUSY,insert:"@Bezig",from:from});
    }else if((m=before.match(/(^|\s)#([^\s]*)$/))){
      q=lkey(m[2]);
      pickProjects().forEach(function(p){if(!q||lkey(p.name).indexOf(q)>=0){var par=p.parent&&projById(p.parent);list.push({label:p.name,hint:par?par.name:"",insert:"#"+p.name.replace(/\s+/g,""),from:caret-m[2].length-1});}});
    }else if((m=before.match(/(^|\s)(\d{1,2})\s+([a-z]+)$/i))){
      q=m[3].toLowerCase();
      MONTHS.forEach(function(mn){if(mn.indexOf(q)===0&&mn!==q)list.push({label:m[2]+" "+mn,insert:m[2]+" "+mn,from:caret-(m[2].length+1+m[3].length-0)-(before.length-m.index-m[0].length)});});
      list.forEach(function(x){x.from=before.length-(m[0].length-m[1].length);});
    }else if((m=before.match(/(^|\s)([a-z]{2,})$/i))&&!(o.baseline&&o.baseline.toLowerCase().indexOf(m[2].toLowerCase())>=0)){
      q=m[2].toLowerCase();
      var words=[["vandaag",today()],["morgen",addDays(today(),1)],["overmorgen",addDays(today(),2)],["volgende week",nextMonday()]];
      DAYS.slice(1).concat(DAYS[0]).forEach(function(d){words.push([d,nextWeekday(DAYS.indexOf(d),false)]);});
      words.forEach(function(w){if(w[0].indexOf(q)===0&&w[0]!==q){var dd=fromIso(w[1]);list.push({label:w[0],hint:DAYS[dd.getDay()].slice(0,2)+" "+shortDate(w[1]),insert:w[0],from:caret-m[2].length});}});
    }
    items=list.slice(0,8);sel=0;draw();
  }
  function choose(it){
    var caret=inp.selectionStart,v=inp.value,ins=it.insert+" ";
    inp.value=v.slice(0,it.from)+ins+v.slice(caret).replace(/^\s+/,"");
    var pos=it.from+ins.length;inp.focus();inp.setSelectionRange(pos,pos);
    closeSug();if(o.onChange)o.onChange(paint());
  }
  inp.addEventListener("input",function(){var p=paint();suggest();if(o.onChange)o.onChange(p);});
  inp.addEventListener("scroll",function(){hl.scrollLeft=inp.scrollLeft;});
  inp.addEventListener("blur",function(){setTimeout(closeSug,120);});
  inp.addEventListener("keydown",function(e){
    if(box&&items.length){
      if(e.key==="ArrowDown"){e.preventDefault();sel=(sel+1)%items.length;draw();return;}
      if(e.key==="ArrowUp"){e.preventDefault();sel=(sel-1+items.length)%items.length;draw();return;}
      if(e.key==="Enter"||e.key==="Tab"){e.preventDefault();e.stopPropagation();choose(items[sel]);return;}
      if(e.key==="Escape"){e.preventDefault();e.stopPropagation();closeSug();return;}
    }
    if(e.key==="Enter"&&o.onEnter){e.preventDefault();o.onEnter();}
    if(e.key==="Escape"&&o.onEsc){e.preventDefault();e.stopPropagation();o.onEsc();}
  });
  wrap.appendChild(hl);wrap.appendChild(inp);paint();
  return{el:wrap,input:inp,parsed:parsed,paint:paint,clear:function(){inp.value="";paint();closeSug();}};
}
function hintText(p){return p.found.length?"Herkend: "+p.found.join(", "):"";}

/* ---------- velden: prioriteit, project, labels ---------- */
function prioButtons(get,set){
  var el=h("div",{class:"pr",role:"group","aria-label":"Prioriteit"});
  function draw(){el.textContent="";[1,2,3,4].forEach(function(n){el.appendChild(h("button",{type:"button",class:"p"+n+(get()===n?" on":""),"aria-pressed":get()===n?"true":"false",onclick:function(){set(n);draw();}},"P"+n));});}
  draw();return{el:el,draw:draw};
}
function projectSelect(id,cur,emptyLabel){
  var sel=h("select",{id:id,"aria-label":"Project"},h("option",{value:""},emptyLabel||"Inbox"));
  S.projects.forEach(function(p){
    if((p.done&&p.id!==cur)||(isFolder(p)&&p.id!==cur))return;
    var par=p.parent&&projById(p.parent),o=h("option",{value:p.id},(par?par.name+" / ":"")+p.name);if(p.id===cur)o.selected=true;sel.appendChild(o);
  });
  return sel;
}
function labelEditor(id,labels,onChange){
  var boxEl=h("div",{class:"labs"}),inp=h("input",{type:"text",id:id,placeholder:"Label toevoegen",list:"lab-list",autocomplete:"off","aria-label":"Labels"});
  function draw(){
    boxEl.textContent="";
    labels.forEach(function(l,i){boxEl.appendChild(h("button",{type:"button",class:"x",title:"Label verwijderen",onclick:function(){labels.splice(i,1);draw();if(onChange)onChange();}},l+" ×"));});
    boxEl.appendChild(inp);
  }
  function add(){
    var raw=inp.value.replace(/^@/,"").replace(/[_,]/g," ").trim();inp.value="";if(!raw)return;
    var name=isWaitLabel(raw)?WAIT:null;
    if(!name){allLabels().forEach(function(l){if(lkey(l)===lkey(raw))name=l;});}
    if(!name)name=raw.charAt(0).toUpperCase()+raw.slice(1);
    if(!labels.some(function(x){return lkey(x)===lkey(name);})){labels.push(name);draw();if(onChange)onChange();}
  }
  inp.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===","){e.preventDefault();e.stopPropagation();add();inp.focus();}});
  inp.addEventListener("change",add);
  draw();
  return{el:boxEl,flush:add,draw:draw};
}
function labelList(){return h("datalist",{id:"lab-list"},allLabels().concat([WAIT,BUSY]).filter(function(l,i,a){return a.findIndex(function(x){return lkey(x)===lkey(l);})===i;}).map(function(l){return h("option",{value:l});}));}

/* ---------- invulvak: snel toevoegen (in de lijst en als los venster) ---------- */
function addBox(ctx,opts){
  ctx=ctx||{};opts=opts||{};
  var man={due:ctx.due||null,time:null,prio:4,project:ctx.project||null,rep:"",labels:(ctx.labels||[]).slice()};
  var last={};
  var hint=h("div",{class:"hint"});
  var date=h("input",{type:"date","aria-label":"Datum",value:man.due||""});
  var pr=prioButtons(function(){return eff().prio;},function(n){man.prio=n;});
  var proj=projectSelect(null,man.project,"Inbox");
  var rep=h("input",{type:"text",placeholder:"Herhaling","aria-label":"Herhaling"});
  var labs=h("input",{type:"text",placeholder:"Labels","aria-label":"Labels, gescheiden door komma",value:man.labels.join(", "),list:"lab-list"});
  var notes=h("input",{type:"text",class:"n",placeholder:"Omschrijving","aria-label":"Omschrijving"});
  function eff(){
    var p=last;
    return{due:p.due!==undefined?p.due:man.due,time:p.time||man.time,prio:p.prio!==undefined?p.prio:man.prio,project:p.project!==undefined?p.project:man.project,rep:p.rep||man.rep};
  }
  function sync(p){
    last=p||{};var e=eff();
    date.value=e.due||"";proj.value=e.project||"";rep.value=e.rep||"";pr.draw();
    hint.className="hint";hint.textContent=hintText(last);
  }
  var title=smart({placeholder:opts.sub?"Subtaak toevoegen":"Taaknaam, bijv. Offerte nabellen morgen p1 #project @bellen",label:"Taaknaam",onChange:sync,onEnter:submit,onEsc:cancel});
  date.addEventListener("change",function(){man.due=date.value||null;});
  proj.addEventListener("change",function(){man.project=proj.value||null;});
  rep.addEventListener("change",function(){man.rep=rep.value.trim();});
  function cancel(){if(opts.onClose)opts.onClose();}
  function submit(){
    var p=title.parsed(),e;last=p;e=eff();
    man.rep=last.rep?man.rep:rep.value.trim();e=eff();
    if(!p.title){title.input.focus();return;}
    var labels=labs.value.split(",").map(function(x){return x.trim();}).filter(Boolean);
    p.labels.forEach(function(l){if(!labels.some(function(x){return lkey(x)===lkey(l);}))labels.push(l);});
    if(e.rep&&!Repeat.valid(e.rep)){hint.className="hint err";hint.textContent=Store.errText({code:"rep_unknown"});return;}
    var v={title:p.title,notes:notes.value.trim(),due:e.due,time:e.time,prio:e.prio,project:e.project,section:e.project===(ctx.project||null)?ctx.section||"":"",rep:e.rep,labels:labels,parent:ctx.parent||null};
    title.clear();notes.value="";last={};hint.textContent="";
    if(opts.onAdd)opts.onAdd(v);else addTask(v);
    if(opts.keepOpen===false)cancel();else title.input.focus();
  }
  var el=h("div",{class:"addbox",onkeydown:function(e){if(e.key==="Escape"){e.stopPropagation();cancel();}}},
    h("div",{class:"t"},title.el),notes,hint,
    h("div",{class:"pills"},date,pr.el,ctx.parent?null:proj,rep,labs),
    h("div",{class:"foot2"},h("button",{type:"button",class:"btn ghost",onclick:cancel},"Annuleren"),h("button",{type:"button",class:"btn",onclick:submit},"Taak toevoegen")),
    labelList());
  setTimeout(function(){title.input.focus();},0);
  return el;
}
function openAdd(){
  var dlg=$("dlg");dlg.className="";dlg.textContent="";
  var cur=currentView(),ctx={due:S.view==="vandaag"?today():null,project:cur.proj?cur.proj.id:null};
  dlg.appendChild(addBox(ctx,{onClose:function(){dlg.close();}}));
  dlg.onclick=function(e){if(e.target===dlg&&!dlg.querySelector(".smart input").value.trim())dlg.close();};
  dlg.showModal();
}

/* ---------- taakdetail ---------- */
function openDetail(t){
  var dlg=$("dlg");dlg.className="wide";dlg.textContent="";
  var v={prio:t.prio,labels:t.labels.slice()},dirty=false,closed=false;
  function touch(){dirty=true;}
  var hint=h("div",{class:"hint",style:"margin-left:30px"});
  var chk=h("button",{type:"button",class:"chk big p"+t.prio,"aria-label":"Rond af",html:ICO.check,onclick:function(){closed=true;dlg.close();complete(t);}});
  var proj=projectSelect("d-proj",t.project,"Inbox");
  var secSel=h("select",{id:"d-sec"});
  function drawSec(){
    var p=proj.value&&projById(proj.value);secSel.textContent="";secSel.appendChild(h("option",{value:""},"Zonder sectie"));
    (p?p.sections:[]).forEach(function(s){var o=h("option",{value:s},s);if(s===t.section&&proj.value===(t.project||""))o.selected=true;secSel.appendChild(o);});
    secSel.parentNode&&(secSel.parentNode.style.display=p&&p.sections.length?"":"none");
  }
  var date=h("input",{type:"date",id:"d-date",value:t.due||""}),time=h("input",{type:"time",id:"d-time",value:t.time||"","aria-label":"Tijd"});
  var dead=h("input",{type:"date",id:"d-dead",value:t.deadline||""});
  var rep=h("input",{type:"text",id:"d-rep",value:t.rep||"",placeholder:"bijv. elke maandag"});
  var pr=prioButtons(function(){return v.prio;},function(n){v.prio=n;chk.className="chk big p"+n;touch();});
  var labs=labelEditor("d-lab",v.labels,touch);
  var manual={due:t.due||null,rep:t.rep||""};
  var title=smart({id:"d-title",value:t.title,baseline:t.title,label:"Taaknaam",onChange:function(p){
    touch();hint.textContent=hintText(p);
    date.value=(p.due!==undefined?p.due:manual.due)||"";rep.value=p.rep||manual.rep;
    if(p.prio!==undefined){v.prio=p.prio;pr.draw();chk.className="chk big p"+p.prio;}
    if(p.project!==undefined){proj.value=p.project;drawSec();}
  },onEnter:function(){save().then(function(){closed=true;dlg.close();},function(){});}});
  var notes=h("textarea",{class:"notes",id:"d-notes",placeholder:"Omschrijving","aria-label":"Omschrijving",rows:"1"},t.notes||"");
  function grow(){notes.style.height="auto";notes.style.height=Math.min(notes.scrollHeight+2,window.innerHeight*0.4)+"px";}
  notes.addEventListener("input",function(){touch();grow();});
  [proj,secSel,date,time,dead,rep].forEach(function(x){x.addEventListener("change",touch);});
  date.addEventListener("change",function(){manual.due=date.value||null;});
  rep.addEventListener("change",function(){manual.rep=rep.value.trim();});
  proj.addEventListener("change",drawSec);
  /* subtaken */
  var subs=h("div");
  function drawSubs(){
    subs.textContent="";
    sortTasks(kidsOf(t)).forEach(function(c){
      var r=h("div",{class:"row"});
      r.appendChild(h("button",{type:"button",class:"chk p"+c.prio,"aria-label":"Rond af: "+c.title,html:ICO.check,onclick:function(){complete(c,r);setTimeout(drawSubs,220);}}));
      r.appendChild(h("div",{class:"body",onclick:function(){finish(function(){openDetail(c);});}},h("div",{class:"ttl"},c.title),c.due?h("div",{class:"meta"},dueEl(c)):null));
      subs.appendChild(r);
    });
    if(Store.isTriage(t)){subs.appendChild(h("div",{class:"hint"},"Subtaken kunnen zodra de taak in een project staat."));return;}
    var s=smart({placeholder:"Subtaak toevoegen",label:"Subtaak toevoegen",onEnter:function(){
      var p=s.parsed();if(!p.title)return;
      addTask({title:p.title,due:p.due||null,time:p.time||null,prio:p.prio||4,rep:p.rep||"",labels:p.labels,parent:t.id}).then(drawSubs);
      s.clear();setTimeout(drawSubs,0);
    }});
    subs.appendChild(h("div",{class:"subadd"},h("span",{style:"width:18px;text-align:center;color:var(--accent);font-size:17px"},"+"),s.el));
    if(dlg.open&&document.activeElement===document.body)s.input.focus();
  }
  /* opmerkingen */
  var cl=h("div"),cin=h("textarea",{class:"cmt-in",id:"d-cmt",rows:"1",placeholder:"Opmerking toevoegen. Enter plaatst, Shift+Enter is een nieuwe regel","aria-label":"Opmerking toevoegen"});
  function addCmt(c){cl.appendChild(h("div",{class:"cmt"},(c.who||c.when)?h("small",null,[c.who,c.when?String(c.when).slice(0,16).replace("T"," "):""].filter(Boolean).join(" · ")):null,c.text));}
  if(String(t.id).indexOf("tmp-")!==0){
    cl.appendChild(h("div",{class:"hint"},"Opmerkingen laden.."));
    Store.comments(t).then(function(list){cl.textContent="";if(!list.length)cl.appendChild(h("div",{class:"hint"},"Nog geen opmerkingen."));list.forEach(addCmt);})
      .catch(function(e){cl.textContent="";cl.appendChild(h("div",{class:"hint err"},Store.errText(e)));});
  }
  cin.addEventListener("keydown",function(e){
    if(e.key!=="Enter"||e.shiftKey)return;
    e.preventDefault();var txt=cin.value.trim();if(!txt)return;
    cin.value="";cin.disabled=true;
    Store.addComment(t,txt).then(function(){var hEl=cl.querySelector(".hint");if(hEl)hEl.remove();addCmt({text:txt,who:"Jij",when:""});})
      .catch(function(e2){cin.value=txt;fail(e2);}).then(function(){cin.disabled=false;cin.focus();});
  });
  function collect(){
    labs.flush();
    var p=title.parsed(),labels=v.labels.slice();
    p.labels.forEach(function(l){if(!labels.some(function(x){return lkey(x)===lkey(l);}))labels.push(l);});
    var project=proj.value||null;
    return{title:p.title||t.title,notes:notes.value.trim(),prio:v.prio,labels:labels,project:project,section:project?secSel.value:"",
      due:date.value||null,time:date.value?(p.time||time.value||null):null,rep:rep.value.trim(),deadline:dead.value||null};
  }
  function save(){
    var c=collect();
    if(c.rep&&!Repeat.valid(c.rep)){hint.className="hint err";hint.textContent=Store.errText({code:"rep_unknown"});return Promise.reject();}
    if(c.rep&&!c.due){var f=Repeat.first(c.rep);if(f){c.due=f.due;if(f.time)c.time=f.time;}}
    return saveTask(t,c,dirty?"Opgeslagen":null);
  }
  function finish(next){closed=true;(dirty?save():Promise.resolve()).then(function(){dlg.close();if(next)next();},function(){closed=false;});}
  dlg.onclick=function(e){if(e.target===dlg&&!closed)finish();};
  /* kopbalk zoals Todoist: project / sectie, vorige en volgende taak, open in Notion, sluiten. Sluiten slaat wijzigingen op. */
  dlg.oncancel=function(e){e.preventDefault();if(!closed)finish();};
  var p0=t.project&&projById(t.project),order=viewOrder(),idx=order.indexOf(t);
  function navBtn(lbl,ico,to){return h("button",{type:"button",class:"ib","aria-label":lbl,title:lbl,disabled:!to,html:ico,onclick:function(){if(!closed)finish(function(){openDetail(to);});}});}
  var crumbs=h("div",{class:"crumbs"},
    p0?h("button",{type:"button",title:"Naar project",onclick:function(){if(!closed)finish(function(){go("project-"+p0.slug);});}},h("span",{class:"dot",style:"background:"+projColor(p0)}),p0.name)
      :h("span",null,h("span",{class:"ci",html:ICO.inbox}),"Inbox"),
    p0&&t.section?h("span",null,"/"):null,p0&&t.section?h("span",null,t.section):null);
  var top=h("div",{class:"det-top"},crumbs,h("div",{class:"tools"},
    navBtn("Vorige taak",ICO.up2,idx>0?order[idx-1]:null),navBtn("Volgende taak",ICO.down2,idx>=0?order[idx+1]:null),
    !Store.taskUrl||String(t.id).indexOf("tmp-")===0?null:h("a",{class:"ib",href:Store.taskUrl(t),target:"_blank",rel:"noopener","aria-label":"Open in "+Store.dbName,title:"Open in "+Store.dbName,html:ICO.ext}),
    String(t.id).indexOf("tmp-")===0?null:h("button",{type:"button",class:"ib","aria-label":"Taak verwijderen",title:"Taak verwijderen",html:ICO.trash,onclick:function(){if(closed)return;closed=true;dlg.close();removeTask(t);}}), /* TeDoen */
    h("button",{type:"button",class:"ib","aria-label":"Sluiten",title:"Sluiten (Esc)",html:ICO.x,onclick:function(){if(!closed)finish();}})));
  var secFld=h("div",{class:"fld"},h("label",{for:"d-sec"},"Sectie"),secSel);
  /* projectsuggestie uit de triage-inbox: een klik zet het project in het veld, bij sluiten gaat de taak door naar Actie Items */
  var sp=Store.isTriage(t)&&t.sug&&projById(t.sug),sugBtn=null;
  if(sp&&proj.querySelector('option[value="'+sp.id+'"]')){
    sugBtn=h("button",{type:"button",class:"sug",style:"align-self:flex-start;margin-top:4px",title:"Koppel dit project. Bij sluiten gaat de taak door naar Actie Items.",onclick:function(){proj.value=sp.id;drawSec();touch();sugBtn.remove();}},"Naar "+sp.name);
  }
  dlg.appendChild(h("div",{class:"det"},top,
    h("div",{class:"det-l"},
      h("div",{class:"det-h"},chk,title.el),hint,notes,
      h("h3",null,"Subtaken"),subs,
      h("h3",null,"Opmerkingen"),cl,cin),
    h("div",{class:"det-r"},
      h("div",{class:"fld"},h("label",{for:"d-proj"},Store.isTriage(t)?"Project (koppelen zet de taak door)":"Project"),proj,sugBtn),secFld,
      h("div",{class:"fld"},h("label",{for:"d-date"},"Datum"),h("div",{class:"two"},date,time)),
      h("div",{class:"fld"},h("label",{for:"d-rep"},"Herhaling"),rep),
      h("div",{class:"fld"},h("span",{class:"lb"},"Prioriteit"),pr.el),
      h("div",{class:"fld"},h("label",{for:"d-lab"},"Labels"),labs.el),
      h("div",{class:"fld"},h("label",{for:"d-dead"},"Deadline"),dead),
      labelList())));
  drawSec();drawSubs();
  dlg.showModal();grow();title.input.focus();title.input.setSelectionRange(title.input.value.length,title.input.value.length);
}

/* volgorde van taken zoals de huidige weergave ze toont, voor vorige/volgende in het taakvenster */
function viewOrder(){
  var V=currentView(),out=[],b=V.hasBoard&&S.board[V.id]===true;
  ((b?V.cols:V.groups)||[]).forEach(function(g){var o=g.opts||{};sortTasks(g.tasks).forEach(function(x){
    if(out.indexOf(x)<0)out.push(x);
    if(o.nest&&!b)sortTasks(kidsOf(x)).forEach(function(c){if(out.indexOf(c)<0)out.push(c);});
  });});
  return out;
}

/* ---------- datum-popover ---------- */
function closePop(){var p=document.querySelector(".pop");if(p)p.remove();}
function openPop(t,anchor){
  closePop();
  var r=anchor.getBoundingClientRect();
  function opt(label,val,sub){return h("button",{type:"button",onclick:function(){closePop();setDue(t,val);}},label,h("span",null,sub||""));}
  var inp=h("input",{type:"date",id:"pop-date","aria-label":"Kies een datum",value:t.due||"",onchange:function(){if(inp.value){closePop();setDue(t,inp.value);}}});
  var pop=h("div",{class:"pop"},opt("Vandaag",today(),DAYS[new Date().getDay()].slice(0,2)),opt("Morgen",addDays(today(),1),DAYS[fromIso(addDays(today(),1)).getDay()].slice(0,2)),
    opt("Volgende week",nextMonday(),"ma "+shortDate(nextMonday())),opt("Geen datum",null,""),inp);
  pop.style.left=Math.max(8,Math.min(r.left-180,window.innerWidth-232))+"px";
  pop.style.top=Math.min(r.bottom+4,window.innerHeight-230)+"px";
  document.body.appendChild(pop);
}
document.addEventListener("mousedown",function(e){var p=document.querySelector(".pop");if(p&&!p.contains(e.target))closePop();});

/* ---------- takenrij ---------- */
function dueEl(t){
  var di=dueInfo(t.due);
  return h("span",{class:"due "+di.cls,html:ICO.cal},di.txt+(t.time?" "+t.time:"")+(t.rep?" ↻":""));
}
function rowEl(t,o){
  o=o||{};
  var p=t.project&&projById(t.project),meta=[],n=kidsOf(t).length;
  if(t.due&&!o.hideDue)meta.push(dueEl(t));
  else if(o.hideDue&&(t.time||t.rep))meta.push(h("span",{class:"due"},(t.time||"")+(t.rep?" ↻ "+t.rep:"")));
  else if(t.rep)meta.push(h("span",{class:"due"},"↻ "+t.rep));
  if(t.deadline)meta.push(h("span",{class:"tag dl"},"Deadline "+shortDate(t.deadline)));
  if(n)meta.push(h("span",{html:ICO.subs},String(n)));
  var waitShown=false;
  t.labels.forEach(function(l){
    if(isWaitLabel(l)){waitShown=true;meta.push(h("span",{class:"tag wait"},WAIT+(t.ext?" "+t.ext:"")));}
    else if(isBusyLabel(l))meta.push(h("span",{class:"tag busy"},BUSY));
    else if(isDeadlineLabel(l))meta.push(h("span",{class:"tag dl"},l));
    else meta.push(h("span",{class:"lab",html:ICO.tag},l));
  });
  if(t.triage&&t.sug){var sp=projById(t.sug);if(sp)meta.push(h("button",{type:"button",class:"sug",title:"Koppel dit project en zet de taak door",onclick:function(e){e.stopPropagation();saveTask(t,{project:sp.id},"Doorgezet naar "+sp.name).catch(function(){});}},"Naar "+sp.name));}
  if(o.showParent&&t.parent){var par=taskById(t.parent);if(par)meta.push(h("span",{html:ICO.subs},par.title));}
  if(p&&!o.hideProject)meta.push(h("span",{class:"proj"},p.name,h("span",{class:"dot",style:"background:"+projColor(p)})));
  var row=h("div",{class:"row"+(o.sub?" sub1":""),draggable:"true"});
  row.addEventListener("dragstart",function(e){S.dragTask=t;e.dataTransfer.setData("text/plain",t.id);e.dataTransfer.effectAllowed="move";});
  row.addEventListener("dragend",function(){S.dragTask=null;});
  row.appendChild(h("button",{type:"button",class:"chk p"+t.prio,"aria-label":"Rond af: "+t.title,html:ICO.check,onclick:function(){complete(t,row);}}));
  row.appendChild(h("div",{class:"body",onclick:function(){openDetail(t);}},h("div",{class:"ttl"},t.title),t.notes?h("div",{class:"note"},t.notes):null,meta.length?h("div",{class:"meta"},meta):null));
  row.appendChild(h("div",{class:"acts"},
    h("button",{type:"button","aria-label":"Datum kiezen",title:"Datum",html:ICO.cal.replace('class="i" ',""),onclick:function(e){openPop(t,e.currentTarget);}}),
    h("button",{type:"button","aria-label":"Bewerken",title:"Bewerken",html:ICO.edit,onclick:function(){openDetail(t);}}),
    !Store.taskUrl||String(t.id).indexOf("tmp-")===0?null:h("a",{href:Store.taskUrl(t),target:"_blank",rel:"noopener","aria-label":"Open in "+Store.dbName,title:"Open in "+Store.dbName,html:ICO.ext})));
  return row;
}
function dropTarget(el,g){
  if(!g.drop)return;
  el.addEventListener("dragover",function(e){if(S.dragTask){e.preventDefault();el.classList.add("drop");}});
  el.addEventListener("dragleave",function(e){if(!el.contains(e.relatedTarget))el.classList.remove("drop");});
  el.addEventListener("drop",function(e){
    e.preventDefault();el.classList.remove("drop");var t=S.dragTask;S.dragTask=null;if(!t)return;
    if("due" in g.drop)setDue(t,g.drop.due);
    else saveTask(t,g.drop,"Verplaatst").catch(function(){});
  });
}
function addArea(g){
  if(!g.add)return null;
  if(S.adding===g.key)return addBox(g.add,{onClose:function(){S.adding=null;render();}});
  return h("button",{type:"button",class:"addrow",onclick:function(){S.adding=g.key;render();}},h("span",null,"+"),h("span",null,"Taak toevoegen"));
}

/* ---------- weergaven ---------- */
function navViews(){
  var td=today(),T=S.tasks;
  return[
    {id:"inbox",name:"Inbox",ico:ICO.inbox,count:T.filter(function(t){return t.inbox&&!t.parent;}).length},
    {id:"vandaag",name:"Vandaag",ico:ICO.today,count:T.filter(function(t){return t.due&&t.due<=td;}).length,late:T.some(function(t){return t.due&&t.due<td;})},
    {id:"aankomend",name:"Aankomend",ico:ICO.up},
    {id:"wachten-op",name:"Wachten op",ico:ICO.wait,count:T.filter(isWaiting).length},
    {id:"geen-datum",name:"Geen datum",ico:ICO.nodate,count:T.filter(function(t){return!t.due&&t.project;}).length},
    {id:"prioriteit-1",name:"Prioriteit 1",ico:ICO.flag,count:T.filter(function(t){return t.prio===1;}).length}
  ];
}
function labelViews(){
  return allLabels().filter(function(l){return!isWaitLabel(l);}).map(function(l){return{id:"label-"+slug(l),name:l,label:l,ico:ICO.tag.replace('class="i" ','fill="none" stroke="currentColor" stroke-width="1.7" '),count:S.tasks.filter(function(t){return hasLabel(t,l);}).length};});
}
function byProjectCols(list){
  var cols=[],seen={};
  var none=list.filter(function(t){return!t.project;});
  if(none.length)cols.push({key:"p:none",title:"Inbox",tasks:none,drop:{project:null}});
  S.projects.forEach(function(p){var ts=list.filter(function(t){return t.project===p.id;});if(ts.length)cols.push({key:"p:"+p.id,title:p.name,tasks:ts,drop:{project:p.id}});});
  return cols;
}
function dayTitle(d){var dd=fromIso(d);return dd.getDate()+" "+MON[dd.getMonth()];}
function currentView(){
  var td=today(),T=S.tasks,nav=navViews().concat(labelViews()),cur=nav.filter(function(v){return v.id===S.view;})[0];
  var proj=!cur&&S.view.indexOf("project-")===0&&S.projects.filter(function(p){return"project-"+p.slug===S.view;})[0];
  var V={id:S.view,title:cur?cur.name:proj?proj.name:"Taken",proj:proj||null,groups:[],cols:[],sub:"",hasBoard:true};
  if(S.view==="zoeken"){
    var q=S.q.trim().toLowerCase();V.title="Zoeken";V.hasBoard=false;
    var hits=!q?[]:T.filter(function(t){var p=t.project&&projById(t.project);return(t.title+" "+t.notes+" "+t.labels.join(" ")+" "+(p?p.name:"")).toLowerCase().indexOf(q)>=0;});
    V.projects=!q?[]:S.projects.filter(function(p){return p.name.toLowerCase().indexOf(q)>=0;});
    V.sub=q?plural(hits.length)+" en "+V.projects.length+(V.projects.length===1?" project":" projecten")+" voor “"+S.q.trim()+"”":"Typ om te zoeken in taken en projecten.";
    V.groups=[{key:"main",tasks:hits,opts:{showParent:true}}];
    return V;
  }
  if(!cur&&!proj){if(S.loading)return V;S.view="vandaag";return currentView();}
  var late=T.filter(function(t){return t.due&&t.due<td;});
  if(S.view==="inbox"){
    var inb=T.filter(function(t){return t.inbox&&!t.parent;});
    V.sub="Taken zonder project. Sleep een taak naar een project om hem te verwerken.";
    V.empty=["Inbox is leeg","Alles is verwerkt. Nieuwe taken zonder project landen hier."];
    V.groups=[{key:"main",tasks:inb,add:{}}];V.cols=[{key:"main",title:"Inbox",tasks:inb,add:{}}];
  }else if(S.view==="vandaag"){
    var tm=addDays(td,1),fp=S.todayProj,cnt={};
    T.filter(function(t){return t.due&&t.due<=td;}).forEach(function(t){var k=t.project||"none";cnt[k]=(cnt[k]||0)+1;});
    if(fp&&fp!=="none"&&!projById(fp))fp=S.todayProj=null;
    if(fp&&!(fp in cnt))cnt[fp]=0;
    var pf=function(t){return!fp||(fp==="none"?!t.project:t.project===fp);};
    var fprj=fp&&fp!=="none"?projById(fp):null,addTd={due:td},addTm={due:tm};
    if(fprj){addTd.project=fprj.id;addTm.project=fprj.id;}
    V.chips=[];
    if("none" in cnt)V.chips.push({id:"none",name:"Inbox",color:"var(--muted)",n:cnt.none});
    S.projects.forEach(function(p){if(p.id in cnt)V.chips.push({id:p.id,name:p.name,color:projColor(p),n:cnt[p.id]});});
    var lt=late.filter(pf),now=T.filter(function(t){return t.due===td&&pf(t);});
    V.sub=plural(lt.length+now.length)+(fp?" voor "+(fprj?fprj.name:"Inbox"):"");
    if(fp)V.empty=["Niets meer voor vandaag","Alle taken voor dit project zijn klaar."];
    if(lt.length)V.groups.push({key:"late",title:"Te laat",late:true,tasks:lt});
    V.groups.push({key:"due:"+td,title:dayTitle(td),small:"Vandaag · "+DAYS[new Date().getDay()],tasks:now,opts:{hideDue:true},drop:{due:td},add:addTd});
    V.cols=[{key:"late",title:"Te laat",late:true,tasks:lt},{key:"due:"+td,title:"Vandaag",tasks:now,opts:{hideDue:true},drop:{due:td},add:addTd},
      {key:"due:"+tm,title:"Morgen",tasks:T.filter(function(t){return t.due===tm&&pf(t);}),opts:{hideDue:true},drop:{due:tm},add:addTm}];
  }else if(S.view==="aankomend"){
    var n14=T.filter(function(t){return t.due&&t.due>=td&&t.due<=addDays(td,13);}).length;
    V.sub=plural(n14)+" in de komende 14 dagen"+(late.length?", "+late.length+" te laat":"")+". Sleep een taak naar een andere dag of naar een project.";
    if(late.length)V.groups.push({key:"late",title:"Te laat",late:true,tasks:late,count:true});
    var ws=addDays(addDays(td,-((new Date().getDay()+6)%7)),7*S.upWeek),span=Math.max(14,dayDiff(addDays(ws,6))+1);
    V.week=ws;
    for(var i=0;i<span;i++){(function(d,i){
      var dd=fromIso(d);
      V.groups.push({key:"due:"+d,title:dayTitle(d),small:(i===0?"Vandaag · ":i===1?"Morgen · ":"")+DAYS[dd.getDay()],tasks:T.filter(function(t){return t.due===d;}),opts:{hideDue:true},drop:{due:d},add:{due:d},count:true});
    })(addDays(td,i),i);}
    var later=T.filter(function(t){return t.due&&t.due>addDays(td,span-1);});
    if(later.length)V.groups.push({key:"later",title:"Later",tasks:later,count:true});
    V.cols=V.groups.map(function(g){var c={};for(var k in g)c[k]=g[k];if(g.small)c.title=g.title+" · "+g.small.replace(/^.* · /,"").slice(0,2);return c;});
  }else if(proj){
    var mine=T.filter(function(t){return t.project===proj.id;}),tops=mine.filter(function(t){return!t.parent;});
    var secs=proj.sections.slice();
    tops.forEach(function(t){if(t.section&&!secs.some(function(s){return lkey(s)===lkey(t.section);}))secs.push(t.section);});
    function inSec(s){return function(t){return lkey(t.section||"")===lkey(s);};}
    var ms=tops.filter(isMilestone),rest=tops.filter(function(t){return!isMilestone(t);});
    V.sub=plural(mine.length)+(mine.length!==1?" open":" open");
    V.sub=mine.length+" open "+(mine.length===1?"taak":"taken");
    V.groups.push({key:"sec:",tasks:rest.filter(function(t){return!t.section;}),opts:{hideProject:true,nest:true},drop:{project:proj.id,section:""},add:{project:proj.id}});
    secs.forEach(function(s){V.groups.push({key:"sec:"+s,secName:s,title:s,tasks:rest.filter(inSec(s)),opts:{hideProject:true,nest:true},drop:{project:proj.id,section:s},add:{project:proj.id,section:s},count:true});});
    if(ms.length)V.groups.push({key:"ms",title:"Mijlpalen",small:"label Deadline of Mijlpaal",tasks:ms,opts:{hideProject:true,nest:true},count:true});
    V.cols=[{key:"sec:",title:"Zonder sectie",tasks:tops.filter(function(t){return!t.section;}),opts:{hideProject:true},drop:{project:proj.id,section:""},add:{project:proj.id}}];
    secs.forEach(function(s){V.cols.push({key:"sec:"+s,secName:s,title:s,tasks:tops.filter(inSec(s)),opts:{hideProject:true},drop:{project:proj.id,section:s},add:{project:proj.id,section:s}});});
    V.newSection=true;V.secs=secs;
  }else{
    var list=cur.label?T.filter(function(t){return hasLabel(t,cur.label);}):S.view==="wachten-op"?T.filter(isWaiting):S.view==="geen-datum"?T.filter(function(t){return!t.due&&t.project;}):T.filter(function(t){return t.prio===1;});
    V.sub=list.length+" open "+(list.length===1?"taak":"taken");
    V.empty=["Geen open taken","Niets in deze weergave."];
    V.groups=[{key:"main",tasks:list,opts:{showParent:true},add:cur.label?{labels:[cur.label]}:S.view==="wachten-op"?{labels:[WAIT]}:null}];
    V.cols=byProjectCols(list);
  }
  return V;
}
function renderList(col,V){
  var any=V.groups.some(function(g){return g.tasks.length;});
  if(!any&&V.empty)col.appendChild(h("div",{class:"empty"},h("b",null,V.empty[0]),V.empty[1]));
  V.groups.forEach(function(g){
    var o=g.opts||{},sec=h("section",{class:"sec","data-key":g.key});
    var head=g.title?h("div",{class:"sec-h"+(g.late?" late":"")},g.secName?h("span",{class:"grip","aria-hidden":"true"},"⋮⋮"):null,g.title,g.small?h("small",null,g.small):null,g.count&&g.tasks.length?h("small",{class:"n"},plural(g.tasks.length)):null):null;
    if(head)sec.appendChild(head);
    sortTasks(g.tasks).forEach(function(t){
      sec.appendChild(rowEl(t,o));
      if(o.nest)sortTasks(kidsOf(t)).forEach(function(c){sec.appendChild(rowEl(c,{hideProject:true,sub:true}));});
    });
    var a=addArea(g);if(a)sec.appendChild(a);
    secDrag(sec,head,g,V,false);dropTarget(sec,g);col.appendChild(sec);
  });
}
function renderBoard(col,V){
  var wrap=h("div",{class:"board"});
  V.cols.forEach(function(g){
    var head=h("div",{class:"sec-h"+(g.late?" late":"")},g.secName?h("span",{class:"grip","aria-hidden":"true"},"⋮⋮"):null,g.title,h("small",null,String(g.tasks.length)));
    var el=h("section",{class:"bcol","data-key":g.key},head);
    sortTasks(g.tasks).forEach(function(t){el.appendChild(rowEl(t,g.opts||{}));});
    var a=addArea(g);if(a)el.appendChild(a);
    secDrag(el,head,g,V,true);dropTarget(el,g);wrap.appendChild(el);
  });
  if(V.newSection){
    var inp=h("input",{type:"text",id:"new-sec",placeholder:"+ Sectie toevoegen","aria-label":"Nieuwe sectie",onkeydown:function(e){if(e.key==="Enter"&&inp.value.trim()){addSection(V.proj,inp.value);}}});
    wrap.appendChild(h("section",{class:"bcol new"},inp));
  }
  if(!V.cols.length&&V.empty)col.appendChild(h("div",{class:"empty"},h("b",null,V.empty[0]),V.empty[1]));
  col.appendChild(wrap);
}
var searchInput=null;
function renderSide(){
  var side=$("side");
  if(!searchInput){
    searchInput=h("input",{type:"search",id:"search",placeholder:"Zoeken ( / )","aria-label":"Zoeken"});
    searchInput.addEventListener("input",function(){S.q=searchInput.value;if(S.q.trim()){if(S.view!=="zoeken"){S.prevView=S.view;S.view="zoeken";}}else if(S.view==="zoeken")S.view=S.prevView||"vandaag";renderMain();});
  }
  side.textContent="";
  side.appendChild(h("div",{class:"brand"},h("span",{class:"logo",html:ICO.check.replace("<svg",'<svg fill="none" stroke="currentColor"')}),"TeDoen"));
  side.appendChild(h("button",{type:"button",class:"add-main",onclick:openAdd},h("span",{class:"plus"},"+"),"Taak toevoegen"));
  side.appendChild(h("div",{class:"search"},searchInput));
  var nav=h("nav",{class:"nav","aria-label":"Weergaven"});
  navViews().forEach(function(v){
    var b=h("button",{type:"button",class:S.view===v.id?"on":"",onclick:function(){go(v.id);}},h("span",{class:"ico",html:v.ico}),h("span",{class:"lbl"},v.name),v.count?h("span",{class:"cnt"+(v.late?" late":"")},v.count):null);
    if(v.id==="inbox"){
      b.addEventListener("dragover",function(e){if(S.dragTask&&S.dragTask.project){e.preventDefault();b.classList.add("drop-in");}});
      b.addEventListener("dragleave",function(){b.classList.remove("drop-in");});
      b.addEventListener("drop",function(e){e.preventDefault();b.classList.remove("drop-in");var t=S.dragTask;S.dragTask=null;if(t)saveTask(t,{project:null,section:""},"Terug naar Inbox").catch(function(){});});
    }
    nav.appendChild(b);
  });
  side.appendChild(nav);
  var lv=labelViews();
  if(lv.length){
    side.appendChild(h("h2",null,"Labels"));
    var ln=h("nav",{class:"nav","aria-label":"Labels"});
    lv.forEach(function(v){ln.appendChild(h("button",{type:"button",class:S.view===v.id?"on":"",onclick:function(){go(v.id);}},h("span",{class:"ico",html:v.ico}),h("span",{class:"lbl"},v.name),h("span",{class:"cnt"},v.count)));});
    side.appendChild(ln);
  }
  side.appendChild(h("h2",{class:"h2row"},"Mijn projecten",h("button",{type:"button","aria-label":"Nieuw project",title:"Nieuw project",onclick:newProject},"+"))); /* TeDoen: de plusknop */
  var pn=h("nav",{class:"nav","aria-label":"Projecten"}),hidden=0,vis={};
  function count(p){return S.tasks.filter(function(t){return t.project===p.id;}).length;}
  function visible(p){
    if(vis[p.id]!==undefined)return vis[p.id];
    var own=count(p)>0||S.view==="project-"+p.slug||(S.allProjects&&!p.done);
    return vis[p.id]=own||projKids(p).some(visible);
  }
  function clearDrop(){Array.prototype.forEach.call(pn.querySelectorAll(".drop-before,.drop-after,.drop-in"),function(b){b.classList.remove("drop-before","drop-after","drop-in");});}
  S.projects.forEach(function(p){
    if(!visible(p)){if(!p.done)hidden++;return;}
    var x=p,folded=false,n=0;
    while(x.parent&&n++<20){x=projById(x.parent);if(!x)break;if(S.collapsed[x.id]){folded=true;break;}}
    if(folded)return;
    var c=count(p),hasKids=projKids(p).some(visible);
    var btn=h("button",{type:"button",draggable:"true",class:(S.view==="project-"+p.slug?"on":"")+(hasKids?" folder":""),style:"padding-left:"+(8+p.depth*18)+"px",title:"Sleep om te ordenen of onder een ander project te hangen",onclick:function(){go("project-"+p.slug);}},
      h("span",{class:"ico"},h("span",{class:"dot",style:"background:"+projColor(p)})),h("span",{class:"lbl"},p.name),c?h("span",{class:"cnt"},c):null,
      hasKids?h("span",{class:"fold",role:"button","aria-label":S.collapsed[p.id]?"Subprojecten tonen":"Subprojecten verbergen",onclick:function(e){
        e.stopPropagation();if(S.collapsed[p.id])delete S.collapsed[p.id];else S.collapsed[p.id]=true;ls("collapsed",JSON.stringify(S.collapsed));renderSide();}},S.collapsed[p.id]?"▸":"▾"):null);
    btn.addEventListener("dragstart",function(e){S.dragProj=p.id;e.dataTransfer.setData("text/plain","project");e.dataTransfer.effectAllowed="move";});
    btn.addEventListener("dragend",function(){S.dragProj=null;clearDrop();});
    btn.addEventListener("dragover",function(e){
      if(S.dragTask){e.preventDefault();clearDrop();btn.classList.add("drop-in");return;}
      var d=S.dragProj&&projById(S.dragProj);if(!d||d===p||isUnder(p,d.id))return;
      e.preventDefault();var r=btn.getBoundingClientRect(),f=(e.clientY-r.top)/r.height,z=f<0.28?"before":f>0.72?"after":"in";
      clearDrop();btn.classList.add("drop-"+z);btn.dataset.zone=z;
    });
    btn.addEventListener("dragleave",function(){btn.classList.remove("drop-before","drop-after","drop-in");});
    btn.addEventListener("drop",function(e){
      e.preventDefault();
      if(S.dragTask){var tk=S.dragTask;S.dragTask=null;clearDrop();saveTask(tk,{project:p.id,section:""},(tk.triage?"Doorgezet naar ":"Verplaatst naar ")+p.name).catch(function(){});return;}
      var id=S.dragProj,z=btn.dataset.zone||"in";S.dragProj=null;clearDrop();if(id)moveProject(id,p.id,z);
    });
    pn.appendChild(btn);
  });
  side.appendChild(pn);
  if(hidden||S.allProjects)side.appendChild(h("button",{type:"button",class:"linkish",onclick:function(){S.allProjects=!S.allProjects;renderSide();}},
    S.allProjects?"Verberg projecten zonder open taken":"Toon ook "+hidden+(hidden===1?" project":" projecten")+" zonder open taken"));
  var names={auto:"Thema: auto",light:"Thema: licht",dark:"Thema: donker"};
  side.appendChild(h("div",{class:"foot"},
    h("span",{class:"when"},statusLine() /* TeDoen: ook zichtbaar als je offline een bewaarde stand ziet */),
    h("button",{type:"button",onclick:function(){setTheme(S.theme==="auto"?"light":S.theme==="light"?"dark":"auto");renderSide();}},names[S.theme]),
    S.canInstall?h("button",{type:"button",onclick:function(){S.desktop.install.request().catch(function(){});}},"Installeer als app"):null,
    h("button",{type:"button",onclick:openSettings},"Notion")));
}
function renderMain(){
  var col=$("col");col.textContent="";
  var V=currentView(),board=V.hasBoard&&S.board[V.id]===true;
  var h1=h("h1",V.proj?{class:"ren",tabindex:"0",title:"Klik om de naam te wijzigen",onclick:function(){renameProject(V.proj,h1);},onkeydown:function(e){if(e.key==="Enter")renameProject(V.proj,h1);}}:null,V.title);
  col.className="col"+(board?" wide":"");
  col.appendChild(h("div",{class:"top"},
    h("button",{type:"button",class:"menu","aria-label":"Menu",html:ICO.menu,onclick:function(){$("side").classList.toggle("open");}}),h1,
    V.hasBoard&&S.ready&&!S.loading&&!S.error?h("div",{class:"seg",role:"group","aria-label":"Weergave"},
      h("button",{type:"button",class:board?"":"on","aria-pressed":board?"false":"true",onclick:function(){setBoard(V.id,false);}},"☰ Lijst"),
      h("button",{type:"button",class:board?"on":"","aria-pressed":board?"true":"false",onclick:function(){setBoard(V.id,true);}},"▦ Bord")):null));
  if(S.loading){col.appendChild(h("p",{class:"sub"},"Taken ophalen.."));return;}
  if(!S.ready){col.appendChild(h("div",{class:"panel"},h("b",null,"Nog niet verbonden met Notion"),h("p",{style:"margin:0 0 12px"},"TeDoen bewaart je taken in Notion, in dezelfde databases als het artifact in Claude. Verbind dit apparaat een keer met een sleutel uit Notion."),h("button",{type:"button",class:"btn",onclick:openSettings},"Verbind met Notion")));return;} /* TeDoen */
  if(S.error){col.appendChild(h("div",{class:"panel"},h("b",null,"Taken laden lukt niet"),h("p",{style:"margin:0 0 12px"},Store.errText(S.error)),h("button",{type:"button",class:"btn",onclick:function(){load();}},"Opnieuw proberen")));return;}
  if(V.week)col.appendChild(weekStrip(V));
  if(V.sub)col.appendChild(h("p",{class:"sub"},V.sub));
  if(V.chips&&(V.chips.length>1||S.todayProj)){
    var cw=h("div",{class:"chips",role:"group","aria-label":"Filter op project"});
    cw.appendChild(h("button",{type:"button",class:S.todayProj?"":"on","aria-pressed":S.todayProj?"false":"true",onclick:function(){S.todayProj=null;S.adding=null;renderMain();}},"Alle projecten"));
    V.chips.forEach(function(c){var on=S.todayProj===c.id;cw.appendChild(h("button",{type:"button",class:on?"on":"","aria-pressed":on?"true":"false",onclick:function(){S.todayProj=on?null:c.id;S.adding=null;renderMain();}},h("span",{class:"dot",style:"background:"+c.color}),c.name,h("small",null,String(c.n))));});
    col.appendChild(cw);
  }
  if(V.projects&&V.projects.length){
    var ps=h("nav",{class:"nav","aria-label":"Gevonden projecten"});
    V.projects.forEach(function(p){ps.appendChild(h("button",{type:"button",onclick:function(){searchInput.value="";S.q="";go("project-"+p.slug);}},h("span",{class:"ico"},h("span",{class:"dot",style:"background:"+projColor(p)})),h("span",{class:"lbl"},p.name)));});
    col.appendChild(ps);
  }
  if(board)renderBoard(col,V);else renderList(col,V);
  if(V.proj)col.appendChild(projectTools(V.proj)); /* TeDoen */
}
/* weekkalender boven Aankomend: dag aanklikken springt naar die dag, taak erop slepen verzet hem */
function jump(key){
  var el=document.querySelector('[data-key="'+key+'"]');if(!el)return;
  var calm=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({block:"start",inline:"start",behavior:calm?"auto":"smooth"});
}
function weekStrip(V){
  var td=today(),ws=V.week,d0=fromIso(ws),d6=fromIso(addDays(ws,6));
  var m=h("div",{class:"wk-m"},h("b",null,MONTHS[d0.getMonth()]),
    (d0.getFullYear()!==d6.getFullYear()?" "+d0.getFullYear():"")+(d0.getMonth()!==d6.getMonth()?" / "+MONTHS[d6.getMonth()]:"")+" "+d6.getFullYear());
  function toWeek(n){
    S.upWeek=n;S.upSel=null;renderMain();
    if(n===0){$("main").scrollTop=0;return;}
    var mon=addDays(addDays(td,-((new Date().getDay()+6)%7)),7*n);jump("due:"+(mon>td?mon:td));
  }
  var nav=h("div",{class:"wk-nav"},
    h("button",{type:"button","aria-label":"Vorige week",disabled:S.upWeek<=0,onclick:function(){toWeek(S.upWeek-1);}},"‹"),
    h("button",{type:"button",onclick:function(){toWeek(0);}},"Vandaag"),
    h("button",{type:"button","aria-label":"Volgende week",onclick:function(){toWeek(S.upWeek+1);}},"›"));
  var row=h("div",{class:"wk-days"});
  for(var i=0;i<7;i++)(function(d){
    var dd=fromIso(d),past=d<td,n=S.tasks.filter(function(t){return t.due===d;}).length;
    var b=h("button",{type:"button",class:"wk-d"+(past?" past":"")+(d===td?" today":"")+(S.upSel===d?" sel":""),
      "aria-label":DAYS[dd.getDay()]+" "+dd.getDate()+" "+MONTHS[dd.getMonth()]+", "+plural(n),
      onclick:function(){if(past){jump("late");return;}S.upSel=d;renderMain();jump("due:"+d);}},
      h("span",{class:"wk-l"},h("span",null,DAYS[dd.getDay()].slice(0,2)),h("span",{class:"wk-n"},String(dd.getDate()))),
      h("span",{class:"wk-c"+(n?"":" zero")},String(n)));
    if(!past){
      b.addEventListener("dragover",function(e){if(S.dragTask){e.preventDefault();b.classList.add("drop");}});
      b.addEventListener("dragleave",function(){b.classList.remove("drop");});
      b.addEventListener("drop",function(e){e.preventDefault();b.classList.remove("drop");var t=S.dragTask;S.dragTask=null;if(t)setDue(t,d);});
    }
    row.appendChild(b);
  })(addDays(ws,i));
  return h("div",{class:"week"},h("div",{class:"wk-top"},m,nav),row);
}
function render(){renderSide();renderMain();}
function setBoard(id,on){S.board[id]=on;ls("board",JSON.stringify(S.board));S.adding=null;render();}
function go(v){
  S.view=v;S.adding=null;$("side").classList.remove("open");
  if(v!=="zoeken"&&searchInput){searchInput.value="";S.q="";}
  try{history.replaceState(null,"","#"+v);}catch(e){try{location.hash=v;}catch(e2){}}
  ls("view",v);render();$("main").scrollTop=0;
}
function setTheme(t){
  S.theme=t;ls("theme",t);
  if(t==="auto")document.documentElement.removeAttribute("data-theme");else document.documentElement.setAttribute("data-theme",t);
}

/* ---------- chat met je taken ---------- */
var chatLog=[];
function chatTools(){
  function brief(t){var p=t.project&&projById(t.project);return{id:t.id,titel:t.title,datum:t.due,tijd:t.time,prioriteit:t.prio,project:p?p.name:"Inbox",labels:t.labels,herhaling:t.rep||undefined};}
  function findProject(name){var k=lkey(name||""),hit=null;if(!k)return null;pickProjects().forEach(function(p){if(!hit&&lkey(p.name).indexOf(k)>=0)hit=p;});return hit;}
  var fields={titel:{type:"string"},datum:{type:"string",description:"jjjj-mm-dd, of leeg om de datum weg te halen"},prioriteit:{type:"integer",minimum:1,maximum:4},project:{type:"string",description:"projectnaam"},labels:{type:"array",items:{type:"string"}},omschrijving:{type:"string"},herhaling:{type:"string",description:"bijv. elke maandag"}};
  function toV(i){var v={};if("titel" in i)v.title=i.titel;if("datum" in i)v.due=i.datum||null;if("prioriteit" in i)v.prio=i.prioriteit;if("labels" in i)v.labels=i.labels;if("omschrijving" in i)v.notes=i.omschrijving;if("herhaling" in i)v.rep=i.herhaling;
    if("project" in i){var p=findProject(i.project);if(i.project&&!p)throw new Error("Project niet gevonden: "+i.project);v.project=p?p.id:null;}return v;}
  return[
    {name:"zoek_taken",description:"Zoek open taken. Alle velden zijn optioneel; zonder velden krijg je alles (max 60).",inputSchema:{type:"object",properties:{tekst:{type:"string"},project:{type:"string"},label:{type:"string"},tot_datum:{type:"string",description:"jjjj-mm-dd; taken met datum t/m deze dag"}}},
      execute:function(i){i=i||{};var q=(i.tekst||"").toLowerCase(),p=i.project?findProject(i.project):null;
        return{vandaag:today(),taken:sortTasks(S.tasks.filter(function(t){return(!q||(t.title+" "+t.notes).toLowerCase().indexOf(q)>=0)&&(!i.project||(p&&t.project===p.id))&&(!i.label||hasLabel(t,i.label)||(isWaitLabel(i.label)&&isWaiting(t)))&&(!i.tot_datum||(t.due&&t.due<=i.tot_datum));})).slice(0,60).map(brief)};}},
    {name:"taak_toevoegen",description:"Voeg een taak toe.",inputSchema:{type:"object",properties:fields,required:["titel"]},
      execute:function(i){var v=toV(i);if(!v.title)throw new Error("titel ontbreekt");return addTask(v).then(function(t){return t?{ok:true,taak:brief(t)}:{ok:false};});}},
    {name:"taak_wijzigen",description:"Wijzig een bestaande taak. Geef het id uit zoek_taken en alleen de velden die moeten veranderen.",inputSchema:{type:"object",properties:Object.assign({id:{type:"string"}},fields),required:["id"]},
      execute:function(i){var t=taskById(i.id);if(!t)throw new Error("Taak niet gevonden");return saveTask(t,toV(i)).then(function(){return{ok:true,taak:brief(t)};});}},
    {name:"taak_afronden",description:"Rond een taak af. Een terugkerende taak schuift door naar de volgende keer.",inputSchema:{type:"object",properties:{id:{type:"string"}},required:["id"]},
      execute:function(i){var t=taskById(i.id);if(!t)throw new Error("Taak niet gevonden");complete(t);return{ok:true};}}
  ];
}
function renderChat(){
  var c=$("chat");c.textContent="";
  var msgs=h("div",{class:"msgs"});
  if(!chatLog.length)msgs.appendChild(h("div",{class:"m a"},"Vraag iets over je taken, of laat me iets toevoegen, verzetten of afronden. Bijvoorbeeld: wat staat er deze week?"));
  chatLog.forEach(function(m){msgs.appendChild(h("div",{class:"m "+(m.role==="user"?"u":"a")},m.content));});
  var inp=h("input",{type:"text",id:"chat-in",placeholder:"Bericht","aria-label":"Bericht",autocomplete:"off"}),busy=false;
  var form=h("form",{onsubmit:function(e){
    e.preventDefault();var q=inp.value.trim();if(!q||busy)return;
    busy=true;inp.value="";chatLog.push({role:"user",content:q});
    var live=h("div",{class:"m a"},"Even denken..");
    msgs.appendChild(h("div",{class:"m u"},q));msgs.appendChild(live);msgs.scrollTop=msgs.scrollHeight;
    var sys="Je bent de assistent in de takenapp TeDoen. Antwoord kort, in het Nederlands, zonder lange streepjes. Vandaag is "+today()+" ("+DAYS[new Date().getDay()]+"). Gebruik de tools om taken te zoeken en te wijzigen; verzin geen taken. Projecten: "+pickProjects().map(function(p){return p.name;}).join(", ")+".";
    var input=chatLog.map(function(m,i){return{role:m.role,content:i===0?sys+"\n\n"+m.content:m.content};});
    S.sample(input,{tools:chatTools(),cache:false,onText:function(x){live.textContent=x.text||"Even denken..";msgs.scrollTop=msgs.scrollHeight;}}).then(function(r){
      var txt=(r&&r.text)||"Klaar.";live.textContent=txt;chatLog.push({role:"assistant",content:txt});
    }).catch(function(err){
      chatLog.pop();live.textContent=err&&err.code==="rate_limited"?"Even te druk. Probeer het zo opnieuw.":err&&err.code==="not_granted"?"De chat is hier niet beschikbaar.":"Dat lukte niet"+(err&&err.message?": "+String(err.message).slice(0,140):".");
    }).then(function(){busy=false;inp.focus();});
  }},inp,h("button",{type:"submit",class:"btn"},"Stuur"));
  c.appendChild(h("header",null,"Chat met je taken",h("button",{type:"button","aria-label":"Sluiten",onclick:function(){c.classList.remove("open");}},"×")));
  c.appendChild(msgs);c.appendChild(form);
  setTimeout(function(){inp.focus();msgs.scrollTop=msgs.scrollHeight;},0);
}
$("dlg").addEventListener("close",function(){var d=$("dlg");if(d.open)return;d.textContent="";d.onclick=null;d.oncancel=null;});
$("fab").addEventListener("click",function(){var c=$("chat");if(c.classList.toggle("open"))renderChat();});

/* ---------- start ---------- */
(function(){
  var v=(location.hash||"").replace("#","")||ls("view")||"";
  if(/^[a-z0-9-]+$/.test(v)&&v!=="zoeken")S.view=v;
  try{S.collapsed=JSON.parse(ls("collapsed")||"{}")||{};}catch(e){S.collapsed={};}
  try{S.board=JSON.parse(ls("board")||"{}")||{};}catch(e){S.board={};}
  var th=ls("theme");setTheme(th==="light"||th==="dark"?th:"auto");
})();
window.addEventListener("hashchange",function(){var v=location.hash.replace("#","");if(v&&v!==S.view&&/^[a-z0-9-]+$/.test(v)){S.view=v;render();}});
document.addEventListener("keydown",function(e){
  if(e.key==="Escape")closePop();
  var tag=(e.target.tagName||"").toLowerCase(),typing=tag==="input"||tag==="textarea"||tag==="select";
  if(typing||e.metaKey||e.ctrlKey||e.altKey||$("dlg").open||!S.ready||S.loading||S.error)return;
  if(e.key==="q"){e.preventDefault();openAdd();}
  if(e.key==="/"){e.preventDefault();searchInput&&searchInput.focus();}
});
function drawIcon(){
  var c=document.createElement("canvas");c.width=c.height=256;var x=c.getContext("2d");
  x.fillStyle="#692fc2";x.beginPath();if(x.roundRect)x.roundRect(0,0,256,256,56);else x.rect(0,0,256,256);x.fill();
  x.strokeStyle="#fff";x.lineWidth=26;x.lineCap="round";x.lineJoin="round";x.beginPath();x.moveTo(72,132);x.lineTo(110,168);x.lineTo(186,88);x.stroke();
  return c.toDataURL("image/png");
}
render();
Store.init().then(function(ok){
  S.ready=ok;
  if(ok)load();else{S.loading=false;render();}
}).catch(function(){S.loading=false;render();});
if(window.claude&&window.claude.use){
  window.claude.use("sample").then(function(s){if(s){S.sample=s;$("fab").style.display="grid";}}).catch(function(){});
  window.claude.use("desktop").then(function(d){
    if(!d)return;S.desktop=d;
    if(d.app&&d.app.dock)d.app.dock.setIcon(drawIcon()).catch(function(){});
    if(d.install)d.install.state().then(function(st){S.canInstall=st==="available";if(S.canInstall)renderSide();}).catch(function(){});
  }).catch(function(){});
}

/* ================= TeDoen: toevoegingen bij het artifact ================= */
/* Bij het openen staat eerst de bewaarde stand in beeld; zodra de verse stand uit Notion binnen is, stil verversen. */
Store.onRemote(function(){if(quiet())load(true);else S.stale=true;});
setInterval(function(){if(S.stale&&quiet()){S.stale=false;load(true);}},3000);
/* Op de telefoon ligt de zijbalk over de lijst heen: een tik ernaast sluit hem. */
$("main").addEventListener("click",function(e){var s=$("side");if(s.classList.contains("open")&&!e.target.closest(".menu"))s.classList.remove("open");},true);

function statusLine(){
  var st=Store.status(),at=st.at?new Date(st.at):null,hm=at?pad(at.getHours())+":"+pad(at.getMinutes()):"";
  if(!st.connected)return"Niet verbonden met Notion";
  if(st.offline)return"Offline"+(at?", stand van "+(iso(at)===today()?"":shortDate(iso(at))+" ")+hm:"");
  return at?"Notion, bijgewerkt "+hm:"Notion";
}

/* ---------- taak en project verwijderen, project aanmaken ---------- */
function removeTask(t){
  var group=[t].concat(descendantsOf(t));
  S.tasks=S.tasks.filter(function(x){return group.indexOf(x)<0;});render();
  Store.deleteTask(t.id).then(function(ids){
    var n=group.length-1;
    toast(n?"Taak en "+n+(n===1?" subtaak":" subtaken")+" verwijderd":"Taak verwijderd","Ongedaan maken",function(){
      Store.restore(ids).then(function(){load();}).catch(fail);
    });
  }).catch(function(e){fail(e);load();});
}
function descendantsOf(t){var out=[],q=[t];while(q.length){kidsOf(q.shift()).forEach(function(k){if(out.indexOf(k)<0){out.push(k);q.push(k);}});}return out;}
function removeProject(p){
  toast("Project "+p.name+" verwijderen..",null,null,true);
  function back(ids){return function(){
    Store.restore(ids).then(function(){return load();}).then(function(){var q=projById(p.id);if(q)go("project-"+q.slug);}).catch(fail);
  };}
  Store.deleteProject(p.id).then(function(ids){
    go("vandaag");
    return load().then(function(){toast("Project "+p.name+" verwijderd","Ongedaan maken",back(ids));});
  }).catch(function(e){
    var done=e&&e.done&&e.done.length?e.done:null;
    load().then(function(){
      if(done)toast("Verwijderen lukte maar half. "+Store.errText(e),"Zet terug",back(done),true);
      else fail(e);
    });
  });
}
function askDeleteProject(p){
  var n=S.tasks.filter(function(t){return t.project===p.id;}).length,dlg=$("dlg");
  $("side").classList.remove("open");dlg.className="";dlg.textContent="";
  var no=h("button",{type:"button",class:"btn ghost",onclick:function(){dlg.close();}},"Annuleren");
  dlg.appendChild(h("div",{class:"addbox set"},
    h("b",null,"Project "+p.name+" verwijderen?"),
    h("p",{class:"sub"},(n?(n===1?"De open taak in dit project gaat mee. ":"De "+n+" open taken in dit project gaan mee. "):"")+"Alles komt in de prullenbak van Notion en is daar terug te zetten."),
    h("div",{class:"foot2"},no,h("button",{type:"button",class:"btn danger",onclick:function(){dlg.close();removeProject(p);}},"Verwijderen"))));
  dlg.onclick=function(e){if(e.target===dlg)dlg.close();};
  dlg.showModal();no.focus();
}
function projectTools(p){
  if(isMap(p))return h("span");
  return h("div",{class:"ptools"},h("button",{type:"button",class:"linkish",onclick:function(){askDeleteProject(p);}},"Project verwijderen"));
}
function newProject(){
  $("side").classList.remove("open");var dlg=$("dlg"),busy=false;dlg.className="";dlg.textContent="";
  var maps=S.projects.filter(isMap),cur=S.view.indexOf("project-")===0?S.projects.filter(function(p){return"project-"+p.slug===S.view;})[0]:null;
  var name=h("input",{type:"text",id:"np-name",placeholder:"Naam van het project",autocomplete:"off"});
  var parent=h("select",{id:"np-parent"},maps.map(function(p){return h("option",{value:p.id},p.name);}),h("option",{value:""},"Geen map"));
  parent.value=cur?(isMap(cur)?cur.id:(cur.parent&&isMap(projById(cur.parent)||{id:""})?cur.parent:"")):(maps[0]?maps[0].id:"");
  var err=h("div",{class:"hint err"}),save=h("button",{type:"button",class:"btn"},"Project aanmaken");
  function submit(){
    var v=name.value.replace(/\s+/g," ").trim();if(busy)return;if(!v){name.focus();return;}
    if(S.projects.some(function(p){return p.slug===slug(v);})){err.textContent="Er is al een project of map met die naam.";return;}
    busy=true;save.disabled=true;err.textContent="";
    Store.addProject(v,parent.value||null).then(function(id){
      dlg.close();
      return load().then(function(){var p=projById(id)||S.projects.filter(function(x){return x.name===v;}).pop();if(p)go("project-"+p.slug);toast("Project "+v+" aangemaakt");});
    }).catch(function(e){
      busy=false;save.disabled=false;
      err.textContent=(Store.ambiguous(e)?"Onzeker of het project is aangemaakt. Sluit dit venster en ververs voor je het opnieuw probeert. ":"")+Store.errText(e);
    });
  }
  save.addEventListener("click",submit);
  name.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();submit();}});
  dlg.appendChild(h("div",{class:"addbox set"},
    h("b",null,"Nieuw project"),
    h("div",{class:"fld"},h("label",{for:"np-name"},"Naam"),name),
    h("div",{class:"fld"},h("label",{for:"np-parent"},"Map"),parent),
    err,
    h("div",{class:"foot2"},h("button",{type:"button",class:"btn ghost",onclick:function(){dlg.close();}},"Annuleren"),save)));
  dlg.onclick=function(e){if(e.target===dlg&&!busy&&!name.value.trim())dlg.close();};
  dlg.showModal();name.focus();
}

/* ---------- verbinding met Notion ---------- */
function openSettings(){
  $("side").classList.remove("open");var dlg=$("dlg");dlg.className="";dlg.textContent="";
  var box=h("div",{class:"addbox set"}),err=h("div",{class:"hint err"});
  function draw(){
    box.textContent="";err.textContent="";
    var st=Store.status();
    box.appendChild(h("b",null,"Notion"));
    if(!st.connected){
      var key=h("input",{type:"password",id:"set-key",placeholder:"Sleutel uit Notion (begint met ntn_)",autocomplete:"off",autocapitalize:"off",spellcheck:"false"});
      var go2=h("button",{type:"button",class:"btn"},"Verbind");
      var connect=function(){
        var v=key.value.trim();if(!v){key.focus();return;}
        go2.disabled=true;err.textContent="";
        Store.connect(v).then(function(){S.ready=true;toast("Verbonden met Notion");dlg.close();load();})
          .catch(function(e){go2.disabled=false;err.textContent=e&&e.code==="unauthorized"?"Notion accepteert deze sleutel niet. Kopieer hem opnieuw uit Notion.":Store.errText(e);});
      };
      go2.addEventListener("click",connect);
      key.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();connect();}});
      box.appendChild(h("p",{class:"sub"},"TeDoen leest en schrijft je taken in Notion, in dezelfde databases als het artifact in Claude. Daarvoor heeft dit apparaat een keer een sleutel nodig."));
      box.appendChild(h("ol",{class:"steps"},
        h("li",null,"Ga naar ",h("a",{href:"https://www.notion.so/profile/integrations",target:"_blank",rel:"noopener"},"notion.so/profile/integrations")," en maak een nieuwe interne integratie met de naam TeDoen."),
        h("li",null,"Zet bij de mogelijkheden (capabilities) aan: inhoud lezen, bijwerken en invoegen, en opmerkingen lezen en invoegen."),
        h("li",null,"Open in Notion de database met je taken, kies rechtsboven de drie puntjes, dan Verbindingen, en voeg TeDoen toe. Doe hetzelfde bij de database met je projecten."),
        h("li",null,"Kopieer het geheim (secret) van de integratie en plak het hieronder.")));
      box.appendChild(h("div",{class:"fld"},h("label",{for:"set-key"},"Sleutel"),h("div",{class:"two"},key,go2)));
      box.appendChild(h("p",{class:"sub"},"De sleutel blijft op dit apparaat staan en gaat alleen mee met verzoeken aan Notion. Wie de sleutel heeft, kan bij deze twee databases; deel hem met niemand."));
    }else{
      var tok=Store.token(),shown=false,keyEl=h("code",{class:"key"},"••••••••••••••••••••••••");
      box.appendChild(h("p",{class:"sub"},statusLine()+". App en artifact tonen dezelfde taken; wat je scan in Notion zet, verschijnt hier vanzelf."));
      box.appendChild(h("div",{class:"fld"},h("span",{class:"lb"},"Sleutel, om je andere apparaat te verbinden. Deel hem met niemand."),h("div",{class:"two"},keyEl,
        h("button",{type:"button",class:"btn ghost",onclick:function(){shown=!shown;keyEl.textContent=shown?tok:"••••••••••••••••••••••••";}},"Toon"),
        h("button",{type:"button",class:"btn ghost",onclick:function(){navigator.clipboard.writeText(tok).then(function(){toast("Sleutel gekopieerd");},function(){shown=true;keyEl.textContent=tok;});}},"Kopieer"))));
      box.appendChild(h("div",null,
        h("button",{type:"button",class:"btn ghost",onclick:function(){dlg.close();load();}},"Nu verversen")," ",
        h("button",{type:"button",class:"btn ghost",onclick:function(){Store.disconnect();S.ready=false;S.tasks=[];S.projects=[];S.error=null;render();toast("Verbinding verbroken op dit apparaat");draw();}},"Verbreek op dit apparaat")));
    }
    box.appendChild(err);
    /* TeDoen: de taken uit de vroegere eigen opslag van de app blijven als bestand te bewaren */
    var old=h("div");box.appendChild(old);
    oldBackup().then(function(ents){
      if(!ents.length)return;
      old.appendChild(h("b",{style:"display:block;margin-top:14px"},"Oude app-opslag"));
      old.appendChild(h("p",{class:"sub",style:"margin:4px 0 8px"},"Voor de overstap op Notion stonden er "+ents.length+" items in de eigen opslag van de app. Die gebruikt de app niet meer; je kunt ze als bestand bewaren."));
      old.appendChild(h("button",{type:"button",class:"btn ghost",onclick:function(){
        var a=h("a",{href:URL.createObjectURL(new Blob([JSON.stringify({app:"tedoen",version:1,exportedAt:new Date().toISOString(),entities:ents},null,2)],{type:"application/json"})),download:"tedoen-oude-opslag-"+today()+".json"});
        a.click();URL.revokeObjectURL(a.href);
      }},"Download reservekopie"));
    }).catch(function(){});
    box.appendChild(h("div",{class:"foot2"},h("button",{type:"button",class:"btn"+(st.connected?"":" ghost"),onclick:function(){dlg.close();}},"Sluiten")));
  }
  draw();
  dlg.appendChild(box);
  dlg.onclick=function(e){if(e.target===dlg&&!box.querySelector("#set-key"))dlg.close();};
  dlg.showModal();
}
