// Room membership, door leaves and the single hosted game a visitor chooses to follow.
(() => {
  "use strict";
  const BL=window.BL;
  const create=(basement,hud)=>{
    const rooms=BL.pokerBasement.suites,net=BL.net,dialog=document.getElementById("den-suite");
    const title=dialog.querySelector("h3"),body=dialog.querySelector("[data-suite-body]"),status=dialog.querySelector("[role=status]");
    const views=rooms.map(()=>({available:true,revision:0,generation:0})),close=dialog.querySelector("[data-suite-close]");
    const linkPattern=/#suite=(\d+)-(\d+)-([A-Za-z0-9_-]{43})$/;
    let invitation=linkPattern.exec(location.hash);
    if(invitation)history.replaceState(history.state,"",location.pathname+location.search);
    let active=-1,live=null,atTable=false,lastState="",approaching=-1,nextRequest=0;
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
        if(!p && !mine && !live.asked)button("Sit "+(i+1),()=>act("seat",{seat:i,plan:"look"}),row);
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
        live=BL.pokerLive.createHosted(table,hud.toast,null,undefined,{name:"suite-p"+(active+1),index:BL.pokerRules.TABLES+active});
        live.connect(0);return;
      }
      element("p","Walk through the doorway to enter. Approach the felt to play.");
      button("Open door",()=>command("enter"));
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
      if(!msg){stop();for(const v of views)v.admitted=v.host=false;return;}
      if(msg.error){if(dialog.open)status.textContent=msg.error;else hud.toast(msg.error);return;}
      if(msg.link && msg.index===active){
        const url=new URL(location.href);url.hash="suite="+active+"-"+msg.generation+"-"+msg.link;
        const input=field("Single-use invitation","text",url.href);input.readOnly=true;input.select();
        button("Copy link",()=>navigator.clipboard.writeText(input.value).then(()=>{status.textContent="Invitation copied.";},()=>input.select()));
      }else if(msg.confirmed){
        if(msg.confirmed==="redeem"){invitation=null;command("enter");}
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
    const near=(x,y,z)=>{
      for(let i=0;i<rooms.length;i++){
        const q=rooms[i];
        if(Math.abs(q.y-y)>.5)continue;
        if(Math.abs(q.door-x)<2.2 && Math.abs(z)<1.7)return i;
        if(views[i].admitted && Math.abs(x-q.x)<5 && Math.abs(z)<4.5)return i;
      }
      return -1;
    };
    const use=(x,y,z)=>{
      const i=near(x,y,z);
      if(i<0)return false;
      active=i;atTable=Math.abs(x-rooms[i].x)<5;
      dialog.showModal();render();return true;
    };
    const update=(x,y,z)=>{
      const now=net.serverNow();
      let closeTo=-1;
      for(let i=0;i<rooms.length;i++){
        const v=views[i],q=rooms[i],d=basement.suiteDoors[i],age=now-v.opened;
        const angle=v.available?1:Math.max(0,Math.min(1,age/300,(2100-age)/300));
        d.leaves[0].rotation.y=q.sign*angle*Math.PI/2;d.leaves[1].rotation.y=-d.leaves[0].rotation.y;
        d.signs[0].visible=v.available;d.signs[1].visible=!v.available;
        if(v.admitted && Math.abs(q.y-y)<.5 && Math.abs(x-q.door)<1.4 && Math.abs(z)<1.6  ){
          closeTo=i;
          if(approaching!==i && age>1500 && now>=nextRequest){nextRequest=now+1500;net.suiteCommand("enter",i,v.generation);}
        }
      }
      approaching=closeTo;
    };
    // The room admits a member on foot and without a pack, by a pose just inside the door (`suitePose` in the Worker's
    // room.js): the pack stays off through a private suite's doorway, and `clear` holds back feet above its reach.
    const doorway=(x,floor,z)=>{
      for(let i=0;i<rooms.length;i++){
        const q=rooms[i],v=views[i];
        if(v.admitted && !v.available && q.y===floor && Math.abs(x-q.door)<2.5 && Math.abs(z)<2)return true;
      }
      return false;
    };
    // `y` is the floor below the body, `feet` its own height.
    const clear=(ax,bx,y,z,feet)=>{
      for(let i=0;i<rooms.length;i++){
        const q=rooms[i],v=views[i];
        if(Math.abs(y-q.y)>.6 || Math.abs(z)>12 || (bx-q.door)*q.sign<=0 || (ax-q.door)*q.sign>0)continue;
        if(v.available)return net.state.room!=="live";
        if(feet>q.y+1)return false;
        const age=net.serverNow()-v.opened;
        if(!v.admitted || age<240 || age>1850){
          if(v.admitted && age>1850 && net.serverNow()>=nextRequest){nextRequest=net.serverNow()+1500;net.suiteCommand("enter",i,v.generation);}
          return false;
        }
      }
      return true;
    };
    return {near,use,clear,doorway,update,dispose(){unsubscribe();stop();close.removeEventListener("click",dismiss);dialog.removeEventListener("cancel",cancel);}};
  };
  BL.pokerSuites={create};
})();
