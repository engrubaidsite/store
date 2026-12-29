// Opens an installed copy of the app, designs a gearbox and a hydraulic system in it and saves a real PDF.
// Usage: node smoke-test.js <program> [arguments]     Needs Node 22.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const [, , program, ...args] = process.argv, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'urg-'));
const app = spawn(program, [...args, '--remote-debugging-port=9333'], { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, MECH_TEST_DIR: dir } });
let failed = null; app.on('error', e => { failed = e; });
const nap = t => new Promise(r => setTimeout(r, t));
function end(c, m) { console.log(m); app.kill(); setTimeout(() => process.exit(c), 800); }
(async () => {
  let page;
  for (let i = 0; i < 90 && !failed && !page; i++) { await nap(1000); try { page = (await (await fetch('http://127.0.0.1:9333/json')).json()).find(p => p.title.startsWith('Mechanical') && p.url.includes('index.html')); if (page) console.log('Opened after', i + 1, 's'); } catch (e) { } }
  if (!page) return end(1, 'The app did not open ' + (failed || ''));
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let n = 0;
  const run = x => new Promise((ok, no) => { const id = ++n; const h = e => { const m = JSON.parse(e.data); if (m.id !== id) return; ws.removeEventListener('message', h); m.result.exceptionDetails ? no(new Error(JSON.stringify(m.result.exceptionDetails).slice(0, 500))) : ok(m.result.result.value); }; ws.addEventListener('message', h); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: x, awaitPromise: true, returnByValue: true } })); });
  await nap(1500);
  const r = await run(`(async()=>{location.hash='#/g/helical/drawing/cad/box';await new Promise(r=>setTimeout(r,400));document.querySelector('[data-act=example]').click();await new Promise(r=>setTimeout(r,600));const a=RES.ratio;location.hash='#/g/helical/design/calc/real';await new Promise(r=>setTimeout(r,400));document.querySelector('[data-act=example]').click();await new Promise(r=>setTimeout(r,600));const v=RES.verdict,sf=RES.sf;location.hash='#/book/ebk/c3';for(let i=0;i<60&&!document.querySelector('#xt .eq');i++)await new Promise(r=>setTimeout(r,250));const bk=document.querySelectorAll('#xt .eq').length>20?'book':'NO BOOK';location.hash='#/c/hreal';await new Promise(r=>setTimeout(r,500));document.querySelector('[data-cdl=pdf]').click();return [a.toFixed(4),v,sf.toFixed(2),CRES.v.D,bk,innerWidth,navigator.userAgent.match(/Chrome.[0-9.]+/)[0]].join(' ')})()`);
  console.log('Result', r); let f;
  for (let i = 0; i < 40 && !f; i++) { await nap(500); f = fs.readdirSync(dir).find(x => /\.pdf$/.test(x) && fs.statSync(path.join(dir, x)).size > 20000); }
  if (!r.startsWith('31.4955 ok 1.35 80 book') || !f) return end(1, 'TEST FAILED ' + fs.readdirSync(dir));
  const b = fs.readFileSync(path.join(dir, f)); end(b.subarray(0, 5).toString() === '%PDF-' ? 0 : 1, 'PDF saved: ' + f + ' ' + b.length + ' bytes. TEST OK');
})().catch(e => end(1, 'TEST FAILED ' + e));
