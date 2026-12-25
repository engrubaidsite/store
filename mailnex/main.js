// MailNex for the desktop (Windows 7-11 and Linux).
//
// A real application with its own engine built in. It doesn't borrow Edge or any other
// browser: the window, the tray icon, notifications and downloads all belong to MailNex.
// The mail work (IMAP, POP, SMTP, Microsoft sign-in) is done by the MailNex engine,
// a bundled Python program that this file starts and talks to over 127.0.0.1.

const { app, BrowserWindow, Menu, Tray, Notification, shell, session, ipcMain, nativeImage, clipboard } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { spawn } = require("node:child_process");

const APP_ID = "com.urfrequency.mailnex";
const SMOKE = process.argv.includes("--smoke-test");
const START_HIDDEN = process.argv.includes("--hidden") || process.argv.includes("--background");

// the engine keeps accounts in %APPDATA%\MailNex (or ~/.mailnex); the app's own files go in a subfolder
app.setPath("userData", path.join(app.getPath("appData"), "MailNex", "app"));
if (process.platform === "win32") app.setAppUserModelId(APP_ID); // toasts show "MailNex"
if (!SMOKE && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => showWindow());
}

let win = null;
let tray = null;
let engine = null;
let engineInfo = null;
let quitting = false;
let restarts = [];

// ------------------------------------------------------------------ settings (userData/settings.json)
const settingsFile = () => path.join(app.getPath("userData"), "settings.json");
let settings = { keepRunning: true, startAtLogin: true, closeTipShown: false, firstRunDone: false };
function loadSettings() {
  try { settings = Object.assign(settings, JSON.parse(fs.readFileSync(settingsFile(), "utf8"))); } catch { /* first run */ }
}
function saveSettings() {
  try {
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2));
  } catch { /* not fatal */ }
}

// ------------------------------------------------------------------ start at login
function linuxAutostartFile() {
  const base = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  return path.join(base, "autostart", APP_ID + ".desktop");
}
function setStartAtLogin(on) {
  settings.startAtLogin = !!on;
  saveSettings();
  if (SMOKE) return;
  if (process.platform === "linux") {
    const file = linuxAutostartFile();
    if (!on) { try { fs.unlinkSync(file); } catch { /* not there */ } return; }
    const exe = process.env.APPIMAGE || process.execPath;
    const quoted = /[\s"'\\$`]/.test(exe) ? '"' + exe.replace(/(["\\$`])/g, "\\$1") + '"' : exe;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, [
        "[Desktop Entry]", "Type=Application", "Name=MailNex", "Comment=New-mail alerts",
        "Exec=" + quoted + " --hidden", "Icon=mailnex", "Terminal=false", "NoDisplay=true",
        "X-GNOME-Autostart-enabled=true", ""].join("\n"));
    } catch { /* not fatal */ }
  } else {
    app.setLoginItemSettings({ openAtLogin: !!on, args: ["--hidden"] });
  }
}

// ------------------------------------------------------------------ the mail engine
function enginePaths() {
  const res = app.isPackaged ? process.resourcesPath : __dirname;
  const script = path.join(res, "backend", "mailnex.py");
  let py;
  if (process.platform === "win32") py = path.join(res, "python", "python.exe"); // hidden; stdio stays connected
  else py = path.join(res, "python", "bin", "python3");
  if (!fs.existsSync(py)) py = process.platform === "win32" ? "python" : "python3"; // running from source
  return { py, script };
}

const logFile = () => path.join(app.getPath("userData"), "engine.log");
function log(line) {
  try { fs.appendFileSync(logFile(), new Date().toISOString() + " " + line.replace(/\s+$/, "") + "\n"); } catch { /* ignore */ }
}

function startEngine() {
  return new Promise((resolve, reject) => {
    const { py, script } = enginePaths();
    try { if (fs.statSync(logFile()).size > 2e6) fs.unlinkSync(logFile()); } catch { /* none yet */ }
    log("starting engine: " + py + " " + script);
    const child = spawn(py, [script, "--electron", "--port", "8125"], {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      env: Object.assign({}, process.env, { PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1", PYTHONDONTWRITEBYTECODE: "1" }),
    });
    engine = child;
    let buf = "";
    let ready = false;
    const timer = setTimeout(() => { if (!ready) reject(new Error("The mail engine didn't start in time.")); }, 45000);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!ready && line.startsWith("MAILNEX_READY ")) {
          ready = true;
          clearTimeout(timer);
          try { resolve(JSON.parse(line.slice(14))); } catch (e) { reject(e); }
        } else if (line) {
          log(line);
        }
      }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (d) => log(d));
    child.on("error", (e) => { clearTimeout(timer); if (!ready) reject(e); });
    child.on("exit", (code) => {
      log("engine exited with code " + code);
      if (!ready) { clearTimeout(timer); reject(new Error("The mail engine stopped (code " + code + ").")); return; }
      if (engine === child) engine = null;
      if (!quitting) restartEngine();
    });
  });
}

async function restartEngine() {
  const now = Date.now();
  restarts = restarts.filter((t) => now - t < 60000).concat(now);
  if (restarts.length > 3) { showError("The mail engine keeps stopping."); return; }
  try {
    engineInfo = await startEngine();
    if (win) win.loadURL(appUrl());
  } catch (e) {
    showError(e.message);
  }
}

function stopEngine() {
  const e = engine;
  engine = null;
  if (!e) return;
  try { e.stdin.end(); } catch { /* already gone */ }
  setTimeout(() => { try { e.kill(); } catch { /* gone */ } }, 1500);
}

const origin = () => "http://127.0.0.1:" + engineInfo.port;
const appUrl = () => origin() + "/?code=" + engineInfo.code;

function showError(message) {
  if (!win) return;
  let tail = "";
  try { tail = fs.readFileSync(logFile(), "utf8").split("\n").slice(-12).join("\n"); } catch { /* none */ }
  win.loadFile(path.join(__dirname, "loading.html"), { query: { error: message, log: tail } });
  showWindow();
}

// ------------------------------------------------------------------ window
const iconPath = () => path.join(__dirname, "build", "icon.png");

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 380,
    minHeight: 520,
    title: "MailNex",
    backgroundColor: "#f4f7f3",
    show: false,
    autoHideMenuBar: true,
    icon: iconPath(),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, "loading.html"));
  win.once("ready-to-show", () => { if (!START_HIDDEN || SMOKE) win.show(); });

  win.on("close", (e) => {
    if (quitting || !settings.keepRunning) return;
    e.preventDefault();
    win.hide();
    if (!settings.closeTipShown) {
      settings.closeTipShown = true;
      saveSettings();
      notify("MailNex is still running", "You'll keep getting new-mail alerts. Right-click the MailNex icon near the clock to quit.");
    }
  });

  const wc = win.webContents;
  // links in emails and the Microsoft sign-in window
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\/login\.(microsoftonline\.com|live\.com)\//i.test(url)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 520, height: 720, parent: win, autoHideMenuBar: true, title: "Sign in with Microsoft",
          backgroundColor: "#ffffff", icon: iconPath(),
          webPreferences: { partition: "persist:mailnex-signin", contextIsolation: true, nodeIntegration: false },
        },
      };
    }
    if (/^(https?|mailto|tel):/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  wc.on("did-create-window", (child) => {
    child.setMenuBarVisibility(false);
    child.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: "deny" }; });
  });
  wc.on("will-navigate", (e, url) => {
    if (engineInfo && (url === origin() || url.startsWith(origin() + "/"))) return;
    if (url.startsWith("file:")) return;
    e.preventDefault();
    if (/^(https?|mailto|tel):/i.test(url)) shell.openExternal(url);
  });
  wc.on("context-menu", (e, p) => contextMenu(p));
  wc.on("render-process-gone", () => { if (!quitting && engineInfo) setTimeout(() => win && win.loadURL(appUrl()), 800); });
}

function contextMenu(p) {
  const t = [];
  for (const s of p.dictionarySuggestions || []) t.push({ label: s, click: () => win.webContents.replaceMisspelling(s) });
  if (t.length) t.push({ type: "separator" });
  if (p.linkURL && !p.linkURL.startsWith(engineInfo ? origin() : "~")) {
    t.push({ label: "Open link in browser", click: () => shell.openExternal(p.linkURL) },
      { label: "Copy link address", click: () => clipboard.writeText(p.linkURL) }, { type: "separator" });
  }
  if (p.mediaType === "image" && p.srcURL) {
    t.push({ label: "Save picture to Downloads", click: () => win.webContents.downloadURL(p.srcURL) },
      { label: "Copy picture", click: () => win.webContents.copyImageAt(p.x, p.y) }, { type: "separator" });
  }
  if (p.isEditable) t.push({ role: "undo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { type: "separator" }, { role: "selectAll" });
  else if (p.selectionText) t.push({ role: "copy" }, { role: "selectAll" });
  while (t.length && t[t.length - 1].type === "separator") t.pop();
  if (t.length) Menu.buildFromTemplate(t).popup({ window: win });
}

function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function notify(title, body, onClick) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, icon: iconPath() });
  n.on("click", () => (onClick ? onClick() : showWindow()));
  n.show();
}

// ------------------------------------------------------------------ tray
function buildTray() {
  const img = nativeImage.createFromPath(iconPath()).resize({ width: process.platform === "win32" ? 16 : 22 });
  tray = new Tray(img);
  tray.setToolTip("MailNex");
  const menu = () => Menu.buildFromTemplate([
    { label: "Open MailNex", click: showWindow },
    { type: "separator" },
    { label: "Start MailNex when I sign in", type: "checkbox", checked: settings.startAtLogin, click: (m) => setStartAtLogin(m.checked) },
    { label: "Keep running for alerts when closed", type: "checkbox", checked: settings.keepRunning,
      click: (m) => { settings.keepRunning = m.checked; saveSettings(); } },
    { type: "separator" },
    { label: "Quit MailNex", click: quitApp },
  ]);
  tray.setContextMenu(menu());
  tray.on("click", showWindow);
  tray.on("right-click", () => tray.setContextMenu(menu()));
}

function quitApp() {
  quitting = true;
  stopEngine();
  app.quit();
}

// ------------------------------------------------------------------ downloads go to the Downloads folder
function uniquePath(dir, name) {
  const clean = (name || "attachment").replace(/[\\/:*?"<>|\x00-\x1f]+/g, "_").replace(/^[. ]+|[. ]+$/g, "") || "attachment";
  const ext = path.extname(clean);
  const stem = clean.slice(0, clean.length - ext.length);
  let p = path.join(dir, clean);
  for (let n = 1; fs.existsSync(p); n++) p = path.join(dir, stem + " (" + n + ")" + ext);
  return p;
}

function setupSession() {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(["notifications", "clipboard-sanitized-write", "clipboard-read", "fullscreen"].includes(perm)));
  ses.setPermissionCheckHandler((wc, perm) => ["notifications", "clipboard-sanitized-write", "clipboard-read"].includes(perm));
  ses.on("will-download", (e, item) => {
    const target = uniquePath(app.getPath("downloads"), item.getFilename());
    item.setSavePath(target);
    item.once("done", (ev, state) => {
      if (state === "completed") {
        notify("Downloaded " + path.basename(target), "Saved in your Downloads folder. Click to open it.", () => shell.openPath(target));
        if (SMOKE) smokeResult.download = target;
      } else if (state !== "cancelled") {
        notify("Download failed", path.basename(target));
      }
    });
  });
}

// ------------------------------------------------------------------ smoke test (used by the build checks)
const smokeResult = {};
function runSmokeTest() {
  const out = process.env.MAILNEX_SMOKE_OUT;
  const finish = (ok, extra) => {
    Object.assign(smokeResult, extra || {}, { ok, electron: process.versions.electron, platform: process.platform });
    if (out) fs.writeFileSync(out, JSON.stringify(smokeResult, null, 2));
    else console.log(JSON.stringify(smokeResult));
    quitApp();
  };
  setTimeout(() => finish(false, { error: "timeout" }), 90000);
  let started = false;
  win.webContents.on("did-finish-load", async () => {
    if (started || !win.webContents.getURL().startsWith(origin())) return;
    started = true;
    try {
      await new Promise((r) => setTimeout(r, 2500));
      const title = await win.webContents.executeJavaScript("document.title");
      const hasApp = await win.webContents.executeJavaScript("!!document.getElementById('app')");
      const bridge = await win.webContents.executeJavaScript("typeof window.mailnexApp === 'object'");
      win.webContents.downloadURL(origin() + "/icon.png");
      await new Promise((r) => setTimeout(r, 3000));
      if (process.env.MAILNEX_SMOKE_SHOT) {
        const img = await win.webContents.capturePage();
        fs.writeFileSync(process.env.MAILNEX_SMOKE_SHOT, img.toPNG());
      }
      finish(hasApp && bridge && /MailNex/.test(title), { title, hasApp, bridge, engine: engineInfo.version });
    } catch (e) {
      finish(false, { error: String(e) });
    }
  });
}

// ------------------------------------------------------------------ start
ipcMain.on("mailnex:show", () => showWindow());
ipcMain.on("mailnex:retry", () => { restarts = []; if (win) win.loadFile(path.join(__dirname, "loading.html")); restartEngine(); });

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  loadSettings();
  setupSession();
  createWindow();
  if (!SMOKE) buildTray();
  if (!settings.firstRunDone) {
    settings.firstRunDone = true;
    setStartAtLogin(settings.startAtLogin);
  }
  try {
    engineInfo = await startEngine();
  } catch (e) {
    showError(e.message);
    if (SMOKE) { fs.writeFileSync(process.env.MAILNEX_SMOKE_OUT || "smoke.json", JSON.stringify({ ok: false, error: e.message })); quitApp(); }
    return;
  }
  if (SMOKE) runSmokeTest();
  win.loadURL(appUrl());
});

app.on("before-quit", () => { quitting = true; stopEngine(); });
app.on("window-all-closed", () => { if (quitting || !settings.keepRunning) quitApp(); });
app.on("activate", () => showWindow());
