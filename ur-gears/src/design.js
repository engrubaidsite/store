/* ================= UR Gears 3.0: gear objects, stages, trains, gearboxes, real design ================= */
function P(v){var x=parseFloat(String(v===undefined||v===null?'':v).replace(',','.'));return isNaN(x)?0:x;}
function PN(v){var x=parseFloat(String(v===undefined||v===null?'':v).replace(',','.'));return isNaN(x)?null:x;}
function shOpts(type,I){var d=UR_DEF[type];
  return {aln:P(I.aln)||20,bm:I.bm===undefined||I.bm===''?1:Math.round(P(I.bm)),kb:P(I.kb)||0.04,jm:PN(I.jm)===null?0.08:P(I.jm),beta:P(I.beta),a:P(I.a),defBeta:d.beta||20,psi:P(I.psi)||d.psi,hand:I.hand=='L'?'L':'R'};}
var BLT=['no backlash chosen','(2 ÷ 3)(0.06 + 0.0005 a + 0.03 m) ÷ (cos α cos β)','k × m ÷ (cos α cos β)','typed by you'];
function autoB(type,m,beta,psi){var b=Math.ceil(psi*m);if(CYL[type]&&type!='spur'){var bm=Math.ceil(1.1*PI*m/Math.sin(beta*R));b=Math.max(b,type=='herringbone'?2*bm:bm);}return b;}
function webFor(g){var h=g.hub,rin=(g.geo.df)/2-3*g.m;if(g.da<220||!h||rin-h.dh/2<25)return null;
  var hole=Math.floor((rin-h.dh/2)*0.6),pcd=rin+h.dh/2,n=Math.max(4,Math.min(8,Math.floor(PI*pcd/(hole*1.6))));if(n%2)n--;return {rim:Math.ceil(3*g.m),c:Math.max(8,Math.round(0.3*g.b)),hole:hole,pcd:pcd,n:Math.max(4,n),rin:rin};}
function mkCyl(type,name,geo,q){
  var g={kind:'cyl',type:type,name:name,geo:geo,m:geo.mn,z:geo.z,d:geo.d,da:geo.da,df:geo.df,db:geo.db,b:q.b,bAuto:q.bAuto,hand:geo.hand,blText:q.blText,T:q.T||0,n:q.n||0,mat:q.mat,half:type=='herringbone'?q.b/2+1:0,groove:type=='herringbone'?Math.ceil(4*geo.mn):0};
  if(q.solid){g.hub=null;}else{var ds=q.ds||autoBore(geo.d,q.T||0);g.hub=hubInfo(ds,q.T||0,q.b,q.mat&&q.mat.cast);g.hub.auto=!q.ds;g.hub.T=q.T||0;g.hub.wall=(geo.df-ds)/2-g.hub.k.t2;if(q.bAuto===undefined)g.bAuto=false;}
  g.web=webFor(g);g.W=widthsCyl(geo);g.calc=calcCyl(g);
  g.mass=RHO*PI/4*(sq(geo.d)-sq(g.hub?g.hub.ds:0))*q.b;return g;
}
function cylChecks(g,ck,multi){var o=g.geo,p=multi?g.name+': ':'';
  if(o.z<o.zmin-0.01)ck.push(CHK(o.z<o.zmin*0.8?'bad':'warn',p+'undercut risk. '+o.z+' teeth is below '+f(o.zmin,1)+'. Use more teeth, or a profile shift x of at least '+f(o.xmin,2)+' (bigger OD).'));
  else ck.push(CHK('ok',p+'no undercut: '+o.z+' teeth, limit '+f(o.zmin,1)+'.'));
  if(o.tipT<0.2*o.mn)ck.push(CHK('bad',p+'tooth tip is pointed: '+f(o.tipT,3)+' mm, keep at least 0.2 m.'));
  if(g.hub&&g.hub.wall<1.6*o.mn)ck.push(CHK(g.hub.wall<0.5*o.mn?'bad':'warn',p+'only '+f(g.hub.wall,1)+' mm of steel between keyway and tooth root. Use a smaller shaft or more teeth, or cut the teeth on the shaft itself.'));}
function stdCheck(m,H,ck){var n=nearMod(m);ck.push(Math.abs(n-m)<0.0005?CHK('ok',(H?'Normal module ':'Module ')+tr0(m)+' mm is a standard module.'):CHK('warn',(H?'Normal module ':'Module ')+f(m,4)+' mm is not a standard module (nearest '+n+' mm). A standard cutter will not fit.'));}
function matL(L){return {T1:L.T1,n1:L.n1,Ks:L.Ks,m1:L.m1,m2:L.m2,SFb:L.SFb,SFh:L.SFh};}

/* ---------- one stage of any type. s: raw fields. L: load or null. nm: gear names ---------- */
function buildStage(type,s,o,L,nm){
  var notes=[],ck=[],st,gears=[],i;
  if(CYL[type]){
    var m1=P(s.m)||P(s.m1),m2=P(s.m2)||0,rs=resolveCyl(type,[{m:m1,z:P(s.z1),da:P(s.da1),x:PN(s.x1)},{m:m2,z:P(s.z2),da:P(s.da2),x:PN(s.x2)}],{beta:P(s.beta)||o.beta,aln:o.aln,a:P(s.a)||0,defBeta:o.defBeta});
    var beta=type=='spur'?0:rs.beta,b=P(s.b)||autoB(type,rs.m,beta,o.psi),aD=rs.m*(rs.g[0].z+rs.g[1].z)/(2*Math.cos(beta*R)),h1=s.hand||o.hand,geo=[0,1].map(function(k){return cylGeo({mn:rs.m,z:rs.g[k].z,x:rs.g[k].x,beta:beta,aln:o.aln,a:P(s.a)||aD,bm:o.bm,kb:o.kb,jm:o.jm,hand:k?(h1=='R'?'L':'R'):h1});});
    notes=rs.notes;stdCheck(rs.m,beta>0,ck);
    st=evalMesh(geo[0],geo[1],{type:CYL[type],b:b,a:P(s.a)||0,L:L?matL(L):null,nm:nm});
    for(i=0;i<2;i++)gears.push(mkCyl(type,nm[i],geo[i],{b:b,bAuto:!P(s.b),ds:P(i?s.ds2:s.ds1),T:L?(i?st.ld.T2:st.ld.T1):0,n:L?(i?st.ld.n2:st.ld.n1):0,mat:L?(i?L.m2:L.m1):null,blText:BLT[o.bm]}));
    for(i=0;i<2;i++)cylChecks(gears[i],ck,true);
    st.checks=ck.concat(st.checks);st.hubs=[gears[0].hub,gears[1].hub];st.calc=calcMesh(st,nm);
    st.spec={type:type,m:rs.m,z1:rs.g[0].z,z2:rs.g[1].z,x1:rs.g[0].x,x2:rs.g[1].x,beta:beta,b:b};
  }else{var r=buildOther(type,s,o,L?matL(L):null,nm);st=r.st;gears=r.gears;notes=r.notes;}
  return {st:st,gears:gears,notes:notes,type:type};
}
function modOf(m,da,z,add,what){ /* module from OD when not given; note if they disagree */
  if(m>0)return m;if(da>0&&z>0)return da/(z+add);throw E('Give the module'+(what?' of '+what:'')+', or OD and teeth together.');}
function odNote(nm,da,real,notes){if(da>0&&Math.abs(da-real)>0.05)notes.push(CHK('warn',nm+': the given diameter '+tr0(da)+' mm does not match module and teeth ('+f(real,2)+' mm). '+f(real,2)+' mm was used.'));}
function zOf(z,da,m,add,nm){if(z>0)return Math.round(z);if(da>0&&m>0)return Math.round(da/m-add);throw E(nm+': give the number of teeth.');}
function buildOther(type,s,o,L,nm){
  var notes=[],gears=[],st,m=P(s.m),b=P(s.b),bl={bm:o.bm||3,kb:o.kb,jm:o.bm?o.jm:0},i,G;
  function blg(x){x.aln=o.aln;x.bm=bl.bm;x.kb=bl.kb;x.jm=bl.jm;x.integral1=false;x.ds1=P(s.ds1);x.ds2=P(s.ds2);return x;}
  if(type=='bevel'){
    var z1=P(s.z1),z2=P(s.z2)||z1,Sg=P(s.Sigma)||90,c1,c2;
    if(!m&&z1&&P(s.da1)){m=P(s.da1)/(z1+2*Math.cos(bevelDelta1(z1,z2,Sg)));notes.push(CHK('info','Module found from the OD: '+f(m,4)+' mm.'));}
    if(!m)throw E('Give the module, or OD and teeth.');if(!(z1>4)||!(z2>4))throw E('Give the teeth of both bevel gears. The cone angles depend on both.');
    z1=Math.round(z1);z2=Math.round(z2);
    G=blg({type:'bevel',m:m,z1:z1,z2:z2,Sigma:Sg,spiral:s.spiral=='1',betam:P(s.betam)||35,b:b,psi:o.psi});st=evalBevel(G,L);
    st.g.forEach(function(q,k){var vg=cylGeo({mn:m,z:q.zv,aln:o.aln,bm:3,jm:st.bg.jte,kb:0,x:0});odNote(nm[k],P(k?s.da2:s.da1),q.da,notes);
      var g={kind:'bevel',type:type,name:nm[k],bev:q,bg:st.bg,G:G,geo:vg,m:m,z:q.z,d:q.d,da:q.da,df:q.df,b:st.bg.b,bAuto:!b,hub:st.hubs[k],W:widthsCyl(vg),T:L?(k?st.ld.T2:st.ld.T1):0,n:L?(k?st.ld.n2:st.ld.n1):0,mat:L?(k?L.m2:L.m1):null};
      g.hub.T=g.T;g.calc=calcBevel(g,st,k);gears.push(g);});
    st.calc=[{t:'Bevel pair',steps:[C('Ratio','i',fr('z<sub>2</sub>','z<sub>1</sub>'),fr(z2,z1),st.ratio,'',4),C('Shaft angle','Σ','δ<sub>1</sub> + δ<sub>2</sub>',f(st.bg.delta[0]*D,3)+' + '+f(st.bg.delta[1]*D,3),Sg,'°',2),C('Contact ratio (virtual gears)','ε<sub>α</sub>','from the virtual spur gears at mid width','',st.ea,'')]}].concat(L?[strOther(st,'bevel')]:[]);
    st.spec={type:type,m:m,z1:z1,z2:z2,b:st.bg.b,Sigma:Sg,spiral:s.spiral||'0',betam:P(s.betam)||35};
  }else if(type=='worm'){
    var zs=Math.round(P(s.z1)||P(s.starts)||1),zw=P(s.z2),q=P(s.q);if(!m&&zw&&P(s.da2)){m=P(s.da2)/(zw+2);notes.push(CHK('info','Module found from the wheel: '+f(m,4)+' mm.'));}
    if(!m)throw E('Give the module.');if(!q&&P(s.da1)){q=P(s.da1)/m-2;notes.push(CHK('info','Diameter factor found from the worm OD: q = OD ÷ m − 2 = '+f(q,3)+'.'));}if(!q){q=10;notes.push(CHK('info','Worm OD not given: q = 10 was used (worm pitch diameter = 10 × module).'));}
    if(zs<1||zs>6)throw E('The worm must have 1 to 6 starts.');zw=zOf(zw,P(s.da2),m,2,nm[1]);if(zw<10)throw E('The worm wheel needs more teeth.');
    G=blg({type:'worm',mx:m,q:q,z1:zs,z2:zw,b:b});st=evalWorm(G,L);var w=st.w;odNote(nm[1],P(s.da2),w.da2,notes);
    var sa=[w.sx1-2*m*Math.tan(w.ax),w.sx1,w.sx1+2.4*m*Math.tan(w.ax)];
    var g1={kind:'worm',type:type,name:nm[0],w:w,G:G,m:m,z:zs,d:w.d1,da:w.da1,df:w.df1,b:w.Lw,L:w.Lw,hand:o.hand,T:L?st.ld.T1:0,n:L?st.ld.n1:0,mat:L?L.m1:null,geo:{d:w.d1},
      W:[['W1','tip',w.da1,sa[0]],['W2','pitch',w.d1,sa[1]],['W4','root',w.df1,sa[2]]].map(function(e){return {k:e[0],name:e[1]+' diameter',D:e[2],r:e[2]/2,W:w.px-e[3],x:(w.px-e[3])/2,y:e[2]/2,X:e[3]};})};
    var vg=cylGeo({mn:m,z:zw,aln:o.aln,bm:0,jm:0,kb:0,x:0,hfc:1.2});
    var g2={kind:'wheel',type:type,name:nm[1],w:w,G:G,geo:vg,m:m,z:zw,d:w.d2,da:w.da2,df:w.df2,b:w.bw,hub:st.hubs[1],hand:o.hand,W:widthsCyl(vg),T:L?st.ld.T2:0,n:L?st.ld.n2:0,mat:L?L.m2:null};g2.hub.T=g2.T;
    g1.calc=calcWorm(g1,st);g2.calc=calcWheel(g2,st);gears=[g1,g2];
    st.calc=[{t:'Worm drive',steps:[C('Ratio','i',fr('z<sub>2</sub>','z<sub>1</sub>'),fr(zw,zs),st.ratio,'',3),C('Centre distance','a',fr('d<sub>1</sub> + d<sub>2</sub>','2'),fr(f(w.d1,2)+' + '+f(w.d2,2),'2'),w.a,'mm'),C('Sliding speed','v<sub>s</sub>',fr('π d<sub>1</sub> n<sub>1</sub>','60000 cos γ'),L?'':'at 1000 rpm',st.vs,'m/s',2),C('Friction factor','μ',fr('0.1','(1 + v<sub>s</sub>)<sup>0.6</sup>'),'',st.mu,'',4),C('Efficiency','η','tan γ '+fr('cos α<sub>n</sub> − μ tan γ','cos α<sub>n</sub> tan γ + μ'),'',st.eta*100,'%',1),C('Self locking','','lead angle below friction angle','',st.selfLock?'likely, do not rely on it for safety':'no','')]}].concat(L?[strOther(st,'worm')]:[]);
    st.spec={type:type,m:m,z1:zs,z2:zw,q:q,b:w.bw};
  }else if(type=='rack'){
    var zp=P(s.z1);m=modOf(m,P(s.da1),zp,2);zp=zOf(zp,P(s.da1),m,2,nm[0]);b=b||Math.ceil(o.psi*m);
    G=blg({type:'rack',m:m,z1:zp,b:b,bAuto:!P(s.b),stroke:P(s.stroke)||500,hr:P(s.hr)});st=evalRack(G,L);odNote(nm[0],P(s.da1),m*(zp+2),notes);
    var pg=mkCyl('spur',nm[0],cylGeo({mn:m,z:zp,aln:o.aln,x:0,bm:bl.bm,kb:bl.kb,jm:bl.jm}),{b:b,bAuto:!P(s.b),ds:P(s.ds1),T:L?st.ld.T1||L.T1:0,n:L?L.n1:0,mat:L?L.m1:null,blText:BLT[o.bm]});pg.type='rack';
    var rk=st.rack,t=Math.tan(o.aln*R),rg={kind:'rack',type:type,name:nm[1],rk:rk,G:G,geo:{d:0},m:m,z:rk.N,d:0,b:b,L:rk.Lr,mat:L?L.m2:null,T:0,n:0,
      W:[['W1','tip line',m,rk.p-rk.sTip],['W2','pitch line',0,rk.p-rk.sr],['W4','root line',-1.25*m,rk.p-rk.sRoot]].map(function(e){return {k:e[0],name:e[1],D:null,r:null,W:e[3],x:e[3]/2,y:e[2],X:rk.p-e[3]};})};
    rg.calc=calcRack(rg,st);gears=[pg,rg];st.calc=[{t:'Rack drive',steps:[C('Travel for one pinion turn','s','π m z','π × '+tr0(m)+' × '+zp,PI*m*zp,'mm',3),C('Mounting distance, pinion centre to rack pitch line','a','d ÷ 2',f(m*zp,3)+' ÷ 2',m*zp/2,'mm'),C('Contact ratio','ε<sub>α</sub>','','',st.ea,'')]}].concat(L?[strOther(st,'rack')]:[]);
    st.spec={type:type,m:m,z1:zp,b:b,stroke:P(s.stroke)||500};
  }else if(type=='internal'){
    var za=P(s.z1),zb=P(s.z2);if(!m){if(zb&&P(s.da2))m=P(s.da2)/(zb-2);else if(za&&P(s.da1))m=P(s.da1)/(za+2);else throw E('Give the module.');notes.push(CHK('info','Module found from the diameter and teeth: '+f(m,4)+' mm.'));}
    zb=zb?Math.round(zb):Math.round(P(s.da2)/m+2);if(!(zb>20))throw E('Give the teeth of the ring gear.');
    if(!za&&P(s.da1))za=Math.round(P(s.da1)/m-2);if(!za){za=Math.max(17,Math.round(zb/3));if(zb-za<9)za=zb-9;}za=Math.round(za);if(zb<=za)throw E('The ring must have more teeth than the pinion.');
    b=b||Math.ceil(o.psi*m);G=blg({type:'internal',m:m,z1:za,z2:zb,b:b,bAuto:!P(s.b)});st=evalInternal(G,L);odNote(nm[1]+' tip',P(s.da2),st.ring.da,notes);
    var ig=mkCyl('spur',nm[0],cylGeo({mn:m,z:za,aln:o.aln,x:0,bm:bl.bm,kb:bl.kb,jm:bl.jm,a:st.a}),{b:b,bAuto:!P(s.b),ds:P(s.ds1),T:L?st.ld.T1:0,n:L?st.ld.n1:0,mat:L?L.m1:null,blText:BLT[o.bm]});ig.type='internal';
    gears=[ig,mkRingGear(nm[1],type,st.ring,m,b,o.aln,L,st,notes)];
    st.calc=[{t:'Pinion inside the ring',steps:[C('Ratio','i',fr('z<sub>2</sub>','z<sub>1</sub>'),fr(zb,za),st.ratio,'',4),C('Centre distance','a',fr('m (z<sub>2</sub> − z<sub>1</sub>)','2'),fr(tr0(m)+' × ('+zb+' − '+za+')','2'),st.a,'mm'),C('Contact ratio','ε<sub>α</sub>','','',st.ea,'')]}].concat(L?[strOther(st,'int')]:[]);
    st.spec={type:type,m:m,z1:za,z2:zb,b:b};
  }else{
    var sz=P(s.z1),pz=P(s.z2),N=Math.round(P(s.N))||3;m=modOf(m,P(s.da1),sz,2);sz=zOf(sz,P(s.da1),m,2,nm[0]);pz=pz?Math.round(pz):(P(s.da2)?Math.round(P(s.da2)/m-2):sz);
    b=b||Math.ceil(o.psi*m);G=blg({type:'planet',m:m,zs:sz,zp:pz,N:N,b:b,bAuto:!P(s.b)});st=evalPlanet(G,L);
    var ga=[sz,pz].map(function(z,k){var g=mkCyl('spur',nm[k],cylGeo({mn:m,z:z,aln:o.aln,x:0,bm:bl.bm,kb:bl.kb,jm:bl.jm,a:st.a}),{b:b,bAuto:!P(s.b),ds:k?0:P(s.ds1),T:L?(k?st.ld.Tp:st.ld.T1):0,n:L?(k?st.ld.np:st.ld.n1):0,mat:L?L.m1:null,blText:BLT[o.bm]});g.type='planetary';return g;});
    ga[1].name=nm[1]+' (make '+N+')';gears=ga.concat([mkRingGear(nm[2],type,st.ring,m,b,o.aln,L,st,notes)]);
    st.calc=[{t:'Planetary set',steps:[C('Ring teeth','z<sub>r</sub>','z<sub>s</sub> + 2 z<sub>p</sub>',sz+' + 2 × '+pz,st.zr,'',0),C('Ratio (ring fixed, sun in, carrier out)','i','1 + '+fr('z<sub>r</sub>','z<sub>s</sub>'),'1 + '+fr(st.zr,sz),st.ratio,'',4),C('Sun to planet centre distance','a',fr('m (z<sub>s</sub> + z<sub>p</sub>)','2'),fr(tr0(m)+' × ('+sz+' + '+pz+')','2'),st.a,'mm'),C('Assembly check','',fr('z<sub>s</sub> + z<sub>r</sub>','N')+' must be a whole number',fr(sz+' + '+st.zr,N),(sz+st.zr)/N,'',3),C('Space between planet tips','','(z<sub>s</sub> + z<sub>p</sub>) m sin '+fr('180°','N')+' − d<sub>a planet</sub>','',((sz+pz)*Math.sin(PI/N)-pz-2)*m,'mm',2)]}].concat(L?[strOther(st,'planet')]:[]);
    st.spec={type:type,m:m,z1:sz,z2:pz,N:N,b:b};
  }
  st.nm=nm;return {st:st,gears:gears,notes:notes};
}
function mkRingGear(name,type,rg,m,b,aln,L,st){
  var th=function(r){return PI/rg.z-rg.psb-(r>rg.rb?inv(Math.acos(rg.rb/r)):0);};
  var geo={d:rg.d,da:rg.da,df:rg.df,db:rg.db,ra:rg.ra,rf:rg.rf,rb:rg.rb,rp:rg.r,z:rg.z,mn:m,at:aln*R,aln:aln*R,beta:0,cb:1,theta:th,phi:PI/rg.z-rg.psb,inner:true,rx:rg.ra-Math.max(0.3*m,0.5)};
  geo.rx=Math.max(geo.rx,geo.rb*1.00001);geo.t1=Math.sqrt(sq(geo.rx/geo.rb)-1);geo.t2=Math.sqrt(sq(geo.rf/geo.rb)-1);
  var g={kind:'ring',type:type,name:name,ring:rg,geo:geo,m:m,z:rg.z,d:rg.d,da:rg.da,df:rg.df,db:rg.db,b:b,hub:null,mat:L?L.m2:null,T:L?st.ld.T2:0,n:0,
    W:[['W1','tip circle (opening)',rg.ra],['W2','pitch circle',rg.r],['W3','base circle (helper only)',rg.rb],['W4','root circle (bottom)',rg.rf]].map(function(e){var t=th(e[2]);return {k:e[0],name:e[1],D:2*e[2],r:e[2],th:t,W:2*e[2]*Math.sin(t),x:e[2]*Math.sin(t),y:e[2]*Math.cos(t),X:2*e[2]*Math.sin(PI/rg.z-t)};})};
  g.calc=calcRing(g);return g;}

/* ---------- worked calculations for the other types ---------- */
function wSteps(W,note){var q=[];W.forEach(function(w){if(w.D)q.push(C('Gap width at the '+w.name,'<b>'+w.k+'</b>',w.th?'D sin θ':'p<sub>x</sub> − thread thickness',w.th?f(w.D,3)+' × sin '+f(w.th*D,4)+'°':'',w.W,'mm'));else q.push(C('Gap width at the '+w.name,'<b>'+w.k+'</b>','p − tooth thickness','',w.W,'mm'));
  q.push(C('Sketch point '+w.k,'x, y','x = W ÷ 2'+(w.th?',  y = r cos θ':''),'','±'+f(w.x,3)+' ,  '+f(w.y,3),'mm'));});return {t:'Tooth gap widths (width method)'+(note||''),steps:q,w:1};}
function calcBevel(g,st,k){var q=g.bev,bg=g.bg,G=g.G,s=[],a,m=tr0(g.m),zz=k?[G.z2,G.z1]:[G.z1,G.z2],dl=f(q.delta*D,3);
  a=[C('Outer module','m','given','',g.m,'mm',4),C('Teeth','z','given','',g.z,'',0),C('Pitch cone angle','δ',k?'Σ − δ<sub>1</sub>':'tan δ<sub>1</sub> = '+fr('sin Σ','z<sub>2</sub> ÷ z<sub>1</sub> + cos Σ'),k?f(G.Sigma,1)+' − '+f(bg.delta[0]*D,4):fr('sin '+f(G.Sigma,1)+'°',G.z2+' ÷ '+G.z1+' + cos '+f(G.Sigma,1)+'°'),q.delta*D,'°',4),
    C('Pitch diameter','d','m z',m+' × '+g.z,q.d,'mm'),C('Outer cone distance','R<sub>e</sub>',fr('d','2 sin δ'),fr(f(q.d,3),'2 sin '+dl+'°'),bg.Re,'mm'),C('Face width','b','≤ R<sub>e</sub> ÷ 3','',bg.b,'mm',2),
    C('Addendum','h<sub>a</sub>','m','',q.ha,'mm'),C('Dedendum','h<sub>f</sub>','1.25 m','1.25 × '+m,q.hf,'mm'),C('Outside diameter (OD)','d<sub>a</sub>','d + 2 m cos δ',f(q.d,3)+' + 2 × '+m+' × cos '+dl+'°',q.da,'mm'),C('Root diameter','d<sub>f</sub>','d − 2.5 m cos δ',f(q.d,3)+' − 2.5 × '+m+' × cos '+dl+'°',q.df,'mm')];
  s.push({t:'Gear size',steps:a});
  a=[C('Tip cone angle','δ<sub>a</sub>','δ + arctan '+fr('h<sub>a</sub>','R<sub>e</sub>'),dl+' + '+f(q.tha*D,3),q.dla*D,'°',4),C('Root cone angle','δ<sub>f</sub>','δ − arctan '+fr('h<sub>f</sub>','R<sub>e</sub>'),dl+' − '+f(q.thf*D,3),q.dlf*D,'°',4),C('Apex to crown distance','X',fr('d','2 tan δ')+' − h<sub>a</sub> sin δ','',q.X,'mm'),C('Module at the small end','m<sub>i</sub>','m '+fr('R<sub>e</sub> − b','R<sub>e</sub>'),m+' × '+fr(f(bg.Re-bg.b,2),f(bg.Re,2)),g.m*(bg.Re-bg.b)/bg.Re,'mm',4)];
  s.push({t:'Cone angles',steps:a});
  a=[C('Virtual teeth on the back cone','z<sub>v</sub>',fr('z','cos δ'),fr(g.z,'cos '+dl+'°'),q.zv,''),C('Virtual pitch radius (back cone length)','r<sub>v</sub>',fr('d','2 cos δ'),fr(f(q.d,3),'2 cos '+dl+'°'),g.geo.rp,'mm'),C('Virtual base radius','r<sub>bv</sub>','r<sub>v</sub> cos α',f(g.geo.rp,3)+' × cos '+f(g.geo.at*D,1)+'°',g.geo.rb,'mm',4)];
  s.push({t:'Back cone (virtual spur gear)',steps:a,eq:curveEq(g.geo)});s.push(wSteps(g.W,' on the back cone'));s.push(calcBody(g));return s;}
function calcWorm(g,st){var w=g.w,G=g.G,m=tr0(g.m);return [
  {t:'Worm size',steps:[C('Axial module','m<sub>x</sub>','given','',g.m,'mm',4),C('Starts','z<sub>1</sub>','given','',g.z,'',0),C('Diameter factor','q',fr('OD','m')+' − 2','',G.q,'',3),C('Pitch diameter','d<sub>1</sub>','q m',tr0(G.q)+' × '+m,w.d1,'mm'),C('Outside diameter (OD)','d<sub>a1</sub>','d<sub>1</sub> + 2m',f(w.d1,3)+' + 2 × '+m,w.da1,'mm'),C('Root diameter','d<sub>f1</sub>','d<sub>1</sub> − 2.4m',f(w.d1,3)+' − 2.4 × '+m,w.df1,'mm'),C('Threaded length','L<sub>w</sub>',(g.z<=2?'(11 + 0.06 z<sub>2</sub>)':'(12.5 + 0.09 z<sub>2</sub>)')+' m','',w.Lw,'mm',1)]},
  {t:'Thread',steps:[C('Axial pitch','p<sub>x</sub>','π m','π × '+m,w.px,'mm',4),C('Lead (helix pitch in CAD)','p<sub>z</sub>','p<sub>x</sub> z<sub>1</sub>',f(w.px,4)+' × '+g.z,w.pz,'mm',4),C('Lead angle','γ','tan γ = '+fr('z<sub>1</sub>','q'),fr(g.z,tr0(G.q)),w.gam*D,'°',4),C('Turns of the helix','N',fr('L<sub>w</sub> + 2 p<sub>x</sub>','p<sub>z</sub>'),'',(w.Lw+2*w.px)/w.pz,'turns',3),C('Thread thickness at the pitch line','s',fr('p<sub>x</sub>','2')+' − j<sub>t</sub>',f(w.px/2,3)+' − '+f(w.B.jt,4),w.sx1,'mm')]},wSteps(g.W,', measured along the axis')];}
function calcWheel(g,st){var w=g.w,o=g.geo,m=tr0(g.m);return [
  {t:'Wheel size',steps:[C('Module','m','same as the worm axial module','',g.m,'mm',4),C('Teeth','z<sub>2</sub>','given','',g.z,'',0),C('Pitch diameter','d<sub>2</sub>','m z<sub>2</sub>',m+' × '+g.z,w.d2,'mm'),C('Throat diameter','d<sub>a2</sub>','d<sub>2</sub> + 2m','',w.da2,'mm'),C('Largest outside diameter','d<sub>e2</sub>','d<sub>a2</sub> + '+(g.G.z1==1?'2':g.G.z1==2?'1.5':'1')+' m','',w.de2,'mm'),C('Root diameter','d<sub>f2</sub>','d<sub>2</sub> − 2.4m','',w.df2,'mm'),C('Throat radius','r<sub>t</sub>',fr('d<sub>1</sub>','2')+' − m','',w.rt,'mm'),C('Face width','b<sub>2</sub>','0.75 or 0.67 × d<sub>a1</sub>','',w.bw,'mm',1),C('Tooth helix angle','β<sub>2</sub>','= worm lead angle γ, same hand','',w.gam*D,'°',4),C('Base diameter, middle section','d<sub>b2</sub>','d<sub>2</sub> cos α','',o.db,'mm'),C('Bronze rim thickness','','2 m','2 × '+m,w.rim,'mm',1)]},wSteps(g.W,' in the middle section'),{t:'Involute curve in the middle section',steps:[C('Base radius','r<sub>b</sub>','','',o.rb,'mm',5),C('Start angle','φ','','',o.phi,'rad',7)],eq:curveEq(o)},calcBody(g)];}
function calcRack(g,st){var r=g.rk,m=tr0(g.m),t=Math.tan(g.G.aln*R);return [
  {t:'Rack size',steps:[C('Module','m','given','',g.m,'mm',4),C('Tooth pitch','p','π m','π × '+m,r.p,'mm',4),C('Teeth on the rack','N',fr('stroke','p')+' + 1',fr(tr0(g.G.stroke),f(r.p,3))+' + 1',r.N,'',0),C('Rack length','L','N p',r.N+' × '+f(r.p,4),r.Lr,'mm',2),C('Tooth height','h','2.25 m','2.25 × '+m,2.25*g.m,'mm'),C('Total height','H','','',r.Hr,'mm',1),C('Flank angle from vertical','α','given','',g.G.aln,'°',1)]},
  {t:'Tooth thickness',steps:[C('At the pitch line','s',fr('p','2')+' − '+fr('j<sub>t</sub>','2'),'',r.sr,'mm'),C('At the tip','s<sub>tip</sub>','s − 2 m tan α',f(r.sr,3)+' − 2 × '+m+' × '+f(t,4),r.sTip,'mm'),C('At the root','s<sub>root</sub>','s + 2.5 m tan α','',r.sRoot,'mm')]},wSteps(g.W)];}
function calcRing(g){var r=g.ring,o=g.geo,m=tr0(g.m);return [
  {t:'Ring size',steps:[C('Module','m','same as the pinion','',g.m,'mm',4),C('Teeth','z','given','',g.z,'',0),C('Pitch diameter','d','m z',m+' × '+g.z,r.d,'mm'),C('Tip diameter (the bore, tips point inward)','d<sub>a</sub>','m (z − 2)',m+' × ('+g.z+' − 2)',r.da,'mm'),C('Root diameter','d<sub>f</sub>','m (z + 2.5)',m+' × ('+g.z+' + 2.5)',r.df,'mm'),C('Base diameter','d<sub>b</sub>','d cos α','',r.db,'mm'),C('Rim thickness','s<sub>r</sub>','3.5 m, at least 6 mm','',r.rim,'mm',2),C('Outside diameter of the ring','D<sub>o</sub>','d<sub>f</sub> + 2 s<sub>r</sub>','',r.Do,'mm',2),C('Face width','b','','',g.b,'mm',1)]},
  {t:'Tooth space',steps:[C('Tooth thickness on the pitch circle','s',fr('π m','2')+' − '+fr('j<sub>t</sub>','2'),'',r.s,'mm'),C('Half space angle at the base circle','φ',fr('π','z')+' − ψ + inv α','',o.phi,'rad',7),C('Curve start (inside the opening)','t<sub>1</sub>','√((r<sub>x</sub> ÷ r<sub>b</sub>)² − 1)','',o.t1,'',5),C('Curve end (root)','t<sub>2</sub>','√((r<sub>f</sub> ÷ r<sub>b</sub>)² − 1)','',o.t2,'',5)],eq:ringEq(o)},wSteps(g.W)];}
function ringEq(o){var rb=n6(o.rb),p=n6(o.phi);return {rows:[['X, right side',rb+'*(sin('+p+'-t)+t*cos('+p+'-t))'],['Y, right side',rb+'*(cos('+p+'-t)-t*sin('+p+'-t))'],['X, left side','-'+rb+'*(sin('+p+'-t)+t*cos('+p+'-t))'],['Y, left side',rb+'*(cos('+p+'-t)-t*sin('+p+'-t))'],['t start',n6(o.t1)],['t end',n6(o.t2)]],note:'Angles are in radians. The tooth space is centred on the vertical Y axis, the ring centre is at 0,0.'};}
function strOther(st,k){var L=st.ld,q=[];
  if(k=='worm'){q=[C('Input power','P',fr('T<sub>1</sub> n<sub>1</sub>','9550'),fr(f(L.T1,2)+' × '+f(L.n1,0),'9550'),L.P,'kW'),C('Wheel torque','T<sub>2</sub>','T<sub>1</sub> i η',f(L.T1,2)+' × '+f(st.ratio,3)+' × '+f(st.eta,3),L.T2,'N·m',1),C('Wheel tangential force = worm axial force','F<sub>t2</sub>',fr('2000 T<sub>2</sub>','d<sub>2</sub>'),'',L.Ft2,'N',0),C('Worm tangential force = wheel axial force','F<sub>t1</sub>','','',L.Ft1,'N',0),C('Separating force','F<sub>r</sub>','','',L.Fr,'N',0),C('Wheel bending safety','S<sub>F</sub>',fr('F<sub>b</sub>','F<sub>t2</sub> K<sub>s</sub>'),fr(f(L.cap,0),f(L.Ft2,0)+' × '+f(L.Ks,2)),L.fsB,'',2),C('Wheel wear safety','S<sub>W</sub>',fr('K<sub>w</sub> d<sub>2</sub> b','F<sub>t2</sub> K<sub>s</sub>'),'',L.fsW,'',2),C('Heat lost','','P (1 − η)','',L.loss,'W',0),C('Oil temperature rise, still air','ΔT','','',L.dT,'K',0)];return {t:'Forces, strength and heat',steps:q};}
  var fB=L.fsB?Math.min.apply(null,L.fsB):null,fH=L.fsH?Math.min.apply(null,[].concat(L.fsH)):null;
  q.push(C('Input power','P',fr('T n','9550'),fr(f(L.T1||0,2)+' × '+f(L.n1||0,1),'9550'),L.P,'kW'));q.push(C('Pitch line speed','v','','',L.vel,'m/s',2));q.push(C('Tangential force','F<sub>t</sub>',fr('2000 T','d'),'',L.Ft||L.F,'N',0));
  if(k=='bevel'){q.push(C('Pinion axial / radial force','F<sub>a1</sub> / F<sub>r1</sub>','F<sub>t</sub> tan α sin δ<sub>1</sub>  /  F<sub>t</sub> tan α cos δ<sub>1</sub>','',f(L.Fa1,0)+' / '+f(L.Fr1,0),'N'));q.push(C('Wheel axial / radial force','F<sub>a2</sub> / F<sub>r2</sub>','','',f(L.Fa2,0)+' / '+f(L.Fr2,0),'N'));}
  if(L.fsB)L.fsB.forEach(function(v,i){q.push(C('Bending safety, '+(k=='planet'?['sun','planet','ring'][i]:k=='rack'?['pinion','rack'][i]:'gear '+(i+1)),'S<sub>F'+(i+1)+'</sub>',fr('σ<sub>b</sub> b π m y C<sub>v</sub>','F<sub>t</sub> K<sub>s</sub>'),L.cap?fr(f(L.cap[i],0),f((L.Ft||L.F)*L.Ks,0)):'',v,'',2));});
  if(L.sH1)q.push(C('Contact stress, sun and planet / planet and ring','σ<sub>H</sub>','','',f(L.sH1,0)+' / '+f(L.sH2,0),'MPa'));else if(L.sH)q.push(C('Contact stress','σ<sub>H</sub>','Z<sub>E</sub> Z<sub>H</sub> Z<sub>ε</sub> √('+fr('F<sub>t</sub> K<sub>s</sub> (i ± 1)','b d<sub>1</sub> i')+')','',L.sH,'MPa',0));
  if(fH)q.push(C('Lowest contact safety','S<sub>H</sub>',fr('σ<sub>H allowed</sub>','σ<sub>H</sub>'),'',fH,'',2));
  return {t:'Forces and strength',steps:q};}

/* ================= arrangements ================= */
var GN={bevel:['Bevel gear 1 (pinion)','Bevel gear 2'],worm:['Worm','Worm wheel'],rack:['Pinion','Rack'],internal:['Pinion','Ring gear'],planetary:['Sun','Planet','Ring gear']};
function namesFor(type,k,multi,n0){if(CYL[type])return ['Gear '+(n0+1),'Gear '+(n0+2)];var a=GN[type];return multi?a.map(function(x){return 'Stage '+(k+1)+' '+x.charAt(0).toLowerCase()+x.slice(1);}):a;}
function mats(L){return {m1:mat(L.mat1),m2:mat(L.mat2)};}
function loadOf(type,I){var d=UR_DEF[type],L=I.load||{},T=P(L.T1),n=P(L.n1);if(!T&&P(L.P)>0&&n)T=9550*P(L.P)/n;
  return {T1:T,n1:n,Ks:P(L.Ks)||1.25,SFb:P(L.SFb)||1.25,SFh:P(L.SFh)||1,m1:mat(L.mat1||d.mat1),m2:mat(L.mat2||d.mat2)};}
function blank(R0){return {ok:true,gears:[],stages:[],calc:[],checks:[],kpis:[],shafts:[]};}
function solveDims(type,arr,I,L){
  var o=shOpts(type,I),res=blank(),i,k,B;res.type=type;res.arr=arr;res.load=L;
  if(arr=='single'){
    if(CYL[type]){
      var q=I.gears[0],mz=P(I.mateZ),list=[{m:P(q.m),z:P(q.z),da:P(q.da),x:PN(q.x)}],rs=resolveCyl(type,list,{beta:o.beta,aln:o.aln,defBeta:o.defBeta,noBalance:true}),beta=type=='spur'?0:rs.beta,b=P(q.b)||autoB(type,rs.m,beta,o.psi);
      var z2=mz||rs.g[0].z,aD=rs.m*(rs.g[0].z+z2)/(2*Math.cos(beta*R)),geo=cylGeo({mn:rs.m,z:rs.g[0].z,x:rs.g[0].x,beta:beta,aln:o.aln,a:aD,bm:o.bm,kb:o.kb,jm:o.jm,hand:o.hand});
      var g=mkCyl(type,'Gear',geo,{b:b,bAuto:!P(q.b),ds:P(q.ds),T:L?L.T1:0,n:L?L.n1:0,mat:L?L.m1:null,blText:BLT[o.bm]}),ck=[];stdCheck(rs.m,beta>0,ck);cylChecks(g,ck,false);
      res.gears=[g];res.checks=rs.notes.concat(ck);
      if(L){var g2=cylGeo({mn:rs.m,z:z2,x:-rs.g[0].x,beta:beta,aln:o.aln,a:aD,bm:o.bm,kb:o.kb,jm:o.jm}),st=evalMesh(geo,g2,{type:CYL[type],b:b,L:matL(L),nm:['this gear','a mate with '+z2+' teeth']});
        res.checks=res.checks.concat(st.checks);res.calc=calcMesh(st,['this gear','its mate']).slice(1);res.shafts=[{n:L.n1,T:L.T1,g:[0]}];res.sf=st.minFS;if(!mz)res.checks.unshift(CHK('info','Mating gear not given: strength is checked against a gear with the same number of teeth.'));}
      res.kpis=[KPI('Module',tr0(g.m),'mm'),KPI('Teeth',g.z,''),KPI('OD',f(g.da,2),'mm'),KPI('Pitch diameter',f(g.d,2),'mm')].concat(beta?[KPI('Helix angle',f(beta,2),'°')]:[]).concat([KPI('Width',tr0(g.b,1),'mm')]);
      res.spec={gears:[{m:rs.m,z:rs.g[0].z,x:rs.g[0].x,b:b}],beta:beta};
      return finish(res);
    }
    var s1=I.stages[0];B=buildStage(type,s1,o,L,namesFor(type,0,false,0));
    res.stages=[B.st];res.checks=B.notes.concat(B.st.checks);res.calc=B.st.calc;
    var part=type=='worm'?(I.part=='1'?1:0):type=='rack'||type=='internal'?1:0;res.gears=type=='planetary'?B.gears:[B.gears[part]];res.part=part;
    var g0=res.gears[0];res.kpis=[KPI('Module',tr0(g0.m),'mm'),KPI(g0.kind=='worm'?'Starts':'Teeth',g0.z,'')].concat(g0.da?[KPI(g0.kind=='ring'?'Tip diameter':'OD',f(g0.da,2),'mm')]:[]).concat(g0.L?[KPI('Length',f(g0.L,1),'mm')]:[]).concat([KPI('Width',f(g0.kind=='worm'?g0.w.Lw:g0.b,1),'mm')]);
    if(L)res.sf=B.st.minFS;res.spec={stages:[B.st.spec]};return finish(res);
  }
  if(arr=='train'&&CYL[type]){
    var G=I.gears.filter(function(q){return P(q.z)||P(q.da);});if(G.length<3)throw E('A gear train needs at least 3 gears. For two gears use "2 gear pair".');
    var r=resolveCyl(type,G.map(function(q){return {m:P(q.m),z:P(q.z),da:P(q.da),x:PN(q.x)};}),{beta:o.beta,aln:o.aln,defBeta:o.defBeta}),be=type=='spur'?0:r.beta,bb=0,geos=[],meshes=[],cb=Math.cos(be*R),amax=0;
    for(i=0;i<G.length-1;i++)amax=Math.max(amax,r.m*(r.g[i].z+r.g[i+1].z)/(2*cb));
    var hands=o.hand;for(i=0;i<G.length;i++)geos.push(cylGeo({mn:r.m,z:r.g[i].z,x:r.g[i].x,beta:be,aln:o.aln,a:amax,bm:o.bm,kb:o.kb,jm:o.jm,hand:(i%2==0)==(o.hand=='R')?'R':'L'}));
    var T=L?L.T1:0,n=L?L.n1:0,sh=[],bw=G.map(function(q){return P(q.b)||P(I.gears[0].b)||autoB(type,r.m,be,o.psi);});stdCheck(r.m,be>0,res.checks);res.checks=r.notes.concat(res.checks);
    sh.push({n:n,T:T,g:[0],dir:1});
    for(i=0;i<G.length-1;i++){var ml=null;if(L){ml=matL(mix(L,{T1:T,n1:n}));ml.m2=i==G.length-2?L.m2:L.m1;ml.rev=[i>0?0.7:1,i<G.length-2?0.7:1];}
      var me=evalMesh(geos[i],geos[i+1],{type:CYL[type],b:Math.min(bw[i],bw[i+1]),L:ml,nm:['gear '+(i+1),'gear '+(i+2)]});me.calc=calcMesh(me,me.nm);meshes.push(me);T*=me.ratio*me.eta;n/=me.ratio;sh.push({n:n,T:T,g:[i+1],dir:i%2?1:-1,idler:i<G.length-2});}
    for(i=0;i<G.length;i++)res.gears.push(mkCyl(type,'Gear '+(i+1)+(i==0?' (driver)':i<G.length-1?' (idler)':' (driven)'),geos[i],{b:bw[i],bAuto:!P(G[i].b),ds:P(G[i].ds),T:i>0&&i<G.length-1?0:sh[i].T,n:sh[i].n,mat:L?(i==G.length-1?L.m2:L.m1):null,blText:BLT[o.bm]}));
    res.gears.forEach(function(g){cylChecks(g,res.checks,true);});meshes.forEach(function(q){res.checks=res.checks.concat(q.checks);});
    res.chain=meshes;res.stages=[];res.ratio=r.g[r.g.length-1].z/r.g[0].z;res.eta=Math.pow(0.98,meshes.length);res.shafts=sh;var cc=meshes.reduce(function(a,q){return a+q.a;},0);
    var zs=r.g.map(function(q){return q.z;});
    res.calc=[{t:'Whole gear train',steps:[C('Total ratio','i',fr('z<sub>last</sub>','z<sub>first</sub>')+'  (idlers cancel out)',meshes.map(function(q){return fr(q.g[1].z,q.g[0].z);}).join(' × ')+' = '+fr(zs[zs.length-1],zs[0]),res.ratio,'',4),C('First shaft to last shaft, in a straight line','Σa',meshes.map(function(q,j){return 'a<sub>'+(j+1)+'</sub>';}).join(' + '),meshes.map(function(q){return f(q.a,2);}).join(' + '),cc,'mm'),C('Turning direction of the last gear','',''+(zs.length-1)+' meshes','',zs.length%2?'same as the first gear':'opposite to the first gear',''),C('Efficiency','η','0.98<sup>meshes</sup>','0.98<sup>'+meshes.length+'</sup>',res.eta*100,'%',1)]}].concat(sysSteps(res,L));
    meshes.forEach(function(q){res.calc=res.calc.concat(q.calc);});
    res.kpis=[KPI('Gears',zs.length,''),KPI('Teeth',zs.join(' / '),''),KPI('Module',tr0(r.m),'mm'),KPI('Total ratio',f(res.ratio,3),''),KPI('Shaft to shaft',f(cc,1),'mm')];
    if(L)res.kpis.push(KPI('Output',f(n,1)+' rpm, '+f(T,1),'N·m'));res.sf=L?Math.min.apply(null,meshes.map(function(q){return q.minFS;})):0;
    res.spec={gears:r.g.map(function(g,j){return {m:r.m,z:g.z,x:g.x,b:bw[j]};}),beta:be};return finish(res);
  }
  /* pair, gearbox, and trains of other gear types: stages one after another */
  var S=arr=='pair'?[I.stages[0]]:I.stages,TT=L?L.T1:0,nn=L?L.n1:0,n0=0,hand=o.hand,ratio=1,eta=1;res.shafts=[{n:nn,T:TT,g:[]}];
  for(k=0;k<S.length;k++){
    var ty=arr=='pair'?type:(S[k].type||type),ok2=mix(o,{hand:hand,defBeta:UR_DEF[ty].beta||20,psi:P(I.psi)||UR_DEF[ty].psi}),LL=L?mix(L,{T1:TT,n1:nn}):null;if(LL&&ty=='worm'){if(L.m2.id!='cusn'&&L.m2.id!='ci')LL.m2=mat('cusn');}
    if(ty=='rack'&&k<S.length-1)throw E('A rack turns rotation into straight motion, so it can only be the last stage.');
    try{B=buildStage(ty,S[k],ok2,LL,namesFor(ty,k,S.length>1,n0));}catch(e){if(e.user&&S.length>1)throw E('Stage '+(k+1)+': '+e.message);throw e;}
    var gi=res.gears.length;res.gears=res.gears.concat(B.gears);res.stages.push(B.st);B.st.idx=gi;
    var pre=S.length>1?'Stage '+(k+1)+': ':'';B.notes.concat(B.st.checks).forEach(function(c){res.checks.push(CHK(c.t,pre+c.m));});
    B.st.calc.forEach(function(c){res.calc.push({t:pre+c.t,steps:c.steps,eq:c.eq,w:c.w});});
    res.shafts[k].g.push(gi);if(B.st.ratio){TT*=B.st.ratio*B.st.eta;nn/=B.st.ratio;ratio*=B.st.ratio;}eta*=B.st.eta;res.shafts.push({n:nn,T:TT,g:[gi+(ty=='planetary'?2:1)],line:ty=='rack'});
    n0+=CYL[ty]?2:0;if(CYL[ty]&&ty!='spur')hand=B.gears[1].hand;
  }
  for(k=0;k<S.length-1;k++){var gk=res.gears[res.stages[k].idx+1],nx=res.stages[k+1];if(res.stages[k].kind=='cyl'&&nx.kind=='cyl'){var cl=nx.a-gk.da/2-(res.gears[nx.idx+1].hub?res.gears[nx.idx+1].hub.ds/2:0);
    res.checks.push(cl>3?CHK('ok','The big gear of stage '+(k+1)+' clears the shaft of stage '+(k+2)+' by '+f(cl,1)+' mm.'):CHK('bad','The big gear of stage '+(k+1)+' (OD '+f(gk.da,1)+') hits the next shaft, '+f(nx.a,1)+' mm away. Make stage '+(k+2)+' larger or stage '+(k+1)+' smaller.'));}}
  res.ratio=ratio;res.eta=eta;var last=res.stages[res.stages.length-1];
  if(S.length>1){res.calc.unshift({t:'Whole gearbox',steps:[C('Total ratio','i',res.stages.map(function(q,j){return 'i<sub>'+(j+1)+'</sub>';}).join(' × '),res.stages.map(function(q){return q.ratio?f(q.ratio,4):'rack';}).join(' × '),ratio,'',4),C('Overall efficiency','η',res.stages.map(function(q,j){return 'η<sub>'+(j+1)+'</sub>';}).join(' × '),res.stages.map(function(q){return f(q.eta,3);}).join(' × '),eta*100,'%',1)].concat(res.stages.every(function(q){return q.kind=='cyl';})?[C('Input shaft to output shaft, in a straight line','Σa','a<sub>1</sub> + a<sub>2</sub> …',res.stages.map(function(q){return f(q.a,2);}).join(' + '),res.stages.reduce(function(a,q){return a+q.a;},0),'mm')]:[])});}
  if(L)res.calc=res.calc.slice(0,S.length>1?1:0).concat(sysSteps(res,L),res.calc.slice(S.length>1?1:0));
  if(S.length>1)res.kpis=[KPI('Stages',S.length,''),KPI('Total ratio',f(ratio,3),''),KPI('Ratios',res.stages.map(function(q){return q.ratio?f(q.ratio,2):'rack';}).join(' × '),'')].concat(res.stages.map(function(q,j){return KPI('Stage '+(j+1)+' centres',f(q.a,2),'mm');}));
  else{var a=res.gears;res.kpis=[KPI('Module',tr0(a[0].m),'mm'),KPI(type=='worm'?'Starts / teeth':'Teeth',a.map(function(g){return g.z;}).join(' / '),'')].concat(last.ratio?[KPI('Ratio',f(last.ratio,3),'')]:[]).concat([KPI(type=='bevel'?'Cone distance':'Centre distance',f(last.a,2),'mm')]).concat(a.map(function(g){return g.da?KPI((g.kind=='ring'?'Ring tip Ø':'OD '+(a.length>2?g.name.split(' ')[0].toLowerCase():(a.indexOf(g)+1))),f(g.da,2),'mm'):KPI('Rack length',f(g.L,1),'mm');}));}
  if(L){if(last.kind=='rack')res.kpis.push(KPI('Rack force',f(last.ld.F||last.ld.Ft,0),'N'));else res.kpis.push(KPI('Output',f(nn,1)+' rpm, '+f(TT,1),'N·m'));res.sf=Math.min.apply(null,res.stages.map(function(q){return q.minFS;}));}
  res.spec={stages:res.stages.map(function(q){return q.spec;})};return finish(res);
}
function sysSteps(res,L){if(!L)return [];var q=[];
  q.push(C('Input power','P',fr('T<sub>in</sub> n<sub>in</sub>','9550'),fr(f(L.T1,2)+' × '+f(L.n1,1),'9550'),L.T1*L.n1/9550,'kW'));
  res.shafts.forEach(function(s,k){if(s.line)return;q.push(C('Shaft '+(k+1)+' speed','n<sub>'+(k+1)+'</sub>',k?'n<sub>'+k+'</sub> ÷ i<sub>'+k+'</sub>':'given','',s.n,'rpm',2));q.push(C('Shaft '+(k+1)+' torque','T<sub>'+(k+1)+'</sub>',k?'T<sub>'+k+'</sub> i<sub>'+k+'</sub> η<sub>'+k+'</sub>':'given','',s.T,'N·m',2));
    if(!s.idler){var M=s.M||0;q.push(C('Shaft '+(k+1)+' smallest diameter',M?'d<sub>s</sub>, torque and load':'d<sub>s</sub>','('+fr(M?'16 √((1.5 M)² + T²) × 1000':'16 T × 1000','π × 30')+')<sup>1/3</sup> × 1.05','',shaftFromT(Math.sqrt(sq(1.5*M)+sq(s.T))),'mm (next standard)',0));}});
  return [{t:'Speed, torque and shafts',steps:q}];}
function finish(res){var b=0,w=0;res.checks.forEach(function(c){if(c.t=='bad')b++;if(c.t=='warn')w++;});res.nbad=b;res.nwarn=w;res.verdict=b?'bad':w?'warn':'ok';
  if(res.sf)res.kpis.push(KPI('Lowest safety',f(res.sf,2),'',res.sf<1?'bad':'ok'));return res;}

/* ================= real design: from load, speed and torque ================= */
var ETY={spur:0.98,helical:0.98,herringbone:0.98,bevel:0.97,worm:0.75,rack:0.97,internal:0.98,planetary:0.97};
function realSpec(type,I){
  var L=I.load||{},n1=P(L.n1),n2=P(L.n2),T1=P(L.T1),T2=P(L.T2),F=P(L.F)*({N:1,kN:1000,kg:9.81,t:9810}[L.Fu||'kg']),Rr=P(L.R),Pk=P(L.P),notes=[],i=0,T2w=T2,sub=I.sub||'pair',nst=sub=='box'?(Math.round(P(I.nst))||0):sub=='train'?1+Math.max(1,Math.round(PN(I.idlers)===null?1:P(I.idlers))):1,src='';
  if(!n1&&!n2)throw E('Give the input rpm, or the output rpm.');
  if(!T1&&Pk&&n1){T1=9550*Pk/n1;notes.push(CHK('info','Input torque from power: T = 9550 × '+tr0(Pk)+' ÷ '+tr0(n1)+' = '+f(T1,2)+' N·m.'));}
  if(F&&Rr){var Tf=F*Rr/1000;if(!T2w){T2w=Tf;notes.push(CHK('info','Output torque from the load: '+f(F,0)+' N × '+tr0(Rr)+' mm ÷ 1000 = '+f(Tf,1)+' N·m.'));}else if(Tf>T2w*1.02){notes.push(CHK('warn','The load needs '+f(Tf,1)+' N·m at the output, more than the '+f(T2w,1)+' N·m you gave. The larger value was used.'));T2w=Tf;}}
  if(n1&&n2)i=n1/n2;var e0=ETY[type]||0.97;
  if(!i&&T1&&T2w){i=T2w/(T1*e0);src='t';notes.push(CHK('info','Ratio found from the torques: '+f(T2w,1)+' ÷ ('+f(T1,2)+' × '+e0+') = '+f(i,3)+'.'));}
  if(!i&&(type=='rack'||sub=='single')){i=1;}
  if(!i)throw E('Give input rpm and output rpm (or both torques), so the ratio is known.');
  if(!n1)n1=n2*i;if(!n2)n2=n1/i;var up=i<1;if(up&&(!CYL[type]))throw E('The output is faster than the input. Use spur, helical or herringbone gears for this.');
  if(sub=='box'&&!nst){var cap=type=='worm'?60:type=='planetary'?9:6.3;nst=Math.max(CYL[type]?2:1,Math.ceil(Math.log(Math.max(i,1.01))/Math.log(cap)-1e-9));nst=Math.min(5,nst);notes.push(CHK('info','Number of stages chosen for ratio '+f(i,2)+': '+nst+'.'));}
  var eta=Math.pow(sub=='train'||sub=='box'?0.98:e0,Math.max(1,nst));if(type=='worm'&&sub=='box')eta=0.75*Math.pow(0.98,nst-1);
  if(!T1&&!T2w)throw E('Give the input torque, the output torque, the power, or the load with its radius.');
  var need=T2w?T2w/(i*eta):0,Td=Math.max(T1,need);
  if(T1&&need){if(need>T1*1.01)notes.push(CHK('bad','The input torque '+f(T1,2)+' N·m gives only about '+f(T1*i*eta,1)+' N·m at the output, but '+f(T2w,1)+' N·m is needed. The gears are sized for the needed torque; the motor must give '+f(need,2)+' N·m, or use a higher ratio.'));
    else notes.push(CHK('ok','The input torque is enough: about '+f(T1*i*eta,1)+' N·m at the output, '+f(T2w,1)+' N·m needed.'));}
  var d=UR_DEF[type];return {n1:n1,n2:n2,i:i,T1:Td,T2:T2w,F:F,R:Rr,nst:nst,sub:sub,eta:eta,notes:notes,Ks:P(L.Ks)||1.25,SFb:P(L.SFb)||1.25,SFh:P(L.SFh)||1,m1:mat(L.mat1||d.mat1),m2:mat(L.mat2||d.mat2),span:P(L.span)||300,up:up,single:sub=='single'};
}
function splitRatio(i,n,types){var k,a=[],c=1.2,base=Math.pow(i,1/n);if(types[0]=='worm'&&n>1){var r=Math.pow(i/20,1/(n-1));a=[r<1.4?i/Math.pow(1.6,n-1):r>5?i/Math.pow(5,n-1):20];for(k=1;k<n;k++)a.push(Math.pow(i/a[0],1/(n-1)));return a;}
  if(types[0]=='bevel'&&n>1){a=[Math.min(3,Math.max(1.2,base*0.75))];var b2=Math.pow(i/a[0],1/(n-1));for(k=1;k<n;k++)a.push(b2*Math.pow(c,(n-2)/2-(k-1)));return a;}
  for(k=0;k<n;k++)a.push(base*(types[k]=='planetary'?1:Math.pow(c,(n-1)/2-k)));return a;}
function designReal(type,I){
  var q=realSpec(type,I),o=shOpts(type,I),beta=type=='spur'?0:(o.beta||o.defBeta),notes=q.notes,sp,k,err;
  function size(ty,i,T,n,ds1,ds2,zf){var d=UR_DEF[ty],S={T1:T,Fload:0,n1:n,Ks:q.Ks,m1:q.m1,m2:ty=='worm'&&q.m2.id!='cusn'&&q.m2.id!='ci'?mat('cusn'):q.m2,beta:ty=='herringbone'?(o.beta||30):(o.beta||d.beta||20),betam:35,Sigma:P(I.Sigma)||90,spiral:I.spiral=='1',aln:o.aln,psi:P(I.psi)||d.psi,SFb:q.SFb,SFh:q.SFh,bm:o.bm||1,kb:o.kb,jm:o.jm,integral1:!!I.integral,N:Math.round(P(I.N))||3,z1fixed:0,stroke:P(I.stroke)||500,hr:0,bFixed:0,qfixed:0,i:i,ds1:ds1,ds2:ds2,travel:P(I.travel)||0};
    if(ty=='rack'&&!S.travel)S.travel=0;var st=sizeStageOf(ty,S);if(st.fail){if(st.any){notes.push(CHK('bad','No standard gear carries this load with the chosen material and safety. The strongest try is shown: choose stronger steel, more width or smaller safety, or add a stage.'));st=st.any;}else throw E(ty=='worm'&&i<5?'A worm stage needs a ratio of 5 or more. Use fewer stages.':'No gear fits this load, ratio and shaft. Choose a stronger material, or a gearbox with more stages.');}return st;}
  var span=q.span,Mb=q.F?q.F*span/4000:0;
  function shd(T,M){return shaftFromT(Math.sqrt(sq(1.5*(M||0))+sq(T)));}
  function sty(ty,st,ds1,ds2){var G=st.G,z={type:ty,m:G.mn||G.m||G.mx,z1:ty=='planetary'?G.zs:G.z1,z2:ty=='planetary'?G.zp:G.z2,b:ty=='worm'?st.w.bw:ty=='bevel'?st.bg.b:G.b,ds1:ds1,ds2:ds2};if(ty=='worm')z.q=G.q;if(ty=='planetary')z.N=G.N;if(ty=='bevel'){z.Sigma=G.Sigma;z.spiral=G.spiral?'1':'0';}if(ty=='rack')z.stroke=G.stroke;if(CYL[ty]&&ty!='spur')z.beta=G.beta;return z;}
  var ds1=P(I.dsIn)||shd(q.T1),ds2=P(I.dsOut)||shd(q.T1*q.i*q.eta,Mb);
  if(q.F)notes.push(CHK('info','Output shaft Ø'+ds2+' mm: carries the torque and the load of '+f(q.F,0)+' N in the middle of a '+tr0(span)+' mm bearing span.'));
  if(q.sub=='single'||q.sub=='pair'||(q.sub=='box'&&q.nst==1)){
    var ii=q.up?1/q.i:q.i;if(ii>UR_DEF[type].maxI)notes.push(CHK('warn','Ratio '+f(ii,2)+' is high for one '+type+' stage (usual limit '+UR_DEF[type].maxI+'). A gearbox with more stages will be smaller.'));
    var st;if(q.up){st=size(type,ii,q.T1*q.i,q.n1/q.i,ds2,ds1);var z=sty(type,st,ds1,ds2);k=z.z1;z.z1=z.z2;z.z2=k;sp={stages:[z]};}else{st=size(type,Math.max(ii,1),q.T1,q.n1,ds1,ds2);sp={stages:[sty(type,st,ds1,ds2)]};}
  }else if(q.sub=='train'&&CYL[type]){
    var iu=q.up?1/q.i:q.i;if(iu>UR_DEF[type].maxI)notes.push(CHK('warn','Ratio '+f(iu,2)+' is high for a simple train, because idlers do not change the ratio. Use a gearbox.'));
    var id=q.nst-1,mW=q.m1;var s0=size(type,Math.max(iu,1),q.up?q.T1*q.i:q.T1,q.up?q.n1/q.i:q.n1,q.up?ds2:ds1,q.up?ds1:ds2),G0=s0.G,za=G0.z1,zb=G0.z2,gs=[],zi,span2=P(I.cover);
    /* idler bends both ways: needs about 1/0.7 more width */
    var bT=Math.ceil(G0.b/0.7);if(q.up){k=za;za=zb;zb=k;}
    if(span2>0){zi=Math.round((2*span2*Math.cos(G0.beta*R)/G0.mn-za-zb)/(2*id));if(zi<17){notes.push(CHK('warn','The distance to cover is too short for '+id+' idler'+(id>1?'s':'')+'. The smallest good idler was used.'));zi=Math.max(17,Math.min(za,zb));}}else zi=Math.max(17,Math.round(Math.sqrt(za*zb)));
    gs.push({m:G0.mn,z:za,b:bT,ds:ds1});for(k=0;k<id;k++)gs.push({m:G0.mn,z:zi,b:bT});gs.push({m:G0.mn,z:zb,b:bT,ds:ds2});sp={gears:gs,beta:type=='spur'?0:G0.beta};
  }else{
    var n=q.nst,types=[];for(k=0;k<n;k++)types.push(I['ty'+k]||(k==0?type:type=='bevel'||type=='worm'?'helical':type=='rack'?'rack':type));
    if(type=='rack'){for(k=0;k<n-1;k++)types[k]='helical';types[n-1]='rack';}
    if(type=='internal')types=types.map(function(t,j){return I['ty'+j]||'internal';});
    var nr=type=='rack'?n-1:n,rr=splitRatio(q.i,Math.max(1,nr),types),T=q.T1,nn=q.n1,left=q.i,dIn=ds1;sp={stages:[]};
    for(k=0;k<n;k++){var rk=types[k]=='rack'?1:(k==nr-1?left:rr[k]);if(rk<1)rk=1;
      if(rk>UR_DEF[types[k]].maxI*1.05)notes.push(CHK('warn','Stage '+(k+1)+' ratio '+f(rk,2)+' is high. Add one more stage.'));
      if(types[k]=='planetary'&&rk<3)throw E('A planetary stage needs a ratio of 3 or more. Use fewer stages.');
      var dOut=k==n-1?ds2:shd(T*rk*(ETY[types[k]])),sk=size(types[k],rk,T,nn,dIn,types[k]=='rack'?0:dOut),z2=sty(types[k],sk,dIn,types[k]=='rack'?0:dOut);sp.stages.push(z2);if(sk.ratio){T*=sk.ratio*sk.eta;nn/=sk.ratio;left/=sk.ratio;}dIn=dOut;}
    /* make room: next centre distance must clear the wheel before it */
    for(k=0;k<n-1;k++){var a=sp.stages[k],b=sp.stages[k+1];if(CYL[a.type]&&CYL[b.type]){var cbA=Math.cos((a.beta||0)*R),cbB=Math.cos((b.beta||0)*R),guard=0;while(guard++<60&&b.m*(b.z1+b.z2)/(2*cbB)-(b.ds2||0)/2-a.m*(a.z2/cbA+2)/2<4){var rq=b.z2/b.z1;b.z1++;b.z2=Math.round(b.z1*rq);}}}
  }
  sp.sub=q.sub=='single'?'single':q.sub=='pair'||(q.sub=='box'&&q.nst==1)?'pair':q.sub=='train'?'train':'box';
  return {q:q,spec:sp};
}
/* solve everything for the screen. st: {type, path, arr, inp} */
function solveAll(type,path,arr,I){
  try{
    var res,L=null,rd,adj;
    if(arr=='real'){
      rd=designReal(type,I);adj=I.adj&&I.adj.on?I.adj:null;var sp=rd.spec,q=rd.q,I2;
      if(adj){sp=JSON.parse(JSON.stringify(adj.spec));sp.sub=rd.spec.sub;}
      L={T1:q.T1,n1:q.n1,Ks:q.Ks,SFb:q.SFb,SFh:q.SFh,m1:q.m1,m2:q.m2};I2=mix(I,{stages:sp.stages,gears:sp.gears,beta:sp.beta||0,a:0,psi:0});
      var ar=sp.sub;if(ar=='single'&&CYL[type]){var s=sp.stages[0];I2.gears=[{m:s.m,z:s.z1,b:s.b,ds:s.ds1,x:s.x1}];I2.mateZ=s.z2;I2.beta=s.beta||0;}
      if(ar=='train'&&!CYL[type])ar='box';
      res=solveDims(type,ar,I2,L);res.real=q;res.sizeSpec=sp;res.adjusted=!!adj;
      res.checks=q.notes.concat(res.checks);var act=ar=='single'?(CYL[type]?sp.stages[0].z2/sp.stages[0].z1:(res.stages[0].ratio||1)):res.ratio||1,er=(act/q.i-1)*100;
      if(type!='rack'&&q.sub!='single'&&Math.abs(er)>0.05)res.checks.unshift(CHK(Math.abs(er)>3?'bad':Math.abs(er)>1?'warn':'info','Output speed is '+f(q.n1/act,2)+' rpm, you asked for '+f(q.n2,2)+' ('+(er>0?'−':'+')+f(Math.abs(er),2)+' %). Teeth must be whole numbers.'));
      var eT=q.T1*act*(res.eta||0.98);
      res.kpis=[KPI('Speed',f(q.n1,0)+' → '+f(q.n1/act,1),'rpm'),KPI('Torque',f(q.T1,1)+' → '+f(eT,1),'N·m')].concat(res.kpis.filter(function(k){return k.l!='Output';}));
      if(q.F&&res.shafts.length){var ls=res.shafts[res.shafts.length-1];ls.M=q.F*q.span/4000;}
      var qs=[];qs.push(C('Wanted ratio','i',q.T2&&!P(I.load.n2)?fr('T<sub>out</sub>','T<sub>in</sub> η'):fr('n<sub>in</sub>','n<sub>out</sub>'),fr(f(q.n1,2),f(q.n2,3)),q.i,'',4));if(q.F&&q.R)qs.push(C('Torque made by the load','T<sub>out</sub>',fr('F R','1000'),fr(f(q.F,1)+' × '+tr0(q.R),'1000'),q.F*q.R/1000,'N·m',2));
      if(q.T2)qs.push(C('Input torque needed','T<sub>in</sub>',fr('T<sub>out</sub>','i η'),fr(f(q.T2,2),f(q.i,3)+' × '+f(q.eta,3)),q.T2/(q.i*q.eta),'N·m',3));qs.push(C('Torque used for the design','T','the larger of given and needed','',q.T1,'N·m',3));qs.push(C('Power','P',fr('T n','9550'),fr(f(q.T1,3)+' × '+f(q.n1,1),'9550'),q.T1*q.n1/9550,'kW'));
      if(q.F)qs.push(C('Bending of the output shaft','M',fr('F L','4000'),fr(f(q.F,0)+' × '+tr0(q.span),'4000'),q.F*q.span/4000,'N·m',1));
      res.calc=[{t:'Your load, speed and torque',steps:qs}].concat(res.calc.length&&res.calc.some(function(c){return c.t.indexOf('Speed, torque')==0;})?res.calc.filter(function(c){return c.t.indexOf('Speed, torque')!=0;}).slice(0):res.calc);
      if(res.shafts.length>1)res.calc.splice(1,0,sysSteps(res,L)[0]);
      res.kpis=res.kpis.slice(0,8);res.arr='real';res.view=ar;finishV(res);
    }else{
      var Lq=loadOf(type,I);if(path=='design'){if(!Lq.T1||!Lq.n1)throw E('Give input rpm and input torque (or power). Gear Design checks the strength, so it needs them. For drawing only, choose Gear Drawing.');L=Lq;}
      res=solveDims(type,arr,I,L);res.view=arr;
    }
    res.path=path;res.type=type;return res;
  }catch(e){if(!e.user&&typeof console!='undefined')console.error(e);return {ok:false,error:e.user?e.message:'These numbers could not be calculated ('+e.message+'). Please check them.'};}
}
function finishV(res){var b=0,w=0;res.checks.forEach(function(c){if(c.t=='bad')b++;if(c.t=='warn')w++;});res.nbad=b;res.nwarn=w;res.verdict=b?'bad':w?'warn':'ok';}

/* ================= find out what an old gear is ================= */
function identify(q){var out=[],z=Math.round(P(q.z)),da=P(q.da),z2=Math.round(P(q.z2)),a=P(q.a),be=PN(q.beta),i;if(!z||!da)throw E('Give the OD and the number of teeth.');
  STDM.forEach(function(m){var c=m*z/(da-2*m),x0=(da/m-z-2)/2;
    if(Math.abs(x0)<=0.7&&(be===null||Math.abs(be)<0.6))out.push({m:m,beta:0,x:x0,kind:'Spur',score:Math.abs(x0)});
    if(c<0.9995&&c>0.76){var b=Math.acos(c)*D;if(be===null||Math.abs(b-be)<3)out.push({m:m,beta:b,x:0,kind:'Helical',score:be===null?0.12+Math.abs(b-15)*0.004+Math.max(0,b-25)*0.02:Math.abs(b-be)*0.05});}
    if(be>0.6){var cb=Math.cos(be*R),x=(da/m-z/cb-2)/2;if(Math.abs(x)<0.7)out.push({m:m,beta:be,x:x,kind:'Helical, shifted',score:0.1+Math.abs(x)});}
    if(a&&z2){var cc=m*(z+z2)/(2*a);if(cc<0.9999&&cc>0.76){var bb=Math.acos(cc)*D,xx=(da/m-z/cc-2)/2;if(Math.abs(xx)<0.75)out.push({m:m,beta:bb,x:xx,kind:'Helical, fits the centre distance',score:-0.5+Math.abs(xx)*0.3+Math.max(0,bb-20)*0.03});}else if(Math.abs(cc-1)<0.0002)out.push({m:m,beta:0,x:x0,kind:'Spur, fits the centre distance',score:-0.6+Math.abs(x0)*0.3});}
  });
  return out.sort(function(p,r){return p.score-r.score;}).filter(function(e,i,ar){for(var j=0;j<i;j++)if(ar[j].m==e.m&&Math.abs(ar[j].beta-e.beta)<0.05)return false;return true;}).slice(0,6);}
