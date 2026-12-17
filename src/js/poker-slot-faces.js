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
  const meter=new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
  const money=new Intl.NumberFormat("en-US"),tau=2*Math.PI;
  const ink="#060920",white="#fff9df",gold="#ffcb52";
  const mono="900 32px monospace",small="900 26px system-ui",bold="900 40px system-ui";
  const create=({game,theme},art,tile,themes)=>{
    const {id,index,title,line,bets}=game,n=line.length;
    const [base,accent,first,token,extra,tag]=theme;
    const [kind,action,progress,kicker,deck,paths]=designs[id];
    const news=kind==="news",orbit=kind==="orbit",rail=kind==="rail",pick=kind==="pick",
      dial=kind==="dial",diner=kind==="diner",paper=id==="ban" || id==="vote";
    const labels=["Falling chart",token,"Gravestone","Newspaper","Bitcoin","Beacon","Banana","Gorilla","Star"];
    const symbols=[-1,index,-1,-1,-1,-1,-1,-1,-1];
    if(deck){
      symbols[2]=deck[0];symbols[3]=deck[1];symbols[5]=deck[2];
      for(const k of [2,3,5])labels[k]=symbols[k]===2?"Globe":themes[symbols[k]][3];
    }
    const idle=Array.from({length:3*n},(_,k)=>(k+index)%9);
    idle[line[0]]=1;idle[line[1]]=7;
    const canvas=document.createElement("canvas"),c=canvas.getContext("2d");
    const surface={canvas,version:0,rect:[-.608,1.1,1.216,2.1],smooth:true,tessellated:true};
    const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
    const text=(s,x,y,font,color,width=732)=>{
      c.font=font;c.fillStyle=color;c.textAlign="center";c.fillText(s,x,y,width);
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
      if(!news && (k===7 || symbols[k]>=0)){
        if(tile(c,art,k===7?index:symbols[k],k!==7,left,top,size))return;
      }else if(art.ready && art.icons.naturalWidth){
        c.drawImage(art.icons,k%3*300,Math.floor(k/3)*300,300,300,left,top,size,size);return;
      }
      text(labels[k],x,y+10,small,white,size);
    };
    const name=title.toUpperCase(),part=first.toUpperCase(),rest=name.slice(first.length+1);
    const stakes="BET   "+bets.join("   /   ")+"   CHIPS",replay=extra+"   •   RE-SPIN";
    const routes=paths?.map(p=>p.toUpperCase()+"   /   MATCH "+n);
    const matches=R.pay.map(f=>"MATCH    •    "+f+"×");
    const active=progress.toUpperCase()+"…";
    const header=()=>{
      if(news && art.ready && art.news.naturalWidth){
        c.drawImage(art.news,0,0,768,383);return;
      }
      rect(0,0,768,390,base);
      if(rail){
        rect(0,0,768,288,ink);
        for(let y=0;y<288;y+=18)rect(0,y,768,2,base);
        tile(c,art,index,false,488,0,280);
        box(22,22,426,46,5,accent);
        text(kicker,235,56,mono,ink,400);
        text(part,246,161,"900 84px monospace",white,450);
        text(rest,246,248,"900 85px monospace",accent,450);
      }else if(orbit){
        const sky=c.createRadialGradient(225,30,15,220,60,590);
        sky.addColorStop(0,base);sky.addColorStop(.82,ink);
        rect(0,0,768,330,sky);rect(0,0,768,330,"#05032191");
        for(let i=0;i<88;i++)ring(i*131%768,i*i*71%319,1+i%3,white);
        portrait(610,157,268);
        text(kicker,235,62,mono,accent,412);
        text(part,235,164,"italic 1000 106px system-ui",white,446);
        text(rest,235,268,"italic 1000 112px system-ui",accent,440);
      }else if(diner){
        for(let x=0;x<768;x+=64)rect(x,0,32,306,"#ffffff24");
        box(22,24,724,255,66,"#ddcaa4",gold,8);
        portrait(162,151,210);
        text(kicker,497,87,small,base,400);
        text(part,497,162,"italic 900 78px Georgia,serif",ink,420);
        text(rest,497,244,"italic 900 92px Georgia,serif",base,410);
        for(let j=0;j<25;j++)ring(24+30*j,306,7,white);
      }else if(pick){
        rect(0,0,768,312,paper?"#e1c490":ink);
        for(let j=0;j<24;j++)rect(j*32,4,20,10,base);
        tile(c,art,index,false,17,22,278);
        const fg=paper?ink:white;
        text(kicker,524,73,small,paper?base:accent,420);
        text(part,524,166,"900 91px Georgia,serif",fg,421);
        text(rest,524,251,"900 89px Georgia,serif",paper?base:gold,420);
        rect(318,273,411,5,base);
      }else{
        rect(0,0,768,302,ink);
        for(let i=0;i<6;i++)ring(384,155,180+i*34,base,3);
        portrait(384,126,205);
        box(26,217,716,86,36,ink,accent,4);
        text(name,384,281,"italic 1000 69px system-ui",white,661);
        text(kicker,139,122,small,accent,240);
        text("✦  B2  ✦",627,122,mono,accent,222);
      }
    };
    // The orbit and departure boards put the prize below the action.
    const bottom=orbit || rail,cap=news?383:rail?284:320;
    const boardY=cap+56+(bottom?0:222),boardH=1184-cap-56-222;
    const prizeY=bottom?962:cap+56;
    const marquee=(round,amount,scale)=>{
      header();
      rect(0,cap,768,56,base);rect(0,cap,768,56,"#05041d73");
      text(news?"BREAKING NEWS   •   OBITUARY #"+(477+(round?.demo?0:round?.serial||0)):tag,384,cap+40,"900 32px system-ui","#fff");
      rect(0,prizeY,768,222,news?"#14072f":ink);
      rect(0,prizeY+218,768,4,accent);
      text(rail?"◆   JACKPOT   /   CHIPS   ◆":"✦    P R O G R E S S I V E    J A C K P O T    ✦",384,prizeY+46,mono,rail?accent:gold);
      const gradient=c.createLinearGradient(0,prizeY+66,0,prizeY+202);
      gradient.addColorStop(0,white);gradient.addColorStop(.48,rail || dial?accent:"#ffef80");
      gradient.addColorStop(.55,rail || dial?accent:"#ffad11");gradient.addColorStop(1,white);
      c.shadowBlur=5*scale;c.shadowColor=rail || dial?base:"#ff6500";
      const amountText=meter.format(amount/100);
      c.font=rail?"900 152px monospace":"900 156px system-ui";
      c.strokeStyle="#0b081d";c.lineWidth=9;c.strokeText(amountText,384,prizeY+187,732);
      text(amountText,384,prizeY+187,c.font,gradient);
      c.shadowBlur=0;
      // Keep the bright cabinet trim out of the sign's tonal range.
      rect(0,0,768,cap+56,"#06062329");
      rect(0,prizeY,768,222,"#09092924");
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
        if(left && calm)text("?",0,27,"900 90px system-ui",white);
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
            text(chosen?"?":"◆",0,16,"900 54px Georgia,serif",white);
          }else symbol(cells[k],0,0,Math.min(w,h)-34);
          if(!chosen)rect(-w/2+9,-h/2+9,w-18,h-18,"#03061d77");
          c.restore();
        }
      }
    };
    const reels=(round,age,calm,cells,won)=>{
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
          if(left && calm)text("—",x+w/2,y+11,bold,white);
          else symbol(k,x+w/2,y,Math.min(w-22,h-10));
        }
        c.restore();
        const y=12+Math.floor(line[i]/n)*h;
        box(x+6,y,w-12,h,diner?24:0,null,won?gold:white,won?10:5);
        if(diner){
          for(let j=0;j<12;j++)ring(x+5,30+j*(boardH-60)/11,4,white);
          ring(x+7,y+h/2,11,gold);ring(x+w-7,y+h/2,11,gold);
        }
      }
    };
    let last=-1,shown=null,serial=-1,ready=false,result="",previousPath=-1,wasRolling=false;
    const paint=(round,age,calm,near,selection=-1)=>{
      const duration=round?R.length(round):0,rolling=age<duration;
      // A changed route previews a fresh board, never a different verdict on the last spin.
      const actual=round?.path??0,path=rolling || selection<0?actual:selection;
      const preview=path!==actual;
      const won=!preview && round && !rolling && round.win;
      const celebrate=won && !calm && round.win>round.bet && age<duration+1100;
      const frame=rolling?(calm?-2:Math.floor(age/33)):celebrate?-3-Math.floor(age/50):-1;
      const scale=near?1:.25,resize=canvas.width!==768*scale;
      if(!resize && ready===art.ready && shown===round && serial===round?.serial && last===frame && previousPath===path)return;
      if(resize){canvas.width=768*scale;canvas.height=1300*scale;c.scale(scale,scale);}
      if(resize || ready!==art.ready || shown!==round || rolling!==wasRolling){
        ready=art.ready;
        marquee(round,rolling?round.before:round?.pool??game.seed,scale);
      }
      if(round && !round.demo && shown!==round)result=round.symbol===8?"JACKPOT  "+money.format(round.win):
        round.win===round.bet?"STAKE RETURNED":round.win?"WIN  "+money.format(round.win):"NO WIN";
      shown=round;serial=round?.serial;last=frame;previousPath=path;wasRolling=rolling;
      const cells=!round || preview?idle:round.cells;
      c.save();c.translate(0,boardY);c.beginPath();c.rect(0,0,768,boardH);c.clip();
      rect(0,0,768,boardH,diner?base:ink);
      const playing=rolling?round:null;
      if(orbit || dial)instruments(playing,age,calm,cells,won);
      else if(rail)tapes(playing,age,calm,cells,won);
      else if(pick)cards(playing,age,calm,cells,won,path);
      else reels(playing,age,calm,cells,won);
      if(celebrate){
        const phase=(age-duration)/1100;
        c.globalAlpha=1-phase;
        for(let j=0;j<32;j++){
          const a=j*2.4,r=(80+(j%6)*18)*phase,x=384+Math.sin(a)*r*2,y=boardH/2+Math.cos(a)*r*1.7;
          if(orbit)ring(x,y,6+8*phase,j%2?accent:gold,3);
          else rect(x,y,7,rail?20:8,j%2?accent:gold);
        }
      }
      c.restore();
      rect(0,1184,768,116,ink);
      if(round?.demo)text(rolling?active:won?matches[round.symbol]:stakes,384,1251,bold,won?gold:white);
      else if(!round || preview)text(stakes,384,1251,bold,white);
      else{
        text(rolling?(round.correction && age>duration-1200?replay:active):result,384,1231,bold,won?gold:white);
        text(stakes,384,1268,small,accent);
      }
      surface.version++;
    };
    paint(null,0,false,false);
    return {surface,paint,kind,labels,paths,action,progress};
  };
  BL.pokerSlotFaces={create};
})();
