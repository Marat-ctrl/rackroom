const {app,BrowserWindow,WebContentsView,ipcMain,session,Menu}=require('electron');
const path=require('node:path');
const homes=new Map([['google','https://www.google.com/'],['youtube','https://www.youtube.com/']]);
const tabs=new Map();
let win,current;
if(!app.isPackaged&&process.env.RACK_TEST_PROFILE)app.setPath('userData',process.env.RACK_TEST_PROFILE);
app.enableSandbox();
function safe(value){
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}
}
function report(id,error=''){
  const wc=tabs.get(id)?.webContents;
  if(!wc||wc.isDestroyed()||!win||win.isDestroyed())return;
  win.webContents.send('state',{id,url:wc.getURL(),loading:wc.isLoading(),error,
    back:wc.navigationHistory.canGoBack(),forward:wc.navigationHistory.canGoForward(),muted:wc.isAudioMuted()});
}
function hide(){
  if(current)tabs.get(current)?.setVisible(false);
  current=null;
}
function createTab(id){
  const view=new WebContentsView({webPreferences:{partition:'persist:rack-web',sandbox:true,contextIsolation:true,nodeIntegration:false}});
  view.setVisible(false);
  win.contentView.addChildView(view);
  tabs.set(id,view);
  const wc=view.webContents;
  wc.setWindowOpenHandler(({url})=>{
    if(safe(url))wc.loadURL(url).catch(()=>{});
    return {action:'deny'};
  });
  for(const name of ['will-navigate','will-redirect'])wc.on(name,(event,url)=>{if(!safe(url))event.preventDefault()});
  wc.on('before-input-event',(event,input)=>{
    if(input.type==='keyDown'&&input.key==='Escape'&&!wc.isCurrentlyAudible()&&!win.isFullScreen()){
      win.webContents.focus();
    }
  });
  for(const name of ['did-navigate','did-navigate-in-page','did-start-loading','did-stop-loading'])wc.on(name,()=>report(id));
  wc.on('did-fail-load',(_,code,msg,url,main)=>{if(main&&code!==-3)report(id,msg)});
  wc.loadURL(homes.get(id)).catch(()=>{});
  return view;
}
ipcMain.on('web',(event,action,data={})=>{
  if(!win||event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame)return;
  if(action==='hide'){hide();return}
  if(action==='reset'){
    hide();
    for(const v of tabs.values()){win.contentView.removeChildView(v);v.webContents.close()}
    tabs.clear();return;
  }
  const id=data.id;
  if(!homes.has(id))return;
  if(action==='bounds'){
    const {x,y,width,height}=data;
    const size=win.getContentBounds();
    if(![x,y,width,height].every(Number.isFinite)||x<0||y<0||width<80||height<30||x+width>size.width+2||y+height>size.height+2){hide();return}
    if(current!==id)hide();
    const v=tabs.get(id)||createTab(id);
    v.setBounds({x:Math.round(x),y:Math.round(y),width:Math.floor(width),height:Math.floor(height)});
    v.setVisible(true);current=id;report(id);return;
  }
  const wc=tabs.get(id)?.webContents;
  if(!wc)return;
  if(action==='close'){
    if(current===id)hide();
    win.contentView.removeChildView(tabs.get(id));tabs.delete(id);wc.close();return;
  }
  if(action==='go'&&safe(data.url))wc.loadURL(data.url).catch(()=>{});
  if(action==='home')wc.loadURL(homes.get(id)).catch(()=>{});
  if(action==='back'&&wc.navigationHistory.canGoBack())wc.navigationHistory.goBack();
  if(action==='forward'&&wc.navigationHistory.canGoForward())wc.navigationHistory.goForward();
  if(action==='refresh')wc.reload();
  if(action==='mute'){wc.setAudioMuted(!wc.isAudioMuted());report(id)}
});
app.whenReady().then(()=>{
  const remote=session.fromPartition('persist:rack-web');
  remote.setPermissionRequestHandler((wc,p,cb)=>cb(p==='fullscreen'));
  remote.setPermissionCheckHandler((wc,p)=>p==='fullscreen');
  remote.on('will-download',e=>e.preventDefault());
  Menu.setApplicationMenu(Menu.buildFromTemplate([{role:'appMenu'},{role:'editMenu'},{role:'windowMenu'}]));
  win=new BrowserWindow({width:1440,height:940,minWidth:900,minHeight:640,title:'Rackroom',backgroundColor:'#101d35',
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  win.on('closed',()=>{for(const v of tabs.values())v.webContents.close();app.quit()});
  win.loadFile(path.join(__dirname,app.isPackaged?'Rackroom.html':'../dist/Rackroom.html'));
});
