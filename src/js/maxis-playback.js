// One local media element is the viewer. The optional second clock models a host;
// it can lose a snapshot without ever opening a socket or retaining a film URL.
(() => {
  "use strict";
  const clock=()=>{
    let at=0,offset=0,playing=false,epoch=0,seq=0,sent=0,received=0,due=0,next=0,dropped=0;
    let remote=0,running=false,online=true,connected=true,backup=false;
    const pending={at:0,offset:0,playing:false,epoch:0,seq:0};
    const position=now=>offset+(playing?(now-at)/1000:0);
    const anchor=(now,t,play)=>{
      at=now;offset=t;playing=play;
      // A command supersedes old in-flight and already accepted snapshots.
      next=due=received=0;
    };
    const join=()=>{online=true;received=0;due=next=0;};
    const disconnect=()=>{online=false;due=0;};
    const host=(now,on)=>{
      const t=position(now);epoch++;connected=on;due=0;received=0;
      anchor(now,t,false);
    };
    const update=(now,latency,loss)=>{
      if(!online)return;
      if(due&&now>=due){
        due=0;
        if(pending.epoch===epoch&&pending.seq>received){
          received=pending.seq;remote=pending.offset-pending.at/1000*(pending.playing?1:0);running=pending.playing;
        }
      }
      if(!due&&now>=next){
        next=now+500;sent++;
        if((sent*37)%100<loss){dropped++;return;}
        pending.at=at;pending.offset=offset;pending.playing=playing;pending.seq=++seq;pending.epoch=epoch;
        due=now+latency||.001;
      }
    };
    return {anchor,join,disconnect,update,position,lose:now=>host(now,false),
      takeover:now=>{if(!connected){host(now,true);backup=true;}},
      get online(){return online;},get connected(){return connected;},get backup(){return backup;},
      get dropped(){return dropped;},get running(){return running;},
      target:now=>online&&received?remote+(running?now/1000:0):null};
  };

  const create=({panel,video,files,choose,load,status,listen,audio,canPlay})=>{
    const options=panel.querySelector(".mx-desk");
    const section=document.createElement("div");
    section.innerHTML=`<details><summary>Playlist &amp; captions</summary>
        <p>Choose up to 12 local films in play order. Captions apply to this film only.</p>
        <div class="mx-line mx-wrap"><button data-pick>Choose films</button><button data-next>Next film</button>
          <button data-pip>Picture in picture</button></div>
        <ol data-order></ol>
        <div class="mx-line mx-wrap"><button data-sub>Load WebVTT</button><button data-cc>Captions off</button>
          <input hidden type="file" accept=".vtt,text/vtt" data-track></div>
        <div class="mx-line mx-wrap"><label>Caption size<select data-size><option>Medium</option><option>Large</option><option>Small</option></select></label>
          <label>Contrast<select data-contrast><option>High</option><option>Soft</option><option>Yellow</option></select></label></div>
        <label>Simulated voices<input type="range" min="0" max="1" value="1" step=".05" data-voices></label>
        <output data-note role="status"></output>
      </details>
      <details><summary>Connection rehearsal</summary>
        <p>Local host clock and a simulated viewer. Start a film first.</p>
        <div class="mx-line mx-wrap"><label>Latency<select data-lag><option value="0">0 ms</option><option value="180" selected>180 ms</option><option value="800">800 ms</option></select></label>
        <label>Packet loss<select data-loss><option value="0">0%</option><option value="20">20%</option><option value="50">50%</option></select></label></div>
        <div class="mx-line mx-wrap"><button data-sync>Join late</button><button data-link>Disconnect</button><button data-host>Drop host</button></div>
        <output data-drift></output>
      </details>`;
    options.appendChild(section);
    const q=s=>section.querySelector(s),note=q("[data-note]"),pip=q("[data-pip]"),next=q("[data-next]");
    const file=files.querySelector("input"),track=q("[data-track]"),cc=q("[data-cc]");
    const captions=document.createElement("div");
    captions.className="mx-captions";captions.hidden=true;panel.appendChild(captions);
    let sub=null,url="",enabled=false,index=0,auto=false,queue=[],sync=null,last=0,hold=false,retry=false,revision=0;
    const clear=()=>{
      if(sub){sub.track.oncuechange=null;sub.remove();URL.revokeObjectURL(url);sub=null;url="";}
      captions.hidden=true;captions.textContent="";enabled=false;cc.textContent="Captions off";
    };
    const draw=()=>{
      const cues=sub?.track.activeCues;
      captions.hidden=!enabled||!cues?.length;
      captions.textContent=captions.hidden?"":Array.from(cues,c=>c.text).join("\n");
    };
    q("[data-sub]").onclick=()=>track.click();
    track.onchange=()=>{
      const f=track.files[0];track.value="";
      if(!f)return;
      if(!canPlay()||!f.name.toLowerCase().endsWith(".vtt")||f.size>1048576){
        note.textContent="Load a film, then choose a .vtt file up to 1 MB.";return;
      }
      clear();
      const el=document.createElement("track");sub=el;el.kind="subtitles";
      el.onload=()=>{if(sub===el){enabled=true;cc.textContent="Hide captions";note.textContent=f.name;draw();}};
      el.onerror=()=>{if(sub===el){clear();note.textContent="Unable to read these captions.";}};
      el.src=url=URL.createObjectURL(new Blob([f],{type:"text/vtt"}));video.appendChild(el);
      el.track.mode="hidden";el.track.oncuechange=draw;
    };
    cc.onclick=()=>{
      if(!sub){track.click();return;}
      enabled=!enabled;cc.textContent=enabled?"Hide captions":"Show captions";draw();
    };
    q("[data-size]").onchange=e=>{captions.dataset.size=e.target.value;};
    q("[data-contrast]").onchange=e=>{captions.dataset.contrast=e.target.value;};
    q("[data-voices]").oninput=e=>audio.voiceLevel(+e.target.value);
    pip.disabled=!document.pictureInPictureEnabled||!video.requestPictureInPicture;
    if(pip.disabled)pip.textContent="Picture in picture unavailable";
    pip.onclick=async()=>{
      if(!canPlay()){note.textContent="Choose a film first.";return;}
      try{
        if(document.pictureInPictureElement===video)await document.exitPictureInPicture();
        else await video.requestPictureInPicture();
      }catch{note.textContent="Picture in picture is unavailable here.";}
    };
    listen(video,"enterpictureinpicture",()=>{pip.textContent="Return picture";});
    listen(video,"leavepictureinpicture",()=>{pip.textContent="Picture in picture";});

    const join=q("[data-sync]"),link=q("[data-link]"),host=q("[data-host]"),drift=q("[data-drift]");
    const lag=q("[data-lag]"),loss=q("[data-loss]");
    const interrupt=()=>{revision++;hold=retry=false;video.playbackRate=1;};
    const stop=()=>{
      interrupt();auto=false;sync=null;join.textContent="Join late";
      link.disabled=host.disabled=true;link.textContent="Disconnect";host.textContent="Drop host";drift.textContent="";
    };
    stop();
    const reset=()=>{stop();clear();};
    const command=(time,playing)=>{
      hold=false;
      if(sync&&sync.connected){video.playbackRate=1;sync.anchor(performance.now(),time,playing);}
    };
    const resume=()=>{
      if(retry)return;
      const ticket=revision;retry=true;
      video.play().catch(()=>{
        if(ticket!==revision||!video.paused)return;
        status.textContent="Press Play to resume.";stop();
      }).finally(()=>{if(ticket===revision)retry=false;});
    };
    join.onclick=()=>{
      if(sync){stop();return;}
      if(!canPlay()||video.paused){drift.textContent="Press Play before joining.";return;}
      sync=clock();command(video.currentTime,true);last=0;
      video.pause();video.currentTime=0;
      link.disabled=host.disabled=false;join.textContent="Stop sync";drift.textContent="Waiting for a snapshot…";
    };
    link.onclick=()=>{
      if(sync.online){sync.disconnect();interrupt();video.pause();link.textContent="Reconnect";drift.textContent="Viewer offline";}
      else {sync.join();link.textContent="Disconnect";drift.textContent="Rejoining…";}
    };
    host.onclick=()=>{
      if(sync.connected){sync.lose(performance.now());interrupt();video.pause();host.textContent="Take over";}
      else {sync.takeover(performance.now());host.textContent="Drop host";drift.textContent="Backup ready · Press Play";}
    };
    const update=()=>{
      if(!sync||!sync.online)return;
      const now=performance.now();
      if(now-last<150)return;
      last=now;sync.update(now,+lag.value,+loss.value);
      const target=sync.target(now);
      if(target===null||video.seeking||video.readyState<2)return;
      const delta=target-video.currentTime;
      drift.textContent=(sync.connected?sync.backup?"Backup":"Host":"Host offline")+" · "+Math.round(delta*1000)+" ms drift · "+sync.dropped+" lost";
      if(Math.abs(delta)>.32){
        video.playbackRate=1;video.currentTime=Math.min(video.duration,Math.max(0,target));
      }else video.playbackRate=sync.running&&Math.abs(delta)>.055?1+Math.sign(delta)*.035:1;
      if(sync.running&&video.paused&&target<video.duration)resume();
      if(!sync.running&&!video.paused){interrupt();video.pause();}
      if(target>=video.duration)stop();
    };
    listen(video,"waiting",()=>{hold=!video.paused;if(hold)status.textContent="Buffering…";});
    const recover=()=>{
      if(document.hidden)return;
      if(sync?.online)sync.join();
      else if(!sync&&hold&&!video.ended&&video.paused&&canPlay())resume();
      hold=false;
    };
    listen(document,"visibilitychange",()=>{
      if(document.hidden){hold=!video.paused;return;}
      recover();
    });
    listen(video,"canplay",()=>{if(hold)recover();});
    listen(video,"playing",()=>{hold=false;});
    const order=q("[data-order]");
    const list=()=>{
      order.replaceChildren();
      for(let i=0;i<queue.length;i++){
        const li=document.createElement("li"),button=document.createElement("button");
        button.textContent=queue[i].name;button.setAttribute("aria-pressed",String(i===index));
        button.onclick=()=>go(i,!video.paused);li.appendChild(button);order.appendChild(li);
      }
      next.disabled=index+1>=queue.length;
    };
    const go=(i,play)=>{
      index=i;const f=queue[i];load(f,f.name);auto=play;list();files.hidden=true;note.textContent="";
    };
    const advance=()=>{
      if(index+1>=queue.length)return false;
      go(index+1,true);return true;
    };
    file.multiple=true;next.disabled=true;
    q("[data-pick]").onclick=()=>file.click();
    next.onclick=()=>go(index+1,!video.paused);
    file.onchange=()=>{
      const batch=Array.from(file.files);file.value="";
      if(!batch.length)return;
      if(batch.length>12||batch.some(f=>!["video/mp4","video/webm"].includes(f.type))){
        note.textContent=status.textContent="Choose up to 12 MP4 or WebM films.";return;
      }
      queue=batch;choose.selectedIndex=-1;go(0,false);
    };
    return {update,advance,command,reset,resetClock:stop,clearList:()=>{queue=[];index=0;list();},
      get blocked(){return sync&&(!sync.online||!sync.connected);},
      ready:()=>{const play=auto;auto=false;return play;},
      dispose:()=>{
        reset();audio.voiceLevel(1);queue=[];
        if(document.pictureInPictureElement===video)document.exitPictureInPicture().catch(()=>{});
      }};
  };
  window.BL.maxisPlayback={create,clock};
})();
