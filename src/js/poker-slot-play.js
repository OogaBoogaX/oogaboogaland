// One game link for B2. Spectators and the player watch the same curved
// screen on the host clock. Only the seated controls show a balance.
(()=>{
  "use strict";
  const BL=window.BL,M=BL.pokerSlotMachine,R=BL.pokerSlotRules;
  const create=(machines,audio,pilot,avatar,people,renderer,saved,save,changed)=>{
    const dialog=document.createElement("dialog");
    dialog.id="den-news";
    dialog.innerHTML='<section hidden></section>'+
      '<footer><div class="news-ledger"><span></span><output aria-live="polite"></output></div>'+
      '<div class="news-paths" role="group" aria-label="Payline" hidden><button></button><button></button><button></button></div>'+
      '<div class="news-keys"><button>Paytable</button><div role="group" aria-label="Bet in chips"><button></button><button></button><button></button></div><button autofocus>Spin</button><button>Leave</button></div></footer>';
    const [rules,spin,leave]=dialog.querySelectorAll(".news-keys > button");
    const options=dialog.querySelector(".news-paths"),routes=options.children;
    const prices=dialog.querySelectorAll(".news-keys div button");
    const book=dialog.querySelector("section");
    let display=null,path=0;
    const balance=dialog.querySelector("span"),result=dialog.querySelector("output");
    document.body.append(dialog);
    const practice={rounds:{},chips:0,until:0,mine:null};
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
      return machine===game || round && now()-round.at<=10000;
    };
    const refresh=()=>{
      if(!game)return;
      const t=now(),chips=state.chips,round=state.rounds[game.id],own=state.rounds[state.mine];
      const bet=game.bets[stake];
      locked=!!(t<state.until || busy(round,t));
      dialog.toggleAttribute("data-spinning",locked);
      const blocked=locked || pending!==0 || state.pending || !book.hidden || !loaded;
      const visible=own && t<state.until && !state.pending?chips-own.win:chips;
      balance.textContent=loaded?(link?"Cashier":"Practice")+" · "+M.money(visible)+" chips":link?.state==="closed"?"":"Checking chips…";
      result.textContent=link?.state==="closed"?"Account changed. Reload to play.":state.pending && !locked?"Settling…":status;
      for(let i=0;i<prices.length;i++){
        prices[i].disabled=blocked || game.bets[i]>chips;
        prices[i].setAttribute("aria-pressed",i===stake);
        routes[i].disabled=blocked;
        routes[i].setAttribute("aria-pressed",i===path);
      }
      spin.textContent=locked?display.progress:display.action;
      spin.setAttribute("aria-label",locked?display.progress:display.action+" · Spin for "+bet+" chips");
      spin.disabled=blocked || chips<bet;
      if(!blocked && chips<bet){
        const hint=stake?"Lower bet":chips<R.machines[0].bets[0]?"Visit the casino cashier":"Try a cheaper tower";
        result.textContent=status+" · "+hint;
      }
    };
    const toggle=()=>{
      if(book.hidden){
        const bet=game.bets[stake];
        book.querySelector("strong").textContent=bet+" chips per play";
        book.querySelector("[data-jackpot]").textContent=(bet*game.tickets/10000)+"%";
        for(const prize of book.querySelectorAll("[data-pay]")){
          const factor=Number(prize.dataset.pay);
          prize.textContent=factor+"×  ·  "+M.money(factor*bet)+" chips";
        }
        book.scrollTop=0;
      }
      book.hidden=!book.hidden;
      rules.textContent=book.hidden?"Paytable":"Back";refresh();
    };
    const close=()=>{
      if(!dialog.open)return;
      dialog.close();
      if(!book.hidden)toggle();
      if(avatar.camp.seat?.place?.slot===game)people.standPlayer(avatar);
      game=null;pointer=null;pilot.controls.reset();pilot.setActive(true);
    };
    const show=selected=>{
      game=selected;stake=0;turn=tilt=0;
      if(!link)practice.chips=saved();
      else if(loaded && sameAccount() && !state.pending && link.send({t:"read"})){loaded=false;pending=Date.now();}
      display=machines[game.index].display;
      path=state.rounds[game.id]?.path??0;
      const n=game.line.length;
      dialog.dataset.kind=display.kind;
      options.hidden=!display.paths;
      for(let i=0;i<prices.length;i++){
        prices[i].textContent=game.bets[i];
        prices[i].setAttribute("aria-label","Bet "+game.bets[i]+" chips");
        routes[i].textContent=display.paths?.[i]??"";
      }
      const rail=display.kind==="rail",single=display.kind==="orbit" || display.kind==="dial";
      const target=rail?"in the center column":single?"in the circles":"on the outlined line";
      const instruction="Match "+n+" "+target;
      const choice=display.paths?" Choose a route before playing. Only that route pays. Each route has the same odds.":"";
      dialog.setAttribute("aria-label",game.title);
      const payouts=[7,5,1,4,2,3,6,0].map(k=>'<dt>'+display.labels[k]+' <small>'+game.weights[k]/10000+'%</small></dt><dd data-pay="'+R.pay[k]+'"></dd>').join("");
      book.innerHTML='<h2>'+game.title+'</h2><strong></strong><p>'+instruction+'.'+choice+' One play in eight repeats the last stop for free. Only the final result pays.</p>'+
        '<dl><dt>'+n+' stars <small data-jackpot></small></dt><dd>Jackpot</dd>'+payouts+'</dl>'+
        '<p>Returns include your bet. 2% of every bet goes to this jackpot. A line of stars pays all whole chips in the pot. The fraction rolls over with the '+M.money(game.seed/100)+' starting chips. Other prizes leave it growing.</p>'+
        '<p>Jackpot odds per spin are '+game.bets.map(b=>b*game.tickets).join(', ')+' in a million at bets of '+game.bets.join(', ')+' respectively. At the minimum bet '+((game.profit+game.tickets*game.bets[0])/10000).toFixed(3)+'% of spins finish ahead. Long-run return including the progressive is 96%. Casino chips have no cash value.</p>';
      status=instruction;
      pilot.controls.reset();pilot.setActive(false);
      refresh();dialog.showModal();return true;
    };
    const receive=next=>{
      const settled=state.pending==="cash" && !next.pending;
      if(!loaded && Number.isSafeInteger(next.chips))pending=0;
      state=next;loaded=mode==="rail" || Number.isSafeInteger(next.chips);
      if(settled)changed();
      if(!game){pending=0;return;}
      const round=state.rounds[game.id],t=now();
      if(busy(round,t)){path=round.path??0;status=display.progress+"…";}
      if(next.pending || t<state.until || busy(round,t))pending=0;
      refresh();
    };
    const pull=()=>{
      if(spin.disabled || !dialog.open || !sameAccount())return;
      const {id}=game,last=state.rounds[id],serial=last?.serial??0;
      const bet=game.bets[stake];
      pending=Date.now();status="Spinning…";refresh();
      if(link){
        if(!link.send({t:"spin",id,bet,serial,path})){
          pending=0;loaded=false;status="Reconnecting…";refresh();
        }
      }else{
        practice.chips=saved();
        if(practice.chips>=bet){
          const round=R.spin(game,last?.pool??game.seed,bet,serial+1,Date.now(),undefined,path);
          practice.rounds[id]=round;practice.mine=id;practice.until=round.at+R.length(round);
          save(practice.chips+round.win-bet);
          practice.chips=saved();changed();
        }else pending=0;
        receive(practice);
      }
    };
    rules.onclick=toggle;
    for(let i=0;i<prices.length;i++){
      prices[i].onclick=()=>{stake=i;refresh();spin.focus();};
      routes[i].onclick=()=>{path=i;status="Match "+game.line.length+" on "+display.paths[i];refresh();spin.focus();};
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
      link?.close();link=null;mode="";account=null;pending=0;loaded=false;
    };
    // Use the same eye offset as a poker seat. A drag looks round. Project
    // the physical buttons on release so a tap still works after a turn.
    const screen={};
    const deck=machines.map(m=>[-.45,-.17,.045,.377].map(x=>m.place.point(x*2.15,.49)));
    let pointer=null,px=0,py=0,turn=0,tilt=0,drag=0;
    dialog.onpointerdown=e=>{
      if(pointer!==null || e.button!==0 || !e.isPrimary)return;
      if(book.hidden?e.target!==dialog:book.contains(e.target) || e.target===rules)return;
      // Capture outside taps on the dialog itself. The release dismissing
      // the paytable cannot click a newly enabled control underneath it.
      dialog.setPointerCapture(e.pointerId);pointer=e.pointerId;px=e.clientX;py=e.clientY;drag=0;
    };
    dialog.onpointermove=e=>{
      if(pointer!==e.pointerId)return;
      drag+=Math.hypot(e.clientX-px,e.clientY-py);
      if(drag>8 && book.hidden)look((e.clientX-px)*.004,(py-e.clientY)*.004);
      px=e.clientX;py=e.clientY;
    };
    dialog.onpointerup=e=>{
      if(pointer!==e.pointerId || drag>8 || !game)return;
      if(!book.hidden){toggle();rules.focus();return;}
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
    dialog.onpointercancel=dialog.onlostpointercapture=e=>{if(e.pointerId===pointer)pointer=null;};
    dialog.ondblclick=e=>{if(e.target===dialog)turn=tilt=0;};
    const view=(camera,p)=>{
      const facing=avatar.root.rotation.y=machines[game.index].seat.yaw;
      const eye=camera.position,aim=camera.target;
      eye.x=p.x+.24*Math.sin(facing);eye.z=p.z+.24*Math.cos(facing);
      eye.y=p.y+.85*avatar.traits.height;
      aim.x=eye.x+Math.sin(facing-turn);aim.z=eye.z+Math.cos(facing-turn);
      const bottom=Math.atan2(M.floor+1.1-eye.y,1.52);
      const top=Math.atan2(M.floor+1.1+2.1*machines[game.index].place.rise-eye.y,1.52);
      aim.y=eye.y+Math.tan((top+bottom)*.5-.08+tilt);
      camera.orthoMix=0;camera.up=null;
      camera.fov=Math.max(top-bottom+.245,2*Math.atan(.99*innerHeight/innerWidth));
    };
    const update=(camera,calm,elapsed)=>{
      const p=avatar.root.position;
      if(game && avatar.camp.seat?.place?.slot!==game)close();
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
      for(let i=0;i<machines.length;i++){
        const m=machines[i],place=m.place,round=state.rounds[m.game.id];
        const dist=(p.x-place.x)**2+(p.z-place.z)**2+(feet-M.floor)**2,age=round?Math.max(0,t-round.at):0;
        const running=busy(round,t);
        if(!calm && m.beacon)m.beacon.rotation.y=elapsed*(running?10:1.3);
        const demo=m.demo && !running && game!==m.game?m.demo:null;
        if(demo)demo.before=demo.pool=round?.pool??m.game.seed;
        const play=demo || round,ms=demo?demo.age:age,own=m.game===game;
        if(play){
          const n=m.game.line.length,serial=demo?-demo.serial-1:play.serial;
          const duration=R.length(play);
          if(serials[i]!==serial){
            serials[i]=serial;stages[i]=0;
            if(ms<450)audio.slot(place,0,own,!!demo);
          }
          let step=Math.max(0,Math.min(n,1+Math.floor((ms-910)/350)));
          if(play.correction && ms>=duration-280)step++;
          if(ms>=duration)step=n+2;
          if(step!==stages[i]){
            stages[i]=step;
            if(ms<duration)audio.slot(place,step,own,!!demo);
            else if(ms<duration+250 && play.win>play.bet)
              audio.slot(place,play.symbol===8?-2:-1,own,!!demo);
          }
        }
        m.display.paint(play,ms,calm,dist<100,own?path:-1);
      }
      if(locked && game && t>=state.until && !busy(state.rounds[game.id],t)){
        const round=state.rounds[game.id];
        if(round && state.mine===game.id && state.until===round.at+R.length(round)){
          const delta=round.win-round.bet;
          status=delta===0?"Stake returned":(delta>0?"Net +":"Net −")+M.money(Math.abs(delta));
        }else status="Ready";
        refresh();
      }
    };
    return {show,close,update,reserved,get open(){return dialog.open;},dispose(){close();disconnect();dialog.remove();}};
  };
  BL.pokerSlotPlay={create};
})();
