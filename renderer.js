const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  runPing: () => ipcRenderer.invoke('run-ping')
});
