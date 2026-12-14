// A five-stop glass organ for the Whale Gallery. A song is local to the
// listener and calls the same whale as the survey's preview.
(()=>{
  "use strict";
  const BL=window.BL,M=BL.models,pi=Math.PI;
  const brass="#d79e54",oak="#532634",ebony="#152733",ivory="#fff1c6",aqua="#65ffeb";
  const pack=g=>{g.castShadow=false;return BL.pokerMarble.staticMesh(g);};
  const box=(x,y,z,w,h,d,color,emissive=.52)=>M.box({w,h,d,color,emissive,offset:{x,y,z}});
  const bead=(x,y,z,r,color)=>M.moved(M.lathe({segments:8,profile:[[0,-r],[r,0],[0,r]],color,emissive:.94}),x,y,z);
  const consoleBody=lite=>{
    const p=[box(0,.45,0,2.99,.82,.97,oak),box(0,.52,-.47,2.87,.52,.067,ebony)];
    for(const [y,w,h,d,c] of [[.083,3.27,.16,1.23,ebony],[.19,3.18,.055,1.14,brass],
      [.817,3.17,.062,1.21,brass],[.91,3.23,.14,1.23,ebony],[1.09,2.77,.29,.59,oak]])
      p.push(box(0,y,0,w,h,d,c));
    for(let i=-4;i<=4;i++){
      const x=.307*i;
      p.push(box(x,.49,-.516,.045,.45,.035,brass),bead(x,.49,-.54,.064,i%2?brass:aqua));
    }
    // Paired banks of turned pipes flank a low sightline to the whale.
    for(const side of [-1,1]){
      const at=j=>[side*(.86+j*.155),1.67+.13*j+.044*j*j,.23];
      for(let j=0;j<5;j++){
        const [x,h,z]=at(j);
        p.push(M.moved(M.lathe({segments:lite?6:12,profile:[[.079,1],[.082,1.28],[.057,1.33],
          [.066,h-.16],[.097,h-.045],[.097,h],[.074,h],[.032,h-.25]],color:y=>y<1.33 || y>h-.16?"#ae6931":"#163849",emissive:.40}),x,0,z),
          box(x,1.51,z-.063,.081,.139,.024,ebony),bead(x,1.395,z-.081,.039,aqua));
        if(j)p.push(M.beam(...at(j-1),...at(j),.035,brass,.51));
      }
      p.push(box(1.52*side,1.25,-.23,.18,.64,.48,oak),box(1.52*side,1.55,-.23,.22,.074,.53,brass),
        bead(side*1.52,1.72,-.23,.15,ivory));
      for(let j=0;j<8;j++){
        const point=i=>[side*(.71+.095*i),1.16+.023*i*i,.049];
        p.push(M.beam(...point(j),...point(j+1),.063,brass,.55));
      }
    }
    for(let j=-2;j<=2;j++){
      p.push(box(j*.391,1,-.449,.354,.079,.326,ivory,.84),
        box(j*.391,1.28,.062,.041,.159,.123,brass));
      if(j<2)p.push(box(j*.391+.196,1.057,-.372,.103,.089,.197,ebony));
    }
    return pack(M.merge(...p));
  };
  // A scallop shell woven into the carpet marks the playing side.
  const musicRug=()=>{
    const {g,pane,ring,radial,gem}=BL.pokerGalleryArt.panel();
    ring(0,0,2.84,2.84,.015,"#112133",.43);
    for(const r of [2.78,2.43,1.96])ring(0,0,r,.045,.019,brass,.58);
    for(let i=0;i<32;i++){
      const a=pi*i/16;
      gem(...radial(0,0,2.605,2.605,a),.077,.077,.022,i%4?brass:aqua,.69);
    }
    for(let j=-7;j<=7;j++){
      const a=pi/2+j*.19,r=1.89-.012*j*j;
      const pt=(angle,d)=>radial(0,0,d,d,angle);
      const l=pt(a-.087,r-.15),b=pt(a,r),h=pt(a+.087,r-.15);
      pane(.024,j%2?"#296069":"#328387",.51,[0,0],l,b,h);
      pane(.028,brass,.61,l,b,h);
    }
    ring(0,0,.44,.44,.031,brass,.58);
    ring(0,0,.34,.34,.035,oak,.55);
    return pack(M.turnedX(g,-pi/2));
  };
  // Buttoned backs, gold piping and round cocktail trays stay within the
  // shared seats' walk boxes, with nothing on a sitter's hip or eye line.
  const upholstery=()=>{
    const p=[box(.469,.89,0,.169,.19,3.68,oak),box(.47,1,0,.18,.042,3.71,brass)];
    for(let j=-7;j<=7;j++){
      const z=j*.233;
      p.push(box(.35,.73,z,.16,.5,.227,j%2?"#802b48":"#a43950"),
        bead(.255,.781,z,.032,brass),bead(.564,.89,z,.03,brass));
    }
    for(const k of [-1,1])p.push(box(.16,.612,1.86*k,.66,.059,.135,brass),bead(.49,.996,1.87*k,.093,ivory));
    return pack(M.merge(...p));
  };
  const tray=()=>{
    const p=[M.moved(M.torus(.32,.017,brass,.8,24,5),0,.411,0)];
    for(const k of [-1,1]){
      const x=.157*k;
      p.push(M.moved(M.lathe({segments:10,profile:[[0,.39],[.09,.392],[.017,.417],[.016,.555],[.112,.68],[0,.68]],
        color:h=>h<.65?brass:k>0?"#f27147":"#3ecfbb",emissive:.76}),x,0,.119*k),
        bead(x+.088,.709,.119*k,.05,k>0?"#ffcf65":"#ff6375"));
    }
    return pack(M.merge(...p));
  };
  const buildSteps=function* (add,lite,slice,places,furniture,ocean){
    const cabinet=consoleBody(lite),rug=musicRug(),lamp=pack(bead(0,0,0,.091,aqua));
    const pillows=upholstery(),drinks=tray();
    for(const f of furniture)if(f.z>32 && f.kind!=="armchair")
      add(f.kind==="sofa"?pillows:drinks,f.x,f.y,f.z,f.yaw);
    yield* BL.buildTasks.pause(slice);
    const lights=[];
    for(const place of places){
      const {x,y,z}=place;
      add(rug,x,y,z-1);add(cabinet,x,y,z);
      const bank=[];
      for(let i=-2;i<=2;i++)bank.push(add(lamp,x+i*.391,y+1.39,z+.062));
      lights.push(bank);
    }
    const panel=document.getElementById("den-organ"),find=s=>panel.querySelector(s);
    const keys=panel.querySelectorAll("[data-pipe]"),marks=panel.querySelectorAll("li");
    const note=find("output"),listen=find("[data-listen]"),closeButton=find("[data-stop-organ]");
    const songs=[[1,3,5,4,2,1],[5,3,2,4,3,1]],tones=[261.63,293.66,329.63,392,440];
    let pilot=null,active=-1,step=0,demo=-1,time=0,lit=0,remaining=0;
    let context=null,channel=null;
    const voices=[];
    const ring=id=>{
      // Follow the casino mixer. Visual cues still work before the browser
      // has counted a gesture, including a demo started via the scene API.
      if(BL.sound.muted || typeof AudioContext==="undefined" ||
        navigator.userActivation && !navigator.userActivation.hasBeenActive)return;
      if(!context){
        context=new AudioContext();
        channel=BL.sound.channel("music");
        for(const hz of tones){
          const volume=context.createGain();
          volume.gain.value=0;volume.connect(channel.node(context));
          for(const n of [1,2.004]){
            const pipe=context.createOscillator(),level=context.createGain();
            pipe.frequency.value=hz*n;level.gain.value=n===1?.12:.031;
            pipe.connect(level);level.connect(volume);pipe.start();
          }
          voices.push(volume.gain);
        }
      }
      if(context.state==="suspended")context.resume().catch(()=>{});
      const v=voices[id-1],now=context.currentTime;
      v.cancelScheduledValues(now);v.setTargetAtTime(1,now,.017);v.setTargetAtTime(0,now+.139,.137);
    };
    const near=(x,y,z)=>{
      for(let i=0;i<places.length;i++){
        const spot=places[i];
        if(Math.abs(y-spot.y)<.38 && Math.abs(x-spot.x)<1.86 && z<spot.z && z>=spot.z-2.63)return i;
      }
      return -1;
    };
    const shine=id=>{
      lit=id;remaining=.32;
      for(let i=0;i<5;i++){
        keys[i].classList.toggle("sounding",i+1===id);
        lights[active][i].glow=i+1===id?2.45:1;
      }
    };
    const show=()=>{
      const song=songs[active];
      for(let i=0;i<song.length;i++){
        marks[i].textContent=song[i];
        marks[i].classList.toggle("played",i<step);
        marks[i].classList.toggle("next",i===(demo<0?step:demo));
      }
      for(let j=0;j<5;j++)keys[j].classList.toggle("next",demo<0 && song[step]===j+1);
      listen.textContent=demo<0?"Listen":"Stop";
    };
    const prompt=()=>{note.textContent="Follow the six notes to call a whale.";};
    const play=id=>{
      if(demo>=0){demo=-1;prompt();}
      ring(id);shine(id);
      const song=songs[active];
      if(step<song.length){
        if(song[step]===id){
          step++;
          if(step===song.length){
            ocean.summon(BL.net.serverNow()/1000);
            note.textContent="Whale approaching! Look through the glass.";
            closeButton.textContent="Watch whale";
          }else note.textContent="Next note · "+song[step];
        }else note.textContent="Try "+song[step]+" again. Keep going!";
      }
      show();
    };
    const click=e=>{
      const button=e.target.closest("button");
      if(!button)return;
      if(button.dataset.pipe)play(+button.dataset.pipe);
      else if(button===listen){
        step=0;closeButton.textContent="Back to lounge";
        if(demo>=0){demo=-1;shine(0);prompt();}
        else{
          demo=0;time=0;note.textContent="Listen, then play the lit keys.";
          ring(songs[active][0]);shine(songs[active][0]);
        }
        show();
      }else panel.close();
    };
    const key=e=>{
      e.stopPropagation();
      if(e.key==="Escape"){e.preventDefault();panel.close();}
      else if(!e.altKey && !e.ctrlKey && !e.metaKey && /^[1-5]$/.test(e.key)){
        e.preventDefault();if(!e.repeat)play(+e.key);
      }
    };
    const release=()=>{
      if(panel.open)return;
      panel.removeEventListener("click",click);panel.removeEventListener("keydown",key);panel.removeEventListener("close",release);
      if(active>=0)shine(0);
      if(context)for(const v of voices){v.cancelScheduledValues(context.currentTime);v.setTargetAtTime(0,context.currentTime,.02);}
      if(pilot)pilot.setMenuOpen(false,false);
      pilot=null;active=demo=-1;
    };
    const use=(p,x,y,z)=>{
      const i=near(x,y,z);
      if(i<0)return false;
      if(panel.open)return true;
      if(active>=0)release();
      active=i;pilot=p;step=0;demo=-1;
      pilot.controls.reset();pilot.setMenuOpen(true,false);
      panel.addEventListener("click",click);panel.addEventListener("keydown",key);panel.addEventListener("close",release);
      closeButton.textContent="Back to lounge";prompt();show();panel.showModal();return true;
    };
    const update=dt=>{
      if(!panel.open)return;
      if(lit && (remaining-=dt)<=0)shine(0);
      if(demo<0 || (time+=dt)<.54)return;
      time=0;
      const id=songs[active][++demo];
      if(id){ring(id);shine(id);}
      else{demo=-1;prompt();}
      show();
    };
    const close=()=>{if(panel.open)panel.close();};
    const dispose=()=>{
      close();release();
      if(context){channel.release();context.close().catch(()=>{});}
    };
    return {near,use,update,close,dispose,get open(){return panel.open;}};
  };
  BL.pokerTideOrgan=Object.freeze({buildSteps});
})();
