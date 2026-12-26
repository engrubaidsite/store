// Runs after "npm install". Fixes a crash in electron-builder's Windows setup (NSIS template).
//
// multiUser.nsh asks Windows for the per-user Programs folder (SHGetKnownFolderPath), then copies the
// answer with  System::Call '*$2(&w${NSIS_MAX_STRLEN} .s)'  , which reads NSIS_MAX_STRLEN characters
// whatever the real length is. That reads past the end of Windows' buffer, and when the buffer sits at
// the edge of memory the setup crashes in System.dll (0xC0000005, offset 0x1581) a second after it
// starts. It only happens on a first install, and in about 4 of 10 runs in our CI.
// lstrcpynW copies the same string but stops at its end, so nothing else changes.
const fs = require("fs");
const path = require("path");

const file = path.join(__dirname, "..", "node_modules", "app-builder-lib", "templates", "nsis", "multiUser.nsh");
const bad = "System::Call '*$2(&w${NSIS_MAX_STRLEN} .s)'";
const good = "System::Call 'kernel32::lstrcpynW(w .s, p r2, i ${NSIS_MAX_STRLEN})'";

if (!fs.existsSync(file)) {
  console.log("fix-nsis: electron-builder isn't installed here, nothing to fix");
  process.exit(0);
}
let s = fs.readFileSync(file, "utf8");
if (s.includes(good)) {
  console.log("fix-nsis: already fixed");
} else if (s.includes(bad)) {
  s = s.split(bad).join(good);
  fs.writeFileSync(file, s);
  console.log("fix-nsis: fixed the per-user folder lookup in " + file);
} else {
  console.error("fix-nsis: the line to fix wasn't found in " + file + ". electron-builder changed: check the crash fix by hand.");
  process.exit(1);
}
