// Gives the screens the same "Native" helper the phone app has.
const { contextBridge, ipcRenderer } = require("electron");

const told = (ok, msg) =>
  window.postMessage({ hisabSaved: true, ok, msg }, "*");

contextBridge.exposeInMainWorld("Native", {
  load: () => ipcRenderer.sendSync("load"),
  save: (json) => ipcRenderer.sendSync("save", json),
  saveFile: (name, mime, b64) => {
    ipcRenderer.invoke("saveFile", name, b64).then((r) => {
      if (r === true) told(true, "File saved");
      else if (r === false) told(false, "File was not saved");
    });
  },
});
