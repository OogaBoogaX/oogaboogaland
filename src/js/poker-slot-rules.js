// B2 bets and payouts are whole chips. Meters accumulate hundredths. Cabinet ids also key the durable
// meters. Each draw is final on the host before its animation starts.
(() => {
  "use strict";
  const scope=typeof window==="undefined"?globalThis:window,BL=scope.BL=scope.BL||{};
  const F=BL.pokerSlotFeatures;
  const tiers=[[5,750],[10,1500],[25,5000],[50,15000]];
  // Tickets per million, indexed by reel count. Three reels return smaller
  // wins more often. Five put more of the return into the top two prizes.
  const tables=[
    [110000,9000,50000,90000,20000,1600,90000,600],
    [90000,12000,50000,57500,30000,1600,57500,1300],
    [50000,12000,40000,42500,30000,3200,42500,2200]
  ];
  // Original lines also serve pages open before the upgrade. The seed
  // pays 3% in expectation at each stake. The growing meter adds another 2%.
  const machines=[
    ["moon","Wen Moon?",0,"210"],
    ["exit","Exit Liquidity",3,"11111"],
    ["obituary","Bitcoin Is Dead Again",1,"1111"],
    ["ban","Ban It Again",0,"111","012","210"],
    ["stable","Mostly Stable",0,"101"],
    ["trust","Trust Me Bro",1,"1221"],
    ["rug","Persian Rug Protocol",3,"01210","21012","11111"],
    ["dev","Dev Left the Chat",1,"1100"],
    ["farm","Infinite APY",2,"21012","01210","11111"],
    ["steak","Proof of Steak",0,"121"],
    ["vote","One Whale, One Vote",2,"0110","2112","1111"],
    ["hq","Decentralized HQ",3,"10101"],
    ["gas","Out of Gas",1,"012"],
    ["toll","Toll Chain",2,"12121"],
    ["boil","Boil the Oceans",2,"222"],
    ["quantum","Quantum Panic",3,"0220"],
    ["bubble","Bubble Trouble",1,"010"],
    ["deep","Deep Liquidity",2,"01221","12210","11111"]
  ].map(([id,title,tier,...tracks],index)=>{
    const [base,prize]=tiers[tier],n=tracks[0].length,weights=tables[n-3];
    const paths=tracks.map(track=>Array.from(track,(r,i)=>Number(r)*n+i));
    return {id,title,index,seed:prize*100,tickets:30000/prize,bets:[base,base*2,base*5],
      weights,profit:weights.slice(1).reduce((a,b)=>a+b,0),
      paths,line:paths[0]};
  });
  const byId=new Map(machines.map(m=>[m.id,m]));
  // Every million tickets, fixed prizes return 91% of the stake.
  const pay=[1,10,3,2,5,25,2,100,0];
  const word=new Uint32Array(1);
  const draw=n=>{
    const stop=4294967296-4294967296%n;
    do{crypto.getRandomValues(word);}while(word[0]>=stop);
    return word[0]%n;
  };
  const reels=(game,bet,path,random,cells)=>{
    const weights=game.weights;
    let ticket=random(1000000),symbol=-1;
    for(let i=0;i<weights.length;i++){
      if(ticket<weights[i]){symbol=i;break;}
      ticket-=weights[i];
    }
    if(symbol<0 && ticket<game.tickets*bet)symbol=8;
    const line=game.paths[path];
    for(let i=0;i<cells.length;i++)cells[i]=random(9);
    if(symbol>=0){
      for(let i=0;i<line.length;i++)cells[line[i]]=symbol;
    }else{
      let i=1;
      while(i<line.length && cells[line[i]]===cells[line[0]])i++;
      if(i===line.length){
        const k=line[i-1];
        cells[k]=(cells[k]+1+random(8))%9;
      }
    }
    return symbol;
  };
  // No bet means zero jackpot tickets. Only the symbols, never a meter
  // or bank instruction, are returned to the regular's display.
  const demo=(game,path,random,cells)=>reels(game,0,path,random,cells);
  const spin=(game,pool,bet,serial,at,random=draw,path=0)=>{
    const cells=new Array(3*game.line.length),symbol=reels(game,bet,path,random,cells);
    const jackpot=symbol===8,meter=pool+2*bet;
    const win=jackpot?Math.floor(meter/100):symbol<0?0:pay[symbol]*bet;
    return {serial,at,bet,path,cells,symbol,win,before:pool,pool:jackpot?game.seed+meter%100:meter,correction:random(8)===0};
  };
  // A missing group keeps the original reel contract and
  // identifies older pages and in-flight stakes from before the upgrade.
  // Group bets cover many stops. Each extra miss has a real final
  // position, sampled uniformly among all non-paying stops for this bet.
  const pegs=[
    [0,2,0,2,0,2,0], [5,2,1,0,1,2,5], [32,0,0,0,0,0,32]
  ];
  const count=bits=>{
    let n=0;
    while(bits){bits&=bits-1;n++;}
    return n;
  };
  const draws=[];
  for(let mask=0;mask<4096;mask++)if(count(mask)===6)draws.push(mask);
  // Twelve symbols, four of each color. Six light up. Match two or
  // three of your color for the bet back, all four for ten times it.
  const groups=[0x249,0x492,0x924];
  const formats={
    obituary:["news",0],
    moon:["climb",0,0,[2,2,2,2,2,2]],
    exit:["climb",0,0,[3,3,3,3]],
    deep:["climb",0,0,[2,2,3,2,3]],
    farm:["draw",0,draws.length],bubble:["draw",1,draws.length],
    stable:["pegs",0,64],toll:["pegs",1,64],
    steak:["dice",0,36],boil:["dice",2,36],
    ban:["wheel",0,12],gas:["wheel",2,12],
    trust:["sticky",0],dev:["sticky",1],quantum:["expand",0],
    vote:["expand",1],rug:["cascade",0],hq:["free",0]
  };
  for(const game of machines){
    const [kind,start,size,steps]=formats[game.id];
    const strips=size===undefined;
    // Reserve ten points of return for the three-seal bonus.
    if(strips){
      game.legacyBets=game.bets;
      const unit=game.bets[0];
      game.bets=[unit,unit*2,unit*3];
      game.lineWeights=game.weights.map((w,i)=>i===3 || i===6?w-25000:w);
    }
    game.board={kind,start,size,steps,strips,choices:steps?2:kind==="cascade" || kind==="news"?1:strips?2:3};
  }
  const valid=(board,pick)=>!!board && Number.isInteger(pick) && pick>=0 && pick<board.choices;
  const award=(board,pick,value)=>{
    switch(board.kind){
      case "draw":{
        const matches=count(draws[value]&groups[pick]);
        return matches===4?10:matches>=2?1:0;
      }
      case "pegs":return pegs[pick][count(value)];
      case "dice":{
        const a=value%6+1,b=Math.floor(value/6)+1;
        if(pick===2)return a===b?6:0;
        const sum=pick===0?a+b:14-a-b;
        return sum<=4?3:sum<=6?2:0;
      }
      case "wheel":return pick===2?(value%3===0?3:0):value%2===pick?2:0;
    }
  };
  // Bounded scratch for picking a stop in a prize class without retries.
  const stops=new Uint16Array(draws.length);
  const stopFor=(board,pick,paid,random)=>{
    let n=0;
    for(let i=0;i<board.size;i++)if(!!award(board,pick,i)===paid)stops[n++]=i;
    return stops[random(n)];
  };
  const length=r=>r.duration??1190+(r.cells.length/3-1)*350+(r.correction?850:0);
  const reserved=(round,t)=>round && (round.offer || t-round.at<=Math.max(10000,length(round)+2500));
  // Meters are in hundredths of a chip. A regular plays the lowest
  // price and contributes the same 2% without access to the chip bank.
  const contribution=game=>2*game.bets[0];
  const durations={draw:3180,pegs:2660,dice:1810,wheel:2930,climb:1640};
  // Select an entire half of the ladder. Each destination has a 1/x
  // chance to pay x after it is drawn. Misses stop on the other half.
  const climb=(game,r,ticket,random)=>{
    const steps=game.board.steps,split=Math.ceil(steps.length/2),start=r.pick?split:0;
    const level=start+random(r.pick?steps.length-split:split);
    let factor=1;
    for(let j=0;j<=level;j++)factor*=steps[j];
    const hit=r.symbol===8 || ticket<810000 && random(factor)===0;
    r.level=hit?level:r.pick?random(split):split+random(steps.length-split);
    r.duration=1750+r.level*340;
    r.value=hit?0:1;
    if(r.symbol!==8)r.win=hit?factor*r.bet:0;
  };
  const advance=(game,last,at,random=draw)=>F.advance(game,last,at,random);
  // Three disjoint lines per group. Each reel contributes one symbol to
  // each line. Zigzags swap the two outside rows on alternate reels.
  const cell=(n,group,row,i)=>(group && i%2?2-row:row)*n+i;
  const WILD=9,BONUS=10;
  const prize=(game,ticket,scale)=>{
    for(let k=0;k<8;k++){
      ticket-=game.lineWeights[k]*scale;
      if(ticket<0)return k;
    }
    return -1;
  };
  // The edge reels never go wild. Distinct ends on every unpaid line
  // rule out accidental awards, even with a whole wild reel in the middle.
  const straight=[1,0,2],zigzag=[0,2,1],carpet=[2,1,0];
  const order=(board,pick)=>board.kind==="cascade"?carpet:pick?zigzag:straight;
  const lineMask=(board,pick,lines)=>{
    const rows=order(board,pick);
    let mask=0;
    for(let i=0;i<lines;i++)mask|=1<<rows[i];
    return mask;
  };
  const grid=(game,pick,mask,random,cells)=>{
    const n=game.line.length;
    for(let j=0;j<3;j++){
      if(mask>>j&1)continue;
      const first=random(8);
      for(let i=0;i<n;i++)cells[cell(n,pick,j,i)]=i===0?first:i===n-1?(first+1+random(7))%8:random(8);
    }
  };
  const reelTime=n=>1280+(n-1)*265;
  const bonusTime=1850;
  // The first line uses the original ticket. Additional lines draw
  // inside the same ordinary interval, so each has the published odds
  // and the shared jackpot and seals can only be awarded once.
  const fill=(game,r,cells,ticket,random,extra)=>{
    const n=game.line.length,kind=game.board.kind,star=r.symbol===8;
    const free=!extra && kind==="free",cascade=!extra && kind==="cascade";
    let wins=0;
    for(let i=0;i<r.lines;i++){
      const row=order(game.board,r.pick)[i];
      let k=-1;
      if(star && !i)k=8;
      else if(extra)k=prize(game,random(1000000),1);
      else if(ticket<810000 && !(free && r.feature)){
        const from=free?125000:0;
        const stop=((i?random(810000-from):ticket-from)*8)+random(8);
        k=prize(game,stop,free?6:cascade && !i?7:8);
      }
      if(!i && !extra)r.symbol=k;
      if(k<0)continue;
      for(let j=0;j<n;j++)cells[cell(n,r.pick,row,j)]=k;
      wins|=1<<row;
      if(k!==8)r.win+=pay[k]*(r.bet/r.lines);
    }
    grid(game,r.pick,wins,random,cells);
    return wins;
  };
  const strips=(game,r,ticket,random)=>{
    const {kind}=game.board,n=game.line.length,pick=r.pick;
    const star=r.symbol===8,free=kind==="free",cascade=kind==="cascade",news=kind==="news";
    r.lines=r.demo?1:r.bet/game.bets[0];
    // Two free grids replace 2/8 of each line's ordinary prizes. On
    // the rug, one extra row replaces 1/8 of the bottom line's prizes.
    r.feature=!news && !star && (free || cascade?ticket<125000:ticket<810000 && random(5)===0);
    const cells=r.cells || (r.cells=new Array(n*3));
    r.wins=fill(game,r,cells,ticket,random,false);
    if(news){
      r.path=0;r.correction=random(8)===0;
      r.duration=1190+(n-1)*350+(r.correction?850:0);
      return;
    }
    r.duration=reelTime(n);
    if(!r.feature)return;
    const next=r.next || (r.next=new Array(n*3));
    if(free){
      for(let i=0;i<3;i++)cells[random(3)*n+i]=BONUS;
      const last=r.last || (r.last=new Array(n*3));
      r.duration+=2*bonusTime;
      r.nextWins=fill(game,r,next,0,random,true);
      r.lastWins=fill(game,r,last,0,random,true);
    }else if(cascade){
      const x=prize(game,random(1000000),1);
      r.nextWins=x<0?0:1;
      grid(game,0,6|r.nextWins,random,next);
      for(let i=n;i<3*n;i++)next[i]=cells[i-n];
      if(x>=0){
        for(let i=0;i<n;i++)next[i]=x;
        r.win+=pay[x]*(r.bet/r.lines);
      }
      r.duration+=1190;
    }else{
      const col=1+random(n-2),held=r.wins?Math.log2(r.wins&-r.wins):random(3);
      r.wild=cell(n,pick,held,col);
      for(let i=0;i<cells.length;i++)next[i]=cells[i];
      if(kind==="sticky"){
        grid(game,pick,0,random,cells);
        for(let i=col;i<3*n;i+=n)cells[i]=next[i];
        cells[r.wild]=next[r.wild]=WILD;
        r.duration+=bonusTime;
      }else{
        for(let i=col;i<3*n;i+=n){
          next[i]=WILD;
          cells[i]=i===r.wild?WILD:(cells[i]+1)%8;
        }
        r.duration+=940;
      }
      r.nextWins=r.wins;
    }
  };
  const play=(game,pool,bet,serial,at,pick,random=draw,demo=null)=>{
    const board=game.board,ticket=random(1000000),meter=pool+(demo?0:2*bet);
    const jackpot=!demo && ticket>=910000 && ticket<910000+game.tickets*bet;
    const r=demo || {};
    r.serial=serial;r.at=at;r.bet=bet;r.pick=pick;r.before=pool;
    r.pool=jackpot?game.seed+meter%100:meter;
    r.symbol=jackpot?8:-1;r.win=jackpot?Math.floor(meter/100):0;
    r.duration=durations[board.kind];
    r.seals=ticket>=810000 && ticket<830000?7:random(7);
    r.baseMs=0;
    if(board.steps)climb(game,r,ticket,random);
    else if(board.strips)strips(game,r,ticket,random);
    else{
      r.value=ticket<810000?random(board.size):stopFor(board,pick,jackpot,random);
      if(!jackpot)r.win=bet*award(board,pick,r.value);
    }
    if(r.seals===7)F.start(game,r,random);
    return r;
  };
  BL.pokerSlotRules=Object.freeze({machines,byId,spin,demo,length,reserved,contribution,pay,play,advance,valid,award,lineMask,
    pegs,draws,groups,count,cell,reelTime,bonusTime,WILD,BONUS});
})();
