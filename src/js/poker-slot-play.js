// One game link for B2. The host drives spectator playback. Only the
// seated player sees the skill controls and a chip balance.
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
  // Turbo changes the local clock only. A networked bet always keeps the
  // host deadline, even when its animation finishes first.
  const endAt=r=>r.at+R.length(r)/(r.speed || 1);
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
    // A native dialog blocks Map and Controls even when opened non-modally.
    // Put the cabinet above the scene and below the rest of the HUD.
    const stage=document.getElementById("stage"),dialog=document.createElement("div");
    dialog.hidden=true;dialog.tabIndex=-1;dialog.setAttribute("role","dialog");
    dialog.id="den-news";
    // Only focus Spin on sitting down (focusSeat). Inserting the hidden cabinet must leave Menu focus alone.
    dialog.innerHTML='<section hidden aria-label="Paytable"><header><h2></h2><button>Close</button></header><article></article></section>'+
      '<footer><div class="news-ledger"><span><b></b><small></small></span><output aria-live="polite"></output>'+
      '<button class="news-watch" hidden>Watch</button>'+
      '<button class="news-recent" aria-label="Recent plays"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v6l4 2"/></svg>Recent</button>'+
      '<button class="news-fast" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 5 7 7-7 7m9-14 7 7-7 7"/></svg>Turbo</button></div>'+
      '<div class="news-paths" role="group" aria-label="Board choices" hidden></div>'+
      '<div class="news-keys"><button>Paytable</button><div role="group" aria-label="Bet in chips"><button></button><button></button><button></button></div><button class="news-spin primary">Spin</button><button>Leave</button></div>'+
      '<button class="news-action primary" aria-keyshortcuts="Space" hidden></button></footer>';
    const [rules,spin,leave]=dialog.querySelectorAll(".news-keys > button");
    const options=dialog.querySelector(".news-paths"),routes=options.children;
    const prices=dialog.querySelectorAll(".news-keys div button");
    const book=dialog.querySelector("section"),footer=dialog.querySelector("footer");
    const back=book.querySelector("button"),recent=footer.querySelector(".news-recent"),fast=footer.querySelector(".news-fast");
    let returnKey=rules,turbo=false;
    // Only this visit's five most recent completed player wagers. Free
    // finishes share the original stake and contribute just one entry.
    const history=[];
    let recorded=0,fastRound=0;
    const remember=(machine,r)=>{
      recorded=r.at;
      if(history.length===5)history.pop();
      const stars=player?.round.at===r.at && !player.auto && !player.active?" · "+grade(player):"";
      history.unshift({machine,bet:r.bet,summary:B.reason(machine,r)+" · "+netResult(r)+stars});
    };
    const recentList=()=>{
      if(!history.length)return "<p>Your last five completed plays will appear here for this visit.</p>";
      let html="<ol>";
      for(const {machine,bet,summary} of history){
        html+='<li><span>'+machine.title+'</span><b>'+bet+' chips</b><small>'+summary+'</small></li>';
      }
      return html+"</ol>";
    };
    // Reserve the tallest set of controls seen at this size. Hiding
    // choices for a free play must not move the camera mid-round.
    let deckHeight=0,viewW=0,viewH=0,banner=0;
    const fitDeck=()=>{
      if(dialog.hidden)return;
      if(viewW!==innerWidth || viewH!==innerHeight){
        viewW=innerWidth;viewH=innerHeight;deckHeight=0;
      }
      banner=dialog.offsetTop;
      const height=viewH-banner-footer.offsetTop;
      if(height>deckHeight){
        deckHeight=height;
        stage.style.setProperty("--slot-clear",deckHeight+10+"px");
      }
    };
    const deckSize=new ResizeObserver(fitDeck);
    deckSize.observe(footer);deckSize.observe(dialog);
    let display=null,path=0;
    const source=footer.querySelector("b"),balance=footer.querySelector("small"),result=footer.querySelector("output");
    document.getElementById("minimap").before(dialog);
    // Hold only the seated player's presentation. The shared clock can
    // finish the opening and bank the finale while they are still playing.
    let player=null;
    const action=footer.querySelector(".news-action"),watch=footer.querySelector(".news-watch");
    const playStatus=()=>{
      const a=player,go=a.type==="cue" && a.ready && !a.release;
      action.textContent=a.verb;
      action.toggleAttribute("data-hit",go || a.release && a.success);
      action.toggleAttribute("data-miss",a.release && !a.success);
      // Keep the pad on the action through each reveal. Watch is opt-in.
      action.setAttribute("aria-disabled",!!a.release);
      const turn=a.turn+Number(!a.release);
      result.textContent=turn+"/3 · "+(a.feedback || (go?"GO!":a.prompt));
    };
    const press=()=>{
      if(!player?.active || !book.hidden || !sameAccount() || player.release)return;
      player.press(performance.now());
      playStatus();
    };
    action.onclick=press;
    const grade=a=>"★ "+a.score+"/"+a.max;
    const syncBonus=(t,calm)=>{
      const round=state.rounds[game.id];
      const next=player?.round.offer && round?.serial===player.round.serial+1 && round.route>=0;
      let changed=false;
      if(player && player.round.at!==round?.at && !next){
        player=null;changed=true;
      }
      if(player?.active){
        const release=player.release,ready=player.ready;
        player.tick(performance.now());
        if(player.active){
          if(release!==player.release || ready!==player.ready)playStatus();
          return;
        }
        status=grade(player);
        if(!player.round.offer)status+=" · "+netResult(player.round);
        changed=true;
      }
      // After settlement a rejoin omits mine. The matching free finish
      // still belongs to the opening we are playing at this seat.
      if(loaded && round?.seals===7 && player?.round.at!==round.at && !player?.auto &&
          (next || state.mine===game.id && state.until===endAt(round) && t<state.until)){
        const age=(t-round.at)*(round.speed || (link && fastRound===round.at?2:1));
        if(age>=round.baseMs+F.intro){
          player=BL.pokerSlotBonuses.challenge(game,round,calm,next?player:null);
          cancel();changed=true;
          if(book.hidden && document.activeElement===document.body)dialog.focus({preventScroll:true});
        }
      }
      if(changed)refresh();
    };
    watch.onclick=()=>{
      player.auto=true;player.active=false;
      const round=state.rounds[game.id];
      const running=busy(round,now());
      if(!running && !round.offer){player.round=round;player.ended=performance.now();}
      status=running?display.progress+"…":B.reason(game,round)+" · "+netResult(round);
      dialog.focus({preventScroll:true});refresh();
    };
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
    const busy=(round,t)=>round && t<endAt(round);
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
      if(playing && state.mine===game.id && state.until===endAt(round))stake=round.lines-1;
      const shown=playing?round.lines-1:stake;
      const bet=game.bets[shown],board=game.board;
      const playingBonus=!!player?.active;
      locked=!!(playingBonus || t<state.until || busy(round,t));
      if(!playingBonus && (document.activeElement===action || document.activeElement===watch))dialog.focus({preventScroll:true});
      dialog.toggleAttribute("data-challenge",playingBonus);
      action.hidden=watch.hidden=!playingBonus;
      fast.hidden=recent.hidden=playingBonus;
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
      fast.disabled=!!(blocked || waiting);
      recent.disabled=!!(locked || waiting || pending || state.pending);
      fast.title=link?"Faster animation · Next play follows the host clock":"Double speed for practice rounds";
      options.hidden=board.choices===1 || !!free;
      // The bank can settle while the reels are still moving. Show the
      // debit on both counters until our result is revealed. A pending
      // cash-out or a held bonus has not been added to the balance yet.
      if(loaded){
        let visible=chips;
        if(playingBonus && shownChips!==null)visible=shownChips;
        else if(own && t<state.until && !state.pending && !own.offer)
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
        !locked && waiting?"Free round starting…":status || B.preview(game,path,bet);
      for(let i=0;i<prices.length;i++){
        prices[i].disabled=blocked || waiting || game.bets[i]>chips;
        prices[i].setAttribute("aria-pressed",i===shown);
      }
      for(let i=0;i<routes.length;i++){
        routes[i].disabled=blocked || waiting;
        routes[i].setAttribute("aria-pressed",path===i);
      }
      const progress=round?.seals===7 && (t-round.at)*(round.speed || 1)>=round.baseMs?"Bonus":display.progress;
      spin.textContent=free?"Play free":locked?progress:display.action;
      spin.setAttribute("aria-label",free?"Play free round":locked?progress:(display.action==="Spin"?"":display.action+" · ")+"Spin for "+bet+" chips");
      if(free)spin.dataset.cost="Start now";
      else if(!locked)spin.dataset.cost=bet+" chips";
      else delete spin.dataset.cost;
      const playingKey=document.activeElement===spin;
      spin.disabled=blocked || (!free && (waiting || chips<bet));
      // Keep keyboard play on the cabinet through a spin. A result arriving
      // while the player is using another panel must leave focus there.
      if(playingKey && spin.disabled)dialog.focus({preventScroll:true});
      if(!spin.disabled && document.activeElement===dialog)spin.focus({preventScroll:true});
      if(playingBonus)playStatus();
      if(!blocked && !waiting && chips<bet){
        const hint=stake?"Lower bet":chips<R.machines[0].bets[0]?"Visit the casino cashier":"Try a cheaper tower";
        result.textContent=(status?status+" · ":"")+hint;
      }
    };
    const toggle=key=>{
      if(book.hidden){
        const bet=state.rounds[game.id]?.offer?state.rounds[game.id].bet:game.bets[stake];
        returnKey=key===recent?recent:rules;
        book.setAttribute("aria-label",key===recent?"Recent plays":"Paytable");
        book.querySelector("h2").textContent=key===recent?"Recent plays":game.title;
        book.querySelector("article").innerHTML=key===recent?recentList():'<strong>'+bet+' chips per start</strong>'+B.table(game,path,bet,display.labels);
        book.scrollTop=0;
      }
      book.hidden=!book.hidden;
      refresh();
      footer.inert=!book.hidden;
      if(!dialog.hidden)(book.hidden?player?.active?dialog:returnKey:back).focus({preventScroll:true});
    };
    // Pointer-opened HUD panels hand focus back to the scene on close.
    // While seated, route that handoff to the active cabinet control.
    const canvas=document.getElementById("scene");
    const focusSeat=()=>{
      const target=!book.hidden?back:player?.active?action:spin.disabled?dialog:spin;
      target.focus({preventScroll:true});
    };
    const close=()=>{
      if(dialog.hidden)return;
      canvas.removeEventListener("focus",focusSeat);
      release(avatar);player=null;
      dialog.hidden=true;stage.style.removeProperty("--slot-clear");
      if(!book.hidden)toggle();
      shownChips=null;showChips();
      if(avatar.camp.seat?.place?.slot===game)people.standPlayer(avatar);
      game=null;cancel();seatedCamera=null;pilot.controls.reset();pilot.setActive(true);
    };
    const select=next=>{
      if(next===undefined || locked || pending || !loaded || state.pending || state.choice)return;
      if(state.rounds[game.id]?.offer || !R.valid(game.board,next))return;
      path=next;status="";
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
      status="";
      pilot.controls.reset();pilot.setActive(false);
      refresh();dialog.hidden=false;deckHeight=0;fitDeck();
      canvas.addEventListener("focus",focusSeat);
      focusSeat();
      return true;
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
        if(turbo && link && state.mine===game.id && state.until===endAt(round))fastRound=round.at;
        status=display.progress+"…";
      }
      if(next.pending || next.choice || t<state.until || busy(round,t))pending=0;
      refresh();
    };
    const practiceResult=(id,round)=>{
      practice.rounds[id]=round;practice.mine=id;practice.until=endAt(round);
      practice.choice=round.offer?id:null;
      // Save the full automatic result even if the player leaves early.
      practice.chips=round.offer?practice.chips:saved();
      if(state===practice){
        receive(practice);
        if(!game)showChips();
      }
    };
    const pull=()=>{
      if(spin.disabled || dialog.hidden || !sameAccount())return;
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
          if(turbo){
            round.speed=2;
            if(round.offer)round.offer=endAt(round)+1750;
          }
          autoFinish=round.offer?R.advance(game,round,round.offer):null;
          save(practice.chips+(autoFinish || round).win);
          practiceResult(id,round);
        }else{pending=0;receive(practice);}
      }
    };
    rules.onclick=back.onclick=toggle;
    recent.onclick=()=>toggle(recent);
    fast.onclick=()=>{
      turbo=!turbo;
      fast.setAttribute("aria-pressed",turbo);
      spin.focus();
    };
    for(let i=0;i<prices.length;i++){
      prices[i].onclick=()=>{stake=i;status="";refresh();spin.focus();};
    }
    spin.onclick=pull;leave.onclick=close;
    // Match poker's first-person seat. Positive yaw looks right, positive pitch looks up.
    const look=(yaw,pitch)=>{
      turn=BL.math.clamp(turn+yaw,-2.4,2.4);
      tilt=BL.math.clamp(tilt+pitch,-.85,.85);
    };
    dialog.onkeydown=e=>{
      e.stopPropagation();
      if(e.metaKey || e.ctrlKey || e.altKey)return;
      if(e.key==="Escape"){
        e.preventDefault();
        if(!e.repeat){if(book.hidden)close();else toggle();}
        return;
      }
      if(!book.hidden)return;
      if(e.key==="ArrowLeft")look(-.12,0);
      else if(e.key==="ArrowRight")look(.12,0);
      else if(e.key==="ArrowUp")look(0,.08);
      else if(e.key==="ArrowDown")look(0,-.08);
      else if(e.key==="Home")turn=tilt=0;
      else if(e.key===" " && (e.target===dialog || e.target===spin || e.target===action)){
        if(!e.repeat){
          if(player?.active)press();
          else if(e.target!==action)pull();
        }
      }else return;
      e.preventDefault();
    };
    const disconnect=()=>{
      practiceBeat=-1;player=null;
      link?.close();link=null;mode="";account=null;pending=0;loaded=false;
      history.length=0;recorded=fastRound=0;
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
    let pressed=null,pressedTurn=0;
    const cancel=()=>{pointer=handle=handleRound=pressed=null;pullDepth=0;};
    dialog.onpointerdown=e=>{
      if(pointer!==null || e.button!==0 || !e.isPrimary){if(!e.isPrimary)cancel();return;}
      if(book.hidden?e.target!==dialog:book.contains(e.target) || e.target===rules)return;
      // Capture outside taps on the dialog itself. The release dismissing
      // the paytable cannot click a newly enabled control underneath it.
      dialog.setPointerCapture(e.pointerId);pointer=e.pointerId;px=e.clientX;py=e.clientY;drag=0;
      pressed=player?.active?player:null;pressedTurn=pressed?.turn;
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
      if(pressed || player?.active){
        if(pressed!==player || !player.active || pressedTurn!==player.turn || !seatedCamera)return;
        renderer.ray(e.clientX,e.clientY,seatedCamera,ray);
        if(M.onGlass(machines[game.index],ray,screen)){
          const y=screen.y*592/display.boardH,x=screen.x;
          if(y>=405 && y<=493 && x>=51 && x<=717)press();
        }
        return;
      }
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
    dialog.ondblclick=e=>{if(e.target===dialog && !player?.active)turn=tilt=0;};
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
      const topGap=innerWidth<=innerHeight?74:6;
      const a=Math.max(.08,1-2*(banner+topGap)/innerHeight);
      const b=Math.max(.08,1-2*(deckHeight+12)/innerHeight);
      const span=top-bottom,s=Math.sin(span),f=(a+b)*Math.cos(span);
      const fit=2*s/(f+Math.sqrt(f*f+4*a*b*s*s));
      const width=machines[game.index].lever?1.29:1.14;
      const k=Math.max(fit,width*innerHeight/innerWidth);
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
      if(game)syncBonus(t,calm);
      const mine=state.mine??(player?game.id:null);
      if(!player?.active && loaded && mine && t>=state.until && !state.pending){
        const own=state.rounds[mine];
        if(own && !own.offer && own.at!==recorded && state.until===endAt(own))remember(R.byId.get(mine),own);
      }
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
        const motion=age*(round?.speed || 1);
        const hit=running && motion<910 && !calm;
        m.reach=hit?ease((motion-20)/275)*(1-ease((motion-550)/360)):0;
        m.press=hit?ease((motion-285)/110)*(1-ease((motion-485)/115)):0;
        m.button.position.y=M.pad.y-M.pad.travel*m.press;
        if(m.game===game)pose(avatar,game);
        const demo=m.demo && !running && game!==m.game?m.demo:null;
        const pool=state.meters?.[m.game.id]??round?.pool??m.game.seed;
        if(demo)demo.before=demo.pool=pool;
        const own=m.game===game,skill=own && player?.active?player:null;
        const play=skill?skill.round:demo || round;
        let ms=demo?demo.age:motion;
        if(round && link && own && fastRound===round.at){
          const duration=R.length(round);
          // Hold the final stop until the host unlocks the payout.
          if(age<duration)ms=Math.min(2*age,duration-1);
        }
        if(skill){
          ms=skill.age(performance.now());
        }else if(own && player?.ended && player.round.at===play?.at){
          // Never rewind to an earlier stop or lose the total to a host
          // deadline that passed while the player was making a move.
          ms=Math.max(play.duration-1,Math.min(ms,play.duration+performance.now()-player.ended));
        }
        light(m,elapsed,ms,play,calm);
        if(m.lever){
          const stroke=play && !calm?ease(ms/360)*(1-ease((ms-425)/540)):0;
          const target=.09+.84*Math.max(stroke,m===handle?pullDepth:0);
          // Keep a hand-pulled rod down until the shared stroke catches
          // up. A short or cancelled drag springs back without a spin.
          const held=own && (pending || hit && motion<360);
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
          }else if(m.game.board.kind==="pegs" || m.game.board.kind==="draw"){
            const pegs=m.game.board.kind==="pegs";
            const fraction=Math.min(1,Math.max(0,(ms-380)/(base-550)));
            step=pegs?ms<380?0:Math.min(6,1+Math.floor(6*fraction)):Math.floor(6.55*fraction);
          }else if(play.feature && ms>=R.reelTime(n)){
            const phase=ms-R.reelTime(n);
            message=m.game.board.kind==="free"?(phase<R.bonusTime?"Free spin 1 of 2":"Free spin 2 of 2"):features[m.game.board.kind];
            step=n+1+Math.floor(phase/450);
          }else if(m.game.board.strips || play.pick===undefined){
            const classic=m.game.id==="obituary" || play.pick===undefined;
            step=Math.max(0,Math.min(n,1+Math.floor((ms-(classic?910:990))/(classic?350:265))));
            if(play.correction && ms>=base-280)step++;
          }
          if(own && link && running && ms===duration-1 && fastRound===play.at)message="Waiting for host…";
          if(!skill && own && message && running && status!==message){status=message;refresh();}
          if(ms>=duration)step=255;
          if(step!==stages[i]){
            stages[i]=step;
            if(ms<duration){
              const bonus=play.seals===7 && ms>=play.baseMs;
              audio.slot(place,step>n+1?1+(step-1)%n:step,own,!!demo,bonus);
            }
            else if(ms<duration+250 && play.win>play.bet)
              audio.slot(place,play.symbol===8?-2:-1,own,!!demo,play.seals===7);
          }
        }
        // A skipped lift can reach the floor before the idle screens are
        // painted. Leave those to the lift queue, but show live play at once.
        if(!m.display.surface.version && !own && !running)continue;
        m.display.paint(play,ms,calm,dist<100,own?path:-1,own?stake+1:0,pool,play?.offer?Math.max(0,play.offer-t):0,skill);
      }
      if(locked && !player?.active && game && t>=state.until && !busy(state.rounds[game.id],t)){
        const round=state.rounds[game.id];
        if(round && mine===game.id && state.until===endAt(round)){
          status=round.offer?"":B.reason(game,round)+" · "+netResult(round);
          if(player?.ended && !player.auto && player.round.at===round.at)status+=" · "+grade(player);
        }else status="Ready";
        refresh();
      }
    };
    return {show,close,update,reserved,pose,release,get balance(){return shownChips;},get open(){return !dialog.hidden;},dispose(){deckSize.disconnect();close();disconnect();dialog.remove();}};
  };
  BL.pokerSlotPlay={create};
})();
