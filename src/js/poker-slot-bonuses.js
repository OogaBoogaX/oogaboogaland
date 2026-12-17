// A bonus owns the whole playing field but never covers the title or
// meter. Seated play and the spectator clock reveal the same stops.
(()=>{
  "use strict";
  const BL=window.BL,F=BL.pokerSlotFeatures;
  const ink="#060820",white="#fff9e5",gold="#ffcf51",red="#ff5874",green="#63fac2",blue="#60ccff";
  const tau=Math.PI*2,small=25,bold=34,mono=31,large=48;
  const shades=[red,blue,gold,green,"#de82ff","#ffa452","#cbff7c","#eeeeff"];
  const digits=Array.from({length:80},(_,i)=>String(i));
  const issues=["POWER PANIC","DEAD AGAIN","BAN IMMINENT","LAST BLOCK","NO DEMAND"];
  const logs=["wallet.js","node.js","relay.js","fees.js","test.js"];
  // The bank has already drawn the stops. A player's three moves control
  // their reveal and earn stars locally. No skill input goes to the host.
  // Each cabinet has one action per stage, in opening / ordinary / upgraded
  // order. Every stage plays with Space or the same tap on the glass.
  const aim=verb=>({verb,type:"aim"}),cue=verb=>({verb,type:"cue"}),burst=verb=>({verb,type:"burst"});
  const tasks={
    obituary:[cue("Stamp"),aim("Check"),burst("Broadcast")],
    moon:[burst("Fuel"),aim("Orbit"),cue("Boost")],
    exit:[burst("Load"),cue("Stop"),aim("Accelerate")],
    ban:[cue("Stamp"),burst("Rally"),aim("Overturn")],
    stable:[aim("Balance")],
    trust:[aim("Unlock"),burst("Drill"),cue("Crack")],
    rug:[aim("Weave")],
    dev:[cue("Patch"),burst("Debug"),aim("Deploy")],
    farm:[burst("Water")],
    steak:[aim("Flip"),burst("Serve"),cue("Sear")],
    vote:[burst("Vote"),aim("Rally"),cue("Bid")],
    hq:[cue("Scan"),burst("Climb"),aim("Stop")],
    gas:[aim("Shift"),cue("Launch"),burst("Boost")],
    toll:[cue("Open"),aim("Collect"),burst("Pass")],
    boil:[burst("Heat")],
    quantum:[aim("Link")],
    bubble:[burst("Pop")],
    deep:[cue("Ping"),burst("Haul"),aim("Dive")]
  };
  const revealMs=850,burstMs=2000;
  const challenge=(game,round,calm,previous)=>{
    const task=tasks[game.id][round.route+1];
    const type=calm && task.type==="aim"?"cue":task.type;
    const base=previous?previous.score:0;
    const a={round,type,verb:task.verb,calm,turn:0,hits:0,score:base,base,max:previous?6:3,
      prompt:"",feedback:"",ready:false,success:false,start:0,target:0,marker:0,
      taps:0,goal:0,deadline:0,release:0,auto:false,active:true,ended:0};
    const prompt=t=>{
      a.start=t;a.release=0;a.ready=false;a.feedback="";
      a.taps=0;a.deadline=0;a.marker=0;
      if(type==="burst"){
        a.goal=3+a.turn;
        a.prompt="Tap "+a.goal+" times in 2 seconds";
      }else if(type==="aim"){
        a.target=.24+.26*BL.math.randomInt(3);
        a.prompt="Press in the gold zone";
      }else{
        a.target=900+BL.math.randomInt(900);
        a.prompt="Wait for GO";
      }
    };
    const finish=(hit,t)=>{
      a.success=hit;
      if(hit){a.score++;a.hits|=1<<a.turn;}
      a.feedback=hit?"★ Nice!":type==="burst"?"Time up":type==="cue"?"Missed the cue":"Outside the zone";
      a.turn++;
      a.release=t+revealMs;
    };
    a.press=t=>{
      if(a.release)return;
      if(type==="burst"){
        if(!a.taps)a.deadline=t+burstMs;
        if(t>=a.deadline){finish(false,t);return;}
        a.taps++;
        if(a.taps===a.goal)finish(true,t);
        else a.prompt=a.taps+" / "+a.goal+" · Keep tapping";
      }else{
        // Judge the visible cue, including on slow frames.
        finish(a.ready,t);
      }
    };
    a.age=t=>{
      const remaining=a.release?Math.max(0,(a.release-t)/revealMs):0;
      const span=round.duration-round.baseMs-F.intro-F.rest;
      return round.baseMs+F.intro+span*(a.turn-remaining)/3;
    };
    a.tick=t=>{
      if(a.release){
        if(t<a.release)return;
        if(a.turn===3){a.active=false;a.ended=t;return;}
        prompt(t);
      }
      if(type==="burst"){
        if(a.deadline && t>=a.deadline)finish(false,t);
      }else if(type==="cue"){
        // Missing the window without pressing simply gives another cue.
        const windowMs=calm?1200:850-100*a.turn;
        a.ready=(t-a.start)%(a.target+windowMs)>=a.target;
      }
    };
    prompt(performance.now());
    return a;
  };
  const rules=(plan,first,boost,quick=false)=>{
    const {type,n}=plan,m=n+Number(boost),unit=quick?6:2;
    switch(type){
      case "collect":return n+" chances · 1 in "+n*(first?2:1)+" each · +"+unit+"× per hit";
      case "chain":return "All "+m+" links · 1 in "+(1<<m)+" · +"+(2<<m)+"×";
      case "vote":return "Majority of "+n+" · 1 in 2 · +"+(first?unit:4)+"×";
      case "race":return "First to "+n+" · 1 in 2 · +4×";
      case "pairs":return "Adjacent matches · 1 in "+(n-1)*(first?2:1)+" each · +"+unit+"×";
      case "streak":return "1 in 2 each · +2× until miss · sweep +"+(2*m+2)+"× total";
      case "square":return "Align both signals · 1 in "+n+" · +"+(2*n)+"×";
    }
  };
  const details=game=>{
    const s=F.stories[game.id];
    const intro="<h3>"+s.name+"</h3><p>Three seals on 2% of starts pay 2× and unlock "+s.first.name+". "+rules(s.first,true,false,s.quick)+".</p>";
    const how="<p>Use Space or tap the action button. Press in the gold zone, wait for GO or tap the count shown in two seconds. The first tap starts the timer. "+
      "Stars measure skill only. Your moves do not change the chip draw or free finish. Watch skips the remaining challenges.</p>";
    if(s.quick)return intro+how;
    return intro+how+"<p>An opening payout unlocks "+s.right.name+". Otherwise "+s.left.name+
      " plays. Use the action button for the free round or let it run automatically. All wins add up.</p><p>"+
      s.left.name+" · "+rules(s.left,false,false)+"</p><p>"+s.right.name+" · "+rules(s.right,false,true)+"</p>";
  };
  const unit=x=>Math.max(0,Math.min(1,x));
  const create=(game,c,H,base,accent,rect,box,text,ring,symbol)=>{
    const story=F.stories[game.id],plans=[story.first,story.left,story.right];
    const beat=F.beat(game.id),title=story.name.toUpperCase(),actions=plans.map(p=>p.name.toUpperCase());
    const countdown=["STARTING…","AUTO IN 1s","AUTO IN 2s","AUTO IN 3s","AUTO IN 4s"];
    const objectives=plans.map(p=>{
      switch(p.type){
        case "collect":return story.quick?"Each hit adds 6×":"Each hit adds 2×";
        case "vote":return "Win "+Math.ceil(p.n/2)+" votes";
        case "race":return "First to "+p.n;
        case "chain":return "Link every target";
        case "streak":return "Keep the streak";
        case "square":return "Align both signals";
        case "pairs":return "Match neighbors";
      }
    });
    const amounts=game.bets.map(b=>digits.map(k=>Number(k)*b+" CHIPS"));
    const wins=digits.map(k=>k+"×   TOTAL");
    const ribbon=c.createLinearGradient(0,0,768,0);
    ribbon.addColorStop(0,"#271835");ribbon.addColorStop(.54,"#64341b");ribbon.addColorStop(1,"#251021");
    const paint=c.createLinearGradient(0,20,0,575);
    paint.addColorStop(0,base);paint.addColorStop(.48,ink);paint.addColorStop(1,"#101536");
    const pipe=(x,y,u,v,w,color)=>{
      c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
    };
    const oval=(x,y,w,h,color,stroke=0)=>{
      c.beginPath();c.ellipse(x,y,w,h,0,0,tau);
      if(stroke){c.lineWidth=stroke;c.strokeStyle=color;c.stroke();}else{c.fillStyle=color;c.fill();}
    };
    const disc=(x,y,r,color,letter)=>{
      ring(x,y,r+4,ink);ring(x,y,r,color);ring(x,y,r-5,ink);ring(x,y,r-10,color);
      text(letter,x,y+11,mono,ink,r*1.45);
    };
    let phase,plan,part,done,hits,travel,index,time,step,total,earned;
    const hit=i=>i<done && !!(part.bits>>i&1);
    const tint=i=>hit(i)?green:i<done?red:i===index?gold:"#647899";
    const mark=i=>i<done?shades[part.marks>>4*i&15]:tint(i);
    const flag=i=>hit(i)?"✓":i<done?"×":i===index?"…":"·";
    const tick=(x,y,i)=>disc(x,y,26,tint(i),flag(i));
    const stars=(dy=0)=>{
      for(let j=0;j<58;j++)ring(20+j*83%728,75+(j*j*41+dy)%415,1+j%3,j%4?"#a7d6fc8a":white);
    };
    const news=()=>{
      if(phase===2){
        stars();
        for(let i=0;i<total;i++){
          const x=114+540*i/(total-1),y=310-90*(i%2);
          pipe(x-62,441,x,y,10,white);pipe(x+62,441,x,y,10,white);
          for(let j=0;j<3;j++)pipe(x-22-j*11,y+50+j*33,x+22+j*11,y+50+j*33,5,white);
          if(i)pipe(x-540/(total-1),310-90*((i-1)%2),x,y,7,tint(i));
        }
        for(let i=0;i<total;i++){
          const x=114+540*i/(total-1),y=310-90*(i%2);
          if(i===index)ring(x,y,33+29*travel,gold,5);
          tick(x,y,i);
        }
        box(222,95,324,56,4,red);text("●   ON AIR",384,135,bold,white);
        return;
      }
      // A newsroom proof sheet. Each stop gets a verdict and a stamp.
      box(36,86,696,401,7,"#f4dfb9",ink,6);
      rect(55,99,658,64,"#be112d");
      text(phase?"FACT CHECK UNIT":"THE DAILY OBITUARY",384,146,42,white);
      for(let i=0;i<total;i++){
        const y=203+i*280/total;
        text(issues[i],228,y+8,30,ink,310);
        for(let j=0;j<3;j++)rect(407,y-18+j*11,110-j*17,5,"#978262");
        if(i<done){
          c.save();c.translate(611,y);c.rotate(-.08);
          const color=hit(i)?"#006747":"#a50e24";
          box(-78,-21,156,42,4,null,color,4);
          text(hit(i)?"RETRACT":"FUD",0,11,mono,color,141);c.restore();
        }else if(i===index)symbol(1,611,y-6*(1-travel),53);
      }
    };
    const orbitY=f=>440-181*f-42*Math.sin(f*Math.PI);
    const orbit=()=>{
      stars(time*.06%418);
      ring(631,211,102,"#ded3bc");ring(584,161,31,"#b7a792");ring(682,208,21,"#b7a792");
      ring(32,641,262,"#167dd8");ring(32,641,270,blue,6);
      for(let i=1;i<total;i++){
        const u=(i-1)/(total-1),v=i/(total-1);
        pipe(113+540*u,orbitY(u),113+540*v,orbitY(v),5,tint(i));
      }
      for(let i=0;i<total;i++){
        const u=i/(total-1);
        tick(113+540*u,orbitY(u),i);
      }
      const f=unit((step-1)/(total-1)),x=113+f*540,y=orbitY(f)-99;
      for(let i=0;i<6;i++)ring(x-36-i*8,y+40+i*7,17-i*2,i%2?red:gold);
      symbol(1,x,y,119);
    };
    const train=()=>{
      for(let j=0;j<24;j++){
        const x=(j*41+1000-(time*.11%984))%984-80;
        rect(x,127+j*j%100,39,280,ink);
        for(let k=0;k<4;k++)rect(x+9,239+k*29,19,13,j%3?gold:accent);
      }
      const rows=phase===2?2:1;
      for(let j=0;j<rows;j++){
        const y=rows===1?365:239+189*j;
        rect(22,y+30,724,11,white);
        for(let k=0;k<29;k++)rect(26+k*25,y+41,15,8,gold);
        if(rows===2){
          const x=93+554*(j?done-hits:hits)/plan.n;
          box(x-62,y-90,124,100,12,j?red:base,white,4);
          symbol(1,x,y-42,88);ring(x-37,y+14,17,ink);ring(x+37,y+14,17,ink);
        }else for(let k=0;k<total;k++){
          const w=704/total,x=32+(k+.5)*w;
          box(x-w*.48,y-113,w*.96,119,13,base,tint(k),6);
          for(let a=-1;a<=1;a+=2)ring(x+a*w*.3,y+12,16,ink);
          if(hit(k))symbol(4,x,y-53,87);else tick(x,y-53,k);
        }
      }
      if(rows===1)symbol(1,102+(time*.15)%552,158,129);
    };
    const court=()=>{
      for(let i=0;i<6;i++){
        const x=56+130*i;
        rect(x-25,109,50,327,"#bc8861");rect(x-19,109,11,327,"#f4e2bc");
        rect(x-40,98,80,22,gold);
      }
      box(47,182,674,247,13,"#42192c",gold,6);
      for(let j=0;j<total;j++){
        const x=83+(j+.5)*602/total;
        box(x-36,242,72,131,6,ink,tint(j),4);
        if(j<done)text(hit(j)?"AYE":"NO",x,320,mono,tint(j),68);
        else if(j===index)symbol(1,x,281+38*travel,69);
      }
      box(146,114,476,90,4,ink,gold);
      text(phase===2?"VETO OVERRIDE":"COURT IN SESSION",384,173,bold,white);
      rect(36,416,696,37,"#bc8861");
    };
    const scales=()=>{
      const shift=(done-hits*2)*16;
      pipe(384,154,384,399,26,gold);pipe(269,408,499,408,21,gold);
      pipe(139,193+shift,629,193-shift,16,white);
      for(let j=-1;j<=1;j+=2){
        const x=384+j*245,y=193-j*shift;
        pipe(x,y,x-107,y+126,5,gold);pipe(x,y,x+107,y+126,5,gold);
        oval(x,y+130,110,22,gold);
        for(let k=0;k<(j<0?hits:done-hits);k++)oval(x,y+115-k*14,64,11,j<0?green:red);
      }
      symbol(1,384,217,145);
      for(let i=0;i<total;i++)disc(384+73*(i-(total-1)/2),464,29,phase===1?mark(i):tint(i),phase===1?"◆":flag(i));
    };
    const vault=()=>{
      const x=328;
      box(46,78,674,420,35,"#354261",white,8);
      box(59,91,648,394,28,ink,accent,4);
      for(let j=0;j<3;j++)box(80,120+j*121,50,82,10,"#728397",white);
      for(let k=0;k<5;k++)ring(x,286,191-13*k,k%2?ink:"#8798ae");
      for(let i=0;i<42;i++){
        const a=i*tau/42;
        pipe(x+173*Math.cos(a),286+173*Math.sin(a),x+185*Math.cos(a),286+185*Math.sin(a),4,gold);
      }
      c.save();c.translate(x,286);c.rotate((step+earned)*tau/3);
      for(let j=0;j<6;j++){pipe(0,0,131,0,23,white);ring(125,0,20,accent);c.rotate(tau/6);}
      c.restore();ring(x,286,80,base);symbol(1,x,286,129);
      for(let i=0;i<total;i++){
        const y=140+(i+.5)*295/total;
        box(526,y-25,147,50,9,tint(i),white);
        rect(514,y-10,hit(i)?24:56,20,"#aac6d3");
        text(hit(i)?"OPEN":i<done?"JAM":"PIN",620,y+9,small,ink,82);
      }
    };
    const weave=()=>{
      for(let i=0;i<24;i++)pipe(75+i*27,83,75+i*27,490,6,i%2?gold:accent);
      const h=361/total;
      for(let j=0;j<total;j++){
        const y=104+h*j,color=phase===2?tint(j):mark(j);
        box(51,y,666,h-5,8,ink,color,4);
        if(j<done)for(let i=0;i<13;i++){
          const x=83+i*50;
          c.save();c.translate(x,y+h*.46);c.rotate(tau/8);
          rect(-15,-15,30,30,color);rect(-7,-7,14,14,hit(j)?white:ink);c.restore();
        }
        if(j===index)symbol(1,93+(j%2?1-travel:travel)*582,y+(h-5)/2,h-9);
      }
      for(let i=0;i<2;i++)box(31,73+i*391,706,33,16,"#a46e41",gold,5);
    };
    const code=()=>{
      box(39,77,690,408,15,"#05101c",green,5);
      for(let j=0;j<3;j++)ring(79+j*31,107,10,shades[j]);
      text(phase===2?"DEPLOY   /   MAIN":"BUILD   /   FORK",455,118,mono,white);
      for(let i=0;i<total;i++){
        const y=166+i*315/total;
        if(i===index)rect(68,y-29,624*travel,43,"#9dffcd40");
        text(digits[i+1],102,y,mono,gold);text(logs[i],264,y,mono,white);
        for(let j=0;j<5;j++)rect(394+j*25,y-23,20,23,tint(i));
        text(hit(i)?"PASS":i<done?"FAIL":"WAIT",608,y,mono,tint(i));
      }
      rect(110,488,550,14,"#647486");
    };
    const harvest=()=>{
      ring(646,153,69,gold);
      for(let j=0;j<4;j++)oval(109+j*199,407,203,146+49*(j%2),j%2?"#2d8c51":"#368038");
      rect(0,354,768,143,"#4c281d");
      for(let i=0;i<total;i++){
        const x=46+676*(i+.5)/total,y=391+38*(i%2);
        oval(x,y,39,16,ink);
        if(hit(i)){
          pipe(x,y,x,y-126,12,green);
          oval(x-17,y-73,31,12,green);oval(x+19,y-54,30,12,green);
          symbol(4,x,y-127,78);
        }else if(i<done)disc(x,y-32,29,"#b49579","×");
        else if(i===index){
          symbol(1,x,167,112);
          for(let j=0;j<4;j++)ring(x-27+j*16,215+(travel*170+j*40)%135,7,blue);
        }
      }
    };
    const grill=()=>{
      box(35,106,698,367,60,"#321b24",white,10);
      for(let j=0;j<17;j++){
        const x=78+j*38;
        oval(x,319,21,54+29*Math.sin(time*.009+j),red);
        oval(x,333,14,39+21*Math.sin(time*.009+j),gold);
        rect(x-5,127,10,321,"#827176");
      }
      const width=613/(phase===1?plan.n:total);
      if(phase===1){
        for(let j=0;j<2;j++)for(let i=0;i<plan.n;i++){
          const x=78+(i+.5)*width,y=210+164*j;
          oval(x,y,84,59,white);oval(x,y,69,45,j?"#ffb4a0":"#bfeae8");
          if(i<(j?done-hits:hits))symbol(1,x,y,105);
          else text(j?"COLD":"HOT",x,y+11,mono,ink);
        }
      }else for(let i=0;i<total;i++){
        const x=78+(i+.5)*width,y=270+75*(i%2);
        if(i===index){
          c.save();c.translate(x,y-84*Math.sin(Math.PI*travel));c.rotate(travel*tau);
          symbol(1,0,0,101);c.restore();
        }else if(i<done){
          oval(x,y,53,63,tint(i));symbol(hit(i)?1:2,x,y,99);
        }else ring(x,y,36,white,3);
      }
    };
    const votes=()=>{
      const n=phase===1?plan.n:total;
      const goal=phase?n:Math.ceil(total/2);
      const threshold=414-224*goal/n;
      for(let i=0;i<2;i++){
        const x=214+i*340,k=i?done-hits:hits,color=i?red:green;
        box(x-148,117,296,326,18,ink,color,4);
        const h=224*k/n;
        rect(x-119,414-h,238,h,color);
        text(i?"SMALL FRY":"WHALE",x,161,mono,color);
        pipe(x-156,threshold,x-65,threshold,5,gold);
        pipe(x+65,threshold,x+156,threshold,5,gold);
        box(x-57,308,114,77,15,ink,color,3);
        text(digits[k],x,363,large,white);
        if(i===0)symbol(1,x,240,94);
      }
      for(let j=0;j<total;j++)tick(384+(j-(total-1)*.5)*70,479,j);
    };
    const tower=()=>{
      stars();
      box(163,89,442,407,13,"#22214a",gold,5);
      const height=360/total;
      for(let k=0;k<total;k++){
        const y=458-(k+.5)*height;
        rect(178,y-height*.46,412,height*.92,ink);
        text(digits[k+1],222,y+11,mono,tint(k));
        for(let j=0;j<3;j++){
          const x=295+49*j;
          if(j===2 && k===total-1)symbol(4,x,y,49);
          else rect(x-17,y-16,34,32,tint(k));
        }
        pipe(178,y+height*.46,590,y+height*.46,3,accent);
      }
      const y=458-(Math.min(total-1,Math.max(0,step-1))+.5)*height;
      const half=Math.min(46,height*.46);
      rect(443,95,120,376,"#09071a");pipe(503,95,503,y,6,white);
      box(451,y-half,104,2*half,8,base,gold);symbol(1,503,y,2*half-4);
    };
    const drag=()=>{
      if(!phase){
        for(let i=0;i<4;i++){
          const x=116+i*178;
          box(x-64,143,128,277,22,ink,tint(i),6);
          for(let j=0;j<7;j++)rect(x-49,379-j*35,98,24,hit(i)?green:i===index && j<7*travel?gold:"#6d4144");
          tick(x,459,i);
        }
        symbol(1,116+Math.min(index,3)*178,118,91);
        return;
      }
      for(let j=0;j<2;j++){
        const y=202+j*188;
        rect(0,y-83,768,166,"#292843");
        for(let i=0;i<14;i++)rect(5+i*57-time*.15%57,y,31,6,white);
        const moving=done<part.count && !!(part.bits>>done&1);
        const advance=travel*travel*(3-2*travel);
        const stride=hits+(moving?advance:0);
        const x=98+518*(j?phase===1?step-stride:step:stride)/total;
        const color=j?red:green;
        for(let k=0;k<3;k++)pipe(x-73,y-19+14*k,x-93-travel*48,y-19+14*k,5,k===1?gold:red);
        box(x-67,y-35,134,61,16,color,ink,5);
        box(x-39,y-57,74,38,12,ink,color,6);
        for(let k=-1;k<=1;k+=2){ring(x+43*k,y+23,21,ink);ring(x+43*k,y+23,11,white);}
        rect(x+48,y-23,17,11,white);
        if(!j)symbol(1,x,y-19,65);
      }
      for(let j=0;j<12;j++)for(let i=0;i<2;i++)rect(689+i*23,107+j*31,23,31,(i+j)%2?white:ink);
    };
    const highway=()=>{
      const w=678/total;
      for(let i=0;i<total;i++){
        const x=45+(i+.5)*w;
        rect(x-w*.46,121,w*.92,363,"#292d4d");
        for(let j=0;j<7;j++)rect(x-3,131+54*j,6,21,white);
        box(x-w*.44,107,w*.88,76,6,ink,tint(i),5);
        text(flag(i),x,157,bold,tint(i));
        if(i<done || i===index){
          const y=hit(i)?239:i<done?390:427-37*travel;
          box(x-29,y-44,58,91,11,tint(i),ink,5);
          rect(x-22,y-24,44,23,ink);rect(x-22,y+19,44,12,ink);
        }
        pipe(x-w*.4,317,x+w*(hit(i)?-.4:.4),hit(i)?235:317,12,red);
        ring(x-w*.4,317,11,gold);
      }
    };
    const steam=()=>{
      const water=372-148*hits/total;
      for(let i=0;i<2;i++){
        pipe(136+i*485,329,136+i*485,128,46,"#b78445");
        pipe(136+i*485,128,278+210*i,128,46,"#b78445");
        for(let k=0;k<7;k++)ring(136+i*485,121-(k*21+time*.1)%36,12+k,"#ffffff71");
      }
      box(202,122,364,310,51,ink,gold,10);
      box(228,water,312,412-water,19,"#2688bf");
      for(let j=0;j<36;j++)ring(249+j*37%267,400-(time*.055+j*23)%(388-water),3+j%7,white,2);
      ring(384,207,106,ink);ring(384,207,103,gold,8);
      for(let j=0;j<=16;j++){
        const a=Math.PI+j*Math.PI/16;
        pipe(384+74*Math.cos(a),209+74*Math.sin(a),384+91*Math.cos(a),209+91*Math.sin(a),6,j>12?red:accent);
      }
      const a=Math.PI*(1+(hits+.5*(step-done))/total);
      pipe(384,210,384+83*Math.cos(a),210+83*Math.sin(a),9,red);
      symbol(1,384,257,78);
      for(let i=0;i<total;i++)tick(384+(i-(total-1)/2)*78,470,i);
    };
    const particles=()=>{
      stars();
      const gap=667/total;
      for(let i=1;i<total;i++){
        const x=51+(i+.5)*gap;
        pipe(x-gap,275+Math.sin((i-1)*2+time*.002)*70,x,275+Math.sin(i*2+time*.002)*70,hit(i)?15:4,hit(i)?gold:accent);
      }
      for(let i=0;i<total;i++){
        const x=51+(i+.5)*gap,y=275+Math.sin(i*2+time*.002)*70,color=phase===2?tint(i):mark(i);
        c.save();c.translate(x,y);c.rotate(time*.002+i);
        for(let j=0;j<3;j++){c.rotate(Math.PI/3);oval(0,0,77,29,color,4);}
        ring(77,0,9,white);c.restore();ring(x,y,34,color);
        if(i===index)symbol(1,x,y,88);else text(hit(i)?"✦":"•",x,y+12,bold,ink);
      }
      for(let i=0;i<total;i++)tick(51+(i+.5)*gap,462,i);
    };
    const bubbles=()=>{
      stars();
      for(let i=0;i<total;i++){
        const x=384+(i-(total-1)/2)*89,y=277+(i%2?83:-77)+17*Math.sin(time*.003+i);
        const k=i===index?travel:0,r=60+17*k;
        if(phase===2 && hit(i)){
          for(let j=0;j<10;j++)ring(x+73*Math.cos(j*tau/10),y+73*Math.sin(j*tau/10),6,gold);
          symbol(4,x,y,100);
        }else{
          ring(x,y,r,tint(i),6);ring(x,y,r-4,"#eb97ff36");
          ring(x-r*.39,y-r*.54,12,white);ring(x-r*.12,y-r*.69,6,white);
          if(hit(i))symbol(1,x,y,89);else text(flag(i),x,y+19,large,tint(i));
        }
        if(i===index)pipe(x,479,x,y+r,4,gold);
      }
    };
    const dive=()=>{
      for(let j=0;j<40;j++)ring(26+j*139%716,483-(time*.06+j*41)%382,5+j%7,"#9ff4fe80",3);
      for(let i=0;i<5;i++)ring(377,281,41+i*41,"#55f9d560",3);
      // Keep the seabed behind the last sonar target.
      for(let j=0;j<23;j++)oval(j*36,498,40,25+j*31%36,base);
      const a=time*.003;
      pipe(377,281,377+205*Math.cos(a),281+205*Math.sin(a),8,green);
      for(let i=0;i<total;i++){
        const x=111+551*i/(total-1),y=150+235*i/(total-1)+38*Math.sin(i*2);
        if(hit(i))symbol(1,x,y,91);else tick(x,y,i);
        if(index===i){pipe(x,74,x,y-35,6,gold);ring(x,y,56,gold,4);}
      }
    };
    const scenes={moon:orbit,exit:train,obituary:news,ban:court,stable:scales,trust:vault,rug:weave,
      dev:code,farm:harvest,steak:grill,vote:votes,hq:tower,gas:drag,toll:highway,boil:steam,
      quantum:particles,bubble:bubbles,deep:dive};
    const scene=scenes[game.id];
    // The gauge, signal and tap counter all feed the same action pad.
    const controls=a=>{
      const t=performance.now();
      if(a.type==="aim" && !a.release){
        a.marker=1-Math.abs(1-((t-a.start)/(1500-120*a.turn))%2);
        a.ready=Math.abs(a.marker-a.target)<=.14;
      }
      const color=a.release?a.success?green:red:a.ready?gold:base;
      rect(11,287,746,225,ink);
      text(a.release?a.feedback:a.ready?"GO!":a.prompt,384,329,38,a.release?color:a.ready?gold:white,702);
      if(a.type==="aim"){
        box(54,348,660,39,10,"#354261");
        box(54+(a.target-.14)*660,348,.28*660,39,8,gold);
        box(43+a.marker*660,338,22,59,7,white,ink,4);
      }else if(a.type==="burst"){
        const w=660/a.goal;
        for(let i=0;i<a.goal;i++)box(59+i*w,346,w-10,30,8,i<a.taps?green:"#354261");
        const remaining=a.release?a.success?1:0:a.deadline && !a.calm?unit((a.deadline-t)/burstMs):1;
        rect(59,384,650*remaining,7,gold);
      }else{
        for(let i=-1;i<=1;i++)ring(384+100*i,368,22,a.ready?gold:"#354261");
      }
      box(51,405,666,88,18,color,a.ready || a.release?white:accent,5);
      text(a.verb,384,463,large,a.ready || a.release?ink:white,610);
    };
    const render=(r,age,calm,wait=0,player=null)=>{
      phase=r.route+1;plan=plans[phase];part=phase?r.finale:r.opening;
      const upgrade=phase && r.opening.award?1:0;
      total=plan.type==="square"?2*plan.n:plan.n+((plan.type==="chain" || plan.type==="streak")?upgrade:0);
      const ms=Math.min(age-r.baseMs,r.duration-r.baseMs);
      time=calm?0:ms;
      step=Math.max(0,Math.min(part.count,(ms-F.intro)/beat));
      done=Math.floor(step);travel=calm?0:step-done;
      const end=done===part.count,waiting=r.offer && age>=r.duration;
      const finished=!r.offer && age>=r.duration;
      index=end?total:done;
      if(calm)step=done;
      hits=BL.pokerSlotRules.count(part.bits&((1<<done)-1));
      const collected=plan.type==="collect" || plan.type==="pairs" || plan.type==="streak";
      earned=2+(phase?2*r.opening.award:0)+(story.quick?6:2)*(end?part.award:collected?hits:0);
      c.save();c.scale(1,H/592);
      rect(0,0,768,592,paint);
      box(8,63,752,453,19,null,accent,4);
      rect(0,0,768,59,ribbon);
      rect(0,0,768,3,gold);
      for(let i=0;i<3;i++){
        const x=39+51*i;
        ring(x,31,23,gold);ring(x,31,19,"#8d3911");
        text("₿",x,41,small,white);
      }
      text(title,381,43,38,white,410);
      box(602,8,151,43,10,gold);
      text(finished?"TOTAL":story.quick?"BONUS":phase?"2 / 2":"1 / 2",677,39,mono,ink,135);
      c.save();c.beginPath();c.rect(11,65,746,447);c.clip();
      if(player){
        // Keep the original artwork proportional between two seal rails.
        for(let j=0;j<3;j++){
          const color=j<player.turn?player.hits>>j&1?green:red:gold;
          for(let side=-1;side<=1;side+=2)disc(384+side*305,106+70*j,27,color,digits[j+1]);
        }
        c.save();c.translate(192,32.5);c.scale(.5,.5);
        c.beginPath();c.rect(11,65,746,447);c.clip();
        scene();c.restore();
        controls(player);
      }else scene();
      if(plan.type==="square"){
        // Two targets sweep the same lanes. Keep the first stop visible
        // while the second travels so the alignment is easy to read.
        const n=plan.n;
        box(122,360,524,142,16,ink,accent,4);
        for(let row=0;row<2;row++){
          const goal=part.marks>>(row*4)&15;
          const progress=step-row*n;
          for(let j=0;j<n;j++){
            const x=130+(j+.5)*508/n,y=396+row*69;
            const selected=progress>=n?j===goal:progress>=0 && Math.floor(progress)===j;
            ring(x,y,29,selected?gold:base);ring(x,y,24,ink);
            if(selected)symbol(1,x,y,42);
          }
        }
        if(end && part.award){
          const x=130+((part.marks&15)+.5)*508/n;
          box(x-35,364,70,134,21,null,green,7);
        }
      }
      c.restore();
      if(ms<F.intro && !calm){
        const t=unit(ms/F.intro);
        const k=.82+.18*unit(t*4)+.06*Math.sin(Math.PI*unit(t*3));
        c.save();c.translate(384,281);c.scale(k,k);c.translate(-384,-281);
        c.globalAlpha=1-unit((t-.76)/.24);
        box(50,169,668,220,24,ink,gold,6);
        text(game.id==="dev" && !phase?"SYSTEM CRASH":phase?"FREE FINISH":"3 SEALS   •   2× SECURED",384,229,bold,gold);
        text(actions[phase],384,303,large,white,610);
        text(objectives[phase],384,357,mono,green,550);
        c.restore();
      }
      // A race can finish early. Show the two scores, never the sealed
      // draw length or a future outcome. Other games mark each revealed hit.
      if(waiting || finished){
        text(waiting?"NEXT UP":wins[earned],142,563,bold,gold,227);
        text(waiting?actions[r.opening.award?2:1]:"BONUS COMPLETE",501,563,38,white,456);
      }else{
        text(actions[phase],189,565,bold,white,331);
        if(plan.type==="race"){
          text(digits[hits],468,568,large,green);
          text("vs",552,561,mono,white);
          text(digits[done-hits],634,568,large,red);
        }else{
          const w=354/total;
          for(let i=0;i<total;i++){
            const x=379+(i+.5)*w;
            box(x-w*.43,531,w*.86,46,9,i<done?tint(i):ink,i===index?gold:"#766e92",3);
            text(i<done?flag(i):digits[i+1],x,564,30,i<done?ink:i===index?gold:white,w*.68);
          }
        }
      }
      c.restore();
      rect(0,H,768,116,finished?ribbon:ink);
      rect(0,H,768,4,gold);
      const amount=r.demo?title:amounts[game.bets.indexOf(r.bet)][earned];
      if(finished){
        const pulse=calm?0:Math.sin(Math.PI*unit((age-r.duration)/500));
        text(r.demo?"BONUS":"BONUS WIN",180,H+74,40,gold,304);
        c.save();c.translate(531,H+76);c.scale(1+.09*pulse,1+.09*pulse);
        text(amount,0,0,54,white,373);c.restore();
      }else{
        text("HELD",174,H+40,small,gold);
        text(amount,174,H+87,42,white,296);
        rect(343,H+21,3,77,accent);
        if(waiting){
          text(countdown[Math.ceil(wait/1000)],550,H+66,40,green,354);
          rect(377,H+84,344,7,"#383350");
          rect(377,H+84,344*unit(wait/(r.offer-r.at-r.duration/(r.speed || 1))),7,green);
        }else if(player){
          text("SKILL   /   NO CHIP EFFECT",550,H+40,small,white,365);
          for(let j=0;j<3;j++)text("★",454+96*j,H+94,large,j<player.score-player.base?gold:"#566380");
        }else text(objectives[phase],550,H+72,34,green,363);
      }
    };
    return {render};
  };
  BL.pokerSlotBonuses={create,details,challenge};
})();
