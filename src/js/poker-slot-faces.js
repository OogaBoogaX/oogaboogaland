// B2's curved displays. Each game reads the same settled round as the host.
// Dials and constellations expose just the paying stops. The departure
// boards turn each column sideways. The other games show all three rows.
(()=>{
  "use strict";
  const BL=window.BL,R=BL.pokerSlotRules;
  // Format, action, progress, marquee kicker, bonus symbols (3×, 2×, 25×), routes.
  const designs={
    moon:["orbit","Launch","Liftoff","MISSION   /   01",[2,12,15]],
    exit:["rail","Depart","Boarding","LAST TRAIN   /   B2",[13,12,5]],
    obituary:["news","Spin","On air","BREAKING NEWS"],
    ban:["pick","Stamp","Filing","OFFICE OF PROHIBITION",[11,7,4],["Decree","Appeal","Repeal"]],
    stable:["dial","Balance","Pegging","RESERVE AUDIT",[11,3,5]],
    trust:["dial","Unlock","Checking","BRO VAULT",[7,4,3]],
    rug:["pick","Unroll","Weaving","THE SULTAN’S SALE",[5,3,17],["Valley","Peak","Border"]],
    dev:["rail","Run","Compiling","CHAT.LOG   /   404",[11,2,15]],
    farm:["pick","Harvest","Growing","YIELD SEASON",[9,14,5],["Hill","Furrow","Field"]],
    steak:["diner","Grill","Sizzling","THE BLOCK DINER",[14,8,12]],
    vote:["pick","Vote","Counting","POLLING STATION",[3,11,2],["Yes","No","Abstain"]],
    hq:["rail","Print","Queuing","OFFICE   /   03",[7,3,4]],
    gas:["dial","Rev","Fueling","PREMIUM  /  98",[13,1,0]],
    toll:["rail","Drive","In transit","EXPRESS LANE",[12,1,3]],
    boil:["diner","Brew","Boiling","THE STEAM ROOM",[12,9,2]],
    quantum:["orbit","Observe","Entangled","LAB   /   Q16",[7,2,0]],
    bubble:["orbit","Pop","Inflating","MARKET MANIA",[0,6,4]],
    deep:["pick","Dive","Diving","SALVAGE CREW",[10,2,5],["Trench","Ascent","Reef"]]
  };
  // Native families only. Resolve all weights and sizes at construction,
  // including the numerals used on the meter, the game and the win strip.
  const fonts={
    moon:'"Arial Black",Impact,system-ui',exit:'"Courier New",monospace',
    obituary:'Impact,"Arial Black",system-ui',ban:'"Times New Roman",serif',
    stable:'"Trebuchet MS",system-ui',trust:'"Arial Black",system-ui',
    rug:'Palatino,Georgia,serif',dev:'Menlo,monospace',
    farm:'"Rockwell",Georgia,serif',steak:'Georgia,serif',
    vote:'"Baskerville",Georgia,serif',hq:'"Courier New",monospace',
    gas:'Impact,"Arial Black",system-ui',toll:'"Andale Mono",monospace',
    boil:'"Bodoni 72",Georgia,serif',quantum:'"Avenir Next",system-ui',
    bubble:'"Arial Rounded MT Bold",ui-rounded,system-ui',deep:'"Hoefler Text",Georgia,serif'
  };
  const meter=new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
  const money=new Intl.NumberFormat("en-US"),tau=2*Math.PI;
  const ink="#060920",white="#fff9df",gold="#ffcb52";
  const mono=32,small=26,bold=40;
  const create=({game,theme},art,tile,themes)=>{
    const {id,index,line,bets}=game,n=line.length;
    const [base,accent,,token,extra,tag]=theme;
    const [kind,action,progress,,deck,paths]=designs[id];
    const news=kind==="news",orbit=kind==="orbit",rail=kind==="rail",pick=kind==="pick",
      dial=kind==="dial",diner=kind==="diner",paper=id==="ban" || id==="vote";
    const family=fonts[id],slant=orbit || diner || dial || news?"italic":"normal";
    const type=new Map();
    for(const px of [25,26,30,31,32,34,38,40,42,48,54,69,78,84,85,89,90,91,92,104,106,112,152,156])
      type.set(px,slant+" 900 "+px+"px "+family);
    const labels=["Falling chart",token,"Gravestone","Newspaper","Bitcoin","Beacon","Banana","Gorilla","Star"];
    const symbols=[-1,index,-1,-1,-1,-1,-1,-1,-1];
    if(deck){
      symbols[2]=deck[0];symbols[3]=deck[1];symbols[5]=deck[2];
      for(const k of [2,3,5])labels[k]=symbols[k]===2?"Globe":themes[symbols[k]][3];
    }
    const idle=Array.from({length:3*n},(_,k)=>(k+index)%9);
    idle[line[0]]=1;idle[line[1]]=7;
    const canvas=document.createElement("canvas"),c=canvas.getContext("2d");
    canvas.width=canvas.height=1; // Until its first paint, which sizes it.
    const surface={canvas,version:0,rect:[-.608,1.1,1.216,2.1],smooth:true,tessellated:true};
    const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
    const text=(s,x,y,font,color,width=732)=>{
      c.font=type.get(font);c.fillStyle=color;c.textAlign="center";c.fillText(s,x,y,width);
    };
    const ring=(x,y,r,color,weight=0)=>{
      c.beginPath();c.arc(x,y,r,0,tau);
      if(weight){c.strokeStyle=color;c.lineWidth=weight;c.stroke();}
      else{c.fillStyle=color;c.fill();}
    };
    const box=(x,y,w,h,r,fill,edge,weight=3)=>{
      c.beginPath();c.roundRect(x,y,w,h,r);
      if(fill){c.fillStyle=fill;c.fill();}
      if(edge){c.strokeStyle=edge;c.lineWidth=weight;c.stroke();}
    };
    const portrait=(x,y,size)=>{
      c.save();ring(x,y,size/2+5,accent);ring(x,y,size/2,ink);c.clip();
      tile(c,art,index,false,x-size/2,y-size/2,size);c.restore();
    };
    const symbol=(k,x,y,size)=>{
      const left=x-size/2,top=y-size/2;
      if(!news && symbols[k]>=0){
        if(tile(c,art,symbols[k],true,left,top,size))return;
      }else if(art.ready && art.icons.width){
        c.drawImage(art.icons,k%3*300,Math.floor(k/3)*300,300,300,left,top,size,size);return;
      }
      text(labels[k],x,y+10,small,white,size);
    };
    const stakes=game.board.strips?bets[0]+" CHIPS PER LINE":"BET   "+bets.join("   /   ")+"   CHIPS",replay=extra+"   •   RE-SPIN";
    const routes=paths?.map(p=>p.toUpperCase()+"   /   MATCH "+n);
    const matches=R.pay.map(f=>"MATCH    •    "+f+"×");
    const active=progress.toUpperCase()+"…";
    // The crown carries the title. The glass keeps the portrait and jackpot.
    const boardY=284,boardH=1184-boardY;
    const marquee=(round,amount)=>{
      rect(0,0,768,boardY,ink);
      const glow=c.createLinearGradient(0,0,570,244);
      glow.addColorStop(0,base);glow.addColorStop(1,"#070921");
      rect(0,0,768,226,glow);
      for(let i=0;i<5;i++)rect(0,8+i*47,768,2,"#ffffff12");
      for(let i=0;i<3;i++)ring(113,112,95+i*7,accent,2);
      portrait(113,112,177);
      box(239,17,510,191,22,ink,accent,4);
      text("✦   PROGRESSIVE JACKPOT   ✦",494,67,32,gold,457);
      const digits=c.createLinearGradient(0,83,0,181);
      digits.addColorStop(0,white);digits.addColorStop(.6,gold);digits.addColorStop(1,"#ff993b");
      text(meter.format(amount/100),494,175,112,digits,461);
      rect(0,226,768,58,base);
      rect(0,226,768,58,"#05041d59");
      const label=news?"BREAKING NEWS   •   OBITUARY #"+(477+(round?.demo?0:round?.serial||0)):tag;
      text(label,384,266,32,white,709);
      rect(0,280,768,4,accent);
    };
    // All motion uses the same host timestamp. A free last stop waits for
    // the second pass before it can show its settled symbol.
    const remaining=(round,i,age)=>{
      const end=910+i*350;
      if(i!==n-1 || !round.correction)return Math.max(0,end-age);
      // Hold for a beat before the second pass, with the last stop still covered.
      return Math.max(0,end+850-age-Math.min(220,Math.max(0,end+220-age)));
    };
    const positions=id==="moon"?[140,430,388,290,629,142]:
      id==="bubble"?[138,172,384,398,630,172]:
      n===4?[211,150,556,150,211,429,556,429]:
      id==="gas"?[142,375,384,173,626,375]:[144,187,384,397,624,187];
    const radius=n===4?122:111;
    const instruments=(round,age,calm,cells,won)=>{
      const balls=id==="bubble",quantum=id==="quantum";
      if(orbit){
        for(let j=0;j<75;j++)ring(j*97%768,j*j*31%boardH,1+j%2,j%4?base:accent);
        c.lineWidth=4;c.strokeStyle=accent;c.beginPath();
        for(let i=0;i<n;i++)c.lineTo(positions[i*2],positions[i*2+1]);
        c.stroke();
        if(quantum){
          for(let j=0;j<3;j++){
            c.beginPath();c.ellipse(384,289,338,100,j*Math.PI/3,0,tau);c.stroke();
          }
        }
      }else{
        box(12,11,744,boardH-22,50,base,gold,4);
        for(let i=0;i<4;i++)ring(i%2?726:42,i<2?41:boardH-41,10,gold);
        text(id==="gas"?"RPM":id==="trust"?"PIN":"PEG",384,boardH-28,mono,white);
      }
      for(let i=0;i<n;i++){
        const x=positions[i*2],y=positions[i*2+1],left=round?remaining(round,i,age):0;
        const angle=calm?0:left*.009*(i%2?-1:1);
        c.save();c.translate(x,y);
        if(balls && left && !calm)c.scale(1+.06*Math.sin(angle),1-.06*Math.sin(angle));
        ring(0,0,radius+8,won?gold:accent);ring(0,0,radius,ink);
        if(dial){
          for(let j=0;j<36;j++){
            const a=tau*j/36+angle,r=radius-12;
            ring(r*Math.cos(a),r*Math.sin(a),j%3?2:5,j%3?accent:gold);
          }
          ring(0,0,radius-24,base,4);
          c.fillStyle=white;c.beginPath();c.moveTo(-14,-radius-8);c.lineTo(14,-radius-8);c.lineTo(0,-radius+19);c.fill();
        }else{
          ring(0,0,radius-9,base,5);ring(0,0,radius-16,accent,2);
          ring(radius*Math.cos(angle+i),radius*Math.sin(angle+i),11,white);
        }
        if(left && calm)text("?",0,27,90,white);
        else{
          if(left)c.rotate(angle);
          symbol(left?(Math.ceil(left/78)+i*3+round.serial)%9:cells[line[i]],0,0,radius*(dial?1.17:1.31));
        }
        c.restore();
      }
    };
    const tapes=(round,age,calm,cells,won)=>{
      const h=boardH/n;
      for(let i=0;i<n;i++){
        const y=i*h,left=round?remaining(round,i,age):0;
        const travel=left && !calm?left<200?left*left/210:left*1.91-191:0;
        const steps=Math.floor(travel/124),offset=travel-124*steps;
        rect(0,y+2,768,h-5,i%2?"#101734":"#080f20");
        text(numbers[i],50,y+h*.63,mono,accent,74);
        c.save();c.beginPath();c.rect(104,y,560,h-5);c.clip();
        for(let j=-2;j<=3;j++){
          const col=j+steps,x=384+j*124-offset;
          const pick=col+Math.floor(line[i]/n);
          const k=pick>=0 && pick<3?cells[pick*n+i]:(Math.abs(col)+i+index)%9;
          if(left && calm)text("—",x,y+h*.6,bold,white);
          else symbol(k,x,y+h*.48,Math.min(h-11,109));
        }
        c.restore();
        ring(710,y+h/2,14,left?gold:accent);
        if(!left)ring(710,y+h/2,6,white);
      }
      rect(104,0,213,boardH,"#00031888");rect(451,0,213,boardH,"#00031888");
      box(317,6,134,boardH-12,12,null,won?gold:white,8);
    };
    const numbers=Array.from(line,(_,i)=>"0"+(i+1));
    const cards=(round,age,calm,cells,win,path)=>{
      const w=748/n,h=(boardH-62)/3,track=game.paths[path];
      rect(0,0,768,boardH,paper?"#e6cba3":ink);
      text(routes[path],384,42,mono,paper?ink:accent);
      for(let i=0;i<n;i++){
        const left=round?remaining(round,i,age):0;
        for(let j=0;j<3;j++){
          const k=j*n+i,x=10+(i+.5)*w,y=56+(j+.5)*h,chosen=track[i]===k;
          const edge=chosen?(win?gold:paper?base:white):paper?"#b6916a":base;
          const hide=left && (calm || left>146);
          c.save();c.translate(x,y);
          if(left && !calm)c.scale(Math.max(.04,Math.min(1,Math.abs(left-146)/130)),1);
          box(-w/2+7,-h/2+7,w-14,h-14,paper?3:19,hide?base:ink,edge,chosen?8:3);
          if(hide){
            box(-w/2+17,-h/2+17,w-34,h-34,8,null,accent,2);
            text(chosen?"?":"◆",0,16,54,white);
          }else symbol(cells[k],0,0,Math.min(w,h)-34);
          if(!chosen)rect(-w/2+9,-h/2+9,w-18,h-18,"#03061d77");
          c.restore();
        }
      }
    };
    const reels=(round,age,calm,cells,won,activeLines,wins)=>{
      const w=744/n,h=(boardH-24)/3;
      for(let i=0;i<n;i++){
        const x=12+w*i,left=round?remaining(round,i,age):0;
        const travel=left && !calm?(left<260?left*left/130:left*4-520):0;
        const steps=Math.floor(travel/h),offset=travel-h*steps;
        const reverse=diner && i===1;
        box(x+4,8,w-8,boardH-16,diner?27:3,diner?"#412020":ink,diner?gold:accent,diner?7:3);
        c.save();c.beginPath();c.rect(x+9,14,w-18,boardH-28);c.clip();
        for(let row=0;row<(offset?4:3);row++){
          const pos=reverse?2-row-steps:row+steps;
          const y=12+h/2+(reverse?(2-row)*h+offset:row*h-offset);
          const k=pos>=0 && pos<3?cells[pos*n+i]:(Math.abs(pos)*7+i*4+round.serial)%9;
          if(activeLines && (!(activeLines>>row&1) || wins && !(wins>>row&1)))c.globalAlpha=.42;
          if(left && calm)text("—",x+w/2,y+11,bold,white);
          else symbol(k,x+w/2,y,Math.min(w-22,h-10));
          c.globalAlpha=1;
        }
        c.restore();
        const y=12+Math.floor(line[i]/n)*h;
        if(activeLines){
          for(let j=0;j<3;j++)if(activeLines>>j&1){
            const hit=wins>>j&1;
            box(x+6,12+j*h,w-12,h,0,null,hit?gold:j===0?"#ff709e":j===1?"#50defe":"#ffdd64",hit?10:5);
          }
        }else box(x+6,y,w-12,h,diner?24:0,null,won?gold:white,won?10:5);
        if(diner){
          for(let j=0;j<12;j++)ring(x+5,30+j*(boardH-60)/11,4,white);
          ring(x+7,y+h/2,11,gold);ring(x+w-7,y+h/2,11,gold);
        }
      }
    };
    const fixed=game.board.kind==="wheel" || game.board.kind==="dice";
    const board=BL.pokerSlotBoards.create(game,c,fixed?592:boardH,base,accent,rect,box,text,ring,symbol);
    const cut=BL.pokerSlotBonuses.create(game,c,boardH,base,accent,rect,box,text,ring,symbol);
    const countUp=new Array(25),winMs=2050;
    const rollingLabel=board?board.progress.toUpperCase()+"…":active;
    let last=-1,shown=null,serial=-1,route=-1,ready=false,result="",previousPath=-1,previousLines=0,wasRolling=false,lastPool=-1;
    const paint=(round,age,calm,near,selection=-1,lineCount=0,pool=game.seed,wait=0,player=null)=>{
      const duration=round?R.length(round):0,rolling=age<duration;
      // A changed route previews a fresh board, never a different verdict on the last spin.
      const modern=board && (!round || round.pick!==undefined || (!rolling && selection>=0));
      const actual=modern?round?.pick??game.board.start:round?.path??0;
      const path=rolling || selection<0?actual:selection;
      const lines=rolling || round?.offer || !lineCount?round?.lines??1:lineCount;
      // Once the final payout has shown, paint the idle board with the
      // same selections. Keep the bonus on screen while free play is due.
      if(round?.seals===7 && !round.offer && age-duration>=winMs)round=null;
      const preview=path!==actual || modern && round && (round.pick===undefined || round.lines && round.lines!==lines);
      const won=!preview && round && !rolling && round.win;
      const bonus=modern && !preview && round?.seals===7 && age>=round.baseMs;
      const ending=round && !preview && !rolling && !calm && age-duration<(won?winMs:1550);
      const celebrate=ending && won && round.win>round.bet && !round.offer;
      const waiting=bonus && round.offer && !rolling;
      const moving=player && (player.release || player.type==="aim" || player.deadline && !player.calm);
      const frame=player?(moving?-2100-Math.floor(performance.now()/33):-2000-player.turn*10-player.taps-Number(player.ready)):
        waiting?-1000-Math.ceil(wait/(calm?1000:100)):
        rolling?(calm && !bonus?-2:Math.floor(age/33)):ending?-3-Math.floor((age-duration)/40):-1;
      const scale=near?1:.25,resize=canvas.width!==768*scale;
      const amount=rolling?round.before:pool;
      if(amount===lastPool && !resize && ready===art.ready && shown===round && serial===round?.serial && route===round?.route && last===frame && previousPath===path && previousLines===lines)return;
      if(resize){canvas.width=768*scale;canvas.height=1300*scale;c.scale(scale,scale);}
      if(amount!==lastPool || resize || ready!==art.ready || shown!==round || rolling!==wasRolling){
        ready=art.ready;lastPool=amount;
        marquee(round,amount);
      }
      if(round && round.seals!==7 && (shown!==round || serial!==round.serial || route!==round.route)){
        const prefix=round.symbol===8?"JACKPOT  ":"WIN  ";
        result=round.win===round.bet?"STAKE RETURNED":round.win?prefix+money.format(round.win):"NO WIN";
        if(!round.demo && round.win>round.bet){
          for(let j=0;j<=24;j++)countUp[j]=prefix+money.format(Math.floor(round.win*(1-(1-j/24)**3)));
        }
      }
      shown=round;serial=round?.serial;route=round?.route;last=frame;previousPath=path;previousLines=lines;wasRolling=rolling;
      const cells=!round || preview?idle:round.cells;
      c.save();c.translate(0,boardY);c.beginPath();c.rect(0,0,768,boardH);c.clip();
      rect(0,0,768,boardH,diner?base:ink);
      const playing=rolling?round:null;
      if(modern && !bonus && fixed)c.scale(1,boardH/592);
      if(bonus){
        c.restore();c.save();c.translate(0,boardY);
        cut.render(round,age,calm,wait,player);
      }else if(modern && !news)board.paint(preview?null:round,age,calm,path,lines);
      else if(orbit || dial)instruments(playing,age,calm,cells,won);
      else if(rail)tapes(playing,age,calm,cells,won);
      else if(pick)cards(playing,age,calm,cells,won,path);
      else reels(playing,age,calm,cells,won,modern?R.lineMask(game.board,path,lines):0,won?round.wins:0);
      if(ending && modern && !bonus)board.finish(round,age-duration);
      if(celebrate){
        const phase=(age-duration)/winMs;
        c.globalAlpha=1-phase;
        for(let j=0;j<32;j++){
          // Send sparks up the sides, clear of the winning stops and labels.
          const u=(phase+j*.31)%1,side=22+(1+Math.sin(j*2.4+phase*tau))*21;
          const h=fixed && !bonus?592:boardH,x=j%2?side:768-side,y=h-43-u*(h-133);
          if(orbit)ring(x,y,5+5*phase,j%3?accent:gold,3);
          else rect(x-3,y,6,rail?16:8,j%3?accent:gold);
        }
      }
      c.restore();
      if(bonus){surface.version++;return;}
      rect(0,1184,768,116,ink);
      if(modern && (rolling || preview || !round))board.sealBar(preview?null:round,age,calm);
      else if(round?.demo && !modern)text(rolling?active:won?matches[round.symbol]:stakes,384,1251,bold,won?gold:white);
      else if(!round || preview){
        if(board)text(board.caption,384,1231,bold,white);
        text(stakes,384,board?1268:1251,board?small:bold,accent);
      }
      else{
        const ms=age-duration,banner=celebrate && !round.demo?countUp[Math.min(24,Math.floor(ms/50))]:result;
        if(modern)board.sealBar(round,age,calm,true);
        const center=modern?497:384;
        c.save();c.translate(center,1231);
        if(ending){
          const u=Math.min(1,ms/420),k=.84+.16*u+.24*Math.sin(Math.PI*u);
          c.scale(k,k);
        }
        text(rolling?(round.correction && age>(round.baseMs || duration)-1200?replay:rollingLabel):banner,0,0,bold,won?gold:white,modern?439:630);
        c.restore();
        text(stakes,center,1268,small,accent,modern?460:715);
      }
      surface.version++;
    };
    // The basement schedules the first paint on approach. A live round can paint first instead.
    return {surface,paint,kind,family,slant,labels,boardY,boardH,tap:fixed?(x,y,path)=>board.tap(x,y*592/boardH,path):board.tap,action:board?.action??action,progress:board?.progress??progress};
  };
  BL.pokerSlotFaces={create};
})();
