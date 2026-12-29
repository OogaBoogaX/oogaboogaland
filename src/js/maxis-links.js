// Local preview only. A mic gesture authorizes the current group of mutual
// links. Stop capture if membership changes, even during the permission prompt.
(() => {
  "use strict";
  const create=(dialog,send)=>{
    const q=s=>dialog.querySelector(s),list=q("[data-people]"),mic=q("[data-mic]"),note=q("output");
    const peers=new Map(),rows=new Map();
    let ctx=null,stream=null,source=null,capture=null,worklet=null,epoch=0,pending=false,disposed=false;
    const listen=()=>{
      if(!window.AudioContext)return;
      if(!ctx)ctx=new AudioContext();
      ctx.resume().catch(()=>{if(!disposed)note.textContent="Tap Private voice to resume audio.";});
    };
    const stop=()=>{
      epoch++;pending=false;
      if(capture){capture.port.onmessage=null;capture.disconnect();source.disconnect();capture=source=null;}
      if(stream)for(const t of stream.getTracks())t.stop();
      stream=null;mic.textContent="Turn on mic";mic.setAttribute("aria-pressed","false");
      mic.disabled=!peers.size;
      note.textContent=peers.size?"Mic off. You can still listen.":"Mic off. Link with a guest first.";
    };
    const drop=id=>{
      const p=peers.get(id);if(!p)return;
      p.gain.disconnect();peers.delete(id);stop();
    };
    const hear=({peer,audio,rate})=>{
      const p=peers.get(peer);
      if(!p||p.muted||ctx.state!=="running")return;
      // Give each speaker a short playout buffer. Drop stale bursts after a stall.
      const now=ctx.currentTime;
      if(p.at>now+.24)return;
      const raw=atob(audio),buffer=ctx.createBuffer(1,2048,rate),samples=buffer.getChannelData(0);
      let power=0;
      for(let i=0;i<samples.length;i++){
        const n=raw.charCodeAt(i*2)|(raw.charCodeAt(i*2+1)<<8);
        samples[i]=(n>32767?n-65536:n)/32768;
        power+=samples[i]*samples[i];
      }
      const voice=ctx.createBufferSource();voice.buffer=buffer;voice.connect(p.gain);
      if(p.at<now)p.at=now+.065;
      if(power>samples.length*.0004){
        if(p.until<now)p.from=p.at;
        p.until=p.at+buffer.duration+.18;
      }
      voice.start(p.at);p.at+=buffer.duration;
    };
    mic.onclick=async()=>{
      if(stream||pending){stop();return;}
      if(!peers.size)return;
      listen();
      const token=++epoch,peer=[...peers.keys()];
      pending=true;mic.textContent="Cancel";note.textContent="Waiting for microphone permission…";
      try{
        if(!worklet)worklet=ctx.audioWorklet.addModule("/__maxis/capture.js");
        await worklet;
        if(token!==epoch)return;
        const next=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true}});
        if(token!==epoch){next.getTracks().forEach(t=>t.stop());return;}
        stream=next;pending=false;
        stream.getAudioTracks()[0].onended=()=>{if(stream===next)stop();};
        source=ctx.createMediaStreamSource(stream);
        capture=new AudioWorkletNode(ctx,"maxis-capture",{numberOfOutputs:0});
        source.connect(capture);
        let sending=false;
        capture.port.onmessage=async({data})=>{
          if(sending||token!==epoch)return;
          sending=true;
          const audio=btoa(String.fromCharCode(...new Uint8Array(data.buffer)));
          await send("voice",{peer,audio,rate:ctx.sampleRate});
          sending=false;
        };
        mic.textContent="Mute mic";mic.setAttribute("aria-pressed","true");
        note.textContent="Only linked guests can hear you.";
      }catch{
        if(token!==epoch)return;
        stop();worklet=null;note.textContent="Mic unavailable. Check browser permission or keep listening.";
      }
    };
    const meters=()=>{
      if(!ctx)return;
      const now=ctx.currentTime;
      for(const p of peers.values()){
        const speaking=!p.muted&&ctx.state==="running"&&now>=p.from&&now<p.until;
        if(p.speaking===speaking)continue;
        p.speaking=speaking;p.indicator.textContent=speaking?"Speaking":"";
      }
    };
    const mix=(row,id,name)=>{
      const gain=ctx.createGain();gain.connect(ctx.destination);
      const strip=document.createElement("div");
      strip.className="mx-mix";
      strip.innerHTML='<span></span><input type="range" min="0" max="100" step="5" value="100"><button>Mute</button>';
      const indicator=strip.firstChild,slider=strip.children[1],mute=strip.lastChild;
      const p={gain,at:0,from:0,until:0,speaking:false,muted:false,level:100,indicator};
      peers.set(id,p);
      const set=level=>{
        if(level)p.level=level;
        p.muted=!level;
        if(!level)p.until=0;
        gain.gain.setTargetAtTime(level/100,ctx.currentTime,.008);
        slider.value=level;slider.setAttribute("aria-valuetext",level+"%");
        mute.textContent=level?"Mute":"Unmute";
        mute.setAttribute("aria-label",mute.textContent+" "+name+" for me");
        meters();
      };
      slider.setAttribute("aria-label","Volume for "+name);
      slider.oninput=()=>set(+slider.value);
      mute.onclick=()=>set(p.muted?p.level:0);
      set(100);row.append(strip);stop();
      note.textContent="Linked. You can listen or turn on your mic.";
    };
    const update=(id,{mutual,incoming,sent,occupied})=>{
      for(const i of peers.keys())if(!mutual.includes(i))drop(i);
      // Keep a linked guest's controls mounted during other arrivals and seat changes.
      for(const [guest,row] of rows)if(!occupied.some(v=>v.id===guest)){
        row.remove();rows.delete(guest);
      }
      if(!rows.size)list.textContent="";
      for(const v of occupied){
        if(!v.id||v.id===id)continue;
        const linked=mutual.includes(v.id),asking=incoming.includes(v.id),asked=sent.includes(v.id);
        const action=linked?"Unlink":asking?"Accept link":asked?"Cancel request":"Request link";
        const old=rows.get(v.id);
        if(old?.dataset.action===action)continue;
        const row=document.createElement("div"),button=document.createElement("button"),label=document.createElement("span");
        label.textContent=window.BL.maxisStage.label(v.seat)+" · Guest "+v.id;
        button.textContent=action;row.dataset.action=action;
        button.setAttribute("aria-label",button.textContent+" · "+label.textContent);
        button.dataset.guest=v.id;
        button.onclick=()=>{
          if(linked)drop(v.id);
          else if(!asked)listen();
          send(linked||asked?"unlink":"link",{peer:v.id});
        };
        row.append(label,button);
        if(asking){
          const decline=document.createElement("button");decline.textContent="Decline";
          decline.setAttribute("aria-label","Decline link with "+label.textContent);
          decline.onclick=()=>send("unlink",{peer:v.id});row.append(decline);
        }
        if(linked&&!peers.has(v.id)){
          if(ctx)mix(row,v.id,label.textContent);
          else note.textContent="Voice is unavailable in this browser.";
        }
        const focused=old?.contains(document.activeElement);
        if(old)old.replaceWith(row);else list.append(row);
        rows.set(v.id,row);
        if(focused)button.focus({preventScroll:true});
      }
      if(!list.childElementCount)list.textContent="No other guests yet. Open the same screening in a second tab to try linking.";
      return incoming.length;
    };
    return {update,hear,meters,mute:stop,resume:()=>{if(ctx)listen();},get active(){return !!stream;},
      dispose:()=>{disposed=true;rows.clear();list.replaceChildren();stop();for(const i of peers.keys())drop(i);ctx?.close();}};
  };
  window.BL.maxisLinks={create};
})();
