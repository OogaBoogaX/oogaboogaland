// One game link for B2. Spectators and the player watch the same curved
// screen on the host clock. Only the seated controls show a balance.
(()=>{
  "use strict";
  const BL=window.BL,M=BL.pokerSlotMachine,R=BL.pokerSlotRules,B=BL.pokerSlotBoards;
  const F=BL.pokerSlotFeatures,floor=BL.pokerSlotFloor;
  const light=(m,t,age,play,calm)=>{
    const i=m.game.index,duration=play?R.length(play):0;
    const active=age<duration,won=play && !active && play.win>play.bet && age-duration<2700;
    const bonus=play?.seals===7 && age>=play.baseMs && (active || play.offer);
    const strength=won?1-(age-duration)/2700:0;
    const phase=calm?0:active || won?age*.001:t;
    const beat=calm?0:.5+.5*Math.sin(phase*(active?6:2)+i);
    const speed=won?13:bonus?8:active?5:1.4+.24*(i%4);
    for(let j=0;j<8;j++){
      const shift=(i%2?1:-1)*j*Math.PI/4;
      const wave=.5+.5*Math.cos(phase*speed+shift+i);
      m.bulbs[j].glow=calm?.95:.39+wave*wave*(.7+(active?.24:0)+strength*.58);
    }
    const press=play && !calm?Math.min(1,Math.max(0,1-Math.abs(age-408)/155)):0;
    m.deck.position.y=1.094-.029*press;
    m.button.glow=m.deck.glow=calm?1:.71+beat*.37+strength*.26;
  };
  const lineKey=(key,game,group,lines)=>{
    const n=game.line.length,mask=R.lineMask(game.board,group,lines);
    const diagram=document.createElement("canvas");
    diagram.width=166;diagram.height=68;diagram.setAttribute("aria-hidden","true");
    const c=diagram.getContext("2d"),colors=["#ff709e","#50defe","#ffdd64"];
    for(let j=0;j<3;j++){
      if(!(mask>>j&1))continue;
      c.beginPath();
      for(let i=0;i<n;i++)c.lineTo(10+i*146/(n-1),10+24*Math.floor(R.cell(n,group,j,i)/n));
      c.lineWidth=10;c.strokeStyle="#090821";c.stroke();
      c.lineWidth=6;c.strokeStyle=colors[j];c.stroke();
    }
    key.prepend(diagram);
  };
  const create=(machines,audio,pilot,avatar,people,renderer,saved,save,refreshBank,showChips)=>{
    const dialog=document.createElement("dialog");
    dialog.id="den-news";
    dialog.innerHTML='<section hidden aria-label="Paytable"><header><h2></h2><button>Close</button></header><article></article></section>'+
      '<footer><div class="news-ledger"><span><b></b><small></small></span><output aria-live="polite"></output></div>'+
      '<div class="news-paths" role="group" aria-label="Board choices" hidden></div>'+
      '<div class="news-keys"><button>Paytable</button><div role="group" aria-label="Bet in chips"><button></button><button></button><button></button></div><button autofocus>Spin</button><button>Leave</button></div></footer>';
    const [rules,spin,leave]=dialog.querySelectorAll(".news-keys > button");
    const options=dialog.querySelector(".news-paths"),routes=options.children;
    const prices=dialog.querySelectorAll(".news-keys div button");
    const book=dialog.querySelector("section"),footer=dialog.querySelector("footer");
    const back=book.querySelector("button");
    // Reserve the tallest set of controls seen at this size. Hiding
    // choices for a free play must not move the camera mid-round.
    let deckHeight=0,viewW=0,viewH=0,sideSpace=0;
    const fitDeck=()=>{
      if(!dialog.open)return;
      if(viewW!==innerWidth || viewH!==innerHeight){
        viewW=innerWidth;viewH=innerHeight;deckHeight=0;
      }
      // CSS splits the deck on wide screens. Measure the actual
      // controls so display cutouts and tablet widths are included.
      sideSpace=getComputedStyle(footer).position==="absolute"?rules.offsetWidth+footer.offsetLeft+6:0;
      deckHeight=sideSpace?0:Math.max(deckHeight,footer.offsetHeight);
    };
    const deckSize=new ResizeObserver(fitDeck);
    deckSize.observe(footer);deckSize.observe(dialog);
    let display=null,path=0;
    const source=footer.querySelector("b"),balance=footer.querySelector("small"),result=footer.querySelector("output");
    document.body.append(dialog);
    const practice={boards:true,rounds:{},meters:{},chips:0,afterBet:0,until:0,mine:null};
    let autoFinish=null,practiceBeat=-1;
    const features={sticky:"Wild held · free respin",expand:"Wild reel unlocked",cascade:"Cascade · new row"};
    const stages=new Uint8Array(machines.length),serials=new Float64Array(machines.length);
    let link=null,state=practice,game=null,stake=0,pending=0,loaded=false,locked=false,mode="",status="",account=null;
    const now=()=>link?link.serverNow():Date.now();
    // Reconnects use the browser's current cookie. A different tab can
    // change it while this page still has the previous island identity.
    const sameAccount=()=>account===(BL.net.state.me?.id??null) &&
      (!link || (mode==="rail"?link.id<0:link.id===account));
    const busy=(round,t)=>round && t<round.at+R.length(round);
    // Leave the player's result on the glass before a regular takes this seat.
    const reserved=machine=>{
      const round=state.rounds[machine.id];
      return machine===game || R.reserved(round,now());
    };
    const netResult=r=>{
      const delta=r.win-r.bet;
      return delta===0?"Stake returned":(delta>0?"Net +":"Net −")+M.money(Math.abs(delta));
    };
    let linePreview=-1,shownChips=null;
    const refresh=()=>{
      if(!game)return;
      const t=now(),chips=state.chips,round=state.rounds[game.id],own=state.rounds[state.mine];
      // Restore our own lines on a return to the seat or a reconnect.
      // A previous visitor's lines are only shown during playback.
      const playing=round?.lines && (busy(round,t) || round.offer);
      if(playing && state.mine===game.id && state.until===round.at+R.length(round))stake=round.lines-1;
      const shown=playing?round.lines-1:stake;
      const bet=game.bets[shown],board=game.board;
      locked=!!(t<state.until || busy(round,t));
      dialog.toggleAttribute("data-spinning",locked);
      if(board.strips && linePreview!==path){
        linePreview=path;
        for(let i=0;i<prices.length;i++){
          const key=prices[i];
          key.textContent=i?i+1+" lines":"1 line";
          lineKey(key,game,path,i+1);
        }
      }
      const outdated=loaded && !state.boards;
      const blocked=outdated || locked || pending!==0 || state.pending || !book.hidden || !loaded;
      const free=round?.offer && state.choice===game.id && !locked;
      const waiting=!!(state.choice || round?.offer);
      options.hidden=board.choices===1 || !!free;
      // The bank can settle while the reels are still moving. Show the
      // debit on both counters until our result is revealed. A pending
      // cash-out or a held bonus has not been added to the balance yet.
      if(loaded){
        let visible=chips;
        if(own && t<state.until && !state.pending && !own.offer)
          visible=link?chips-own.win:practice.afterBet;
        if(visible!==shownChips){
          shownChips=visible;
          showChips();
        }
      }
      source.textContent=loaded?(link?"Cashier":"Practice"):link?.state==="closed"?"":"Checking chips…";
      balance.textContent=shownChips===null?"":M.money(shownChips)+" chips";
      result.textContent=outdated?"Game update pending. Reconnect shortly.":link?.state==="closed"?"Account changed. Reload to play.":state.pending && !locked?"Settling…":
        free?"Free round · "+M.money(round.win)+" held":
        !locked && waiting?"Free round starting…":status;
      for(let i=0;i<prices.length;i++){
        prices[i].disabled=blocked || waiting || game.bets[i]>chips;
        prices[i].setAttribute("aria-pressed",i===shown);
      }
      for(let i=0;i<routes.length;i++){
        routes[i].disabled=blocked || waiting;
        routes[i].setAttribute("aria-pressed",path===i);
      }
      const progress=round?.seals===7 && t>=round.at+round.baseMs?"Bonus":display.progress;
      spin.textContent=free?"Free play":locked?progress:display.action;
      spin.setAttribute("aria-label",free?"Play free round":locked?progress:(display.action==="Spin"?"":display.action+" · ")+"Spin for "+bet+" chips");
      if(!free && !locked)spin.dataset.cost=bet+" chips";
      else delete spin.dataset.cost;
      spin.disabled=blocked || (!free && (waiting || chips<bet));
      // Disabling a pressed button moves keyboard focus out of the
      // dialog in Chrome. Restore Space when play becomes available.
      if(dialog.open && !spin.disabled && (document.activeElement===document.body || document.activeElement===dialog))
        spin.focus({preventScroll:true});
      if(!blocked && !waiting && chips<bet){
        const hint=stake?"Lower bet":chips<R.machines[0].bets[0]?"Visit the casino cashier":"Try a cheaper tower";
        result.textContent=status+" · "+hint;
      }
    };
    const toggle=()=>{
      if(book.hidden){
        const bet=state.rounds[game.id]?.offer?state.rounds[game.id].bet:game.bets[stake];
        book.querySelector("h2").textContent=game.title;
        book.querySelector("article").innerHTML='<strong>'+bet+' chips per start</strong>'+B.table(game,path,bet,display.labels);
        book.scrollTop=0;
      }
      book.hidden=!book.hidden;
      refresh();
      if(dialog.open)(book.hidden?rules:back).focus({preventScroll:true});
    };
    const close=()=>{
      if(!dialog.open)return;
      release(avatar);
      dialog.close();
      if(!book.hidden)toggle();
      shownChips=null;showChips();
      if(avatar.camp.seat?.place?.slot===game)people.standPlayer(avatar);
      game=null;cancel();seatedCamera=null;pilot.controls.reset();pilot.setActive(true);
    };
    const select=next=>{
      if(next===undefined || locked || pending || !loaded || state.pending || state.choice)return;
      if(state.rounds[game.id]?.offer || !R.valid(game.board,next))return;
      path=next;status=B.hint(game,path);
      refresh();spin.focus();
    };
    const show=selected=>{
      game=selected;stake=0;linePreview=-1;turn=tilt=0;
      if(!link){if(!practice.choice)practice.chips=saved();}
      else if(loaded && sameAccount() && !state.pending && link.send({t:"read"})){loaded=false;pending=Date.now();}
      display=machines[game.index].display;
      const board=game.board;
      const round=state.rounds[game.id];
      path=round?.pick??board.start;
      dialog.dataset.kind=display.kind;
      dialog.style.setProperty("--slot-type",display.family);
      dialog.style.setProperty("--slot-slant",display.slant);
      dialog.dataset.board=board.kind;
      dialog.toggleAttribute("data-lines",board.strips);
      dialog.setAttribute("aria-label",game.title);
      options.replaceChildren();
      options.hidden=board.choices===1;
      if(!options.hidden){
        for(let i=0;i<board.choices;i++){
          const key=document.createElement("button");
          key.textContent=B.keys(game)[i];
          key.onclick=()=>select(i);
          options.append(key);
        }
      }
      for(let i=0;i<prices.length;i++){
        prices[i].textContent=game.bets[i];
        prices[i].dataset.unit=board.strips?game.bets[i]+" chips":"chips";
        prices[i].setAttribute("aria-label",(board.strips?(i?i+1+" lines":"1 line")+" · ":"")+"Bet "+game.bets[i]+" chips");
      }
      status=B.hint(game,path);
      pilot.controls.reset();pilot.setActive(false);
      refresh();dialog.showModal();deckHeight=0;fitDeck();return true;
    };
    const receive=next=>{
      const settled=state.pending==="cash" && !next.pending || state.pending==="stake" && next.choice;
      if(!loaded && Number.isSafeInteger(next.chips))pending=0;
      state=next;loaded=mode==="rail" || Number.isSafeInteger(next.chips);
      if(settled)refreshBank();
      if(!game){pending=0;return;}
      const round=state.rounds[game.id],t=now();
      if(busy(round,t) || round?.offer){
        path=round.pick??game.board.start;
        status=display.progress+"…";
      }
      if(next.pending || next.choice || t<state.until || busy(round,t))pending=0;
      refresh();
    };
    const practiceResult=(id,round)=>{
      practice.rounds[id]=round;practice.mine=id;practice.until=round.at+R.length(round);
      practice.choice=round.offer?id:null;
      // Save the full automatic result even if the player leaves early.
      practice.chips=round.offer?practice.chips:saved();
      if(state===practice){
        receive(practice);
        if(!game)showChips();
      }
    };
    const pull=()=>{
      if(spin.disabled || !dialog.open || !sameAccount())return;
      const {id}=game,last=state.rounds[id],serial=last?.serial??0;
      if(last?.offer){
        if(now()>=last.offer)return;
        if(link){
          if(link.send({t:"advance",id,serial}))pending=Date.now();
          refresh();
        }else{
          const next=autoFinish;
          autoFinish=null;next.at=Date.now();practiceResult(id,next);
        }
        return;
      }
      const bet=game.bets[stake];
      pending=Date.now();status=display.progress+"…";refresh();
      if(link){
        if(!link.send({t:"spin",id,bet,serial,pick:path})){
          pending=0;loaded=false;status="Reconnecting…";refresh();
        }
      }else{
        practice.chips=saved();
        if(practice.chips>=bet){
          const pool=practice.meters[id]??last?.pool??game.seed;
          delete practice.meters[id];
          const round=R.play(game,pool,bet,serial+1,Date.now(),path);
          // A capped practice save cannot be reversed by subtracting the win.
          practice.chips-=bet;practice.afterBet=practice.chips;
          autoFinish=round.offer?R.advance(game,round,round.offer):null;
          save(practice.chips+(autoFinish || round).win);
          practiceResult(id,round);
        }else{pending=0;receive(practice);}
      }
    };
    rules.onclick=back.onclick=toggle;
    for(let i=0;i<prices.length;i++){
      prices[i].onclick=()=>{stake=i;refresh();spin.focus();};
    }
    spin.onclick=pull;leave.onclick=close;
    dialog.oncancel=e=>{e.preventDefault();if(book.hidden)close();else toggle();};
    // Match poker's first-person seat. Positive yaw looks right, positive pitch looks up.
    const look=(yaw,pitch)=>{
      turn=BL.math.clamp(turn+yaw,-2.4,2.4);
      tilt=BL.math.clamp(tilt+pitch,-.85,.85);
    };
    dialog.onkeydown=e=>{
      e.stopPropagation();
      if(!book.hidden || e.metaKey || e.ctrlKey || e.altKey)return;
      if(e.key==="ArrowLeft")look(-.12,0);
      else if(e.key==="ArrowRight")look(.12,0);
      else if(e.key==="ArrowUp")look(0,.08);
      else if(e.key==="ArrowDown")look(0,-.08);
      else if(e.key==="Home")turn=tilt=0;
      else if(e.key===" " && (e.target===dialog || e.target===spin || e.target===document.body)){
        if(!e.repeat)pull();
      }else return;
      e.preventDefault();
    };
    const disconnect=()=>{
      practiceBeat=-1;
      link?.close();link=null;mode="";account=null;pending=0;loaded=false;
    };
    // Use the same eye offset as a poker seat. A drag looks round. Project
    // the physical buttons on release so a tap still works after a turn.
    const screen={},ray={};
    let seatedCamera=null;
    const deck=machines.map(m=>[-.45,-.17,.045,.377].map(x=>m.place.point(x*2.15,.49)));
    let pointer=null,px=0,py=0,turn=0,tilt=0,drag=0,handle=null,handleRound=null,originY=0,pullDepth=0;
    const overHandle=(m,x,y)=>{
      const rod=m.lever;
      if(!rod || !seatedCamera)return false;
      const p=rod.position,v=p.z+M.grip*Math.sin(rod.rotation.x),{cs,sn}=m.place;
      const at=renderer.project(m.place.x+cs*p.x+sn*v,M.floor+p.y+M.grip*Math.cos(rod.rotation.x),
        m.place.z-sn*p.x+cs*v,screen);
      return at && Math.hypot(x-at.x,y-at.y)<Math.max(28,innerHeight*.065);
    };
    const cancel=()=>{pointer=handle=handleRound=null;pullDepth=0;};
    dialog.onpointerdown=e=>{
      if(pointer!==null || e.button!==0 || !e.isPrimary){if(!e.isPrimary)cancel();return;}
      if(book.hidden?e.target!==dialog:book.contains(e.target) || e.target===rules)return;
      // Capture outside taps on the dialog itself. The release dismissing
      // the paytable cannot click a newly enabled control underneath it.
      dialog.setPointerCapture(e.pointerId);pointer=e.pointerId;px=e.clientX;py=e.clientY;drag=0;
      if(book.hidden && !spin.disabled && overHandle(machines[game.index],px,py)){
        handle=machines[game.index];handleRound=state.rounds[game.id]?.serial;originY=py;
      }
    };
    dialog.onpointermove=e=>{
      if(pointer!==e.pointerId)return;
      drag+=Math.hypot(e.clientX-px,e.clientY-py);
      if(handle)pullDepth=Math.max(0,Math.min(1,(e.clientY-originY)/Math.max(66,innerHeight*.19)));
      else if(drag>8 && book.hidden)look((e.clientX-px)*.004,(py-e.clientY)*.004);
      px=e.clientX;py=e.clientY;
    };
    dialog.onpointerup=e=>{
      if(pointer!==e.pointerId || !game)return;
      if(handle){
        const play=handleRound===state.rounds[game.id]?.serial && (drag<=8 || pullDepth>=.42);
        cancel();
        if(play)spin.click();
        return;
      }
      if(drag>8)return;
      if(!book.hidden){toggle();return;}
      if(display.tap && seatedCamera){
        renderer.ray(e.clientX,e.clientY,seatedCamera,ray);
        if(M.onGlass(machines[game.index],ray,screen)){
          select(display.tap(screen.x,screen.y,path));
          return;
        }
      }
      const m=machines[game.index],pad=M.pad;
      const at=renderer.project(m.seat.x+pad.x*m.place.cs-pad.reach*m.place.sn,M.floor+pad.y+.066,
        m.seat.z-pad.x*m.place.sn-pad.reach*m.place.cs,screen);
      if(at && Math.hypot(at.x-e.clientX,at.y-e.clientY)<32){spin.click();return;}
      const row=deck[game.index];
      for(let i=0;i<row.length;i++){
        const p=row[i],at=renderer.project(p.x,M.floor+1.125,p.z,screen);
        if(at && Math.abs(at.y-e.clientY)<22 && Math.abs(at.x-e.clientX)<innerHeight*(i===3?.11:.066)){
          if(i===0)rules.click();
          else if(i===3)spin.click();
          else prices[stake+(i===1?-1:1)]?.click();
          return;
        }
      }
    };
    dialog.onpointercancel=dialog.onlostpointercapture=e=>{if(e.pointerId===pointer)cancel();};
    dialog.ondblclick=e=>{if(e.target===dialog)turn=tilt=0;};
    const view=(camera,p)=>{
      seatedCamera=camera;
      const facing=avatar.root.rotation.y=machines[game.index].seat.yaw;
      const eye=camera.position,aim=camera.target;
      eye.x=p.x+.24*Math.sin(facing);eye.z=p.z+.24*Math.cos(facing);
      eye.y=p.y+.85*avatar.traits.height;
      aim.x=eye.x+Math.sin(facing-turn);aim.z=eye.z+Math.cos(facing-turn);
      const bottom=Math.atan2(M.floor+1.1-eye.y,1.52);
      const top=Math.atan2(M.floor+1.1+2.1*machines[game.index].place.rise-eye.y,1.52);
      // Fit the angular span of the curved glass above the controls.
      // At half-FOV tangent k the usable angles add up to
      // atan(a*k) + atan(b*k). Leave a gap at both edges.
      const underHud=!sideSpace && innerWidth<innerHeight*.66+580;
      const a=underHud?Math.min(.94,1-120/innerHeight):.94;
      const b=Math.max(.08,1-2*(deckHeight+12)/innerHeight);
      const span=top-bottom,s=Math.sin(span),f=(a+b)*Math.cos(span);
      const fit=2*s/(f+Math.sqrt(f*f+4*a*b*s*s));
      const width=machines[game.index].lever?1.29:1.14;
      const k=Math.max(fit,width*innerHeight/(innerWidth-2*sideSpace));
      const pitch=(top+bottom+Math.atan(b*k)-Math.atan(a*k))*.5;
      aim.y=eye.y+Math.tan(pitch+tilt);
      camera.orthoMix=0;camera.up=null;
      camera.fov=2*Math.atan(k);
    };
    // Room presence already identifies the occupied stool. The anonymous
    // cabinet timestamp drives both poses, even when the sockets arrive apart.
    const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
    const release=cave=>{
      if(!cave.slotPress)return;
      BL.pokerTells.unreach(cave);
      cave.slotPress=false;
    };
    const pose=(cave,machine)=>{
      const m=machines[machine.index],e=m.reach;
      if(!e){release(cave);return;}
      const scale=cave.root.scale.y,pad=M.pad;
      const up=.135*(1-m.press)+.05*4*e*(1-e);
      const y=M.floor+m.button.position.y+.066+up-cave.root.position.y;
      cave.slotPress=true;
      BL.pokerTells.handle(cave,e,-pad.x/scale,y/scale+(cave.fist?.palm??.077),pad.reach/scale);
    };
    const update=(camera,calm,elapsed,roomTime)=>{
      const p=avatar.root.position;
      if(game && avatar.camp.seat?.place?.slot!==game)close();
      // The practice award is already saved. Release its display hold
      // even if the player has taken the lift back to the casino.
      if(autoFinish && Date.now()>=autoFinish.at){
        const next=autoFinish;
        autoFinish=null;practiceResult(practice.choice,next);
      }
      // The B1 viewing ice looks onto live cabinets. Keep the distant
      // artwork while upstairs, even directly over a player.
      const feet=p.y-avatar.baseY;
      if(!game && (feet>BL.pokerGalleryLifts.upper+4 || feet<M.floor-8)){if(mode)disconnect();return;}
      const net=BL.net.state,desired=net.games.includes("slots")?(net.me?"player":"rail"):"practice";
      if(desired!==mode || account!==(net.me?.id??null)){
        if(mode){close();disconnect();}
        mode=desired;account=net.me?.id??null;
        if(mode==="practice")receive(practice);
        else link=BL.gameNet.open("slots","aquarium",{keep:()=>!!game,state:m=>{
          if(sameAccount()){receive(m.s);return;}
          link.close();pending=0;loaded=false;state=practice;locked=false;
          refresh();
        }});
      }
      if(link && (link.state!=="live" && loaded || pending && Date.now()-pending>5500 ||
          link.refused && status!=="Studio unavailable")){
        if(pending && link.state==="live")disconnect();
        pending=0;loaded=false;status=link?.refused?"Studio unavailable":"Reconnecting…";refresh();
      }
      if(game)view(camera,p);
      const t=now();
      // An offline visit has its own meters. Count only a new start
      // seen downstairs, never elapsed time or an already playing reel.
      if(mode==="practice"){
        const beat=floor.downstairs(feet)?Math.floor(roomTime/floor.beatMs):-1;
        if(practiceBeat>=0 && beat>practiceBeat){
          const m=machines[floor.pull(beat)];
          if(m?.demo?.serial===beat){
            const {id,seed}=m.game;
            practice.meters[id]=(practice.meters[id]??practice.rounds[id]?.pool??seed)+R.contribution(m.game);
          }
        }
        practiceBeat=beat;
      }
      for(let i=0;i<machines.length;i++){
        const m=machines[i],place=m.place,round=state.rounds[m.game.id];
        const dist=(p.x-place.x)**2+(p.z-place.z)**2+(feet-M.floor)**2,age=round?Math.max(0,t-round.at):0;
        const running=busy(round,t);
        const hit=running && age<910 && !calm;
        m.reach=hit?ease((age-20)/275)*(1-ease((age-550)/360)):0;
        m.press=hit?ease((age-285)/110)*(1-ease((age-485)/115)):0;
        m.button.position.y=M.pad.y-M.pad.travel*m.press;
        if(m.game===game)pose(avatar,game);
        const demo=m.demo && !running && game!==m.game?m.demo:null;
        const pool=state.meters?.[m.game.id]??round?.pool??m.game.seed;
        if(demo)demo.before=demo.pool=pool;
        const play=demo || round,ms=demo?demo.age:age,own=m.game===game;
        light(m,elapsed,ms,play,calm);
        if(m.lever){
          const stroke=play && !calm?ease(ms/360)*(1-ease((ms-425)/540)):0;
          const target=.09+.84*Math.max(stroke,m===handle?pullDepth:0);
          // Keep a hand-pulled rod down until the shared stroke catches
          // up. A short or cancelled drag springs back without a spin.
          const held=own && (pending || hit && age<360);
          m.lever.rotation.x=held?Math.max(target,m.lever.rotation.x):
            m===handle || stroke?target:Math.max(target,m.lever.rotation.x-.09);
          m.lever.glow=m.deck.glow;
        }
        if(play){
          const n=m.game.line.length,serial=demo?-demo.serial-1:play.serial;
          const duration=R.length(play);
          if(serials[i]!==serial){
            serials[i]=serial;stages[i]=0;
            if(ms<450)audio.slot(place,0,own,!!demo);
          }
          const base=play.baseMs || duration;
          let step=Math.floor(n*Math.max(0,ms-380)/(base-550));
          let message="";
          if(play.seals===7 && ms>=play.baseMs){
            const story=F.stories[m.game.id],beat=F.beat(m.game.id);
            const plan=play.route<0?story.first:play.route?story.right:story.left;
            const part=play.route<0?play.opening:play.finale;
            const event=Math.min(part.count,Math.max(0,Math.floor((ms-play.baseMs-F.intro)/beat)));
            message=plan.progress[event];
            step=n+1+Math.max(0,1+Math.floor((ms-play.baseMs-F.intro)/beat));
          }else if(play.feature && ms>=R.reelTime(n)){
            const phase=ms-R.reelTime(n);
            message=m.game.board.kind==="free"?(phase<R.bonusTime?"Free spin 1 of 2":"Free spin 2 of 2"):features[m.game.board.kind];
            step=n+1+Math.floor(phase/450);
          }else if(m.game.board.strips || play.pick===undefined){
            const classic=m.game.id==="obituary" || play.pick===undefined;
            step=Math.max(0,Math.min(n,1+Math.floor((ms-(classic?910:990))/(classic?350:265))));
            if(play.correction && ms>=base-280)step++;
          }
          if(own && message && running && status!==message){status=message;refresh();}
          if(ms>=duration)step=255;
          if(step!==stages[i]){
            stages[i]=step;
            if(ms<duration)audio.slot(place,step>n+1?1+(step-1)%n:step,own,!!demo);
            else if(ms<duration+250 && play.win>play.bet)
              audio.slot(place,play.symbol===8?-2:-1,own,!!demo);
          }
        }
        m.display.paint(play,ms,calm,dist<100,own?path:-1,own?stake+1:0,pool);
      }
      if(locked && game && t>=state.until && !busy(state.rounds[game.id],t)){
        const round=state.rounds[game.id];
        if(round && state.mine===game.id && state.until===round.at+R.length(round)){
          status=netResult(round);
        }else status="Ready";
        refresh();
      }
    };
    return {show,close,update,reserved,pose,release,get balance(){return shownChips;},get open(){return dialog.open;},dispose(){deckSize.disconnect();close();disconnect();dialog.remove();}};
  };
  BL.pokerSlotPlay={create};
})();
