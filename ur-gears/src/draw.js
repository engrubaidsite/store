/* ================= UR Gears 3.0: drawings (SVG) ================= */
function col(i){return GCOL[i%GCOL.length];}
/* disc with only some tooth gaps cut, gap 0 at the top */
function partPath(o,sc,cx,cy,n,inner){
  var z=Math.round(o.z),r1=o.inner?o.ra:o.ra,s='',k,i,N=6;function P(r,a){return fx2(cx+r*sc*Math.sin(a))+','+fx2(cy-r*sc*Math.cos(a));}
  if(n>=z&&!o.inner)return gearPath({z:o.z,rb:o.rb,rf:o.rf,ra:o.ra,psb:o.psb,dpsi:o.dpsi},sc,cx,cy,PI/2-PI/o.z,nres(o.z));
  var tb=[],r0=o.inner?o.ra:Math.max(o.rb,o.rf),re=o.inner?o.rf:o.ra;for(i=0;i<=N;i++){var r=r0+(re-r0)*i/N;tb.push([r,o.theta(r)]);}if(!o.inner&&o.radial)tb.unshift([o.rf,o.phi]);
  var at=tb[o.inner?0:tb.length-1][1],R1=fx2(r1*sc);s='M'+P(r1,-at);
  if(!n)return 'M'+P(r1,0)+' A'+R1+','+R1+' 0 1 1 '+P(r1,PI)+' A'+R1+','+R1+' 0 1 1 '+P(r1,0)+' Z';
  for(k=0;k<n;k++){var c=2*PI*k/z,L=o.inner?tb:tb.slice().reverse(),B=L.slice().reverse(),q=L[L.length-1];
    L.forEach(function(p){s+=' L'+P(p[0],c-p[1]);});for(i=1;i<4;i++)s+=' L'+P(q[0],c-q[1]+2*q[1]*i/4);B.forEach(function(p){s+=' L'+P(p[0],c+p[1]);});
    if(k<n-1)s+=' A'+R1+','+R1+' 0 0 1 '+P(r1,2*PI*(k+1)/z-at);}
  if(n<z)s+=' A'+R1+','+R1+' 0 1 1 '+P(r1,-at);return s+' Z';}
function fx2(x){return Math.round(x*100)/100;}
function hub(cx,cy,sc,h,fill){if(!h)return '';var r=h.ds/2*sc,w=h.k.b/2*sc,y=Math.sqrt(Math.max(0,r*r-w*w)),t=r+h.k.t2*sc;
  return '<path d="M'+fx2(cx-w)+','+fx2(cy-y)+' L'+fx2(cx-w)+','+fx2(cy-t)+' L'+fx2(cx+w)+','+fx2(cy-t)+' L'+fx2(cx+w)+','+fx2(cy-y)+' A'+fx2(r)+','+fx2(r)+' 0 1 1 '+fx2(cx-w)+','+fx2(cy-y)+' Z" class="holes inks" stroke-width="1.4"/>';}
/* workshop drawing of one gear: front view, cut side view, sizes */
function drawGear(g,i){
  if(g.kind=='bevel')return drawBevel(g);if(g.kind=='worm')return drawWorm(g);if(g.kind=='rack')return drawRack(g);
  var o=g.geo,W=900,H=560,c=col(i||0),ring=g.kind=='ring',Ro=ring?g.ring.Do/2:(g.kind=='wheel'?g.w.de2/2:o.ra),b=g.b,sc=Math.min(400/(2*Ro),190/b,34),cx=270,cy=290,ar=nextId(),hid=nextId(),s=svgOpen(W,H)+arrowDefs(ar)+hatch(hid);
  sc=Math.min(sc,400/(2*Ro));
  if(ring)s+='<path fill-rule="evenodd" d="'+ringPathD(g.ring,sc,cx,cy,PI/2+PI/o.z,nres(o.z))+'" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="1.6"/>';
  else s+='<path d="'+partPath(o,sc,cx,cy,o.z)+'" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="1.6"/>';
  if(g.web){var w=g.web;s+=cr(cx,cy,w.rin*sc,null,1)+cr(cx,cy,g.hub.dh/2*sc,null,1);for(var k=0;k<w.n;k++){var t=2*PI*(k+0.5)/w.n;s+='<circle cx="'+fx(cx+w.pcd/2*sc*Math.sin(t))+'" cy="'+fx(cy-w.pcd/2*sc*Math.cos(t))+'" r="'+fx(w.hole/2*sc)+'" class="holes inks" stroke-width="1.2"/>';}}
  s+=hub(cx,cy,sc,g.hub)+cr(cx,cy,o.rp*sc,DWC.gray,1,'9,3,2,3')+cr(cx,cy,o.rb*sc,DWC.gray,.8,'2,3');
  s+=ln(cx-Ro*sc-16,cy,cx+Ro*sc+16,cy,DWC.gray,.8,'9,3,2,3')+ln(cx,cy-Ro*sc-16,cx,cy+Ro*sc+16,DWC.gray,.8,'9,3,2,3');
  /* side view, cut */
  var x0=560,x1=x0+b*sc,m=function(r){return cy-r*sc;},n=function(r){return cy+r*sc;},rf=o.rf;
  function rect(a,bv,c1,d,cls){return '<rect x="'+fx(a)+'" y="'+fx(c1)+'" width="'+fx(bv-a)+'" height="'+fx(d-c1)+'" '+cls+'/>';}
  var hs='fill="url(#'+hid+')" class="inks" stroke-width="1.4"',tt='fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="1.4"';
  if(ring){s+=rect(x0,x1,m(Ro),m(rf),hs)+rect(x0,x1,m(rf),m(o.ra),tt)+rect(x0,x1,n(o.ra),n(rf),tt)+rect(x0,x1,n(rf),n(Ro),hs)+ln(x0,m(o.ra),x0,n(o.ra))+ln(x1,m(o.ra),x1,n(o.ra));}
  else{var ri=g.hub?g.hub.ds/2:0;s+=rect(x0,x1,m(o.ra),m(rf),tt)+rect(x0,x1,n(rf),n(o.ra),tt);
    if(g.web){var xc0=x0+(b-g.web.c)/2*sc,xc1=x1-(b-g.web.c)/2*sc,rh=g.hub.dh/2,ro=g.web.rin,p=g.web;[[m(rf),m(ro),m(ro),m(p.pcd/2+p.hole/2),m(p.pcd/2-p.hole/2),m(rh),m(rh),m(ri+(g.hub.k.t2||0))],[n(ro),n(rf),n(p.pcd/2+p.hole/2),n(ro),n(rh),n(p.pcd/2-p.hole/2),n(ri),n(rh)]].forEach(function(q,j){s+=rect(x0,x1,q[0],q[1],hs)+rect(xc0,xc1,q[2],q[3],hs)+rect(xc0,xc1,q[4],q[5],hs)+rect(x0,x1,q[6],q[7],hs);});}
    else s+=rect(x0,x1,m(rf),m(ri+(g.hub?g.hub.k.t2:0)),hs)+rect(x0,x1,n(ri),n(rf),hs);
    if(ri)s+=ln(x0,m(ri),x0,n(ri))+ln(x1,m(ri),x1,n(ri));}
  if(o.beta>0&&!ring){var tb=Math.tan(o.beta*R)*(g.hand=='R'?1:-1),yy=[-0.35,0,0.35];yy.forEach(function(q){var y=cy+q*o.ra*sc,h=b*sc;if(g.type=='herringbone')s+='<path d="M'+fx(x0)+','+fx(y+h/2*tb/2)+' L'+fx((x0+x1)/2)+','+fx(y-h/2*tb/2)+' L'+fx(x1)+','+fx(y+h/2*tb/2)+'" fill="none" stroke="'+c[1]+'" stroke-width="1"/>';else s+=ln(x0,y+h*tb/2,x1,y-h*tb/2,c[1],1);});}
  s+=ln(x0-14,cy,x1+14,cy,DWC.gray,.8,'9,3,2,3')+ln(x0-8,m(o.rp),x1+8,m(o.rp),DWC.gray,.8,'9,3,2,3')+ln(x0-8,n(o.rp),x1+8,n(o.rp),DWC.gray,.8,'9,3,2,3');
  /* dimensions */
  var yb=cy+Ro*sc+30;s+=ln(x0,n(Ro),x0,yb+5,DWC.gray,.7)+ln(x1,n(Ro),x1,yb+5,DWC.gray,.7)+dimLine(ar,x0,yb,x1,yb,'',0)+tx((x0+x1)/2,yb+17,'b = '+tr0(b,2),null,13,'middle');
  var DD=ring?[['OD of ring',g.ring.Do],['Root Ø',g.df],['Pitch Ø',g.d],['Tip Ø',g.da]]:g.kind=='wheel'?[['Largest OD',g.w.de2],['Throat Ø',g.da],['Pitch Ø',g.d],['Root Ø',g.df]]:[['OD',g.da],['Pitch Ø',g.d],['Root Ø',g.df]],xd=x1+26;
  DD.forEach(function(q,j){var X=xd+j*30,r=q[1]/2;s+=ln(x1,m(r),X+4,m(r),DWC.gray,.6)+ln(x1,n(r),X+4,n(r),DWC.gray,.6)+dimLine(ar,X,m(r),X,n(r),'',0);s+='<g transform="rotate(-90 '+fx(X-5)+' '+fx(cy)+')">'+tx(X-5,cy,q[0]+' '+f(q[1],2),null,12,'middle')+'</g>';});
  if(g.hub){s+=tx(cx,cy+g.hub.ds/2*sc+16,'Ø'+tr0(g.hub.ds)+', key '+g.hub.k.b+' × '+f(g.hub.k.t2,1),null,12,'middle');}
  s+=tx(20,28,g.name,c[1],17,'start','bold')+tx(20,47,'z = '+g.z+',  m = '+tr0(g.m)+',  α = '+f(o.aln*D,0)+'°'+(o.beta?',  β = '+f(o.beta,2)+'° '+(g.hand=='R'?'right hand':'left hand'):'')+(Math.abs(o.x||0)>1e-9?',  x = '+f(o.x,3):''),null,13);
  s+=tx(20,H-14,'Dash dot: pitch circle.  Dotted: base circle.  Hatched: cut metal.',null,11.5)+tx(W-14,H-14,'Drawn by UR Gears 3.0',DWC.gray,11.5,'end');return s+'</svg>';}
function hatch(id){return '<defs><pattern id="'+id+'" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" class="holes"/><line x1="0" y1="0" x2="0" y2="7" class="inks" stroke-width=".8"/></pattern></defs>';}
/* the W1 to W4 picture */
function drawGap(g){
  var o=g.geo;if(!o.theta)return drawTrap(g);
  var W=760,H=430,rl=o.inner?o.ra:Math.min(o.rf,o.rb),rh=o.inner?o.rf:o.rx,c=col(0),h=rh-rl,wmax=0;g.W.forEach(function(w){wmax=Math.max(wmax,w.W);});
  var sc=Math.min(290/h,330/wmax),cx=300,top=70,cy=top+rh*sc,ar=nextId(),s=svgOpen(W,H)+arrowDefs(ar),cid=nextId();
  function P(r,a){return [cx+r*sc*Math.sin(a),cy-r*sc*Math.cos(a)];}function pt(r,a){var p=P(r,a);return fx2(p[0])+','+fx2(p[1]);}
  s+='<clipPath id="'+cid+'"><rect x="0" y="20" width="505" height="'+(H-60)+'"/></clipPath><g clip-path="url(#'+cid+')">';
  /* metal around the gap */
  var pts=[],i,N=14,r0=o.inner?o.ra:Math.max(o.rb,o.rf),r1=o.inner?o.rf:o.ra,tb=[],am=Math.min(PI/o.z*1.9,1),rin=o.inner?o.rf+h*0.5:rl-h*0.35;for(i=0;i<=N;i++){var r=r0+(r1-r0)*i/N;tb.push([r,o.theta(r)]);}if(!o.inner&&o.radial)tb.unshift([o.rf,o.phi]);
  var tip=o.inner?tb[0]:tb[tb.length-1],bot=o.inner?tb[tb.length-1]:tb[0],seq=(o.inner?tb.slice():tb.slice().reverse()),d='M'+pt(rin,-am);
  function arc(r,a0,a1){for(var j=0;j<=10;j++)d+=' L'+pt(r,a0+(a1-a0)*j/10);}
  arc(tip[0],-am,-tip[1]);seq.forEach(function(p){d+=' L'+pt(p[0],-p[1]);});arc(bot[0],-bot[1],bot[1]);seq.reverse().forEach(function(p){d+=' L'+pt(p[0],p[1]);});arc(tip[0],tip[1],am);arc(rin,am,-am);
  s+='<path d="'+d+' Z" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="2"/>';
  g.W.forEach(function(w,k){var a=am,e='M'+pt(w.r,-a);for(var j=1;j<=16;j++)e+=' L'+pt(w.r,-a+2*a*j/16);s+='<path d="'+e+'" fill="none" stroke="'+[DWC.red,'#6b7680',DWC.gray,DWC.blue][k]+'" stroke-width="1" stroke-dasharray="'+['','9,3,2,3','2,3',''][k]+'"/>';});
  s+='</g>'+ln(cx,30,cx,H-34,DWC.gray,.8,'9,3,2,3')+tx(cx,24,'middle of the gap (Y axis)',null,11.5,'middle');
  var ys=[],cls=[DWC.red,'#2ea65c','#8a6d1d',DWC.blue];g.W.forEach(function(w,k){var y=cy-w.y*sc;ys.push({y:y,t:y,k:k,off:y>H-36||y<20});});var ord=ys.filter(function(q){return !q.off;}).sort(function(a,b){return a.y-b.y;});for(i=0;i<ord.length;i++){if(i&&ord[i].t<ord[i-1].t+42)ord[i].t=ord[i-1].t+42;}
  var over=ord[ord.length-1].t-(H-62);if(over>0)ord.forEach(function(q){q.t-=over;});
  g.W.forEach(function(w,k){if(ys[k].off)return;var y=ys[k].y,x=w.x*sc,ly=ys[k].t;s+='<line x1="'+fx(cx-x)+'" y1="'+fx(y)+'" x2="'+fx(cx+x)+'" y2="'+fx(y)+'" stroke="'+cls[k]+'" stroke-width="2.6"/>'+cr(cx-x,y,4,cls[k],1.6,'','#fff')+cr(cx+x,y,4,cls[k],1.6,'','#fff');
    s+='<path d="M'+fx(cx+x+5)+','+fx(y)+' L520,'+fx(ly)+' L540,'+fx(ly)+'" fill="none" stroke="'+cls[k]+'" stroke-width="1"/>'+tx(546,ly,w.k+' = '+f(w.W,3)+' mm',cls[k],16,'start','bold')+tx(546,ly+15,w.name,null,11.5);});
  return s+tx(14,H-10,o.inner?'Tooth space of the ring. Teeth point inward.':'Each width is measured straight across the gap on its own circle.',null,11.5)+'</svg>';}
function drawTrap(g){var W=760,H=300,w=g.W,p=g.kind=='rack'?g.rk.p:g.w.px,h=w[0].y-w[2].y,sc=Math.min(440/(p*3),150/h),cx=290,y0=90,c=col(0),s=svgOpen(W,H),Y=function(k){return y0+(w[0].y-w[k].y)*sc;};
  var d='M'+fx(cx-1.5*p*sc)+','+fx(Y(2)+50),k,xs=[-1,0,1];d+=' L'+fx(cx-1.5*p*sc)+','+fx(Y(0));xs.forEach(function(q){var X=cx+q*p*sc;d+=' L'+fx(X-w[0].x*sc)+','+fx(Y(0))+' L'+fx(X-w[2].x*sc)+','+fx(Y(2))+' L'+fx(X+w[2].x*sc)+','+fx(Y(2))+' L'+fx(X+w[0].x*sc)+','+fx(Y(0));});d+=' L'+fx(cx+1.5*p*sc)+','+fx(Y(0))+' L'+fx(cx+1.5*p*sc)+','+fx(Y(2)+50)+' Z';
  s+='<path d="'+d+'" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="1.8"/>'+ln(cx-1.5*p*sc-10,Y(1),cx+1.5*p*sc+10,Y(1),DWC.gray,1,'9,3,2,3');var cls=[DWC.red,'#2ea65c',DWC.blue];
  w.forEach(function(q,i){s+='<line x1="'+fx(cx-q.x*sc)+'" y1="'+fx(Y(i))+'" x2="'+fx(cx+q.x*sc)+'" y2="'+fx(Y(i))+'" stroke="'+cls[i]+'" stroke-width="2.8"/>'+tx(600,96+i*44,q.k+' = '+f(q.W,3)+' mm',cls[i],16,'start','bold')+tx(600,111+i*44,q.name,null,11.5);});
  var ar=nextId();s+=arrowDefs(ar)+dimLine(ar,cx,Y(0)-24,cx+p*sc,Y(0)-24,'pitch '+f(p,3),-6);return s+tx(14,H-10,g.kind=='rack'?'Front face of the rack.':'Cut along the worm axis.',null,11.5)+'</svg>';}
function drawBevel(g){var q=g.bev,bg=g.bg,W=900,H=520,Re=bg.Re,k=(Re-g.b)/Re,dl=q.delta,c=col(0),ar=nextId(),hid=nextId();
  var A=[Re*Math.cos(dl)-q.ha*Math.sin(dl),q.da/2],B=[Re*Math.cos(dl)+q.hf*Math.sin(dl),q.df/2],C1=[A[0]*k,A[1]*k],E1=[B[0]*k,B[1]*k],back=B[0]+Math.max(g.m*2,q.d*0.08),ds=g.hub.ds/2,rh=Math.min(g.hub.dh/2,q.df/2-g.m*0.5);
  var tw=Math.max(back*1.05,10),sc=Math.min(420/(q.da),520/tw),x0=90,cy=280,s=svgOpen(W,H)+arrowDefs(ar)+hatch(hid);function X(x){return x0+x*sc;}function p(a,sg){return fx(X(a[0]))+','+fx(cy-sg*a[1]*sc);}
  [1,-1].forEach(function(sg){s+='<path d="M'+[A,B,E1,C1].map(function(z){return p(z,sg);}).join(' L')+' Z" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="1.6"/><path d="M'+[E1,B,[back,B[1]],[back,ds],[E1[0],ds]].map(function(z){return p(z,sg);}).join(' L')+' Z" fill="url(#'+hid+')" class="inks" stroke-width="1.4"/>'+ln(X(0),cy,X(A[0]),cy-sg*A[1]*sc,DWC.red,.8,'5,4')+ln(X(0),cy,X(Re*Math.cos(dl)),cy-sg*q.d/2*sc,DWC.gray,1,'9,3,2,3')+ln(X(0),cy,X(B[0]),cy-sg*B[1]*sc,DWC.blue,.8,'5,4');});
  s+=ln(X(0)-30,cy,X(back)+30,cy,DWC.gray,.9,'9,3,2,3')+cr(X(0),cy,4,DWC.red,1.6,'','#fff')+tx(X(0),cy+22,'apex 0,0',null,12,'middle');
  var xr=X(back)+40;[['OD',q.da],['Pitch Ø',q.d],['Bore',ds*2]].forEach(function(e,j){var x=xr+j*34;s+=ln(X(A[0]),cy-e[1]/2*sc,x+4,cy-e[1]/2*sc,DWC.gray,.6)+ln(X(A[0]),cy+e[1]/2*sc,x+4,cy+e[1]/2*sc,DWC.gray,.6)+dimLine(ar,x,cy-e[1]/2*sc,x,cy+e[1]/2*sc,'',0)+'<g transform="rotate(-90 '+fx(x-5)+' '+cy+')">'+tx(x-5,cy,e[0]+' '+f(e[1],2),null,12,'middle')+'</g>';});
  var tX=W-14;[['Tip cone',q.dla],['Pitch cone',q.delta],['Root cone',q.dlf]].forEach(function(e,j){s+=tx(tX,70+j*20,e[0]+' '+f(e[1]*D,3)+'°',[DWC.red,null,DWC.blue][j],13,'end');});s+=tx(tX,134,'Cone distance '+f(Re,3)+' mm',null,13,'end')+tx(tX,154,'Face width '+f(g.b,2)+' mm',null,13,'end');
  return s+tx(20,28,g.name,c[1],17,'start','bold')+tx(20,47,'z = '+g.z+',  m = '+tr0(g.m)+',  α = '+f(bg.aln*D,0)+'°',null,13)+tx(20,H-12,'Cut through the axis.',null,11.5)+'</svg>';}
function drawWorm(g){var w=g.w,W=900,H=380,c=col(0),sc=Math.min(560/w.Lw,200/w.da1),x0=150,cy=200,L=w.Lw*sc,s=svgOpen(W,H),ar=nextId(),q=g.W,p=w.px*sc,sh=Math.min(w.df1,w.d1)*0.42*sc,cid=nextId();s+=arrowDefs(ar);
  var off=(g.hand=='R'?1:-1)*w.pz*sc/2,xg=[],k;for(k=-3;k*p<L+4*p;k++)xg.push(x0+(k+0.5)*p);
  s+='<rect x="'+(x0-70)+'" y="'+fx(cy-sh)+'" width="'+fx(L+140)+'" height="'+fx(2*sh)+'" class="holes inks" stroke-width="1.4"/><clipPath id="'+cid+'"><rect x="'+x0+'" y="0" width="'+fx(L)+'" height="'+H+'"/></clipPath><g clip-path="url(#'+cid+')"><rect x="'+x0+'" y="'+fx(cy-w.df1/2*sc)+'" width="'+fx(L)+'" height="'+fx(w.df1*sc)+'" fill="'+c[0]+'"/>';
  for(k=0;k<xg.length-1;k++){var a=xg[k]+q[0].x*sc,b=xg[k+1]-q[0].x*sc,a2=xg[k]+q[2].x*sc,b2=xg[k+1]-q[2].x*sc,t=cy-w.da1/2*sc,r=cy-w.df1/2*sc,B=cy+w.da1/2*sc,rb=cy+w.df1/2*sc;
    s+='<path d="M'+[a2,r,a,t,b,t,b2,r].map(fx).join(' ').replace(/(\S+) (\S+)/g,'$1,$2').replace(/ /g,' L')+' L'+fx(b2+off)+','+fx(rb)+' L'+fx(b+off)+','+fx(B)+' L'+fx(a+off)+','+fx(B)+' L'+fx(a2+off)+','+fx(rb)+' Z" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="1.3"/>';}
  s+='</g>'+ln(x0-90,cy,x0+L+90,cy,DWC.gray,.9,'9,3,2,3')+ln(x0,cy-w.d1/2*sc,x0+L,cy-w.d1/2*sc,DWC.gray,.8,'9,3,2,3');
  var yb=cy+w.da1/2*sc+34;s+=dimLine(ar,x0,yb,x0+L,yb,'thread length '+f(w.Lw,1),-6);[['OD',w.da1],['Pitch Ø',w.d1],['Root Ø',w.df1]].forEach(function(e,j){var x=x0+L+92+j*30;s+=dimLine(ar,x,cy-e[1]/2*sc,x,cy+e[1]/2*sc,'',0)+'<g transform="rotate(-90 '+fx(x-5)+' '+cy+')">'+tx(x-5,cy,e[0]+' '+f(e[1],2),null,12,'middle')+'</g>';});
  return s+tx(20,28,g.name,c[1],17,'start','bold')+tx(20,47,'starts = '+g.z+',  m = '+tr0(g.m)+',  lead = '+f(w.pz,3)+' mm,  lead angle '+f(w.gam*D,2)+'° '+(g.hand=='R'?'right hand':'left hand'),null,13)+'</svg>';}
function drawRack(g){var r=g.rk,W=900,H=330,c=col(0),n=Math.min(7,r.N),sc=Math.min(560/(n*r.p),150/r.Hr),x0=60,y0=110,s=svgOpen(W,H),ar=nextId(),q=g.W,d='M'+x0+','+fx(y0+r.Hr*sc)+' L'+x0+','+y0,k;s+=arrowDefs(ar);
  for(k=0;k<n;k++){var X=x0+(k+0.5)*r.p*sc;d+=' L'+fx(X-q[0].x*sc)+','+y0+' L'+fx(X-q[2].x*sc)+','+fx(y0+2.25*g.m*sc)+' L'+fx(X+q[2].x*sc)+','+fx(y0+2.25*g.m*sc)+' L'+fx(X+q[0].x*sc)+','+y0;}
  var xe=x0+n*r.p*sc;d+=' L'+fx(xe)+','+y0+' L'+fx(xe)+','+fx(y0+r.Hr*sc)+' Z';s+='<path d="'+d+'" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="1.6"/>'+ln(x0-10,y0+g.m*sc,xe+10,y0+g.m*sc,DWC.gray,.9,'9,3,2,3');
  s+=dimLine(ar,x0+r.p*sc/2,y0-18,x0+r.p*sc*1.5,y0-18,'p = '+f(r.p,3),-6)+dimLine(ar,xe+24,y0,xe+24,y0+r.Hr*sc,'',0)+tx(xe+32,y0+r.Hr*sc/2,'H = '+f(r.Hr,1),null,12);var bx=720;s+='<rect x="'+bx+'" y="'+y0+'" width="'+fx(Math.min(140,g.b*sc))+'" height="'+fx(r.Hr*sc)+'" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="1.6"/>'+tx(bx+Math.min(140,g.b*sc)/2,y0+r.Hr*sc+20,'b = '+f(g.b,1),null,12,'middle');
  return s+tx(20,28,g.name,c[1],17,'start','bold')+tx(20,47,'m = '+tr0(g.m)+',  '+r.N+' teeth,  length '+f(r.Lr,2)+' mm  (first '+n+' teeth shown)',null,13)+'</svg>';}

/* ---------- meshing gears in a line, any number ---------- */
function drawTrain(meshes,names){
  var g=[meshes[0].g[0]].concat(meshes.map(function(m){return m.g[1];})),tot=g[0].ra,x=[0],i,rm=0;meshes.forEach(function(m){x.push(x[x.length-1]+m.a);});tot+=x[x.length-1]+g[g.length-1].ra;g.forEach(function(o){rm=Math.max(rm,o.ra);});
  var W=900,sc=Math.min((W-50)/tot,360/(2*rm)),H=Math.max(230,2*rm*sc+110),cy=40+rm*sc,x0=(W-tot*sc)/2+g[0].ra*sc,s,ar=nextId(),rot=0,ids=[];s=svgOpen(W,Math.round(H))+arrowDefs(ar);
  g.forEach(function(o,k){if(k){var p=g[k-1],pA=((0-rot)*p.z/(2*PI))%1;rot=PI-(0.5-pA)*2*PI/o.z;}var cx=x0+x[k]*sc,id=nextId(),c=col(k);ids.push([id,cx]);
    s+='<g id="'+id+'"><path d="'+gearPath(o,sc,cx,cy,rot,nres(o.z))+'" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="1.5"/><circle cx="'+fx(cx)+'" cy="'+fx(cy)+'" r="'+fx(Math.max(3,o.rf*sc*0.18))+'" class="holes inks" stroke-width="1"/><line x1="'+fx(cx+o.rf*sc*.22)+'" y1="'+fx(cy)+'" x2="'+fx(cx+o.rf*sc*0.8)+'" y2="'+fx(cy)+'" stroke="'+c[1]+'" stroke-width="1.6"/></g>'+cr(cx,cy,o.rp*sc,DWC.gray,.9,'9,3,2,3');});
  var yb=cy+rm*sc+24;g.forEach(function(o,k){var cx=x0+x[k]*sc;s+=ln(cx,cy+6,cx,yb+5,DWC.gray,.6,'3,3')+tx(cx,cy-o.ra*sc-8,(names&&names[k]||'z')+' '+o.z,col(k)[1],13,'middle','bold');if(k)s+=dimLine(ar,x0+x[k-1]*sc,yb,cx,yb,'',0)+tx((x0+x[k-1]*sc+cx)/2,yb+16,f(meshes[k-1].a,2),null,12.5,'middle');});
  s+=tx(W/2,H-8,'Centre distances in mm. Drawn to scale with the real tooth shape and backlash.',null,11.5,'middle')+'</svg>';
  return {svg:s,upd:function(phi){var a=phi;ids.forEach(function(q,k){if(k)a=-a*g[k-1].z/g[k].z;setRot(q[0],a,q[1],cy);});}};}
/* shafts and gears seen from the side */
function drawBox(res){
  var st=res.stages,n=st.length,W=900,rows=n+1,sh=[],x=250,y=0,i,ys=[0],k,cyl=st.every(function(q){return q.kind=='cyl';});
  function R1(q,j){return q.kind=='cyl'?q.g[j].rp:q.kind=='bevel'?q.g[j].d/2:q.kind=='worm'?(j?q.w.d2/2:q.w.d1/2):q.kind=='rack'?(j?6:q.g[0].rp):q.kind=='int'?(j?q.ring.r:q.g[0].rp):(j?q.ring.r:q.g[0].rp);}
  var hs=st.map(function(q){return Math.max(q.a,1);}),tot=hs.reduce(function(a,b){return a+b;},0),top=R1(st[0],0),bot=R1(st[n-1],1),sc=Math.min(330/(tot+top+bot),2.2),mg=60,gap=Math.max(0,0);
  ys[0]=mg+top*sc;for(i=0;i<n;i++)ys.push(ys[i]+Math.max(st[i].a*sc,64));var H=Math.round(ys[n]+bot*sc+50);for(i=0;i<n;i++)if(ys[i]+R1(st[i],1)*sc*0>H)H+=20;var s='',cw=(W-420)/n,ci=0;
  st.forEach(function(q,j){H=Math.max(H,ys[j+1]+R1(q,1)*sc+44);});
  var up=0;st.forEach(function(q,j){up=Math.min(up,ys[j+1]-R1(q,1)*sc-14);});if(up<0){ys=ys.map(function(v){return v-up+24;});H+=-up+24;}
  s=svgOpen(W,Math.round(H));ys.forEach(function(v,j){if(res.shafts[j]&&res.shafts[j].line)return;var a=j==0?150:250+(j-1)*cw-30,b=j==n?W-150:250+j*cw+ (cyl?70:60);s+='<line x1="'+fx(a)+'" y1="'+fx(v)+'" x2="'+fx(b)+'" y2="'+fx(v)+'" class="inks" stroke-width="5" stroke-linecap="round"/>';
    [a+14,b-14].forEach(function(z){s+='<rect x="'+fx(z-6)+'" y="'+fx(v-10)+'" width="12" height="20" class="holes inks" stroke-width="1.2"/><path d="M'+fx(z-6)+','+fx(v-10)+' L'+fx(z+6)+','+fx(v+10)+' M'+fx(z+6)+','+fx(v-10)+' L'+fx(z-6)+','+fx(v+10)+'" class="inks" stroke-width=".8" fill="none"/>';});
    var t=res.shafts[j]&&res.load?f(res.shafts[j].n,1)+' rpm, '+f(res.shafts[j].T,1)+' N·m':'';s+=j==0?tx(12,v-4,'Input shaft',null,13,'start','bold')+tx(12,v+13,t,null,11.5):j==n?tx(W-12,v-4,'Output shaft',null,13,'end','bold')+tx(W-12,v+13,t,null,11.5,'end'):tx(b+10,v-3,'Shaft '+(j+1),null,12.5,'start','bold')+tx(b+10,v+13,t,null,11.5);});
  st.forEach(function(q,j){var X=250+j*cw+20,bw=Math.max(16,Math.min(46,q.b*sc)),a=ys[j],b=ys[j+1],c=[col(j*2),col(j*2+1)],r1=R1(q,0)*sc,r2=R1(q,1)*sc;
    function rc(y,r,cc,lab,dn){return '<rect x="'+fx(X-bw/2)+'" y="'+fx(y-r)+'" width="'+fx(bw)+'" height="'+fx(2*r)+'" fill="'+cc[0]+'" stroke="'+cc[1]+'" stroke-width="1.8"/>'+(q.kind=='cyl'&&q.G.beta>0?ln(X-bw/2+2,y+r*.3,X+bw/2-2,y-r*.3,cc[1],1):'')+tx(X,y+(dn?r+15:-r-6),lab,cc[1],12.5,'middle','bold');}
    if(q.kind=='rack')s+=rc(a,r1,c[0],'pinion z '+q.G.z1)+'<rect x="'+fx(X-120)+'" y="'+fx(a+r1+1)+'" width="240" height="14" fill="'+c[1][0]+'" stroke="'+c[1][1]+'" stroke-width="1.8"/>'+tx(X+126,a+r1+13,'rack',c[1][1],12.5);
    else s+=rc(a,r1,c[0],(q.kind=='worm'?'worm ':'z ')+(q.kind=='planet'?q.G.zs:q.G.z1))+rc(b,r2,c[1],(q.kind=='worm'?'wheel ':q.kind=='int'?'ring ':q.kind=='planet'?'ring ':'z ')+(q.kind=='planet'?q.zr:q.G.z2),1);
    s+=tx(X-bw/2-8,(a+b)/2-1,'i = '+(q.ratio?f(q.ratio,3):'–'),null,11.5,'end')+tx(X-bw/2-8,(a+b)/2+13,'a = '+f(q.a,2),null,11.5,'end');});
  return s+tx(W/2,H-10,'Layout seen from the side. '+(cyl?'Heights are to scale.':'Worm, bevel and planetary stages are shown in simple form.'),null,11.5,'middle')+'</svg>';}
/* small pictures for the steps */
function stepFig(g,k){var W=220,H=170,o=g.geo,c=col(0),s=svgOpen(W,H),cx=110,cy=85,sc;if(!k)return '';
  if(g.kind=='bevel'&&k!='gap')k='bevel';if(k=='bevel'||k=='worm'||k=='rack'||!o.theta){if(k=='rack'||g.kind=='rack'||g.kind=='worm'){return s+'<path d="M15,140 L15,60 L35,60 L45,110 L70,110 L80,60 L105,60 L115,110 L140,110 L150,60 L175,60 L185,110 L205,110 L205,140 Z" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="2"/><line x1="80" y1="60" x2="36" y2="60" stroke="'+DWC.red+'" stroke-width="3"/><line x1="8" y1="82" x2="212" y2="82" stroke="'+DWC.gray+'" stroke-width="1" stroke-dasharray="9,3,2,3"/></svg>';}
    return s+'<path d="M20,85 L150,20 L165,45 L165,85 Z M20,85 L150,150 L165,125 L165,85 Z" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="2"/><line x1="8" y1="85" x2="210" y2="85" stroke="'+DWC.gray+'" stroke-dasharray="9,3,2,3"/></svg>';}
  var z=Math.round(o.z),oo=o;
  if(k=='gap'){var h=(o.inner?o.rf-o.ra:o.rx-o.rf),w=o.inner?g.W[0].W:2*o.rx*Math.sin(o.theta(o.rx));sc=Math.min(105/h,120/w);var ty=30;cy=ty+(o.inner?o.rf:o.rx)*sc;var p=gapPts(g),L=p.map(function(q){return fx2(cx+q[0]*sc)+','+fx2(cy-q[1]*sc);}),Rr=p.slice().reverse().map(function(q){return fx2(cx-q[0]*sc)+','+fx2(cy-q[1]*sc);});
    s+='<path d="M'+L.concat(Rr).join(' L')+' Z" fill="rgba(217,72,59,.12)" stroke="'+DWC.red+'" stroke-width="2"/>';var a='M';for(var j=-10;j<=10;j++){var t=j/10*95/(o.ra*sc);a+=(j>-10?' L':'')+fx2(cx+o.ra*sc*Math.sin(t))+','+fx2(cy-o.ra*sc*Math.cos(t));}return s+'<path d="'+a+'" fill="none" stroke="'+c[1]+'" stroke-width="1.6"/>'+ln(cx,12,cx,160,DWC.gray,.9,'9,3,2,3')+'</svg>';}
  if(o.inner){sc=74/(g.ring.Do/2);var n0=k=='blank'?0:k=='cut1'?1:z;s+='<path fill-rule="evenodd" d="'+partPath(o,sc,cx,cy,n0)+' M'+(cx-74)+','+cy+' a74,74 0 1 0 148,0 a74,74 0 1 0 -148,0 Z" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="1.6"/>';return s+'</svg>';}
  sc=72/o.ra;s+='<path d="'+partPath(o,sc,cx,cy,k=='blank'||k=='helix'?0:k=='cut1'?1:z)+'" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="1.6"/>';
  if(k=='helix'){s=svgOpen(W,H)+'<ellipse cx="60" cy="85" rx="24" ry="66" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="1.8"/><path d="M60,19 L160,19 A24,66 0 0 1 160,151 L60,151" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="1.8"/><path d="M60,19 C95,22 130,'+(g.hand=='R'?'34 176,52':'14 176,40')+'" fill="none" stroke="'+DWC.red+'" stroke-width="3"/>';}
  if(k=='bore'||k=='full'&&g.hub||k=='web')s+=hub(cx,cy,sc,g.hub);if(k=='web'&&g.web){var w2=g.web;s+=cr(cx,cy,w2.rin*sc,null,1)+cr(cx,cy,g.hub.dh/2*sc,null,1);for(j=0;j<w2.n;j++){t=2*PI*(j+0.5)/w2.n;s+='<circle cx="'+fx(cx+w2.pcd/2*sc*Math.sin(t))+'" cy="'+fx(cy-w2.pcd/2*sc*Math.cos(t))+'" r="'+fx(w2.hole/2*sc)+'" class="holes inks"/>';}}
  return s+ln(cx-82,cy,cx+82,cy,DWC.gray,.7,'9,3,2,3')+ln(cx,cy-82,cx,cy+82,DWC.gray,.7,'9,3,2,3')+'</svg>';}
/* list of drawings for a result: [{t, svg, upd}] */
function drawings(res){var a=[],G=res.gears;
  if(res.chain)a.push(mixT('Gears together',drawTrain(res.chain,G.map(function(g,i){return 'z';}))));
  else if(res.view!='single'||res.type=='planetary')res.stages.forEach(function(q,k){a.push(mixT(res.stages.length>1?'Stage '+(k+1):'Gears together',q.kind=='cyl'?drawTrain([q]):meshFor(q)));});
  if(res.stages.length>1)a.unshift({t:'Gearbox layout',svg:drawBox(res)});
  G.forEach(function(g,i){a.push({t:G.length>1?g.name.replace(/ \(.*/,''):'Gear drawing',svg:drawGear(g,i),gear:i});a.push({t:(G.length>1?g.name.replace(/ \(.*/,'')+': ':'')+'tooth gap '+(g.geo.theta?'W1 to W4':'widths'),svg:drawGap(g),gear:i});});return a;}
function mixT(t,m){return {t:t,svg:m.svg,upd:m.upd};}
/* dimension line with its own arrow heads (works the same in PDF) */
dimLine=function(id,x1,y1,x2,y2,label,off,c){var dx=x2-x1,dy=y2-y1,L=Math.sqrt(dx*dx+dy*dy)||1,ux=dx/L,uy=dy/L,h=Math.min(8,L/3),nx=-uy,ny=ux;
  function hd(x,y,s){return '<path d="M'+fx2(x)+','+fx2(y)+' L'+fx2(x+s*ux*h+nx*h*.32)+','+fx2(y+s*uy*h+ny*h*.32)+' L'+fx2(x+s*ux*h-nx*h*.32)+','+fx2(y+s*uy*h-ny*h*.32)+' Z" class="inkf"/>';}
  return '<line x1="'+fx(x1)+'" y1="'+fx(y1)+'" x2="'+fx(x2)+'" y2="'+fx(y2)+'" class="inks" stroke-width="1"/>'+hd(x1,y1,1)+hd(x2,y2,-1)+(label?tx((x1+x2)/2+nx*(off||0),(y1+y2)/2+ny*(off||0),label,c,12,'middle'):'');};
