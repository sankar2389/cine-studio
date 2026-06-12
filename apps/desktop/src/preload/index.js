const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("cineStudio", {
  getAppInfo: () => ipcRenderer.invoke("get-app-info"),
  getApiUrl: () => ipcRenderer.invoke("get-api-url"),
  onNavigate: (handler) => {
    const listener = (_event, path) => handler(path);
    ipcRenderer.on("navigate", listener);
    return () => ipcRenderer.off("navigate", listener);
  },
});
