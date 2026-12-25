'use strict';
// Excel export and import. The "Entries" and "Debts" sheets are what Upload reads back.
const HE=['ID','Date','Month','Name of Item','Type','Category','Paid from','Amount','Saving after','Person','Debt ID','Source'], HD=['ID','Person','Details','Amount','Date taken','Returned','Date returned','Still to come','Status'];
const X={g:'FF0B3D1C',l:'FFE3F7E8',n:'#,##0.##;-#,##0.##;0'};
function needX(){return window.ExcelJS?Promise.resolve():new Promise((r,j)=>{const s=document.createElement('script');s.src='exceljs.min.js';s.onload=r;s.onerror=j;document.head.append(s)})}
const xd=d=>new Date(Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+(d.slice(8)||1)));
function hdr(ws,r,H){const row=ws.getRow(r);H.forEach((h,i)=>{const c=row.getCell(i+1);c.value=h;c.font={name:'Arial',size:10,bold:true,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:X.g}};c.alignment={vertical:'middle',wrapText:true}});row.height=22}
function title(ws,t,s,n){ws.mergeCells(1,1,1,n);ws.mergeCells(2,1,2,n);ws.getCell('A1').value=t;ws.getCell('A1').font={name:'Arial',size:15,bold:true,color:{argb:X.g}};ws.getCell('A2').value=s;ws.getCell('A2').font={name:'Arial',size:10,color:{argb:'FF55705F'}};ws.getRow(1).height=26}
const sorted=()=>DB.entries.map((e,i)=>[e,i]).sort((a,b)=>a[0].date.localeCompare(b[0].date)||a[1]-b[1]).map(x=>x[0]);
function monthSheet(wb,ym){const ws=wb.addWorksheet(ymName(ym),{views:[{state:'frozen',ySplit:4}]}),L=sorted().filter(e=>e.date.slice(0,7)===ym),B=L.filter(e=>e.acct==='bank'),C=L.filter(e=>e.acct==='cash'&&e.cat!=='adjust');
  title(ws,'EXPENSES '+ymName(ym).toUpperCase(),DB.profile.name||APPN,9);
  let r=balance(ymAdd(ym,-1));ws.getCell('A3').value='Digital saving at start';ws.getCell('E3').value=r;ws.getCell('E3').numFmt=X.n;ws.getRow(3).font={name:'Arial',size:10,bold:true};
  hdr(ws,4,['Name of Item','Date','Kind','Expense / addition','Remaining','','Pocket cash item','In','Out']);ws.getCell('F4').fill={type:'pattern',pattern:'none'};
  B.forEach((e,i)=>{r+=sgn(e);const n=5+i;ws.getRow(n).values=[e.name,e.date.length===7?'Unknown':xd(e.date),CAT[e.cat].l,e.amount,{formula:`E${n===5?3:n-1}${e.type==='in'?'+':'-'}D${n}`,result:r}];ws.getCell('B'+n).numFmt='dd/mm/yyyy';ws.getCell('B'+n).alignment={horizontal:'left'};ws.getCell('D'+n).font={name:'Arial',size:10,color:{argb:e.type==='in'?'FF0A7A2F':'FFB45309'}}});
  const cl=[...B.filter(e=>e.cat==='cash').map(e=>[e.name,e.amount,null]),...C.map(e=>[e.name,e.type==='in'?e.amount:null,e.type==='out'?e.amount:null])];
  cl.forEach((c,i)=>{ws.getCell('G'+(5+i)).value=c[0];if(c[1]!=null)ws.getCell('H'+(5+i)).value=c[1];if(c[2]!=null)ws.getCell('I'+(5+i)).value=c[2]});
  if(cl.length){const n=5+cl.length;ws.getCell('G'+n).value='Total';ws.getCell('H'+n).value={formula:`SUM(H5:H${n-1})`,result:sum(cl,c=>c[1]||0)};ws.getCell('I'+n).value={formula:`SUM(I5:I${n-1})`,result:sum(cl,c=>c[2]||0)};['G','H','I'].forEach(k=>ws.getCell(k+n).font={name:'Arial',size:10,bold:true})}
  [38,13,16,18,14,3,32,11,11].forEach((w,i)=>ws.getColumn(i+1).width=w);
  ws.eachRow((row,i)=>{if(i>4)row.eachCell(c=>{if(!c.font)c.font={name:'Arial',size:10};if(typeof c.value==='number'||c.value?.formula)c.numFmt=X.n;c.border={bottom:{style:'hair',color:{argb:'FFBFD8C7'}}}})});return ws}
async function out(wb,name){const b=await wb.xlsx.writeBuffer();saveFile(name,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',new Uint8Array(b))}
async function exportMonth(ym){await needX();const wb=new ExcelJS.Workbook();monthSheet(wb,ym);await out(wb,APPF+'-'+ymName(ym).replace(' ','-')+'.xlsx')}
async function buildAll(){await needX();const wb=new ExcelJS.Workbook(),E=sorted(),yms=[...new Set(E.map(e=>e.date.slice(0,7)))].sort();
  const s=wb.addWorksheet('Summary',{views:[{state:'frozen',ySplit:4}]});title(s,APPN+': '+(DB.profile.name||'Summary'),'Digital saving: '+money(balance())+'   Total cash saving: '+money(cashBal(DB.entries)),11);
  hdr(s,4,['Month','Money added','Total expense','Used','Bills','Charity','Cash withdrawn','Debt given','Debt back','Cash spent','Digital saving at end']);
  yms.forEach((m,i)=>{const a=stats(m,m),r=s.getRow(5+i);r.values=[xd(m),a.income,a.expense,a.used,a.bill,a.charity,a.wd,a.given,a.back,a.cashOut,balance(m)];r.font={name:'Arial',size:10};r.eachCell((c,k)=>c.numFmt=k===1?'mmm yyyy':X.n);r.getCell(1).alignment={horizontal:'left'}});for(let i=1;i<12;i++)s.getColumn(i).width=15;
  const w=wb.addWorksheet('Entries',{views:[{state:'frozen',ySplit:4}]});title(w,'Entries','Upload this workbook in the app to bring your data back. Keep the headings as they are.',12);hdr(w,4,HE);
  let b=0;E.forEach((e,i)=>{if(e.acct==='bank')b+=sgn(e);const r=w.getRow(5+i);r.values=[e.id,e.date.length===7?null:xd(e.date),xd(e.date.slice(0,7)),e.name,e.type==='in'?'Addition':'Expense',CAT[e.cat].l,e.acct==='cash'?'Cash':'Account',e.amount,Math.round(b*100)/100,e.person||null,e.debtId||null,e.src||null];r.font={name:'Arial',size:10};r.getCell(2).numFmt='dd/mm/yyyy';r.getCell(3).numFmt='mmm yyyy';r.getCell(8).numFmt=r.getCell(9).numFmt=X.n;r.getCell(2).alignment=r.getCell(3).alignment={horizontal:'left'}});
  [11,12,11,38,10,16,10,12,13,15,13,20].forEach((x,i)=>w.getColumn(i+1).width=x);if(E.length)w.autoFilter={from:'A4',to:{row:4+E.length,column:12}};
  const d=wb.addWorksheet('Debts',{views:[{state:'frozen',ySplit:4}]});title(d,'Debts','People who took money from you',9);hdr(d,4,HD);
  DB.debts.forEach((x,i)=>{const r=d.getRow(5+i),l=x.pays.at(-1)?.date;r.values=[x.id,x.person,x.note,x.amount,x.date.length===7?'Unknown '+x.date:xd(x.date),paid(x),!l?null:l.length===7?'Unknown '+l:xd(l),left(x),left(x)?'Not yet':'Returned'];r.font={name:'Arial',size:10};[4,6,8].forEach(k=>r.getCell(k).numFmt=X.n);[5,7].forEach(k=>{r.getCell(k).numFmt='dd/mm/yyyy';r.getCell(k).alignment={horizontal:'left'}})});
  [11,17,26,12,17,12,17,14,12].forEach((x,i)=>d.getColumn(i+1).width=x);
  yms.slice().reverse().forEach(m=>monthSheet(wb,m));return wb}
async function exportAll(){await out(await buildAll(),APPF+'-workbook-'+today()+'.xlsx')}
async function readWorkbook(buf){await needX();
  // charts and pictures are not needed for reading and can trip the reader, so only cell sheets are kept
  const wb=new ExcelJS.Workbook();await wb.xlsx.load(buf,{ignoreNodes:['drawing','legacyDrawing','picture','tableParts','dataValidations','conditionalFormatting','extLst']});
  const val=c=>{let v=c.value;if(v&&typeof v==='object'&&!(v instanceof Date)){if('result'in v)v=v.result;else if(v.richText)v=v.richText.map(t=>t.text).join('');else if('text'in v)v=v.text;else if('formula'in v||'sharedFormula'in v||'error'in v)v=null}return v===''?null:v};
  const table=n=>{const ws=wb.getWorksheet(n);if(!ws)throw new Error('no '+n);let h=0,m={};for(let r=1;r<=15&&!h;r++){const row=ws.getRow(r);if(val(row.getCell(1))==='ID'){h=r;row.eachCell((c,i)=>m[val(c)]=i)}}if(!h)throw new Error('no header');
    const o=[];for(let r=h+1;r<=ws.rowCount;r++)o.push(k=>m[k]?val(ws.getRow(r).getCell(m[k])):null);return o};
  const D=v=>{if(v instanceof Date)return v.toISOString().slice(0,10);const t=String(v??'');let m=/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(t);if(m)return`${m[3]}-${p2(m[2])}-${p2(m[1])}`;m=/(\d{4}-\d\d)$/.exec(t);return m?m[1]:null};
  const key=l=>Object.keys(CAT).find(k=>CAT[k].l.toLowerCase()===String(l||'').toLowerCase());
  const o={app:'UR-Cash-Book',v:1,entries:[],debts:[]};
  for(const g of table('Entries')){const a=g('Amount');if(a==null||!isFinite(a)||!(+a))continue;const date=D(g('Date'))||D(g('Month'))?.slice(0,7);if(!date)throw new Error('row without date: '+g('Name of Item'));const type=/^add/i.test(g('Type')||'')?'in':'out';
    o.entries.push({id:g('ID')||uid('x'),date,name:g('Name of Item')||'No name',amount:+a,type,cat:key(g('Category')),acct:/cash/i.test(g('Paid from')||'')?'cash':'bank',person:g('Person'),debtId:g('Debt ID'),src:g('Source')})}
  for(const g of table('Debts')){const a=g('Amount');if(a==null||!isFinite(a)||!(+a))continue;const date=D(g('Date taken'))||nowYm(),ret=+g('Returned')||0;
    const id=g('ID')||uid('d'),pe=o.entries.filter(e=>e.cat==='back'&&e.debtId===id);
    let pays=pe.map(e=>({date:e.date,amount:e.amount,entryId:e.id}));const rest=Math.round((ret-sum(pays,p=>p.amount))*100)/100;if(rest>0)pays.unshift({date:D(g('Date returned'))||date,amount:rest});
    o.debts.push({id,person:g('Person'),note:g('Details'),amount:+a,date,pays})}
  return o}
