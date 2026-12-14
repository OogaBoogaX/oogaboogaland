// A visitor rides the survey camera. Their body, collision and presence stay on deck.
(() => {
  "use strict";
  const BL=window.BL,key="ooga.ember.survey.1",all=(1<<21)-1;
  // Camera berth, focal point and three returns from each sonar sweep.
  const sites=[
    ["Whale Sound",[-6,-11,41,-6,-15,66],
      ["Blue tide","The Leviathan crosses these windows every fifteen minutes. Its luminous stripes follow the curve of its ribs."],
      ["Mempool current","Gold flecks trace demand for block space. The current quickens as more virtual bytes arrive per second."],
      ["Shark channel","A large sum of transaction outputs draws the sharks closer. Change can go straight back to the sender."]],
    ["Copper City",[-6,-22,48,-6,-26,79],
      ["Power intake","The turbines power the city in this story. Real miners use electricity to make many guesses at a block header."],
      ["Survey drones","Look beneath the domes for maintenance drones. In Bitcoin, nodes independently check the rules of each block."],
      ["Pressure tubes","Follow the copper pipes between domes. A miner can propose a block, but other nodes can reject it."]],
    ["The Marigold",[-10,-35,49,-13,-39,67],
      ["Broken mast","The captain saved a copy of the ledger. A copy of the blockchain alone cannot authorize a spend."],
      ["Open hull","A wallet tracks spendable outputs. The coins never sat in this hold."],
      ["Lost cargo","The captain lost the only signing key. The outputs are still visible, but nobody aboard can spend them."]],
    ["Vent Temple",[0,-36,49,1,-39,67],
      ["Ember vents","Each block can pay a subsidy plus transaction fees. Fees come from existing bitcoin."],
      ["Fallen column","Every 210,000 blocks the subsidy halves, rounded down to whole satoshis."],
      ["Last offering","When the subsidy reaches zero, miners can still earn fees. The vents need never go cold."]],
    ["The Chain",[-6,-35,0,0,-33,6],
      ["Newest record","Each block header commits to a set of transactions through a Merkle root."],
      ["One block back","The newest header includes the previous block’s hash. Try matching the two records."],
      ["Two blocks back","A different header changes its hash. That breaks the reference from the block above."]],
    ["Proof of Work",[-6,-52,0,-11,-50,8],
      ["Third ancestor","The chain with the most accumulated work wins among chains that obey the rules."],
      ["Difficulty ring","A valid header hash must be at or below the target. A lower target makes success less likely."],
      ["Confirmation","A payment in a block has one confirmation. Each new block above it adds another."]],
    ["Genesis Sanctuary",[-6,-85,0,-6,-85,10],
      ["First light","Bitcoin’s first block dates to 3 January 2009. Its previous block hash is all zeroes."],
      ["Sealed coin","The original 50 BTC subsidy in the genesis block cannot be spent."],
      ["Twenty-one","Find all 21 signals to open the bronze doors and reveal the seal."]]
  ];
  const create=(models,ocean)=>{
    const panel=document.getElementById("den-dive"),find=q=>panel.querySelector(q);
    const title=find("h3"),desc=find("p"),meter=find("small"),scan=find("[data-scan]"),log=find("details"),record=find("output");
    const rehearsal=find("[data-play]");
    let tour=false,mask=0,index=0,pilot=null,chain=null,elapsed=0,count=0,last=-1,unlocked=0;
    const persist=!new URLSearchParams(location.search).has('debug');
    if(persist)try{
      const v=Number(localStorage.getItem(key));
      if(Number.isInteger(v) && v>=0 && v<=all)mask=v;
    }catch{}
    for(let i=mask;i;i&=i-1)count++;
    if(mask===all)unlocked=1;
    const focus=()=>index>=12 && index<18?index-12:-1;
    const status=()=>{
      const age=ocean.age,step=age<3?0:age<6?1:age<10?2:age<15?3:age<20?4:5;
      const stamp=age<25?step:6;
      if(last===stamp)return;
      last=stamp;
      const phase=["Pressure rising","Lights low","Shockwave","Block joining","Schooling","Tide settling"];
      meter.textContent=stamp<6?(ocean.rehearsal?"Replay":"Block")+" #"+ocean.height+" · "+phase[step]:
        (-sites[Math.floor(index/3)][1][1])+" m   ·   "+count+" / 21";
    };
    const draw=()=>{
      const site=sites[Math.floor(index/3)],entry=site[2+index%3],seen=mask>>index&1;
      title.textContent=seen?entry[0]:site[0];
      desc.textContent=seen?entry[1]:!count?"Scan 21 signals to open the sanctuary.":"";
      desc.hidden=!desc.textContent;
      if(mask===all && index===20)desc.textContent="Sanctuary open. One light for each signal.";
      scan.textContent=seen?(index===20 && mask!==all?"Find missed":"Next signal"):"Scan";
      const i=focus(),b=chain.headers[i];
      log.hidden=!b || !seen;log.open=false;
      if(b && seen){
        const reward=Math.floor(5000000000/2**Math.floor(b.height/210000))/1e8;
        find("summary").textContent=(chain.historical?"Historical":"Mainnet")+" block "+b.height;
        record.textContent=new Date(b.time*1000).toISOString().slice(0,16).replace("T"," ")+" UTC · "+b.txCount+
          " tx · subsidy "+reward+" BTC · fees unavailable\nHash  "+b.id+"\nPrevious  "+(b.parent || "0".repeat(64));
      }
      if(index===1 && seen)desc.textContent+=" "+(ocean.fresh?Math.round(ocean.inflow)+" vB/s.":"Feed idle. Illustrative current.");
      last=-1;status();panel.scrollTop=0;
    };
    const visit=i=>{tour=false;index=(i+21)%21;elapsed=0;draw();};
    const click=e=>{
      const button=e.target.closest("button");
      if(!button)return;
      tour=false;
      if(button===scan){
        if(mask>>index&1){
          let next=(index+1)%21;
          if(index===20 && mask!==all)while(mask>>next&1)next++;
          visit(next);
        }else{
          mask|=1<<index;count++;ocean.ping++;
          if(persist)try{localStorage.setItem(key,String(mask));}catch{}
          if(mask===all)visit(20);else draw();
        }
      }else if(button===rehearsal){
        ocean.replay(chain.headers[0].height,BL.net.serverNow()/1000);visit(0);tour=true;
      }else if(button.hasAttribute("data-site"))visit((Math.floor(index/3)+Number(button.dataset.site))*3);
      else if(button.hasAttribute("data-whale")){ocean.summon(BL.net.serverNow()/1000);visit(0);}
      else panel.close();
    };
    const keydown=e=>{
      if(e.key==="Escape"){e.preventDefault();panel.close();}
      e.stopPropagation();
    };
    const release=()=>{
      panel.removeEventListener("keydown",keydown);panel.removeEventListener("click",click);panel.removeEventListener("close",release);
      if(pilot)pilot.setMenuOpen(false,false);
      chain=pilot=null;
    };
    const near=(x,y,z)=>Math.abs(x+6)<=5 && z>=36 && z<=46 && Math.min(Math.abs(y+27.6),Math.abs(y+14.4))<.7;
    const use=(p,x,y,z,display)=>{
      if(!near(x,y,z))return false;
      if(panel.open)return true;
      pilot=p;chain=display;pilot.controls.reset();pilot.setMenuOpen(true,false);
      panel.addEventListener("keydown",keydown);panel.addEventListener("click",click);panel.addEventListener("close",release);
      visit(0);panel.showModal();return true;
    };
    const view=(camera,dt,calm)=>{
      elapsed+=dt;
      const a=sites[Math.floor(index/3)][1],p=camera.position,q=camera.target;
      const travel=calm?0:Math.exp(-elapsed*1.15),i=focus(),l=models.links[i]?.position;
      p.x=a[0]+(index%3-1)*(i>=0?.69:1.48);p.y=a[1]+travel*1.6;p.z=a[2]-travel*2;
      if(l)p.y=l.y+.15+travel*.6;
      q.x=l?l.x:a[3];q.y=(l?l.y:a[4])-1.16;q.z=l?l.z:a[5];
      if(index>=18){
        p.z=-4-travel;p.y=-84.8+travel;p.x=-6+(index%3-1)*.46;
        q.y=-88.2;q.z=10;
      }
      // Replay uses cuts between safe berths. Do not move the camera on a live
      // arrival, or take it back after the visitor selects another signal.
      if(tour && !calm && ocean.rehearsal){
        const age=ocean.age;
        if(age>=3 && age<10){
          p.x=-6;p.y=-23;p.z=-15;q.x=-6;q.y=-27;q.z=0;
        }else if(age>=10 && age<15){
          const head=models.links[0].position;
          p.x=-6;p.y=-32;p.z=0;q.x=head.x;q.y=head.y-1.7;q.z=head.z;
        }else if(age>=15 && age<20){
          p.x=-6;p.y=-21;p.z=39;q.x=-6;q.y=-21;q.z=54;
        }
      }
      status();
    };
    const close=()=>{if(panel.open)panel.close();};
    const update=(dt,calm)=>{
      if(mask===all)unlocked=calm?1:Math.min(1,unlocked+dt*.53);
      return unlocked;
    };
    return {near,use,view,close,update,get mask(){return mask;},get region(){return panel.open?Math.floor(index/3):-1;},get count(){return count;},get open(){return panel.open;},dispose(){close();release();}};
  };
  BL.pokerOceanDive=Object.freeze({create});
})();
