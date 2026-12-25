const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('Host', { openWifi: () => ipcRenderer.send('wifi') });
