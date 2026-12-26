// Three quiet, staggered loops on the weather context. They share its exterior gate and the surf fader.
(() => {
  "use strict";
  const BL=window.BL,rate=16000,tau=Math.PI*2;
  const connect=(ctx,master,radio)=>{
    const channel=BL.sound.channel("surf"),bus=channel.node(ctx,master),voices=[];
    const loop=seconds=>{
      const buffer=ctx.createBuffer(1,rate*seconds,rate),gain=ctx.createGain(),source=ctx.createBufferSource();
      gain.gain.value=0;source.buffer=buffer;source.loop=true;source.connect(gain);gain.connect(bus);
      voices.push({source,gain});return buffer.getChannelData(0);
    };
    // Ring every third turn. The short buffer holds both notes and their decay
    // without keeping another 25 seconds of blank audio in memory.
    const bellPeriod=12.5,insects=loop(4.3),bell=loop(bellPeriod),lines=loop(11.7),random=BL.math.mulberry32(912);
    for(let i=0;i<insects.length;i++){
      const t=i/rate,s=Math.sin(Math.PI*i/insects.length),a=.5+.5*Math.sin(tau*41*t+Math.sin(19*t)*2);
      insects[i]=s*s*a*a*(.3+.7*Math.sin(t*3)**2)*(.42*Math.sin(tau*4096*t+Math.sin(t*17)*3)+random()-.5);
    }
    const strike=(data,start,pitch,decay,volume)=>{
      const off=Math.round(start*rate);
      for(let j=0;j<decay*6*rate&&off+j<data.length;j++){
        const t=j/rate,w=t*tau*pitch;
        data[off+j]+=volume*Math.min(1,t*250)*Math.exp(-t/decay)*(.48*Math.sin(w)+.22*Math.sin(w*2.013)+.23*Math.sin(w*2.38)+.07*Math.sin(w*5.4));
      }
    };
    strike(bell,2,329,1.36,.9);strike(bell,3.84,493,.91,.72);
    for(const t of [.8,1.1,4.2,6.7,6.82,10.5])strike(lines,t,910+random()*510,.073,.73);
    const start=ctx.currentTime;
    for(const v of voices)v.source.start(start);
    let enabled=false,last=-1;
    const level=(i,k)=>voices[i].gain.gain.setTargetAtTime(k,ctx.currentTime,.32);
    const update=(p,day,wet)=>{
      if(!enabled||ctx.currentTime-last<.22)return;
      last=ctx.currentTime;
      const port=Math.max(0,1-Math.hypot(p.x+39,p.z-60)/31);
      const garden=Math.max(0,1-Math.hypot(p.x-16,p.z-21)/53);
      level(0,.082*day*garden*(1-wet));
      const ringing=Math.floor((ctx.currentTime-start)/bellPeriod)%3===0;
      level(1,ringing ? .132*day*Math.max(0,1-Math.hypot(p.x-25,p.z-19)/92) : 0);
      level(2,.21*port);
    };
    return {update,get enabled(){return enabled;},setEnabled(on){
      enabled=on;radio.setEnabled(on);channel.show(on);
      if(!on)for(let i=0;i<voices.length;i++)level(i,0);
    },dispose(){
      for(const v of voices){v.source.stop();v.source.disconnect();v.gain.disconnect();}
      voices.length=0;channel.release();radio.dispose();
    }};
  };
  BL.dsbIslandAudio={connect};
})();
