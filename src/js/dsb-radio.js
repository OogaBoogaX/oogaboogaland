// Live station with an original offline loop; both follow the shared exterior gate.
(() => {
  "use strict";
  const STREAM="https://stream.noderunnersradio.com/stream";
  const RATE=22050,BEAT=60/108,STEPS=64;
  let samples=null;
  const score=()=>{
    if(samples)return samples;
    samples=new Float32Array(Math.round(STEPS*BEAT*.5*RATE));
    const melody=[0,7,12,7,3,10,15,10,5,12,17,12,3,7,10,7];
    const roots=[48,51,53,46];let seed=71821;
    for(let step=0;step<STEPS;step++){
      const start=Math.round(step*BEAT*.5*RATE),root=roots[(step/16)|0];
      const frequency=440*2**((root+12+melody[step%16]-69)/12);
      for(let i=0,n=Math.floor(BEAT*.47*RATE);i<n&&start+i<samples.length;i++){
        const t=i/RATE,envelope=Math.min(1,t/.006)*Math.exp(-t*11);
        samples[start+i]+=.16*envelope*(Math.sin(t*frequency*Math.PI*2)+.2*Math.sin(t*frequency*Math.PI*4));
      }
      if(step%2===0){
        const bass=440*2**((root-12-69)/12);
        for(let i=0,n=Math.floor(BEAT*.9*RATE);i<n&&start+i<samples.length;i++){
          const t=i/RATE;samples[start+i]+=.17*Math.min(1,t/.01)*Math.exp(-t*6)*Math.sin(t*bass*Math.PI*2);
        }
      }
      for(let i=0,n=Math.floor(.12*RATE);i<n&&start+i<samples.length;i++){
        const t=i/RATE;seed=(Math.imul(seed,1664525)+1013904223)|0;
        const hiss=(seed>>>0)/2147483648-1;
        samples[start+i]+=.023*hiss*Math.exp(-t*65);
        if(step%4===0)samples[start+i]+=.22*Math.sin(2*Math.PI*(48*t+9*(1-Math.exp(-t*30))))*Math.exp(-t*25);
        if(step%4===2)samples[start+i]+=.07*hiss*Math.exp(-t*35);
      }
    }
    return samples;
  };
  // Adapted historical inverse-distance response, with no permanent background floor.
  const attenuation=distance=>{
    const edge=Math.max(0,Math.min(1,(42-distance)/12));
    return edge*edge*(3-2*edge)/(1+(Math.max(0,distance-5)/12)**2);
  };
  const createFallback=(context,master,meter)=>{
    const buffer=context.createBuffer(1,score().length,RATE);buffer.copyToChannel(samples,0);
    const gain=context.createGain();gain.gain.value=0;gain.connect(master);
    const source=context.createBufferSource();source.buffer=buffer;source.loop=true;source.connect(gain);source.connect(meter);const started=context.currentTime;source.start(started);
    let target=0,level=0,disposed=false;
    return {
      update:(dt,distance,enabled)=>{
        if(disposed)return;
        target=enabled ? .45*attenuation(distance) : 0;
        level+= (target-level)*(1-Math.exp(-Math.max(0,dt)*4));
        if(!enabled)level=0;
        if(enabled)gain.gain.setTargetAtTime(level,context.currentTime,.06);
        else {gain.gain.cancelScheduledValues(context.currentTime);gain.gain.setValueAtTime(0,context.currentTime);}
      },
      get beat(){return (context.currentTime-started)/BEAT;},
      get stats(){return {target,level,sources:disposed?0:1,starts:1,disposed,contextState:context.state};},
      dispose:()=>{if(disposed)return;disposed=true;target=level=0;source.stop();source.disconnect();gain.disconnect();}
    };
  };
  // A parallel tap, never a second player. Only a readable feed can supply samples.
  // Time successive bass attacks on the audio clock. Pull the dance phase toward
  // each kick gently, so a syncopation never snaps an arm across the mixer.
  const meterFor=context=>{
    const node=context.createAnalyser();node.fftSize=2048;node.smoothingTimeConstant=.28;
    const bins=new Uint8Array(node.frequencyBinCount),hz=context.sampleRate/node.fftSize;
    const rhythm={beat:0,rate:2,kick:0,energy:0,high:0,playing:false,analysed:false};
    let clock=context.currentTime,floor=0,last=-2,period=.5,previous=0,peak=0;
    const band=(lo,hi)=>{
      let power=0;
      const a=Math.ceil(lo/hz),b=Math.min(bins.length,Math.ceil(hi/hz));
      for(let i=a;i<b;i++)power+=bins[i]*bins[i];
      return Math.sqrt(power/Math.max(1,b-a))/255;
    };
    const sample=(dt,playing,readable,loop)=>{
      const r=rhythm,t=context.currentTime;
      const elapsed=Math.max(0,t-clock);clock=t;
      r.playing=playing;r.analysed=playing&&readable;
      r.kick*=Math.exp(-dt*8);
      if(!r.analysed){
        r.rate=2;r.beat+=dt*(playing?2:.85);r.high=0;r.energy=playing?.62:0;
        last=-2;period=.5;floor=peak=previous=0;return;
      }
      node.getByteFrequencyData(bins);
      const low=band(40,155),mid=band(180,1800),high=band(3000,11000);
      const power=low*.45+mid*.35+high*.2;
      peak=Math.max(.28,power,peak*Math.exp(-dt*.24));
      r.energy+=(power/peak-r.energy)*(1-Math.exp(-dt*9));
      r.high=high;
      r.rate=1/(loop?BEAT:period);
      if(loop)r.beat=loop.beat;
      else r.beat+=elapsed*r.rate;
      const interval=t-last;
      if(interval>.265&&low>floor+.045&&low>previous+.035&&low>.2){
        if(!loop){
          const beats=Math.max(1,Math.round(interval/period)),step=interval/beats;
          if(interval<1.55&&step>.33&&step<.76)period+=(step-period)*.32;
          r.beat+=(Math.round(r.beat)-r.beat)*.32;
        }
        last=t;r.kick=1;
      }
      floor+=(low-floor)*(1-Math.exp(-dt*4));previous=low;
    };
    return {node,rhythm,sample};
  };
  const create=(context,master)=>{
    const radio=new Audio();radio.preload="none";radio.volume=0;radio.muted=true;
    const soundChannel=window.BL.sound.channel("music");
    const meter=meterFor(context);
    // Icecast currently sends no Access-Control-Allow-Origin. Keep it on the
    // plain element. Same-origin monitoring builds can analyse the live mix.
    const liveSource=STREAM.startsWith("/")?context.createMediaElementSource(radio):null;
    if(liveSource){liveSource.connect(context.destination);liveSource.connect(meter.node);}
    let fallback=null,disposed=false,enabled=false,distance=Infinity,target=0,level=0;
    let mode="idle",status="Press Play radio to enable sound",timer=0,watchdog=0,epoch=0,starts=0;
    const quiet=()=>{radio.muted=true;radio.volume=0;if(fallback)fallback.update(0,distance,false);};
    const stop=()=>{
      epoch++;clearTimeout(timer);clearTimeout(watchdog);timer=watchdog=0;
      radio.onplaying=radio.onerror=radio.onended=radio.onwaiting=radio.onstalled=null;
      radio.pause();radio.removeAttribute("src");radio.load();
    };
    const failed=()=>{
      if(disposed)return;stop();quiet();mode="fallback";status="Radio offline - local fallback; retrying";
      if(!fallback)fallback=createFallback(context,soundChannel.node(context,master),meter.node);
      timer=setTimeout(()=>{timer=0;if(!disposed)start();},30000);
    };
    const start=()=>{
      if(disposed||mode==="live"||mode==="connecting")return;
      if(navigator.userActivation&&!navigator.userActivation.hasBeenActive)return;
      stop();quiet();mode="connecting";status="Connecting to Noderunners Radio";
      const attempt=epoch;starts++;
      radio.onplaying=()=>{if(disposed||attempt!==epoch)return;clearTimeout(watchdog);watchdog=0;quiet();mode="live";status="LIVE - Noderunners Radio";};
      radio.onerror=radio.onended=()=>{if(attempt===epoch)failed();};
      radio.onwaiting=radio.onstalled=()=>{if(attempt===epoch&&!watchdog)watchdog=setTimeout(()=>{if(attempt===epoch)failed();},12000);};
      watchdog=setTimeout(()=>{if(attempt===epoch)failed();},12000);
      radio.src=STREAM+"?_="+Date.now();
      radio.play().catch(error=>{
        if(disposed||attempt!==epoch)return;
        if(error.name==="NotAllowedError"){stop();quiet();mode="blocked";status="Press Play radio to enable sound";}
        else failed();
      });
    };
    const setEnabled=on=>{enabled=!!on&&!window.BL.sound.muted;if(!enabled){target=level=0;quiet();}};
    const play=()=>{if(context.state==="suspended")context.resume().catch(()=>{});start();};
    const offSound=window.BL.sound.subscribe(on=>{if(on)quiet();});
    start();
    return {
      play,setEnabled,rhythm:meter.rhythm,
      update:(dt,nextDistance,on)=>{
        if(disposed)return;distance=nextDistance;setEnabled(on);
        target=enabled ? .45*attenuation(distance) : 0;
        level+=(target-level)*(1-Math.exp(-Math.max(0,dt)*4));
        radio.volume=mode==="live"?level*.3*soundChannel.gain:0;radio.muted=!enabled||mode!=="live"||level<.00001||soundChannel.gain<=0;
        if(fallback)fallback.update(dt,distance,enabled&&mode==="fallback");
        const loop=mode==="fallback"?fallback:null;
        const playing=mode==="live"&&!watchdog||!!loop;
        meter.sample(dt,playing&&enabled&&distance<42,!!loop||!!liveSource,loop);
      },
      get status(){return status;},
      get stats(){return {mode,target,level,starts,sources:disposed?0:1,liveSources:disposed?0:1,fallbackSources:fallback?fallback.stats.sources:0,liveAudible:!radio.muted&&radio.volume>0,fallbackLevel:fallback?fallback.stats.level:0,enabled,disposed,timers:Number(!!timer)+Number(!!watchdog)};},
      dispose:()=>{if(disposed)return;offSound();liveSource?.disconnect();meter.node.disconnect();soundChannel.release();disposed=true;stop();quiet();if(fallback)fallback.dispose();target=level=0;mode="disposed";}
    };
  };
  window.BL.dsbRadio={create,attenuation};
})();
