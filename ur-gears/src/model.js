/* ================= UR Gears 3.0: geometry, arrangements and design ================= */
var CYL={spur:'spur',helical:'helical',herringbone:'herring'};
var GCOL=[['rgba(46,166,92,.22)','#2ea65c'],['rgba(66,133,214,.22)','#4285d6'],['rgba(224,154,38,.20)','#c98414'],['rgba(155,89,182,.20)','#9b59b6'],['rgba(23,162,184,.20)','#17a2b8'],['rgba(217,72,59,.18)','#d9483b']];
var RHO=7.85e-6;
function fr(a,b){return '[['+a+'|'+b+']]';}
/* one worked calculation: label, symbol, formula, numbers put in, value, unit, digits */
function C(l,s,fm,q,v,u,dg){return {l:l,s:s,f:fm||'',q:q||'',v:v,u:u||'',dg:dg===undefined?3:dg};}
function val(c){return typeof c.v=='number'?f(c.v,c.dg):(c.v===undefined||c.v===null?'–':String(c.v));}
function tr0(x,n){var s=f(x,n===undefined?4:n);return s.indexOf('.')>0?s.replace(/0+$/,'').replace(/\.$/,''):s;}
function nearMod(m){var b=STDM[0],i;for(i=0;i<STDM.length;i++)if(Math.abs(STDM[i]-m)<Math.abs(b-m))b=STDM[i];return b;}
function E(m){var e=new Error(m);e.user=true;return e;}

/* ---------- involute gear with helix and profile shift, transverse section ---------- */
function cylGeo(I){
  var aln=I.aln*R,be=(I.beta||0)*R,cb=Math.cos(be),z=I.z,mn=I.mn,x=I.x||0,hfc=I.hfc||1.25;
  var mt=mn/cb,d=mt*z,rp=d/2,ra=rp+mn*(1+x),rf=rp-mn*(hfc-x),at=Math.atan(Math.tan(aln)/cb),rb=rp*Math.cos(at),bb=Math.asin(Math.sin(be)*Math.cos(aln));
  var a=I.a>0?I.a:d,B=I.bm===0?{jnISO:(2/3)*(0.06+0.0005*a+0.03*mn),jn:0,jt:0}:backlash(a,mn,aln,cb,I.bm,I.kb,I.jm);
  var jt=B.jt,dpsi=(jt/2)/d,psp=(PI/2+2*x*Math.tan(aln))/z,psb=psp+inv(at),i,circ=[];
  var o={kind:'cyl',mn:mn,mt:mt,z:z,x:x,beta:I.beta||0,aln:aln,at:at,bb:bb,cb:cb,d:d,da:2*ra,df:2*rf,db:2*rb,rp:rp,ra:ra,rf:rf,rb:rb,a:a,jnISO:B.jnISO,jn:B.jn,jt:jt,dpsi:dpsi,psp:psp,psb:psb,invA:inv(at),
    ha:mn*(1+x),hf:mn*(hfc-x),h:mn*(1+hfc),pt:PI*mt,pn:PI*mn,pb:PI*mt*Math.cos(at),pbn:PI*mn*Math.cos(aln),px:be>0?PI*mt/Math.tan(be):null,L:be>0?PI*d/Math.tan(be):null,
    zmin:2*cb*(1-x)/sq(Math.sin(at)),xmin:1-z*sq(Math.sin(at))/(2*cb),hfc:hfc,hand:I.hand||'R'};
  o.theta=function(r){return PI/z-psb+dpsi+(r>rb?inv(Math.acos(rb/r)):0);}; /* half gap angle, with backlash */
  var defs=[['t',ra],['d',rp],['b',rb],['r',rf]];
  for(i=0;i<4;i++){var r=defs[i][1],has=r>=rb-1e-9,ar=has?Math.acos(Math.min(1,rb/r)):null,ia=has?inv(ar):0;
    var thC=PI/z-psb+dpsi+ia,thT=PI/z-psb+ia,psT=psb-ia,psC=psT-dpsi,Dd=2*r;
    circ.push({k:defs[i][0],r:r,D:Dd,ar:ar,ia:has?ia:null,psT:psT,psC:psC,thT:thT,thC:thC,CT:Dd*Math.sin(PI/z),XT:Dd*Math.sin(psT),WT:Dd*Math.sin(thT),XC:Dd*Math.sin(psC),WC:Dd*Math.sin(thC),
      sT:Dd*psT,sC:Dd*psC,eT:PI*Dd/z-Dd*psT,eC:PI*Dd/z-Dd*psC,x:r*Math.sin(thC),y:r*Math.cos(thC),xT:r*Math.sin(thT),yT:r*Math.cos(thT)});}
  o.circ=circ;o.tipT=circ[0].sC;
  /* equation driven curve of the gap flank, gap centred on the Y axis */
  o.phi=PI/z-psb+dpsi;o.t1=rf>rb?Math.sqrt(sq(rf/rb)-1):0;o.rx=ra+Math.max(0.3*mn,0.5);o.t2=Math.sqrt(sq(o.rx/rb)-1);o.radial=rf<rb-1e-6;
  /* span over k teeth */
  var zp=z*inv(at)/inv(aln),k=Math.max(2,Math.round(zp*aln/PI+0.5+2*x*Math.tan(aln)/PI));
  var W=mn*Math.cos(aln)*(PI*(k-0.5)+z*inv(at))+2*x*mn*Math.sin(aln),dW=(jt/2)*Math.cos(at)*Math.cos(bb);
  o.span={k:k,W:W,Wb:W-dW,dW:dW,bmin:be>0?W*Math.sin(bb)+3:null};
  var c1=circ[1];o.chord={sc:d*Math.sin(c1.psC),hc:ra-rp*Math.cos(c1.psC)};
  return o;
}
/* gap widths W1..W4, the owner's own width method */
var WN=[['W1','tip (outside) circle'],['W2','pitch circle'],['W3','base circle'],['W4','root circle']];
function widthsCyl(o){return o.circ.map(function(c,i){return {k:WN[i][0],name:WN[i][1],D:c.D,r:c.r,th:c.thC,W:c.WC,x:c.x,y:c.y,X:c.XC};});}
/* flank points from root to a little past the tip, right side of the gap */
function flankPts(o,n){n=n||10;var a=[],r0=Math.max(o.rb,o.rf),i;if(o.rf<o.rb-1e-6)a.push([o.rf*Math.sin(o.phi),o.rf*Math.cos(o.phi)]);
  for(i=0;i<=n;i++){var r=r0+(o.rx-r0)*i/n,t=o.theta(r);a.push([r*Math.sin(t),r*Math.cos(t)]);}return a;}

/* ---------- find module, helix angle and profile shift from what the user knows ---------- */
function resolveCyl(tid,list,sh){
  var H=tid!='spur',notes=[],ms=[],i,g,m=0,beta=0,aln=sh.aln,shareM=sh.sameM!==false;
  list.forEach(function(q,k){if(q.m>0)ms.push([q.m,k]);});
  if(ms.length){m=ms[0][0];for(i=1;i<ms.length;i++)if(Math.abs(ms[i][0]-m)>0.0005*m+1e-6)throw E('These gears cannot mesh: gear '+(ms[0][1]+1)+' has module '+tr0(m)+' mm and gear '+(ms[i][1]+1)+' has module '+tr0(ms[i][0])+' mm. Gears that touch each other need the same module.');}
  var nT=list.map(function(q){return q.z>0?Math.round(q.z):0;});
  /* helix angle */
  if(H){
    if(sh.beta>0){beta=sh.beta;}
    else if(sh.a>0&&m>0&&list.length==2&&nT[0]&&nT[1]){var c0=m*(nT[0]+nT[1])/(2*sh.a);
      if(c0<0.9999&&c0>0.7){beta=Math.acos(c0)*D;notes.push(CHK('info','Helix angle found from the centre distance: cos β = m (z₁ + z₂) ÷ (2a) = '+f(c0,5)+', β = '+f(beta,3)+'°.'));}}
    if(!beta&&m>0){for(i=0;i<list.length;i++){g=list[i];if(nT[i]&&g.da>0){var c1=m*nT[i]/(g.da-2*m);
      if(c1<0.9999&&c1>0.7){beta=Math.acos(c1)*D;notes.push(CHK('info','Helix angle found from gear '+(i+1)+': cos β = m z ÷ (OD − 2m) = '+f(c1,5)+', β = '+f(beta,3)+'°.'));break;}
      if(c1>=0.9999){beta=sh.defBeta;notes.push(CHK('warn','OD '+tr0(g.da)+' mm is smaller than a normal helical gear with this module and teeth, so the angle cannot be found from it. β = '+beta+'° was used and the difference is taken as profile shift. Type the real helix angle if you know it.'));break;}}}}
    if(!beta){beta=sh.defBeta;notes.push(CHK('info','Helix angle not given: β = '+beta+'° was used.'));}
    if(!(beta>0&&beta<=45))throw E('The helix angle must be between 0.1° and 45°.');
  }
  var cb=Math.cos(beta*R);
  if(!(m>0)){for(i=0;i<list.length;i++)if(nT[i]&&list[i].da>0){m=list[i].da/(nT[i]/cb+2+2*(list[i].x||0));notes.push(CHK('info','Module found from OD and teeth of gear '+(i+1)+': m = '+f(m,4)+' mm.'));
      var sm=nearMod(m);if(Math.abs(m-sm)>0.0005&&Math.abs(m/sm-1)<0.012){notes.push(CHK('info','That is very close to the standard module '+sm+' mm. Type '+sm+' as the module to use it exactly.'));}break;}}
  if(!(m>0))throw E('Give the module, or give OD and teeth for one gear.');
  var out=list.map(function(q,k){
    var z=nT[k],da=q.da>0?q.da:0,x=q.x!==null&&q.x!==undefined&&!isNaN(q.x)?q.x:null,nm=list.length>1?'Gear '+(k+1)+': ':'';
    if(!z){if(!da)throw E((list.length>1?'Gear '+(k+1)+': give':'Give')+' the number of teeth, or the OD.');
      var zr=(da/m-2-2*(x||0))*cb;z=Math.round(zr);notes.push(CHK(Math.abs(zr-z)>0.02?'warn':'info',nm+'teeth from OD and module = '+f(zr,2)+', used '+z+(Math.abs(zr-z)>0.02?'. OD becomes '+f(m*(z/cb+2+2*(x||0)),2)+' mm.':'.')));da=0;}
    if(z<5)throw E(nm+'use at least 5 teeth.');if(z>600)throw E(nm+'use 600 teeth or less.');
    var std=m*(z/cb+2),free=false;
    if(da&&x===null){x=(da-std)/(2*m);if(Math.abs(x)<0.002)x=0;
      if(Math.abs(x)>1.05)throw E(nm+'OD '+tr0(da)+' mm, module '+tr0(m)+' mm and '+z+' teeth do not belong together. For these teeth and module the OD should be about '+f(std,1)+' mm. From this OD and teeth the module would be '+f(da/(z/cb+2),2)+' mm.');
      if(x!==0)notes.push(CHK(Math.abs(x)>0.6?'warn':'info',nm+'OD '+tr0(da)+' mm is '+(x>0?'larger':'smaller')+' than the standard '+f(std,2)+' mm, so the gear has a profile shift x = '+f(x,4)+'.'));}
    else if(da&&x!==null&&Math.abs(std+2*x*m-da)>0.05)notes.push(CHK('warn',nm+'the given OD '+tr0(da)+' mm does not match x = '+x+'. OD '+f(std+2*x*m,2)+' mm was used.'));
    if(x===null){x=0;free=true;}
    return {z:z,x:x,free:free};
  });
  /* pair: keep the standard centre distance by giving the free gear the opposite shift */
  if(list.length==2&&!sh.noBalance){
    var at=Math.atan(Math.tan(aln*R)/cb),a0=m*(out[0].z+out[1].z)/(2*cb);
    if(sh.a>0){var ca=a0*Math.cos(at)/sh.a;if(ca>=1)throw E('The centre distance '+tr0(sh.a)+' mm is too small for these teeth and module (standard is '+f(a0,2)+' mm).');
      var aw=Math.acos(ca),sx=(out[0].z+out[1].z)*(inv(aw)-inv(at))/(2*Math.tan(aln*R));
      if(Math.abs(sx)<0.003)sx=0;
      if(Math.abs(sx)>1.6)throw E('The centre distance '+tr0(sh.a)+' mm does not suit these gears: the standard distance is '+f(a0,2)+' mm. Check module, teeth or helix angle.');
      if(out[0].free&&out[1].free){out[0].x=sx/2;out[1].x=sx/2;}else if(out[0].free)out[0].x=sx-out[1].x;else if(out[1].free)out[1].x=sx-out[0].x;
      else if(Math.abs(out[0].x+out[1].x-sx)>0.03)notes.push(CHK('warn','For centre distance '+tr0(sh.a)+' mm the two profile shifts should add up to '+f(sx,3)+', but the ODs give '+f(out[0].x+out[1].x,3)+'. The backlash will not be normal.'));
    }else if(out[0].free!=out[1].free){var fi=out[0].free?0:1,ot=1-fi;if(Math.abs(out[ot].x)>0){out[fi].x=-out[ot].x;notes.push(CHK('info','Gear '+(fi+1)+' was given the opposite shift x = '+f(out[fi].x,4)+' so the centre distance stays standard ('+f(a0,2)+' mm).'));}}
  }
  return {m:m,beta:beta,aln:aln,g:out,notes:notes};
}
/* centre distance and working pressure angle of two geos */
function meshGeo(o1,o2){
  var a0=(o1.d+o2.d)/2,sx=o1.x+o2.x;if(Math.abs(sx)<1e-9)return {a:a0,a0:a0,aw:o1.at,sx:0};
  var iv=inv(o1.at)+2*sx*Math.tan(o1.aln)/(o1.z+o2.z);if(iv<=1e-6)return {a:a0,a0:a0,aw:o1.at,sx:sx};
  var w=o1.at,i;for(i=0;i<40;i++)w=w-(inv(w)-iv)/sq(Math.tan(w));
  return {a:a0*Math.cos(o1.at)/Math.cos(w),a0:a0,aw:w,sx:sx,iv:iv};
}
/* mesh of two external gears; q = {b, L, G extra, nm:[..]} */
function evalMesh(o1,o2,q){
  var H=o1.beta>0,her=q.type=='herring',M=meshGeo(o1,o2),a=q.a||M.a,u=o2.z/o1.z,b=q.b,b1=her?b/2:b,ck=[],i,g=[o1,o2],nm=q.nm||['gear 1','gear 2'];
  var aw=Math.acos(Math.min(1,(o1.rb+o2.rb)/a)),ea=(Math.sqrt(Math.max(0,sq(o1.ra)-sq(o1.rb)))+Math.sqrt(Math.max(0,sq(o2.ra)-sq(o2.rb)))-a*Math.sin(aw))/o1.pb;
  var eb=H?b1*Math.sin(o1.beta*R)/(PI*o1.mn):0,eta=0.98;
  var st={kind:'cyl',type:q.type,G:{type:q.type,mn:o1.mn,z1:o1.z,z2:o2.z,beta:o1.beta,aln:o1.aln*D,b:b,groove:her?Math.ceil(4*o1.mn):0},g:g,a:a,a0:M.a0,aw:aw,sx:M.sx,ratio:u,b:b,ea:ea,eb:eb,eta:eta,checks:ck,geomOK:true,strOK:true,nm:nm,dw:[2*a/(u+1),2*a*u/(u+1)]};
  if(ea>=1.2)ck.push(CHK('ok','Contact ratio of '+nm[0]+' and '+nm[1]+': ε<sub>α</sub> = '+f(ea,3)+' ≥ 1.2.'));else{ck.push(CHK(ea>=1.05?'warn':'bad','Contact ratio of '+nm[0]+' and '+nm[1]+' is low: ε<sub>α</sub> = '+f(ea,3)+' (aim for ≥ 1.2).'));if(ea<1.05)st.geomOK=false;}
  if(H)ck.push(eb>=1?CHK('ok','Overlap ratio ε<sub>β</sub> = '+f(eb,3)+' ≥ 1: smooth helical action.'):CHK('info','Overlap ratio ε<sub>β</sub> = '+f(eb,3)+'. A width of '+f(PI*o1.mn/Math.sin(o1.beta*R)*(her?2:1),1)+' mm or more gives ε<sub>β</sub> = 1.'));
  for(i=0;i<2;i++){var cl=a-g[i].ra-g[1-i].rf;if(cl<0.1*o1.mn){ck.push(CHK('bad','Tip of '+nm[i]+' is only '+f(cl,3)+' mm from the root of '+nm[1-i]+'. Keep at least 0.1 m.'));st.geomOK=false;}}
  st.c=a-o1.ra-o2.rf;
  if(q.L){var L=q.L,T1=L.T1,n1=L.n1,Ks=L.Ks,dw=st.dw[0],vel=PI*dw*n1/60000,Ft=2000*T1/dw,bm=o1.beta*R;
    var Fa=her?0:Ft*Math.tan(bm),Fr=Ft*Math.tan(aw),Fn=Ft/(Math.cos(o1.aln)*Math.cos(bm)),Cv=barth(vel,H),y=[],cap=[],fsB=[],mt=[L.m1,L.m2],rev=L.rev||[1,1];
    for(i=0;i<2;i++){y.push(lewisY(g[i].z/Math.pow(o1.cb,3)));cap.push(mt[i].sb*rev[i]*b*PI*o1.mn*y[i]*Cv);fsB.push(cap[i]/(Ft*Ks));}
    var ZE=ZEfor(L.m1,L.m2),Zh=Math.sqrt(2*Math.cos(o1.bb)/(Math.cos(o1.at)*Math.cos(o1.at)*Math.tan(aw))),Zeps=H?(eb>=1?Math.sqrt(1/ea):Math.sqrt((4-ea)/3*(1-eb)+eb/ea)):Math.sqrt((4-ea)/3),Zb=Math.sqrt(o1.cb);
    var sH=ZE*Zh*Zeps*Zb*Math.sqrt(Ft*Ks*(u+1)/(b*o1.d*u)),fsH=[mt[0].sh/sH,mt[1].sh/sH],sb=Math.min(fsB[0],fsB[1]),sc=Math.min(fsH[0],fsH[1]);
    st.ld={Ft:Ft,Fa:Fa,Fr:Fr,Fn:Fn,vel:vel,Cv:Cv,y:y,cap:cap,fsB:fsB,sH:sH,fsH:fsH,ZE:ZE,Zh:Zh,Zeps:Zeps,Zb:Zb,T1:T1,T2:T1*u*eta,n1:n1,n2:n1/u,P:T1*n1/9550,Ks:Ks,mt:mt,rev:rev};
    strChecks(st,sb,sc,L,sH);
    if(vel>15)ck.push(CHK('warn','Pitch line speed '+f(vel,1)+' m/s is high: use ground teeth and forced lubrication.'));
  }
  st.pass=st.geomOK&&st.strOK;return st;
}
function strChecks(st,sb,sc,L,sH){var ck=st.checks,p=st.nm?st.nm.join(' and ')+': ':'';
  if(sb>=L.SFb)ck.push(CHK('ok',p+'bending safety '+f(sb,2)+' ≥ '+f(L.SFb,2)+'.'));else{ck.push(CHK('bad',p+'bending safety '+f(sb,2)+' is below '+f(L.SFb,2)+'. Use a bigger module, more width or stronger steel.'));st.strOK=false;}
  if(sc>=L.SFh)ck.push(CHK('ok',p+'contact stress '+f(sH,0)+' MPa, safety '+f(sc,2)+' ≥ '+f(L.SFh,2)+'.'));else{ck.push(CHK('bad',p+'contact stress '+f(sH,0)+' MPa, safety '+f(sc,2)+' is below '+f(L.SFh,2)+'. Use bigger gears, more width or harder steel.'));st.strOK=false;}
  st.minFS=Math.min(sb,sc);}

/* ================= worked calculations ================= */
function calcCyl(g){
  var o=g.geo,H=o.beta>0,X=Math.abs(o.x)>1e-9,s=[],c=o.circ,mS=H?'m<sub>n</sub>':'m',aS=H?'α<sub>t</sub>':'α',n3=function(v){return tr0(v,4);},q;
  q=[];
  q.push(C(H?'Normal module':'Module',mS,'given','',o.mn,'mm',4));q.push(C('Number of teeth','z','given','',o.z,'',0));q.push(C(H?'Normal pressure angle':'Pressure angle',H?'α<sub>n</sub>':'α','given','',o.aln*D,'°',2));
  if(H){q.push(C('Helix angle','β','given or found from OD','',o.beta,'°',4));
    q.push(C('Transverse module','m<sub>t</sub>',fr('m<sub>n</sub>','cos β'),fr(n3(o.mn),'cos '+f(o.beta,3)+'°'),o.mt,'mm',4));
    q.push(C('Transverse pressure angle','α<sub>t</sub>','tan α<sub>t</sub> = '+fr('tan α<sub>n</sub>','cos β'),fr('tan '+f(o.aln*D,1)+'°','cos '+f(o.beta,3)+'°'),o.at*D,'°',4));}
  q.push(C('Pitch diameter','d',H?fr('m<sub>n</sub> z','cos β'):'m z',H?fr(n3(o.mn)+' × '+o.z,'cos '+f(o.beta,3)+'°'):n3(o.mn)+' × '+o.z,o.d,'mm'));
  if(X)q.push(C('Profile shift factor','x',fr('OD − d − 2 '+mS,'2 '+mS),fr(f(o.da,3)+' − '+f(o.d,3)+' − 2 × '+n3(o.mn),'2 × '+n3(o.mn)),o.x,'',4));
  q.push(C('Addendum (above pitch circle)','h<sub>a</sub>',X?mS+' (1 + x)':mS,X?n3(o.mn)+' (1 + '+f(o.x,4)+')':'',o.ha,'mm'));
  q.push(C('Dedendum (below pitch circle)','h<sub>f</sub>',X?mS+' ('+o.hfc+' − x)':o.hfc+' '+mS,X?n3(o.mn)+' ('+o.hfc+' − '+f(o.x,4)+')':o.hfc+' × '+n3(o.mn),o.hf,'mm'));
  q.push(C('Whole tooth depth','h','h<sub>a</sub> + h<sub>f</sub>',f(o.ha,3)+' + '+f(o.hf,3),o.h,'mm'));
  q.push(C('Outside diameter (OD)','d<sub>a</sub>','d + 2 h<sub>a</sub>',f(o.d,3)+' + 2 × '+f(o.ha,3),o.da,'mm'));
  q.push(C('Root diameter','d<sub>f</sub>','d − 2 h<sub>f</sub>',f(o.d,3)+' − 2 × '+f(o.hf,3),o.df,'mm'));
  q.push(C('Base diameter','d<sub>b</sub>','d cos '+aS,f(o.d,3)+' × cos '+f(o.at*D,4)+'°',o.db,'mm'));
  q.push(C('Circular pitch','p',H?'π m<sub>t</sub>':'π m','π × '+n3(o.mt),o.pt,'mm'));
  q.push(C('Base pitch','p<sub>b</sub>','p cos '+aS,f(o.pt,3)+' × cos '+f(o.at*D,3)+'°',o.pb,'mm'));
  s.push({t:'Gear size',steps:q});
  if(H){q=[];q.push(C('Lead (helix pitch)','L',fr('π d','tan β'),fr('π × '+f(o.d,3),'tan '+f(o.beta,3)+'°'),o.L,'mm',2));
    q.push(C('Helix turns for the cut','N',fr('b + 2','L'),fr(tr0(g.b)+' + 2',f(o.L,2)),(g.half||g.b+2)/o.L,'turns',5));
    q.push(C('Base helix angle','β<sub>b</sub>','sin β<sub>b</sub> = sin β cos α<sub>n</sub>','sin '+f(o.beta,3)+'° × cos '+f(o.aln*D,1)+'°',o.bb*D,'°',4));
    q.push(C('Axial pitch','p<sub>x</sub>',fr('π m<sub>n</sub>','sin β'),fr('π × '+n3(o.mn),'sin '+f(o.beta,3)+'°'),o.px,'mm'));s.push({t:'Helix',steps:q});}
  q=[];
  q.push(C('Backlash on the pitch circle','j<sub>t</sub>',g.blText||'j<sub>n</sub> ÷ (cos α<sub>n</sub> cos β)','',o.jt,'mm',4));
  q.push(C('Half tooth angle at the pitch circle','ψ',X?fr('π ÷ 2 + 2x tan α'+(H?'<sub>n</sub>':''),'z'):fr('π','2z'),X?fr('1.5708 + 2 × '+f(o.x,4)+' × tan '+f(o.aln*D,0)+'°',o.z):fr('180°','2 × '+o.z),o.psp*D,'°',4));
  q.push(C('Involute function','inv '+aS,'tan '+aS+' − '+aS+' (rad)','tan '+f(o.at*D,3)+'° − '+f(o.at,5),o.invA,'rad',6));
  q.push(C('Half gap angle at the base circle','θ<sub>b</sub>',fr('π','z')+' − ψ − inv '+aS+' + '+fr('j<sub>t</sub>','2d'),'in degrees: '+fr('180',o.z)+' − '+f(o.psp*D,4)+' − '+f(o.invA*D,4)+' + '+f(o.dpsi*D,4),o.phi*D,'°',4));
  s.push({t:'Tooth gap angles',steps:q});
  q=[];
  var wh=['θ<sub>1</sub> = θ<sub>b</sub> + inv α<sub>1</sub>','θ<sub>2</sub> = θ<sub>b</sub> + inv '+aS,'θ<sub>3</sub> = θ<sub>b</sub>','θ<sub>4</sub> = θ<sub>b</sub>'+(o.rf>o.rb?' + inv α<sub>4</sub>':'')];
  c.forEach(function(e,i){
    if(i==0||(i==3&&o.rf>o.rb))q.push(C('Pressure angle at the '+(i?'root':'tip'),'α<sub>'+(i+1)+'</sub>','cos α<sub>'+(i+1)+'</sub> = '+fr('d<sub>b</sub>',i?'d<sub>f</sub>':'d<sub>a</sub>'),fr(f(o.db,3),f(e.D,3)),e.ar*D,'°',4));
    q.push(C('Half gap angle at W'+(i+1),'θ<sub>'+(i+1)+'</sub>',wh[i].split(' = ')[1],f(o.phi*D,4)+(e.ia?' + '+f(e.ia*D,4):''),e.thC*D,'°',4));
    q.push(C('Gap width at the '+WN[i][1],'<b>W'+(i+1)+'</b>','D sin θ<sub>'+(i+1)+'</sub>',f(e.D,3)+' × sin '+f(e.thC*D,4)+'°',e.WC,'mm'));
    q.push(C('Point W'+(i+1)+' for the sketch','x<sub>'+(i+1)+'</sub>, y<sub>'+(i+1)+'</sub>','x = W ÷ 2,  y = r cos θ',f(e.WC,3)+' ÷ 2,  '+f(e.r,3)+' × cos '+f(e.thC*D,4)+'°','±'+f(e.x,3)+' ,  '+f(e.y,3),'mm'));
  });
  s.push({t:'Tooth gap widths W1 to W4 (width method)',steps:q,w:1});
  q=[];
  q.push(C('Base radius','r<sub>b</sub>','d<sub>b</sub> ÷ 2',f(o.db,4)+' ÷ 2',o.rb,'mm',5));
  q.push(C('Start angle','φ','θ<sub>b</sub> in radians',f(o.phi*D,5)+' × π ÷ 180',o.phi,'rad',7));
  q.push(C('Curve start','t<sub>1</sub>',o.rf>o.rb?'√((r<sub>f</sub> ÷ r<sub>b</sub>)² − 1)':'0, because the root is below the base circle',o.rf>o.rb?'√(('+f(o.rf,3)+' ÷ '+f(o.rb,3)+')² − 1)':'',o.t1,'',5));
  q.push(C('Curve end (just outside the OD)','t<sub>2</sub>','√((r<sub>x</sub> ÷ r<sub>b</sub>)² − 1)','√(('+f(o.rx,3)+' ÷ '+f(o.rb,3)+')² − 1)',o.t2,'',5));
  s.push({t:'Involute curve equation',steps:q,eq:curveEq(o)});
  q=[];
  q.push(C('Teeth to span','k','whole number nearest to '+fr('z<sub>v</sub> α','180°')+' + 0.5','',o.span.k,'',0));
  q.push(C('Base tangent length over k teeth, no backlash','W<sub>k</sub>',mS+' cos α'+(H?'<sub>n</sub>':'')+' (π (k − 0.5) + z inv '+aS+')'+(X?' + 2x '+mS+' sin α'+(H?'<sub>n</sub>':''):''),n3(o.mn)+' × cos '+f(o.aln*D,0)+'° (π × '+(o.span.k-0.5)+' + '+o.z+' × '+f(o.invA,6)+')',o.span.W,'mm'));
  q.push(C('Length to measure, with backlash','W<sub>k</sub>\'','W<sub>k</sub> − thinning',f(o.span.W,3)+' − '+f(o.span.dW,4),o.span.Wb,'mm'));
  q.push(C('Tooth thickness for a gear tooth caliper','s<sub>c</sub>','d sin ψ\'',f(o.d,3)+' × sin '+f(o.circ[1].psC*D,4)+'°',o.chord.sc,'mm'));
  q.push(C('Caliper height setting','h<sub>c</sub>','r<sub>a</sub> − r cos ψ\'',f(o.ra,3)+' − '+f(o.rp,3)+' × cos '+f(o.circ[1].psC*D,4)+'°',o.chord.hc,'mm'));
  s.push({t:'Measuring the finished teeth',steps:q});
  s.push(calcBody(g));return s;
}
function calcBody(g){var h=g.hub,q=[];
  q.push(C('Face width','b',g.bAuto?'width factor × module':'given','',g.b,'mm',2));
  if(h){q.push(C('Shaft bore','d<sub>s</sub>',h.auto?(h.T>0?'from the torque':'suggested: about '+fr('d','4')):'given','',h.ds,'mm',1));
    q.push(C('Key (width × height)','b<sub>k</sub> × h<sub>k</sub>','standard key for this shaft','',h.k.b+' × '+h.k.h,'mm'));
    q.push(C('Keyway depth in shaft / in gear','t<sub>1</sub> / t<sub>2</sub>','standard','',f(h.k.t1,1)+' / '+f(h.k.t2,1),'mm'));
    if(h.L)q.push(C('Key length','L<sub>k</sub>',fr('2000 T','d<sub>s</sub> (h<sub>k</sub> − t<sub>1</sub>) 80'),fr('2000 × '+f(h.T,1),h.ds+' × '+f(h.k.h-h.k.t1,1)+' × 80'),h.L,'mm (next standard)',0));
    q.push(C('Hub diameter','d<sub>h</sub>','1.8 d<sub>s</sub>','1.8 × '+h.ds,h.dh,'mm',0));q.push(C('Hub length','l<sub>h</sub>','1.25 d<sub>s</sub>, not less than b','',h.lh,'mm',0));}
  if(g.web){q.push(C('Rim thickness under the teeth','s<sub>r</sub>','3 m','3 × '+tr0(g.m),g.web.rim,'mm',0));q.push(C('Web thickness','c','0.3 b','0.3 × '+tr0(g.b),g.web.c,'mm',0));q.push(C('Lightening holes','n × Ø','on circle Ø '+f(g.web.pcd,0)+' mm','',g.web.n+' × '+f(g.web.hole,0),'mm'));}
  q.push(C('Mass, solid steel blank','M','7.85 × 10<sup>−6</sup> × '+fr('π','4')+' (d² − d<sub>s</sub>²) b','',RHO*PI/4*(sq(g.geo.d||g.d||0)-sq(h?h.ds:0))*g.b,'kg',2));
  return {t:'Width, bore, key and body',steps:q};}
/* curve equations: gap centred on Y */
function n6(v){return tr0(v,7);}
function curveEq(o){var rb=n6(o.rb),p=n6(o.phi);
  return {rows:[['X, right side',rb+'*(sin('+p+'+t)-t*cos('+p+'+t))'],['Y, right side',rb+'*(cos('+p+'+t)+t*sin('+p+'+t))'],['X, left side','-'+rb+'*(sin('+p+'+t)-t*cos('+p+'+t))'],['Y, left side',rb+'*(cos('+p+'+t)+t*sin('+p+'+t))'],['t start',n6(o.t1)],['t end',n6(o.t2)]],note:'Angles are in radians. The gap is centred on the vertical Y axis, the gear centre is at 0,0.'};}
function calcMesh(st,labs){
  var o1=st.g[0],o2=st.g[1],q=[],s=[],H=o1.beta>0,mS=H?'m<sub>n</sub>':'m',X=Math.abs(st.sx)>1e-9,A=labs[0],B=labs[1];
  q.push(C('Ratio','i',fr('z<sub>2</sub>','z<sub>1</sub>'),fr(o2.z,o1.z),st.ratio,'',4));
  q.push(C('Standard centre distance','a<sub>0</sub>',H?fr('m<sub>n</sub> (z<sub>1</sub> + z<sub>2</sub>)','2 cos β'):fr('m (z<sub>1</sub> + z<sub>2</sub>)','2'),H?fr(tr0(o1.mn)+' × ('+o1.z+' + '+o2.z+')','2 × cos '+f(o1.beta,3)+'°'):fr(tr0(o1.mn)+' × ('+o1.z+' + '+o2.z+')','2'),st.a0,'mm'));
  if(X){q.push(C('Working pressure angle','α<sub>w</sub>','inv α<sub>w</sub> = inv α'+(H?'<sub>t</sub>':'')+' + '+fr('2 (x<sub>1</sub> + x<sub>2</sub>) tan α'+(H?'<sub>n</sub>':''),'z<sub>1</sub> + z<sub>2</sub>'),f(o1.invA,6)+' + '+fr('2 × '+f(st.sx,4)+' × tan '+f(o1.aln*D,0)+'°',o1.z+o2.z),st.aw*D,'°',4));
    q.push(C('Centre distance','a','a<sub>0</sub> '+fr('cos α'+(H?'<sub>t</sub>':''),'cos α<sub>w</sub>'),f(st.a0,3)+' × '+fr(f(Math.cos(o1.at),6),f(Math.cos(st.aw),6)),st.a,'mm'));}
  q.push(C('Tip clearance','c','a − r<sub>a1</sub> − r<sub>f2</sub>',f(st.a,3)+' − '+f(o1.ra,3)+' − '+f(o2.rf,3),st.c,'mm'));
  q.push(C('Transverse contact ratio','ε<sub>α</sub>',fr('√(r<sub>a1</sub>² − r<sub>b1</sub>²) + √(r<sub>a2</sub>² − r<sub>b2</sub>²) − a sin α<sub>w</sub>','p<sub>b</sub>'),fr('√('+f(o1.ra,2)+'² − '+f(o1.rb,2)+'²) + √('+f(o2.ra,2)+'² − '+f(o2.rb,2)+'²) − '+f(st.a*Math.sin(st.aw),2),f(o1.pb,3)),st.ea,''));
  if(H)q.push(C('Overlap ratio','ε<sub>β</sub>',fr('b sin β','π m<sub>n</sub>'),fr(tr0(st.type=='herring'?st.b/2:st.b)+' × sin '+f(o1.beta,3)+'°','π × '+tr0(o1.mn)),st.eb,''));
  s.push({t:'Mesh of '+A+' and '+B,steps:q});
  if(st.ld)s.push(calcStr(st,A,B));return s;
}
function calcStr(st,A,B){
  var L=st.ld,q=[],o1=st.g[0],H=o1.beta>0,her=st.type=='herring',b=st.b;
  q.push(C('Pitch line speed','v',fr('π d<sub>w1</sub> n<sub>1</sub>','60000'),fr('π × '+f(st.dw[0],2)+' × '+f(L.n1,1),'60000'),L.vel,'m/s',2));
  q.push(C('Tangential force','F<sub>t</sub>',fr('2000 T<sub>1</sub>','d<sub>w1</sub>'),fr('2000 × '+f(L.T1,2),f(st.dw[0],2)),L.Ft,'N',0));
  q.push(C('Radial force (pushes the shafts apart)','F<sub>r</sub>','F<sub>t</sub> tan α<sub>w</sub>',f(L.Ft,0)+' × tan '+f(st.aw*D,2)+'°',L.Fr,'N',0));
  if(H)q.push(C('Axial force on the bearings','F<sub>a</sub>',her?'0, the two halves balance':'F<sub>t</sub> tan β',her?'':f(L.Ft,0)+' × tan '+f(o1.beta,2)+'°',L.Fa,'N',0));
  q.push(C('Speed factor','C<sub>v</sub>',H?fr('6.1','6.1 + v'):fr('3','3 + v'),H?fr('6.1','6.1 + '+f(L.vel,2)):fr('3','3 + '+f(L.vel,2)),L.Cv,''));
  [0,1].forEach(function(i){var N=i?B:A;
    q.push(C('Lewis form factor, '+N,'y<sub>'+(i+1)+'</sub>','0.154 − '+fr('0.912','z<sub>v</sub>'),'0.154 − '+fr('0.912',f(st.g[i].z/Math.pow(o1.cb,3),1)),L.y[i],'',4));
    q.push(C('Load the tooth can carry, '+N,'F<sub>b'+(i+1)+'</sub>','σ<sub>b</sub> b π m y C<sub>v</sub>',tr0(L.mt[i].sb*L.rev[i])+' × '+tr0(b)+' × π × '+tr0(o1.mn)+' × '+f(L.y[i],4)+' × '+f(L.Cv,3),L.cap[i],'N',0));
    q.push(C('Bending safety, '+N,'S<sub>F'+(i+1)+'</sub>',fr('F<sub>b</sub>','F<sub>t</sub> K<sub>s</sub>'),fr(f(L.cap[i],0),f(L.Ft,0)+' × '+f(L.Ks,2)),L.fsB[i],'',2));});
  q.push(C('Contact (Hertz) stress','σ<sub>H</sub>','Z<sub>E</sub> Z<sub>H</sub> Z<sub>ε</sub> Z<sub>β</sub> √('+fr('F<sub>t</sub> K<sub>s</sub> (i + 1)','b d<sub>1</sub> i')+')',f(L.ZE,1)+' × '+f(L.Zh,3)+' × '+f(L.Zeps,3)+' × '+f(L.Zb,3)+' × √('+fr(f(L.Ft,0)+' × '+f(L.Ks,2)+' × '+f(st.ratio+1,3),tr0(b)+' × '+f(o1.d,2)+' × '+f(st.ratio,3))+')',L.sH,'MPa',0));
  q.push(C('Contact safety, '+A+' / '+B,'S<sub>H</sub>',fr('σ<sub>H allowed</sub>','σ<sub>H</sub>'),L.mt[0].sh+' and '+L.mt[1].sh+' ÷ '+f(L.sH,0),f(L.fsH[0],2)+' / '+f(L.fsH[1],2),''));
  return {t:'Strength of '+A+' and '+B,steps:q};
}
