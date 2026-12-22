/* Hulpfuncties, herhaling en snel typen. Overgenomen uit het artifact; alleen de export onderaan is nieuw. */
/* ================= helpers ================= */
var DAYS=["zondag","maandag","dinsdag","woensdag","donderdag","vrijdag","zaterdag"];
var MONTHS=["januari","februari","maart","april","mei","juni","juli","augustus","september","oktober","november","december"];
var MON=["jan","feb","mrt","apr","mei","jun","jul","aug","sep","okt","nov","dec"];
var WAIT="Wachten op",BUSY="Bezig";
function $(id){return document.getElementById(id);}
function h(tag,attrs){
  var el=document.createElement(tag),i,k;
  if(attrs)for(k in attrs){
    if(attrs[k]==null||attrs[k]===false)continue;
    if(k==="class")el.className=attrs[k];
    else if(k==="html")el.innerHTML=attrs[k];            /* alleen vaste iconen uit ICO */
    else if(k==="value")el.value=attrs[k];
    else if(k.slice(0,2)==="on")el.addEventListener(k.slice(2),attrs[k]);
    else el.setAttribute(k,attrs[k]===true?"":attrs[k]);
  }
  for(i=2;i<arguments.length;i++){
    var c=arguments[i];
    if(c==null||c===false)continue;
    if(Array.isArray(c))c.forEach(function(x){if(x)el.appendChild(x.nodeType?x:document.createTextNode(String(x)));});
    else el.appendChild(c.nodeType?c:document.createTextNode(String(c)));
  }
  return el;
}
function pad(n){return n<10?"0"+n:""+n;}
function iso(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());}
function fromIso(s){var p=s.split("-");return new Date(+p[0],+p[1]-1,+p[2]);}
function addDays(s,n){var d=fromIso(s);d.setDate(d.getDate()+n);return iso(d);}
function today(){return iso(new Date());}
function nextWeekday(idx,incl){var d=new Date();var add=(idx-d.getDay()+7)%7;if(!add&&!incl)add=7;d.setDate(d.getDate()+add);return iso(d);}
function nextMonday(){return nextWeekday(1,false);}
function shortDate(s){var d=fromIso(s);return d.getDate()+" "+MON[d.getMonth()]+(d.getFullYear()!==new Date().getFullYear()?" "+d.getFullYear():"");}
function dayDiff(s){return Math.round((fromIso(s)-fromIso(today()))/864e5);}
function dueInfo(s){
  var n=dayDiff(s);
  if(n<0)return{cls:"late",txt:shortDate(s)};
  if(n===0)return{cls:"today",txt:"Vandaag"};
  if(n===1)return{cls:"tomorrow",txt:"Morgen"};
  if(n<7)return{cls:"week",txt:DAYS[fromIso(s).getDay()]};
  return{cls:"",txt:shortDate(s)};
}
function slug(s){return String(s).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");}
function lkey(x){return slug(x).replace(/-/g,"");}
function isWaitLabel(x){var k=lkey(x);return k==="wachtenop"||k==="waitingfor"||k==="wachten";}
function isBusyLabel(x){return lkey(x)==="bezig";}
function isDeadlineLabel(x){var k=lkey(x);return k==="deadline"||k==="mijlpaal"||k==="mijlpalen"||k==="milestone";}

/* ================= herhaling ================= */
var Repeat=(function(){
  function parse(s){
    s=String(s||"").toLowerCase().trim().replace(/\s+/g," ");
    if(!s)return null;
    var time=null,m=s.match(/\s+om\s+(\d{1,2})[:.](\d{2})$/);
    if(m){time=pad(+m[1])+":"+m[2];s=s.slice(0,m.index);}
    s=s.replace(/^iedere?\s/,"elke ").replace(/^elk\s/,"elke ");
    /* TeDoen: zinnen uit Todoist die in Notion staan, zoals "elke volgende ma" */
    s=s.replace(/^elke volgende? /,"elke ").replace(/^elke (\de )?(maa|din|woe|don|vri|zat|zon|ma|di|wo|do|vr|za|zo)$/,function(x,nth,d){
      for(var i=0;i<DAYS.length;i++)if(DAYS[i].indexOf(d)===0)return"elke "+(nth||"")+DAYS[i];return x;});
    var r=null,wd;
    if(s==="dagelijks"||s==="elke dag")r={k:"d",n:1};
    else if(s==="elke werkdag")r={k:"wd"};
    else if(s==="wekelijks"||s==="elke week")r={k:"d",n:7};
    else if(s==="maandelijks"||s==="elke maand")r={k:"m",n:1};
    else if(s==="jaarlijks"||s==="elke jaar")r={k:"m",n:12};
    else if((m=s.match(/^elke (\d+) (dag|dagen)$/)))r={k:"d",n:+m[1]};
    else if((m=s.match(/^elke (\d+) (week|weken)$/)))r={k:"d",n:7*+m[1]};
    else if((m=s.match(/^elke (\d+) (maand|maanden)$/)))r={k:"m",n:+m[1]};
    else if((m=s.match(/^elke (\d+) jaar$/)))r={k:"m",n:12*+m[1]};
    else if((m=s.match(/^elke (\w+)$/))&&(wd=DAYS.indexOf(m[1]))>=0)r={k:"w",wd:wd};
    else if((m=s.match(/^elke (\d{1,2})e$/))&&+m[1]>=1&&+m[1]<=31)r={k:"md",day:+m[1]};
    else if((m=s.match(/^elke (\d)e (\w+)$/))&&(wd=DAYS.indexOf(m[2]))>=0&&+m[1]>=1&&+m[1]<=5)r={k:"nw",nth:+m[1],wd:wd};
    else if(s==="laatste dag"||s==="elke laatste dag"||s==="elke laatste dag van de maand")r={k:"last"};
    if(r)r.time=time;
    return r;
  }
  function dim(y,m){return new Date(y,m+1,0).getDate();}
  function nthWd(y,m,nth,wd){var d=new Date(y,m,1);var off=(wd-d.getDay()+7)%7;var day=1+off+(nth-1)*7;return day<=dim(y,m)?new Date(y,m,day):null;}
  /* eerste datum na `after` (of op `after` als incl) */
  function after(r,base,afterStr,incl){
    var a=fromIso(afterStr),d,b,n,i;
    function ok(x){var s=iso(x);return incl?s>=afterStr:s>afterStr;}
    if(r.k==="d"){d=fromIso(base);n=0;while(!ok(d)&&n++<5000)d.setDate(d.getDate()+r.n);return iso(d);}
    if(r.k==="wd"){d=new Date(a);if(!incl)d.setDate(d.getDate()+1);while(d.getDay()===0||d.getDay()===6)d.setDate(d.getDate()+1);return iso(d);}
    if(r.k==="w"){d=new Date(a);if(!incl)d.setDate(d.getDate()+1);while(d.getDay()!==r.wd)d.setDate(d.getDate()+1);return iso(d);}
    if(r.k==="m"){b=fromIso(base);for(i=0;i<1200;i++){d=new Date(b.getFullYear(),b.getMonth()+i*r.n,1);d.setDate(Math.min(b.getDate(),dim(d.getFullYear(),d.getMonth())));if(ok(d))return iso(d);}return null;}
    for(i=0;i<60;i++){
      var y=a.getFullYear(),mo=a.getMonth()+i;
      if(r.k==="md")d=new Date(y,mo,Math.min(r.day,dim(new Date(y,mo,1).getFullYear(),new Date(y,mo,1).getMonth())));
      else if(r.k==="last")d=new Date(y,mo+1,0);
      else d=nthWd(new Date(y,mo,1).getFullYear(),new Date(y,mo,1).getMonth(),r.nth,r.wd);
      if(d&&ok(d))return iso(d);
    }
    return null;
  }
  return{
    parse:parse,
    valid:function(s){return!s||!!parse(s);},
    /* volgende keer na afvinken: na de huidige datum en na vandaag */
    next:function(due,rep){
      var r=parse(rep);if(!r)return null;
      var base=due||today(),from=base>today()?base:today();
      var d=after(r,base,from,false);
      return d?{due:d,time:r.time}:null;
    },
    /* eerste keer bij instellen: vandaag of de eerstvolgende passende dag */
    first:function(rep){var r=parse(rep);if(!r)return null;var d=after(r,today(),today(),true);return d?{due:d,time:r.time}:null;},
    examples:"elke dag, elke werkdag, elke week, elke 2 weken, elke maandag, elke maand, elke 1e, elke 1e zaterdag, elke 3 maanden, laatste dag, elk jaar"
  };
})();

/* ================= snel typen ================= */
/* ctx: {labels:[], projects:[{id,name,folder}], baseline:""}. Geeft gevonden velden, de schone titel en de gekleurde stukken terug. */
function parseQuick(text,ctx){
  ctx=ctx||{};
  var out={title:"",found:[],spans:[],labels:[]},used=[],base=(ctx.baseline||"").toLowerCase();
  function free(a,b){for(var i=0;i<used.length;i++)if(a<used[i][1]&&b>used[i][0])return false;return true;}
  function take(m,off,cls,label){
    var a=m.index+off,b=m.index+m[0].length,word=text.slice(a,b);
    if(!free(a,b))return false;
    if(base&&base.indexOf(word.toLowerCase())>=0)return false;
    used.push([a,b]);out.spans.push([a,b,cls]);if(label)out.found.push(label);return true;
  }
  function each(re,fn){var m;re.lastIndex=0;while((m=re.exec(text))){fn(m,m[1]?m[1].length:0);if(m.index===re.lastIndex)re.lastIndex++;}}
  var wd="maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag";
  /* @wachten op Naam */
  each(/(^|\s)@wachten\s+op\s+(\S+)/gi,function(m,o){if(take(m,o,"l","Wachten op "+m[2])){out.waitName=m[2];out.labels.push(WAIT);}});
  /* @wachten op aan het eind, zonder naam: het woord op hoort bij het label en mag niet in de titel blijven staan */
  each(/(^|\s)@wachten\s+op(?=\s*$)/gi,function(m,o){if(take(m,o,"l",WAIT)&&out.labels.indexOf(WAIT)<0)out.labels.push(WAIT);});
  each(/(^|\s)@([^\s@#]+)/g,function(m,o){
    var raw=m[2].replace(/_/g," "),k=lkey(raw),name=null;
    if(/^(wach|wait)/.test(k)||isWaitLabel(raw))name=WAIT;
    else{(ctx.labels||[]).forEach(function(l){if(lkey(l)===k)name=l;});if(!name)name=raw.charAt(0).toUpperCase()+raw.slice(1);}
    if(take(m,o,"l",name)&&!out.labels.some(function(x){return lkey(x)===lkey(name);}))out.labels.push(name);
  });
  each(/(^|\s)#([^\s#@]+)/g,function(m,o){
    var q=lkey(m[2]),hit=null;
    (ctx.projects||[]).forEach(function(p){if(!hit&&lkey(p.name).indexOf(q)===0)hit=p;});
    if(hit&&take(m,o,"j","#"+hit.name))out.project=hit.id;
  });
  each(new RegExp("(^|\\s)((?:elke?|iedere?)\\s+(?:\\d+\\s+)?(?:dag|dagen|werkdag|week|weken|maand|maanden|jaar|"+wd+"|\\d{1,2}e(?:\\s+(?:"+wd+"))?|laatste\\s+dag)|dagelijks|wekelijks|maandelijks|jaarlijks)(\\s+om\\s+\\d{1,2}[:.]\\d{2})?(?=\\s|$)","gi"),function(m,o){
    var s=m[0].trim().toLowerCase().replace(/\s+/g," ");
    if(out.rep||!Repeat.parse(s))return;
    if(take(m,o,"d",s)){out.rep=s;var f=Repeat.first(s);if(f){out.repDue=f.due;if(f.time)out.time=f.time;}}
  });
  function setDue(m,o,d,label){if(out.due===undefined&&d&&take(m,o,"d",label||shortDate(d)))out.due=d;}
  each(/(^|\s)(vandaag|morgen|overmorgen)(?=\s|$)/gi,function(m,o){var w=m[2].toLowerCase();setDue(m,o,addDays(today(),w==="vandaag"?0:w==="morgen"?1:2),w);});
  each(/(^|\s)volgende\s+week(?=\s|$)/gi,function(m,o){setDue(m,o,nextMonday(),"volgende week");});
  each(new RegExp("(^|\\s)(?:volgende\\s+)?("+wd+")(?=\\s|$)","gi"),function(m,o){var i=DAYS.indexOf(m[2].toLowerCase());var d=nextWeekday(i,false);setDue(m,o,d,m[2].toLowerCase()+" "+shortDate(d));});
  each(/(^|\s)(\d{1,2})\s+(januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december|jan|feb|mrt|apr|jun|jul|aug|sep|sept|okt|nov|dec)(?:\s+(\d{4}))?(?=\s|$)/gi,function(m,o){
    var mn=m[3].toLowerCase().slice(0,3),mi=["jan","feb","mrt","apr","mei","jun","jul","aug","sep","okt","nov","dec"].indexOf(mn==="maa"?"mrt":mn);
    if(mi<0||+m[2]<1||+m[2]>31)return;
    var y=m[4]?+m[4]:new Date().getFullYear(),d=y+"-"+pad(mi+1)+"-"+pad(+m[2]);
    if(!m[4]&&d<today())d=(y+1)+d.slice(4);
    setDue(m,o,d);
  });
  each(/(^|\s)(\d{1,2})-(\d{1,2})(?:-(\d{4}))?(?=\s|$)/g,function(m,o){
    if(+m[2]<1||+m[2]>31||+m[3]<1||+m[3]>12)return;
    var y=m[4]?+m[4]:new Date().getFullYear(),d=y+"-"+pad(+m[3])+"-"+pad(+m[2]);
    if(!m[4]&&d<today())d=(y+1)+d.slice(4);
    setDue(m,o,d);
  });
  each(/(^|\s)om\s+(\d{1,2})[:.](\d{2})(?=\s|$)/gi,function(m,o){if(+m[2]<24&&+m[3]<60&&take(m,o,"d",pad(+m[2])+":"+m[3]))out.time=pad(+m[2])+":"+m[3];});
  each(/(^|\s)p([1-4])(?=\s|$)/gi,function(m,o){if(out.prio===undefined&&take(m,o,"p","P"+m[2]))out.prio=+m[2];});
  if(out.due===undefined&&out.repDue)out.due=out.repDue;
  /* titel zonder de herkende stukken */
  used.sort(function(a,b){return a[0]-b[0];});
  var t="",pos=0;used.forEach(function(u){t+=text.slice(pos,u[0])+" ";pos=u[1];});t+=text.slice(pos);
  t=t.replace(/\s+/g," ").trim();
  if(out.waitName){var nm=out.waitName.charAt(0).toUpperCase()+out.waitName.slice(1);t="Wachten op "+nm+(t?": "+t:"");}
  out.title=t;
  out.spans.sort(function(a,b){return a[0]-b[0];});
  return out;
}

export {DAYS, MONTHS, MON, WAIT, BUSY, $, h, pad, iso, fromIso, addDays, today, nextWeekday, nextMonday, shortDate, dayDiff, dueInfo, slug, lkey, isWaitLabel, isBusyLabel, isDeadlineLabel, Repeat, parseQuick};
