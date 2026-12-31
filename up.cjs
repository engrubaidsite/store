// node up.cjs EXE : opens the installed app and reads the new screen
const {spawn}=require('child_process');const p=spawn(process.argv[2],['--remote-debugging-port=9333',...(process.platform==='linux'?['--no-sandbox']:[])],{stdio:'ignore'});
(async()=>{let u;for(let i=0;i<60&&!u;i++){await new Promise(r=>setTimeout(r,1000));try{u=(await(await fetch('http://127.0.0.1:9333/json')).json()).find(x=>x.type==='page')?.webSocketDebuggerUrl}catch{}}
const w=new WebSocket(u);await new Promise(r=>w.onopen=r);let n=0;const cmd=(method,params={})=>new Promise(r=>{const id=++n;const f=e=>{const m=JSON.parse(e.data);if(m.id===id){w.removeEventListener('message',f);r(m.result)}};w.addEventListener('message',f);w.send(JSON.stringify({id,method,params}))});
const ev=async x=>(await cmd('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true})).result.value;await new Promise(r=>setTimeout(r,2500));
console.log('RESULT version',await ev('CFG.version'),'debts',await ev('DB.debts.length'));await ev("S.tab='debt';S.dt=3;S.who='ali';render()");console.log('RESULT',(await ev("document.querySelector('#m').innerText")).replace(/\n+/g,' | '));
const s=await cmd('Page.captureScreenshot',{format:'jpeg',quality:50});console.log('IMG pc '+s.data);p.kill();process.exit(0)})().catch(e=>{console.log('RESULT FAIL',e.message);process.exit(1)});
