const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('wayServer', {
  getInfo: () => ipcRenderer.invoke('server:getInfo'),
  backup: () => ipcRenderer.invoke('server:backup'),
  restore: () => ipcRenderer.invoke('server:restore'),
  repair: () => ipcRenderer.invoke('server:repair'),
  reset: (selections) => ipcRenderer.invoke('server:reset', selections),
  openDataFolder: () => ipcRenderer.invoke('server:openDataFolder')
});
