const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('rackWeb',{
  send:(action,data)=>ipcRenderer.send('web',action,data),
  listen:fn=>ipcRenderer.on('state',(_,state)=>fn(state))
});
