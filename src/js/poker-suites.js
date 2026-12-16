// Room membership, door leaves and the single hosted game a visitor chooses to follow.
(() => {
  "use strict";
  const BL=window.BL;
  const create=(basement,hud,returnToDoor,place)=>{
    const rooms=BL.pokerBasement.suites,net=BL.net,dialog=document.getElementById("den-suite");
    const title=dialog.querySelector("h3"),body=dialog.querySelector("[data-suite-body]"),status=dialog.querySelector("[role=status]");
    const views=rooms.map(()=>({available:true,revision:0,generation:0})),close=dialog.querySelector("[data-suite-close]");
    const linkPattern=/#suite=(\d+)-(\d+)-([A-Za-z0-9_-]{43})$/;
    let invitation=linkPattern.exec(location.hash);
    // A deep link selects the approach. Access still comes from the lock.
    let arrival=rooms.find(q=>q.place===place);
    if(invitation)history.replaceState(history.state,"",location.pathname+location.search);
    let inside=-1,active=-1,live=null,atTable=false,lastState="";
    const element=(tag,text,parent=body)=>{
      const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;
    };
    const button=(label,run,parent)=>{
      const b=element("button",label,parent);
      b.type="button";b.onclick=()=>{try{run();}catch(error){status.textContent=error.message;}};
    };
    const field=(label,type,value)=>{
      const n=element("input","");n.type=type;n.placeholder=label;n.setAttribute("aria-label",label);n.value=value;return n;
    };
    const command=(op,arg)=>{
      if(net.state.room!=="live"){status.textContent="Sign in to the shared room first.";return;}
      net.suiteCommand(op,active,views[active].generation,arg);
    };
    let leave=null;
    const stop=()=>{
      leave=null;
      live?.dispose();live=null;lastState="";active=-1;atTable=false;body.replaceChildren();status.textContent="";
      if(dialog.open)dialog.close();
    };
    const stand=closing=>{
      if(live && (live.playing || live.asked || live.tables[0].snapshot().seats.some(s=>s?.id===live.identity)))live.action("stand");
      if(closing)stop();
    };
    const requestStand=closing=>{
      const s=live?.tables[0].snapshot(),mine=s?.seats.find(p=>p && p.id===live.identity);
      if(!mine?.inHand || !live.tables[0].playing){stand(closing);return;}
      leave={hand:s.hand,closing};table();
    };
    const dismiss=()=>{
      if(leave){leave=null;table();}
      else requestStand(true);
    };
    const cancel=e=>{e.preventDefault();dismiss();};
    close.addEventListener("click",dismiss);dialog.addEventListener("cancel",cancel);
    const table=()=>{
      if(!live || !dialog.open)return;
      const s=live.tables[0].snapshot(),mine=s.seats.find(p=>p && p.id===live.identity);
      if(leave && (!mine || s.hand!==leave.hand))leave=null;
      const key=[!!leave,s.version,live.connection,live.looking,live.host,live.setup?.awaiting,live.purse,live.busy,live.asked,live.departing,s.phase,s.turn].join("/");
      if(key===lastState)return;
      lastState=key;body.replaceChildren();
      if(!live.connected || !live.setup){element("p",live.connection==="failed"?"Table unavailable":"Connecting to the table…");return;}
      if(leave){
        element("p",BL.pokerHud.leaveWarning(mine,live.tables[0].playing));
        button("Stay at table",()=>{leave=null;table();});
        body.lastElementChild.focus();
        button(live.tables[0].playing && !mine.folded?"Fold and leave":"Leave table",()=>{
          const closing=leave.closing;leave=null;stand(closing);if(!closing)table();
        });
        return;
      }
      const cards=list=>list.filter(Number.isInteger).map(BL.pokerRules.cardName).join(" ");
      const act=(name,value)=>live.action(name,value,s.version);
      element("p","Blinds "+s.blinds.join(" / ")+" · Pot "+s.pot+" · "+s.phase);
      if(s.board.length)element("p","Board  "+cards(s.board));
      if(mine && cards(mine.cards))element("p","Your cards  "+cards(mine.cards));
      const row=element("div","");
      s.seats.forEach((p,i)=>{
        if(!p && i<BL.pokerRules.SUITE_SEATS && !mine && !live.asked)button("Sit "+(i+1),()=>act("seat",{seat:i,plan:"look"}),row);
        else if(p)element("span",(s.turn===i?"▶ ":"")+p.name+" · "+p.stack+(p.folded?" folded":""),row);
      });
      if(live.asked)element("p","Your seat is reserved for the next hand.");
      if(!mine)return;
      if(live.host && live.setup.awaiting){
        const setup=live.setup;
        element("p","Open with "+BL.pokerRules.BLINDS[setup.blinds].join(" / ")+" blinds and a "+setup.stack+" chip buy-in.");
        button("Open table",()=>act("setup",{...setup,bots:0}));
      }else if(live.looking){
        const n=field("Buy-in","number",Math.min(live.purse,live.setup.stack));
        n.min=1;n.max=live.setup.stack;element("p","Available chips  "+live.purse);
        button("Buy in",()=>{if(n.reportValidity())act("post",n.valueAsNumber);});
      }else if(s.legal && !live.busy){
        const l=s.legal,actions=element("div","");
        button("Fold",()=>act("fold"),actions);button(l.check?"Check":"Call "+l.call,()=>act("call"),actions);
        if(l.canRaise){
          const x=field("Raise to","number",Math.min(l.min,l.max));x.min=Math.min(l.min,l.max);x.max=l.max;x.step=l.step;
          button("Raise",()=>{if(x.reportValidity())act("raise",x.valueAsNumber);});
        }
      }else if(!live.looking && !live.departing){
        const out=mine.state==="sittingOut";
        button(out?"Return":"Sit out",()=>act(out?"back":"sitout"));
      }
      button("Stand up",()=>requestStand(false));
    };
    const render=()=>{
      if(active<0 || !dialog.open)return;
      const view=views[active];
      title.textContent=rooms[active].name+" · P"+(active+1)+" · "+(view.available?"Available":"Private");
      if(atTable && live){table();return;}
      body.replaceChildren();
      if(!net.state.me || net.state.room!=="live"){element("p","Sign in to reserve a room or redeem an invitation.");return;}
      if(view.available){button("Start private session",()=>command("claim"));return;}
      if(!view.admitted){
        button("Request entry",()=>command("enter"));
        const token=field("Invitation link","text",invitation && +invitation[1]===active?invitation[0]:"");
        button("Redeem invitation",()=>{
          const m=linkPattern.exec(token.value.trim());
          if(!m || +m[1]!==active || +m[2]!==view.generation){status.textContent="This link belongs to a different session.";return;}
          command("redeem",m[3]);
        });
        return;
      }
      if(atTable){
        live=BL.pokerLive.createHosted(table,hud.toast,null,undefined,{name:"suite-p"+(active+1),index:BL.pokerRules.TABLES+active+(active>=4?4:0)});
        live.connect(0);return;
      }
      element("p",inside===active?"Walk back through this doorway to leave the suite.":"Walk through the doorway to enter. Approach the felt to play.");
      if(view.host){
        button("Create single-use invitation",()=>command("invite"));
        const account=field("Account, player name or invitation link","text","");
        const manage=op=>{
          const value=account.value.trim(),m=linkPattern.exec(value);
          if(op==="revoke" && m){command(op,m[3]);return;}
          const id=Number(value) || [...net.remotes.values()].find(r=>r.login.toLowerCase()===value.toLowerCase())?.id;
          if(Number.isSafeInteger(id) && id>0)command(op,id);
          else status.textContent="Enter an online player’s login or an account number.";
        };
        const actions=element("div","");
        button("Allow",()=>manage("allow"),actions);button("Revoke",()=>manage("revoke"),actions);
      }
      button("Leave session",()=>command("leave"));
    };
    const heard=msg=>{
      if(!msg){stop();for(const v of views){v.admitted=v.host=false;v.available=true;}return;}
      if(msg.index>=rooms.length)return;
      if(msg.error){if(dialog.open)status.textContent=msg.error;else hud.toast(msg.error);return;}
      if(msg.link && msg.index===active){
        const url=new URL("/"+rooms[active].zone,location.href);url.hash="suite="+active+"-"+msg.generation+"-"+msg.link;
        const input=field("Single-use invitation","text",url.href);input.readOnly=true;input.select();
        button("Copy link",()=>navigator.clipboard.writeText(input.value).then(()=>{status.textContent="Invitation copied.";},()=>input.select()));
      }else if(msg.confirmed){
        if(msg.confirmed==="redeem"){invitation=null;if(active===msg.index)command("enter");}
        else status.textContent="Guest access updated.";
      }else if(Number.isInteger(msg.revision)){
        const prev=views[msg.index];views[msg.index]=msg;
        if(msg.index===active){
          if(prev.admitted && !msg.admitted)stop();
          else if(!prev.admitted && msg.admitted){stop();hud.toast("Door open · walk into the suite.");}
          else if(prev.host!==msg.host || prev.generation!==msg.generation || prev.available!==msg.available)render();
        }
      }
    };
    const unsubscribe=net.subscribeSuites(heard);
    const half=BL.pokerSuiteArt.width/2;
    const distance=(q,x,z)=>(x-q.px)*q.dx+(z-q.pz)*q.dz;
    const aligned=(q,x,z)=>Math.abs((x-q.px)*q.dz-(z-q.pz)*q.dx)<half;
    const threshold=(x,z,r)=>{
      for(let i=0;i<rooms.length;i++){
        const q=rooms[i];
        if((inside<0 || inside===i) && Math.abs(distance(q,x,z))<r && aligned(q,x,z))return i;
      }
      return -1;
    };
    const near=(x,y,z)=>{
      if(Math.abs(rooms[0].y-y)>.5)return -1;
      if(inside>=0 && Math.abs(x-rooms[inside].x)<5 && Math.abs(z)<4.5)return inside;
      return threshold(x,z,2.2);
    };
    const use=(x,y,z)=>{
      const i=near(x,y,z);
      if(i<0)return false;
      active=i;atTable=inside===i && Math.abs(x-rooms[i].x)<5 && Math.abs(z)<4.5;
      dialog.showModal();render();return true;
    };
    const doorway=(x,floor,z)=>floor===rooms[0].y && threshold(x,z,2.5)>=0;
    // Keep movement probes side-effect free. Only a committed step changes
    // the room, and the other two openings are solid on its private side.
    const clear=(ax,az,bx,bz,y,feet)=>{
      if(y!==rooms[0].y)return true;
      for(let i=0;i<rooms.length;i++){
        const q=rooms[i],a=distance(q,ax,az),b=distance(q,bx,bz);
        if(!aligned(q,bx,bz))continue;
        if(inside>=0 && q.sign===rooms[inside].sign && i!==inside && b<.6 && b<a)return false;
        if(inside===i && a>0 && b<=0 && feet>q.y+1)return false;
        if(a>0 || b<=0)continue;
        if(net.state.room!=="live")return !net.state.me;
        const v=views[i];
        return feet<=q.y+1 && v.admitted && !v.available;
      }
      return true;
    };
    const select=i=>{
      if(inside===i)return;
      if(inside>=0){
        if(active===inside)stop();
      }
      inside=i;
    };
    const update=(x,y,z)=>{
      const onFloor=y>=rooms[0].y-.4 && y<BL.pokerGalleryLifts.top;
      const bay=x< -18?0:x>6?1:-1;
      if(arrival && (!onFloor || !aligned(arrival,x,z) || Math.abs(distance(arrival,x,z))>2.5))arrival=null;
      if(!onFloor || bay<0 || Math.abs(z)>=12 || x<rooms[0].x0 || x>rooms[1].x1)select(-1);
      else{
        if(inside<0 || inside%2!==bay){
          // The two other doors occupy the very same bay. Never switch
          // to a different grant just because its footprint also fits.
          const entry=threshold(x,z,2.5);
          select(entry<0?2+bay:entry);
          arrival=null;
        }
        if(net.state.room==="live" && !views[inside].admitted){
          returnToDoor(rooms[inside]);select(-1);
        }
      }
    };
    // The aquarium finishes preparing the door meshes before this step.
    const drawDoors=(x,z,dt,calm)=>{
      // The approach reveals the actual table through the arch. Crossing
      // locks that view until the player walks back through the same door.
      const pair=z<=-12?0:z>=12?4:2;
      for(let i=0;i<rooms.length;i++){
        const v=views[i],d=basement.suiteDoors[i];
        const shown=inside>=0 && i%2===inside%2?inside===i:i===pair+i%2;
        if(shown && !d.room.visible)basement.suiteLight(rooms[i]);
        d.room.visible=shown;
        d.iceWall.visible=inside>=0 && i%2===inside%2 && inside!==i;
        d.portal.visible=!d.iceWall.visible;
        const q=rooms[i],approach=Math.hypot(x-q.px,z-q.pz);
        const open=shown && (v.available || v.admitted) && (inside===i || approach<11);
        // Keep one reversible travel time. Turning back mid-stroke
        // retraces the same curve without resetting either panel.
        const step=dt/.42;
        d.travel=calm?Number(open):open?Math.min(1,d.travel+step):Math.max(0,d.travel-step);
        const slide=d.travel*d.travel*(3-2*d.travel);
        d.leaves[0].visible=d.leaves[1].visible=slide<1;
        d.leaves[0].position.x=-half*(.5+slide);d.leaves[1].position.x=-d.leaves[0].position.x;
        d.signs[0].visible=v.available;d.signs[1].visible=!v.available;
      }
    };
    return {get index(){return inside;},get room(){return rooms[inside];},get arrival(){return arrival;},
      near,use,clear,doorway,update,drawDoors,dispose(){unsubscribe();stop();close.removeEventListener("click",dismiss);dialog.removeEventListener("cancel",cancel);}};
  };
  BL.pokerSuites={create};
})();
