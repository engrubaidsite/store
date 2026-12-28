/* ================= Mechanical: PDF report (made inside the app, no internet) ================= */
var INK=[23,35,28],GRN=[27,122,62],MUT=[90,107,97],LIN=[201,212,204];
function rich(s){ /* small markup -> tokens */
  var out=[],re=/\[\[([\s\S]*?)\|([\s\S]*?)\]\]|<(sub|sup|b)>([\s\S]*?)<\/\3>|<[^>]+>/g,i=0,m;s=String(s===undefined||s===null?'':s).replace(/&nbsp;/g,' ');
  while((m=re.exec(s))){if(m.index>i)out.push({k:'t',s:s.slice(i,m.index)});if(m[1]!==undefined)out.push({k:'fr',a:rich(m[1]),b:rich(m[2])});else if(m[3])out.push({k:m[3],a:rich(m[4])});i=re.lastIndex;}
  if(i<s.length)out.push({k:'t',s:s.slice(i)});return out;}
function htm(s){return String(s===undefined||s===null?'':s).replace(/\[\[([\s\S]*?)\|([\s\S]*?)\]\]/g,'<span class="fr"><span>$1</span><span>$2</span></span>');}
var DVF=null;function dvFont(){if(!DVF)DVF=window.FontFace&&document.fonts?Promise.all([['UR_FONT_R','normal'],['UR_FONT_B','bold']].map(function(f){var x=new FontFace('DV','url(data:font/ttf;base64,'+window[f[0]]+')',{weight:f[1]});return x.load().then(function(y){document.fonts.add(y);});})).catch(function(){}):Promise.resolve();return DVF;}
function PDFW(){
  var J=window.jspdf.jsPDF,d=new J({unit:'mm',format:'a4',compress:true});this.d=d;
  d.addFileToVFS('r.ttf',window.UR_FONT_R);d.addFont('r.ttf','DV','normal');d.addFileToVFS('b.ttf',window.UR_FONT_B);d.addFont('b.ttf','DV','bold');d.setFont('DV','normal');
  this.x=14;this.w=182;this.y=16;this.bot=280;this.title='';}
PDFW.prototype={
  font:function(z,b){this.d.setFont('DV',b?'bold':'normal');this.d.setFontSize(z);},
  tw:function(s,z,b){this.font(z,b);return this.d.getTextWidth(s);},
  rw:function(T,z,b){var w=0,me=this;T.forEach(function(t){if(t.k=='t')w+=me.tw(t.s,z,b);else if(t.k=='b')w+=me.rw(t.a,z,true);else if(t.k=='fr')w+=Math.max(me.rw(t.a,z*.9,b),me.rw(t.b,z*.9,b))+1.2;else w+=me.rw(t.a,z*.7,b);});return w;},
  rh:function(T){return T.some(function(t){return t.k=='fr'||t.a&&t.k=='b'&&t.a.some(function(q){return q.k=='fr';});});},
  rd:function(T,x,y,z,b){var me=this,d=this.d;T.forEach(function(t){if(t.k=='t'){me.font(z,b);d.text(t.s,x,y);x+=me.tw(t.s,z,b);}else if(t.k=='b')x=me.rd(t.a,x,y,z,true);
    else if(t.k=='fr'){var a=me.rw(t.a,z*.9,b),c=me.rw(t.b,z*.9,b),w=Math.max(a,c),q=z*.3528;me.rd(t.a,x+.6+(w-a)/2,y-q*.62,z*.9,b);me.rd(t.b,x+.6+(w-c)/2,y+q*.78,z*.9,b);d.setLineWidth(.18);d.setDrawColor.apply(d,INK);d.line(x+.3,y-q*.32,x+w+.9,y-q*.32);x+=w+1.2;}
    else x=me.rd(t.a,x,y+(t.k=='sub'?z*.075:-z*.13),z*.7,b);});return x;},
  col:function(c){this.d.setTextColor.apply(this.d,c||INK);},
  /* one line that shrinks to fit */
  fit:function(s,x,y,z,b,mw,al){var T=rich(s),w=this.rw(T,z,b);if(w>mw){z=z*mw/w;w=mw;}this.rd(T,al=='r'?x+mw-w:al=='c'?x+(mw-w)/2:x,y,z,b);},
  need:function(h){if(this.y+h>this.bot){this.page();return true;}return false;},
  page:function(){this.d.addPage();this.y=20;},
  /* wrapped paragraph with markup, returns height used */
  para:function(s,z,o){o=o||{};var x0=o.x||this.x,mw=o.w||this.w-(x0-this.x),T=[],me=this,b=o.b;(function sp(L,bb){L.forEach(function(t){if(t.k=='t'){t.s.split(/( +)/).forEach(function(q){if(q!=='')T.push({t:{k:'t',s:q},b:bb});});}else if(t.k=='b')sp(t.a,true);else T.push({t:t,b:bb});});})(rich(s),b);
    /* glue sub/sup to the word before */
    var U=[];T.forEach(function(q){var l=U[U.length-1];if(l&&q.t.k!='t'&&q.t.k!='fr'&&!/^ +$/.test(l.p[l.p.length-1].t.s||'x'))l.p.push(q);else if(l&&q.t.k=='t'&&!/^ /.test(q.t.s)&&l.p[l.p.length-1].t.k!='t'&&l.p[l.p.length-1].t.k!='fr')l.p.push(q);else U.push({p:[q]});});
    U.forEach(function(u){u.w=0;u.p.forEach(function(q){u.w+=me.rw([q.t],z,q.b);if(q.t.k=='fr')u.f=true;});});var L=[[]],w=0,lh=z*.3528*1.42;U.forEach(function(u){var sp=u.p.length==1&&/^ +$/.test(u.p[0].t.s||'x');if(w+u.w>mw&&w>0&&!sp){L.push([]);w=0;}if(sp&&w===0)return;L[L.length-1].push(u);w+=u.w;});
    L.forEach(function(l){var fh=l.some(function(u){return u.f;}),h=lh*(fh?1.9:1);me.need(h);me.col(o.c);var x=x0,y=me.y+(fh?lh*1.12:lh*.75);l.forEach(function(u){u.p.forEach(function(q){x=me.rd([q.t],x,y,z,q.b);});});me.y+=h;});if(!o.tight)this.y+=o.gap===undefined?1.4:o.gap;},
  h1:function(t){this.need(52);this.y+=2;this.d.setFillColor.apply(this.d,GRN);this.d.rect(this.x,this.y,this.w,7.4,'F');this.col([255,255,255]);this.fit(t,this.x+2.5,this.y+5.2,11.5,true,this.w-5);this.y+=10.4;},
  h2:function(t,keep){this.need(keep||27);this.y+=1.5;this.col(GRN);this.fit(t,this.x,this.y+3.6,10.5,true,this.w);this.y+=5.2;this.d.setDrawColor.apply(this.d,GRN);this.d.setLineWidth(.3);this.d.line(this.x,this.y,this.x+this.w,this.y);this.y+=1.6;},
  table:function(cols,rows,o){o=o||{};var me=this,n=cols.length,z=o.z||8.2,W=o.w||null,pad=1.4,i;
    if(!W){var nat=cols.map(function(c,j){var m=me.rw(rich(c),z,true);rows.forEach(function(r){m=Math.max(m,me.rw(rich(r[j]),z,false));});return m+2*pad+.6;}),sum=nat.reduce(function(a,b){return a+b;},0);if(sum<=this.w){var ex=(this.w-sum)/n;W=nat.map(function(v){return v+ex;});}else W=nat.map(function(v){return v*me.w/sum;});}
    function head(){me.d.setFillColor(228,239,231);me.d.rect(me.x,me.y,me.w,5.4,'F');var x=me.x;me.col(GRN);cols.forEach(function(c,j){me.fit(c,x+pad,me.y+3.8,z,true,W[j]-2*pad,o.al&&o.al[j]);x+=W[j];});me.y+=5.6;}
    this.need(16);head();rows.forEach(function(r){var tall=r.some(function(c){return me.rh(rich(c));}),h=tall?8.6:5;if(me.need(h)){head();}var x=me.x;me.col();r.forEach(function(c,j){me.fit(c,x+pad,me.y+(tall?5.2:3.5),z,o.bold&&o.bold[j],W[j]-2*pad,o.al&&o.al[j]);x+=W[j];});me.y+=h;me.d.setDrawColor.apply(me.d,LIN);me.d.setLineWidth(.12);me.d.line(me.x,me.y,me.x+me.w,me.y);});this.y+=2;},
  calc:function(sec){var me=this;this.h2(sec.t,sec.steps.length?27:14);sec.steps.forEach(function(c){var F=rich(c.f),Q=rich(c.q),tall=me.rh(F)||me.rh(Q),two=me.rw(F,8.6)+me.rw(Q,8.6)>84,h=two?(tall?16.4:9):(tall?9:5.2);me.need(h);var y=me.y+(tall?5.4:3.6);
      me.col();var L=me.d;me.font(8.2,false);me.fit(c.l,me.x,y,8.2,false,55);me.fit(c.s,me.x+57,y,8.6,false,18);var x=me.x+76;me.col(MUT);
      if(!two){if(c.f)me.rd(F,x,y,8.6);if(c.q){var x2=x+me.rw(F,8.6);me.rd(rich('  =  '),x2,y,8.6);me.rd(Q,x2+me.tw('  =  ',8.6),y,8.6);}}else{me.fit(c.f,x,y,8.6,false,86);if(c.q)me.fit('=  '+c.q,x,y+(tall?7.4:3.9),8.6,false,86);}
      me.col();me.fit('<b>'+val(c)+'</b> '+(c.u||''),me.x+me.w-32-(two?0:0),y,9,false,32,'r');me.y+=h;me.d.setDrawColor.apply(me.d,LIN);me.d.setLineWidth(.12);me.d.line(me.x,me.y,me.x+me.w,me.y);});
    if(sec.eq)this.code(sec.eq.rows,sec.eq.note);this.y+=1.5;},
  code:function(rows,note){var me=this;this.y+=1;rows.forEach(function(r){me.need(5.6);me.d.setFillColor(243,247,244);me.d.rect(me.x,me.y,me.w,5,'F');me.col(MUT);me.fit(r[0],me.x+1.5,me.y+3.5,8,true,32);me.col();me.fit(String(r[1]).replace(/</g,'‹'),me.x+36,me.y+3.5,8.4,false,me.w-38);me.y+=5.3;});if(note){this.col(MUT);this.para(note,7.6,{c:MUT});}},
  svg:function(svg,mh,ttl){var me=this,el=pdfSvg(svg),vb=el.getAttribute('viewBox').split(' ').map(Number),w=this.w,h=w*vb[3]/vb[2];if(h>(mh||120)){h=mh||120;w=h*vb[2]/vb[3];}this.need(h+3+(ttl?10:0));if(ttl)this.h2(ttl,10);var y=this.y,x=this.x+(this.w-w)/2;me.font(10,false);el.setAttribute('width',vb[2]);el.setAttribute('height',vb[3]);
    var box=document.createElement('div');box.style.cssText='position:absolute;left:-9999px;top:0;width:900px';box.appendChild(el);document.body.appendChild(box);
    return dvFont().then(function(){return me.d.svg(el,{x:x,y:y,width:w,height:h});}).then(function(){document.body.removeChild(box);me.y=y+h+3;me.d.setFont('DV','normal');},function(e){document.body.removeChild(box);me.y=y;console.error(e);});},
  done:function(name){var d=this.d,n=d.getNumberOfPages(),i;for(i=1;i<=n;i++){d.setPage(i);this.col(MUT);this.font(7.6,false);d.text(this.title,14,290);d.text('Page '+i+' of '+n,196,290,{align:'right'});if(i>1){this.fit(this.title,14,12,7.6,false,150);d.setDrawColor.apply(d,LIN);d.setLineWidth(.2);d.line(14,14,196,14);}}
    return new Uint8Array(d.output('arraybuffer'));}
};
function pdfSvg(svg){svg=svg.replace(/<text class="hl"[\s\S]*?<\/text>/g,'').replace(/<style[\s\S]*?<\/style>/g,'').replace(/class="holes inks"/g,'fill="#ffffff" stroke="#17231c"').replace(/class="holes"/g,'fill="#ffffff"').replace(/fill="none" class="inks"/g,'fill="none" stroke="#17231c"').replace(/fill="url\((#[^)]+)\)" class="inks"/g,'fill="url($1)" stroke="#17231c"').replace(/class="inks"/g,'stroke="#17231c"').replace(/class="inkf"/g,'fill="#17231c"').replace(/font-family="[^"]*"/g,'font-family="DV"').replace(/rgba\((\d+),(\d+),(\d+),([\d.]+)\)/g,function(a,r,g,b,o){return 'rgb('+[r,g,b].map(function(v){return Math.round(255-(255-v)*o);}).join(',')+')';});
  var t=document.createElement('div');t.innerHTML=svg;return t.firstChild;}
function stepPdf(p,s,i){p.need(24);p.y+=1.2;p.col(GRN);p.fit((i+1)+'.  '+s.t,p.x,p.y+3.8,10,true,p.w);p.y+=6;function parts(q){(q.d||[]).forEach(function(l){if(l)p.para(l,8.8,{x:p.x+5,gap:.5});});if(q.code&&q.code.length)p.code(q.code);if(q.tab)p.table(q.tab.cols,q.tab.rows);}
  parts(s);if(s.alt)s.alt.forEach(function(a){p.need(16);p.para('<b>'+a.name+'</b>',9,{x:p.x+3,gap:.4});parts(a);});if(s.v&&s.v.length)p.table(['Value','Symbol','Size','Unit'],s.v,{w:[84,34,36,28],al:['','','r',''],bold:[0,0,1,0]});}
function makePdf(res,S){var p=new PDFW(),d=p.d,out=S.out,ty=TYPES.filter(function(t){return t.id==res.type;})[0],q=Promise.resolve();
  p.title=ty.name+', '+S.arrName+', '+S.outName;d.setProperties({title:p.title});
pdfHead(p,ty.name+': '+S.arrName);p.col();p.para((S.path=='design'?'Gear Design':'Gear Drawing')+', '+S.outName+(S.out=='cad'?' for '+SW[S.sw]:'')+(S.out=='hand'?' on '+S.sheet+' paper':''),9.4,{c:MUT});
  p.table(['Result','Value'],res.kpis.map(function(k){return [k.l,k.v+' '+k.u];}),{w:[70,112],bold:[0,1]});
  var im=res.checks.filter(function(c){return c.t=='bad'||c.t=='warn';});if(im.length){p.h2('Please look at these');im.forEach(function(c){p.para((c.t=='bad'?'<b>Problem:</b> ':'<b>Note:</b> ')+c.m,8.6,{c:c.t=='bad'?[200,55,45]:[150,90,10]});});}
  if(res.sf||res.load)p.para('Strength is checked with the Lewis and Hertz equations. For cranes, lifts and anything where people can be hurt, a qualified engineer must check the final design.',8,{c:MUT});
  if(out=='cad'||out=='hand')q=drawings(res).reduce(function(a,g){return a.then(function(){return p.svg(g.svg,112,g.t);});},q);
  return q.then(function(){
    if(out=='cad'){res.gears.forEach(function(g){p.h1('How to draw it in '+SW[S.sw]+': '+g.name);cadSteps(g,S.sw).forEach(function(s,i){stepPdf(p,s,i);});});var A=asmSteps(res,S.sw);if(A.length){p.h1('Put the gears together');A.forEach(function(s,i){stepPdf(p,s,i);});}}
    if(out=='hand'){res.gears.forEach(function(g){p.h1('How to draw it by hand: '+g.name);handSteps(g,S.sheet).forEach(function(s,i){stepPdf(p,s,i);});});handAsm(res,S.sheet).forEach(function(s,i){stepPdf(p,s,i);});}
    if(out!='calc'){p.h1('All values');valueGroups(res).forEach(function(v){p.h2(v.t);var n=v.gears.length,many=n>1,nw=n>3?Math.min(26,104/n):26,first=182-22-20-nw*n;p.table(['Value','Symbol'].concat(many?v.gears:['Size']).concat(['Unit']),v.rows.map(function(r){return [r.l,r.s].concat(r.v).concat([r.u]);}),{w:[first,22].concat(v.gears.map(function(){return nw;})).concat([20]),al:['',''].concat(v.gears.map(function(){return 'r';})),z:n>4?7.2:8.2});});}
    if(res.calc.length){p.h1(res.gears.length>1?'Calculations: gears together':'Calculations: load and strength');res.calc.forEach(function(c){p.calc(c);});}
    res.gears.forEach(function(g){p.h1('Calculations: '+g.name);g.calc.forEach(function(c){p.calc(c);});});
    p.h1('Checks');res.checks.forEach(function(c){p.para(({ok:'OK: ',warn:'Note: ',bad:'Problem: ',info:'Info: '})[c.t]+c.m,8.4,{c:c.t=='bad'?[200,55,45]:INK,gap:.6});});
    return p.done();});}
/* values of all gears side by side */
function valueGroups(res){var out=[],G=res.gears,by={};
  G.forEach(function(g,i){g.calc.forEach(function(c){var k=c.t;if(!by[k]){by[k]={t:c.t,idx:[],rows:[],map:{},w:c.w};out.push(by[k]);}var B=by[k];B.idx.push(i);c.steps.forEach(function(s){var id=s.l;if(!B.map[id]){B.map[id]={l:s.l,s:s.s,u:s.u,f:s.f,vals:{},w:/W\d/.test(s.s)};B.rows.push(B.map[id]);}B.map[id].vals[i]=val(s);});});});
  out=out.map(function(b){return {t:b.t,gears:b.idx.map(function(i){return G[i].name.replace(/ \(.*/,'');}),rows:b.rows.map(function(r){return {l:r.l,s:r.s,u:r.u,f:r.f,hot:r.w,v:b.idx.map(function(i){return r.vals[i]===undefined?'–':r.vals[i];})};})};});
  res.calc.forEach(function(c){out.push({t:c.t,gears:[''],sys:1,rows:c.steps.map(function(s){return {l:s.l,s:s.s,u:s.u,f:s.f,v:[val(s)]};})});});return out;}
function pdfHead(p,t){var d=p.d;d.setFillColor(7,84,18);d.rect(0,0,210,26,'F');d.setFillColor(40,200,60);d.rect(0,26,210,1.2,'F');p.col([255,255,255]);p.fit(t,14,16.5,16,true,150);p.col([190,225,196]);p.fit(new Date().toLocaleDateString(),150,16.5,9,false,46,'r');p.y=34;}
function bookPdf(bk){var B=BOOKS[bk],p=new PDFW(),d=p.d,q=Promise.resolve();p.title=B.t;d.setProperties({title:p.title});
  d.setFillColor(7,84,18);d.rect(0,0,210,70,'F');d.setFillColor(40,200,60);d.rect(0,70,210,1.2,'F');p.col([255,255,255]);p.fit(B.t,14,38,28,true,180);p.col([190,225,196]);p.fit(B.d,14,49,11,false,180);p.y=82;p.col();
  B.ch.forEach(function(c,i){p.para((i+1)+'.  '+c.t,10.5,{gap:1});});
  B.ch.forEach(function(c,i){q=q.then(function(){p.page();p.h1((i+1)+'.  '+c.t);return c.b.reduce(function(a,b){return a.then(function(){return bookBlockPdf(p,b);});},Promise.resolve());});});
  return q.then(function(){return p.done();});}
/* report of one calculator */
function calcPdf(r,I){var p=new PDFW(),c=r.c,q=Promise.resolve(),f=calcFig(r);p.title=c.t;p.d.setProperties({title:c.t});pdfHead(p,c.t);if(c.d)p.para(c.d,9.4,{c:MUT});p.h2('Your numbers');
  p.table(['Value','Symbol','Size','Unit'],c.ins.map(function(x){var v=I[x.id];if(x.opt)x.opt.forEach(function(o){if(+o[0]==+v)v=o[1];});return [x.l,c.o.nosym?'':symH(x.id),String(v),x.u];}),{w:[84,24,46,28],al:['','','r',''],bold:[0,0,1,0]});
  if(r.kpis.length){p.h2('Main results');p.table(['Result','Size','Unit'],r.kpis.map(function(k){return [k.l,k.v,k.u];}),{w:[104,46,32],al:['','r',''],bold:[0,1,0]});}
  if(f)q=p.svg(f.svg,105,'Drawing');return q.then(function(){p.h1('Calculations');r.secs.forEach(function(s){p.calc(s);});if(r.checks.length){p.h1('Checks');r.checks.forEach(function(k){p.para(({ok:'OK: ',warn:'Note: ',bad:'Problem: ',info:'Info: '})[k.t]+k.m,8.8,{c:k.t=='bad'?[200,55,45]:INK});});}return p.done();});}
/* report of the pages that build their own screen */
function domPdf(root,title){var p=new PDFW(),q=Promise.resolve();p.title=title;p.d.setProperties({title:title});pdfHead(p,title);function T(e){return (e.textContent||'').replace(/\s+/g,' ').trim();}
  [].forEach.call(root.querySelectorAll('.card'),function(c){if(c.hidden)return;q=q.then(function(){var h=c.querySelector('h3'),rows=[];p.h2(h?T(h):'Values');[].forEach.call(c.querySelectorAll('label'),function(l){var e=l.querySelector('input,select,textarea');if(!e||e.type=='range')return;var k=l.cloneNode(true);[].forEach.call(k.querySelectorAll('input,select,textarea,option'),function(x){x.parentNode.removeChild(x);});var v=e.tagName=='SELECT'?(e.options[e.selectedIndex]||{}).text:e.type=='checkbox'?(e.checked?'Yes':'No'):e.value;if(v)rows.push([T(k),String(v).slice(0,90)]);});
    if(rows.length)p.table(['Your value','Size'],rows,{w:[110,72],bold:[0,1]});var g=c.querySelectorAll('svg'),qq=Promise.resolve();[].forEach.call(g,function(s){qq=qq.then(function(){var z=s.cloneNode(true);z.setAttribute('font-family','DV');[].forEach.call(z.querySelectorAll('text'),function(t){t.setAttribute('font-family','DV');t.setAttribute('font-weight',+t.getAttribute('font-weight')>500?'bold':'normal');});return p.svg(z.outerHTML.replace(/currentColor/g,'#17231c'),95);});});
    return qq.then(function(){[].forEach.call(c.querySelectorAll('.res'),function(r){[].forEach.call(r.querySelectorAll('table'),function(t){var R=[].map.call(t.querySelectorAll('tr'),function(x){return [].map.call(x.children,T);});p.table(R[0],R.slice(1));});var L=[].filter.call(r.children,function(x){return x.tagName=='DIV'&&x.children.length==2;}).map(function(x){return [T(x.children[0]),T(x.children[1])];});if(L.length)p.table(['Result','Size'],L,{w:[110,72],bold:[0,1]});else if(!r.querySelector('table')&&T(r))p.para(T(r).slice(0,3000),8.6);});});});});
  return q.then(function(){return p.done();});}
function bookBlockPdf(p,b){var k=b[0];
  if(k=='h')p.h2(b[1]);else if(k=='p')p.para(b[1],9.4,{gap:2.2});else if(k=='fig'){p.y+=1;return p.svg(bookFig(b[1]),80);}
  else if(k=='f'){p.need(17);var y=p.y;p.d.setFillColor(236,244,238);p.d.rect(p.x,y,p.w,11,'F');p.d.setFillColor.apply(p.d,GRN);p.d.rect(p.x,y,1.2,11,'F');p.col();p.fit(b[1],p.x+5,y+6.8,11,false,p.w-10);p.y=y+12.4;if(b[2])p.para(b[2],8.4,{c:MUT,gap:2});else p.y+=1;}
  else if(k=='d'||k=='x'){p.need(20);p.para('<b>'+b[1]+'</b>',9.6,{c:GRN,gap:.6});b[2].forEach(function(t,i){p.para((k=='d'?(i+1)+'.  ':'')+t,9,{x:p.x+4,gap:1});});p.y+=1.5;}
  else if(k=='l'){b[1].forEach(function(t,i){p.para((i+1)+'.  '+t,9.2,{x:p.x+4,gap:.8});});p.y+=1.4;}else if(k=='t')p.table(b[1],b[2],{z:8.4});else if(k=='tab'){var t=bookTab(b[1]);p.table(t.cols,t.rows,{z:8.2});}}
