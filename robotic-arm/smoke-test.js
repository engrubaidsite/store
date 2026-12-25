// Opens an installed copy of the app and checks that its page really loads.
// Usage: node smoke-test.js <program> [arguments]
const { spawn } = require('child_process');
const [, , program, ...args] = process.argv;
const app = spawn(program, [...args, '--remote-debugging-port=9333'], { stdio: ['ignore', 'inherit', 'inherit'] });
let failed = null;
app.on('error', e => { failed = e; });
(async () => {
  for (let i = 0; i < 90 && !failed; i++) {
    await new Promise(r => setTimeout(r, 1000));
    try {
      const pages = await (await fetch('http://127.0.0.1:9333/json')).json();
      const page = pages.find(p => p.title === 'Robotic Arm Controller' && p.url.endsWith('index.html'));
      if (page) { console.log('Opened after', i + 1, 's:', page.title); app.kill(); process.exit(0); }
    } catch (e) { /* not up yet */ }
  }
  console.error('The app did not open', failed || '');
  app.kill();
  process.exit(1);
})();
