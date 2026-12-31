'use strict';
// phones with an old Android WebView
if(![].at)Object.defineProperty(Array.prototype,'at',{configurable:true,writable:true,value:function(i){return this[i<0?this.length+i:i]}});
const APPN=(window.CFG&&CFG.name)||'UR-Cash-Book',APPF=APPN.replace(/ /g,'-');
const N=window.Native||null, $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
const CAT={used:{l:'Used',c:'#1fae4b'},bill:{l:'Bill',c:'#c98500'},charity:{l:'Charity',c:'#9085e9'},debt:{l:'Debt given',c:'#d55181'},cash:{l:'Cash withdrawn',c:'#3987e5'},
 salary:{l:'Salary',c:'#1fae4b'},back:{l:'Debt back',c:'#3987e5'},other:{l:'Other',c:'#c98500'},opening:{l:'Opening balance',c:'#7a8f82'},adjust:{l:'Adjustment',c:'#7a8f82'}};
const OUTC=['debt','used','bill','charity','cash'], INC=['salary','back','other'];
let DB, S={tab:'home',per:1,ym:null,day:null,dt:0,who:null,find:''};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const p2=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const today=()=>iso(new Date()), nowYm=()=>today().slice(0,7);
const money=n=>'Rs '+(Math.round(n*100)/100).toLocaleString('en-US',{maximumFractionDigits:2});
const short=n=>{const a=Math.abs(n);return a>=1e6?(n/1e6).toFixed(1).replace('.0','')+'M':a>=1000?(n/1000).toFixed(a<10000?1:0).replace('.0','')+'k':String(Math.round(n))};
const ymAdd=(ym,k)=>{const[y,m]=ym.split('-').map(Number);const t=y*12+m-1+k;return Math.floor(t/12)+'-'+p2(t%12+1)};
const ymName=ym=>MON[+ym.slice(5,7)-1]+' '+ym.slice(0,4);
const fd=d=>!d?'Date unknown':d.length===7?'Date unknown, '+ymName(d):d.slice(8)+'/'+d.slice(5,7)+'/'+d.slice(0,4);
const uid=p=>p+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36);
const sum=(a,f)=>a.reduce((t,x)=>t+f(x),0), sgn=e=>e.type==='in'?e.amount:-e.amount;
const paid=d=>sum(d.pays,p=>p.amount), left=d=>Math.max(0,Math.round((d.amount-paid(d))*100)/100);

/* ---------- storage (phone memory) ---------- */
function blank(){return{app:'UR-Cash-Book',v:1,profile:{name:'',phone:'',email:'',pic:''},entries:[],debts:[]}}
function valid(o){return o&&o.app==='UR-Cash-Book'&&Array.isArray(o.entries)&&Array.isArray(o.debts)&&o.entries.every(e=>e&&/^\d{4}-\d\d(-\d\d)?$/.test(e.date)&&isFinite(e.amount)&&(e.type==='in'||e.type==='out'))&&o.debts.every(d=>d&&isFinite(d.amount)&&d.date)}
function clean(o){ // never trust a file: rebuild every record from known fields
  const s=x=>String(x??'').slice(0,300),c={...blank()};
  const pf=o.profile||{};c.profile={name:s(pf.name),phone:s(pf.phone),email:s(pf.email),pic:/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(pf.pic||'')?pf.pic:''};
  c.entries=o.entries.map(e=>{const r={id:s(e.id)||uid('e'),date:e.date,name:s(e.name),amount:Math.abs(+e.amount),type:e.type,cat:CAT[e.cat]?e.cat:(e.type==='in'?'other':'used'),acct:e.acct==='cash'?'cash':'bank'};for(const k of['person','note','src','debtId'])if(e[k])r[k]=s(e[k]);return r});
  c.debts=o.debts.map(d=>({id:s(d.id)||uid('d'),person:s(d.person)||'Unknown',note:s(d.note),amount:Math.abs(+d.amount),date:s(d.date),pays:(Array.isArray(d.pays)?d.pays:[]).filter(p=>p&&isFinite(p.amount)).map(p=>({date:s(p.date),amount:Math.abs(+p.amount),...(p.entryId?{entryId:s(p.entryId)}:{})}))}));
  if(o.mig)c.mig=1;return migrate(c)}
// v1.1: old sheets have ATM cash whose spending was never written. Close each month up to Nov 2026 so cash starts from the Dec sheet (saved 2,950).
function migrate(c){if(!c.mig){c.mig=1;if(c.entries.some(e=>e.id==='s0317')&&!c.entries.some(e=>e.id.startsWith('cashfix'))){
  for(const m of[...new Set(c.entries.map(e=>e.date.slice(0,7)))].filter(m=>m<='2026-11').sort()){const r=cashBal(c.entries.filter(e=>e.date.slice(0,7)===m));if(r)c.entries.push({id:'cashfix-'+m,date:m,name:'Old cash not written',amount:Math.abs(r),type:r>0?'out':'in',cat:'adjust',acct:'cash'})}}}return c}
function cashBal(E){return Math.round(sum(E,e=>e.acct==='cash'?sgn(e):e.cat==='cash'?e.amount:0)*100)/100}
function load(){let t=null;try{t=N?N.load():localStorage.getItem('urcb')}catch(e){}
  if(t){try{const o=JSON.parse(t);if(valid(o))return clean(o)}catch(e){}}
  return clean(window.SEED||blank())}
function save(){const t=JSON.stringify(DB);let ok=true;try{if(N)ok=N.save(t);else localStorage.setItem('urcb',t)}catch(e){ok=false}
  if(!ok)toast('Could not save. Your phone storage may be full.');return ok}
function b64(u8){let s='';for(let i=0;i<u8.length;i+=32768)s+=String.fromCharCode.apply(null,u8.subarray(i,i+32768));return btoa(s)}
function saveFile(name,mime,u8){if(N)N.saveFile(name,mime,b64(u8));else{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([u8],{type:mime}));a.download=name;a.click();toast('Saved '+name)}}
window.nativeSaved=(ok,msg)=>toast(msg||(ok?'File saved':'File was not saved'));
addEventListener('message',e=>{if(e.source===window&&e.data&&e.data.hisabSaved)nativeSaved(e.data.ok,e.data.msg)});
window.nativeBackup=()=>{if(S.tab==='db')render()};

/* ---------- sums ---------- */
function stats(from,to){const E=DB.entries.filter(e=>{const m=e.date.slice(0,7);return m>=from&&m<=to&&e.cat!=='opening'&&e.cat!=='adjust'});
  const g=(f)=>sum(E.filter(f),e=>e.amount), b=e=>e.acct==='bank', c=e=>e.acct==='cash';
  const r={n:E.length,used:g(e=>b(e)&&e.cat==='used'),bill:g(e=>b(e)&&e.cat==='bill'),charity:g(e=>b(e)&&e.cat==='charity'),wd:g(e=>e.cat==='cash'),
   given:g(e=>e.cat==='debt'),back:g(e=>e.cat==='back'),income:g(e=>e.type==='in'&&e.cat!=='back'),
   cashIn:g(e=>e.cat==='cash')+g(e=>c(e)&&e.type==='in'),cashOut:g(e=>c(e)&&e.type==='out')};
  r.digSaved=g(e=>b(e)&&e.type==='in')-g(e=>b(e)&&e.type==='out');r.cashSaved=cashBal(DB.entries.filter(e=>{const m=e.date.slice(0,7);return m>=from&&m<=to}));
  r.cash=Math.max(r.wd,g(e=>c(e)&&e.type==='out'&&e.cat!=='debt')); // withdrawn cash counts once
  r.expense=r.used+r.bill+r.charity+r.cash;return r}
const balance=ym=>sum(DB.entries.filter(e=>e.acct==='bank'&&(!ym||e.date.slice(0,7)<=ym)),sgn);
const range=()=>[ymAdd(nowYm(),1-S.per),nowYm()];

/* ---------- pieces ---------- */
function donut(parts,mid,o={}){const tot=o.total||sum(parts,p=>p.v),R=50,C=2*Math.PI*R;let a=0;
  const P=parts.filter(p=>p.v>0),gap=P.length>1?2.5:0;
  const seg=tot?P.map(p=>{const L=p.v/tot*C,h=`<circle cx="66" cy="66" r="${R}" fill="none" stroke="${p.c}" stroke-width="17" stroke-dasharray="${Math.max(1,L-gap)} ${C}" stroke-dashoffset="${-a}" transform="rotate(-90 66 66)"/>`;a+=L;return h}).join(''):'';
  return `<div class="dn"><svg viewBox="0 0 132 132" role="img" aria-label="${esc(mid)} ${money(tot)}"><circle cx="66" cy="66" r="${R}" fill="none" stroke="#153022" stroke-width="17"/>${seg}<text x="66" y="65" text-anchor="middle" fill="#eefaf1" font-size="19" font-weight="800">${short(o.midv??tot)}</text><text x="66" y="81" text-anchor="middle" fill="#9dbba7" font-size="11">${esc(mid)}</text></svg>
  <ul>${parts.map(p=>`<li><i style="background:${p.c}"></i><span>${esc(p.l)} <span class="mut sm">${tot?Math.round(p.v/tot*100):0}%</span></span><b class="num">${Math.round(p.v).toLocaleString('en-US')}</b></li>`).join('')}</ul></div>`}
function bars(){ // money in and out per month, or per year for 5 years
  const[f,t]=range(),G=[];
  if(S.per===60){for(let y=+f.slice(0,4);y<=+t.slice(0,4);y++)G.push([String(y),y+'-01',y+'-12'])}
  else for(let m=f;m<=t;m=ymAdd(m,1))G.push([MON[+m.slice(5)-1].slice(0,S.per>6?1:3),m,m]);
  const D=G.map(g=>{const s=stats(g[1]<f?f:g[1],g[2]>t?t:g[2]);return[s.income,s.expense]}),mx=Math.max(1,...D.flat()),W=320,H=150,w=W/G.length,bw=Math.min(16,w*.36);
  const bar=(x,v,c)=>{const h=v/mx*(H-26);return v?`<path d="M${x} ${H-18}v${-Math.max(0,h-3)}q0-3 3-3h${bw-6}q3 0 3 3v${Math.max(0,h-3)}z" fill="${c}"/>`:''};
  return `<div class="card full"><h2>${S.per===60?'Year by year':'Month by month'}</h2><p class="sm mut"><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#1fae4b"></i> Money added &nbsp; <i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#c98500"></i> Expense</p>
  <svg viewBox="0 0 ${W} ${H}" width="100%" id="bars"><line x1="0" x2="${W}" y1="${H-18}" y2="${H-18}" stroke="#1c3a28"/>${G.map((g,i)=>`<g data-i="${i}"><rect x="${i*w}" y="0" width="${w}" height="${H}" fill="transparent"/>${bar(i*w+w/2-bw-1,D[i][0],'#1fae4b')}${bar(i*w+w/2+1,D[i][1],'#c98500')}<text x="${i*w+w/2}" y="${H-4}" text-anchor="middle" fill="#9dbba7" font-size="11">${g[0]}</text></g>`).join('')}</svg>
  <div class="sm num" id="barv">Tap a bar to see the amounts</div></div>`.replace('id="bars"',`id="bars" data-v="${esc(JSON.stringify(G.map((g,i)=>[S.per===60?g[0]:ymName(g[1]),...D[i]])))}"`)}
const tile=(l,v)=>`<div class="tile"><span class="mut sm">${l}</span><b class="num">${money(v)}</b></div>`;
function rowE(e){return `<button class="row" data-e="${esc(e.id)}"><span>${esc(e.name)}</span><span class="a num ${e.type}">${e.type==='in'?'+':'−'}${Math.round(e.amount*100)/100>999?e.amount.toLocaleString('en-US'):e.amount}</span><small>${CAT[e.cat].l}${e.person?', '+esc(e.person):''}</small><small>${e.acct==='cash'?'Pocket cash':'Account'}</small></button>`}

/* ---------- one person's debts: "Ali", "ali " and "ALI" are the same person ---------- */
const pkey=n=>String(n||'').trim().replace(/\s+/g,' ').toLowerCase();
const back=d=>Math.min(d.amount,paid(d));
function people(){const G=new Map();DB.debts.forEach(d=>{const k=pkey(d.person);if(!G.has(k))G.set(k,{k,name:d.person.trim(),L:[]});G.get(k).L.push(d)});
  return[...G.values()].map(p=>{p.L.sort((a,b)=>a.date.localeCompare(b.date));p.name=p.L.at(-1).person.trim().replace(/\s+/g,' ');p.given=sum(p.L,d=>d.amount);p.left=sum(p.L,left);p.back=sum(p.L,back);return p}).sort((a,b)=>b.left-a.left||a.name.localeCompare(b.name))}
const times=n=>n+(n===1?' time':' times');
function peopleRows(){const f=pkey(S.find),L=people().filter(p=>p.k.includes(f));
  return L.length?L.map(p=>`<button class="row" data-w="${esc(p.k)}"><span><b>${esc(p.name)}</b></span><span class="a num ${p.left?'out':'in'}">${p.left?money(p.left):'All returned'}</span><small>Took debt ${times(p.L.length)}</small><small>Total taken: ${money(p.given)}</small></button>`).join(''):`<div class="empty">No person with this name.</div>`}
function personPage(p){const other=DB.entries.filter(e=>e.cat==='back'&&!e.debtId&&pkey(e.person)===p.k);
  return `<div class="mh"><button data-act="whoback" aria-label="Back to all people">‹</button><div class="t">${esc(p.name)}</div></div>
  <div class="card hero"><span class="mut">Still to come</span><div class="v num">${money(p.left)}</div><span class="sm">Took debt ${times(p.L.length)}, <span class="num">${money(p.given)}</span> in total</span></div>
  <div class="tiles">${tile('Total taken',p.given)}${tile('Came back',p.back)}</div>
  <div class="card"><h2>All debt, by date</h2>${p.L.map(d=>{const l=left(d),b=d.pays.at(-1)?.date;return `<button class="row" data-d="${esc(d.id)}"><span><b>${fd(d.date)}</b></span><span class="a num">${money(d.amount)}</span><small>${esc(pkey(d.note)===p.k+' debt'?'Debt':d.note||'Debt')}</small><small class="${l?'out':'in'}">${!l?'Returned'+(b?' '+fd(b):''):paid(d)?money(l)+' still to come':'Not yet'}</small></button>`}).join('')}</div>
  ${other.length?`<div class="card"><h2>Returned, not joined to a debt</h2><p class="sm mut">This money is not taken away from the total above.</p>${other.map(e=>`<button class="row" data-e="${esc(e.id)}"><span>${fd(e.date)}</span><span class="a num in">${money(e.amount)}</span></button>`).join('')}</div>`:''}
  <button class="btn p" data-act="whoadd">Add new debt for ${esc(p.name)}</button>`}

/* ---------- pages ---------- */
const PAGES={
home(){const[f,t]=range(),s=stats(f,t),nm=DB.profile.name,when={1:'this month',6:'in 6 months',12:'in 1 year',60:'in 5 years'}[S.per];
  return `<div class="top"><div class="head"><img src="logo.jpg" alt=""><div><h1>${esc(nm||'Your Name')}</h1><span class="mut sm">${APPN}</span></div></div>
  <div class="seg" role="group" aria-label="Period">${[[1,'This month'],[6,'6 months'],[12,'1 year'],[60,'5 years']].map(([k,l])=>`<button data-per="${k}" class="${S.per===k?'on':''}">${l}</button>`).join('')}</div></div>
  <div class="card hero"><span class="mut">Digital saving</span><div class="v num">${money(balance())}</div><span class="sm">${S.per===1?ymName(t):ymName(f)+' to '+ymName(t)}: <span class="in num">+${Math.round(s.income).toLocaleString('en-US')}</span> added, <span class="out num">−${Math.round(s.expense).toLocaleString('en-US')}</span> spent</span></div>
  <div class="tiles">${tile('Digital saved '+when,s.digSaved)}${tile('Cash saved '+when,s.cashSaved)}${tile('Total expense',s.expense)}${tile('Money added',s.income)}${tile('Debt given',s.given)}${tile('Debt back',s.back)}${tile('Cash amount (cash was)',s.cashIn)}${tile('Cash spent',s.cashOut)}<button class="tile wide" data-act="setcash"><span><span class="mut sm">Total cash saving</span><b class="num">${money(cashBal(DB.entries))}</b></span><span class="sm" style="color:var(--neon)">Correct it</span></button></div>
  ${s.n?`<div class="cards"><div class="card"><h2>Total expense</h2>${donut([{l:'Used',v:s.used,c:CAT.used.c},{l:'Bills',v:s.bill,c:CAT.bill.c},{l:'Charity',v:s.charity,c:CAT.charity.c},{l:'Cash',v:s.cash,c:CAT.cash.c}],'Expense')}</div>
  <div class="card"><h2>Debt</h2>${donut([{l:'Given',v:s.given,c:CAT.debt.c},{l:'Came back',v:s.back,c:CAT.back.c}],'Moved')}</div>
  <div class="card"><h2>Cash in pocket</h2>${donut([{l:'Spent',v:s.cashOut,c:'#c98500'},{l:'Left or not written',v:Math.max(0,s.cashIn-s.cashOut),c:'#3987e5'}],'Cash')}</div>${S.per>1?bars():''}</div>`
  :`<div class="card empty">No entries in this period yet.<br>Tap + to add your first one.</div>`}
  <button class="btn p" data-act="xlsx">Download workbook (Excel)</button>`},
data(){const ym=S.ym,[y,m]=ym.split('-').map(Number),E=DB.entries.filter(e=>e.date.slice(0,7)===ym),by={};
  E.forEach(e=>(by[e.date]??=[]).push(e));
  const st=(new Date(y,m-1,1).getDay()+6)%7,n=new Date(y,m,0).getDate(),s=stats(ym,ym);let c=['M','T','W','T','F','S','S'].map(x=>`<span>${x}</span>`).join('')+'<b></b>'.repeat(st);
  for(let d=1;d<=n;d++){const k=ym+'-'+p2(d),L=by[k]||[];c+=`<button data-day="${k}" aria-label="${d} ${MON[m-1]}, ${L.length} entries" class="${L.length?'has ':''}${k===today()?'today ':''}${S.day===k?'sel':''}">${d}<em>${L.some(e=>e.type==='in')?'<i style="background:#4be36a"></i>':''}${L.some(e=>e.type==='out')?'<i style="background:#ffb35c"></i>':''}</em></button>`}
  const keys=Object.keys(by).sort((a,b)=>b.localeCompare(a)).filter(k=>!S.day||k===S.day);
  return `<div class="split"><div class="lc"><div class="mh"><button data-mv="-1" aria-label="Previous month">‹</button><button class="t" data-act="pick">${ymName(ym)}</button><button data-mv="1" aria-label="Next month">›</button></div>
  <div class="card"><div class="cal">${c}</div><div class="sum sm"><span class="mut">Added<b class="in num">${Math.round(s.income+s.back).toLocaleString('en-US')}</b></span><span class="mut">Spent + debt<b class="out num">${Math.round(s.expense+s.given).toLocaleString('en-US')}</b></span><span class="mut">Digital saving<b class="num" style="color:var(--ink)">${Math.round(balance(ym)).toLocaleString('en-US')}</b></span></div></div><button class="btn p" data-act="xlsxm">Download ${ymName(ym)} (Excel)</button></div>
  <div class="card list">${S.day?`<button class="btn" data-act="allday">Show the full month</button>`:''}${keys.length?keys.map(k=>`<div class="day">${k.length===7?'Date unknown':fd(k)}</div>${by[k].map(rowE).join('')}`).join(''):`<div class="empty">${S.day?'Nothing on '+fd(S.day)+'.':'No entries in '+ymName(ym)+'.'} Tap + to add one.</div>`}</div></div>`},
debt(){const who=S.dt===3&&S.who!=null&&people().find(p=>p.k===S.who);if(who)return personPage(who);S.who=null;const D=DB.debts,open=D.filter(d=>left(d)>0),done=D.filter(d=>left(d)<=0);
  const late=d=>{const x=new Date();x.setMonth(x.getMonth()-3);return (d.date.length===7?d.date+'-28':d.date)<iso(x)};
  let h=`<div class="head"><h1>Debt</h1></div><div class="seg s4">${['Graph','Turned back','Not yet','Person'].map((l,i)=>`<button data-dt="${i}" class="${S.dt===i?'on':''}">${l}</button>`).join('')}</div>`;
  if(S.dt===0){const g={},b={};people().forEach(p=>{g[p.name]=p.given;b[p.name]=p.back});
    const top=Object.keys(g).sort((x,y)=>g[y]-g[x]),col=['#1fae4b','#3987e5','#c98500','#d55181','#9085e9'],big=top.slice(0,5),mk=o=>[...big.map((p,i)=>({l:p,v:o[p],c:col[i]})),...(top.length>5?[{l:'Others',v:sum(top.slice(5),p=>o[p]),c:'#7a8f82'}]:[])];
    const tg=sum(D,d=>d.amount),tb=sum(Object.values(b),x=>x);
    h+=D.length?`<div class="cards"><div class="card"><h2>Going out</h2>${donut(mk(g),'Given')}</div><div class="card"><h2>Coming in</h2>${donut(mk(b),'Came back',{total:tg,midv:tb})}<p class="sm mut" style="margin:10px 0 0">The dark part of the circle is still outside.</p></div></div>
    <div class="tiles">${tile('Total given',tg)}${tile('Still outside',tg-tb)}</div>`:`<div class="card empty">No debts yet. When you add an expense and choose Debt, the person shows here.</div>`}
  else if(S.dt===3){h+=D.length?`<p class="mut">Choose a person to see all their debt and the total.</p>${tile('Still to come from everyone',sum(open,left))}<label for="wf">Search name</label><input type="text" id="wf" maxlength="60" autocomplete="off" value="${esc(S.find)}"><div class="card" id="wl" style="margin-top:12px">${peopleRows()}</div>`:`<div class="card empty">No debts yet. When you add an expense and choose Debt, the person shows here.</div>`}
  else{const L=(S.dt===1?done:open).slice().sort((a,b)=>S.dt===1?(b.pays.at(-1)?.date||'').localeCompare(a.pays.at(-1)?.date||''):a.date.localeCompare(b.date));
    const nl=open.filter(late).length;
    if(S.dt===2&&nl)h+=`<p class="sm" style="color:#ffb3b3">Red: more than 3 months and not returned (${nl})</p>`;
    h+=`<div class="card">${L.length?L.map(d=>{const bad=S.dt===2&&late(d),days=Math.floor((Date.now()-new Date(d.date.length===7?d.date+'-01':d.date))/864e5);
      return `<button class="row ${bad?'late':''}" data-d="${esc(d.id)}"><span><b>${esc(d.person)}</b></span><span class="a num">${money(S.dt===1?d.amount:left(d))}</span><small>Taken: ${fd(d.date)}</small><small>${S.dt===1?'Back: '+fd(d.pays.at(-1)?.date):bad?'Late, '+days+' days':paid(d)?'Part returned':d.date.length===7?'':days+(days===1?' day':' days')}</small></button>`}).join(''):`<div class="empty">${S.dt===1?'Nobody has turned back money yet.':'Nobody owes you money.'}</div>`}</div>${L.length?tile(S.dt===1?'Total turned back':'Total not turned back',sum(L,d=>S.dt===1?d.amount:left(d))):''}`}
  return h},
db(){let bk='';if(CFG.drive&&N&&N.backupInfo){let i={};try{i=JSON.parse(N.backupInfo())}catch(e){}
    bk=`<div class="card"><h2>Automatic backup to your free drive</h2>${i.linked?`<p>On. Backup file: <b>${esc(i.name||APPF+'-backup.json')}</b></p><p class="sm ${i.err?'':'mut'}" ${i.err?'style="color:#ffb3b3"':''}>${i.err?'Last backup failed: '+esc(i.err):i.last?'Last backup: '+esc(i.last):'First backup is being written'}</p><button class="btn" data-act="bknow">Back up now</button><button class="btn d" data-act="bkoff">Turn off</button>`
    :`<p class="mut">Choose Google Drive or OneDrive once. After that, every change is also saved to that file.</p><button class="btn p" data-act="bkon">Choose backup file</button>`}</div>`}
  return `<div class="head"><h1>Your Database</h1></div>${bk}
  <div class="card"><p>${CFG.drive?'':'Saving data to Google Drive is coming soon. '}This app uses your phone memory.</p><p class="mut">Before you uninstall the app or reset your phone, download your data file. Upload it again in the app and everything will come back.</p>
  <button class="btn p" data-act="dl">Download your data file</button><button class="btn" data-act="ul">Upload your data file</button>
  <p class="sm mut">Upload accepts the data file (.json) or an Excel workbook (.xlsx) made by ${APPN}.</p></div>
  <div class="tiles"><div class="tile"><span class="mut sm">Entries saved</span><b>${DB.entries.length}</b></div><div class="tile"><span class="mut sm">Debts saved</span><b>${DB.debts.length}</b></div></div>`},
me(){const p=DB.profile;return `<div class="head"><h1>Me</h1></div><div class="card"><button class="pic" data-act="pic" aria-label="Change profile picture">${p.pic?`<img src="${p.pic}" alt="">`:esc((p.name||'?').trim()[0]||'?')}</button><p class="mut sm" style="text-align:center">Tap to change your picture</p>
  <label for="pn">Name</label><input type="text" id="pn" maxlength="60" value="${esc(p.name)}"><label for="pp">Phone number</label><input type="tel" id="pp" maxlength="25" value="${esc(p.phone)}"><label for="pe">Email</label><input type="email" id="pe" maxlength="80" value="${esc(p.email)}"><div style="height:16px"></div><button class="btn p" data-act="psave">Save</button></div>
  <div class="card"><p style="margin:0">Only you can view and edit this. It is your database, not ours, and we don't need anything from you. The app works offline, for lifetime.</p></div>`},
about(){return `<div class="about"><img src="logo.jpg" alt="${APPN} logo"><div class="card"><dl><dt>Made by</dt><dd>Claude AI</dd><dt>Owner</dt><dd>Ubaid UR Rehman</dd><dt>Company</dt><dd style="margin:0">UR Frequency</dd></dl></div><p class="mut sm">${APPN} ${CFG.version}</p></div>`}};
const NAV=[['home','Home','<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'],['data','Data','<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'],['debt','Debt','<path d="M7 4v14M7 4L3 8M7 4l4 4M17 20V6M17 20l-4-4M17 20l4-4"/>'],['db','Database','<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.300 8-3V5M4 12c0 1.700 3.600 3 8 3s8-1.300 8-3"/>'],['me','Me','<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.500 3.600-7 8-7s8 2.500 8 7"/>'],['about','About','<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.500v.1"/>']];
function render(top){$('#m').innerHTML=PAGES[S.tab]();$('#m').className='p-'+S.tab;$('#nav').innerHTML='<div class="brand"><img src="logo.jpg" alt=""><b>'+esc(APPN)+'</b></div>'+NAV.map(([k,l,p])=>`<button data-tab="${k}" class="${S.tab===k?'on':''}" ${S.tab===k?'aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>${l}</button>`).join('');
  $('#fab').style.display=['home','data','debt'].includes(S.tab)?'':'none';if($('#wf'))$('#wf').oninput=e=>{S.find=e.target.value;$('#wl').innerHTML=peopleRows()};if(top)scrollTo(0,0)}
let tt;function toast(m){$('.toast')?.remove();const d=document.createElement('div');d.className='toast';d.setAttribute('role','status');d.textContent=m;document.body.append(d);clearTimeout(tt);tt=setTimeout(()=>d.remove(),3200)}
function pop(h){$('#pop').innerHTML=h?`<div class="ov"><div class="sheet" role="dialog" aria-modal="true">${h}</div></div>`:'';document.body.style.overflow=h?'hidden':''}
function ask(title,text,yes,fn,danger){pop(`<h2>${esc(title)}</h2><p class="mut">${esc(text)}</p><div class="two" style="margin-top:16px"><button class="btn" id="no">Cancel</button><button class="btn ${danger?'d':'p'}" id="yes">${esc(yes)}</button></div>`);$('#no').onclick=()=>pop();$('#yes').onclick=()=>{pop();fn()}}

/* ---------- add / edit entry ---------- */
function form(e,pre={}){const old=e,f=Object.assign({date:S.tab==='data'?(S.day||(S.ym===nowYm()?today():S.ym+'-01')):today(),type:'',cat:'',acct:'bank',name:'',amount:'',person:'',debtId:''},pre,e||{});
  const unk=f.date.length===7,sys=f.cat==='opening'||f.cat==='adjust';let unknown=unk;
  const dstr=d=>d.length===7?'':fd(d);
  pop(`<h2>${old?'Edit entry':'New entry'}</h2>
  <label for="fd">Date (dd/mm/yyyy)</label><div class="dt"><input type="text" id="fd" inputmode="numeric" placeholder="dd/mm/yyyy" maxlength="10" value="${dstr(f.date)}"><span class="pk"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg><input type="date" id="fp" aria-label="Open calendar" value="${unk?'':f.date}"></span></div>
  <label class="chk"><input type="checkbox" id="fu" ${unk?'checked':''}> <span id="ful"></span></label>
  <div id="rest"></div><div class="err" id="fe" role="alert"></div><div class="two act"><button class="btn" id="fc">Cancel</button><button class="btn p" id="fs">Save</button></div>${old?`<button class="btn d" id="fx" style="margin-top:10px">Delete this entry</button>${old.src?`<p class="sm mut">From your Excel: ${esc(old.src)}</p>`:''}`:''}`);
  const uym=()=>{const m=/^(\d\d)\/(\d\d)\/(\d{4})$/.exec($('#fd').value);return m&&+m[2]>=1&&+m[2]<=12?m[3]+'-'+m[2]:f.date.slice(0,7)};
  const lab=()=>{$('#ful').textContent='Date unknown, keep it in '+ymName(uym());$('#fd').disabled=$('#fu').checked;$('#fd').style.opacity=$('#fu').checked?.4:1};lab();
  $('#fd').oninput=ev=>{const i=ev.target;let v=i.value.replace(/\D/g,'').slice(0,8);if(ev.inputType!=='deleteContentBackward')i.value=v.length>4?v.slice(0,2)+'/'+v.slice(2,4)+'/'+v.slice(4):v.length>2?v.slice(0,2)+'/'+v.slice(2):v;lab()};
  $('#fp').onchange=ev=>{if(ev.target.value){$('#fd').value=fd(ev.target.value);$('#fu').checked=false;lab()}};$('#fu').onchange=lab;
  const keep=()=>{for(const[k,i]of[['name','#fn'],['amount','#fa'],['person','#fw']])if($(i))f[k]=$(i).value;if($('#fdb'))f.debtId=$('#fdb').value};
  function rest(){const cats=f.type==='in'?INC:OUTC,open=DB.debts.filter(d=>left(d)>0||d.id===f.debtId),ppl=[...new Set(DB.debts.map(d=>d.person))].sort();
    let h=sys?`<p class="mut" style="margin-top:12px">${CAT[f.cat].l}, ${f.type==='in'?'adds to':'takes from'} your ${f.acct==='cash'?'cash':'digital'} saving</p>`:`<div class="lb">Addition or expense?</div><div class="seg" style="margin:0"><button data-t="in" class="${f.type==='in'?'on':''}">Addition</button><button data-t="out" class="${f.type==='out'?'on':''}">Expense</button></div>`;
    if(f.type&&!sys)h+=`<div class="lb">What kind?</div><div class="chips">${cats.map(c=>`<button data-c="${c}" class="${f.cat===c?'on':''}">${c==='debt'?'Debt':c==='cash'?'Cash withdraw (ATM)':CAT[c].l}</button>`).join('')}</div>`;
    if(f.cat==='debt')h+=`<label for="fw">Who is taking the money?</label><input type="text" id="fw" list="pl" maxlength="60" value="${esc(f.person)}"><datalist id="pl">${ppl.map(p=>`<option value="${esc(p)}">`).join('')}</datalist>`;
    if(f.cat==='back'){h+=`<label for="fdb">Who gave it back?</label><select id="fdb"><option value="">Someone not in the debt list</option>${open.map(d=>`<option value="${esc(d.id)}" ${d.id===f.debtId?'selected':''}>${esc(d.person)}, ${money(left(d)||d.amount)}, ${fd(d.date)}</option>`).join('')}</select>`;if(!f.debtId)h+=`<label for="fw">Person name</label><input type="text" id="fw" maxlength="60" value="${esc(f.person)}">`}
    if(f.cat){h+=`<label for="fa">Amount (Rs)</label><input type="text" id="fa" inputmode="decimal" maxlength="12" value="${esc(f.amount)}"><label for="fn">Name of item${f.cat==='debt'||f.cat==='back'||f.cat==='cash'?' (optional)':''}</label><input type="text" id="fn" maxlength="120" value="${esc(f.name)}">`;
      if(f.cat!=='cash'&&!sys)h+=`<div class="lb">${f.type==='in'?'Money goes into':'Money comes from'}</div><div class="seg" style="margin:0"><button data-a="bank" class="${f.acct==='bank'?'on':''}">Account</button><button data-a="cash" class="${f.acct==='cash'?'on':''}">Pocket cash</button></div>`}
    $('#rest').innerHTML=h;
    $$('#rest [data-t]').forEach(b=>b.onclick=()=>{keep();if(f.type!==b.dataset.t){f.type=b.dataset.t;f.cat='';f.debtId=''}rest()});
    $$('#rest [data-c]').forEach(b=>b.onclick=()=>{keep();f.cat=b.dataset.c;if(f.cat==='cash')f.acct='bank';rest()});
    $$('#rest [data-a]').forEach(b=>b.onclick=()=>{keep();f.acct=b.dataset.a;rest()});
    if($('#fdb'))$('#fdb').onchange=()=>{keep();const d=DB.debts.find(x=>x.id===f.debtId);if(d){f.person=d.person;if(!f.amount)f.amount=left(d)}rest()}}
  rest();$('#fc').onclick=()=>pop();
  if(old)$('#fx').onclick=()=>{const d=old.cat==='debt'&&DB.debts.find(x=>x.id===old.debtId);ask('Delete this entry?',`"${old.name}" ${money(old.amount)} will be removed from your data.`+(d?` ${d.person}'s debt will also be removed from the debt list.`:''),'Delete',()=>{unlink(old);if(d)DB.debts=DB.debts.filter(x=>x!==d);DB.entries=DB.entries.filter(x=>x!==old);save();render();toast('Entry deleted')},true)};
  $('#fs').onclick=()=>{keep();const er=m=>$('#fe').textContent=m;let date;
    if($('#fu').checked)date=uym();else{const m=/^(\d\d)\/(\d\d)\/(\d{4})$/.exec($('#fd').value.trim());const d=m&&new Date(+m[3],+m[2]-1,+m[1]);if(!m||d.getMonth()!==+m[2]-1||d.getDate()!==+m[1]||+m[3]<2000||+m[3]>2100)return er('Write the date like '+fd(today()));date=iso(d)}
    if(!f.type)return er('Choose Addition or Expense');if(!f.cat)return er('Choose what kind it is');
    const amt=Math.round(parseFloat(String(f.amount).replace(/,/g,''))*100)/100;if(!(amt>0)||!/^[\d,]*\.?\d*$/.test(String(f.amount).trim()))return er('Write the amount in numbers');
    const D=DB.debts.find(x=>x.id===f.debtId),person=(f.cat==='back'&&D?D.person:f.person||'').trim();
    if((f.cat==='debt'||f.cat==='back')&&!person)return er('Write the person name');
    let name=f.name.trim();if(!name){if(f.cat==='debt')name=person+' debt';else if(f.cat==='back')name=person+' return';else if(f.cat==='cash')name='ATM';else return er('Write the name of item')}
    const ne={id:old?old.id:uid('e'),date,name,amount:amt,type:f.type,cat:f.cat,acct:f.acct};if(person&&(f.cat==='debt'||f.cat==='back'))ne.person=person;if(old?.src)ne.src=old.src;if(old?.note)ne.note=old.note;
    if(old)unlink(old);
    if(f.cat==='debt'){let d=old&&old.cat==='debt'&&DB.debts.find(x=>x.id===old.debtId);if(d){Object.assign(d,{person,amount:amt,date});ne.debtId=d.id}else if(!old||old.cat!=='debt'){d={id:uid('d'),person,note:name,amount:amt,date,pays:[]};DB.debts.push(d);ne.debtId=d.id}}
    else if(old&&old.cat==='debt'&&old.debtId)DB.debts=DB.debts.filter(x=>x.id!==old.debtId);
    if(f.cat==='back'&&D){D.pays.push({date,amount:amt,entryId:ne.id});ne.debtId=D.id}
    if(old)DB.entries[DB.entries.indexOf(old)]=ne;else DB.entries.push(ne);
    if(save()){pop();if(S.tab==='data'){S.ym=date.slice(0,7);S.day=null}render();toast(old?'Changes saved':'Entry saved')}}}
function unlink(e){if(e.cat==='back')DB.debts.forEach(d=>d.pays=d.pays.filter(p=>p.entryId!==e.id))}
function debtInfo(d){const r=left(d);pop(`<h2>${esc(d.person)}</h2><p>${money(d.amount)}, taken: ${fd(d.date)}</p>${d.note?`<p class="mut sm">${esc(d.note)}</p>`:''}${d.pays.map(p=>`<p class="in">Returned ${money(p.amount)}: ${fd(p.date)}</p>`).join('')}${r&&d.pays.length?`<p class="out">Still to come: ${money(r)}</p>`:''}${r?`<button class="btn p" id="rb">Money came back</button>`:''}${S.dt===3&&S.who!=null?'':`<button class="btn" id="aw">See all debt of ${esc(d.person)}</button>`}<button class="btn" id="cl">Close</button>`);
  if($('#aw'))$('#aw').onclick=()=>{pop();S.dt=3;S.who=pkey(d.person);render(1)};
  $('#cl').onclick=()=>pop();if(r)$('#rb').onclick=()=>form(null,{date:today(),type:'in',cat:'back',debtId:d.id,person:d.person,amount:r})}
function picker(y){const have=new Set(DB.entries.map(e=>e.date.slice(0,7)));pop(`<div class="mh"><button id="yp" aria-label="Previous year">‹</button><div class="t" style="text-align:center">${y}</div><button id="yn" aria-label="Next year">›</button></div><div class="yr">${MON.map((m,i)=>{const k=y+'-'+p2(i+1);return `<button data-ym="${k}" class="${have.has(k)?'has ':''}${S.ym===k?'on':''}">${m.slice(0,3)}</button>`}).join('')}</div><button class="btn" id="cl" style="margin-top:14px">Close</button>`);
  $('#yp').onclick=()=>picker(y-1);$('#yn').onclick=()=>picker(y+1);$('#cl').onclick=()=>pop();$$('[data-ym]').forEach(b=>b.onclick=()=>{S.ym=b.dataset.ym;S.day=null;pop();render()})}
function pickFile(accept,fn){const i=document.createElement('input');i.type='file';i.accept=accept;i.style.display='none';document.body.append(i);i.onchange=()=>{if(i.files[0])fn(i.files[0]);i.remove()};i.click()}
async function upload(file){try{let o;const buf=await file.arrayBuffer(),u=new Uint8Array(buf);
    if(u[0]===0x50&&u[1]===0x4b)o=await readWorkbook(buf);else o=JSON.parse(new TextDecoder().decode(u));
    if(!valid(o))throw 0;if(!o.profile)o.profile=DB.profile;o=clean(o);
    ask('Replace your data?',`This file has ${o.entries.length} entries and ${o.debts.length} debts. It will replace the ${DB.entries.length} entries in the app now.`,'Replace',()=>{DB=o;save();render();toast('Your data is back')})}
  catch(e){console.log(e);ask('This file cannot be used','Choose the data file you downloaded from ${APPN}, or an Excel workbook made by it. Your data in the app was not changed.','Choose again',()=>ACT.ul())}}
const ACT={whoback(){S.who=null;render(1)},whoadd(){const p=people().find(p=>p.k===S.who);form(null,{type:'out',cat:'debt',person:p?p.name:''})},setcash(){const now=cashBal(DB.entries);pop(`<h2>Total cash saving</h2><p class="mut">The app shows ${money(now)}. Count the cash you have and write it here. Your digital saving will not change.</p><label for="rc">Cash I really have (Rs)</label><input type="text" id="rc" inputmode="decimal" maxlength="12"><div class="err" id="fe" role="alert"></div><div class="two"><button class="btn" id="no">Cancel</button><button class="btn p" id="yes">Save</button></div>`);
  $('#no').onclick=()=>pop();$('#yes').onclick=()=>{const t=$('#rc').value.trim().replace(/,/g,''),d=Math.round((+t-now)*100)/100;if(!/^\d+(\.\d+)?$/.test(t)){$('#fe').textContent='Write the amount in numbers';return}if(d)DB.entries.push({id:uid('e'),date:today(),name:'Cash corrected',amount:Math.abs(d),type:d>0?'in':'out',cat:'adjust',acct:'cash'});if(save()){pop();render();toast('Cash updated')}}},
 xlsx:()=>xl(()=>exportAll()),xlsxm:()=>xl(()=>exportMonth(S.ym)),pick:()=>picker(+S.ym.slice(0,4)),allday(){S.day=null;render()},
 dl(){saveFile(APPF+'-data-'+today()+'.json','application/json',new TextEncoder().encode(JSON.stringify(DB)))},ul(){pickFile('*/*',upload)},
 bkon(){N.linkBackup(APPF+'-backup.json')},bknow(){N.backupNow();toast('Backing up')},bkoff(){N.unlinkBackup();render()},
 psave(){Object.assign(DB.profile,{name:$('#pn').value.trim(),phone:$('#pp').value.trim(),email:$('#pe').value.trim()});if(save()){render();toast('Saved')}},
 pic(){pickFile('image/*',f=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas'),s=Math.min(im.width,im.height);c.width=c.height=320;c.getContext('2d').drawImage(im,(im.width-s)/2,(im.height-s)/2,s,s,0,0,320,320);const k=['#pn','#pp','#pe'].map(i=>$(i)?.value);DB.profile.pic=c.toDataURL('image/jpeg',.85);save();render();['#pn','#pp','#pe'].forEach((i,j)=>{if($(i)&&k[j]!=null)$(i).value=k[j]})};im.onerror=()=>toast('This picture cannot be opened');im.src=URL.createObjectURL(f)})}};
async function xl(fn){toast('Making your Excel file');await new Promise(r=>setTimeout(r,60));try{await fn()}catch(e){console.log(e);toast('The Excel file could not be made')}}
window.appBack=()=>{if($('#pop').innerHTML){pop();return true}if(S.tab==='debt'&&S.dt===3&&S.who!=null){ACT.whoback();return true}if(S.tab!=='home'){S.tab='home';render(1);return true}return false};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#pop').innerHTML){e.preventDefault();pop()}});
function start(){document.title=APPN;DB=load();save();S.ym=nowYm();render();$('#fab').onclick=()=>form(null);
  document.addEventListener('click',ev=>{const b=ev.target.closest('[data-tab],[data-per],[data-act],[data-mv],[data-day],[data-dt],#m [data-w],#m [data-e],#m [data-d],#bars g');if(!b)return;const d=b.dataset;
    if(d.tab){S.tab=d.tab;S.day=null;S.who=null;S.find='';render(1)}else if(d.per){S.per=+d.per;render()}else if(d.act)ACT[d.act]();else if(d.mv){S.ym=ymAdd(S.ym,+d.mv);S.day=null;render()}
    else if(d.day){S.day=S.day===d.day?null:d.day;render()}else if(d.dt){S.dt=+d.dt;S.who=null;S.find='';render()}else if(d.w!=null){S.who=d.w;S.find='';render(1)}else if(d.e)form(DB.entries.find(e=>e.id===d.e));else if(d.d)debtInfo(DB.debts.find(x=>x.id===d.d));
    else if(d.i){const v=JSON.parse($('#bars').dataset.v)[d.i];$('#barv').textContent=`${v[0]}: added ${money(v[1])}, expense ${money(v[2])}`}})}
