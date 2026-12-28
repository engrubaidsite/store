// Packs the built Windows folder into out/Mechanical-Setup.exe with NSIS (makensis).
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const app = path.join(root, 'out', process.env.APP_DIR || 'win-unpacked');
const version = require(path.join(root, 'package.json')).version;
const files = [], dirs = [];
(function walk(rel) {
  for (const e of fs.readdirSync(path.join(app, rel), { withFileTypes: true })) {
    const p = rel ? rel + '\\' + e.name : e.name;
    if (e.isDirectory()) { walk(p.replace(/\\/g, path.sep)); dirs.push(p); } else files.push(p);
  }
})('');
const win = p => p.split(path.sep).join('\\');
const list = path.join(root, 'out', 'files.nsh');
fs.writeFileSync(list, files.map(f => `Delete "$INSTDIR\\${win(f)}"`).concat(dirs.map(d => `RMDir "$INSTDIR\\${win(d)}"`)).join('\n') + '\n');
const candidates = [process.env.MAKENSIS, 'C:\\Program Files (x86)\\NSIS\\makensis.exe'].filter(f => f && fs.existsSync(f));
const def = process.platform === 'win32' ? '/D' : '-D';
const flag = process.platform === 'win32' ? '/V2' : '-V2';
execFileSync(candidates[0] || 'makensis', [flag, `${def}APP=${app}`, `${def}SEP=${path.sep}`, `${def}LIST=${list}`, `${def}VERSION=${version}`,
  `${def}OUT=${path.join(root, 'out', process.env.SETUP_NAME || 'Mechanical-Setup.exe')}`, 'installer.nsi'], { cwd: __dirname, stdio: 'inherit' });
