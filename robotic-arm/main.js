const { app, BrowserWindow, Menu, ipcMain, shell } = require('electron');
const path = require('path');
const { execFile } = require('child_process');
if (!app.requestSingleInstanceLock()) app.quit();
let win;
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1200, height: 700, minWidth: 760, minHeight: 440, backgroundColor: '#eef2ec',
    title: 'Robotic Arm Controller', icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join('app', 'index.html'));
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
ipcMain.on('wifi', () => {
  if (process.platform === 'win32') shell.openExternal('ms-settings:network-wifi');
  else execFile('gnome-control-center', ['wifi'], e => { if (e) execFile('nm-connection-editor', () => {}); });
});
