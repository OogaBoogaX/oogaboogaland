// Ember Den railway service. Only the punched ticket lives beyond the visit.
(() => {
  "use strict";
  const BL=window.BL, L=BL.pokerLedger, R=BL.pokerRailway, E=BL.pokerExhibits, D=BL.pokerDispatch, F=BL.pokerFixes.fixes, {edge,cab,cars,engines,pitch,tailZ,shift}=R;
  const chapters=BL.pokerCarriages.chapters,key="obl.den.sovereign.1";
  const numbers=cars.map((_,i)=>i?String(i):"C");
  const locations=cars.map((name,i)=>i?i+" / 12  ·  "+name:"Engine cab");
  // Where a hand reaches the red brake in the cab and the cord in car 12. The room already sends
  // every body’s place, so standing exactly there is how the others see and hear the pull.
  const cordPages=["cord","run","result"];
  const markX=cab+.36,brakeAt=-1.92,cordAt=tailZ-1.2,RUN=20;
  const labels=["All aboard","Nothing stops this train","Proof of work","Running hot","Six confirmations",
    "The accountant","Time traveller","Genesis passenger","Hard cap","Balanced books","6102","Block clock","Night service","Chief engineer","Night supper","The last sat"];
  const stories=[
    "Everybody grabs the red handle first. Pull it, then walk back through the cars and see what the engine is hauling.",
    "In fiscal "+L.year+" the U.S. collected $"+Math.round(L.receipts).toLocaleString("en-US")+" billion and spent $"+Math.round(L.outlays).toLocaleString("en-US")+" billion. That year’s gap of nearly $2 trillion was the deficit. Debt is what remains owed over time.",
    "An old fixed-rate Treasury note keeps its coupon. Only the debt refinanced at higher yields gets more expensive in this model.",
    "Payroll taxes help fund Social Security. With fewer workers per beneficiary, current income can fall short.",
    "Medicare helps pay for care. Alden sees high U.S. costs per patient as a persistent budget pressure.",
    "Alden links overseas military commitments to U.S. borrowing. A Navy order today can require payments over several budgets. Taxes or cuts elsewhere could offset them.",
    "The Fed sets monetary policy. Treasury borrows at market yields. The Fed does not automatically buy the deficit.",
    "Treasury sells bills at auction. The fewer lenders turn up, the less it gets for the same promise to pay.",
    "Alden argues that U.S. tax receipts depend partly on asset markets. Fewer profitable stock sales can hurt revenue even with steady wages.",
    "Alden argues that political divisions make a lasting U.S. budget deal difficult. The programs someone wants to cut often have defenders in Congress.",
    "A $100 note stays a $100 note while the menu moves. Set how fast prices rise and see how much supper it still buys.",
    "Congress can vote to borrow more. Nobody on this train can move this throttle. Try it, then follow the supply rules into car 12.",
    "If prices outpace interest, a U.S. saver loses buying power. Alden sees bitcoin as a long-term alternative because its supply is limited and holders can send it directly. Its dollar price can still fall."
  ];
  const lessons=[
    ["Change the fingerprint","Change the nonce in Bitcoin’s first block header. The lamps show the last 12 bits of its fingerprint, the hash."],
    ["Find a valid proof","Find a hash at or below the Genesis target. We show the first digits and check all 64."],
    ["Keep the pace","Bitcoin aims for ten minutes per block on average. Change mining power for 2,016 blocks. How does the next target respond?"],
    ["Who creates new bitcoin?","The subsidy is the most new bitcoin a miner can claim in a block. Cross block 840,000 to see what happens every 210,000 blocks."],
    ["Check a miner’s claim","Both proofs are valid. The limit is 3.125 new BTC plus 0.1 BTC in fees. Which payout must a node reject?"]
  ];
  const history=[
    "Western mines supply gold. New output takes labor, capital and energy.",
    "The U.S. suspends dollar redemption in gold for foreign official holders.",
    "The U.S. Treasury sells securities to fund deficits and refinance maturing debt.",
    "Bitcoin begins a supply schedule independent of U.S. fiscal policy.",
    "Under current Bitcoin rules the subsidy ends. Senders can still pay fees."
  ];
  const ticket=()=>{
    const t={first:0,rides:0,brakes:0,shifts:0,last:0,run:0,badges:0,seals:0,fix:0,best:0,halvings:0,hash:"",wear:0,supper:0,end:0,clips:Array(12).fill(0),witnesses:[]};
    try{
      const v=JSON.parse(localStorage.getItem(key));
      if(v)for(const k in t){
        if(k==="witnesses"){
          if(Array.isArray(v[k]))for(const a of v[k].slice(-6)){
            if(a && Number.isSafeInteger(a.height) && a.height>0 && a.height<=t.last &&
              Number.isSafeInteger(a.at) && a.at>0 && a.at<8640000000000000 &&
              typeof a.hash==="string" && /^(?:[a-f0-9]{64})?$/i.test(a.hash))
              t.witnesses.push({height:a.height,at:a.at,hash:a.hash});
          }
        }else if(k==="clips")t.clips=D.unclip(v.clips);
        else if(k==="hash"){if(typeof v.hash==="string" && /^[0-9a-f]{64}$/i.test(v.hash))t.hash=v.hash;}
        else if(Number.isSafeInteger(v[k]) && v[k]>=0 && v[k]<1e9)t[k]=v[k];
      }
    }catch{ /* A private visit still gets a ticket. */ }
    if(t.supper>8)t.supper=0;
    if(t.end>3)t.end=0;
    if(t.fix>D.stamps.length)t.fix=0;
    t.seals&=E.sealMask;
    return t;
  };
  const save=t=>{try{localStorage.setItem(key,JSON.stringify(t));}catch{ /* Session only. */ }};
  const create=(parent,vapour,lite,avatar,pilot,people,hud,audio,actors,interior=parent,renderer)=>{
    const t=ticket(),body=avatar.root.position;
    // Everything here is written in the railway's own frame. `p` is the player's place in it; what goes out to the room,
    // its sounds, seats, lamps and camera, is turned back into the world's.
    const p={get x(){return body.x;},set x(v){body.x=v;},get y(){return body.y;},set y(v){body.y=v;},
      get z(){return body.z-shift(body.x);},set z(v){body.z=v+shift(body.x);}};
    const rail=(kind,x,z,pitch)=>audio.rail(kind,x,z+shift(x),pitch);
    const turnToward=(x,y,z)=>pilot.turnToward(x,y,z+shift(x));
    const recentre=(camera,by)=>{camera.position.z+=by;camera.target.z+=by;};
    // Inspect poses at room cadence, not the (potentially much faster) frame rate.
    let scenic=false,speaker=null,nextPedal=0,preview=-1,tour=-1,rehearsal=false,still=false,axle=0;
    const dialog=document.createElement("dialog");
    dialog.className="poker-leave rail-ticket";document.getElementById("poker").append(dialog);
    let valley=null,coach=null,aboard=false,transfer=-1,elapsed=0,chapter=-1,seen=0,loops=0,car=0;
    let blockHash="",showAt=-Infinity,seed=0,shown=0,tip=-1,litStars=0,sweeping=false,printed=0,phase=-1,shiftRound=0;
    let brakeView=false,braking=-Infinity,remoteHeld=0,lastFront=-1,whistleAt=-Infinity,guiding=false,directionsUntil=-Infinity;
    let markHeld=false,markZ=0,releaseAt=0,ownPull=false;
    // This ride: the brake has been tried, the short route is on, and how far the ten years have run.
    let pulled=false,short=false,returnToClock=false,running=-1,runBeat=-1,tally=null;
    const debts=new Float64Array(10);
    // The thing to try in the waiting room that fills the view, when its lever was pulled, and what follows.
    let piece=-1,pulledAt=-1,stage=-1,pouring=null;
    // Seconds into the timetable's count, or -1 before a visitor walks in.
    const rollEnd=(D.flaps.length-1)*1.7+6;
    let roll=-1,flap=-1;
    let brakeBeat=-1,sceneClock=0,rideDistance=0,score=0,previous=0;
    const badges=[],gear=[
      ()=>R.mesh(R.drum(0,.38,0,.24,.095,R.blue),R.box(0,.38,.12,.45,.04,.37,R.gold)),
      ()=>R.mesh(R.drum(0,.38,0,.24,.13,R.gold),R.box(0,.45,.24,.1,.1,.11,R.cream,1)),
      ()=>R.mesh(R.ring(-.1,.18,.205,.075,.018,R.copper),R.ring(.1,.18,.205,.075,.018,R.copper)),
      ()=>R.mesh(R.ring(.14,.14,.18,.067,.016,R.gold),R.box(.14,.23,.18,.019,.12,.025,R.gold)),
      ()=>R.mesh(R.box(0,.19,0,.52,.37,.31,R.blue),R.box(0,.24,.17,.51,.037,.03,R.gold))];
    const wear=()=>{
      for(let i=0;i<gear.length;i++){
        if(!badges[i] && t.wear===i+1){
          const n=R.add(i<3?avatar.parts.head:avatar.parts.torso,gear[i]());
          n.scale.x=n.scale.y=n.scale.z=avatar.traits.height;badges[i]=n;
        }
        if(badges[i])badges[i].visible=t.wear===i+1;
      }
    };
    if(t.wear)wear();
    const award=i=>{
      if(!(t.badges&(1<<i))){t.badges|=1<<i;if(!dialog.open && i>1 && !brakeView && !scenic)hud.toast("Ticket punched · "+labels[i]);}
      save(t);
    };
    const write=(tag,title,root=dialog)=>{
      const el=document.createElement(tag);el.textContent=title;root.append(el);return el;
    };
    const button=(title,fn)=>{
      const el=write("button",title);el.type="button";el.addEventListener("click",fn);return el;
    };
    // A player standing beside a prop must not eclipse its inspection shot.
    let finale=false,portraitHidden=false,keeperWasHere=false,deskWasOpen=false,bay=-1;
    const clockSign=()=>{if(t.seals===E.sealMask)coach.reveal();else coach.echo("12  ·  BITCOIN","210 000 BLOCKS PER ERA");};
    // Leaving the ten years, or their result, hands the sign over the clock back.
    const endYears=()=>{
      if(dialog.open && (dialog.dataset.page==="run" || dialog.dataset.page==="result"))clockSign();
      running=-1;
    };
    const leaveBay=()=>{
      if(bay>=0)valley?.station.reading(bay);
      bay=-1;
      if(piece>=0){
        const w=valley.station.waiting;
        w.load(-1);w.heap(0);w.play(-1,-1,0);w.sign("$1 MILLION","EVERY SECOND");piece=pulledAt=-1;
      }
    };
    const restoreBody=()=>{if(portraitHidden){avatar.root.visible=true;portraitHidden=false;}};
    const close=()=>{
      if(!dialog.open)return;
      if(dialog.dataset.page==="portrait" && speaker===12 && finale){
        coach.genesis.visible=deskWasOpen;coach.keeper.visible=keeperWasHere;finale=false;
      }
      if(dialog.dataset.page==="halving"){
        clockSign();
        coach.regulator.set(-1);coach.genesis.visible=deskWasOpen;coach.keeper.visible=keeperWasHere;
      }
      endYears();
      leaveBay();restoreBody();speaker=null;dialog.close();pilot.controls.reset();pilot.setActive(true);
    };
    const start=(name,title)=>{
      if(brakeView || guiding)caption.hidden=true;
      guiding=false;directionsUntil=-Infinity;
      brakeView=false;endYears();leaveBay();restoreBody();
      const closeup=["machine","engine","portrait","case","halving","desk","cord","run","result","drop","toy"].includes(name);
      if(avatar.root.visible && closeup){avatar.root.visible=false;portraitHidden=true;}
      speaker=null;
      dialog.classList.toggle("rail-closeup",closeup);
      dialog.dataset.page=name;dialog.replaceChildren();dialog.setAttribute("aria-label",title);
      const header=write("header","");header.className="poker-rules-head";
      const titleBlock=write("div","",header);
      write("small","THE SOVEREIGN    /    STATION 21",titleBlock);
      const heading=write("h3",title,titleBlock);heading.tabIndex=-1;
      const dismiss=button("×",close);dismiss.className="rail-dismiss";dismiss.setAttribute("aria-label","Close");
      header.append(dismiss);
      if(!dialog.open){hud.foldPanels();pilot.controls.reset();pilot.setActive(false);dialog.showModal();}
    };
    const done=()=>{
      const first=dialog.querySelector("button:not(.rail-dismiss,.rail-leave)");
      if(first && !first.className && !["run","halving","shift","case","machine","engine","ledger","edition","morning","drop","toy","arrival","fix"].includes(dialog.dataset.page))first.className="poker-primary";
      dialog.scrollTop=0;
      dialog.querySelector("h3").focus({preventScroll:true});
    };
    dialog.addEventListener("cancel",e=>{e.preventDefault();close();});
    dialog.addEventListener("keydown",e=>e.stopPropagation());
    const position=(x,z,y=0)=>{
      markHeld=false;
      p.x=x;p.z=z;p.y=avatar.baseY+y;avatar.hop=avatar.hopV=0;
    };
    // Stand on a handle's mark just long enough for the others to see it, off the middle line everybody walks.
    const hold=(z,seconds)=>{position(markX,z);markHeld=true;markZ=z;releaseAt=sceneClock+seconds;BL.net.poseNow();};
    const land=(x,z)=>{
      close();if(avatar.camp.seat)people.standPlayer(avatar);
      if(scenic || brakeView){brakeView=scenic=false;caption.hidden=true;restoreBody();}
      exit.hidden=true;
      aboard=false;car=0;transfer=-1;dialog.classList.remove("rail-transit");position(edge+x,z);pilot.setActive(true);pilot.controls.reset();
      pilot.resetCamera();turnToward(edge+4,1.2,4);
      if(coach)coach.root.visible=false;
      if(valley){
        valley.station.move();valley.station.gate.position.y=0;
      }
    };
    const {dock}=R,path=[];
    let length=0,walkTime=0,wait=0,pace=0,startYaw=0,pivot=0,followYaw=0,door=0,skip=false,tumble=-1;
    const ease=u=>{
      u=BL.math.clamp(u,0,1);
      return u*u*(3-2*u);
    };
    // Round the corners inside the platform, not across the railings or
    // the ticket counter. Tabulate distance once so gait follows foot travel.
    const approachRoute=()=>{
      const x=p.x-edge,z=p.z,points=[[x,z]];
      if(x>=27)points.push([32,z],[32,4],[14,4]);
      else if(x<2.75)points.push([3,4]);
      if(x<2.75 || x>=27)points.push([dock.x,4]);
      else if(z>7){
        if(z>19)points.push([8,Math.max(20,z-4)]);
        else if(z>11)points.push([8,12]);
        points.push([9.5,6],[dock.x,2]);
      }
      else if(x<10)points.push([dock.x,Math.max(-4.1,z-3)]);
      if(z> -5 || x<10 || x>=27)points.push([dock.x,-5]);
      else if(Math.abs(x-dock.x)>.88)points.push([dock.x,-5.1]);
      points.push([dock.x,dock.z]);
      length=0;path.length=0;
      const append=(x,z)=>{
        const prev=path[path.length-1];
        if(prev){
          const d=Math.hypot(x-prev.x,z-prev.z);
          if(d<.0001)return;
          length+=d;
        }
        path.push({x,z,length});
      };
      append(x,z);
      for(let i=1;i<points.length-1;i++){
        const [a,b]=points[i],[l,m]=points[i-1],[r,n]=points[i+1];
        const before=Math.hypot(l-a,m-b),after=Math.hypot(r-a,n-b),bend=Math.min(1.8,before*.48,after*.48);
        if(!bend)continue;
        for(let k=0;k<=8;k++){
          const u=k/8,v=bend*(1-u)**2/before,w=bend*u*u/after;
          append(a+(l-a)*v+(r-a)*w,b+(m-b)*v+(n-b)*w);
        }
      }
      append(dock.x,dock.z);
      pace=Math.min(3.52,1.9+length*.085);
      // Turn on planted feet before taking the first step, including
      // arrivals facing away from the arch or squeezed against the counter.
      startYaw=avatar.root.rotation.y;
      const first=path[1],delta=(first?Math.atan2(first.x-x,first.z-z):Math.PI)-startYaw;
      pivot=Math.atan2(Math.sin(delta),Math.cos(delta));
      followYaw=startYaw+pivot;
      wait=Math.max(Math.abs(pivot)*.19,.72*(1-ease((z+5.8)/2.2)));
      walkTime=wait+length/pace+Math.min(.36,length/pace);
    };
    const stride=(distance,yaw,dt)=>{
      avatar.root.rotation.y=yaw;
      if(distance>.0001){
        avatar.act.phase+=distance*5;
        BL.crew.poseGait(avatar,BL.crew.GAIT.walk,avatar.act.phase,BL.math.clamp(distance/dt*.4-.8,0,1));
        if(!avatar.parts.shinR)p.y+=.04*Math.abs(Math.sin(avatar.act.phase));
      }else BL.crew.poseGait(avatar,BL.crew.GAIT.stand);
    };
    const boarding=(v,dt)=>{
      const time=transfer-walkTime,u=ease((time-.68)/4.8),cross=ease((time-6.45)/1.86);
      door=ease((time-5.55)/.74);
      v.move(u,ease((time-.06)/.49),door,ease((time-5.67)/.67));
      const q=v.shuttle.position;
      // Open before the closest possible start at the newspaper. Keep the
      // entrance clear until both the visitor and the camera have passed.
      v.gate.position.y=-2.81*ease((time+Math.min(walkTime,3.1))/.69);
      if(transfer<wait || !length && time<0){
        stride(0,startYaw+pivot*(wait?ease(transfer/wait):1),dt);
      }else if(time<0){
        const ramp=Math.min(.36,length/pace),t=transfer-wait,d=pace*(t<ramp?t*t/(2*ramp):
          time> -ramp?length/pace-time*time/(2*ramp):t-ramp*.5);
        let i=1;
        while(i<path.length-1 && path[i].length<d)i++;
        const a=path[i-1],b=path[i],k=(d-a.length)/(b.length-a.length);
        const x=edge+a.x+(b.x-a.x)*k,z=a.z+(b.z-a.z)*k;
        // Face the actual displacement through each rounded bend. Filtering
        // the yaw independently leaves the feet skating across tight turns.
        const dx=x-p.x,dz=z-p.z,step=Math.hypot(dx,dz);
        position(x,z);
        const yaw=step>.00001?Math.atan2(dx,dz):Math.atan2(b.x-a.x,b.z-a.z);
        stride(step,yaw,dt);
        const delta=yaw-followYaw;
        followYaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-9*dt));
      }else{
        const walk=(dock.across-.86)*cross;
        position(edge+q.x+walk*Math.cos(dock.angle),q.z-walk*Math.sin(dock.angle),q.y);
        // Ride facing along the track until the shuttle has stopped.
        // Pivot to the cab as the bridge extends, then walk straight across.
        const turn=ease((time-5.48)/.84);
        stride((dock.across-.86)*(cross-ease((time-dt-6.45)/1.86)),
          Math.PI+v.shuttle.rotation.y-turn*Math.PI/2,dt);
      }
      if(time>=.55 && time-dt<.55 || time>=6.34 && time-dt<6.34)rail(2,p.x,p.z,0);
      if(time>=4.32 && time-dt<4.32)rail(1,p.x,p.z,0);
      if(Math.floor(u*6)>Math.floor(ease((time-dt-.68)/4.8)*6))rail(4,p.x,p.z,0);
    };
    const board=(clock=false)=>{
      // The scripted gait owns the whole pose. Release the pilot's lean,
      // shoulder twist and head look before the crew pauses normal steering.
      people.clearHeadLook(avatar);
      people.relocatePlayer({x:body.x,y:0,z:body.z},avatar.root.rotation.y);
      returnToClock=clock;approachRoute();door=0;skip=false;
      valley.station.allAboard();
      if(!clock)pulled=short=false;
      close();hud.foldPanels();dialog.classList.add("rail-transit");pilot.setActive(false);transfer=0;elapsed=0;chapter=-1;seen=0;loops=0;
      if(coach){
        coach.keeper.visible=coach.genesis.visible=false;
        clockSign();
      }
      rail(6,p.x,p.z,0);
    };
    const exit=button("Exit train",()=>exits());
    exit.className="rail-exit";exit.hidden=true;dialog.after(exit);
    const exits=()=>{
      start("exit","Get off the train");
      button("Return to Station 21",()=>land(10,4)).className="poker-primary";
      button("Exit at foundry",()=>land(30,4));
      const pass=write("div","");pass.className="rail-pass";
      write("small","STATION 21    /    COMPLIMENTARY",pass);
      write("strong","Rug Pull Express",pass);
      write("span","“Guaranteed returns!” says the conductor, gripping the gold cords of the red carpet.",pass);
      button("Take the Rug Pull Express",()=>{
        land(10,4);
        if(still){hud.toast("Rug pulled! The only guaranteed return was to Station 21.");return;}
        tumble=0;skip=false;pilot.setActive(false);dialog.classList.add("rail-transit");
      });
      write("p","Your chips and ticket progress stay with you.");
      done();
    };
    const impact=2.48,recover=impact+2.05;
    const arrival=(v,dt,calm)=>{
      tumble+=dt;
      const root=avatar.root,parts=avatar.parts;
      if(skip || calm || tumble>=recover+1.22){
        tumble=-1;v.runner.stage.visible=false;
        root.rotation.x=root.rotation.z=0;root.rotation.y=-Math.PI/2;
        BL.crew.poseGait(avatar,BL.crew.GAIT.stand);
        land(10.9,4);
        if(!skip)hud.toast("Rug pulled! The only guaranteed return was to Station 21.");
        return;
      }
      const pull=ease((tumble-1.06)/.41),trip=tumble-1.26,down=tumble-impact;
      v.runner.play(tumble,pull);
      root.rotation.y=0;
      if(trip<0){
        const z=-4.06+1.85*ease(tumble/1.53);
        position(edge+10.9-.19*pull,z,.047);
        BL.crew.poseGait(avatar,BL.crew.GAIT.walk,(z+4.06)*5,.85);
      }else{
        // Two off-balance steps before the toes catch.
        // Tip around the planted foot, then lift a heel on the rebound.
        const run=BL.math.clamp(trip/.78,0,1),beat=run*Math.PI*2;
        const fall=BL.math.clamp((trip-.78)/.44,0,1),rise=ease((tumble-recover-.22)/.72);
        const reach=ease(trip/.22)*(1-ease((tumble-recover)/.49));
        const rebound=down<0?0:Math.sin(Math.min(Math.PI,down*13))*Math.exp(-5*down);
        const tilt=(.39*run+.12*Math.sin(beat*1.5)+(Math.PI/2-.39)*fall*fall-.18*rebound)*(1-rise);
        const flat=Math.sin(tilt),swing=Math.sin(beat)*(1-fall);
        root.rotation.x=tilt;
        root.rotation.z=.28*Math.sin(beat+.78)*ease(trip/.09)*(1-fall);
        root.rotation.y=-Math.PI/2*ease((tumble-recover-.94)/.28);
        position(edge+10.9-.1*(1-run)-.14*swing,-2.36+1.77*run+.64*fall+.33*rise,
          .047*(1-run)+.08*Math.abs(swing)+.15*rebound-(avatar.baseY-.24)*flat*flat);
        BL.crew.poseGait(avatar,BL.crew.GAIT.stand);
        parts.armR.rotation.x=-.2-reach*(2.49+.88*swing)-flat*(1-reach)*1.27;
        parts.armL.rotation.x=-.2-reach*(2.54-.97*swing)-flat*(1-reach)*1.27;
        parts.armR.rotation.z+=reach*(.48+.31*swing);
        parts.armL.rotation.z-=reach*(.46-.34*swing);
        parts.legR.rotation.x=.72*swing+flat*(.32+.59*rebound);
        parts.legL.rotation.x=-.72*swing+.08*flat;
      }
      if(tumble>=1.06 && tumble-dt<1.06)rail(1,p.x,p.z,0);
      if(down>=0 && down<dt)rail(2,p.x,p.z,0);
      if(tumble>=recover && tumble-dt<recover)rail(6,p.x,p.z,0);
    };
    const plural=(n,word)=>n+" "+word+(n===1?"":"s");
    const endings=["","Still rolling","Held","Stopped"];
    // The eleven punches. The visitor's own fix is ringed.
    const punches=pass=>{
      const holes=write("div","",pass),own=t.fix?D.stamps[t.fix-1][1]:0;holes.className="rail-punches";
      holes.setAttribute("role","img");
      holes.setAttribute("aria-label",sealCount()+" of 11 coach punches"+(own?". Your fix is tested in car "+own:""));
      for(let i=0;i<11;i++){
        const punch=write("b",String(i+1),holes);
        if(t.seals&(1<<i))punch.className="filled";
        if(i+1===own)punch.classList.add("mine");
      }
    };
    const register=()=>{
      start("ticket","Passenger "+(t.first?"№ "+t.first:"ticket"));
      const pass=write("div","");pass.className="rail-pass";
      write("small","EMBER DEN RAILWAY     /     ADMIT ONE",pass);
      write("strong","Station 21   ·   The Sovereign",pass);
      write("span","Cab  ›  Cars 1 to 11  ›  The cord in car 12",pass);
      write("span",plural(t.rides,"journey")+"   /   "+plural(t.brakes,"brake pull")+"   /   "+plural(t.shifts,"shift"),pass);
      if(t.fix)write("span","My fix   ·   "+D.stamps[t.fix-1][0],pass);
      if(t.end)write("span","Last pull of the cord   ·   "+endings[t.end],pass);
      punches(pass);
      if(t.shifts)write("p",(previous?"Last shift "+(previous/100).toFixed(2)+" · ":"")+"Best "+(t.best/100).toFixed(2)+" points"+(t.best>=6500?" · Chief engineer earned":" · Earn Chief engineer at 65."));
      if(t.supper)write("p","Night supper · "+route[t.supper]);
      if(t.halvings)write("p","Halvings witnessed "+t.halvings);
      if(t.last)write("p","Witnessed #"+t.last+"  ·  "+t.run+" consecutive"+(t.witnesses.length?"":"\n"+(t.hash||"Hash pending")));
      if(t.witnesses.length){
        const book=fold("Last six sightings");
        for(let j=t.witnesses.length-1;j>=0;j--){
          const a=t.witnesses[j],stamp=write("div","",book);stamp.className="rail-pass";
          write("small",new Date(a.at).toISOString().slice(0,19).replace("T"," ")+" UTC",stamp);
          write("strong","Block "+a.height,stamp);
          write("span",a.hash?"…"+a.hash.slice(-18):"Hash pending",stamp);
        }
      }
      const stamps=write("div","");stamps.className="rail-stamps";
      labels.forEach((name,i)=>{
        const punched=t.badges&(1<<i);
        write("span",(punched?"◆ ":"◇ ")+name,stamps).className=punched?"punched":"empty";
      });
      if(aboard)button("Night ledger · "+sealCount()+"/11",ledger);
      if(t.badges&1)write("p","Wear on this visit to the Den");
      ["Conductor cap","Mining helmet","Goggles","Pocket watch","Dress blues"].forEach((name,i)=>{
        if(t.badges&(1<<[0,2,5,6,8][i]))button(t.wear===i+1?"Remove "+name:name,()=>{t.wear=t.wear===i+1?0:i+1;wear();save(t);register();});
      });
      done();
    };
    const slide=(title,values,i,min,max,step,update)=>{
      const line=write("label",""),name=write("span",title,line),el=write("input","",line);
      el.type="range";el.min=min;el.max=max;el.step=step;el.value=values[i];el.setAttribute("aria-label",title);
      const change=()=>{values[i]=+el.value;name.textContent=title+" "+values[i];update();};
      el.addEventListener("input",change);return change;
    };
    const mine=()=>{
      start("shift","Shift "+(shiftRound+1)+" / 5 · "+D.weather[shiftRound]);
      write("p","Training · Run 3 or more rigs at a profit. Each rig and cooling unit uses 1 power. Each cooler supports 3 rigs."+
        (shiftRound===1?" Heat takes two slots.":shiftRound===4?" Power costs 55% more.":""));
      const rack=write("div","");rack.className="rail-rigs";
      const cells=Array.from({length:9},()=>write("b","",rack));
      const v=[7,2,5,1,0],out=write("output",""),update=()=>{
        const f=D.shift(shiftRound,v,0);
        for(let k=0;k<cells.length;k++)cells[k].className=k<f.active?"running":k<v[2]?"idle":"";
        const limit=f.active===v[2]?"all running":v[0]-v[1]<v[2]?"add power":"add cooling";
        out.textContent=f.active+"/"+v[2]+" rigs · "+limit+" · Difficulty ×"+f.difficulty+
          "\nSubsidy "+f.subsidy+" BTC   /   Margin "+f.net.toFixed(2)+" pts";
      };
      slide("Power",v,0,1,12,1,update)();slide("Cooling",v,1,0,5,1,update)();slide("Rigs",v,2,1,9,1,update)();
      button("Pool · 2% fee",e=>{v[3]^=1;e.target.textContent=v[3]?"Pool · 2% fee":"Solo · expected value";update();});
      const valid=shiftRound%2===0;
      write("p","Node check · Candidate claims subsidy plus "+(valid?"0.5":"0.6")+" BTC. Fees total 0.5. Other checks passed.");
      const hint=write("p","Score "+(score/100).toFixed(2)+" / 65 · Each staffed plate adds 0.5 points.");
      const submit=accept=>{
        v[4]=accept===valid?1:0;
        const mask=D.staff(actors(),false);
        let helpers=0;for(let j=0;j<5;j++)if(mask&(1<<j))helpers++;
        const f=D.shift(shiftRound,v,helpers);
        if(!f.ok){hint.textContent=!v[4]?"Check the maximum reward again.":f.active<3?"Too few powered and cooled rigs.":"Power costs more than your production. Trim waste.";return;}
        score+=Math.round(f.net*100);valve(3,shiftRound,shiftRound);
        if(++shiftRound===5){
          previous=score;t.best=Math.max(t.best,score);score=shiftRound=0;t.shifts++;
          award(2);if(t.best>=6500)award(13);
          register();return;
        }
        mine();
      };
      button("Accept",()=>submit(true));button("Reject",()=>submit(false));done();
      v[4]=1;update();
    };
    // A rehearsal drives only local visuals and sound. The block callback is
    // the sole writer of the live register, hashes and witnessed-block stamps.
    const caption=document.createElement("output");
    caption.className="rail-caption";caption.hidden=true;dialog.after(caption);BL.shown.watch("caption",caption);
    const endView=()=>{dialog.classList.remove("rail-transit");tour=preview=-1;rehearsal=false;caption.hidden=true;};
    const report=beat=>{
      const line=beat===0?"A miner proposes a block.":beat<=5?"Nodes check proof of work and every transaction.":
        beat===6?"The block links to its parent by hash.":beat===7?"The golden wave celebrates a new block.":beat===8?"The new block carries a fingerprint of its own.":
        "Miners build on the tip of the valid chain with the most work.";
      caption.textContent=(rehearsal?"Rehearsal":"Block "+shown)+"   ·   "+line;
    };
    const ceremony=()=>{
      const age=sceneClock-showAt;
      close();hud.foldPanels();rehearsal=age<0 || age>=30;
      tour=rehearsal?0:age;
      report(rehearsal?0:phase);
      caption.hidden=false;
    };
    const tourButton=()=>button(sceneClock>=showAt && sceneClock<showAt+30?"Follow live block":"Rehearse block ceremony",ceremony);
    // Each bay can be operated independently, or visited in order. Only
    // the local demonstration panel changes. The chain register stays live.
    const experiment=i=>{
      if(!valley)return;
      start("engine",lessons[i][0]);bay=i;
      chapterTitle(4,"FOUNDRY "+(i+1)+"/5");
      write("p",lessons[i][1]);
      const nonces=[2083236891,2083236892,2083236893];
      const payouts=[322500000,322600000];
      const labels=i<2?nonces.map(String):i===2?["Double","Same","Half"]:
        i===3?["839,999","840,000","1,050,000"]:payouts.map(n=>n/1e8+" BTC");
      const strip=write("div","");strip.className="rail-dial";
      strip.setAttribute("role","group");
      const prompt=["Nonce","Nonce","Mining power · simplified model","Block height","Miner payout"][i];
      strip.setAttribute("aria-label",prompt);
      write("strong",prompt,strip);
      const result=write("output","");result.setAttribute("aria-live","polite");
      const answer=write("span","",result),why=write("span","",result);
      let previous="";
      answer.textContent=["Choose a nonce","Target   "+D.genesisTarget.slice(0,12)+"…","Choose an interval","Choose a height","Choose a payout"][i];
      const choose=k=>{
        let message,detail,reading,lamps;
        if(i<2){
          const hash=D.genesisHash(nonces[k]),prefix=hash.slice(0,12)+"…";
          if(i===0){
            reading="NONCE "+nonces[k];
            lamps=parseInt(hash.slice(-3),16);
            const sample=prefix+"  "+hash.slice(-3);
            message="Hash   "+sample;
            detail=previous && previous!==sample?"Previous hash   "+previous+"   ·   One change rewrites the hash.":"Change the nonce again. Can you predict the next hash?";
            previous=sample;
          }else{
            const pass=hash<=D.genesisTarget;
            message="Hash     "+prefix+"\nTarget   "+D.genesisTarget.slice(0,12)+"…";
            detail=pass?"Below target. This is the Genesis block hash. A node needs only one try to verify this proof.":"Too high. A miner must try another nonce. Each attempt costs energy.";
            lamps=pass?12:0;
            reading=pass?"VALID PROOF":"ABOVE TARGET";
            result.classList.toggle("rail-success",pass);
          }
          answer.title=hash;
        }else if(i===2){
          lamps=3<<k;
          message=["7 days → half the target","14 days → same target","28 days → twice the target"][k];
          detail=["Fast blocks make the next round harder. Half as many hashes qualify.","On pace. The target stays put.","Slow blocks make the next round easier. Twice as many hashes qualify."][k];
        }else if(i===3){
          const height=[839999,840000,1050000][k];
          lamps=12>>k;
          message=D.subsidy(height)/1e8+" BTC per block";
          detail=["One block to go. Try the next height.","The subsidy just halved. Miners can also collect transaction fees.","The next halving cuts new issuance again. More mining power cannot raise this limit."][k];
        }else{
          const limit=D.subsidy(840000)+10000000,excess=payouts[k]-limit;
          lamps=excess?0:12;
          message=excess?"Reject block":"Reward allowed";
          detail=excess?"That’s "+excess/1e8+" BTC too much. A node rejects the whole block, even with valid proof.":"3.125 + 0.1 = 3.225 BTC. The fees come from senders. Only the subsidy creates bitcoin.";
          result.classList.toggle("rail-success",!excess);
        }
        answer.textContent=message;why.textContent=detail;
        valley.station.reading(i,reading||message.toUpperCase(),lamps,k);
        valve(i===4 && k?2:3,i,k);
        for(let j=0;j<labels.length;j++)strip.children[j+1].setAttribute("aria-pressed",String(k===j));
      };
      labels.forEach((label,k)=>{
        const el=button(label,()=>choose(k));el.setAttribute("aria-pressed","false");strip.append(el);
      });
      if(i<4)button("Next · "+engines[i+1],()=>{
        position(edge+32,3.4+(i+1)*6.3);pilot.resetCamera();turnToward(edge+36,1.34,p.z);
        experiment(i+1);
      }).className="poker-primary";
      else button("Ride to the last car",()=>board(true)).className="poker-primary";
      if(i===1){
        const random=BL.math.mulberry32(210000);
        button("Simulate 4,096",()=>{
          // Independent toy draws, never a background miner or a chain event.
          let hits=0;
          for(let n=0;n<4096;n++)if(random()<1/1024)hits++;
          answer.textContent=hits+" of 4,096 passed";
          why.textContent="Toy odds of 1 in 1,024 per try. Run it again. More tries give more chances, never a guarantee.";
          answer.removeAttribute("title");result.classList.remove("rail-success");
          for(const b of strip.querySelectorAll("button"))b.setAttribute("aria-pressed","false");
          valley.station.reading(1,hits+" SIMULATED HITS",Math.min(12,hits));valve(3,1,3);
        });
      }
      if(i===4)button("Ask Flint",()=>talk(-2));
      const tools=fold("Shifts, network and tickets");
      button("Work a shift",mine);
      button("Network readings",network);button("My ticket",register);tourButton();collect(tools);
      done();
    };
    const network=()=>{
      const s=BL.chain.snapshot,h=height();
      start("network","Heart of the foundry");
      write("p",h?"Latest known block #"+h+"\n"+(s.height===h?s.tipHash:BL.mempool.state.tipHash):"Waiting for a network reading.");
      if(h)write("p","Scheduled issuance through this height "+D.issued(h).toLocaleString("en-US",{maximumFractionDigits:8})+" BTC\nMaximum subsidy "+D.subsidy(h)/1e8+" BTC\n"+(210000-h%210000)+" blocks to the next subsidy interval.");
      if(s.hashrate)write("p","Estimated "+(s.hashrate/1e18).toFixed(2)+" EH/s · Difficulty "+(s.difficulty/1e12).toFixed(2)+" T");
      write("p","Each column represents one million of the nominal cap. Lost coins and unclaimed rewards are not counted separately. The hash channel is an illustration.");
      button("Open the vault",()=>{award(8);register();});tourButton();done();
    };
    const fold=title=>{
      const group=write("details","");write("summary",title,group);return group;
    };
    const collect=group=>{
      while(group.nextElementSibling)group.append(group.nextElementSibling);
    };
    const chapterTitle=(number,title)=>{
      dialog.querySelector("small").textContent="CHAPTER "+number+" OF 5   ·   "+title;
    };
    const tag=(kind,words,root)=>{
      root.replaceChildren();
      if(kind)write("b",kind,root).className="rail-tag";
      root.append(" "+words);
    };
    const refer=(source,root)=>{
      const link=write("a",source.title+", "+source.date+" ↗",root);
      link.href=source.url;link.target="_blank";link.rel="noopener noreferrer";
    };
    const cite=evidence=>{
      const proof=fold("Where is this from?");
      for(const [kind,words,source] of evidence){
        const row=write("p","",proof);tag(kind,words,row);
        if(source)refer(source,row);
      }
    };
    // Two controls in the waiting room. The lever plays out over a few seconds, then hands on to the next button.
    const [spending,owing]=L.sources,[late,options,target,campaign]=L.sources.slice(-4),surplus=L.sources.find(s=>s.title.includes("Surpluses"));
    const tryOut=(name,title,words)=>{
      start(name,title);dialog.querySelector("small").textContent="STATION 21   /   WAITING ROOM";
      piece=R.diversions.findIndex(q=>q.page===name);
      const task=write("p",words),status=write("output",""),strip=write("div","");
      strip.className="rail-dial";strip.setAttribute("role","group");strip.setAttribute("aria-label",title);status.setAttribute("aria-live","polite");
      return {task,strip,status,next(words,run){
        const el=button(words,run);el.className="poker-primary";strip.replaceChildren(el);el.focus({preventScroll:true});
      }};
    };
    const pullLever=()=>{pulledAt=sceneClock;stage=-1;rail(2,p.x,p.z,0);};
    const drop=()=>{
      const guesses=["17 minutes","12 hours","12 days","12 years"],days=bn=>L.days(bn).toFixed(bn>1000?0:1)+" days";
      const {task,strip,status,next}=tryOut("drop","The trillion drop","Pull the lever and $1 million pours out every second. How long until it has poured $1 trillion?");
      const pour=(bn,name,done)=>{strip.replaceChildren();status.textContent="";task.textContent="Pouring "+name+"…";pouring={bn,done};pullLever();};
      const all=()=>pour(L.debt,"the whole debt",()=>{
        task.textContent="The whole public debt";
        tag("FACT",days(L.debt)+". More than a year of $1 million every second, and the tank is full.",status);
        next("Try another guess",drop);
      });
      const year=()=>pour(L.deficit,"this year’s borrowing",()=>{
        task.textContent="What Washington borrowed in fiscal "+L.year;
        tag("FACT",days(L.deficit)+" of $1 million every second. That was one year.",status);
        next("Pour the whole debt",all);
      });
      guesses.forEach((guess,i)=>strip.append(button(guess,()=>pour(1000,"$1 trillion",()=>{
        task.textContent="$1 trillion";
        tag("FACT",(i===2?"Right. ":"You said "+guess+". ")+"It takes "+days(1000)+", day and night. $1 billion takes "+Math.round(L.days(1)*1440)+" minutes.",status);
        next("Pour this year’s borrowing",year);
      }))));
      cite([["FACT","A day has 86,400 seconds, so $1 million a second is $86.4 billion a day."],
        ["FACT","Washington spent "+trillions(L.deficit)+" more than it took in.",spending],["FACT","It owes the public "+trillions(L.debt)+".",owing]]);
      done();
    };
    const toy=()=>{
      const {status,next}=tryOut("toy","The little train","The train on the far wall pulls four coaches. Put one more load on it.");
      const words=["The new wagon is heavy. It needs more coal.","The coal is bought with a loan, so the loan rides too.","That is more load, so it needs more coal."];
      const ready=()=>{
        pulledAt=-1;valley.station.waiting.load(0);status.textContent="";
        next("Load it",()=>{
          dialog.querySelector(".rail-dial").replaceChildren();dialog.querySelector("h3").focus({preventScroll:true});
          pouring={say(i){
            if(i<3)status.textContent=words[i];
            else{
              tag("MODEL","One pull, and it never stops growing. The coal it borrows is the load. Car 2 has the real figures.",status);
              next("Take it all off",ready);
            }
          }};
          pullLever();
        });
      };
      ready();cite([["MODEL","A picture, not a forecast. Interest on old loans is paid with new loans."],["FACT","What the public has lent, and what it is paid.",owing]]);
      done();
    };
    // Moves whichever lever was pulled. A still picture goes straight to the end.
    const playOut=w=>{
      if(pulledAt<0){w.play(-1,-1,0);return;}
      const age=sceneClock-pulledAt,over=still?99:age,last=piece===1?3:12;
      const at=Math.min(last,Math.floor(over/(piece===1?2.4:.34)));
      w.play(piece===0 && at<last?age:-1,piece,still?1:Math.sin(Math.PI*Math.min(1,age)));
      if(piece===1)w.load(still?11:Math.max(.001,age));
      if(at===stage)return;
      stage=at;
      if(piece===1){rail(2,p.x,p.z,0);pouring.say(at);return;}
      const {bn,done}=pouring,n=L.days(bn)*at/last;
      w.heap(bn*at/last);w.sign("DAY "+Math.round(n),"$"+(bn*at/last/1000).toFixed(bn>1000?1:2)+" TRILLION");
      if(at<last)rail(3,p.x,p.z,at%9);
      else done();
    };
    const edition=()=>{
      start("edition","The Night Edition");
      dialog.querySelector("small").textContent="STATION 21   /   READING ROOM";
      const paper=write("div","");paper.className="rail-pass";
      write("small","LYN ALDEN   ·   8 SEPTEMBER 2024",paper);
      const link=write("a","Why Nothing Stops This Fiscal Train ↗",paper);
      link.href="https://www.lynalden.com/september-2024-newsletter/";
      link.target="_blank";link.rel="noopener noreferrer";
      write("span","Alden argues that large U.S. deficits can sustain demand even as the Fed tries to slow borrowing. One reason is that higher yields on new debt pay holders more interest. In August 2025 she wrote that tariffs could slow the train for a while, not stop it.",paper);
      const sources=write("div","",fold("Read the evidence"));sources.className="rail-pass";
      for(const [title,url] of [
        ["Alden · Tighter fiscal, looser monetary",late.url],
        ["Treasury · Fiscal 2026 results","https://fiscaldata.treasury.gov/datasets/monthly-treasury-statement/"],
        ["Alden · Bitcoin, payments and liquidity","https://www.lynalden.com/bitcoin-network-health/"],
        ["Alden · Bitcoin volatility","https://www.lynalden.com/december-2024-newsletter/"]
      ]){
        const a=write("a",title+" ↗",sources);
        a.href=url;a.target="_blank";a.rel="noopener noreferrer";
      }
      button("The Morning Edition · the other side",morning);
      button("Back",()=>aboard?carriage():station());
      done();
    };
    // The case that it can be stopped, from the same shelf and as long as the other.
    const morning=()=>{
      start("morning","The Morning Edition");
      dialog.querySelector("small").textContent="STATION 21   /   READING ROOM";
      const paper=write("div","");paper.className="rail-pass";
      write("small","THE OTHER SIDE   ·   DECEMBER 2026",paper);
      write("strong","The Train Has Stopped Before",paper);
      write("span","From 1998 to 2001 Washington took in more than it spent, four years in a row. The Congressional Budget Office lists 64 ways to shrink the deficit. Members of both parties want to hold it to 3% of the economy. In fiscal "+L.year+" it was "+(100*L.deficit/L.economy).toFixed(0)+"%.",paper);
      const sources=write("div","",fold("Read the evidence"));sources.className="rail-pass";
      for(const source of [surplus,options,target,campaign])refer(source,sources);
      button("The Night Edition · Lyn Alden",edition);
      button("Back",()=>aboard?carriage():station());
      done();
    };
    // Choose a cushion on demand, preferring the nearest free window
    // even when two visitors approach from opposite ends of the car.
    const takeSeat=()=>{
      close();
      const row=aboard?R.seats[car]:R.stationSeats,others=actors();
      let nearest=Infinity,place=null;
      for(const seat of row){
        const x=(aboard?cab:edge)+seat.x,z=(aboard?pitch*car:shift(edge))+seat.z;
        const d=Math.hypot(x-body.x,z-body.z);
        if(d>=nearest || others.some(a=>Math.hypot(a.x-x,a.z-z)<.52))continue;
        nearest=d;
        place={kind:"rail",x,y:aboard?.48:.57,z,ry:-seat.side*Math.PI/2,floor:0,walkAt:{x:body.x,z:body.z}};
      }
      if(!place){hud.toast(aboard?"All seats in this car are taken.":"All waiting room seats are taken.");return;}
      if(people.sitPlayer(place)){
        const side=place.x>(aboard?cab:edge+8)?1:-1;
        turnToward(aboard?cab+10*side:edge+8,1.48,p.z-1.48);
      }
    };
    // Ada sells one question. The visitor's answer goes on the ticket, and that car tests it.
    const station=(ask=!t.fix)=>{
      start(ask?"fix":"station","Can you stop this train?");
      if(ask){
        write("p","“Washington borrows about $2 trillion a year, and everybody’s got a fix, dear,” says Ada. “What’s yours?”");
        const rack=write("div","");rack.className="rail-dial rail-picks";
        rack.setAttribute("role","group");rack.setAttribute("aria-label","Pick your fix");
        D.stamps.forEach(([name],i)=>{
          const el=button(name,()=>{t.fix=i+1;save(t);rail(3,p.x,p.z,5);station();});
          el.setAttribute("aria-pressed",String(t.fix===i+1));rack.append(el);
        });
        button("Board with a blank ticket",()=>{t.fix=0;save(t);board();});
      }else{
        const [name,n]=D.stamps[t.fix-1];
        write("p","“Car "+n+" will test that,” says Ada. “"+(t.rides?"Mind the step.":"Pull the brake first. Everybody does.")+"”");
        const pass=write("div","");pass.className="rail-pass";
        write("small","PLATFORM 21    /    MY FIX",pass);
        write("strong",name,pass);
        write("span","Car "+n+"   ·   "+cars[n],pass);
        punches(pass);
        button(t.rides?"Ride again":"Board The Sovereign",()=>board()).className="poker-primary";
        button("Change my fix",()=>station(true));
      }
      const extras=fold("Explore the station");
      button("Try Bitcoin mining",()=>{land(32,3.4);experiment(0);});
      button("The Night Edition · Lyn Alden",edition);
      button("The Morning Edition · the other side",morning);
      button("My ticket",register);
      button("Meet Ada",()=>talk(-1));
      button("Locomotive close-up",()=>{
        close();hud.foldPanels();dialog.classList.add("rail-transit");preview=0;
      });
      tourButton();
      button("Foundry directions",()=>{
        close();guiding=true;directionsUntil=sceneClock+8;
        caption.textContent="Cross under the tracks. Follow the turquoise plates to the vault.";
        caption.hidden=false;
      });
      collect(extras);done();
    };
    // Place the sound at the machine, even when a remote player starts it.
    const sound=(kind,tone=0)=>rail(kind,cab,car*pitch,tone);
    const valve=(kind,index,pitch=0)=>rail(kind,edge+36.27,3.4+index*6.3,pitch);
    const brakeSound=kind=>rail(kind,cab,-1.92,0);
    const pull=()=>{
      if(sceneClock-braking<12){
        const notice=dialog.querySelector("output")||write("output","");
        notice.textContent="The brake is resetting. Try again in "+Math.ceil(12-sceneClock+braking)+" seconds.";
        return;
      }
      close();
      hold(brakeAt,12);brakeView=pulled=ownPull=true;
      if(avatar.root.visible){avatar.root.visible=false;portraitHidden=true;}
      caption.textContent="Brakes on";caption.hidden=false;
      braking=sceneClock;brakeBeat=-1;t.brakes++;award(1);
    };
    // Each car earns one jewel on the issuance clock.
    const sealCount=()=>{
      let n=0;
      for(let mask=t.seals&E.sealMask;mask;mask&=mask-1)n++;
      return n;
    };
    const travel=i=>{
      close();position(cab,i*pitch+(i?0:1));car=i;
      // Stand in front of the machine, looking at it.
      pilot.resetCamera();
      if(F[i])turnToward(cab-2.4,1.4,i*pitch);
      else turnToward(cab,1.67,i?i*pitch+4:-4);
    };
    const visit=i=>{travel(i);if(F[i])operate();else carriage();};
    const ledger=()=>{
      start("ledger","The night ledger");
      write("p","U.S. fiscal dominance · Lyn Alden argues that large federal deficits can outweigh the Fed’s brake. Explore the pressures that keep the gap open.");
      write("small",sealCount()+" / 11 PUNCHES   ·   EACH LIGHTS ONE JEWEL IN CAR 12");
      const openClock=()=>{travel(12);wind();};
      const list=write("div","");list.className="rail-index";
      for(let j=1;j<=12;j++){
        const punched=!!(t.seals&(1<<(j-1))),n=button((punched?"◆ ":j+"  ")+cars[j],()=>visit(j));
        if(punched)n.className="punched";
        list.append(n);
      }
      button("Pull the cord",()=>{travel(12);cord();});
      button("Wind the halving clock",openClock);
      const guide=fold("Why might the deficit persist?");
      write("p","Alden points to six pressures. Find interest costs in car 2, Social Security in 3, health costs in 4 and defense commitments in 5. Cars 8 and 9 show why market-sensitive tax receipts and political divisions make the gap hard to close.",guide);
      write("p","Stronger receipts, cheaper refinancing or spending cuts could narrow the deficit. Clip your fixes to the cord and try ten years of them in car 12.",guide);
      done();
    };
    // One popular fix: guess, try, see. The machine's own play sets the pace, and once it is done the visitor clips
    // the setting to the cord or leaves it. Either choice punches the ticket.
    const operate=()=>{
      const i=car,{question,play,evidence}=F[i],device=coach.exhibits[i];
      start("machine",question);device.reset(device.stamped);
      dialog.querySelector("small").textContent="CAR "+i+"   /   "+cars[i].toUpperCase();
      const task=write("p",""),strip=write("div",""),status=write("output","");
      strip.className="rail-dial";strip.setAttribute("role","group");strip.setAttribute("aria-label",question);
      status.setAttribute("aria-live","polite");
      let setting=0;
      const choose=hang=>{
        const fresh=!device.stamped;
        t.clips[i]=hang?setting+1:0;coach.cord.hang(t.clips);
        if(fresh){
          t.seals|=1<<(i-1);device.stamp();coach.regulator.punch(t.seals);
          if(t.seals===E.sealMask){award(12);coach.reveal();}
        }
        save(t);sound(3,5);
        task.textContent=(hang?"On the cord: "+D.clips[i].name(setting):"Left off the cord")+". "+sealCount()+" of 11 cars punched.";
        clip.hidden=leave.hidden=true;strip.remove();next.className="poker-primary";
        if(t.seals===E.sealMask && fresh)actions.before(button("See the clock",()=>{travel(12);wind();}));
        next.focus({preventScroll:true});
      };
      const clip=button("Clip it to the cord",()=>choose(true)),leave=button("Leave it",()=>choose(false));
      clip.className="poker-primary";clip.hidden=leave.hidden=true;
      const after=short?D.express(t.fix).find(n=>n>i):i+1;
      const next=button(after===12?"Last car":"Next car",()=>visit(after));
      const actions=write("div","");actions.className="rail-actions";
      actions.append(clip,leave,next,button("Ledger",ledger));
      cite(evidence);
      // A new beat replaces the controls. Hand the keyboard on to the first one.
      let held=false;
      const place=n=>{strip.append(n);if(held)n.focus({preventScroll:true});held=false;return n;};
      play({
        clear(name=""){held=strip.contains(document.activeElement);strip.replaceChildren();strip.className="rail-dial "+name;clip.hidden=leave.hidden=true;},
        say(words){task.textContent=words;},
        tell(kind,words){status.className="";tag(kind,words,status);},
        label:device.label,gauge:device.gauge.set,
        clip(v){setting=v;},
        key(words,run){return place(button(words,()=>{sound(3);run();}));},
        slide(name,min,max,step,value,run,speak){
          const n=place(document.createElement("input"));
          n.type="range";n.className="rail-lever";n.min=min;n.max=max;n.step=step;n.value=value;n.setAttribute("aria-label",name);
          const change=()=>{n.setAttribute("aria-valuetext",speak(+n.value));run(+n.value);};
          n.addEventListener("input",()=>{sound(3);change();});change();
        },
        thud(){sound(2);},
        finish(kind,words){
          status.className="rail-success";tag(kind,words,status);
          if(clip.hidden)sound(3,2);
          clip.hidden=leave.hidden=false;
        }
      },device.machine);
      done();
    };
    // Car 12. The clips on the cord hold for ten years, which run past the windows in twenty seconds. The friends on
    // the footplates in cars 1 and 8 each bring a vote.
    const helpers=()=>{const on=D.staff(actors(),true);return (on&1)+(on>>1);};
    const trillions=bn=>"$"+(bn/1000).toFixed(1)+" trillion";
    const cord=()=>{
      start("cord","Pull the cord");chapterTitle(3,"THE CORD");
      const hung=t.clips.filter(v=>v).length,friends=helpers(),plan=D.cord(t.clips,friends);
      write("p",hung?"Your "+plural(hung,"clip")+" will hold for ten years. Pull it and see where the train ends up.":
        "Nothing hangs on it yet. Pull it anyway, and ten years go by as Washington plans them.");
      if(hung){
        const list=write("ul","");list.className="rail-clips";
        t.clips.forEach((v,i)=>{if(v)write("li",i+"  ·  "+D.clips[i].name(v-1),list);});
        const votes=write("div","");votes.className="rail-votes";
        write("span",plan.asks?"Votes "+plan.yes+" of 9. Five pass it."+(friends?" Friends on the footplates brought "+friends+".":""):"Nothing here needs a vote.",votes);
        if(plan.asks)for(let i=0;i<9;i++)write("b",i<plan.yes?"✓":"",votes).setAttribute("aria-hidden","true");
      }
      button("Pull the cord",haul).className="rail-danger";
      if(hung)button("Take them all off",()=>{t.clips.fill(0);save(t);coach.cord.hang(t.clips);cord();});
      button("Find more fixes",ledger);
      done();
    };
    const haul=()=>{
      hold(cordAt,2);
      D.cord(t.clips,0,debts);
      start("run","Ten years, clips held");chapterTitle(3,"THE CORD");
      tally=write("output","");tally.className="rail-tally";
      button("Skip ahead",result);done();
      coach.cord.tug();rail(0,cab,cordAt,0);running=0;runBeat=-1;
    };
    // Four counts a year, or one still picture a year with reduced motion.
    const passYears=dt=>{
      running+=dt;
      if(running>=RUN){result();return;}
      const beat=still?4*Math.floor(running*10/RUN):Math.floor(running*40/RUN);
      if(beat===runBeat)return;
      const year=beat>>2,from=year?debts[year-1]:BL.pokerLedger.debt,owed=still?debts[year]:from+(debts[year]-from)*(beat&3)/4;
      if(year!==runBeat>>2 || runBeat<0)rail(4,cab,cordAt,1);
      runBeat=beat;
      tally.textContent="Fiscal "+(BL.pokerLedger.year+1+year)+"\n"+trillions(owed);
      coach.echo(trillions(owed).toUpperCase()+" OWED","FISCAL "+(BL.pokerLedger.year+1+year));
    };
    // The sum and the vote are told apart. Losing the vote never changes the sum.
    const result=()=>{
      const r=D.cord(t.clips,helpers()),passed=r.yes>=5;
      t.end=r.mark==="stopped"?3:r.mark==="held"?2:1;
      const name=endings[t.end];
      start("result",name+(r.asks?", "+plural(r.yes,"vote")+" of 9":""));chapterTitle(3,"TEN YEARS LATER");
      coach.echo(name.toUpperCase(),trillions(r.debt).toUpperCase()+" OWED");
      const pass=write("div","");pass.className="rail-pass rail-verdict";
      write("small","THE SUM   ·   MODEL",pass);write("strong",name,pass);
      write("span","Ten years "+(r.borrowed>0?"borrowed "+trillions(r.borrowed):r.borrowed?"paid back "+trillions(-r.borrowed):"borrowed nothing")+". Debt ends at "+trillions(r.debt)+". "+
        (t.end===3?"By year ten nothing new is borrowed.":t.end===2?"It grows no faster than the economy.":"It is still growing faster than the economy."),pass);
      write("small","THE VOTE   ·   A GAME",pass);
      write("strong",r.asks?(passed?"Passed ":"Failed ")+r.yes+" to "+(9-r.yes):"No vote needed",pass);
      write("span",!r.asks?"Nothing on the cord asks for a tax or a cut.":passed?"Five of nine is enough.":"It takes five of nine. The sum above assumes it passed.",pass);
      if(t.fix){
        write("small","YOUR FIX, ANSWERED",pass);write("span",D.answer(t.fix,t.clips),pass);
      }
      if(t.end===3 && r.asks && passed)award(9);else save(t);
      sound(t.end===1?2:3,5);
      button("Ride again",()=>{pulled=short=false;travel(0);carriage();});
      button("Change the clips",ledger);
      button("Visit the foundry",()=>{land(32,28.6);experiment(4);});
      button("Talk to the accountant",()=>{coach.keeper.visible=true;talk(12);});
      write("p","CBO projects about $56 trillion for 2036 with no change. Our sum runs a little higher. It is a game, not investment advice.");
      const source=BL.pokerLedger.sources[4],more=fold("What does the sum leave out?");
      write("p","Cuts and taxes also change jobs, growth and prices. We leave that out, and every clip starts at once.",more);
      const link=write("a",source.title+", "+source.date+" ↗",more);
      link.href=source.url;link.target="_blank";link.rel="noopener noreferrer";
      done();
    };
    // Two meal chits at the head of the train. The same bowl costs three at
    // the tail. The player decides who carries the missing chit.
    const names={"-2":"Flint · Miner","-1":"Ada · Stationmaster",0:"Coal · Engineer",7:"Gil · Bond clerk",9:"Rose · U.S. Representative",10:"Fig · Night cook",12:"The accountant"};
    const route=["","Take two meal chits to Fig in Dining, car 10.","Find Gil in car 7 or Rose in car 9.",
      "Bring Gil’s loan to Dining, car 10.","Bring Rose’s chit to Dining, car 10.",
      "Deliver the bowl to Coal in the cab.","Deliver the bowl to Coal in the cab.",
      "Coal ate. The next crew owes two chits.","Coal ate. Rose gave up dessert."];
    const talk=i=>{
      start("portrait",names[i]);speaker=i;
      const say=line=>write("p",line);
      const visit=(j,label)=>button(label,()=>{travel(j);talk(j);});
      const advance=(label,next)=>button(label,()=>{
        t.supper=next;sound(3,next%4);
        if(next>=7)award(14);else save(t);
        talk(i);
      });
      const n=t.supper;
      if(i===-2){
        say("I could run every engine on this pier and still lose the block for claiming one satoshi too much. Every full node checks my work and my pay.");
        button("Check Flint’s payout",()=>experiment(4));done();return;
      }
      if(i===-1){
        say(t.rides?"Back again? Coal’s been on duty since you left. Ask him about supper.":"See that red handle in the cab? The last fellow who pulled it swore he’d stopped her. She was in the tunnel before he sat down.");
        button("Board The Sovereign",()=>board());
      }else if(i===0){
        if(!n){
          say("I can’t leave the fire. Would you fetch me a bowl of stew? First class paid two meal chits a bowl. Here are my last two.");
          advance("Take the two chits",1);
        }else if(n===5 || n===6){
          say("Smells like rosemary. Put it here by the fire. How did you manage it?");
          advance(n===5?"Tell him what the crew owes":"Tell him about Rose",n+2);
        }else if(n>=7){
          say(n===7?"Two due at dawn? That’s my breakfast money. Leave the note on the gauge so the next shift sees it.":"She gave up her pudding? Save the last of the tea. I’ll send it back in her cup.");
          visit(n===7?7:10,n===7?"Meet Gil at sunrise":"Check Rose’s order");
          advance("Try another shift",1);
        }else{
          say(n===2?"Short a chit? The bond clerk can lend against tomorrow. Or ask Rose what she can spare.":"Mind the soup on the bends. The cook’s in car ten.");
        }
      }else if(i===10){
        if(n===1){
          say("Two was this morning’s price. First class bought the cheap batch. I had to pay more for the next sack of onions. It’s three now.");
          advance("Keep the chits and look for one more",2);
        }else if(n===3 || n===4){
          say(n===3?"Two from Coal, one from Gil. Three. Tell Coal the debt falls due on the morning shift.":"Rose sent her pudding chit? Three it is. I’ll keep her plate warm.");
          advance("Collect the hot bowl",n+2);
        }else if(n===2)say("I’ll hold a bowl for you. Gil has a loan book in car seven. Rose keeps the supper budget in nine.");
        else say(n===8?"I’ve set out tea for Rose. No pudding tonight. Her chit bought Coal’s supper.":n>=5?"Tell him to bring back the bowl. We’re down to six.":"Stew’s on. Ask the engineer if he wants his usual.");
      }else if(i===7){
        if(n===7){
          say("Morning shift. I’ve collected both chits. Borrowing fed Coal last night. What will he have for breakfast?");
          button("Settle the loan and start over",()=>{t.supper=0;save(t);travel(0);talk(0);});
        }else if(n===3 || n===5)say("Signed and sealed. I’ll be in the cab at sunrise for my two chits.");
        else say(n===2?"One chit now, two from the next crew at sunrise. A steep rate. They can always roll it over, if someone lends again.":"A bond is a promise. The price I pay today decides what I earn if the promise is kept.");
        if(n===2)advance("Borrow one · repay two",3);
      }else if(i===9){
        if(n===4 || n===6 || n===8)say("I’ve crossed pudding off the order. We can still have tea.");
        else say(n===2?"There’s one chit left in our supper allowance. I promised pudding. I can strike that line and send the chit to Coal.":"Back in the House, we disagree on what to cut. Here on the train, everyone wants a sleeper and nobody wants to lose dinner.");
        if(n===2)advance("Trade dessert for a chit",4);
      }else{
        say(coach.genesis.visible?"That machine keeps a different book. Its first page is dated 3 January 2009.":"I put a door at the end of the accounts. Every time I open it, another promise falls out. Look inside 6102.");
        if(!coach.genesis.visible)button("Examine 6102",suitcase);
      }
      if(i>=0 && i!==12 && n && n<7){
        const stub=dialog.querySelector("small");
        stub.textContent=n<=2?"◉ ◉   /   COAL’S TWO TOKENS":n>=5?"▲   /   HOT STEW":n===3?"◉ ◉ ◉   /   TWO DUE AT DAWN":"◉ ◉ ◉   /   DESSERT CANCELLED";
        stub.className="rail-fare";
        if(n===2){
          if(i!==7)visit(7,"See Gil · 7");
          if(i!==9)visit(9,"See Rose · 9");
        }else if(n<5 && i!==10)visit(10,"Dining car · 10");
        else if(n>=5 && i!==0)visit(0,"Back to Coal");
      }else if(i>0 && i!==12)visit(0,"See Coal");
      done();
    };
    const suitcase=()=>{
      if(coach.genesis.visible){
        start("desk","Genesis · 3 January 2009");
        write("p","No previous block. Every later block links back to this one.");
        done();return;
      }
      award(10);start("case","Executive Order 6102");
      write("p","In 1933 this US order required delivery of much privately held monetary gold, with exceptions. A newspaper hides a second lock. Which year belongs on the Genesis computer?");
      const hint=write("output","");hint.setAttribute("aria-live","polite");
      for(const y of [1933,1971,2009])button(String(y),()=>{
        if(y!==2009){hint.textContent="Try the year Bitcoin began.";return;}
        close();coach.genesis.visible=true;coach.echo("GENESIS","03 JAN 2009");award(7);sound(2);turnToward(cab,1.55,tailZ+4.89);
      });
      done();
    };
    // A hand-wound demonstration. Capture the observed height once when opening
    // the dial and return to following the room as soon as the visitor leaves.
    const eraLabels=["2009","2012","2016","2020","2024"];
    const wind=()=>{
      keeperWasHere=coach.keeper.visible;coach.keeper.visible=false;
      deskWasOpen=coach.genesis.visible;coach.genesis.visible=false;
      start("halving","The halving clock");
      chapterTitle(5,"LAST SATOSHI");
      const tip=height(),index=[tip?Math.min(33,Math.floor(tip/210000)):4];
      let last=-1;
      write("p","Wind forward. When the last new satoshi falls, what can still pay a miner?");
      const reading=write("output","");reading.setAttribute("aria-live","polite");
      const update=()=>{
        // Show the boundary itself for the last pair, one block apart.
        const n=index[0],block=n===32?33*210000-1:n*210000,sats=D.subsidy(block);
        if(n===last)return;
        if(last>=0)sound(n===33?0:3,n%5);
        last=n;coach.regulator.set(n);
        finishRide.textContent=n===33?"Finish the journey":n===32?"Advance to fees only":"Find the last satoshi";
        coach.echo(n===33?"FEES ONLY":"HALVING CLOCK",n===33?"NO NEW BITCOIN":"210 000 BLOCKS PER ERA");
        if(n===33 && !(t.badges&32768))award(15);
        const amount=sats>=1e8?sats/1e8+" BTC":sats.toLocaleString("en-US")+(sats===1?" sat":" sats");
        const date=n<5?eraLabels[n]+" · ":n===33?"Around 2140 · ":"";
        reading.textContent=date+"Block "+block.toLocaleString("en-US")+"  ·  "+amount+" in new bitcoin"+
          (n===33?"\nThe left gears stop. The right gears carry fees paid by senders.":n===32?"\nLast block with a subsidy. Advance one block.":" per block.");
      };
      const refresh=slide("Halvings",index,0,0,33,1,update);
      const setEra=n=>{dialog.querySelector("input").value=n;refresh();};
      const jump=(label,n)=>button(label,()=>setEra(n));
      jump("Genesis",0);
      if(tip)jump("Tip era",index[0]);
      jump("Last sat",32);jump("Fees only",33);
      const finishRide=button("Finish the journey",()=>{
        if(last!==33){setEra(last===32?33:32);return;}
        close();arrived();
      });
      finishRide.className="poker-primary";refresh();done();
    };
    const saver=(back,label="Back to car")=>{
      start("arrival","Can a saver count on the price?");
      dialog.querySelector("small").textContent="U.S. SAVER   /   BITCOIN";
      write("p","A U.S. saver holds her own keys. The federal deficit grows, yet her bitcoin buys fewer dollars. Has Bitcoin broken a rule?");
      const reply=write("output","");reply.setAttribute("aria-live","polite");
      button("Yes, scarcity guarantees a gain",()=>{
        reply.className="";reply.textContent="The protocol limits new coins. It sets no exchange rate. What happens if buyers pull back?";
        next.hidden=true;
      });
      button("No, the dollar price can fall",()=>{
        reply.className="rail-success";
        reply.textContent="Alden values scarcity and direct payments. Demand and liquidity still matter. Falling prices can mean losses, and lost keys can lock a saver out.";
        next.hidden=false;
      });
      const next=button(label,back);
      next.hidden=true;next.className="poker-primary";done();
    };
    const arrived=()=>{
      start("arrival","What kept moving?");
      chapterTitle(5,"ARRIVAL");
      write("p","Coal asks, “Could a miner claim extra bitcoin to cover a U.S. deficit by doing more work?”");
      const response=write("output","");response.setAttribute("aria-live","polite");
      button("Yes, with more work",()=>{finish.hidden=true;response.className="";response.textContent="The hash met the target. The payout must also pass a separate check. Try again.";});
      button("No, nodes would reject the block",()=>{
        response.className="rail-success";
        response.textContent="Exactly. A new loan can change a government’s bill. It can’t change Bitcoin’s subsidy.";
        finish.hidden=false;
      });
      const finish=button("Test the Bitcoin thesis",()=>saver(()=>{
        start("arrival","Who pays the miner now?");
        chapterTitle(5,"FEES ONLY");
        write("p","After new issuance ends, a miner finds a valid block containing transactions that pay fees. Where does the reward come from?");
        const check=write("output","");check.setAttribute("aria-live","polite");
        button("A fresh subsidy",()=>{
          check.textContent="The subsidy is zero. Think about who paid the transaction fees.";
        });
        button("Senders’ existing bitcoin",()=>{
          start("portrait","The accountant");speaker=12;finale=true;
          coach.keeper.visible=true;coach.genesis.visible=false;
          write("p","“Miners can still collect fees from senders. Congress can change U.S. spending. It cannot vote more bitcoin into a valid block.”");
          button("Return to Station 21",()=>land(10,2));done();
        });
        done();
      },"One last question"));
      finish.hidden=true;finish.className="poker-primary";
      done();
    };
    const carriage=()=>{
      start("car",car?cars[car]:"The engine cab");
      dialog.querySelector("small").textContent=car?"THE SOVEREIGN   /   CAR "+car+" OF 12":"THE SOVEREIGN   /   STATION 21";
      button("Exit train",exits).className="rail-leave";
      if(!car){
        chapterTitle(pulled?2:1,pulled?"THE LOAD":"THE BRAKE");
        write("p",pulled?"“Brake’s fine,” says Coal. “It’s the load. Go see what she’s hauling.”":
          "“Think you can stop her? Go on, everybody grabs the red handle first,” says Coal.");
        const walk=quick=>()=>{short=quick;visit(1);};
        if(!pulled)button("Pull emergency brake",pull).className="rail-danger";
        button("Walk back through the cars",walk(false));
        button("Express ride · "+D.express(t.fix).length+" cars",walk(true));
        if(t.fix){
          const [name,n]=D.stamps[t.fix-1];
          button("Test my fix · "+name,()=>visit(n));
        }
      }else write("p",car===12?"Whatever you clipped along the way hangs on the cord over the aisle. Pull it, and ten years go by.":stories[car]);
      if(F[car])button("Try the machine",operate);
      if(car===12)button("Pull the cord",cord);
      if(car===12)button("Wind the halving clock",wind);
      if(car===11 || car===12)button("Test the Bitcoin thesis",()=>saver(carriage));
      const explore=car?null:fold("Look around");
      if(car!==12)button("Night ledger · "+sealCount()+"/11",ledger);
      if(names[car] && (car!==12 || coach.keeper.visible))button(car===12?"Talk to the accountant":"Talk to "+names[car].split(" · ")[0],()=>talk(car));
      if(t.supper && t.supper<7)write("p","Night supper · "+route[t.supper]);
      if(!car)button("The Night Edition · Lyn Alden",edition);
      if(car===11){
        write("p","Block register · "+(height()||"waiting")+"\nFind the old suitcase in the next car.");award(11);
      }
      if(car===12){
        button(coach.genesis.visible?"Inspect Genesis computer":"Open suitcase 6102",suitcase);
        button("Visit foundry · check a payout",()=>{land(32,28.6);experiment(4);});
        button("Go through the last door",()=>{
          close();position(cab,tailZ-pitch*.42);loops++;
          if(loops>=3){
            coach.keeper.visible=true;coach.echo("THE ACCOUNTANT","I STARTED COUNTING IN 1913");award(5);
          }else coach.echo("CAR "+(12+loops),"ANOTHER IOU    /    KEEP GOING");
        });
      }
      if(explore)collect(explore);
      const more=fold(car===12?"Night ledger, seats and ticket":"Seats and ticket");
      if(car===12)button("Night ledger · "+sealCount()+"/11",ledger);
      if(pulled && !car)button("Pull the brake again",pull);
      if(!car)button("Blow whistle",()=>{close();if(sceneClock-whistleAt>4){sound(0);whistleAt=sceneClock;}});
      button("Take a window seat",takeSeat);
      if(car)button("To the engine",()=>travel(0));
      button("My ticket",register);collect(more);done();
    };
    const height=()=>Math.max(BL.chain.snapshot.height||0,BL.mempool.state.height||0);
    const near=()=>{
      if(preview>=0 || tour>=0)return "RETURN";
      if(transfer>=0 || tumble>=0)return "SKIP";
      if(!valley || dialog.open || avatar.hop>.18)return "";
      if(avatar.camp.seat?.kind==="rail")return "STAND";
      if(aboard)return car?"EXPLORE":"CAB";
      const x=p.x-edge,ticket=t.fix?"MY TICKET":"GET TICKET";
      if(x< -2 || avatar.camp.seat || Math.abs(p.y-avatar.baseY)>.22)return "";
      if(p.z>7.6 && p.z<43 && x>=2 && x<16 && Math.abs(x-8)>R.hallWidth(p.z)-3.25)return "SIT";
      for(let i=0;i<R.diversions.length;i++){
        const q=R.diversions[i];
        if(Math.hypot(x-q.x,p.z-q.z)<q.r+1.3)return q.act;
      }
      if(x<2.74)return Math.abs(p.z-4)<1.76?ticket:"";
      if(x<(p.z>19?16:14))return x>=9.64 && p.z<.8?"BOARD":ticket;
      if(x>=27){
        if(p.z>31)return "VAULT";
        if(x>32.2)return "OPERATE";
        return "INSPECT";
      }
      return "";
    };
    const offered=()=>{
      const act=aboard?"":near();
      for(let i=0;act && i<R.diversions.length;i++)if(R.diversions[i].act===act)return R.diversions[i];
      return null;
    };
    const engine=()=>BL.math.clamp(Math.round((p.z-3.4)/6.3),0,4);
    const title=()=>tumble>=0?"Rug Pull Express":transfer>=0?"Boarding":tour>=0?"Foundry":aboard?cars[car]:offered()?.title || (p.x-edge<27?"Station 21":p.z>31?"The hard cap":engines[engine()]);
    const use=()=>{
      const act=near();
      if(!act)return false;
      if(act==="SKIP"){skip=true;return true;}
      if(act==="RETURN"){endView();return true;}
      if(act==="STAND")people.standPlayer(avatar);
      else if(act==="SIT")takeSeat();
      else if(aboard)carriage();
      else if(act==="BOARD")board();
      else if(act==="POUR COINS")drop();
      else if(act==="LOAD TRAIN")toy();
      else if(act==="READ PAPERS")edition();
      else if(act==="VAULT")network();
      else if(p.x-edge>=27)experiment(engine());
      else station();
      return true;
    };
    const block=(now,h,hash)=>{
      if(h<=shown || !Number.isSafeInteger(h))return;
      blockHash=hash;shown=h;showAt=Math.ceil(now/4000)*4;seed=parseInt(hash.slice(-6),16)||h;phase=-1;
      if(p.x<edge-20 || !pilot.player || h<=t.last || !aboard && Math.abs(p.z)>43)return;
      if(!t.first)t.first=h;
      t.run=h===t.last+1?t.run+1:1;t.last=h;t.hash=hash;
      if(t.witnesses.length===6)t.witnesses.shift();
      t.witnesses.push({height:h,at:Math.floor(now),hash});
      if(h%210000===0)t.halvings++;
      award(3);if(t.run>=6)award(4);
    };
    // Spread the glass hall’s view over updates. The aisle waits for the station.
    const scenery=[],exteriorSlice={budget:4,until:0,work:0};
    // Keep the railway hidden until its meshes are packed too. Revealing
    // the entire valley at once used to charge the first draw for every car.
    const buildExterior=function* (boot){
      const next=yield* R.build(parent,lite,vapour);
      // At boot the director uploads the visible valley with the room,
      // after measuring construction for the opening quality tier.
      if(!boot && renderer?.kind==="webgl2"){
        for(const child of next.root.children)yield* renderer.prepareSteps(child,false,exteriorSlice,true,exteriorSlice.budget);
        const walls=[],find=node=>{if(node.geometry?.imageSurface?.early)walls.push(node.geometry);node.children.forEach(find);};
        find(next.root);
        for(const wall of walls){renderer.prepareGeometry(wall,true);yield;}
      }
      return next;
    };
    let pending=null,slices=0,peak=0,total=0;
    const prepare=(boot=false)=>{
      // On the west approach the chapel is also building. Keep the railway
      // progressing for a turn back without spending both full slices.
      const C=BL.pokerCrossing;
      if(!valley)exteriorSlice.budget=!boot && body.x<C.HEAD_Z+14 && Math.abs(body.z+C.X)<4?1:4;
      const start=performance.now(),budget=valley?(transfer>=0?3:2):exteriorSlice.budget;
      exteriorSlice.until=start+budget;
      if(!pending)pending=valley?BL.pokerCarriages.build(interior,lite,t.seals,t.clips,vapour,renderer?.prepareGeometry,scenery):buildExterior(boot);
      do{
        const part=pending.next();
        if(part.done){
          if(valley)coach=part.value;else valley=part.value;
          pending=null;break;
        }
      }while(performance.now()-start<budget);
      const cost=performance.now()-start;
      slices++;peak=Math.max(peak,cost);total+=cost;
    };
    const step=(dt,now,calm,hall,roof,sky)=>{
      sceneClock=now*.001;
      // The entire east wall is glass. Distance to the pier gates the cabins
      // and interactions, never the skyline seen from the gaming floor.
      if(!roof && !hall){
        if(guiding){guiding=false;directionsUntil=-Infinity;caption.hidden=true;}
        if(valley)valley.root.visible=false;
        return;
      }
      still=calm;
      if(tour>=0){
        if(rehearsal && sceneClock>=showAt && sceneClock<showAt+30){
          rehearsal=false;phase=-1;
        }
        tour=rehearsal?tour+dt:sceneClock-showAt;
        if(tour>=30 || pilot.controls.moving())endView();
      }
      if(preview>=0){
        preview+=dt;
        if(preview>=9.25 || pilot.controls.moving())endView();
      }
      if(transfer>=0)transfer+=dt;
      if(!valley || !roof && !coach && (p.x>edge-9 || transfer>=0))prepare();
      if(!valley)return;
      const v=valley.station,h=height(),age=rehearsal?tour:Number.isFinite(sky?.age)?sky.age:sceneClock-showAt;
      if(guiding && directionsUntil!==-Infinity && (sceneClock>=directionsUntil || p.x>=edge+27 || roof || aboard || transfer>=0)){
        guiding=false;directionsUntil=-Infinity;caption.hidden=true;
      }
      const approach=!roof && !dialog.open && transfer<0 && !aboard && preview<0 && tour<0 &&
        p.x>edge-14 && p.x<edge-1 && Math.abs(p.z-4)<7;
      if(directionsUntil===-Infinity && approach!==guiding){
        guiding=approach;caption.hidden=!guiding;
        if(guiding)caption.textContent=t.fix?"Station 21   ·   Follow the brass line to the platform.":
          "Can you stop this train?   ·   Follow the brass line to Ada’s window.";
      }
      if(h && !t.first && p.x>edge-18){t.first=h;save(t);}
      if(h && h!==tip){
        tip=h;v.dial("BLOCK  "+h,"MAX  "+D.subsidy(h)/1e8+" BTC    /    "+(210000-h%210000)+" TO NEXT ERA");
        litStars=Math.round(D.issued(h)/1e6);
        sweeping=true;
      }
      // The lit stars still count issuance. A gold sweep visits only
      // stars that were already lit, from the platform to the engine.
      const power=sky?.power || 0;
      if(power || sweeping){
        for(let j=0;j<21;j++){
          const wave=!power?0:calm?.42:Math.max(0,1-Math.abs(j-((age*2.1)%26-2))/3);
          v.stars[j].glow=j<litStars?1.45+power*wave*2.2:.12;
        }
        sweeping=power>0;
      }
      if(shown && shown!==printed && sceneClock-showAt>=22){
        const hash=blockHash || (BL.chain.snapshot.height===shown?BL.chain.snapshot.tipHash:BL.mempool.state.height===shown?BL.mempool.state.tipHash:"");
        v.engrave(hash);
        v.mark("#"+shown,hash?hash.slice(-18).toUpperCase():"PROOF OF WORK");printed=shown;
        if(t.last===shown && !t.hash && hash){
          t.hash=hash;
          const stamp=t.witnesses[t.witnesses.length-1];
          if(stamp && stamp.height===shown)stamp.hash=hash;
          save(t);
        }
      }
      if(running>=0)passYears(dt);
      if(tumble>=0)arrival(v,dt,calm);
      if(transfer>=0){
        if(!calm && !skip)boarding(v,dt);
        if((calm || skip || transfer>=walkTime+8.45) && coach){
          v.move();v.gate.position.y=0;door=0;transfer=-1;dialog.classList.remove("rail-transit");aboard=true;exit.hidden=false;t.rides++;award(0);
          BL.crew.poseGait(avatar,BL.crew.GAIT.stand);avatar.root.rotation.y=Math.PI;
          position(cab,1);pilot.setActive(true);pilot.resetCamera();turnToward(cab,1,-4);
          if(returnToClock){returnToClock=false;travel(12);wind();}
        }
      }
      // Another visitor at the brake or the cord stands on the same mark in everybody's room.
      if(sceneClock>=nextPedal){
        nextPedal=sceneClock+.15;
        let remote=0;
        for(const a of BL.net.remotes.values()){
          if(a.zone!==BL.net.state.zone)continue;
          if(Math.abs(a.x-markX)>=.008)continue;
          if(Math.abs(a.z-brakeAt)<.008)remote|=1;
          else if(Math.abs(a.z-cordAt)<.008)remote|=2;
        }
        const fresh=remote&~remoteHeld;
        if(fresh&1 && sceneClock-braking>12){braking=sceneClock;brakeBeat=-1;ownPull=false;}
        if(fresh&2 && aboard){coach.cord.tug();rail(0,cab,cordAt,0);}
        remoteHeld=remote;
      }
      const b=sceneClock-braking,pressure=b>=0 && b<8?Math.min(1,b/2,(8-b)/3):0;
      // Release only the local pull, even if the visitor skipped its shot.
      if(markHeld){
        if(!aboard || Math.abs(p.z-markZ)>=.008 || Math.abs(p.x-markX)>=.008 || Math.abs(p.y-avatar.baseY)>=.008)markHeld=false;
        else if(sceneClock>=releaseAt)position(cab,markZ);
      }
      if(brakeView && (b>=12 || !aboard || pilot.controls.moving() || Math.abs(p.z-brakeAt)>.22)){
        const seen=b>=12 && aboard && !pilot.controls.moving();
        brakeView=false;caption.hidden=true;restoreBody();
        if(seen)carriage();
      }
      const tone=b<2?0:b<5?1:b<9?2:b<12?3:4;
      if(tone!==brakeBeat){
        brakeBeat=tone;
        if(tone===0)brakeSound(1);
        if(brakeView && tone && tone<4)caption.textContent=tone===1?"Sparks. The gauge drops.":tone===2?"Already picking up speed.":"“It’s the load,” says Coal.";
        if(tone===2){
          brakeSound(2);
          const onDeck=!roof && Math.abs(p.y-avatar.baseY)<.3 && p.x>=edge && p.x<edge+(p.z>19?16:14) && p.z>=-6.38 && p.z<=42.46;
          if(!ownPull && ((aboard && !dialog.open) || onDeck))hud.toast("Somebody pulled the brake. The train is already picking up speed.");
        }
        if(tone===3)brakeSound(0);
        if(coach)coach.gauge(tone===2 || tone===3?"STILL ROLLING":tone===4?"EMERGENCY BRAKE":"BRAKING",
          tone===2?"SPEED CLIMBING":tone===3?"BACK UP TO SPEED":tone===4?"PULL TO STOP THE TRAIN":tone?"SPEED FALLING":"PRESSURE RISING");
      }
      const beat=age<0 || age>=30?-1:age<3?0:age<9?1+Math.floor((age-3)/1.2):age<15?6:age<22?7:age<26?8:9;
      if(phase!==beat){
        phase=beat;
        if(tour>=0)report(beat);
        if(beat===0)rail(6,aboard?cab:edge+11.8,aboard?p.z:-5,0);
        if(beat>=1 && beat<=5)valve(3,beat-1,beat+(seed&3));
        if(beat===6)rail(3,aboard?cab:edge+32,aboard?p.z:4,0);
        if(beat===7)rail(0,aboard?cab:edge+17,aboard?p.z:4,0);
        if(beat===8)rail(2,edge+32,39,0);
        if(beat===9)rail(0,aboard?cab:edge+32,aboard?p.z:39,seed%5);
      }
      // Integrate the brake deficit, then regain timetable phase over the next 12 s.
      const lag=b<0 || b>=20?0:b<2?b*b/4:b<5?b-1:b<8?4+(b-5)-(b-5)**2/6:5.5*(20-b)/12;
      const distance=(sceneClock%R.period-lag*.91+R.period)*R.speed;
      // One exterior shot reuses the actual express. Never draw both
      // interiors and landscape, or move the visitor out of the cab.
      const exterior=brakeView && !calm && b>=2 && b<9;
      valley.root.visible=!aboard || exterior;
      if(exterior){
        coach.root.visible=false;
        lastFront=valley.stock.move(80+(b-1-lag*.91)*R.speed,sceneClock,pressure,false);
      }else if(!aboard){
        const tm=calm?0:sceneClock%3600;
        valley.hands[0].rotation.z=-(sceneClock%43200)*Math.PI/21600;
        valley.hands[1].rotation.z=-(sceneClock%3600)*Math.PI/1800;
        valley.hands[2].rotation.z=-Math.floor(sceneClock%60)*Math.PI/30;
        if(piece>=0)playOut(v.waiting);
        valley.drive(tm);v.update(tm,age,rehearsal?21:seed,calm,shiftRound,dt);
        // Match the express during the boarding shot, then restore the public timetable.
        // During the guided cutaway, align the first coach with the
        // pulse. Unattended trains remain on the common timetable.
        const procession=tour>=15 && tour<22;
        const left=Math.max(0,walkTime+5.48-transfer);
        const travel=transfer>=0?62-dock.arc-R.speed*(left>5?left-2.5:left*left/10):preview>=0?36+preview*R.speed:
          procession?130+(tour-16)*R.speed:distance;
        const front=valley.stock.move(calm?(preview>=0?80:59):travel,tm,pressure,calm,age,door);
        if(!procession && preview<0 && lastFront>30 && front<=30 && !calm)rail(0,edge+16,12,0);
        // The timetable counts through the years once each time someone walks in.
        const here=p.x>edge-2 && p.x<edge+16 && transfer<0;
        if(!here && (p.x<edge-6 || p.x>edge+27 || transfer>=0))roll=-1;
        else if((here || roll>=0) && roll<rollEnd)roll=Math.min(rollEnd,Math.max(0,roll)+dt);
        const turn=roll<0 || roll>=rollEnd?-1:Math.min(D.flaps.length-1,Math.floor(roll/1.7));
        if(turn!==flap){flap=turn;if(turn>=0)rail(4,edge+11.8,-5.4,1);}
        const u=roll-turn*1.7,rest=(turn===D.flaps.length-1?rollEnd:(turn+1)*1.7)-roll;
        v.lead(t.fix?1:0);
        if(transfer<0 && preview<0)v.dispatch(front,tm,calm,speaker,!rehearsal && age>=18 && age<30?shown:0,age,
          turn<0?null:D.flaps[turn],calm?1:BL.math.clamp(Math.min(u/.16,rest/.12),.024,1));
        lastFront=front;
      }else{
        coach.root.visible=true;
        car=BL.math.clamp(Math.round(p.z/pitch),0,12);
        // The ten years run past the chapter 2 skyline, and the timetable outside waits for them.
        const years=running>=0,hurry=years?1+6*BL.math.clamp(Math.min(running,RUN-running)/2,0,1):b>=8 && b<20?1+.91*5.5/12:1-pressure*.91;
        const run=dt*R.speed*hurry;
        const lastOffset=(elapsed+21)%42-21;
        if(!years)elapsed+=run/R.speed;
        const next=Math.floor(elapsed/42)%5;
        const seated=avatar.camp.seat?.kind==="rail";
        if(seated && (!scenic || next!==chapter)){
          scenic=true;caption.hidden=false;
          caption.textContent=chapters[next]+"   ·   "+history[next];
        }else if(scenic && !seated){scenic=false;caption.hidden=true;}
        if(next!==chapter){
          chapter=next;seen|=1<<next;coach.clock(chapters[next]);
          if(!seated && !dialog.open && next && !brakeView)hud.toast(chapters[next],"rail-era");
        }
        if(elapsed>=210 && seen===31 && !(t.badges&64))award(6);
        // The tunnel and the whistle follow wheel travel, including a stop.
        const offset=(elapsed+21)%42-21;
        if(!calm && lastOffset< -3.8 && offset>=-3.8)rail(0,cab,p.z-7,0);
        rideDistance+=run;
        // At a machine the wheels keep time with its gauge: quicker the more is borrowed, silent at STOP.
        const working=dialog.open && dialog.dataset.page==="machine";
        axle+=working?run*BL.math.clamp(coach.exhibits[car].gauge.at/L.deficit,0,2):run;
        if(axle>=4.8){
          axle%=4.8;
          if((!dialog.open || working) && !(seated && chapter===3)){
            rail(4,cab+1,p.z,elapsed>21 && Math.abs(offset)<2?1:0);
            if(seated && Math.floor(rideDistance/4.8)%5===0)rail(5,cab+3,p.z,chapter);
          }
        }
        coach.draw(p,calm?(years?(runBeat>>2)*41:0):rideDistance,years?2:chapter,pressure,calm,h,dt,years?94+running:elapsed,speaker,t.supper,dialog.open && dialog.dataset.page==="case",age);
      }
    };
    const confine=(camera,left,right,front,back,ceiling)=>{
      const eye=camera.position,x=eye.x,y=eye.y,z=eye.z;
      eye.x=BL.math.clamp(x,left,right);
      eye.y=BL.math.clamp(y,.64,ceiling);
      eye.z=BL.math.clamp(z,front,back);
      // At the end stops, lift a squeezed orbit over the passenger and
      // preserve the pilot's heading instead of looking down at their feet.
      if(x!==eye.x || z!==eye.z){
        const lift=ease(1-Math.hypot(eye.x-p.x,eye.z-p.z)/2);
        eye.y+=Math.max(0,Math.min(ceiling,2.64)-eye.y)*lift;
        camera.target.x+=(eye.x-x)*lift;
        camera.target.y+=(eye.y-y)*lift;
        camera.target.z+=(eye.z-z)*lift;
      }
      // The pilot tests the head against the final camera; keep the body drawn.
    };
    const concourse=camera=>{
      if(p.x<=edge+2 || p.x>=edge+16 || p.z>=43 || p.z<=-7)return;
      // Let the pilot follow through the terrace and foundry openings.
      const passage=Math.abs(camera.position.z-4)<1.55 && Math.abs(p.z-4)<1.55;
      const span=R.hallWidth(Math.min(camera.position.z,p.z)-.72)-.68;
      confine(camera,passage?edge-3:edge+8-span,passage?edge+17:edge+8+span,
        p.x<edge+9.7?-4.41:-5.96,42.16,5.34);
    };
    const frame=camera=>{
      const eye=camera.position,w=window.innerWidth,h=window.innerHeight;
      // Match the inspection panel's side layout, including a phone on its side.
      const side=w>=620 && w>=h*1.25,compact=side && h<=580;
      if(bay>=0){
        // Keep the enamel readout alongside the controls on wide displays,
        // above them on a phone. Leave the visitor standing at the bay.
        const distance=side?5.68:Math.min(7.4,Math.max(4.7,3.02*h/w));
        eye.x=edge+36.32-distance;eye.y=1.75;eye.z=3.4+bay*6.3;
        camera.target.x=edge+36.32;camera.target.y=side?1.79:1.34-distance*.28;
        camera.target.z=eye.z+(side?distance*Math.min(.5,.199*w/h):0);
      }else if(piece>=0){
        const portrait=w<h,q=R.diversions[piece];
        if(piece===1){
          // The whole far wall, from the middle of the rug.
          camera.fov=Math.max(camera.fov,portrait?1.3:1);
          eye.x=edge+8;eye.y=2.3;eye.z=portrait?32.6:33.4;
          camera.target.x=edge+8-(side?2.2:0);camera.target.y=portrait?-.4:1.7;camera.target.z=42.6;
          return;
        }
        const yaw=Math.PI-.9,range=portrait?3.3:2.9,off=side?.72:0;
        eye.x=edge+q.x+range*Math.sin(yaw);eye.z=q.z+range*Math.cos(yaw);eye.y=1.62;
        camera.target.x=edge+q.x+off*Math.cos(yaw);camera.target.z=q.z-off*Math.sin(yaw);camera.target.y=portrait?.42:1.02;
      }else if(brakeView){
        const b=sceneClock-braking;
        if(!still && b>=2 && b<9){
          const portrait=h>w,z=lastFront,x=edge+17+.003*z*z;
          eye.x=x-7.7*(portrait?1.24:1);eye.z=z-7.3;eye.y=6.17;
          camera.target.x=x;camera.target.y=6.1;camera.target.z=z;
          if(portrait)camera.fov=Math.max(camera.fov,1.58);
          return;
        }
        // Only the local pull takes the instrument view.
        // The pilot can walk off the pedal or reopen the controls at once.
        const portrait=window.innerWidth<window.innerHeight;
        eye.x=cab+(portrait?.14:.83);eye.y=1.79;eye.z=portrait?.61:-1.02;
        camera.target.x=cab;camera.target.y=portrait?1.61:1.76;camera.target.z=-4.01;
      }else if(aboard && dialog.open && cordPages.includes(dialog.dataset.page)){
        // Down the aisle to the clock, with the cord overhead and the river on both sides.
        const portrait=w<h;
        camera.fov=Math.max(camera.fov,portrait?1.5:1.2);
        eye.x=cab;eye.y=1.72;eye.z=tailZ-(portrait?1.9:1.6);
        camera.target.x=cab;camera.target.y=portrait?.9:1.75;camera.target.z=tailZ+7;
        if(side)camera.target.x-=1.5*w/h;
      }else if(aboard && dialog.open && dialog.dataset.page==="halving"){
        const portrait=window.innerWidth<window.innerHeight;
        if(portrait)camera.fov=Math.max(camera.fov,1.66);
        eye.x=cab;eye.y=1.67;eye.z=tailZ+(portrait?3.26:3.57);
        camera.target.x=cab;camera.target.y=portrait?.42:1.09;camera.target.z=tailZ+7;
        if(compact){camera.fov=Math.max(camera.fov,1.36);camera.target.x-=1.3*w/h;camera.target.y=1.61;}
      }else if(aboard && dialog.open && dialog.dataset.page==="case"){
        eye.x=cab+.65;eye.z=tailZ+.12;eye.y=2.05;
        camera.target.x=cab-1.22;camera.target.y=1.11;camera.target.z=tailZ;
        if(compact)camera.target.z-=.58*w/h;
      }else if(aboard && dialog.open && dialog.dataset.page==="desk"){
        const portrait=window.innerWidth<window.innerHeight;
        eye.x=cab+.082;eye.z=tailZ+(portrait?3.12:3.49);eye.y=1.36;
        camera.target.x=cab;camera.target.y=portrait?1.06:1.12;camera.target.z=tailZ+4.89;
        if(compact){
          // Back away from the monitor and frame it left of the controls.
          camera.fov=Math.max(camera.fov,1.27);
          eye.x=cab-.54;eye.z=tailZ+3.16;camera.target.x-=.54*w/h;
        }
      }else if(speaker!==null){
        const portrait=window.innerWidth<window.innerHeight;
        const x=speaker===-2?edge+36.76:speaker<0?edge+8:speaker===0?cab-1.08:speaker===12?cab+1.07:cab+1.16;
        const z=speaker===-2?30.48:speaker<0?-5.94:speaker===0?-2.13:speaker===12?tailZ+3.46:speaker*pitch+4.71;
        const yaw=speaker===-2?-Math.PI/2:speaker<0?0:speaker===0?.49:speaker===12?Math.PI+.24:-Math.PI/2;
        const served=speaker===0 && t.supper>=7;
        const range=speaker>0 && speaker<12?1.96:served?(portrait?3.81:2.9):portrait?3.09:2.61;
        eye.x=x+Math.sin(yaw)*range;eye.z=z+Math.cos(yaw)*range;
        eye.y=speaker>=0?1.37:1.64;
        camera.target.x=x+(served?.46:0);camera.target.y=speaker>=0?.99:portrait?1.13:1.26;camera.target.z=z;
        if(compact){
          const shift=range*.22*w/h;
          camera.target.x+=Math.cos(yaw)*shift;camera.target.z-=Math.sin(yaw)*shift;
        }
      }else if(tour>=0 && valley){
        // A slow dolly beside the five crankshafts, then under the chain to
        // the rose. Reduced motion keeps the whole nave in one steady frame.
        if(still){
          eye.x=edge+31.58;eye.y=2.12;eye.z=21.86;
          camera.target.x=edge+32;camera.target.y=4.57;camera.target.z=38.34;
          return;
        }
        if(tour>=15 && tour<22){
          const step=BL.math.clamp((tour-16)/.49,0,12);
          const i=Math.floor(step),train=valley.stock.train;
          const a=train[i].position,b=train[Math.min(i+1,12)].position;
          const x=edge+a.x+(b.x-a.x)*(step-i),z=a.z+(b.z-a.z)*(step-i);
          const yaw=Math.atan(.006*z),c=Math.cos(yaw),s=Math.sin(yaw);
          eye.x=x-7*c-9*s;eye.y=16;eye.z=z+7*s-9*c;
          camera.target.x=x;camera.target.y=6.84;camera.target.z=z;
          if(w<h)camera.fov=Math.max(camera.fov,1.46);
          return;
        }
        const t=tour,u=BL.math.clamp((t-11)/7,0,1),turn=u*u*(3-2*u);
        const k=BL.math.clamp((t-22)/7,0,1),end=k*k*(3-2*k);
        eye.x=edge+30.87-1.24*turn+2.37*end;eye.y=2.53+turn*1.12;
        eye.z=1.34+Math.min(t,18)*1.16+end*(window.innerWidth<window.innerHeight?3.8:8.1);
        camera.target.x=edge+40.2-8.2*turn;
        camera.target.z=7+Math.min(t,18)*1.22+end*9.38;
        camera.target.y=2.74+turn*3.82-2.04*end;
      }else if(preview>=0 && valley){
        const z=lastFront,x=edge+17+.003*z*z;
        // Clear the ticket hall roof before descending to the crossheads.
        const u=still?1:BL.math.clamp((preview-5.62)/2.05,0,1),s=u*u*(3-2*u);
        const portrait=window.innerHeight>window.innerWidth;
        if(portrait)camera.fov=Math.max(camera.fov,1.54);
        const turn=ease((preview-7.16)/2.09);
        eye.x=x-5.8-s*(portrait?6.9:3.74)+1.54*turn;
        eye.y=15.66-9.06*s+.94*turn;eye.z=z-11.29+6.48*s-3.53*turn;
        camera.target.x=x;camera.target.y=6.7+.13*s;camera.target.z=z-.36-.39*s;
      }else if(tumble>=0){
        const follow=ease((tumble-1.16)/1.68),up=ease((tumble-recover)/.92);
        const portrait=w<h;
        if(portrait)camera.fov=Math.max(camera.fov,1.45);
        eye.x=edge+12.18+.82*follow;eye.z=(portrait?3.43:1.85)+follow*1.98;
        eye.y=2.32-.22*follow;
        camera.target.x=edge+9.78+1.12*follow;camera.target.z=-2.33+follow*2.98;
        camera.target.y=1.06-.34*follow*(1-up);
      }else if(transfer>=0){
        const time=transfer-walkTime,y=p.y-avatar.baseY;
        // The camera trails the route through bends without orbiting the
        // player while they pivot on the spot.
        const pan=ease((time-2)/3.16),push=ease((time-5.45)/2.83);
        const heading=time<0?Math.PI-followYaw:pan*1.24+push*.51;
        const range=3.63+pan*1.62-push*2.07;
        eye.x=p.x-range*Math.sin(heading);eye.z=p.z+range*Math.cos(heading);
        eye.y=y+2.35+pan*1.42-push*1.66;
        camera.target.x=p.x+.95*pan;camera.target.z=p.z-.46+.63*pan;
        camera.target.y=y+1.04+.25*pan;
        if(time<0 && p.z> -5)concourse(camera);
      }else if(aboard && dialog.open && dialog.dataset.page==="machine"){
        const portrait=window.innerWidth<window.innerHeight;
        // Fit the full case to the space left by the ticket.
        camera.fov=Math.max(camera.fov,side?1.21:2*Math.atan(.7*h/w));
        eye.x=cab+.83;eye.y=1.56;eye.z=car*pitch;
        camera.target.x=cab-1.23;camera.target.y=portrait?.35:.82;camera.target.z=car*pitch;
        camera.target.y+=.22;
        if(side){
          eye.x=cab+.83;eye.y=1.24;eye.z=car*pitch+.06;camera.target.y=1.06;
          camera.target.z-=Math.min(1.14,.46*w/h);
          // The gauge stands on top of the case. Step back to see both.
          eye.x=cab+1.3;eye.y=1.42;camera.target.y=1.4;
        }
      }else if(!aboard && avatar.camp.seat?.kind==="rail"){
        // Sit just ahead of the upholstery, facing across the waiting room.
        const side=p.x<edge+8?1:-1;
        eye.x=p.x+side*.46;eye.y=p.y+.81*avatar.traits.height;eye.z=p.z;
        camera.target.x=edge+8;camera.target.y=1.75;camera.target.z=p.z-1.48;
      }else if(aboard && avatar.camp.seat?.kind==="rail"){
        // Look through the nearest pane, clear of the passenger and seat back.
        const facing=p.x>cab?1:-1;
        eye.x=cab+1.56*facing;eye.y=p.y+.81*avatar.traits.height;eye.z=p.z;
        camera.target.x=cab+10*facing;camera.target.y=eye.y+.64;camera.target.z=p.z-1.53;
      }else if(aboard){
        // Keep the orbit inside the velvet and the backs of the display cases.
        confine(camera,cab-.76,cab+.76,-2.44,tailZ+2.29,2.36);
      }
      if(aboard)coach.sight(eye);
    };
    // Every shot on the station side is placed afresh each frame; only the coaches keep the pilot's own camera.
    const view=camera=>{frame(camera);recentre(camera,shift(camera.position.x));};
    const follow=camera=>{
      const by=shift(camera.position.x);
      recentre(camera,-by);concourse(camera);recentre(camera,by);
    };
    // Reuse table slots while out of range of the hall.
    const lamp=(l,i,x,y,z,r,a,b,c)=>{
      l[i]=x;l[i+1]=y;l[i+2]=z+shift(x);l[i+3]=r;l[i+4]=a;l[i+5]=b;l[i+6]=c;l[i+7]=0;
    };
    const light=(opts,l)=>{
      if(!valley || p.x<edge-7 || !opts.lightCount)return;
      if(preview>=0){
        const x=edge+17+.003*lastFront*lastFront;
        lamp(l,0,x-4.6,10.72,lastFront-2,9,1.31,1.89,2.15);
        lamp(l,8,x+2,8.28,lastFront+2.62,5,2.95,1.44,.61);
        lamp(l,16,x-1.52,5.14,lastFront-4.04,4,2.13,.83,.34);
        lamp(l,24,x,7.62,lastFront-5.08,4.11,2.28,1.21,.69);
      }else if(brakeView && valley.root.visible){
        const z=lastFront;
        lamp(l,0,edge+11+.003*z*z,8.1,z,13,2.7,1.65,.83);
      }else if(aboard){
        // Fade the outer pair to black before recycling their slots.
        // The case lights crossfade over four metres around each door.
        opts.lightCount=7;
        const middle=Math.floor(2*p.z/pitch),left=BL.math.clamp(Math.floor(p.z/pitch),0,11);
        for(let i=0;i<5;i++){
          const z=(middle+i-1.5)*pitch/2,k=1-ease((Math.abs(z-p.z)/pitch-.75)*4);
          lamp(l,8*i,cab,2.41,z,pitch/2,1.54*k,1.05*k,.61*k);
        }
        const blend=ease((p.z-left*pitch-pitch/2+2)/4);
        for(let i=0;i<2;i++){
          const j=left+i,n=40+8*i,k=i?blend:1-blend;
          if(!j)lamp(l,n,cab,1,-2.52,3.4,(2.4+(still?0:.17*Math.sin(elapsed*8)))*k,.68*k,.19*k);
          else if(j===12)lamp(l,n,cab+.74,1.09,tailZ+4.93,2.47,1.12*k,.71*k,.39*k);
          else if(speaker===j)lamp(l,n,cab+.83,1.91,j*pitch+3.71,3.5,1.24*k,.95*k,.81*k);
          else lamp(l,n,cab-.25,1.98,j*pitch,3.48,.68*k,1.22*k,1.52*k);
        }
      }else if(p.x>edge+24 || tour>=0){
        const flash=phase>=1 && phase<=7?1.6:1;
        const z=tour>=0?Math.min(30,7+(still?13:tour)*1.56):p.z;
        lamp(l,0,edge+29.5,.78,z,4,.21,.91,1.14);
        lamp(l,8,edge+35,1.77,z,6,2*flash,.78*flash,.32);
        lamp(l,16,edge+32,4.2,34,8,1.9*flash,1.12*flash,.41);
      }else{
        if(p.z>7 && p.x>edge+2 && p.x<edge+16){
          const centre=BL.math.clamp(p.z,16,35);
          lamp(l,0,edge+8,4.61,centre-6,8,2.21,1.48,.85);
          lamp(l,8,edge+8,4.61,centre,8,2.13,1.47,.94);
          lamp(l,16,edge+8,4.31,centre+5,8,1.47,.98,.57);
          lamp(l,24,edge+8,3.4,4,8,1.25,.88,.53);
          return;
        }
        lamp(l,0,edge+1,2.25,4,6,1.88,1.1,.6);
        if(tumble>=0)lamp(l,8,edge+10.3,2.9,-1.09,6,2.54,1.67,.81);
        else if(transfer>=0)lamp(l,8,p.x-.62,p.y-avatar.baseY+2.4,p.z+.42,4,1.49,.89,.44);
        else if(speaker===-1)lamp(l,8,edge+7.84,1.92,-4.88,3.9,1.51,1.16,.91);
        else lamp(l,8,edge+(t.fix?11.8:8),2.9,-2.6,7,2.3,1.42,.74);
        if(transfer>=walkTime+3.6)lamp(l,16,edge+dock.endX+4,8.06,dock.endZ+.67,3.7,2.32,1.44,.69);
        else lamp(l,16,edge+12,2.7,5,7,1.55,.94,.47);
        lamp(l,24,edge+17+.003*lastFront*lastFront,6.48,lastFront-5,8,2.8,1.91,.98);
      }
    };
    const dispose=()=>{
      restoreBody();exit.remove();caption.remove();dialog.remove();
      for(const n of badges)if(n?.parent)BL.scene.removeChild(n.parent,n);
    };
    // Project the real stops, keeping labels upright as the radar turns.
    const floorName=()=>aboard?"The Sovereign":p.x<edge || p.x>edge+42 || p.z< -8 || p.z>44 || p.y>8?"":p.x<edge+25?"Station 21":"Foundry";
    // Only construct the directory when the full map opens. These are
    // walking destinations, so a pin can guide the player without a jump.
    const floorPlaces=()=>{
      if(!floorName())return;
      if(aboard)return cars.map((name,i)=>({
        group:"The Sovereign",name:"coach-"+i,label:i?i+"  ·  "+name:"Engine cab",x:cab,z:i*pitch,marker:true,
        level:i===car?"Here":i && i<12 && t.seals&(1<<(i-1))?"Punched":"",
        about:stories[i]
      }));
      return [
        {name:"platform-21",label:"Platform 21",x:edge+11.8,z:-5+shift(edge+11.8),about:"Board The Sovereign beside the ticket office."},
        {name:"foundry",label:"Mining foundry",x:edge+32,z:9+shift(edge+32),about:"Follow the turquoise plates under the tracks to the mining bays."},
        {name:"waiting-room",label:"Waiting room",x:edge+8,z:13+shift(edge+8),about:"Pour a trillion dollars, load the little train or read both newspapers."},
        {name:"station-clock",label:"Waiting hall clock",x:edge+8,z:40+shift(edge+8),about:"Walk between the benches to the end of the hall."}
      ].map(stop=>({...stop,group:"Station 21",marker:true}));
    };
    const marker=(v,project,x,z,text,lit)=>{
      const {g,k}=v,q=project(v,x,z,v.round?v.mx-11*k:0);
      if(!q.in || v.round && Math.hypot(q.x-v.mx,q.y-v.my)<10*k)return;
      const width=Math.max(14,text.length*6+6)*k;
      g.fillStyle=lit?"#17605a":"#172128";
      g.strokeStyle=lit?"#8de1c9":"#d5a364";
      g.fillRect(q.x-width/2,q.y-6*k,width,12*k);
      g.strokeRect(q.x-width/2,q.y-6*k,width,12*k);
      g.fillStyle="#ffebc0";g.fillText(text,q.x,q.y+.5*k);
    };
    // The floor survey covers only the immediate neighbourhood. Extend
    // the route under it so panning to a distant coach still shows the aisle.
    const floorBase=g=>{
      if(!aboard)return;
      g.fillStyle="#b38248";g.fillRect(cab-.68,-pitch/2,1.36,tailZ+pitch);
      g.strokeStyle="#ca9c60";g.lineWidth=.24;
      for(let i=0;i<cars.length;i++){
        const z=pitch*i-pitch/2+.38;
        g.fillStyle=i===car?"#23685e":"#233b3f";
        g.fillRect(cab-1.68,z,3.36,pitch-.76);
        g.strokeRect(cab-1.68,z,3.36,pitch-.76);
      }
    };
    const floorFonts=[{k:0,value:""},{k:0,value:""}];
    const floorGuide=(v,project)=>{
      if(!floorName())return;
      const {g,k}=v;
      const font=floorFonts[v.round?0:1];
      if(font.k!==k){font.k=k;font.value="bold "+9*k+"px monospace";}
      g.save();g.lineWidth=k;g.textAlign="center";g.textBaseline="middle";g.font=font.value;
      if(aboard){
        const span=pitch*v.scale/k;
        for(let i=0;i<cars.length;i++){
          if(span<20 && i%3 || span<7 && i%6)continue;
          const word=!v.round && span>142?locations[i]:numbers[i];
          marker(v,project,cab,i*pitch,word,i>0 && i<12 && t.seals&(1<<(i-1)));
        }
      }else{
        marker(v,project,edge+11.8,-5+shift(edge+11.8),v.round?"21":"Platform 21",true);
        marker(v,project,edge+32,9+shift(edge+32),v.round?"F":"Foundry",false);
        if(!v.round && v.scale/k>3)marker(v,project,edge+8,40+shift(edge+8),"Clock",false);
      }
      g.restore();
    };
    // At the gallery landing the first view already looks out through glass.
    // Prepare the exterior there without opening or building the carriages.
    const prepareExterior=function* (slice,boot){
      while(!valley){
        prepare(boot);
        yield* BL.buildTasks.pause(slice);
      }
      valley.root.visible=true;
    };
    return {step,prepareExterior,view,concourse:follow,light,block,near,title,use,dispose,floorBase,floorGuide,floorPlaces,get floorName(){return floorName();},liveGeometry(set){for(const g of scenery)set.add(g);},get open(){return dialog.open;},get aboard(){return aboard;},get insideCoach(){return aboard && coach.root.visible;},
      get watching(){return avatar.camp.seat?.kind==="rail" || bay>=0 || piece>=0 || speaker!==null && speaker<0 || preview>=0 || tour>=0;},get dazed(){return tumble>=impact && tumble<recover;},get moving(){return transfer>=0 || tumble>=0;},get area(){return aboard?locations[car]:p.x<edge?"":p.x<edge+25?p.z<0?"Platform 21":"Station 21":"Mining foundry";},
      get valley(){return valley?.root || null;},get stock(){return valley?.stock;},get profile(){return {slices,peak,total,exterior:!!valley?.root.visible,cabins:!!coach};},get ticket(){return t;}};
  };
  BL.pokerJourney={create};
})();
