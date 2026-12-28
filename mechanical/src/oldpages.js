/* Pages of the first Tools app: gear trains, crane, solar and IT */
var OLDT=(function(){const $=s=>document.querySelector(s),fmt=v=>isFinite(v)?String(+v.toPrecision(6)):'—';
const GT={Spur:.98,Helical:.97,Bevel:.96,Worm:.5,Planetary:.97,Internal:.98};
const LT={'EOT crane gearbox':[1.5,5],'Trolley':[1.25,5],'Conveyor':[1.25,6]};
function gear(root,p,crane){
 const ty=Object.keys(GT).map(t=>`<option>${t}</option>`).join(''),lt=Object.keys(LT).map(t=>`<option>${t}</option>`).join('');
 root.innerHTML=`<div class=card><h3>1 · Gear train analysis</h3><div class=grid>
 <label>Motor / engine speed (rpm)<input type=number id=${p}n value=1480></label>
 <label>Input shaft torque (N·m)<input type=number id=${p}t value=100></label>
 <label>Number of stages<input type=number id=${p}s min=1 max=6 value=2></label></div>
 <div id=${p}rows style="margin-top:12px"></div><div class=res id=${p}r></div>
 <div class=note>Types: Spur, Helical, Bevel, Worm (driver = starts), Planetary (sun/ring, carrier output), Internal. Typical stage efficiencies are assumed.</div></div>
 ${crane?`<div class=card><h3>Hook speed</h3><div class=grid>
 <label>Drum diameter (mm)<input type=number id=${p}D value=500></label>
 <label>Rope parts at hook<input type=number id=${p}P value=4></label>
 <label>Drum rpm override (optional)<input type=number id=${p}o placeholder="use gearbox output"></label></div>
 <div class=note>Hook speed = π × drum diameter × drum rpm ÷ rope parts at hook</div><div class=res id=${p}h></div></div>`:''}
 <div class=card><h3>${crane?'2':'2'} · Gearbox selector</h3><div class=grid>
 <label>Input speed (rpm)<input type=number id=${p}a value=1480></label>
 <label>Input torque (N·m)<input type=number id=${p}b value=100></label>
 <label>Required output speed (rpm)<input type=number id=${p}c value=20></label>
 <label>Required output torque (N·m)<input type=number id=${p}d value=5000></label>
 <label>Application<select id=${p}l>${lt}</select></label></div><div class=res id=${p}q></div></div>`;
 const v=i=>+$('#'+p+i).value,rows=$('#'+p+'rows');
 function build(){const n=Math.max(1,Math.min(6,v('s')||1));rows.innerHTML=Array.from({length:n},(_,i)=>`<div class="grid row"><label>Stage ${i+1} type<select class=ty>${ty}</select></label><label><span class=a>Pinion teeth</span><input type=number class=z1 value=20></label><label><span class=b>Gear teeth</span><input type=number class=z2 value=60></label></div>`).join('');
  rows.querySelectorAll('input,select').forEach(e=>e.oninput=calc);calc()}
 function calc(){let N=v('n'),T=v('t'),R=1,E=1,h='<table><tr><th>Stage<th>Type<th>Ratio<th>Speed (rpm)<th>Torque (N·m)';
  [...rows.children].forEach((r,i)=>{const t=r.querySelector('.ty').value,a=+r.querySelector('.z1').value,b=+r.querySelector('.z2').value;
   r.querySelector('.a').textContent={Worm:'Worm starts',Planetary:'Sun teeth'}[t]||'Pinion teeth';r.querySelector('.b').textContent={Worm:'Wheel teeth',Planetary:'Ring teeth'}[t]||'Gear teeth';
   const q=t=='Planetary'?1+b/a:b/a;N/=q;T*=q*GT[t];R*=q;E*=GT[t];h+=`<tr><td>${i+1}<td>${t}<td>${fmt(q)}<td>${fmt(N)}<td>${fmt(T)}`});
  $('#'+p+'r').innerHTML=h+`</table><div><span>Total ratio</span><b>${fmt(R)} : 1</b></div><div><span>Output speed</span><b>${fmt(N)} rpm</b></div><div><span>Output torque</span><b>${fmt(T)} N·m</b></div><div><span>Overall efficiency</span><b>${fmt(E*100)} %</b></div><div><span>Output power</span><b>${fmt(2*Math.PI*N*T/60000)} kW</b></div>`;
  if(crane){const o=$('#'+p+'o').value,rp=o===''?N:+o,hs=Math.PI*v('D')/1000*rp/v('P');
   $('#'+p+'h').innerHTML=`<div><span>Drum rpm used</span><b>${fmt(rp)}</b></div><div><span>Hook speed</span><b>${fmt(hs)} m/min</b></div><div><span>Hook speed</span><b>${fmt(hs/60)} m/s</b></div>`}}
 function sel(){const[sf,mx]=LT[$('#'+p+'l').value],R=v('a')/v('c');
  if(!(R>1))return $('#'+p+'q').textContent='Input speed must exceed output speed.';
  const n=Math.max(1,Math.ceil(Math.log(R)/Math.log(mx)-1e-9));let left=R,act=1,h=`<table><tr><th>Stage<th>Pinion z<th>Gear z<th>Ratio`;
  for(let k=0;k<n;k++){const r=Math.pow(left,1/(n-k)),z2=Math.round(20*r),q=z2/20;left/=q;act*=q;h+=`<tr><td>${k+1}<td>20<td>${z2}<td>${fmt(q)}`}
  const To=v('b')*act*Math.pow(.97,n),Tr=v('d')*sf;
  $('#'+p+'q').innerHTML=h+`</table><div><span>Required ratio</span><b>${fmt(R)}</b></div><div><span>Stages</span><b>${n}</b></div><div><span>Actual ratio</span><b>${fmt(act)}</b></div><div><span>Actual output speed</span><b>${fmt(v('a')/act)} rpm</b></div><div><span>Output torque available</span><b>${fmt(To)} N·m</b></div><div><span>Design torque (×${sf} service factor)</span><b>${fmt(Tr)} N·m</b></div><div><span>Status</span><b>${To>=Tr?'OK ✔ torque sufficient':'Raise input torque or use a bigger gearbox ✖'}</b></div>`}
 root.querySelectorAll('input,select').forEach(e=>{if(!rows.contains(e))e.oninput=e.id==p+'s'?build:()=>{calc();sel()}});
 build();sel();if(crane)$('#'+p+'l').value='EOT crane gearbox',sel();
}



const solarPage=(function(){function solar(root){
 root.innerHTML=`<div class=card><h3>Site & date</h3><div class=grid>
 <label>Latitude (° N positive, S negative)<input type=number step=any id=sl placeholder="e.g. 30.0000"></label>
 <label>Longitude (°)<input type=number step=any id=so placeholder="e.g. 71.0000"></label>
 <label>Date<input type=date id=sd value="${new Date().toISOString().slice(0,10)}"></label>
 <label>Panel slope length (m)<input type=number step=any id=sp value=2></label></div>
 <button class=b id=sg>Use my device location</button><div class=res id=sr>Enter latitude…</div>
 <div class=note>Declination: Spencer series. Tilt = angle between panel and horizontal ground. Annual rule: 0.76|φ|+3.1°.</div></div>
 <div class=card id=dgc><h3>Visual guide: what every number means</h3>
 <p class=note style="margin:0 0 10px">Side view of one solar panel. The diagram redraws itself as you type. <span id=dnote>Showing example values (latitude 30°, equinox) until you enter your latitude.</span></p>
 <div class=dw><svg id=dsv class=sv viewBox="0 0 900 430" role=img aria-label="Side view of a tilted solar panel showing tilt, sun altitude, tip height and row spacing"></svg></div>
 <label style="max-width:380px;margin-top:12px">Try a different tilt: <b id=stv></b><input type=range id=st min=0 max=90 step=0.5 value=33></label>
 <div class=res id=dpw></div>
 <h3 style="margin-top:22px">Where do latitude (φ) and declination (δ) come from?</h3>
 <p class=note style="margin:0 0 8px">Earth seen from the side. The sun’s rays arrive parallel. δ tilts them above or below the equator; φ is your own angle from the equator. The gap |φ − δ| is how far the noon sun is from straight overhead, so noon altitude α = 90° − |φ − δ|.</p>
 <div class="dw e"><svg id=esv class=sv viewBox="0 0 520 300" role=img aria-label="Earth cross-section showing latitude and solar declination"></svg></div>
 <div class=leg id=dleg></div></div>`;
 const run=()=>{const lat=$('#sl').value,d=new Date($('#sd').value);if(lat===''||isNaN(d))return;
  const φ=+lat,N=Math.round((Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())-Date.UTC(d.getUTCFullYear(),0,0))/864e5),B=2*Math.PI*(N-1)/365,
  δ=(0.006918-0.399912*Math.cos(B)+0.070257*Math.sin(B)-0.006758*Math.cos(2*B)+0.000907*Math.sin(2*B)-0.002697*Math.cos(3*B)+0.00148*Math.sin(3*B))*180/Math.PI,
  t=Math.abs(φ-δ),an=0.76*Math.abs(φ)+3.1,al=90-Math.abs(φ)-23.4393,Lp=+$('#sp').value,r=Math.PI/180,face=φ>=0?'South (toward equator)':'North (toward equator)',
  ts=al>0?Lp*(Math.cos(an*r)+Math.sin(an*r)/Math.tan(al*r)):NaN,f=v=>v.toFixed(4)+' °';
  $('#sr').innerHTML=`<div><span>Day of year</span><b>${N}</b></div><div><span>Solar declination δ</span><b>${f(δ)}</b></div><div><span>Solar noon altitude</span><b>${f(90-Math.abs(φ-δ))}</b></div>
  <div><span>Best tilt for this date (sun-normal at noon)</span><b>${f(t)}</b></div><div><span>Best fixed annual tilt (ground → panel tip)</span><b>${f(an)}</b></div>
  <div><span>Winter-biased tilt (|φ|+15°)</span><b>${f(Math.abs(φ)+15)}</b></div><div><span>Summer-biased tilt (|φ|−15°)</span><b>${f(Math.max(0,Math.abs(φ)-15))}</b></div>
  <div><span>Panel faces</span><b>${face}</b></div><div><span>Tip height above base (annual tilt)</span><b>${fmt(Lp*Math.sin(an*r))} m</b></div><div><span>Row spacing to avoid winter-noon shading</span><b>${fmt(ts)} m</b></div>`;S={phi:φ,dl:δ,Lp:Lp,an:an,t:t,N:N,to:φ>=0?'SOUTH':'NORTH',away:φ>=0?'NORTH':'SOUTH'};$('#dnote').textContent='';$('#st').value=Math.min(90,an).toFixed(1);diag()};
 root.querySelectorAll('input').forEach(e=>e.oninput=run);$('#st').oninput=()=>diag();
 $('#sg').onclick=()=>navigator.geolocation&&navigator.geolocation.getCurrentPosition(p=>{$('#sl').value=p.coords.latitude.toFixed(5);$('#so').value=p.coords.longitude.toFixed(5);run()},()=>toast('Location is not available. Type the latitude.'));
}


let S={phi:30,dl:0,Lp:2,an:25.9,t:30,N:'—',to:'SOUTH',away:'NORTH'};
const E=(x,y,t,o={})=>`<text x="${x}" y="${y}" fill="${o.c||'currentColor'}" font-size="${o.s||16}" font-weight="${o.w||700}" text-anchor="${o.a||'start'}"${o.r?` transform="rotate(${o.r} ${x} ${y})"`:''}>${t}</text>`;
const arc=(cx,cy,r,a1,a2,col)=>{const R=Math.PI/180,p=a=>[cx+r*Math.cos(a*R),cy-r*Math.sin(a*R)],A=p(a1),B=p(a2);return `<path d="M${A[0]} ${A[1]}A${r} ${r} 0 0 ${a2>a1?0:1} ${B[0]} ${B[1]}" fill="none" stroke="${col}" stroke-width="3.5"/>`};
const ln=(a,b,c,d,col,w,x='')=>`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="${col}" stroke-width="${w}" ${x}/>`;
const d1=v=>(+v).toFixed(1);
function diag(){
 const phi=S.phi,dl=S.dl,Lp=isFinite(S.Lp)&&S.Lp>0?S.Lp:2,b=+$('#st').value,R=Math.PI/180,c=Math.cos,s=Math.sin,
 aN=Math.max(1,90-Math.abs(phi-dl)),alw=90-Math.abs(phi)-23.4393,P=[250,330],Ls=240,
 T=[P[0]+Ls*c(b*R),P[1]-Ls*s(b*R)],M=[(P[0]+T[0])/2,(P[1]+T[1])/2],h=Lp*s(b*R),
 pct=Math.max(0,s((aN+b)*R)*100),th=Math.abs(90-aN-b);
 let d=Math.min(230,(M[1]-45)/s(aN*R));if(c(aN*R)>.05)d=Math.min(d,(M[0]-50)/c(aN*R));d=Math.max(d,90);
 const Sn=[M[0]-d*c(aN*R),M[1]-d*s(aN*R)],G=[180,330],nn=[-s(b*R),-c(b*R)];
 let g=`<defs><marker id="ma" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0L8 4L0 8z" fill="#f9a825"/></marker></defs>`;
 g+=`<rect x="0" y="330" width="900" height="14" fill="#cfe9c4"/>`+ln(0,330,900,330,'#0f4d0a',3)+E(10,358,'Ground (flat)',{s:14,c:'#4a5a46'});
 // sun + rays
 g+=`<circle cx="${Sn[0]}" cy="${Sn[1]}" r="24" fill="#ffd54f" stroke="#f9a825" stroke-width="3"/>`+E(Sn[0],Sn[1]-33,'☀ Sun',{a:'middle'});
 g+=ln(Sn[0]+26*c(aN*R),Sn[1]+26*s(aN*R),M[0],M[1],'#f9a825',4,'marker-end="url(#ma)"');
 g+=ln(G[0]-150*c(aN*R),G[1]-150*s(aN*R),G[0],G[1],'#f9a825',2,'opacity=".7" marker-end="url(#ma)"');
 g+=E((Sn[0]+M[0])/2+14*s(aN*R),(Sn[1]+M[1])/2-14*c(aN*R),'Sun’s rays (noon)',{c:'#b8860b',a:'middle',s:15,r:aN});
 // altitude
 g+=arc(G[0],G[1],55,180,180-aN,'#b8860b')+E(G[0]-80*c(aN/2*R)-6,G[1]-80*s(aN/2*R)+4,'α',{c:'#b8860b',a:'end',s:22});
 g+=E(G[0]-100,G[1]-14,'α = '+d1(aN)+'°',{c:'#b8860b',a:'end',s:15,w:600}).replace(/x="[^"]+" y="[^"]+"/,`x="${G[0]-62}" y="${G[1]-6}"`).replace('text-anchor="end"','text-anchor="start"');
 // panel
 g+=ln(P[0],P[1],T[0],T[1],'#1a3a8f',14,'stroke-linecap="round"')+ln(P[0],P[1],T[0],T[1],'#7fa8ff',4,'stroke-linecap="round"');
 // tilt
 g+=arc(P[0],P[1],62,0,b,'#2e7d32');
 const tl=Math.max(b/2,6);g+=E(P[0]+92*c(tl*R),P[1]-92*s(tl*R)+5,'β = '+d1(b)+'° tilt',{c:'#2e7d32'});
 // normal
 g+=ln(M[0],M[1],M[0]+85*nn[0],M[1]+85*nn[1],'#555',2.5,'stroke-dasharray="6 4"')+E(M[0]+97*nn[0],M[1]+97*nn[1],'Normal ⊥',{c:'#555',a:'middle',s:14});
 // length
 g+=E(M[0]+24*s(b*R),M[1]+24*c(b*R)+5,'L = '+fmt(Lp)+' m (panel length)',{c:'#00796b',a:'middle',s:15,r:-b});
 // height
 if(h>.02)g+=ln(T[0],T[1],T[0],330,'#6a1b9a',3,'stroke-dasharray="6 4"')+E(T[0]+10,(T[1]+330)/2+5,'h = '+fmt(+h.toFixed(3))+' m',{c:'#6a1b9a'})+E(T[0]+10,(T[1]+330)/2+23,'(tip height)',{c:'#6a1b9a',s:13,w:600});
 // row spacing
 if(alw>.5){const rr=c(b*R)+s(b*R)/Math.tan(alw*R),x2=P[0]+rr*Ls,xe=Math.min(x2,895);
  g+=ln(T[0],T[1],xe,T[1]+(xe-T[0])*Math.tan(alw*R),'#c62828',3,'stroke-dasharray="8 5"');
  if(x2<895)g+=ln(x2,330,x2+Ls*c(b*R),330-Ls*s(b*R),'#9aa59a',10,'stroke-linecap="round" opacity=".45"');
  g+=ln(P[0],366,xe,366,'#c62828',3)+ln(P[0],358,P[0],374,'#c62828',3)+ln(xe,358,xe,374,'#c62828',3)+E((P[0]+xe)/2,392,'Row spacing = '+fmt(+(Lp*rr).toFixed(3))+' m'+(x2<895?'':' (continues →)')+' · red line = lowest winter-noon sun',{c:'#c62828',a:'middle',s:15});
 }else g+=E(P[0],392,'Winter sun is very low here: rows would need very large spacing',{c:'#c62828',s:15});
 g+=E(10,422,'◀ '+S.to+' · toward equator · panel faces this way',{s:14,c:'#4a5a46',w:600})+E(890,422,S.away+' ▶',{s:14,c:'#4a5a46',w:600,a:'end'});
 g+=E(890,28,'Sun hits panel '+d1(th)+'° away from head-on',{a:'end',s:16})+E(890,50,'→ panel catches ≈ '+d1(pct)+'% of full power',{a:'end',s:16,c:'#2e7d32'});
 $('#dsv').innerHTML=g;$('#stv').textContent=d1(b)+'°';
 $('#dpw').innerHTML=`<div><span>Tilt shown in diagram (β)</span><b>${d1(b)}°</b></div><div><span>Angle between sun and panel’s normal (0° = perfect head-on)</span><b>${d1(th)}°</b></div><div><span>Share of full sunlight the panel catches (cos of that angle)</span><b>${d1(pct)}%</b></div>`;
 earth();
 const rr2=alw>.5?Lp*(c(b*R)+s(b*R)/Math.tan(alw*R)):NaN,A=Math.abs(phi);
 const it=[['φ','#1565c0','Latitude · '+d1(phi)+'°','How far north (+) or south (−) of the equator you are. The farther from the equator, the lower the sun sits, so the panel must lean over more.'],
 ['λ','#555','Longitude · '+($('#so').value||'—')+'°','Your east–west position on the map. It does not change the tilt, so it is not drawn.'],
 ['N','#555','Day of year · '+S.N,'Which day (1–365) you picked. The sun climbs higher in summer and sinks in winter, so the date matters.'],
 ['δ','#e65100','Solar declination · '+d1(dl)+'°','Where the noon sun’s rays aim relative to the equator: about +23.4° near 21 June, −23.4° near 21 December, 0° at the equinoxes.'],
 ['α','#b8860b','Noon sun altitude · '+d1(aN)+'°','How high the sun stands above the horizon at midday on your date. α = 90° − |φ − δ|.'],
 ['β','#2e7d32','Tilt · '+d1(b)+'°','Angle between flat ground and the panel (0° = lying flat, 90° = standing upright). Best for this date: '+d1(S.t)+'° · best all year: '+d1(S.an)+'° · winter-biased: '+d1(A+15)+'° · summer-biased: '+d1(Math.max(0,A-15))+'°.'],
 ['⊥','#555','Normal (dashed grey)','An imaginary line sticking straight out of the panel. Power is highest when the sun’s rays run along this line.'],
 ['L','#00796b','Panel slope length · '+fmt(Lp)+' m','Length of the panel measured along its sloping surface, from bottom edge to top edge.'],
 ['h','#6a1b9a','Tip height · '+fmt(+h.toFixed(3))+' m','How high the top edge sits above the bottom edge: L × sin(β).'],
 ['Row','#c62828','Row spacing · '+fmt(+rr2.toFixed(3))+' m','Distance from one row’s base to the next so the lowest winter-noon sun (red line) passes the top of the front row without shading the one behind.']];
 $('#dleg').innerHTML=it.map(x=>`<div class=li><i style="background:${x[1]}">${x[0]}</i><div><b>${x[2]}</b><p>${x[3]}</p></div></div>`).join('');
}
function earth(){
 const phi=S.phi,dl=S.dl,R=Math.PI/180,c=Math.cos,s=Math.sin,C=[170,150],r=95,u=[c(dl*R),-s(dl*R)],pp=[s(dl*R),c(dl*R)],ph=Math.max(-90,Math.min(90,phi));
 let g=`<defs><marker id="mb" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0L8 4L0 8z" fill="#f9a825"/></marker></defs><circle cx="170" cy="150" r="95" fill="#d9f5cc" stroke="#0f4d0a" stroke-width="3"/>`+ln(30,150,320,150,'#555',2,'stroke-dasharray="6 4"')+E(30,142,'Equator (0°)',{s:13,c:'#555',w:600})+E(170,40,'North pole',{a:'middle',s:13,c:'#555',w:600})+E(170,266,'South pole',{a:'middle',s:13,c:'#555',w:600});
 [-70,-35,0,35,70].forEach(o=>{const e=Math.sqrt(r*r-o*o)+4;g+=ln(C[0]+o*pp[0]+265*u[0],C[1]+o*pp[1]+265*u[1],C[0]+o*pp[0]+e*u[0],C[1]+o*pp[1]+e*u[1],'#f9a825',3,'marker-end="url(#mb)"')});
 g+=`<circle cx="${C[0]+300*u[0]}" cy="${C[1]+300*u[1]}" r="20" fill="#ffd54f" stroke="#f9a825" stroke-width="3"/>`+E(C[0]+300*u[0],C[1]+300*u[1]-28,'Sun',{a:'middle',s:14});
 g+=ln(C[0],C[1],C[0]+135*u[0],C[1]+135*u[1],'#e65100',2.5,'stroke-dasharray="6 4"');
 if(Math.abs(dl)>.4)g+=arc(C[0],C[1],80,0,dl,'#e65100')+E(C[0]+98*c(dl/2*R),C[1]-98*s(dl/2*R)+5,'δ',{c:'#e65100',s:20});
 const L=[C[0]+r*c(ph*R),C[1]-r*s(ph*R)];
 g+=ln(C[0],C[1],L[0],L[1],'#1565c0',2.5);
 if(Math.abs(ph)>2)g+=arc(C[0],C[1],45,0,ph,'#1565c0')+E(C[0]+62*c(ph/2*R),C[1]-62*s(ph/2*R)+6,'φ',{c:'#1565c0',s:20});
 g+=ln(L[0]-45*s(ph*R),L[1]-45*c(ph*R),L[0]+45*s(ph*R),L[1]+45*c(ph*R),'currentColor',2.5)+`<circle cx="${L[0]}" cy="${L[1]}" r="6" fill="#1565c0"/>`+E(L[0]+12,L[1]-12,'You (φ = '+d1(phi)+'°)',{c:'#1565c0',s:14});
 if(Math.abs(phi-dl)>1.5)g+=arc(L[0],L[1],36,ph,dl,'currentColor')+E(L[0]+50*c((ph+dl)/2*R),L[1]-50*s((ph+dl)/2*R)+5,'|φ−δ|',{s:13,w:600});
 g+=E(C[0],290,'δ = '+d1(dl)+'° · |φ − δ| = '+d1(Math.abs(phi-dl))+'°',{a:'middle',s:14,c:'#4a5a46',w:600});
 $('#esv').innerHTML=g;
}


return root=>{solar(root);diag();};})();
function itPage(root){const app=root,row=(a,b)=>`<div><span>${a}</span><b>${b}</b></div>`,R=(c,x)=>c.querySelector('.res').innerHTML=x,o=(c,t)=>c.querySelector('.res').textContent=t;
const out='<div class=res style="white-space:pre-wrap;word-break:break-all;font-family:monospace"></div>';
const add=(t,x)=>{const c=document.createElement('div');c.className='card';c.innerHTML=`<h3>${t}</h3>${x}`;app.append(c);return c};
{const c=add('Number base converter',`<div class=grid><label>Value<input id=bv value=255></label><label>Input base<select id=bb><option value=10>Decimal</option><option value=2>Binary</option><option value=8>Octal</option><option value=16>Hexadecimal</option></select></label></div><div class=res></div>`);
c.oninput=()=>{const n=parseInt($('#bv').value,$('#bb').value);R(c,isNaN(n)?'Invalid value':[2,8,10,16].map(b=>row('Base '+b,n.toString(b).toUpperCase())).join(''))};c.oninput();}
const u=['B','KB','MB','GB','TB'];
{const c=add('Data size & download time',`<div class=grid><label>Size<input id=ds type=number value=1></label><label>Unit<select id=du>${u.map(x=>`<option${x=='GB'?' selected':''}>${x}</option>`).join('')}</select></label><label>Speed (Mbps)<input id=dm type=number value=50></label></div><div class=res></div><div class=note>1 KB = 1024 B. Time ignores protocol overhead.</div>`);
c.oninput=()=>{const b=+$('#ds').value*1024**u.indexOf($('#du').value),s=b*8/($('#dm').value*1e6);R(c,u.map((x,i)=>row(x,fmt(b/1024**i))).join('')+row('Download time',isFinite(s)?`${Math.floor(s/3600)} h ${Math.floor(s%3600/60)} min ${fmt(s%60)} s`:'—'))};c.oninput();}
{const c=add('IPv4 subnet calculator',`<div class=grid><label>IP address<input id=ip value="192.168.1.10"></label><label>Prefix length (/n)<input id=cd type=number min=0 max=32 value=24></label></div><div class=res></div>`);
c.oninput=()=>{const p=$('#ip').value.trim().split('.'),n=+$('#cd').value;
 if(p.length!=4||p.some(x=>x===''||!(+x>=0&&+x<=255))||!Number.isInteger(n)||n<0||n>32)return R(c,'Invalid IPv4 address or prefix');
 const ip=p.reduce((a,x)=>a*256+ +x,0),m=n?(0xFFFFFFFF<<(32-n))>>>0:0,net=(ip&m)>>>0,bc=(net|~m)>>>0,t=x=>[24,16,8,0].map(s=>x>>>s&255).join('.'),h=n>=31?(n==32?1:2):2**(32-n)-2;
 R(c,row('Subnet mask',t(m))+row('Network',t(net))+row('Broadcast',t(bc))+row('First host',t(n>=31?net:net+1))+row('Last host',t(n>=31?bc:bc-1))+row('Usable hosts',h))};c.oninput();}
const ck=(i,t,on)=>`<label style="flex-direction:row;align-items:center;gap:6px"><input type=checkbox id=${i} ${on?'checked':''} style="width:auto">${t}</label>`;
{const c=add('Password generator',`<div class=grid><label>Length<input id=pl type=number value=16 min=4 max=128></label>${ck('pu','Uppercase',1)}${ck('pw','Lowercase',1)}${ck('pd','Digits',1)}${ck('ps','Symbols',1)}</div><button class=b>Generate</button>${out}`);
c.querySelector('button').onclick=()=>{const s=[['pu','ABCDEFGHIJKLMNOPQRSTUVWXYZ'],['pw','abcdefghijklmnopqrstuvwxyz'],['pd','0123456789'],['ps','!@#$%^&*()-_=+[]{}?']].filter(x=>$('#'+x[0]).checked).map(x=>x[1]).join('');
 if(!s)return o(c,'Select at least one character set');const n=Math.min(128,Math.max(4,+$('#pl').value));o(c,[...crypto.getRandomValues(new Uint32Array(n))].map(v=>s[v%s.length]).join(''))};}
{const c=add('Base64 encode / decode (UTF-8)',`<label>Text<textarea id=b6></textarea></label><button class=b>Encode</button> <button class=b>Decode</button>${out}`);
const [e1,d1]=c.querySelectorAll('button');
e1.onclick=()=>{try{o(c,btoa(unescape(encodeURIComponent($('#b6').value))))}catch(e){o(c,'Error: '+e.message)}};
d1.onclick=()=>{try{o(c,decodeURIComponent(escape(atob($('#b6').value.trim()))))}catch(e){o(c,'Error: invalid Base64')}};}
{const c=add('JSON formatter / validator',`<label>JSON<textarea id=j6>{"tool":"Mechanical","ok":true}</textarea></label><button class=b>Format</button> <button class=b>Minify</button>${out}`);
const [f1,m1]=c.querySelectorAll('button');
f1.onclick=()=>{try{o(c,JSON.stringify(JSON.parse($('#j6').value),null,2))}catch(e){o(c,'Invalid JSON: '+e.message)}};
m1.onclick=()=>{try{o(c,JSON.stringify(JSON.parse($('#j6').value)))}catch(e){o(c,'Invalid JSON: '+e.message)}};}
{const c=add('Hash generator',`<div class=grid><label>Algorithm<select id=ha><option>SHA-256</option><option>SHA-1</option><option>SHA-512</option></select></label></div><label>Text<textarea id=h6></textarea></label><button class=b>Hash</button>${out}`);
c.querySelector('button').onclick=async()=>{const b=await crypto.subtle.digest($('#ha').value,new TextEncoder().encode($('#h6').value));o(c,[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join(''))};}

}
return {gear,solarPage,itPage};})();
