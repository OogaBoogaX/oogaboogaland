// The historical Meme Factory workshop hum, independent of the shared exterior bus.
(() => {
  "use strict";
  const create=()=>{
    let context=null,bus=null,hum=null,buzz=null,noise=null,filter=null,humGain=null,buzzGain=null,noiseGain=null;
    let kind="meme-factory",duck=false,crowded=false;
    let murmur=null,voices=null,chorus=null,applause=null,voiceBus=null,voiceVolume=1;
    const voiceLevel=value=>{voiceVolume=value;if(voiceBus)voiceBus.gain.setTargetAtTime(value,context.currentTime,.03);};
    let audiencePan=null,applausePan=null,projector=null,biteFilter=null,biteGain=null,bites=0;
    // Project the room offset onto the listener's right, softening close passes.
    const pan=(camera,x,z)=>{
      const eye=camera.position,at=camera.target,dx=at.x-eye.x,dz=at.z-eye.z;
      return ((z-eye.z)*dx-(x-eye.x)*dz)/(Math.max(.01,Math.hypot(dx,dz))*Math.hypot(4,x-eye.x,z-eye.z));
    };
    let nextPan=0;
    const screening=(camera,actors,playing)=>{
      if(!context)return;
      // Smooth the direction between samples. Always process starts and stops.
      const t=context.currentTime;
      if(t<nextPan&&playing===!!projector?.running)return;
      nextPan=t+.08;
      if(crowded&&audiencePan&&actors.length){
        let x=0,z=0;
        for(let i=0;i<actors.length;i++){x+=actors[i].x;z+=actors[i].z;}
        const side=pan(camera,x/actors.length,z/actors.length);
        audiencePan.pan.setTargetAtTime(side*.7,t,.09);
        applausePan.pan.setTargetAtTime(side*.8,t,.09);
        for(let i=0;i<2;i++)chorus[i].panner.pan.setTargetAtTime(side*.56+(i?.4:-.4),t,.09);
      }
      if(playing&&!projector){
        // One second of seeded fan noise with a short shutter tick per film frame.
        const buffer=context.createBuffer(1,context.sampleRate,context.sampleRate),samples=buffer.getChannelData(0);
        const grain=noise.buffer.getChannelData(0);
        for(let i=0;i<samples.length;i++){
          const phase=i*24/samples.length%1;
          samples[i]=grain[i]*(.16+.84*Math.exp(-phase*24));
        }
        const motor=context.createBufferSource(),tone=context.createBiquadFilter(),gain=context.createGain(),panner=context.createStereoPanner();
        motor.buffer=buffer;motor.loop=true;tone.type="lowpass";tone.frequency.value=2400;gain.gain.value=0;
        motor.connect(tone);tone.connect(gain);gain.connect(panner);panner.connect(bus);motor.start();
        projector={motor,tone,gain,panner,running:false};
      }
      if(projector&&playing!==projector.running){
        projector.running=playing;
        projector.gain.gain.setTargetAtTime(playing?.15:0,t,playing?.25:.09);
      }
      if(playing)projector.panner.pan.setTargetAtTime(pan(camera,0,9)*.62,t,.1);
    };
    const crowd=on=>{
      if(crowded===on&&(!on||murmur))return;
      crowded=on;
      if(!context)return;
      if(on&&!murmur){
        // Reuse the room's noise for applause and a low bed of voices.
        voiceBus=context.createGain();voiceBus.gain.value=voiceVolume;voiceBus.connect(bus);
        murmur=context.createBiquadFilter();murmur.type="bandpass";murmur.Q.value=2;
        voices=context.createGain();voices.gain.value=0;noise.connect(murmur);murmur.connect(voices);
        audiencePan=context.createStereoPanner();voices.connect(audiencePan);audiencePan.connect(voiceBus);
        applause=context.createGain();applause.gain.value=0;filter.connect(applause);
        applausePan=context.createStereoPanner();applause.connect(applausePan);applausePan.connect(voiceBus);
        chorus=[0,1].map(i=>{
          const voice=context.createOscillator(),level=context.createGain();
          voice.type=i?"triangle":"sine";level.gain.value=0;
          const panner=context.createStereoPanner();
          voice.connect(level);level.connect(panner);panner.connect(voiceBus);voice.start();
          return {voice,level,panner};
        });
      }
      if(!on&&murmur){
        const t=context.currentTime;
        for(const node of [voices,applause,chorus[0].level,chorus[1].level]){
          node.gain.cancelScheduledValues(t);node.gain.setTargetAtTime(0,t,.012);
        }
      }
    };
    let active=false,muted=false,connected=false,disposed=false;
    const soundChannel=window.BL.sound.channel("room");soundChannel.show(false);
    const gate=()=>{
      if(!bus)return;
      const on=active&&!muted&&!window.BL.sound.muted;
      if(on&&!connected){bus.connect(soundChannel.node(context));connected=true;}
      if(!on&&connected){bus.disconnect();connected=false;}
    };
    const wake=()=>{
      if(context||disposed||!active||!window.AudioContext||!navigator.userActivation?.hasBeenActive)return;
      context=new AudioContext();bus=context.createGain();bus.gain.value=.7;
      humGain=context.createGain();humGain.gain.value=kind==="studio"?0:.028;humGain.connect(bus);
      hum=context.createOscillator();hum.type="triangle";hum.frequency.value=46;hum.connect(humGain);hum.start();
      buzzGain=context.createGain();buzzGain.gain.value=kind==="studio"?0:.007;buzzGain.connect(bus);
      buzz=context.createOscillator();buzz.type="sawtooth";buzz.frequency.value=92;buzz.connect(buzzGain);buzz.start();
      const buffer=context.createBuffer(1,context.sampleRate*2,context.sampleRate),samples=buffer.getChannelData(0);
      let seed=48121;
      for(let i=0;i<samples.length;i++){seed=(Math.imul(seed,1103515245)+12345)|0;samples[i]=(seed>>>0)/2147483648-1;}
      noise=context.createBufferSource();noise.buffer=buffer;noise.loop=true;
      filter=context.createBiquadFilter();filter.type="bandpass";filter.frequency.value=1100;filter.Q.value=.8;
      noiseGain=context.createGain();noiseGain.gain.value=.01;noise.connect(filter);filter.connect(noiseGain);noiseGain.connect(bus);noise.start();
      gate();
    };
    let chime=null,envelope=null,crack=null;
    const cue=name=>{
      if(!active||muted||window.BL.sound.muted)return;
      wake();if(!context)return;
      if(name==="clap"||name==="cheer"||name==="boo"||name==="laugh"){
        if(!crowded)return;
        crowd(true);
        const t=context.currentTime,g=applause.gain;
        g.cancelScheduledValues(t);g.setValueAtTime(0,t);
        for(let i=0;i<30;i++){
          const at=t+i*.062;
          g.linearRampToValueAtTime((name==="clap"?.44:.16)*(.8+.19*Math.sin(i*4.8))*(1-i/32),at+.008);
          g.linearRampToValueAtTime(.01,at+.058);
        }
        g.linearRampToValueAtTime(0,t+2);
        for(let i=0;i<2;i++){
          const {voice,level}=chorus[i],f=voice.frequency,v=level.gain;
          const hz=(name==="boo"?127:name==="laugh"?219:312)*(1+i*.24);
          f.cancelScheduledValues(t);v.cancelScheduledValues(t);v.setValueAtTime(0,t);
          if(name==="clap")continue;
          const count=name==="laugh"?7:2;
          for(let j=0;j<count;j++){
            const at=t+i*.07+j*1.6/count;
            f.setValueAtTime(hz,at);f.exponentialRampToValueAtTime(hz*(name==="cheer"?1.8:.74),at+1.4/count);
            v.linearRampToValueAtTime(.09,at+.06);v.linearRampToValueAtTime(0,at+1.58/count);
          }
        }
        return;
      }
      // Give bites their own high, dry snaps so a splat can't cut a bite short.
      if(name==="crunch"){
        if(!biteGain){
          biteFilter=context.createBiquadFilter();biteFilter.type="bandpass";biteFilter.Q.value=.85;
          biteGain=context.createGain();biteGain.gain.value=0;noise.connect(biteFilter);biteFilter.connect(biteGain);biteGain.connect(bus);
        }
        const t=context.currentTime,g=biteGain.gain;
        biteFilter.frequency.value=2800+380*(bites++%4);
        g.cancelScheduledValues(t);g.setValueAtTime(.001,t);
        for(let i=0;i<4;i++){
          const at=t+.036*i+.006*((bites+i)%3);
          g.linearRampToValueAtTime(.21/(1+i*.56),at+.002);
          g.exponentialRampToValueAtTime(.001,at+.022);
        }
        g.setValueAtTime(0,t+.16);
        return;
      }
      if(name==="splat"){
        if(!crack){crack=context.createGain();crack.gain.value=0;filter.connect(crack);crack.connect(bus);}
        const t=context.currentTime,g=crack.gain;
        g.cancelScheduledValues(t);g.setValueAtTime(.001,t);
        g.linearRampToValueAtTime(.46,t+.006);g.exponentialRampToValueAtTime(.001,t+.043);
        g.linearRampToValueAtTime(.21,t+.057);g.exponentialRampToValueAtTime(.0001,t+.18);
        g.setValueAtTime(0,t+.19);
      }
      if(!chime){
        chime=context.createOscillator();envelope=context.createGain();envelope.gain.value=0;
        chime.connect(envelope);envelope.connect(bus);chime.start();
      }
      const t=context.currentTime,ring=name==="bell",stamp=name==="stamp",pop=name==="pop";
      const f=chime.frequency,g=envelope.gain;
      f.cancelScheduledValues(t);g.cancelScheduledValues(t);
      f.setValueAtTime(ring?1120:pop?680:stamp?175:362,t);
      f.exponentialRampToValueAtTime(ring?1100:pop?152:69,t+(ring?.42:pop?.04:.094));
      g.setValueAtTime(.001,t);g.linearRampToValueAtTime(ring?.18:pop?.105:.38,t+.008);
      g.exponentialRampToValueAtTime(.0001,t+(ring?.76:.16));g.setValueAtTime(0,t+.8);
    };
    const gesture=()=>{wake();if(active&&context?.state==="suspended")context.resume().catch(()=>{});};
    document.addEventListener("pointerdown",gesture);document.addEventListener("keydown",gesture);
    const offSound=window.BL.sound.subscribe(gate);
    return {
      cue,crowd,screening,voiceLevel,setActive:(on,room="meme-factory")=>{active=!!on;soundChannel.show(active);kind=room;duck=false;
        // A previous venue may still have both tones running when the bus reconnects.
        if(context&&kind==="studio"){humGain.gain.value=0;buzzGain.gain.value=0;}
        wake();gate();if(active&&kind==="provisions")cue("bell");
      },
      setDucked:on=>{duck=!!on;},
      update:on=>{
        if(muted!==!!on){muted=!!on;gate();}
        if(!active||!context)return;
        const t=context.currentTime;
        bus.gain.setTargetAtTime((kind==="shop"||kind==="provisions"||kind==="ranch"?.12:kind==="studio"||kind==="cinema"?.32:.7)*(duck?.2:1),t,.15);
        if(crowded&&murmur){
          murmur.frequency.setTargetAtTime(390+80*Math.sin(t*2.16),t,.17);
          voices.gain.setTargetAtTime(.08+.03*Math.sin(t*3.7)*Math.sin(t*1.3),t,.15);
        }
        // Leave the Studio its soft room noise without the workshop's motor tones.
        const wind=kind==="ranch",quiet=wind||kind==="studio";
        humGain.gain.setTargetAtTime(quiet?0:.028,t,.12);
        filter.frequency.setTargetAtTime(wind?760:1100,t,.2);
        hum.frequency.setTargetAtTime(44+Math.sin(t*.8)*2,t,.08);
        buzz.frequency.setTargetAtTime(90+Math.sin(t*3.2)*7,t,.08);
        buzzGain.gain.setTargetAtTime(quiet?0:.006+.003*(.5+.5*Math.sin(t*1.7)),t,.12);
        noiseGain.gain.setTargetAtTime(wind?.046+.026*Math.sin(t*1.22):.008+.004*(.5+.5*Math.sin(t*2.3)),t,.12);
      },
      get stats(){return {active,connected,contexts:context?1:0,sources:context?3+(chime?1:0)+(chorus?2:0)+(projector?1:0):0,state:context?.state||"locked"};},
      dispose:()=>{
        offSound();soundChannel.release();disposed=true;active=false;gate();
        document.removeEventListener("pointerdown",gesture);document.removeEventListener("keydown",gesture);
        if(!context)return;
        crack?.disconnect();crack=null;biteGain?.disconnect();biteFilter?.disconnect();
        if(projector){
          projector.motor.stop();
          for(const node of [projector.motor,projector.tone,projector.gain,projector.panner])node.disconnect();
          projector=null;
        }
        if(chorus){
          for(const {voice,level,panner} of chorus){voice.stop();voice.disconnect();level.disconnect();panner.disconnect();}
          audiencePan.disconnect();applausePan.disconnect();
          voiceBus.disconnect();murmur.disconnect();voices.disconnect();applause.disconnect();
        }
        if(chime){chime.stop();chime.disconnect();envelope.disconnect();chime=envelope=null;}
        for(const source of [hum,buzz,noise]){source.stop();source.disconnect();}
        for(const node of [filter,humGain,buzzGain,noiseGain,bus])node.disconnect();
        context.close().catch(()=>{});context=null;
      }
    };
  };
  window.BL.dsbInteriorAudio={create};
})();
