/* ================= Mechanical: formula engine. Reads a formula once, then calculates it and also shows it ================= */
var GK={alpha:'α',beta:'β',gamma:'γ',delta:'δ',Delta:'Δ',eps:'ε',eta:'η',theta:'θ',lambda:'λ',mu:'μ',nu:'ν',pi:'π',rho:'ρ',sigma:'σ',tau:'τ',phi:'φ',omega:'ω',Sigma:'Σ',zeta:'ζ'};
function symH(id){var m=/^([A-Za-z]+?)(_?)([A-Za-z0-9]*)$/.exec(id),a,b;if(id.indexOf('_')>0){a=id.split('_')[0];b=id.split('_').slice(1).join(' ');}else{m=/^([A-Za-zα-ωΑ-Ω]+?)([0-9]+)$/.exec(id);a=m?m[1]:id;b=m?m[2]:'';}
  a=GK[a]||a.replace(/^d(Delta|p|T|V|L|E|v)$/,function(x,y){return 'Δ'+y;});return a+(b?'<sub>'+(GK[b]||b)+'</sub>':'');}
var PARSED={};
function parseF(src){if(PARSED[src])return PARSED[src];var t=[],re=/\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)|([A-Za-zα-ωΑ-Ω_][A-Za-zα-ωΑ-Ω_0-9]*)|(<=|>=|[-+*\/^(),?:<>]))/gy,m,i=0,p=0;re.lastIndex=0;
  while(p<src.length&&(m=re.exec(src))){p=re.lastIndex;t.push(m[1]!==undefined?{n:+m[1]}:m[2]?{id:m[2]}:{o:m[3]});if(/^\s*$/.test(src.slice(p)))break;}
  if(!/^\s*$/.test(src.slice(p)))throw new Error('formula: '+src);
  function pk(o){return t[i]&&t[i].o===o;}function eat(o){if(pk(o)){i++;return true;}return false;}function must(o){if(!eat(o))throw new Error('expected '+o+' in '+src);}
  function tern(){var a=cmp();if(eat('?')){var b=tern();must(':');return {k:'if',c:a,a:b,b:tern()};}return a;}
  function cmp(){var a=add(),o;if(t[i]&&/^[<>]=?$/.test(t[i].o||'')){o=t[i++].o;return {k:'cmp',o:o,a:a,b:add()};}return a;}
  function add(){var a=mul();while(pk('+')||pk('-')){var o=t[i++].o;a={k:o,a:a,b:mul()};}return a;}
  function mul(){var a=un();while(pk('*')||pk('/')){var o=t[i++].o;a={k:o,a:a,b:un()};}return a;}
  function un(){if(eat('-'))return {k:'neg',a:un()};if(eat('+'))return un();return pw();}
  function pw(){var a=at();if(eat('^'))return {k:'^',a:a,b:un()};return a;}
  function at(){var q=t[i++];if(!q)throw new Error('formula ends: '+src);if(q.n!==undefined)return {k:'n',v:q.n};if(q.id){if(eat('(')){var a=[];if(!pk(')'))do a.push(tern());while(eat(','));must(')');if(q.id=='pow')return {k:'^',a:a[0],b:a[1]};return {k:'f',f:q.id,a:a};}return {k:'v',id:q.id};}
    if(q.o=='('){var e=tern();must(')');return e;}throw new Error('formula: '+src);}
  var r=tern();if(i<t.length)throw new Error('extra text in '+src);return PARSED[src]=r;}
var CONST={PI:Math.PI,DEG:Math.PI/180,G:9.80665};
function std(L,x){for(var i=0;i<L.length;i++)if(L[i]>=x-1e-9)return L[i];return L[L.length-1];}
var LCYL=[25,32,40,50,63,80,100,125,160,200,250,320,400,500],LROD=[12,14,16,18,20,22,25,28,32,36,40,45,50,56,63,70,80,90,100,110,125,140,160,180,200,220,250,280,320,360],LMOT=[0.37,0.55,0.75,1.1,1.5,2.2,3,4,5.5,7.5,11,15,18.5,22,30,37,45,55,75,90,110,132,160,200,250,315,400,500],LPUMP=[1,1.6,2.5,4,5,6.3,8,10,12.5,16,20,25,32,40,50,63,80,100,125,160,200,250,315,400,500],LTUBE=[4,5,6,8,10,13,16,20,25,30,35,40,50,65,80,100,125,150,200];
var FNS={sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan,sqrt:Math.sqrt,abs:Math.abs,exp:Math.exp,ln:Math.log,log:Math.log,log10:function(x){return Math.log(x)/Math.LN10;},min:Math.min,max:Math.max,round:Math.round,ceil:Math.ceil,floor:Math.floor,
  stdcyl:function(x){return std(LCYL,x);},stdrod:function(x){return std(LROD,x);},stdmotor:function(x){return std(LMOT,x);},stdpump:function(x){return std(LPUMP,x);},stdtube:function(x){return std(LTUBE,x);},stdshaft:function(x){return ceilList(x,SHAFTS);},
  darcy:function(Re,rr){if(!(Re>0))return NaN;if(Re<2300)return 64/Re;var f=0.02,i;for(i=0;i<40;i++)f=1/Math.pow(-2*Math.log(rr/3.7+2.51/(Re*Math.sqrt(f)))/Math.LN10,2);return f;},
  isaT:function(h){return h<=11?288.15-6.5*h:h<=20?216.65:216.65+(h-20);},
  isaP:function(h){return h<=11?101.325*Math.pow(1-6.5*h/288.15,5.25588):h<=20?22.632*Math.exp(-0.1576884*(h-11)):5.4749*Math.pow(216.65/(216.65+(h-20)),34.1632);}};
var FNAME={stdcyl:'next standard bore',stdrod:'next standard rod',stdmotor:'next standard motor',stdpump:'next standard size',stdtube:'next standard tube',stdshaft:'next standard shaft',darcy:'Darcy friction factor',isaT:'standard air temperature at height',isaP:'standard air pressure at height',asin:'arcsin',acos:'arccos',atan:'arctan',log:'ln',round:'nearest whole number of',ceil:'round up',floor:'round down',abs:'size of'};
function evF(e,v){switch(e.k){case 'n':return e.v;case 'v':if(v[e.id]!==undefined)return v[e.id];if(CONST[e.id]!==undefined)return CONST[e.id];throw new Error('unknown '+e.id);case '+':return evF(e.a,v)+evF(e.b,v);case '-':return evF(e.a,v)-evF(e.b,v);case '*':return evF(e.a,v)*evF(e.b,v);case '/':return evF(e.a,v)/evF(e.b,v);case '^':return Math.pow(evF(e.a,v),evF(e.b,v));case 'neg':return -evF(e.a,v);case 'if':return evF(e.c,v)?evF(e.a,v):evF(e.b,v);
  case 'cmp':var a=evF(e.a,v),b=evF(e.b,v);return e.o=='<'?a<b:e.o=='>'?a>b:e.o=='<='?a<=b:a>=b;case 'f':if(!FNS[e.f])throw new Error('unknown '+e.f);return FNS[e.f].apply(null,e.a.map(function(x){return evF(x,v);}));}}
function sig(x){if(typeof x!='number'||!isFinite(x))return '–';if(x===0)return '0';var a=Math.abs(x);if(a>=1e7||a<1e-4){var p=x.toExponential(3).split('e');return p[0].replace(/\.?0+$/,'')+' × 10<sup>'+(+p[1])+'</sup>';}var d=a>=1000?0:a>=100?1:a>=10?2:a>=1?3:a>=0.01?4:7;return tr0(x,d);}
/* show the formula: num = values to put in, or null for letters. d = already inside a fraction */
function shF(e,num,d){function P(x,lv){var s=shF(x,num,d),l=x.k=='+'||x.k=='-'?1:x.k=='*'?2:x.k=='/'?(d?2:4):x.k=='neg'?1:x.k=='if'||x.k=='cmp'?0:5;if(num&&x.k=='v'&&num[x.id]<0)l=1;return l<lv?'('+s+')':s;}
  function deg(x){return x.k=='*'&&x.b.k=='v'&&x.b.id=='DEG'?x.a:x.k=='/'&&x.a.k=='*'&&x.a.b.k=='v'&&x.a.b.id=='DEG'?{k:'/',a:x.a.a,b:x.b}:null;}
  switch(e.k){case 'n':return tr0(e.v,7);case 'v':if(e.id=='PI')return 'π';if(e.id=='G')return num?'9.807':'g';if(e.id=='DEG')return 'π/180';return num?(INS[e.id]?(num[e.id]<0?'−':'')+tr0(Math.abs(num[e.id]),7):sig(num[e.id]).replace(/^-/,'−')):symH(e.id);
    case '+':return P(e.a,1)+' + '+P(e.b,1);case '-':return P(e.a,1)+' − '+P(e.b,2);case 'neg':return '−'+P(e.a,2);
    case '*':var L=[],q=e;while(q.k=='*'){L.unshift(q.b);q=q.a;}L.unshift(q);return L.map(function(x){return P(x,2);}).reduce(function(a,b){return a+(num||/^[\d.]/.test(b)?' × ':' ')+b;});
    case '/':if(e.b.k=='v'&&e.b.id=='DEG')return shF(e.a,num,d)+(num?'':'');return d?P(e.a,2)+' ÷ '+P(e.b,3):'[['+shF(e.a,num,1)+'|'+shF(e.b,num,1)+']]';
    case '^':var b=e.b.k=='n'&&e.b.v==0.5?null:1;if(!b)return '√('+shF(e.a,num,d)+')';var bs=e.a.k=='n'||e.a.k=='v'&&!(num&&num[e.a.id]<0)?shF(e.a,num,d):'('+shF(e.a,num,1)+')';return bs.replace(/^\((\(.*\))\)$/,'$1')+'<sup>'+shF(e.b,num,1).replace(/<\/?su[bp]>/g,'')+'</sup>';
    case 'if':return shF(evF(e.c,num||LASTV)?e.a:e.b,num,d);case 'cmp':return shF(e.a,num,1)+' '+e.o+' '+shF(e.b,num,1);
    case 'f':var n=e.f,g=e.a.map(function(x){var y=/^(sin|cos|tan)$/.test(n)?deg(x):null;return y?shF(y,num,d)+(num?'°':''):shF(x,num,d);}).join(', ');if(n=='sqrt')return '√('+g+')';if(n=='exp')return 'e<sup>'+g.replace(/<\/?su[bp]>/g,'')+'</sup>';return (FNAME[n]||n)+(/^(sin|cos|tan)$/.test(n)&&e.a[0].k!='+'&&e.a[0].k!='-'&&(deg(e.a[0])||e.a[0]).k!='+'&&(deg(e.a[0])||e.a[0]).k=='v'?' '+g:'('+g+')');}}
var LASTV={},INS={};
/* ---------- calculators ---------- */
var CALCS=[],CBY={};
/* D(area, id, group, title, description, inputs, results, options) */
function D3(area,id,grp,t,d,ins,outs,o){o=o||{};
  var c={area:area,id:id,grp:grp,t:t,d:d,o:o,ins:ins.trim().split('\n').map(function(l){var q=l.trim().split('|'),m=/^(\S+)\s+(.*)$/.exec(q[0]);return {id:m[1],l:m[2],u:q[1]||'',v:q[2]||'',opt:q[3]?q[3].split(',').map(function(x){var i=x.indexOf('=');return [x.slice(0,i),x.slice(i+1)];}):null};}),
    outs:outs.trim().split('\n').map(function(l){var q=l.trim().split('|');if(q.length==1)return {sec:q[0].replace(/^#\s*/,'')};var m=/^(\S+)\s+(.*)$/.exec(q[0]);return {id:m[1],l:m[2],u:q[1]||'',e:q[2],dg:q[3]===undefined||q[3]===''?null:+q[3]};})};
  CALCS.push(c);CBY[id]=c;return c;}
function runCalc(c,I){var v={},miss=[],r={ok:true,c:c,v:v,rows:[],kpis:[],checks:[]};
  c.ins.forEach(function(f){var x=I[f.id];x=x===undefined||x===''?NaN:P(x);if(isNaN(x))miss.push(f.l);v[f.id]=x;});if(miss.length)return {ok:false,error:'Fill in: '+miss.join(', ')+'.'};
  LASTV=v;INS={};c.ins.forEach(function(f){INS[f.id]=1;});try{var sec={t:c.t,steps:[]};r.secs=[sec];c.outs.forEach(function(o){if(o.sec){sec={t:o.sec,steps:[]};r.secs.push(sec);return;}var e=parseF(o.e),x=evF(e,v);v[o.id]=x;var s=o.dg===null?sig(x):(isFinite(x)?f(x,o.dg):'–');sec.steps.push({l:o.l,s:c.o.nosym?'':symH(o.id),f:shF(e,null),q:shF(e,v),v:s,u:o.u,id:o.id});r.rows.push({l:o.l,s:c.o.nosym?'':symH(o.id),v:s,u:o.u,id:o.id});});}
  catch(e){return {ok:false,error:'These numbers cannot be calculated: '+e.message};}
  r.secs=r.secs.filter(function(s){return s.steps.length;});var key=c.o.key||r.rows.slice(0,6).map(function(q){return q.id;});key.forEach(function(k){var q=r.rows.filter(function(x){return x.id==k;})[0];if(q)r.kpis.push(KPI(q.l,q.v,q.u));});
  if(r.rows.some(function(q){return q.v=='–';}))r.checks.push(CHK('bad','Some results cannot be calculated with these numbers. Check that no size is zero and that the larger value is larger.'));
  (c.o.chk||[]).forEach(function(k){try{if(evF(parseF(k[0]),v))r.checks.push(CHK(k[1],k[2].replace(/\{(\w+)\}/g,function(a,b){return sig(v[b]);})));else if(k[3])r.checks.push(CHK('ok',k[3].replace(/\{(\w+)\}/g,function(a,b){return sig(v[b]);})));}catch(e){}});
  var b=0,w=0;r.checks.forEach(function(q){if(q.t=='bad')b++;if(q.t=='warn')w++;});r.verdict=b?'bad':w?'warn':'ok';r.nbad=b;r.nwarn=w;return r;}
/* formulas in the short text form of the first Tools app: group|name|a:label,b:label|result=formula;... |example numbers */
function oldForm(area,pre,L){L.forEach(function(s,k){var p=s.split('|'),ex=(p[4]||'').split(',');
  var ins=p[2].split(',').map(function(x,i){var j=x.indexOf(':'),l=x.slice(j+1),m=/^(.*?)\s*\(([^()]*)\)\s*$/.exec(l),h='';var u='';if(m){u=m[2];l=m[1];if(u.indexOf(';')>0){h=u.split(';')[1].trim();u=u.split(';')[0];}if(/ to |min |0\.2 dry|0\.8|steel 1/.test(u)){l=l+' ('+u+')';u='';}}return x.slice(0,j)+' '+l+(h?' ('+h+')':'')+'|'+u+'|'+(ex[i]||'');}).join('\n');
  var outs=p[3].split(';').map(function(x,i){var j=x.indexOf('='),l=x.slice(0,j),m=/^(.*?)\s*\(([^()]*(?:\([^)]*\))?[^()]*)\)\s*$/.exec(l);return 'R'+(i+1)+' '+(m?m[1]:l)+'|'+(m?m[2]:'')+'|'+x.slice(j+1);}).join('\n');
  D3(area,pre+k,p[0],p[1],'',ins,outs,{nosym:1});});}
