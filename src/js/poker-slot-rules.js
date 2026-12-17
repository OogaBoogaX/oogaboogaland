// B2 bets and payouts are whole chips. Meters accumulate hundredths. Cabinet ids also key the durable
// meters. A pull is final on the host before the first reel starts moving.
(() => {
  "use strict";
  const scope=typeof window==="undefined"?globalThis:window,BL=scope.BL=scope.BL||{};
  const tiers=[[5,750],[10,1500],[25,5000],[50,15000]];
  // Tickets per million, indexed by reel count. Three reels return smaller
  // wins more often. Five put more of the return into the top two prizes.
  const tables=[
    [110000,9000,50000,90000,20000,1600,90000,600],
    [90000,12000,50000,57500,30000,1600,57500,1300],
    [50000,12000,40000,42500,30000,3200,42500,2200]
  ];
  // One active payline per pull. A choice of routes moves the winning
  // cells without changing ticket weights. Index zero also reads older saves. The seed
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
  const length=round=>1190+(round.cells.length/3-1)*350+(round.correction?850:0);
  BL.pokerSlotRules=Object.freeze({machines,byId,spin,demo,length,pay});
})();
