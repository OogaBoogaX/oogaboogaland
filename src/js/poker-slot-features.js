// B2 feature games. The host sends only completed draws. An opening
// win unlocks the harder finish. The action button only sets the pace.
(()=>{
  "use strict";
  const scope=typeof window==="undefined"?globalThis:window,BL=scope.BL=scope.BL||{};
  const trip=(name,type,n)=>({name,type,n,
    progress:Array.from({length:2*n+2},(_,i)=>i?name+" · "+i:name)});
  const story=(name,first,left,right)=>({name,first,left,right});
  const stories={
    obituary:story("The correction desk",trip("Kill the FUD","vote",5),trip("Fact check","collect",4),trip("Go live","chain",3)),
    moon:story("Escape velocity",trip("Fuel the rocket","collect",3),trip("Orbit","streak",5),trip("Slingshot","chain",4)),
    exit:story("Midnight express",trip("Load the train","collect",5),trip("Local stops","collect",6),trip("Express","race",4)),
    ban:story("Appeals court",trip("Hear the case","vote",3),trip("Jury trial","vote",7),trip("Overturn","chain",2)),
    stable:story("Reserve audit",trip("Weigh the reserves","vote",5),trip("Rebalance","pairs",5),trip("Mint a block","square",4)),
    trust:story("The reserve vault",trip("Scan the locks","collect",4),trip("Drill locks","collect",5),trip("Crack safe","chain",3)),
    rug:story("The great unravelling",trip("Match the warp","pairs",4),trip("Weave rows","pairs",6),trip("Pull threads","streak",6)),
    dev:story("Fork the repo",trip("Review the patch","vote",5),trip("Debug","streak",4),trip("Ship it","chain",4)),
    farm:story("Harvest season",trip("Sprout the seeds","collect",6),trip("Irrigate","collect",8),trip("Crossbreed","square",3)),
    steak:story("Rush hour",trip("Light the grill","collect",3),trip("Serve tables","race",3),trip("Flambé","streak",5)),
    vote:story("Hostile takeover",trip("Count the proxies","vote",7),trip("Build alliance","race",5),trip("Buy the board","chain",3)),
    hq:story("Executive elevator",trip("Clear security","collect",4),trip("Offices","streak",6),trip("Penthouse","chain",4)),
    gas:story("Mempool drag race",trip("Prime the engine","collect",4),trip("Head to head","race",4),trip("Nitro","chain",3)),
    toll:story("The bypass",trip("Open the highway","collect",5),trip("Collect fees","collect",7),trip("Convoy","streak",4)),
    boil:story("Pressure cooker",trip("Heat the boiler","vote",5),trip("Vent steam","collect",3),trip("Turbine","square",4)),
    quantum:story("Entanglement",trip("Pair particles","pairs",5),trip("Link atoms","pairs",4),trip("Split atom","chain",3)),
    bubble:story("Pop the market",trip("Inflate the float","collect",6),trip("Pop clusters","square",3),trip("Chain pop","streak",7)),
    deep:story("Lost city of sats",trip("Sonar sweep","collect",4),trip("Salvage","collect",6),trip("Trench dive","chain",4))
  };
  // Openings average half a unit. Either finish averages one. Quick
  // features pay 2 + 6*opening. Longer ones pay 2*(1 + opening + finish).
  // Both average five stakes and contribute .02 * 5 = .10 per start.
  for(const id of ["farm","stable","bubble","quantum","rug","boil"]){
    const s=stories[id];
    s.quick=true;
  }
  const draw=(plan,opening,boost,random,out)=>{
    const {type,n}=plan;
    let bits=0,marks=0,hits=0,award=0,i=0;
    const limit=n+(boost && (type==="streak" || type==="chain")?1:0);
    const sides=(opening?2:1)*(n-1);
    const stop=type==="race"?2*n-1:type==="square"?0:limit;
    for(;i<stop;i++){
      const v=type==="pairs"?random(sides):0;
      const hit=type==="pairs"?i>0 && v===(marks>>((i-1)*4)&15):
        random(type==="collect"?n*(opening?2:1):2)===1;
      marks|=v<<(4*i);
      if(hit){bits|=1<<i;hits++;}
      if(type==="race" && (hits===n || i+1-hits===n)){i++;break;}
      if(type==="streak" && !hit){i++;break;}
    }
    if(type==="race")award=hits===n?2:0;
    else if(type==="vote")award=hits>n/2?(opening?1:2):0;
    else if(type==="chain")award=hits===limit?1<<limit:0;
    else if(type==="streak")award=hits+Number(hits===limit);
    else if(type==="square"){
      // Two independent sweeps. Their coincidence pays the grid size.
      const row=random(n),col=random(n);
      marks=row|(col<<4);bits=1<<row|1<<(n+col);i=2*n;
      award=row===col?n:0;
    }else award=hits;
    out.bits=bits;out.marks=marks;out.count=i;out.award=award;
    return out;
  };
  const intro=850,rest=820;
  const beat=id=>stories[id].quick?550:925;
  const length=(game,part)=>intro+beat(game.id)*part.count+rest;
  const start=(game,r,random)=>{
    r.baseMs=r.duration;
    r.opening=draw(stories[game.id].first,true,false,random,r.opening || {});
    const quick=stories[game.id].quick;
    r.duration+=length(game,r.opening);
    r.win=r.bet*(2+(quick?6:2)*r.opening.award);
    r.route=-1;
    r.offer=quick?0:r.at+r.duration+3500;
  };
  const advance=(game,last,at,random,out)=>{
    const right=last.opening.award>0;
    const route=Number(right),plan=stories[game.id][right?"right":"left"];
    const r=out || {...last,serial:last.serial+1,at,before:last.pool};
    r.route=route;r.offer=0;r.baseMs=0;
    r.finale=draw(plan,false,last.opening.award>0,random,r.finale || {});
    r.win=2*r.bet*(1+r.opening.award+r.finale.award);
    r.duration=length(game,r.finale);
    return r;
  };
  BL.pokerSlotFeatures={stories,draw,start,advance,intro,beat,rest};
})();
