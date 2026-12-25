// Gives the MailNex page a small, safe bridge to the app (nothing else from Node is exposed).
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("mailnexApp", {
  show: () => ipcRenderer.send("mailnex:show"),
  retry: () => ipcRenderer.send("mailnex:retry"),
  platform: process.platform,
});
