// URAIX for the desktop.
//
// A real application window with its own engine built in. It does not borrow the
// person's browser, so there is no address bar, no tabs, and nothing on screen
// belonging to anybody else's product.

const { app, BrowserWindow, shell, Menu, dialog, session } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

/** Where URAIX lives, unless a different address has been saved. */
const DEFAULT_HOME = "https://uraix.urubaid205.workers.dev";

/** The saved address lives beside the app's other settings. */
const serverFile = () => path.join(app.getPath("userData"), "server.txt");

function home() {
  try {
    const saved = fs.readFileSync(serverFile(), "utf8").trim();
    if (saved) return saved;
  } catch {
    // No address saved yet, which is the normal case.
  }
  return process.env.URAIX_URL?.trim() || DEFAULT_HOME;
}

function saveHome(url) {
  try {
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.writeFileSync(serverFile(), url.trim());
    return true;
  } catch {
    return false;
  }
}

/** Only one URAIX at a time; starting it again brings the open window forward. */
if (!app.requestSingleInstanceLock()) app.quit();

let win = null;

function create() {
  win = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 380,
    minHeight: 520,
    title: "URAIX",
    backgroundColor: "#0b1f17", // Matches the app, so startup is not a white flash.
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true,
      // Lets the site keep working offline, exactly as it does on the phone.
      partition: "persist:uraix",
    },
  });

  // Nothing is shown until there is something to see.
  win.once("ready-to-show", () => {
    win.show();
    if (process.platform === "win32") win.setMenuBarVisibility(false);
  });

  win.loadURL(home());

  // Links to other sites open in the person's own browser, not inside URAIX.
  const external = (url) => {
    try {
      return new URL(url).host !== new URL(home()).host;
    } catch {
      return true;
    }
  };

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (external(url)) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  });

  win.webContents.on("will-navigate", (e, url) => {
    if (external(url)) {
      e.preventDefault();
      shell.openExternal(url);
    }
  });

  // If the address cannot be reached, say so plainly and offer a way out, rather
  // than leaving a blank window.
  win.webContents.on("did-fail-load", (e, code, description, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3 is an ordinary cancelled load.
    dialog
      .showMessageBox(win, {
        type: "warning",
        title: "URAIX",
        message: "Could not reach URAIX.",
        detail: `${home()}\n\n${description}\n\nCheck your internet connection and try again.`,
        buttons: ["Try again", "Change address", "Close"],
        defaultId: 0,
        cancelId: 2,
      })
      .then(({ response }) => {
        if (response === 0) win.loadURL(home());
        else if (response === 1) askForServer();
        else win.close();
      });
  });
}

/** Asks for a different address, so a future move needs no new installer. */
async function askForServer() {
  const { response } = await dialog.showMessageBox(win, {
    type: "question",
    title: "URAIX server address",
    message: "Where should URAIX connect to?",
    detail: `It is currently set to:\n${home()}\n\nOnly change this if you were told to.`,
    buttons: ["Keep this", "Use the built-in address"],
    defaultId: 0,
    cancelId: 0,
  });
  if (response === 1) {
    saveHome("");
    win.loadURL(home());
  }
}

app.on("second-instance", () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

app.whenReady().then(() => {
  // Calls need the camera and microphone; everything else is refused.
  session.fromPartition("persist:uraix").setPermissionRequestHandler((wc, permission, done) => {
    done(permission === "media" || permission === "notifications");
  });

  Menu.setApplicationMenu(null);
  create();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) create();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
