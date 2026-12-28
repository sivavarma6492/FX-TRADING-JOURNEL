// Preload: the ONLY bridge between the UI and Electron. Exposes a tiny, fixed API.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sivaaho", {
  mt5Launch: (action) => ipcRenderer.invoke("mt5:launch", action),
  getAppInfo: () => ipcRenderer.invoke("app:getInfo"),
  windowControl: (action) => ipcRenderer.invoke("window:control", action),
});
