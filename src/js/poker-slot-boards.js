// The seated player and spectators read the same host stops. Each button
// covers a whole group. Tapping the glass only changes the group.
(()=>{
  "use strict";
  const BL=window.BL,R=BL.pokerSlotRules;
  const titles={
    obituary:["Spin","On air","BREAKING NEWS"],moon:["Launch","Ignition","ORBITAL ASCENT","Stage"],
    exit:["Depart","Boarding","LAST TRAIN OUT","Stop"],
    deep:["Dive","Diving","DIVE LOG","Dive"],
    farm:["Harvest","Growing","YIELD FARM"],bubble:["Pop","Popping","BUBBLE RUSH"],
    stable:["Drop","Dropping","RESERVE TEST"],toll:["Drop","Routing","FEE PLINKO"],
    ban:["Spin","Spinning","POLICY WHEEL"],gas:["Spin","Spinning","OCTANE WHEEL"],
    steak:["Roll","Rolling","STEAK DICE"],boil:["Roll","Rolling","HOT DICE"],
    trust:["Spin","Spinning","VAULT WILDS"],dev:["Spin","Spinning","STICKY BUGS"],
    quantum:["Spin","Spinning","QUANTUM WILDS"],vote:["Spin","Spinning","WHALE WILDS"],
    rug:["Spin","Spinning","CARPET CASCADE"],hq:["Spin","Spinning","OVERTIME"]
  };
  const labels={
    climb:["Early stops","Late stops"],pegs:["Center","Edges","Corners"],dice:["Low 2–6","High 8–12","Any pair"],
    wheel:["Pink · 2×","Blue · 2×","Stars · 3×"],draw:["Pink","Blue","Gold"]
  };
  const lines=["Straight","Zigzag"];
  const hints={
    news:"Match four on a lit line",sticky:"A wild locks its reel for a respin",expand:"A wild fills its whole reel",
    free:"3 FREE symbols start 2 free spins",cascade:"A cascade drops a free row",
    pegs:"Land in any lit pocket",draw:"2–3 hits return your bet · 4 pay 10×",
    wheel:"Cover six wedges or four stars"
  };
  const help={
    news:"One play in eight repeats its last stop for free. Only the final stops pay.",
    climb:"Cover the highlighted half of the route. Landing on a lit stop pays its multiplier.",
    draw:"Your color covers four symbols. Six of the twelve light up. Two or three hits return your bet. All four pay 10×.",
    pegs:"Choose a whole payout rail. The chip bounces six times and pays the multiplier on its final pocket.",
    dice:"Low pays 3× on 2–4 and 2× on 5–6. High pays 2× on 8–9 and 3× on 10–12. Any pair pays 6× on all doubles.",
    wheel:"Pink and Blue each cover six wedges. Stars covers all four starred wedges. Only your chosen group pays.",
    sticky:"A wild locks its reel and the other reels spin again once for free. Only the final lines pay.",
    expand:"A wild grows to fill its reel before the lines pay.",
    free:"Three FREE symbols award two free spins. Both spins pay at the original bet.",
    cascade:"A cascade clears the winning bottom row. Only the new top row pays again, even with one line active."
  };
  const keys=game=>game.board.strips?lines:labels[game.board.kind];
  const hint=(game,pick)=>{
    const b=game.board;
    if(b.steps)return "Land on any gold stop";
    if(b.kind==="dice")return pick===2?"Any double pays 6×":pick?"8–9 pay 2× · 10–12 pay 3×":"2–4 pay 3× · 5–6 pay 2×";
    return hints[b.kind];
  };
  const table=(game,pick,bet,symbols)=>{
    const {kind,size,steps,strips}=game.board,odds=new Map();
    const pct=p=>Number(p.toFixed(4))+"%",star=game.tickets*bet/10000;
    let rows="",i=0,miss=98-star,info=help[kind],note="Odds include all starts for your selected group.";
    const unit=strips?game.bets[0]:bet;
    const add=(name,p,x)=>{
      rows+='<dt>'+name+' <small>'+pct(p)+'</small></dt><dd>'+BL.pokerSlotMachine.money(x*unit)+' chips</dd>';
    };
    if(strips){
      const count=bet/unit;
      info=count+(count===1?" line":" lines")+" × "+unit+" chips. Match "+game.line.length+
        " across a lit line. Each line pays separately and all wins add up. "+info;
      if(kind==="sticky" || kind==="expand")info+=" Wilds replace any ordinary symbol.";
      const extra=kind==="free"?2:kind==="cascade"?1:0;
      for(const k of [7,5,1,4,2,3,6,0]){
        const p=game.lineWeights[k]/10000;
        add((kind==="cascade"?"Bottom · ":"")+symbols[k]+" "+R.pay[k]+"×",p*(8-extra)/8,R.pay[k]);
        if(extra)add((kind==="cascade"?"Other / drop · ":"Free · ")+symbols[k],p,R.pay[k]);
      }
      note=extra?"Odds are per line. One in eight starts triggers the bonus. Bonus odds are per extra "+(extra===2?"spin.":"row."):"Odds are per line including respins and wilds.";
      note+=" Seals and jackpots use the total cost once per pull.";
    }else{
      if(steps){
        const split=Math.ceil(steps.length/2),count=pick?steps.length-split:split;
        let x=1;
        for(let j=0;j<steps.length;j++){
          x*=steps[j];
          if((j>=split)===!!pick)odds.set(x,81/(count*x));
        }
        i=pick?split:0;
      }else for(let j=0;j<size;j++){
        const x=R.award(game.board,pick,j);
        if(x)odds.set(x,(odds.get(x)||0)+81/size);
      }
      for(const [x,p] of odds){
        miss-=p;
        add(steps?titles[game.id][3]+" "+(++i):x===1?"Stake returned":"Pays "+x+"×",p,x);
      }
      add("Miss",miss,0);
    }
    return '<p>'+info+'</p><dl>'+rows+'<dt>Jackpot <small>'+pct(star)+'</small></dt><dd>Full pot</dd></dl>'+BL.pokerSlotBonuses.details(game)+
      '<p>'+note+' Stops are weighted. A jackpot replaces the ordinary payout. Returns include your bet. Each paid start adds 2% to the pot. The jackpot pays whole chips and rolls the fraction into the '+BL.pokerSlotMachine.money(game.seed/100)+' chip seed. Base return is 96% including player contributions. While B2 is occupied, each regular’s pull adds another 2% of the minimum bet. Only players can win the jackpot. Chips have no cash value.</p>';
  };
  const numbers=Array.from({length:12},(_,i)=>String(i+1).padStart(2,"0"));
  const multipliers=Array.from({length:73},(_,i)=>i+"×");
  const tau=Math.PI*2,ink="#070b22",gold="#ffd666",white="#fff9ed",hot="#ff5487",cool="#48e5ff",ok="#78ffac";
  const colors=[hot,cool,gold],names=["PINK","BLUE","GOLD"],wheelNames=["PINK","BLUE","STARS"];
  const mono=32,big=54,fine=25;
  const smooth=t=>t*t*(3-2*t),unit=t=>Math.max(0,Math.min(1,t));
  const create=(game,c,H,base,accent,rect,box,text,ring,symbol)=>{
    const {id,board}=game,{kind,steps,strips}=board,n=game.line.length;
    const [action,progress,title]=titles[id];
    const caption=strips?"MATCH  "+n+"    •    "+game.bets[0]+" PER LINE":title+"    /    "+action.toUpperCase();
    const values=steps?.map((_,i)=>steps.slice(0,i+1).reduce((a,b)=>a*b,1)+"×");
    const lift=id==="moon",down=id==="deep",train=id==="exit";
    const pipe=(x,y,u,v,w,color)=>{
      c.lineWidth=w;c.strokeStyle=color;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
    };
    const sheen=c.createLinearGradient(0,65,0,H-10);
    sheen.addColorStop(0,"#000522d9");sheen.addColorStop(.17,"#ffffff19");
    sheen.addColorStop(.5,"#ffffff00");sheen.addColorStop(.84,"#ffffff12");sheen.addColorStop(1,"#00031bbd");
    const lamp=(x,y,r,color)=>{
      ring(x,y,r+3,ink);ring(x,y,r,color);ring(x-r*.23,y-r*.3,r*.42,white);
    };
    // Keep the entire marker, including the idle stop, between the
    // heading and the result lamps. The first half step is the run-in.
    const header=61,marker=65,inset=marker+18;
    const origin=down?header+inset:H-inset;
    const delta=steps?(down?1:-1)*(H-header-2*inset)/(steps.length-.5):0;
    const stopY=step=>origin+delta*step;
    const ladder=(r,t,pick)=>{
      const n=steps.length,level=r?.level??0,fail=r && r.value>0;
      if(lift || down){
        for(let i=0;i<55;i++)ring(24+i*59%431,86+i*i*27%(H-112),2+i%4,i%3?base:accent,down?2:0);
      }else{
        for(let i=0;i<2;i++)pipe(151+i*94,74,151+i*94,H-24,9,accent);
        for(let i=0;i<23;i++)rect(131,91+i*21,135,6,base);
      }
      for(let j=0;j<n;j++){
        const y=stopY(j+.5),done=r && j===level && t===1;
        const tint=done?(fail?hot:ok):(j>=Math.ceil(n/2))===!!pick?gold:"#8893af";
        pipe(270,y,342,y,3,tint);pipe(414,y,470,y,3,tint);
        ring(322,y,12,tint);ring(322,y,6,ink);
        text(numbers[j],379,y+9,mono,tint);
        box(470,y-28,268,56,14,done?base:ink,tint,done?5:3);
        text(values[j],604,y+12,48,done?white:tint,210);
      }
      const y=stopY((level+.5)*smooth(t)),x=198+(train?0:35*Math.sin(t*Math.PI));
      if(lift && t<1){
        const flame=Math.min(1,(H-y-marker-8)/42);
        for(let i=0;i<6;i++)ring(x,y+52+(4+9*i)*flame,(19-i*2)*flame,i%2?hot:gold);
      }
      ring(x,y,marker,fail && t===1?hot:accent);ring(x,y,marker-6,ink);symbol(1,x,y,102);
      if(fail && t===1)text("×",x,y+29,104,hot);
    };
    const pocketY=H-95;
    const pocket=(i,fill,edge,stroke)=>box(25+i*104,pocketY,94,73,10,fill,edge,stroke);
    const plinko=(r,t,pick)=>{
      text(title,384,43,mono,white);
      const h=(pocketY-129)/6,pay=R.pegs[pick];
      for(let i=0;i<6;i++)for(let j=0;j<=i;j++){
        const x=384+104*(j-i*.5),y=109+i*h;
        if(id==="toll")box(x-17,y-7,34,14,5,base,gold);
        else lamp(x,y,12,accent);
      }
      for(let i=0;i<7;i++){
        const x=72+i*104,lit=r && t===1 && R.count(r.value)===i;
        pocket(i,lit?gold:pay[i]?base:ink,lit?white:pay[i]?gold:accent,lit?6:3);
        text(multipliers[pay[i]],x,pocketY+47,mono,lit?ink:pay[i]?white:accent,88);
      }
      const step=t*6,k=Math.floor(step),u=step-k,v=r?.value??0;
      let x=384;
      for(let i=0;i<k;i++){
        const dx=v>>i&1?52:-52;
        pipe(x,93+i*h,x+dx,93+(i+1)*h,4,gold);x+=dx;
      }
      x+=(v>>k&1?52:-52)*u;
      const y=93+step*h-88*u*(1-u);
      ring(x,y,28,gold);ring(x,y,21,ink);text("₿",x,y+10,mono,gold);
    };
    const tints=colors.map(color=>color+"16");
    const idle=Array.from({length:n*3},(_,i)=>(i%n*3+Math.floor(i/n)*2+game.index)%8);
    const sticky=kind==="sticky",expand=kind==="expand",free=kind==="free",cascade=kind==="cascade";
    const first=R.reelTime(n),w=726/n,h=(H-86)/3;
    const stamp=(k,x,y,d)=>{
      if(d<=0)return;
      if(k<R.WILD){symbol(k,x,y,d);return;}
      // Scale the lettering and outline with the disc during a wild reveal.
      const wild=k===R.WILD;
      c.save();c.translate(x,y);c.scale(d/132,d/132);
      ring(0,0,65,gold);ring(0,0,59,ink);ring(0,0,53,wild?"#bb215c":"#6032cc");
      text("✦",0,-11,mono,white,48);
      box(-63,-7,126,48,6,gold,ink,3);
      text(wild?"WILD":"FREE",0,30,34,ink,114);
      c.restore();
    };
    const cellFrame=(x,y,fill,edge,stroke)=>box(x-w/2+10,y-h*.45,w-20,h*.9,12,fill,edge,stroke);
    const reels=(r,age,pick,calm,lines)=>{
      const extra=r?.feature && age>=first,second=extra && free && age>=first+R.bonusTime;
      const cells=extra?second?r.last:r.next:r?r.cells:idle;
      const wins=!r?0:extra?second?r.lastWins:r.nextWins:r.feature && !cascade?0:r.wins;
      const active=extra && cascade?1:R.lineMask(board,pick,lines);
      const elapsed=extra?age-first-(second?R.bonusTime:0):age;
      const falling=extra && cascade,opening=extra && expand;
      const start=extra?opening?650:falling?840:R.bonusTime-300:first-290;
      const settled=!r || elapsed>=start;
      const banner=extra?free?second?"FREE SPIN   2 / 2":"FREE SPIN   1 / 2":
        sticky?"WILD HELD   •   RESPIN":expand?"WILD REEL":"CASCADE   •   NEW ROW":
        free?"3 FREE   •   2 EXTRA SPINS":cascade?"BOTTOM ROW   •   CASCADE":sticky?"STICKY WILD   •   RESPIN":"EXPANDING WILD";
      text(banner,384,43,34,extra?gold:white,670);
      // Reserve room for the bounce and the winning symbol’s peak scale.
      const d=Math.min(w-26,h*.9-10)*.9;
      for(let i=0;i<n;i++){
        const x=21+(i+.5)*w;
        const held=extra && sticky && i===r.wild%n;
        const stop=extra?740+i*(R.bonusTime-1040)/(n-1):990+i*265;
        const left=!r || held || falling || opening?0:Math.max(0,stop-Math.max(extra?130:350,elapsed));
        const travel=left<250?left*left/145:250*250/145+(left-250)*3.45;
        const drop=falling?unit((elapsed-250-i*50)/390):0;
        const shift=falling?h*(1-drop*drop):travel;
        const steps=Math.floor(shift/h),offset=shift-steps*h;
        const bounce=r && !held && !falling && !opening?Math.sin(Math.PI*unit((elapsed-stop)/118))*4:0;
        box(x-w/2+2,70,w-4,H-80,11,held?"#613707":ink,held?gold:accent,held?6:2);
        c.save();c.beginPath();c.rect(x-w/2+5,73,w-10,H-86);c.clip();
        for(let j=0;j<(offset?4:3);j++){
          const pos=j+steps,y=73+(j+.5)*h-offset;
          const k=pos<3?cells[pos*n+i]:falling?r.cells[2*n+i]:(pos*5+i*3+(r?.serial??0))%8;
          const line=j<3 && pick && i%2?2-j:j,hit=j<3 && settled && (wins>>line&1);
          if(pos===3 && falling)c.globalAlpha=1-drop;
          else if(settled && wins && !hit)c.globalAlpha=.39;
          else if(settled && !(active>>line&1) && k!==R.BONUS && k!==R.WILD)c.globalAlpha=.45;
          const beat=hit && !calm?Math.sin(Math.PI*unit((elapsed-start-i*172)/410)):0;
          if(hit)cellFrame(x,y,base,gold,6);
          else if(active>>line&1){
            rect(x-w/2+6,y-h*.46,w-12,h*.92,tints[line]);
            rect(x-w/2+6,y-h*.46,w-12,5,colors[line]);
          }
          if(opening && i===r.wild%n && r.cells[j*n+i]!==R.WILD && j<3){
            const u=unit((elapsed-90)/460);
            if(u<.5)stamp(r.cells[j*n+i],x,y,d*(1-2*u));
            else stamp(k,x,y,d*(2*u-1));
          }else stamp(k,x,y+bounce,d*(1+.095*beat));
          c.globalAlpha=1;
        }
        rect(x-w/2,70,w,H-77,sheen);
        c.restore();
      }
      // The idle glass and the keys show the same paths. Keep their
      // colors separate at crossings and clear the paths on launch.
      if(!r){
        for(let j=0;j<3;j++){
          if(!(active>>j&1))continue;
          c.beginPath();
          for(let i=0;i<n;i++){
            const x=21+(i+.5)*w,y=73+(Math.floor(R.cell(n,pick,j,i)/n)+.5)*h;
            if(!i)c.moveTo(16,y);
            c.lineTo(x,y);
            if(i===n-1)c.lineTo(752,y);
          }
          c.globalAlpha=.78;
          c.strokeStyle=ink;c.lineWidth=12;c.stroke();
          c.strokeStyle=colors[j];c.lineWidth=6;c.stroke();
          c.globalAlpha=1;
          lamp(17,73+(j+.5)*h,11,colors[j]);
        }
      }
      if(!settled || !wins)return;
      // Trace the actual paid line from left to right. Each stop
      // blooms as the travelling highlight reaches it.
      const clock=calm?3000:elapsed-start;
      const speed=elapsed>=start && r.feature && (!extra || free && !second)?260:990;
      let delay=0;
      for(let row=0;row<3;row++){
        if(!(wins>>row&1))continue;
        const q=unit((clock-delay)/speed)*(n-1),pulse=unit((clock-delay)/1950);
        for(let i=0;i<n;i++){
          const x=21+(i+.5)*w,y=73+(Math.floor(R.cell(n,pick,row,i)/n)+.5)*h;
          if(i>q)break;
          const glow=Math.sin(Math.PI*unit((q-i)*1.5));
          cellFrame(x,y,null,glow>.25?white:gold,6+glow*4);
          if(i===n-1 || pulse===1)continue;
          const other=73+(Math.floor(R.cell(n,pick,row,i+1)/n)+.5)*h;
          const u=unit(q-i),a=x+w*u,b=y+(other-y)*u;
          c.globalAlpha=unit((1-pulse)*4);
          pipe(x,y,a,b,15,ink);pipe(x,y,a,b,9,gold);pipe(x,y,a,b,4,white);
          if(u<1){ring(a,b,27,"#ffd33a88");lamp(a,b,15,gold);}
          c.globalAlpha=1;
        }
        if(speed>260)delay+=210;
      }
    };
    const dy=(H-147)/4,radius=dy*.415,bubble=id==="bubble";
    const drawY=i=>128+(Math.floor(i/3)+.5)*dy;
    const drawFrame=(x,y,fill,color,stroke)=>{
      if(bubble){
        if(fill)ring(x,y,radius,fill);
        ring(x,y,radius,color,stroke);
      }else box(x-90,y-radius,180,2*radius,14,fill,color,stroke);
    };
    const collect=(r,t,pick)=>{
      const mask=r?R.draws[r.value]:0,shown=Math.floor(t*6);
      let seen=0,hits=0;
      for(let i=0;i<12;i++){
        const j=i%3,x=144+240*j,y=drawY(i);
        const hit=(mask&1<<i) && ++seen<=shown,chosen=pick===j,color=colors[j];
        if(chosen && hit)hits++;
        if(i<3){
          box(x-110,74,220,H-88,21,chosen?base:ink,color,chosen?7:2);
          text(names[j],x,114,mono,chosen?white:color);
        }
        if(!hit)c.globalAlpha=chosen?.75:.46;
        drawFrame(x,y,hit?color:ink,color,4);
        if(bubble)ring(x-radius*.5,y-radius*.55,6,white);
        symbol(1+j,x,y,radius*(hit?1.88:1.46));
        c.globalAlpha=1;
        if(hit)lamp(x+(bubble?68:72),y,11,chosen?ok:white);
      }
      for(let j=0;j<4;j++)lamp(69+j*43,31,10,j<hits?ok:base);
      text("4 HITS   •   10×",469,43,mono,white);
    };
    const price=game.bets[0]+" CHIPS PER LINE";
    const sealBar=(r,age)=>{
      const t=r?unit((age-350)/((r.baseMs || r.duration)-920)):0;
      for(let j=0;j<3;j++){
        const x=76+68*j,on=r && t*3>=j+1 && r.seals>>j&1;
        ring(x,1240,30,on?gold:base);ring(x,1240,26,ink);
        text("₿",x,1252,mono,on?gold:"#86859c");
      }
      if(!r && strips){
        text(price,497,1231,mono,white,450);
        text("3 SEALS   •   BONUS",497,1272,fine,gold,421);
      }else text(r?.baseMs && t===1?"BONUS UNLOCKED":"3 SEALS   •   BONUS",497,1251,mono,gold,421);
    };
    // Draw the pair highlight in the same local coordinates as the die.
    // Its silhouette includes the side below the face, even at rest.
    const dieDepth=18;
    const placeDie=(i,u)=>{
      c.translate(231+306*i,252-23*Math.abs(Math.sin(4*Math.PI*u))*(1-u));
      c.scale(.94,.94);
      c.rotate((i?-1:1)*(tau*(1-u)**2+.09));
    };
    const dieBox=(y,depth,pad,fill,edge,weight)=>{
      const half=106+pad;
      box(-half,y-half,2*half,2*half+depth,36+pad,fill,edge,weight);
    };
    const finish=(r,ms)=>{
      const t=unit(ms/1550),color=r.win?gold:accent;
      if(t===1)return;
      const wave=Math.sin(t*Math.PI);
      c.globalAlpha=wave;
      const stroke=4+4*wave;
      if(kind==="news" && r.win){
        for(let j=0;j<3;j++)if(r.wins>>j&1){
          const x=26+716*unit((ms-110*j)/930),y=12+(H-24)*(j+.5)/3;
          pipe(20,y,x,y,12,ink);pipe(20,y,x,y,6,gold);
          lamp(x,y,18,white);
        }
      }else if(kind==="wheel"){
        // The winning sector comes to rest under the pointer.
        c.save();c.translate(384,H*.55);
        c.beginPath();
        c.arc(0,0,213,-Math.PI/2-tau/24,-Math.PI/2+tau/24);
        c.arc(0,0,99,-Math.PI/2+tau/24,-Math.PI/2-tau/24,true);
        c.closePath();c.strokeStyle=color;c.lineWidth=stroke;c.stroke();c.restore();
      }else if(kind==="dice"){
        const a=r.value%6+1,b=Math.floor(r.value/6)+1;
        if(r.pick===2){
          for(let i=0;i<2;i++){
            c.save();placeDie(i,1);
            dieBox(0,dieDepth,10+4*wave,null,color,7);
            c.restore();
          }
        }else diceCell(a+b-2,66,null,color,stroke-1);
      }else if(kind==="draw"){
        for(let i=0;i<12;i++)if(R.draws[r.value]&1<<i && i%3===r.pick)
          drawFrame(144+240*r.pick,drawY(i),null,white,stroke);
      }else if(kind==="pegs"){
        pocket(R.count(r.value),null,color,stroke);
      }
      for(let j=0;j<24;j++){
        const x=18+732*j/23;
        if((j+Math.floor(ms/75))%4>=2)continue;
        if(!strips && kind!=="draw" && (x<110 || x>658))ring(x,9,5,color);
        if(!strips && kind!=="draw")ring(768-x,H-8,5,color);
      }
      c.globalAlpha=1;
    };
    const totals=Array.from({length:11},(_,i)=>String(i+2)),pairs=["1·1","2·2","3·3","4·4","5·5","6·6"];
    const diceCell=(i,width,fill,edge,stroke)=>box(21+(i+.04)*width,436,width*.92,75,10,fill,edge,stroke);
    const dice=(r,t,pick)=>{
      const a=r?r.value%6+1:3,b=r?Math.floor(r.value/6)+1:4;
      const pair=pick===2,stop=r && t===1;
      box(30,90,708,322,90,base,gold,6);
      box(44,104,680,294,77,"#080316a1",accent,3);
      for(let i=0;i<2;i++){
        const u=unit(t*(i?1:1.21));
        const face=!r || u===1?i?b:a:1+Math.floor(19*u+3*i)%6;
        c.save();placeDie(i,u);
        dieBox(dieDepth,0,0,i?base:"#9b8275",ink,6);
        dieBox(0,0,0,i?accent:white,gold,5);
        dieBox(0,0,-8,null,"#ffffffba",4);
        if(face%2)ring(0,0,20,ink);
        for(let j=-1;j<=1;j+=2){
          if(face>=2)ring(j*58,j*58,19,ink);
          if(face>=4)ring(-j*58,j*58,19,ink);
          if(face===6)ring(j*58,0,19,ink);
        }
        c.restore();
      }
      const W=726/(pair?6:11);
      for(let i=0;i<(pair?6:11);i++){
        const on=pair || (pick?i>=6:i<=4),landed=stop && (pair?a===b && a===i+1:a+b===i+2);
        const x=21+(i+.5)*W,color=landed?white:on?gold:"#7781a3";
        diceCell(i,W,landed?white:on?base:ink,color,on?4:2);
        text(pair?pairs[i]:totals[i],x,486,mono,landed?ink:color);
      }
      text(stop?pair?a===b?"DOUBLE":"NO PAIR":totals[a+b-2]:pair?"ANY PAIR":pick?"HIGH   8–12":"LOW   2–6",384,45,42,white);
      text(pair?"ANY DOUBLE   •   6×":pick?"8–9   2×      /      10–12   3×":"2–4   3×      /      5–6   2×",384,560,mono,accent);
    };
    let wheelStop=0;
    const wheel=(r,t,pick)=>{
      wheelStop=r?.value??0;
      const angle=(r?((1-t)**3-1)*(4+r.value/12)*tau:0)-Math.PI/2;
      text(title,384,42,mono,white);
      c.save();c.translate(384,H*.55);
      ring(0,0,242,base);ring(0,0,242,gold,5);
      for(let i=0;i<12;i++){
        const a=angle+i*tau/12,selected=R.award(board,pick,i);
        c.beginPath();c.moveTo(0,0);c.arc(0,0,218,a-tau/24,a+tau/24);c.closePath();
        c.fillStyle=i%2?cool:hot;c.fill();c.lineWidth=5;c.strokeStyle=ink;c.stroke();
        if(!selected){c.fillStyle="#05072499";c.fill();}
        c.save();c.rotate(a+Math.PI/2);
        text(i%2?"◆":"●",0,-151,big,selected?ink:white);
        if(i%3===0)text("★",0,-105,42,pick===2?ink:gold);
        lamp(0,-230,8,selected?white:gold);
        c.restore();
      }
      ring(0,0,93,ink);ring(0,0,93,gold,6);symbol(1,0,0,143);
      c.fillStyle=white;c.beginPath();c.moveTo(-30,-255);c.lineTo(30,-255);c.lineTo(0,-199);c.fill();
      for(let i=0;i<3;i++){
        const y=-129+129*i;
        box(-375,y-42,123,84,19,ink,colors[i],i===pick?6:2);
        text(wheelNames[i],-313,y-3,fine,colors[i],107);
        text(i===2?"3×":"2×",-313,y+30,mono,white);
        text(i===0?"●":i===1?"◆":"★",310,y+17,big,colors[i]);
        if(i===pick)ring(310,y,46,colors[i],4);
      }
      c.restore();
    };
    const draw={climb:ladder,draw:collect,pegs:plinko,dice,wheel}[kind];
    const paint=(r,age,calm,pick,lines)=>{
      const t=r?unit((age-380)/((r.baseMs || r.duration)-550)):0;
      rect(0,0,768,H,ink);rect(0,0,768,header,base);
      if(calm && t<1)r=null;
      if(strips)reels(r,age,pick,calm,lines);
      else{
        if(steps)text(title,384,43,mono,white);
        draw(r,r?t:0,pick);
      }
    };
    const tap=(x,y)=>{
      if(x<0 || x>=768 || y<header || y>=H)return;
      if(kind==="draw" && x>=24 && x<744)return Math.floor((x-24)/240);
      if(kind==="wheel"){
        const u=x-384,v=y-H*.55,d=Math.hypot(u,v);
        if(Math.abs(u)>252 && Math.abs(v)<176)return Math.round(v/129)+1;
        if(d>=96 && d<=228){
          const j=(wheelStop+Math.round(Math.atan2(u,-v)*12/tau)+12)%12;
          return d<152 && j%3===0?2:j%2;
        }
      }else if(kind==="pegs" && y>pocketY){
        const distance=Math.abs(384-x);
        return distance<52?0:distance<260?1:2;
      }
    };
    return {paint,tap,action,progress,caption,finish,sealBar};
  };
  BL.pokerSlotBoards={create,keys,hint,table};
})();
