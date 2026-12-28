const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');
if (!app.requestSingleInstanceLock()) app.quit();
let win;
function open() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 420, minHeight: 480, backgroundColor: '#eef2ee',
    title: 'Mechanical', icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });
  const web = l => { if (/^https:\/\//.test(l)) shell.openExternal(l); };
  win.webContents.setWindowOpenHandler(({ url }) => { web(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); web(url); } });
  // The self test saves its files here without asking. Normal use shows the save window.
  if (process.env.MECH_TEST_DIR) win.webContents.session.on('will-download', (e, item) => item.setSavePath(path.join(process.env.MECH_TEST_DIR, item.getFilename())));
  win.loadFile(path.join('app', 'index.html'));
}
const zoom = d => () => { if (win) win.webContents.setZoomLevel(d ? win.webContents.getZoomLevel() + d : 0); };
app.whenReady().then(() => {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : [{ label: 'File', submenu: [{ role: 'quit', label: 'Exit' }] }]),
    { role: 'editMenu' },
    { label: 'View', submenu: [{ label: 'Larger', accelerator: 'CmdOrCtrl+Plus', click: zoom(0.5) }, { label: 'Smaller', accelerator: 'CmdOrCtrl+-', click: zoom(-0.5) }, { label: 'Normal size', accelerator: 'CmdOrCtrl+0', click: zoom(0) }, { role: 'togglefullscreen' }] },
    { label: 'Help', submenu: [{ label: 'Books', click: () => win && win.webContents.executeJavaScript("location.hash='#/books'") }, { label: 'About', click: () => win && win.webContents.executeJavaScript("location.hash='#/about'") }] }
  ]));
  open();
});
app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) open(); });
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
