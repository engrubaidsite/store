// Hisab Cash for Windows and Linux.
//
// The same screens as the phone app, in their own window. Everything stays on
// this computer: the data file lives in the app's own settings folder, and the
// app needs no internet.

const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

if (!app.requestSingleInstanceLock()) app.quit();

const file = (n) => path.join(app.getPath("userData"), n);

function read(n) {
  try {
    const t = fs.readFileSync(file(n), "utf8");
    return t.length ? t : null;
  } catch {
    return null;
  }
}

// The newest data, falling back to the copy kept before the last save.
ipcMain.on("load", (e) => {
  let t = read("data.json");
  try {
    if (t) JSON.parse(t);
  } catch {
    t = null;
  }
  e.returnValue = t || read("data.bak");
});

// Written to a temporary file first, so a crash mid-save never spoils the data.
ipcMain.on("save", (e, json) => {
  try {
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.writeFileSync(file("data.tmp"), json, "utf8");
    if (fs.existsSync(file("data.json"))) fs.copyFileSync(file("data.json"), file("data.bak"));
    fs.renameSync(file("data.tmp"), file("data.json"));
    e.returnValue = true;
  } catch {
    e.returnValue = false;
  }
});

// Downloads (data file and Excel) ask where to put them, like any other app.
ipcMain.handle("saveFile", async (e, name, b64) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const ext = path.extname(name).slice(1);
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath("downloads"), name),
    filters: [{ name: ext === "xlsx" ? "Excel workbook" : "Data file", extensions: [ext] }],
  });
  if (canceled || !filePath) return null;
  try {
    fs.writeFileSync(filePath, Buffer.from(b64, "base64"));
    return true;
  } catch {
    return false;
  }
});

let win = null;

function create() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 360,
    minHeight: 560,
    title: "Hisab Cash",
    backgroundColor: "#04100A",
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });
  win.once("ready-to-show", () => win.show());
  win.loadFile(path.join(__dirname, "app", "index.html"));

  // The app has no links of its own; anything else opens in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
}

app.on("second-instance", () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  create();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) create();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
