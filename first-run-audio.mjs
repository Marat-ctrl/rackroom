const sounds=Object.freeze({
  install:[[.0,.085,424,342,.032,'sine'],[.052,.09,632,590,.02,'sine']],
  start:[[.0,.47,80,132,.018,'triangle'],[.04,.42,160,262,.008,'sine']],
  latch:[[0,.065,270,173,.022,'triangle'],[.052,.065,415,325,.011,'sine']],
  delivery:[[0,.16,525,562,.024,'sine'],[.12,.19,702,730,.017,'sine']]
});
export function createRackAudio({Context=globalThis.AudioContext??globalThis.webkitAudioContext}={}){
  let enabled=false,paused=false,context=null,fan=null;
  let master=null,level=1;
  function setVolume(percent){
    if(!Number.isFinite(percent))return;
    level=Math.max(0,Math.min(100,percent))/100;
    if(master)master.gain.setValueAtTime(level,context.currentTime);
  }
  const voices=new Set();
  function setFan(on,mode='normal'){
    if(!on||!enabled||paused||!context||context.state!=='running'){
      if(fan){const voice=fan;fan=null;try{voice.osc.stop();}catch{}voice.osc.disconnect();voice.gain.disconnect();}
      return;
    }
    if(fan){
      if(fan.mode!==mode){fan.mode=mode;fan.osc.frequency.setTargetAtTime(mode==='test'?112:73,context.currentTime,.14);}
      return;
    }
    const osc=context.createOscillator(),gain=context.createGain();
    osc.type='triangle';osc.frequency.value=mode==='test'?112:73;
    const at=context.currentTime;gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.008,at+.28);
    osc.connect(gain);gain.connect(master);osc.start();fan={osc,gain,mode};
  }
  function silence(){
    setFan(false);
    for(const voice of voices){
      try{voice.osc.stop();}catch{}
      voice.osc.disconnect();voice.gain.disconnect();
    }
    voices.clear();
  }
  function setEnabled(on){
    enabled=Boolean(on);
    if(!enabled)silence();
  }
  function setPaused(on){
    paused=Boolean(on);
    if(paused)silence();
  }
  async function unlock(){
    if(!enabled||!Context)return false;
    try{
      context??=new Context();
      if(!master){
        master=context.createGain();
        master.gain.setValueAtTime(level,context.currentTime);
        master.connect(context.destination);
      }
      if(context.state==='suspended')await context.resume();
      return enabled&&context.state==='running';
    }catch{return false;}
  }
  function play(name){
    if(!enabled||paused||!context||context.state!=='running'||!Object.hasOwn(sounds,name))return false;
    const notes=sounds[name];
    const now=context.currentTime;
    for(const [offset,length,from,to,volume,wave] of notes){
      const start=now+offset, end=start+length;
      const osc=context.createOscillator(),gain=context.createGain();
      const voice={osc,gain};
      osc.type=wave;
      osc.frequency.setValueAtTime(from,start);
      osc.frequency.exponentialRampToValueAtTime(to,end);
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(volume,start+.026);
      gain.gain.exponentialRampToValueAtTime(.0001,end);
      osc.connect(gain);gain.connect(master);
      voices.add(voice);
      osc.onended=()=>{
        if(!voices.delete(voice))return;
        osc.disconnect();gain.disconnect();
      };
      osc.start(start);osc.stop(end+.004);
    }
    return true;
  }
  function dispose(){
    silence();
    master?.disconnect();master=null;
    if(context){void context.close().catch(()=>{});context=null;}
    enabled=false;
  }
  return {setVolume,setEnabled,setPaused,unlock,play,setFan,dispose};
}
