// The popular fixes. Each machine asks "What if we just…?" and answers in three beats: guess, try it by hand, see the
// gauge. Every token is $100 billion of poker-ledger.js, and every gauge starts from what was really borrowed.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,R=BL.pokerRailway,L=BL.pokerLedger,pi=Math.PI;
  const {mesh,box,beam,ring,drum,add,panel,gold,copper,iron,cream,red,wood}=R;
  const ink="#10161e",brass="#c99049",porcelain="#f5e7c8",jade="#18796b",amber="#ffae47";
  const T=L.tokens(),line=id=>L.lines.find(l=>l.id===id).amount,military=line("military"),interest=line("interest"),HEALTH=line("medicare")+line("health");
  const FULL=2400;
  const money=bn=>"$"+(bn/1000).toFixed(2)+" trillion";
  const names=["Social Security","Medicare","Interest","Health","Military","Income aid","Veterans","The rest"];
  const plate=(x,y,z,r,d,c)=>M.moved(M.turnedX(drum(0,0,0,r,d,c,.57,20),pi/2),x,y,z);
  const ease=(dt,rate,calm)=>calm?1:1-Math.exp(-rate*dt);
  // The gauge: a year's borrowing from nothing (STOP) through the amount that holds the debt level with the economy.
  const angle=bn=>pi*(1-BL.math.clamp(bn/FULL,0,1));
  const dial=()=>panel(1.96,1.02,512,266,(c,W,H)=>{
    const x=W/2,y=H-14,r=236;
    c.beginPath();c.arc(x,y,r,pi,0);c.lineTo(W-20,H);c.lineTo(20,H);c.closePath();c.fillStyle="#0c161a";c.fill();
    const arc=(from,to,color)=>{
      c.beginPath();c.arc(x,y,r-22,-angle(from),-angle(to));c.lineWidth=34;c.strokeStyle=color;c.stroke();
    };
    arc(0,L.hold,"#1f8f7c");arc(L.hold,1700,"#d28a35");arc(1700,FULL,"#b5362b");
    for(let bn=0;bn<=FULL;bn+=200){
      const a=-angle(bn),k=bn%1000?r-26:r-42;
      c.beginPath();c.moveTo(x+(r-5)*Math.cos(a),y+(r-5)*Math.sin(a));c.lineTo(x+k*Math.cos(a),y+k*Math.sin(a));
      c.lineWidth=bn%1000?2:5;c.strokeStyle="#ffe9bd";c.stroke();
    }
    c.textAlign="center";c.textBaseline="middle";c.fillStyle="#ffe7b5";
    c.font="bold 31px Georgia,serif";
    c.fillText("STOP",x-136,y-17);c.fillText("HOLD",x,y-r+64);
    c.font="bold 25px Georgia,serif";
    c.fillText("$"+(L.hold/1000).toFixed(1)+"T",x,y-r+94);c.fillText("$2T",x+146,y-50);
    c.fillStyle="#d9b377";c.font="bold 19px Georgia,serif";c.fillText("BORROWED A YEAR",x,y-72);
  },true,1);
  // Shared by all the machines, so each shape is one draw.
  const kit=()=>{
    const back=[box(0,-.05,0,2.12,.12,.3,brass),box(0,-.115,0,2.3,.05,.36,gold)];
    for(let k=0;k<10;k++)back.push(box(0,(k+.5)*.092,-.03,2*Math.sqrt(.96**2-((k+.35)*.092)**2),.093,.07,iron));
    for(let k=0;k<14;k++){
      const a=k*pi/14,b=a+pi/14;
      back.push(beam(.95*Math.cos(a),.95*Math.sin(a),.03,.95*Math.cos(b),.95*Math.sin(b),.03,.062,gold));
    }
    const mark=mesh(...back);
    mark.tintedMetal=.38;
    return {
      dial:dial(),back:mark,
      needle:mesh(box(0,.37,0,.036,.74,.026,porcelain,1),box(0,.74,0,.085,.1,.026,porcelain,1),plate(0,0,.01,.085,.06,gold)),
      guess:mesh(M.turnedZ(box(0,0,0,.12,.12,.04,"#7ff0ee",1),pi/4),box(0,-.12,0,.026,.2,.03,"#7ff0ee",1)),
      token:mesh(drum(0,0,0,.14,.046,gold,.78),drum(0,.046,0,.1,.005,cream,.8)),
      owed:mesh(drum(0,0,0,.14,.046,red,.9),drum(0,.046,0,.07,.006,"#ffd9b0",.9),
        ...[0,1,2,3].map(j=>M.turnedY(box(0,.024,.128,.06,.05,.05,ink),j*pi/2)))
    };
  };
  const gauge=(stage,k)=>{
    const root=add(stage,null,0,3.36,.26);
    add(root,k.back);add(root,k.dial,0,.46,.07);
    const needle=add(root,k.needle,0,.02,.12),guess=add(root,k.guess,0,.02,.1);
    let to=L.deficit,at=to;
    const point=bn=>{
      const a=angle(bn);
      guess.position.x=.86*Math.cos(a);guess.position.y=.02+.86*Math.sin(a);guess.rotation.z=a-pi/2;
    };
    guess.visible=false;
    return {
      set(bn,said=-1){to=bn;guess.visible=said>=0;if(said>=0)point(said);},
      snap(){at=to;},
      get at(){return at;},
      update(dt,t,calm){
        at+=(to-at)*ease(dt,2.6,calm);
        needle.rotation.z=angle(at)-pi/2+(calm?0:.012*Math.sin(t*9)*at/FULL);
      }
    };
  };
  // Car 1. Fifty-four tokens in the tray, eight chutes that want seventy-four.
  const chutes=(stage,k)=>{
    const X=j=>(j-3.5)*.385,base=1.34,rise=.058,wants=T.lines,p=[
      box(0,1.17,-.12,3.2,.3,.44,wood),box(0,1.325,-.12,3.24,.03,.48,gold),box(0,1.045,.37,3.14,.03,.3,copper)];
    const lamp=mesh(plate(0,0,0,.052,.04,"#ff5a3c")),lamps=[];
    for(let j=0;j<8;j++){
      const h=wants[j]*rise+.05;
      for(const s of [-1,1])p.push(beam(X(j)+s*.165,base,-.12,X(j)+s*.165,base+h,-.12,.026,copper));
      p.push(box(X(j),base+h,-.26,.36,.03,.05,gold),box(X(j),base+h/2,-.285,.3,h,.02,ink));
      for(let n=5;n<wants[j];n+=5)p.push(box(X(j),base+n*rise,-.268,.3,.008,.012,cream,.7));
      const n=add(stage,lamp,X(j),base+h+.09,-.1);n.glow=1.7;n.visible=false;lamps.push(n);
    }
    add(stage,mesh(...p));
    add(stage,panel(3.12,.34,1024,112,(c,W,H)=>{
      c.fillStyle="#0c161a";c.fillRect(0,0,W,H);c.strokeStyle=gold;c.lineWidth=4;c.strokeRect(3,3,W-6,H-6);
      c.textAlign="center";c.textBaseline="middle";
      for(let j=0;j<8;j++){
        const x=W/2+X(j)/3.12*W;
        c.fillStyle="#ffe7b5";c.font="bold 58px Georgia,serif";c.fillText(wants[j],x,41);
        c.fillStyle="#e2b979";c.font="bold 19px sans-serif";c.fillText(names[j].toUpperCase(),x,89,118);
      }
    },false,1),0,2.71,-.05);
    const total=T.receipts+T.borrowed,coins=[],home=new Int8Array(total),x=new Float32Array(total),y=new Float32Array(total),
      z=new Float32Array(total),wait=new Float32Array(total),level=new Uint8Array(8);
    for(let n=0;n<total;n++)coins.push(add(stage,n<T.receipts?k.token:k.owed));
    const send=(n,j,delay)=>{
      home[n]=j;x[n]=X(j);y[n]=base+level[j]++*rise;z[n]=-.12;wait[n]=delay;coins[n].visible=true;
    };
    const clear=()=>{
      level.fill(0);
      for(let n=0;n<total;n++){
        const loan=n>=T.receipts,s=loan?n-T.receipts:n;
        home[n]=-1;wait[n]=0;x[n]=(s%9-4)*.34;y[n]=1.06+Math.floor(s/9)*.05;z[n]=.37;
        if(loan){coins[n].visible=false;coins[n].position.x=x[n]*.6;coins[n].position.y=3;coins[n].position.z=.2;}
      }
      for(const n of lamps)n.visible=false;
    };
    return {
      clear,
      fill(j,count){
        let sent=0;
        for(let n=T.receipts-1;n>=0 && sent<count;n--)if(home[n]<0)send(n,j,sent++*.035);
      },
      borrow(){
        let n=T.receipts;
        for(let j=0;j<8;j++)while(level[j]<wants[j] && n<total){send(n,j,(n-T.receipts)*.05);n++;}
        for(const l of lamps)l.visible=false;
      },
      // Take the loan back out and light the chutes that go short.
      short(){
        for(let n=T.receipts;n<total;n++)if(home[n]>=0){
          level[home[n]]--;home[n]=-1;coins[n].visible=false;
          coins[n].position.x=0;coins[n].position.y=3;coins[n].position.z=.2;
        }
        for(let j=0;j<8;j++)lamps[j].visible=level[j]<wants[j];
      },
      snap(){for(let n=0;n<total;n++){wait[n]=0;if(coins[n].visible){coins[n].position.x=x[n];coins[n].position.y=y[n];coins[n].position.z=z[n];}}},
      animate(dt,t,calm){
        const f=ease(dt,10,calm);
        for(let n=0;n<total;n++){
          const a=coins[n].position;
          if(!coins[n].visible || !calm && (wait[n]-=dt)>0)continue;
          const over=!calm && Math.abs(x[n]-a.x)>.05;
          a.x+=(x[n]-a.x)*f;a.y+=((over?2.52:y[n])-a.y)*f;
          // Travel in front of the rods, then drop between them.
          a.z+=((over?.3:z[n])-a.z)*f;
        }
      }
    };
  };
  // Car 2. Two columns to compare, and the notes and bonds Treasury owes in the order they fall due, $1 trillion a slip.
  const slips=Math.round(L.notes.owed/1000),turns=[0];
  for(let i=0,sum=0;i<L.notes.due.length;i++)turns.push(Math.round((sum+=L.notes.due[i][0])/1000));
  const loans=(stage,k)=>{
    const X=n=>-.32+n%6*.35,Y=n=>2.56-Math.floor(n/6)*.36,p=[box(.555,2.02,-.2,2.2,1.52,.06,ink)];
    for(let r=0;r<=4;r++)p.push(box(.555,2.74-r*.36,-.1,2.22,.03,.2,gold));
    for(let c=0;c<=6;c++)p.push(box(-.495+c*.35,2.02,-.1,.025,1.46,.18,brass));
    for(const x of [-1.32,-.87]){
      p.push(drum(x,1.3,-.05,.19,.06,gold));
      for(const s of [-1,1])p.push(beam(x+s*.17,1.34,-.05,x+s*.17,2.62,-.05,.028,copper));
      for(let n=1;n<=12;n++)p.push(box(x,1.36+n*.1,-.2,.3,.008,.012,cream,n%5?.5:1));
    }
    add(stage,mesh(...p));
    add(stage,panel(.94,.17,512,92,(c,W,H)=>{
      c.fillStyle="#0c161a";c.fillRect(0,0,W,H);c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(2,2,W-4,H-4);
      c.fillStyle="#ffe7b5";c.font="bold 40px Georgia,serif";c.textAlign="center";c.textBaseline="middle";
      c.fillText("INTEREST",W*.26,H/2,222);c.fillText("MILITARY",W*.74,H/2,222);
    },false,1),-1.095,2.75,-.02);
    // How cheap borrowing hid the growing debt: the average rate, each September since 2001.
    add(stage,panel(3.14,.27,1024,88,(c,W,H)=>{
      const all=L.rates,at=n=>[132+n*(W-264)/(all.length-1),H-13-all[n]/6*(H-25)];
      c.fillStyle="#0c161a";c.fillRect(0,0,W,H);c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(2,2,W-4,H-4);
      c.beginPath();for(let n=0;n<all.length;n++)c.lineTo(...at(n));
      c.strokeStyle="#ffbf62";c.lineWidth=6;c.lineJoin="round";c.stroke();
      c.textAlign="center";c.textBaseline="middle";
      const low=all.indexOf(Math.min(...all));
      for(const [n,x,y] of [[0,68,44],[low,at(low)[0],24],[all.length-1,W-68,44]]){
        const [a,b]=at(n);c.fillStyle="#ffe7b5";c.beginPath();c.arc(a,b,7,0,2*pi);c.fill();
        c.font="bold 27px Georgia,serif";c.fillText(2001+n+(n===low?"  ":""),n===low?x-52:x,n===low?y:y-14);
        c.fillStyle="#ff9d6b";c.fillText(all[n].toFixed(1)+"%",n===low?x+42:x,n===low?y:y+16);
      }
    },false,1),0,1.17,.44);
    const bar=mesh(drum(0,0,0,.135,1,gold,.7,18)),cap=mesh(drum(0,0,0,.15,.04,cream,.8,18));
    const bars=[-1.32,-.87].map(x=>[add(stage,bar,x,1.36,-.05),add(stage,cap,x,1.36,-.05)]);
    const old=mesh(box(0,0,0,.27,.27,.035,porcelain,.6),box(0,.06,.02,.2,.022,.01,jade,.7),box(0,.01,.02,.2,.022,.01,jade,.7),plate(.07,-.07,.022,.036,.02,jade));
    const fresh=mesh(box(0,0,0,.27,.27,.035,"#c2402f",.85),box(0,.06,.02,.2,.022,.01,cream,.9),box(0,.01,.02,.2,.022,.01,cream,.9),
      plate(.07,-.07,.022,.036,.02,amber),box(-.12,-.12,.004,.06,.06,.036,ink));
    const last=turns[turns.length-1],notes=[],next=[],turned=new Float32Array(slips),height=new Float64Array(2);
    for(let n=0;n<slips;n++)notes.push(add(stage,old,X(n),Y(n),-.06));
    for(let n=0;n<last;n++)next.push(add(stage,fresh,X(n),Y(n),-.06));
    let years=0,shown=false;
    const target=n=>!shown?.02:((n?military:interest+L.rolled(years))/1000);
    const pose=()=>{
      for(let n=0;n<2;n++){bars[n][0].scale.y=height[n];bars[n][1].position.y=1.36+height[n];}
      for(let n=0;n<last;n++){
        const u=turned[n],a=notes[n],b=next[n];
        a.visible=u<.6;a.position.y=Y(n)-.5*u;a.position.z=-.06+.7*u;
        b.visible=u>.3;b.position.y=Y(n)+.4*(1-u);b.position.z=-.06+.5*(1-u);
      }
    };
    return {
      clear(){years=0;shown=false;},
      reveal(){shown=true;},
      renew(n){years=n;},
      snap(){for(let n=0;n<2;n++)height[n]=target(n);for(let n=0;n<last;n++)turned[n]=n<turns[years]?1:0;pose();},
      animate(dt,t,calm){
        const f=ease(dt,5,calm);
        for(let n=0;n<2;n++)height[n]+=(target(n)-height[n])*f;
        for(let n=0;n<last;n++)turned[n]+=((n<turns[years]?1:0)-turned[n])*f;
        pose();
      }
    };
  };
  // Car 3. Ten workers pump a handcar, and more people climb aboard as the years turn. The tokens are the savings.
  const handcar=(stage,k)=>{
    const S=L.security,most=10/S.workers[S.workers.length-1][1],full=Math.round(S.fund/100),seats=Math.round(most);
    const X=j=>.52+j*.31,p=[box(-.73,1.36,-.05,1.66,.09,.66,wood),box(-.73,1.41,-.05,1.7,.025,.7,gold),
      box(.98,1.36,-.05,1.36,.09,.6,wood),box(.98,1.41,-.05,1.4,.025,.64,gold),box(.2,1.34,-.05,.22,.04,.08,iron)];
    for(const z of [-.27,.17])p.push(box(0,1.105,z,3.3,.045,.05,iron));
    for(let j=0;j<seats;j++)p.push(box(X(j),1.55,-.12,.25,.05,.28,brass),box(X(j),1.74,-.25,.25,.42,.04,brass));
    add(stage,mesh(...p));
    add(stage,panel(3.14,.27,1024,88,(c,W,H)=>{
      const all=S.workers,at=n=>[120+(all[n][0]-1960)/74*(W-240),H-14-(all[n][1]-2)/3.4*(H-28)];
      c.fillStyle="#0c161a";c.fillRect(0,0,W,H);c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(2,2,W-4,H-4);
      c.beginPath();for(let n=0;n<all.length;n++)c.lineTo(...at(n));
      c.strokeStyle="#ffbf62";c.lineWidth=6;c.lineJoin="round";c.stroke();
      c.textAlign="center";c.textBaseline="middle";c.fillStyle="#ffe7b5";c.font="bold 27px Georgia,serif";
      for(const [n,x] of [[0,62],[all.length-1,W-62]]){
        const [a,b]=at(n);c.beginPath();c.arc(a,b,7,0,2*pi);c.fill();c.fillText(all[n][0],x,30);
      }
      c.fillStyle="#ff9d6b";c.fillText(all[0][1],62,60);c.fillText(all[all.length-1][1],W-62,60);
      c.fillStyle="#e2b979";c.font="bold 25px sans-serif";c.fillText("WORKERS PER PERSON DRAWING BENEFITS",W/2+40,24,600);
    },false,1),0,2.71,-.05);
    const skin="#a8714a",worker=mesh(box(-.05,.13,0,.07,.26,.1,ink),box(.05,.13,0,.07,.26,.1,ink),box(0,.39,0,.21,.28,.14,jade),
      beam(-.1,.48,.05,-.09,.4,.23,.055,skin),beam(.1,.48,.05,.09,.4,.23,.055,skin),box(0,.62,0,.16,.17,.15,skin),
      box(0,.72,0,.2,.07,.19,amber),box(0,.695,.08,.2,.025,.1,amber));
    const rider=mesh(box(0,.09,.09,.18,.09,.24,"#7d4a73"),box(0,.24,0,.21,.26,.15,"#7d4a73"),box(0,.45,0,.16,.17,.15,skin),
      box(0,.55,0,.18,.06,.17,porcelain),box(0,.46,-.08,.18,.16,.03,porcelain),ring(0,.78,0,.135,.014,porcelain));
    const bar=mesh(box(0,0,0,1.52,.04,.04,brass)),weight=mesh(box(0,-.12,0,.2,.17,.12,"#d8402c",.8),box(0,-.02,0,.04,.06,.04,iron)),
      benefit=mesh(plate(0,0,0,.115,.05,gold),ring(0,0,.055,.075,.01,brass)),
      wheel=mesh(plate(0,0,0,.13,.06,iron),ring(0,0,.035,.115,.016,copper),box(0,0,.04,.2,.026,.02,copper),box(0,0,.04,.026,.2,.02,copper)),
      sleeper=mesh(box(0,1.06,-.05,.13,.045,.72,wood));
    const crew=[],bars=[],weights=[],riders=[],pays=[],wheels=[],sleepers=[],coins=[],aboard=new Float32Array(seats),left=new Float32Array(full);
    for(let n=0;n<10;n++)crew.push(add(stage,worker,-1.36+n%5*.3+(n<5?.13:0),1.42,n<5?-.3:.05));
    for(const z of [-.06,.29]){
      const b=add(stage,bar,-.7,1.82,z);bars.push(b);
      for(const s of [-1,1])weights.push(add(b,weight,s*.62));
    }
    for(let j=0;j<seats;j++){riders.push(add(stage,rider,X(j),1.58,-.1));pays.push(add(riders[j],benefit,0,.78,0));}
    for(const x of [-1.3,-.16,.5,1.46])wheels.push(add(stage,wheel,x,1.25,.2));
    for(let j=0;j<11;j++)sleepers.push(add(stage,sleeper));
    for(let n=0;n<full;n++)coins.push(add(stage,k.token,(n%9-4)*.34,1.06+Math.floor(n/9)*.05,.45));
    let year=0,choice="",way=0,beat=0,share=1;
    const wanted=()=>choice==="trim"?1-S.share:choice==="wait"?S.covers:1;
    const funded=()=>year===S.workers.length-1?0:year===S.workers.length-2?full:0;
    const pose=()=>{
      for(let n=0;n<10;n++)crew[n].position.y=1.42+.045*Math.sin(beat+(n<5?0:pi));
      for(let n=0;n<2;n++)bars[n].position.y=1.82+.06*Math.sin(beat+n*pi);
      for(const w of weights)w.visible=choice==="raise";
      for(let j=0;j<seats;j++){
        const u=aboard[j],r=riders[j],c=pays[j];
        r.visible=u>.03;r.position.y=1.58+.35*(1-u);r.scale.x=r.scale.y=r.scale.z=u;c.scale.x=c.scale.y=share;
      }
      for(const w of wheels)w.rotation.z=-way/.13;
      for(let j=0;j<11;j++)sleepers[j].position.x=1.6-((j*.3+way)%3.3);
      for(let n=0;n<full;n++){coins[n].visible=left[n]>.03;coins[n].scale.x=coins[n].scale.z=left[n];}
    };
    return {
      clear(){year=0;choice="";},
      year(n){year=n;choice="";},
      choose(name){choice=name;},
      snap(){
        share=wanted();
        for(let j=0;j<seats;j++)aboard[j]=j<Math.round(10/S.workers[year][1])?1:0;
        for(let n=0;n<full;n++)left[n]=n<funded()?1:0;
        pose();
      },
      animate(dt,t,calm){
        const f=ease(dt,5,calm),pace=S.workers[year][1]/S.workers[0][1];
        share+=(wanted()-share)*f;
        for(let j=0;j<seats;j++)aboard[j]+=((j<Math.round(10/S.workers[year][1])?1:0)-aboard[j])*f;
        for(let n=0;n<full;n++)left[n]+=((n<funded()?1:0)-left[n])*f;
        if(!calm){way+=dt*pace;beat=(beat+dt*pace*7)%(2*pi);}
        pose();
      }
    };
  };
  // Car 4. One dial turns by itself, the other is the visitor’s, and the bill stands between them.
  const ward=(stage,k)=>{
    const Y=L.medicare,line=Y[0][1]/1000,tall=.5,base=1.38,beds=Math.round(Y[Y.length-1][2]/10);
    const face=(title,from,to,step,unit)=>panel(.98,.98,256,256,(c,W,H)=>{
      const x=W/2,y=H/2+16;
      c.beginPath();c.arc(W/2,H/2,122,0,2*pi);c.fillStyle="#0c161a";c.fill();c.lineWidth=7;c.strokeStyle=gold;c.stroke();
      c.textAlign="center";c.textBaseline="middle";c.fillStyle="#ffe7b5";
      for(let v=from;v<=to;v+=step){
        const a=pi*(1+(v-from)/(to-from));
        c.beginPath();c.moveTo(x+96*Math.cos(a),y+96*Math.sin(a));c.lineTo(x+80*Math.cos(a),y+80*Math.sin(a));
        c.lineWidth=5;c.strokeStyle="#ffe9bd";c.stroke();c.font="bold 23px Georgia,serif";c.fillText(v+unit,x+59*Math.cos(a),y+59*Math.sin(a)-2);
      }
      c.font="bold 25px sans-serif";c.fillStyle="#e2b979";c.fillText(title,x,H-68,176);
      c.font="bold 19px sans-serif";c.fillText(unit?"CUT":"MILLIONS",x,H-42,120);
    },true,1);
    add(stage,face("PATIENTS",60,90,10,""),-1.03,2.22,-.05);add(stage,face("PRICE EACH",0,60,20,"%"),1.03,2.22,-.05);
    const hand=mesh(box(0,.14,0,.028,.3,.024,"#7ff0ee",1),plate(0,0,.005,.045,.04,gold)),
      dials=[-1.03,1.03].map(x=>add(stage,hand,x,2.16,.05));
    const p=[box(0,1.15,-.12,3.2,.26,.44,wood),box(0,1.29,-.12,3.24,.03,.48,gold),drum(0,base-.06,-.08,.27,.06,gold)];
    for(const s of [-1,1])p.push(beam(s*.24,base,-.08,s*.24,2.74,-.08,.028,copper));
    p.push(box(0,2.75,-.08,.56,.035,.12,brass));
    add(stage,mesh(...p));
    const mark=add(stage,mesh(box(0,0,0,.58,.026,.4,"#7ff0ee",1)),0,base+line*tall,-.08);
    const bill=add(stage,mesh(drum(0,0,0,.19,1,gold,.7,18)),0,base,-.08),over=add(stage,mesh(drum(0,0,0,.19,1,"#e0432f",1,18)),0,base,-.08);
    const bed=mesh(box(0,.06,0,.27,.05,.36,brass),box(0,.11,0,.25,.06,.34,porcelain),box(0,.17,.05,.23,.07,.22,jade),
      box(0,.18,-.11,.12,.1,.1,"#a8714a"),box(0,.17,-.18,.28,.24,.03,brass),box(0,.33,-.18,.14,.045,.035,red),box(0,.33,-.18,.045,.14,.035,red));
    const row=[],made=new Float32Array(beds);
    for(let j=0;j<beds;j++)row.push(add(stage,bed,(j-(beds-1)/2)*.38,1.06,.42));
    let year=0,cut=0,health=0,spent=line,people=Y[0][2],off=0;
    const cost=()=>(health || Y[year][1]/1000)*(1-cut);
    const pose=()=>{
      const gold=health?spent:Math.min(spent,line);
      bill.scale.y=Math.max(.01,gold*tall);over.position.y=base+gold*tall;over.scale.y=Math.max(.001,(spent-gold)*tall);
      over.visible=spent-gold>.004;mark.visible=!health;
      dials[0].rotation.z=pi/2-pi*(people-60)/30;dials[1].rotation.z=pi/2-pi*off/.6;
      for(let j=0;j<beds;j++){const u=made[j],b=row[j];b.visible=u>.03;b.scale.x=b.scale.y=b.scale.z=u;}
    };
    return {
      clear(){year=0;cut=health=0;},
      show(n,share){year=n;cut=share;health=0;},
      trim(share){year=1;cut=share;health=HEALTH/1000;},
      snap(){spent=cost();people=Y[year][2];off=cut;for(let j=0;j<beds;j++)made[j]=j<Math.round(people/10)?1:0;pose();},
      animate(dt,t,calm){
        const f=ease(dt,5,calm);
        spent+=(cost()-spent)*f;people+=(Y[year][2]-people)*f;off+=(cut-off)*f;
        for(let j=0;j<beds;j++)made[j]+=((j<Math.round(Y[year][2]/10)?1:0)-made[j])*f;
        pose();
      }
    };
  };
  // Car 8. The tax take in tokens, and the market bell that can shake them loose.
  const till=(stage,k)=>{
    const TOP=20,total=Math.round(L.receipts*(1+TOP/100)/100),base=1.34,p=[
      box(0,1.17,-.12,3.2,.3,.44,wood),box(0,1.325,-.12,3.24,.03,.48,gold),box(-.82,1.98,-.3,1.5,1.22,.04,ink)];
    for(let n=0;n<4;n++)p.push(box(-.82,1.55+n*.29,-.27,1.5,.008,.012,cream,.6));
    for(const s of [-1,1])p.push(beam(.24+s*.2,base,-.1,.24+s*.2,2.5,-.1,.045,brass));
    p.push(box(.24,2.52,-.1,.52,.06,.12,gold));
    add(stage,mesh(...p));
    add(stage,panel(3.12,.2,1024,66,(c,W,H)=>{
      c.fillStyle="#0c161a";c.fillRect(0,0,W,H);c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(2,2,W-4,H-4);
      c.textAlign="center";c.textBaseline="middle";c.fillStyle="#ffe7b5";c.font="bold 32px Georgia,serif";
      c.fillText("SHARE PRICES",W*.24,H/2);c.fillText("TAX TAKE",W*.8,H/2);
    },false,1),0,2.73,-.05);
    const bell=add(stage,mesh(M.moved(M.lathe({profile:[[.2,0],[.17,.05],[.13,.16],[.11,.27],[.05,.33],[0,.34]],segments:18,color:gold,emissive:.5}),0,-.36,0),
      drum(0,-.4,0,.04,.06,iron),box(0,-.01,0,.05,.05,.05,iron)),.24,2.48,-.1);
    const share=mesh(box(0,.5,0,.085,1,.07,jade,.8)),shares=[],high=new Float32Array(12),stand=n=>.34+.055*n+.07*Math.sin(n*2.1);
    for(let n=0;n<12;n++)shares.push(add(stage,share,-1.48+n*.12,base+.02,-.2));
    const coins=[],on=new Float32Array(total);
    for(let n=0;n<total;n++)coins.push(add(stage,k.token));
    let up=0,fell=false,swing=0;
    const paid=()=>Math.round(L.receipts*(1+up/100)/100)-(fell?Math.round(L.slump(up/100)/100):0);
    const price=n=>stand(n)*(fell && n>7?.95-.12*(n-7):1);
    const pose=t=>{
      for(let n=0;n<12;n++)shares[n].scale.y=high[n];
      for(let n=0;n<total;n++){
        const u=on[n],c=coins[n],s=n%6;
        c.visible=u>.03;c.position.x=.72+s%3*.32;c.position.z=(s<3?-.24:.06)+.5*(1-u);c.position.y=base+.02+Math.floor(n/6)*.058+.3*(1-u);
        c.scale.x=c.scale.y=c.scale.z=u;
      }
      bell.rotation.z=.5*swing*Math.sin(t*11);
    };
    return {
      TOP,
      clear(){up=0;fell=false;swing=0;},
      raise(n,down){if(down && !fell)swing=1;up=n;fell=down;},
      snap(){swing=0;for(let n=0;n<12;n++)high[n]=price(n);for(let n=0;n<total;n++)on[n]=n<paid()?1:0;pose(0);},
      animate(dt,t,calm){
        const f=ease(dt,6,calm);
        for(let n=0;n<12;n++)high[n]+=(price(n)-high[n])*f;
        for(let n=0;n<total;n++)on[n]+=((n<paid()?1:0)-on[n])*f;
        swing=calm?0:swing*Math.exp(-1.1*dt);pose(t);
      }
    };
  };
  // Car 5. Ten tokens hold up two ships. Take a token and a piece of the fleet goes with it.
  const fleet=(stage,k)=>{
    const p=[],flag=[box(-.32,.6,0,.033,.73,.035,cream),box(-.2,.9,0,.22,.133,.047,amber)],
      funnel=[drum(.28,.67,0,.11,.24,red),box(.28,.793,0,.232,.052,.213,cream),box(.28,.912,0,.258,.044,.251,ink)],
      house=[box(.14,.42,0,.66,.35,.41,cream),box(.14,.64,0,.77,.087,.45,copper)],
      deck=[box(0,.13,0,1.35,.13,.54,red),box(0,.228,0,1.32,.061,.57,gold)],hull=[box(0,0,0,1.14,.16,.47,iron)];
    for(let n=-1;n<=1;n++)house.push(box(.14+n*.2,.46,.22,.124,.14,.034,iron));
    for(let n=-2;n<=2;n++)deck.push(plate(n*.233,.131,.263,.044,.026,ink),ring(n*.233,.131,.297,.048,.008,gold));
    const shapes=[flag,funnel,house,deck,hull].map(a=>mesh(...a)),ships=[-.74,.74].map(x=>add(stage,null,x,1.47,-.06));
    const parts=[],tokens=[],coin=mesh(plate(0,0,0,.115,.05,gold),ring(0,0,.055,.08,.011,brass));
    for(let n=0;n<10;n++){
      parts.push(add(ships[n%2],shapes[Math.floor(n/2)]));
      tokens.push(add(stage,coin,(4.5-n)*.3,1.17,.45));
    }
    // Two keels on the slip, ribs up and no plating yet.
    const keel=[box(0,0,0,1.2,.08,.12,iron)];
    for(let n=-3;n<=3;n++)for(const s of [-1,1])keel.push(beam(n*.17,.02,s*.05,n*.17,.38,s*.2,.03,copper));
    for(const s of [-1,1])keel.push(box(0,.38,s*.2,1.1,.03,.03,brass));
    const yard=[-.74,.74].map(x=>add(stage,mesh(...keel),x,1.6,-.02));
    const bill=mesh(plate(0,0,0,.13,.05,red),plate(0,0,.04,.07,.02,"#ffd9b0"),...[0,1,2,3].map(j=>M.turnedZ(box(0,.12,.01,.05,.05,.07,ink),j*pi/2)));
    const bills=[-.74,.74].map(x=>add(stage,bill,x,2.22,.2));
    for(let n=0;n<4;n++)for(let j=-11;j<=11;j++){
      const a=n*1.85+j*.76;
      p.push(box(j*.139,1.2+n*.047+.048*Math.cos(a),-.24+n*.174,.144,.181,.186,n===3 && j%5===1?"#abd7cf":n%2?jade:"#227895",.54));
    }
    add(stage,mesh(...p));
    const gone=new Float32Array(10);
    let taken=0,building=false,owed=false;
    const pose=t=>{
      for(let n=0;n<10;n++){
        const u=gone[n],s=1-u;
        tokens[n].visible=parts[n].visible=u<.97;
        tokens[n].position.y=1.17+.5*u;tokens[n].scale.x=tokens[n].scale.y=tokens[n].scale.z=s;
        parts[n].scale.x=parts[n].scale.y=parts[n].scale.z=s;
      }
      for(let n=0;n<2;n++){
        ships[n].position.y=1.47+.045*Math.sin(t*1.4+n);ships[n].rotation.z=.04*Math.sin(t+n);
        yard[n].visible=building;bills[n].visible=owed;bills[n].position.y=2.22+.03*Math.sin(t*2+n);
      }
    };
    return {
      clear(){taken=0;building=owed=false;},
      take(n){taken=n;building=n===10;owed=false;},
      cancel(){owed=true;},
      snap(){for(let n=0;n<10;n++)gone[n]=n<taken?1:0;pose(0);},
      animate(dt,t,calm){
        const f=ease(dt,7,calm);
        for(let n=0;n<10;n++)gone[n]+=((n<taken?1:0)-gone[n])*f;
        pose(calm?0:t);
      }
    };
  };
  // Car 6. One lever for every rate, a dial that likes it low and a dial that likes it high. Above them, a bond changes hands.
  const brake=(stage,k)=>{
    const D=BL.pokerDispatch,rest=L.hold-L.deficit+interest;
    const face=(title,low,high,calm)=>panel(1.06,1.06,256,256,(c,W,H)=>{
      const x=W/2,y=H/2+16;
      c.beginPath();c.arc(W/2,H/2,122,0,2*pi);c.fillStyle="#0c161a";c.fill();c.lineWidth=7;c.strokeStyle=gold;c.stroke();
      for(const [from,to,color] of [[0,calm,"#1f8f7c"],[calm,1,"#b5362b"]]){
        c.beginPath();c.arc(x,y,90,pi*(1+from),pi*(1+to));c.lineWidth=17;c.strokeStyle=color;c.stroke();
      }
      c.textAlign="center";c.textBaseline="middle";c.fillStyle="#ffe7b5";c.font="bold 25px sans-serif";c.fillText(title,x,H-64,190);
      c.font="bold 19px sans-serif";c.fillStyle="#e2b979";c.fillText(low,48,y+20);c.fillText(high,W-48,y+20);
    },true,1);
    add(stage,face("INTEREST BILL","$0","$2T",rest/2000),-1.03,2,-.05);add(stage,face("PRICES","CALM","HOT",.4),1.03,2,-.05);
    const hand=mesh(box(0,.17,0,.03,.36,.024,"#7ff0ee",1),plate(0,0,.005,.048,.04,gold)),dials=[-1.03,1.03].map(x=>add(stage,hand,x,1.93,.05));
    const p=[box(0,1.15,-.12,3.2,.26,.44,wood),box(0,1.29,-.12,3.24,.03,.48,gold),plate(0,1.52,-.12,.27,.2,brass),plate(0,1.52,.08,.17,.05,iron),
      box(0,2.62,-.12,3.1,.03,.2,gold)];
    for(let n=-3;n<=3;n++){const a=pi/2-n*.24;p.push(beam(.78*Math.cos(a),1.52+.78*Math.sin(a),-.2,.86*Math.cos(a),1.52+.86*Math.sin(a),-.2,.03,n?gold:porcelain,.8));}
    add(stage,mesh(...p));
    add(stage,panel(3.12,.2,1024,66,(c,W,H)=>{
      c.fillStyle="#0c161a";c.fillRect(0,0,W,H);c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(2,2,W-4,H-4);
      c.textAlign="center";c.textBaseline="middle";c.fillStyle="#ffe7b5";c.font="bold 32px Georgia,serif";
      c.fillText("LOWER RATES",W*.24,H/2);c.fillText("HIGHER RATES",W*.76,H/2);
    },false,1),0,1.17,.12);
    add(stage,panel(3.12,.2,1024,66,(c,W,H)=>{
      c.textAlign="center";c.textBaseline="middle";c.fillStyle="#ffe7b5";c.font="bold 38px Georgia,serif";
      c.fillText("A BANK",W*.1,H/2);c.fillText("THE FED",W*.89,H/2);
    },true,1),0,2.76,-.06);
    const lever=add(stage,mesh(box(0,.4,0,.055,.8,.05,brass),plate(0,.84,-.03,.1,.12,red),plate(0,.84,.09,.05,.02,"#ffd9b0")),0,1.52,.12);
    const bond=add(stage,mesh(box(0,0,0,.3,.17,.03,porcelain,.7),box(0,.035,.02,.22,.022,.01,jade,.7),box(-.03,-.02,.02,.16,.022,.01,jade,.7),plate(.1,-.04,.022,.03,.02,red)),-.7,2.76,.05);
    const lamp=mesh(plate(0,0,0,.045,.05,"#7ff0ee",1)),lamps=[0,1,2,3].map(n=>add(stage,lamp,-.8+n*.13,2.76,.02));
    let points=0,sold=false,bill=interest/2000,aim=D.rates(0).prices,prices=aim,tilt=0,over=0;
    const target=()=>(interest+L.debt*points/100)/2000;
    const pose=()=>{
      dials[0].rotation.z=pi/2-pi*BL.math.clamp(bill,0,1);dials[1].rotation.z=pi/2-pi*prices;
      lever.rotation.z=-tilt*.24;bond.position.x=-.7+1.4*over;bond.position.z=.05+.25*Math.sin(pi*over);
      for(const l of lamps)l.visible=over>.6;
    };
    return {
      clear(){this.set(0);sold=false;},
      set(v){points=v;aim=D.rates(v).prices;},
      buy(){sold=true;},
      snap(){bill=target();prices=aim;tilt=points;over=sold?1:0;pose();},
      animate(dt,t,calm){
        const f=ease(dt,5,calm);
        bill+=(target()-bill)*f;prices+=(aim-prices)*f;tilt+=(points-tilt)*f;over+=((sold?1:0)-over)*f;pose();
      }
    };
  };
  // Car 7. Three bills to sell, four bidders, a price that only falls, and a tube that carries the yield back to car 2.
  const hammer=(stage,k)=>{
    const D=BL.pokerDispatch,X=[-.72,-.18,.36,.9],Y=price=>1.42+(price-88)/12*1.12,skin="#a8714a";
    const p=[box(0,1.15,-.12,3.2,.26,.44,wood),box(0,1.29,-.12,3.24,.03,.48,gold),box(-1.36,1.98,-.2,.1,1.24,.04,brass),
      beam(1.44,1.3,-.1,1.44,2.86,-.1,.035,gold)];
    for(const s of [-1,1])p.push(beam(1.44+s*.13,1.3,-.05,1.44+s*.13,2.86,-.05,.03,copper));
    for(const y of [1.36,2.1,2.84])p.push(box(1.44,y,-.05,.34,.045,.2,brass));
    for(let n=88;n<=100;n+=2)p.push(box(-1.3,Y(n),-.17,n%4?.1:.16,.012,.02,cream,.9));
    add(stage,mesh(...p));
    add(stage,panel(3.12,.2,1024,66,(c,W,H)=>{
      c.fillStyle="#0c161a";c.fillRect(0,0,W,H);c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(2,2,W-4,H-4);
      c.textAlign="center";c.textBaseline="middle";c.fillStyle="#ffe7b5";c.font="bold 32px Georgia,serif";
      [["PRICE",-1.33],...D.lenders.map((l,n)=>[l[0].toUpperCase(),X[n]]),["YOU",X[3]],["CAR 2",1.38]].forEach(([w,x])=>c.fillText(w,W/2+x/3.12*W,H/2,150));
    },false,1),0,1.17,.12);
    add(stage,panel(.24,1.3,64,346,(c,W,H)=>{
      c.textAlign="center";c.textBaseline="middle";c.fillStyle="#ffe7b5";c.font="bold 25px Georgia,serif";
      for(let n=88;n<=100;n+=4)c.fillText("$"+n,W/2,H/2-(Y(n)-1.98)/1.3*H,62);
    },true,1),-1.53,1.98,-.1);
    const pointer=add(stage,mesh(M.turnedZ(box(0,0,0,.13,.13,.05,"#7ff0ee",1),pi/4)),-1.18,Y(100),-.1);
    const body=c=>mesh(box(0,.17,0,.3,.34,.18,c),box(0,.42,0,.19,.2,.17,skin),box(0,.55,0,.22,.07,.2,ink)),
      figures=[jade,"#7d4a73","#8a5a2c","#2f8f96"].map((c,n)=>add(stage,body(c),X[n],1.31,-.1));
    const paddle=mesh(box(0,.12,0,.03,.26,.03,wood),plate(0,.34,-.01,.12,.03,porcelain),plate(0,.34,.022,.075,.02,jade)),paddles=X.map(x=>add(stage,paddle,x+.2,1.4,.02));
    const note=mesh(box(0,0,0,.34,.2,.03,porcelain,.7),box(0,.045,.02,.25,.024,.01,jade,.7),box(-.03,-.015,.02,.18,.024,.01,jade,.7),plate(.11,-.045,.022,.033,.02,red)),
      notes=[0,1,2].map(()=>add(stage,note));
    const capsule=add(stage,mesh(drum(0,-.12,0,.09,.24,amber,1,14),drum(0,-.15,0,.105,.05,gold),drum(0,.1,0,.105,.05,gold)),1.44,1.5,-.05);
    const seats=[...D.lenders.map(l=>l[0]),"You"],raised=new Float32Array(4),x=new Float32Array(3),y=new Float32Array(3);
    let price=100,sale=null,at=100,sent=0;
    const up=n=>sale?sale.buyers.includes(seats[n]):n<3 && D.lenders[n][1]>=price;
    const spot=n=>sale?X[seats.indexOf(sale.buyers[n])]:(n-1)*.5+.09;
    const pose=()=>{
      pointer.position.y=Y(at);
      for(let n=0;n<4;n++){paddles[n].position.y=1.4+.32*raised[n];paddles[n].glow=.4+raised[n];}
      for(let n=0;n<3;n++){notes[n].position.x=x[n];notes[n].position.y=y[n];notes[n].position.z=.14;}
      capsule.position.y=1.5+1.2*sent;
    };
    return {
      clear(){price=100;sale=null;},
      call(n){price=n;},
      sell(result){sale=result;price=result.price;},
      snap(){at=price;sent=sale?1:0;for(let n=0;n<4;n++)raised[n]=up(n)?1:0;for(let n=0;n<3;n++){x[n]=spot(n);y[n]=sale?1.52:2.64;}pose();},
      animate(dt,t,calm){
        const f=ease(dt,6,calm);
        at+=(price-at)*f;sent+=((sale?1:0)-sent)*ease(dt,2.4,calm);
        for(let n=0;n<4;n++)raised[n]+=((up(n)?1:0)-raised[n])*f;
        for(let n=0;n<3;n++){x[n]+=(spot(n)-x[n])*f;y[n]+=((sale?1.52:2.64)-y[n])*f;}
        pose();
      }
    };
  };
  // Car 9. Nine members, what each wants and what each fights. A raised paddle is a yes.
  const fixNames=["Taxes","Military","Social Security","Health"];
  const chamber=(stage,k)=>{
    const members=BL.pokerDispatch.members,X=n=>n<5?(n-2)*.63:(n-6.5)*.63,Y=n=>n<5?1.42:2.17,Z=n=>n<5?.06:-.2;
    const colors=["#c98a2b","#2c7d99","#875080","#b8463a"],short=["TAXES","MILITARY","SOC. SEC.","HEALTH"],skin="#a8714a";
    const p=[box(0,1.15,-.12,3.2,.26,.44,wood),box(0,1.29,-.12,3.24,.03,.48,gold),box(0,1.36,.06,3.2,.14,.2,wood),box(0,2.09,-.2,2.66,.14,.2,wood)];
    add(stage,mesh(...p));
    const cards=(from,count,width)=>panel(width,.26,Math.round(width*320),83,(c,W,H)=>{
      const w=W/count;c.textAlign="center";c.textBaseline="middle";c.lineCap="round";
      for(let n=0;n<count;n++)members[from+n].forEach((fix,row)=>{
        const x=n*w,y=row*H/2;
        c.fillStyle=colors[fix];c.fillRect(x+4,y+2,w-8,H/2-4);
        c.strokeStyle=c.fillStyle="#fff6de";c.lineWidth=6;c.beginPath();
        if(row){c.moveTo(x+14,y+12);c.lineTo(x+30,y+29);c.moveTo(x+30,y+12);c.lineTo(x+14,y+29);}
        else{c.moveTo(x+13,y+21);c.lineTo(x+20,y+29);c.lineTo(x+32,y+11);}
        c.stroke();c.font="bold 27px sans-serif";c.fillText(short[fix],x+w/2+16,y+H/4+1,w-54);
      });
    },true,1);
    add(stage,cards(0,5,3.15),0,1.38,.19);add(stage,cards(5,4,2.52),0,2.11,-.07);
    add(stage,panel(1.6,.2,512,64,(c,W,H)=>{
      c.fillStyle="#0c161a";c.fillRect(0,0,W,H);c.strokeStyle="#fff6de";c.lineWidth=6;c.lineCap="round";
      c.beginPath();c.moveTo(24,33);c.lineTo(34,44);c.lineTo(52,18);c.moveTo(272,20);c.lineTo(296,44);c.moveTo(296,20);c.lineTo(272,44);c.stroke();
      c.textAlign="left";c.textBaseline="middle";c.fillStyle="#ffe7b5";c.font="bold 31px sans-serif";c.fillText("WANTS IT",70,33,180);c.fillText("FIGHTS IT",314,33,180);
    },false,1),-.78,2.77,-.05);
    // The last time the gauge went past STOP.
    add(stage,panel(1.5,.2,512,68,(c,W,H)=>{
      c.fillStyle="#c79a52";c.fillRect(0,0,W,H);c.strokeStyle="#6d4a1f";c.lineWidth=4;c.strokeRect(5,5,W-10,H-10);
      const all=L.congress.surpluses;
      c.textAlign="center";c.textBaseline="middle";c.fillStyle="#2c1c0b";c.font="bold 33px Georgia,serif";c.fillText("SURPLUS "+all[0][0]+" TO "+all[all.length-1][0],W/2,H/2+1,W-40);
    },false,1),.82,2.77,-.05);
    add(stage,panel(3.12,.2,1024,66,(c,W,H)=>{
      for(let n=0;n<4;n++){
        const x=n*W/4;c.fillStyle=colors[n];c.fillRect(x+4,2,W/4-8,H-4);
        c.textAlign="center";c.textBaseline="middle";c.fillStyle="#fff6de";c.font="bold 30px sans-serif";c.fillText(short[n],x+W/8-26,H/2+1,170);
      }
    },false,1),0,1.17,.12);
    const pip=mesh(plate(0,0,0,.05,.035,amber,1)),pips=[];
    for(let n=0;n<8;n++)pips.push(add(stage,pip,(Math.floor(n/2)-1.5)*.78+.18+n%2*.12,1.17,.14));
    const suit=colors.map(c=>mesh(box(0,.13,0,.28,.28,.16,c),box(0,.36,0,.18,.19,.16,skin))),hats=[mesh(box(0,.475,0,.2,.06,.18,ink)),
      mesh(box(0,.475,0,.28,.03,.24,porcelain),box(0,.53,0,.18,.1,.16,porcelain))];
    const yes=mesh(box(0,.1,0,.028,.24,.028,wood),plate(0,.29,0,.105,.03,"#38b48c",1)),no=mesh(plate(0,0,0,.06,.03,"#e0432f",1));
    const people=[],tops=[],ayes=[],noes=[],raised=new Float32Array(9);
    members.forEach(([want],n)=>{
      const root=add(stage,null,X(n),Y(n),Z(n));people.push(root);add(root,suit[want]);tops.push(hats.map(h=>add(root,h)));
      ayes.push(add(root,yes,.2,.1,.05));noes.push(add(root,no,.2,.2,.05));
    });
    let levels=[0,0,0,0],votes=null,crowd=0,duck=0;
    const pose=()=>{
      for(let n=0;n<9;n++){
        people[n].position.y=Y(n)-.5*duck;
        for(let h=0;h<2;h++)tops[n][h].visible=h===crowd;
        ayes[n].visible=raised[n]>.03;ayes[n].position.y=-.08+.2*raised[n];noes[n].visible=!!votes && !votes[n];
      }
      for(let n=0;n<8;n++)pips[n].visible=levels[Math.floor(n/2)]>n%2;
    };
    const aye=n=>votes && votes[n]?1:0;
    return {
      clear(){levels=[0,0,0,0];votes=null;crowd=0;},
      draft(next){levels=next;votes=null;},
      vote(result){votes=result;},
      swap(){crowd=1-crowd;duck=1;},
      snap(){duck=0;for(let n=0;n<9;n++)raised[n]=aye(n);pose();},
      animate(dt,t,calm){
        const f=ease(dt,8,calm);
        duck-=duck*ease(dt,4,calm);for(let n=0;n<9;n++)raised[n]+=(aye(n)-raised[n])*f;
        pose();
      }
    };
  };
  // Car 10. A $100 note that never changes, and the five plates of supper it buys today.
  const menu=(stage,k)=>{
    const p=[box(0,1.15,-.12,3.2,.26,.44,wood),box(0,1.29,-.12,3.24,.03,.48,gold),box(-.7,2.03,-.14,1.8,.04,.34,wood),box(-.7,2.055,-.14,1.84,.014,.37,gold)];
    for(const x of [-1.56,.16])p.push(beam(x,1.3,-.26,x,2.8,-.26,.035,gold));
    add(stage,mesh(...p));
    add(stage,panel(3.12,.2,1024,66,(c,W,H)=>{
      c.fillStyle="#0c161a";c.fillRect(0,0,W,H);c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(2,2,W-4,H-4);
      c.textAlign="center";c.textBaseline="middle";c.fillStyle="#ffe7b5";c.font="bold 34px Georgia,serif";
      c.fillText("WHAT $100 BUYS",W*.28,H/2);c.fillText("YOUR NOTE",W*.8,H/2);
    },false,1),0,1.17,.12);
    add(stage,panel(1.06,.5,384,181,(c,W,H)=>{
      c.fillStyle="#d9e4c4";c.fillRect(0,0,W,H);c.strokeStyle="#2c6a4c";c.lineWidth=8;c.strokeRect(10,10,W-20,H-20);
      c.beginPath();c.arc(W/2,H/2,58,0,2*pi);c.lineWidth=4;c.stroke();
      c.textAlign="center";c.textBaseline="middle";c.fillStyle="#1d4f38";c.font="bold 60px Georgia,serif";c.fillText("$100",W/2,H/2+3);
      c.font="bold 30px Georgia,serif";for(const x of [46,W-46])for(const y of [36,H-34])c.fillText("100",x,y);
    },false,1),.94,1.66,-.02);
    const price=R.board(stage,.94,2.42,-.02,0,1.16,.6,"$20.00","A PLATE TODAY");
    const plateful=mesh(drum(0,0,0,.155,.022,porcelain,.7,18),drum(0,.022,0,.1,.05,"#8c4a24",.7,14),drum(-.03,.07,.02,.045,.035,amber,.8,10),drum(.04,.07,-.02,.035,.03,jade,.8,10));
    const plates=[];
    for(let n=0;n<5;n++)plates.push(add(stage,plateful,-1.27+n%3*.56,n<3?1.31:2.07,-.1));
    let rate=0,count=5;
    const pose=()=>{for(let n=0;n<5;n++){const s=1.6*BL.math.clamp(count-n,0,1);plates[n].visible=s>.03;plates[n].scale.x=plates[n].scale.y=plates[n].scale.z=s;}};
    const set=v=>{
      rate=v;
      price(v?"$"+(2000/L.prices.buys(v)).toFixed(2):"$20.00",v?"A PLATE IN "+(L.year+10):"A PLATE TODAY");
    };
    return {
      clear(){set(0);},set,
      snap(){count=L.prices.buys(rate)/20;pose();},
      animate(dt,t,calm){count+=(L.prices.buys(rate)/20-count)*ease(dt,5,calm);pose();}
    };
  };
  // Car 11. A throttle nobody can move, and blocks that keep coming whatever is done to it.
  // Fifty coins a block, halved four times by block 840,000.
  const reward=50/2**4;
  const throttle=(stage,k)=>{
    const p=[box(0,1.15,-.12,3.2,.26,.44,wood),box(0,1.29,-.12,3.24,.03,.48,gold),plate(0,1.42,-.12,.27,.2,brass),plate(0,1.42,.08,.17,.05,iron),
      box(0,2.5,-.14,3.1,.04,.3,iron),box(0,2.53,.01,3.14,.03,.03,gold)];
    for(let n=-3;n<=3;n++){const a=pi/2-n*.24;p.push(beam(.76*Math.cos(a),1.42+.76*Math.sin(a),-.2,.84*Math.cos(a),1.42+.84*Math.sin(a),-.2,.03,n?gold:porcelain,.8));}
    // The bolt through the quadrant that holds the handle upright.
    for(const s of [-1,1])p.push(box(s*.14,1.86,.12,.07,.16,.12,iron),box(s*.14,1.86,.19,.045,.05,.03,gold));
    add(stage,mesh(...p));
    add(stage,panel(3.12,.2,1024,66,(c,W,H)=>{
      c.fillStyle="#0c161a";c.fillRect(0,0,W,H);c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(2,2,W-4,H-4);
      c.textAlign="center";c.textBaseline="middle";c.fillStyle="#ffe7b5";c.font="bold 32px Georgia,serif";
      c.fillText("FEWER NEW COINS",W*.2,H/2);c.fillText("MORE NEW COINS",W*.8,H/2);
    },false,1),0,1.17,.12);
    const lever=add(stage,mesh(box(0,.36,0,.055,.72,.05,brass),plate(0,.76,-.03,.1,.12,jade),plate(0,.76,.09,.05,.02,"#ffd9b0")),0,1.42,.12);
    // One strip of blocks, sliding by a block's length and starting over.
    const strip=[];
    for(let n=0;n<6;n++){const x=n*.44-1.32;strip.push(box(x,0,0,.3,.24,.2,amber,.8),box(x,0,.105,.24,.18,.012,ink),box(x,0,.113,.13,.035,.01,"#ffe7b5",1),box(x+.24,0,0,.2,.05,.05,gold));}
    const blocks=add(stage,mesh(...strip),0,2.68,-.1);
    const pip=mesh(plate(0,0,0,.05,.035,"#7ff0ee",1)),pips=[];
    for(const s of [-1,1])for(let n=0;n<9;n++)if((n<5)===(s<0))pips.push(add(stage,pip,s*1.36-s*(n%5)*.17,1.5,.02));
    let strain=0,way=1,voted=false,run=0;
    const pose=()=>{
      lever.rotation.z=-way*.05*strain*(1+.5*Math.sin(run*46));
      blocks.position.x=run*.11%1*.44;
      for(const n of pips)n.visible=voted;
    };
    return {
      clear(){strain=0;voted=false;},
      shove(side){way=side;strain=1;},
      vote(){voted=true;strain=1;},
      snap(){strain=0;pose();},
      animate(dt,t,calm){if(!calm)run+=dt;strain-=strain*ease(dt,3,calm);pose();}
    };
  };
  // What each beat says and asks. `ui` is the control strip in poker-journey.js.
  const playChutes=(ui,m)=>{
    let said=5;
    const share=L.receipts/L.outlays*10,cash=v=>"$"+v.toFixed(2);
    const chosen=[];
    const outcome=kept=>{
      const {given}=BL.pokerDispatch.pour(chosen);
      if(kept){m.short();ui.gauge(0);}
      else{m.borrow();ui.gauge(L.deficit);}
      ui.label(kept?"NOTHING BORROWED":T.borrowed+" TOKENS BORROWED");
      ui.finish(kept?"MODEL":"FACT",kept?"The train stops, and somebody goes without. "+(given[2]<T.lines[2]?"Short-changing interest is a default. ":"")+"In "+L.year+" Washington borrowed instead."
        :"Every chute is full, and "+T.borrowed+" tokens are owed. That is how "+L.year+" went: "+money(L.deficit)+" borrowed.");
    };
    const settle=()=>{
      const {given}=BL.pokerDispatch.pour(chosen),short=[];
      for(let j=0;j<8;j++)if(given[j]<T.lines[j])short.push(names[j]+" "+(T.lines[j]-given[j]));
      ui.clear();ui.say("The tray is empty and you are "+T.borrowed+" short. Now what?");
      ui.tell("","Short: "+short.join(" · "));m.short();ui.label(T.borrowed+" SHORT");
      ui.key("Leave them short",()=>outcome(true));
      ui.key("Borrow "+T.borrowed,()=>outcome(false));
      ui.key("Pour again",pour);
    };
    const pour=()=>{
      chosen.length=0;m.clear();ui.clear("rail-chutes");ui.gauge(L.deficit);ui.label(T.receipts+" TOKENS");
      ui.say("You have "+T.receipts+" tokens. The chutes want "+T.outlays+". Each is $100 billion. Who gets paid first?");
      ui.tell("",T.receipts+" tokens left");
      names.forEach((name,j)=>{
        const b=ui.key(name+" "+T.lines[j],()=>{
          const before=BL.pokerDispatch.pour(chosen);chosen.push(j);
          const now=BL.pokerDispatch.pour(chosen);
          m.fill(j,now.given[j]-before.given[j]);b.disabled=true;
          ui.tell("",now.left+" tokens left");ui.label(now.left+" LEFT");
          if(!now.left)settle();
        });
      });
    };
    ui.say("Of every $10 Washington spends, how much comes from taxes and other receipts?");
    ui.slide("Dollars out of ten",0,10,.5,said,v=>{said=v;ui.tell("",cash(v)+" of every $10");},cash);
    ui.key("Lock it in",()=>{
      pour();ui.tell("FACT","It was "+cash(share)+". You said "+cash(said)+".");
    });
  };
  const playLoans=(ui,m)=>{
    let years=0;
    const due=()=>{const [amount,rate]=L.notes.due[years];return money(amount)+" falls due in fiscal "+(L.year+1+years)+". It pays "+rate.toFixed(1)+"%.";};
    const roll=()=>{
      ui.clear();ui.say("These are Washington’s old loans, $1 trillion a slip. Some come due every year.");
      ui.tell("FACT",due());
      const pay=ui.key("Pay them off",()=>{
        const n=Math.round(L.notes.due[years][0]/100);
        ui.tell("MODEL","That takes "+n+" tokens. You are already "+T.borrowed+" short.");ui.label("NOTHING SPARE");ui.thud();
      });
      const renew=ui.key("Renew them",()=>{
        years++;m.renew(years);
        const extra=Math.round(L.rolled(years));
        ui.gauge(L.deficit+L.rolled(years));ui.label("INTEREST +$"+extra+"BN");
        if(years<L.notes.due.length)ui.tell("MODEL","New rate "+L.notes.renewal.toFixed(1)+"%. Interest is up $"+extra+" billion a year. Next, "+due());
        else{
          pay.disabled=renew.disabled=true;
          ui.finish("MODEL","Interest now costs $"+extra+" billion more a year on the same loans, and you borrow that too. Old cheap loans came due at new prices.");
        }
      });
    };
    const answer=right=>{
      m.reveal();roll();ui.label("$"+(interest/1000).toFixed(2)+"T / $"+(military/1000).toFixed(2)+"T");
      ui.say((right?"Right. ":"")+"Interest cost "+money(interest)+", the military "+money(military)+". Now the old loans come due, $1 trillion a slip.");
    };
    ui.say("Before you pay it off: which cost Washington more last year?");
    ui.key("Interest",()=>answer(true));ui.key("The military",()=>answer(false));
  };
  const playFleet=(ui,m)=>{
    let said=.5;
    const left=n=>L.deficit-military*n/10,trillions=v=>"$"+v.toFixed(1)+" trillion";
    const lift=()=>{
      ui.clear();ui.say("Each token is a tenth of the military. Take them off and watch the gauge.");
      let cancel=null;
      const show=n=>{
        m.take(n);ui.clip(n);ui.gauge(left(n),said*1000);ui.label("$"+(left(n)/1000).toFixed(2)+"T BORROWED");
        if(cancel)cancel.disabled=n<10;
        if(n<10){ui.tell("MODEL",n+" of 10 gone. Still borrowing "+money(left(n))+" a year.");return;}
        ui.finish("MODEL","No military at all, and we still borrow "+money(left(10))+". You said "+trillions(said)+". That is HOLD, not STOP. The train keeps rolling.");
        if(!cancel)cancel=ui.key("Cancel two half-built ships",()=>{
          m.cancel();ui.thud();ui.tell("MODEL","Cancelled. The yard still sends a bill for the steel it has cut.");
        });
      };
      ui.slide("Military tokens removed",0,10,1,0,show,n=>n+" of 10");
    };
    ui.say("Take away the whole military. How much would Washington still borrow each year?");
    ui.slide("Still borrowed, in trillions",0,2,.1,said,v=>{said=v;ui.gauge(L.deficit,v*1000);ui.tell("",trillions(v)+" a year");},trillions);
    ui.key("Lock it in",lift);
  };
  const playHandcar=(ui,m)=>{
    const S=L.security,last=S.workers.length-1;
    let said=4;
    const less=v=>L.deficit-v,trimmed=Math.round((1-S.covers)*100);
    const turn=()=>{
      ui.clear();ui.say("Ten workers pump. Turn the years and see who climbs aboard.");
      const keys=[];
      ui.slide("Year",0,last,1,0,n=>{
        const [year,ratio]=S.workers[n];
        m.year(n);ui.gauge(L.deficit);ui.label(year+" · "+ratio.toFixed(1)+" WORKERS EACH");
        if(n===last && !keys.length){
          keys.push(ui.key("Raise the tax",()=>{
            m.choose("raise");ui.clip(0);ui.gauge(less(S.raise()));ui.label("TAX UP A THIRD");
            ui.tell("MODEL","The tax goes from "+S.rate+"% of pay to "+(S.rate+S.points).toFixed(2)+"%. Washington still borrows "+money(less(S.raise()))+".");
          }),ui.key("Trim benefits",()=>{
            m.choose("trim");ui.clip(1);ui.gauge(less(S.trim()));ui.label("BENEFITS CUT TODAY");
            ui.tell("MODEL","Every benefit shrinks "+(S.share*100).toFixed(1)+"%, starting today. Washington still borrows "+money(less(S.trim()))+".");
          }),ui.key("Do nothing",()=>{
            m.choose("wait");ui.clip(2);ui.gauge(less(S.wait()));ui.label("BENEFITS CUT IN "+S.workers[last][0]);ui.thud();
            ui.finish("MODEL","From "+S.workers[last][0]+" the tax covers about "+Math.round(S.covers*100)+"%. Every benefit shrinks "+trimmed+"%. Leaving it alone is a cut with a date on it.");
          }));
        }
        for(const b of keys)b.disabled=n<last;
        ui.tell("FACT",year+": "+ratio.toFixed(1)+" workers for each person aboard."+(n===last?" The savings run out. What now?":n===last-1?" The fund holds "+money(S.fund)+".":""));
      },n=>String(S.workers[n][0]));
    };
    ui.say("In 1960, "+S.workers[0][1]+" workers paid in for each person drawing Social Security. How many will by "+S.workers[last][0]+"?");
    ui.slide("Workers for each person",1,5,.1,said,v=>{said=v;ui.tell("",v.toFixed(1)+" workers each");},v=>v.toFixed(1)+" workers");
    ui.key("Lock it in",()=>{turn();ui.tell("FACT","It will be "+S.workers[last][1]+". You said "+said.toFixed(1)+".");});
  };
  const playWard=(ui,m)=>{
    const Y=L.medicare,last=Y.length-1,trillions=v=>"$"+v.toFixed(1)+" trillion";
    let said=1.5,year=1,cut=0;
    const trim=()=>{
      ui.clear();ui.say("Now the gauge. Trim everything Washington spends on health, Medicare included.");
      ui.slide("Health spending trimmed, percent",0,30,1,0,v=>{
        const owed=L.deficit-HEALTH*v/100;
        m.trim(v/100);ui.clip(v);ui.gauge(owed);ui.label("$"+(owed/1000).toFixed(2)+"T BORROWED");
        if(v<10)ui.tell("MODEL",v+"% trimmed. Still borrowing "+money(owed)+" a year.");
        else ui.finish("MODEL",v+"% trimmed, and Washington still borrows "+money(owed)+". Next year the bill grows again. Waste is real. It is also somebody’s income.");
      },v=>v+"%");
    };
    const round=()=>{
      const [when,bill,people]=Y[year],need=L.flat(year);
      let next=null;
      ui.clear();ui.say(when+": "+Math.round(people)+" million patients, and a bill of "+money(bill)+". Cut the price until the bar is back at the line.");
      ui.slide("Price cut, percent",0,60,1,cut,v=>{
        cut=v;m.show(year,v/100);ui.label(when+" · PRICE CUT "+v+"%");
        if(next)next.disabled=v<need;
        ui.tell("MODEL",v+"% off every patient. The bill is "+money(bill*(1-v/100))+"."+(v<need?"":" Held."));
      },v=>v+"%");
      next=ui.key(year===last?"See the gauge":year===last-1?"Skip to "+Y[last][0]:"Next year",()=>{if(year===last)trim();else{year++;round();}});
      next.disabled=cut<need;
    };
    ui.say("Medicare cost "+money(Y[0][1])+" in "+Y[0][0]+". What will it cost in "+Y[last][0]+"?");
    ui.slide("Medicare in "+Y[last][0]+", in trillions",1,4,.1,said,v=>{said=v;ui.tell("",trillions(v)+" a year");},trillions);
    ui.key("Lock it in",()=>{round();ui.tell("FACT",money(Y[last][1])+". You said "+trillions(said)+". Hold the bill at "+money(Y[0][1])+".");});
  };
  const playTill=(ui,m)=>{
    let said=1;
    const trillions=v=>"$"+v.toFixed(1)+" trillion",fall=Math.round((1-L.incomeTax.after/L.incomeTax.before)*100);
    const raise=()=>{
      let up=0,fell=false,bell=null;
      ui.clear();ui.say("Raise every federal tax together. Then see what the market does.");
      const show=()=>{
        const owed=L.deficit-L.receipts*up/100+(fell?L.slump(up/100):0);
        m.raise(up,fell);ui.clip(up);ui.gauge(owed,said*1000);ui.label("$"+(owed/1000).toFixed(2)+"T BORROWED");
        if(bell)bell.disabled=up<10 && !fell;
        if(fell)ui.finish("MODEL","Income tax falls "+fall+"%, as it did in 2023. Washington borrows "+money(owed)+". It helps, but the tax take rides on the market.");
        else ui.tell("MODEL","Taxes up "+up+"%. Still borrowing "+money(owed)+" a year."+(up===10?" You said "+trillions(said)+".":""));
      };
      ui.slide("Taxes raised, percent",0,m.TOP,1,0,v=>{up=v;show();},v=>v+"%");
      bell=ui.key("Ring the market bell",()=>{
        fell=!fell;bell.textContent=fell?"Let the market recover":"Ring the market bell";
        if(fell)ui.thud();
        show();
      });
      bell.disabled=true;
    };
    ui.say("Raise every federal tax by a tenth. How much would Washington still borrow each year?");
    ui.slide("Still borrowed, in trillions",0,2,.1,said,v=>{said=v;ui.gauge(L.deficit,v*1000);ui.tell("",trillions(v)+" a year");},trillions);
    ui.key("Lock it in",raise);
  };
  const playBrake=(ui,m)=>{
    let said=.5,low=false,high=false,trade=null;
    const trillions=v=>"$"+v.toFixed(1)+" trillion",each=Math.round(L.debt/100);
    const pull=()=>{
      ui.clear();ui.say("Move every rate Washington pays. Can you rest both needles in the green?");
      ui.slide("Points added to every rate",-3,3,.5,0,v=>{
        const {owed}=BL.pokerDispatch.rates(v),bn=Math.round(Math.abs(L.debt*v/100));
        m.set(v);ui.clip(v*2+6);ui.gauge(owed);ui.label("$"+(owed/1000).toFixed(2)+"T BORROWED");
        low=low || v<=-1;high=high || v>=1;
        if(low && high){
          ui.finish("VIEW","No setting rests both needles. When the debt is this big, the Fed’s brake is wired to the throttle.");
          if(!trade)trade=ui.key("Buy a bond with new money",()=>{
            m.buy();trade.disabled=true;
            ui.tell("MODEL","The Fed takes a bank’s $4 bond and credits the bank $4. That is the “printing”. No new cash went to Treasury.");
          });
        }else ui.tell("MODEL",v<0?"Prices climb. The interest bill falls $"+bn+" billion a year.":v>0?"Prices calm. The interest bill grows $"+bn+" billion a year.":"Today the Fed’s own rate is "+L.fed[0]+"% to "+L.fed[1]+"%. The bill is big and prices are still too warm.");
      },v=>(v>0?"+":"")+v+" points");
    };
    ui.say("If every rate Washington pays rose one point, how much more interest would it owe each year?");
    ui.slide("More interest, in trillions",0,2,.1,said,v=>{said=v;ui.tell("",trillions(v)+" a year");},trillions);
    ui.key("Lock it in",()=>{pull();ui.tell("MODEL","About $"+each+" billion. You said "+trillions(said)+".");});
  };
  const playHammer=(ui,m)=>{
    const D=BL.pokerDispatch,sale=L.auctions,cash=v=>"$"+v.toFixed(2);
    let said=2;
    const start=()=>{
      let price=100;
      m.clear();ui.clear();ui.gauge(L.deficit);ui.label("$100");
      ui.say("Three bills, each paying $100 in a year. The price falls until three lenders are in. When do you bid?");
      const close=()=>{
        const r=D.auction(price),rate=L.yieldAt(r.price),extra=Math.round(L.renewAt(rate));
        m.sell(r);ui.clear();ui.gauge(L.deficit+extra);ui.label("$"+r.price+" · "+rate.toFixed(1)+"%");ui.thud();
        ui.say("Somebody nearly always lends. The question is the price.");
        ui.key("Sell again",start);
        ui.finish("MODEL","Sold at $"+r.price+(r.won?"":", without you")+". That yields "+rate.toFixed(1)+"%. Renewing car 2’s loans at that rate adds $"+extra+" billion a year.");
      };
      ui.key("Hold back",()=>{
        price-=2;m.call(price);
        const sold=D.lenders.filter(l=>l[1]>=price).length;
        if(sold===3){close();return;}
        ui.label("$"+price);ui.tell("MODEL","$"+price+", a "+L.yieldAt(price).toFixed(1)+"% yield. "+sold+" of 3 sold.");
      });
      ui.key("Bid",close);
      ui.tell("MODEL","$100. Nobody lends for nothing.");
    };
    ui.say("For each $1 of debt Treasury auctioned in fiscal "+L.year+", how much did lenders bid?");
    ui.slide("Dollars bid for each one sold",0,5,.25,said,v=>{said=v;ui.tell("",cash(v)+" bid");},cash);
    ui.key("Lock it in",()=>{start();ui.tell("FACT",cash(sale.bid/sale.sold)+" of bids. You said "+cash(said)+". All "+sale.count+" auctions sold.");});
  };
  const playChamber=(ui,m)=>{
    const D=BL.pokerDispatch,books=L.congress,sizes=["as now","a little","a lot"];
    let said=25,passed=false,lost=false;
    const draft=()=>{
      const levels=[0,0,0,0];
      let out=null;
      ui.clear("rail-bill");ui.say("Build a bill. Five of nine votes pass it.");
      const show=()=>{
        const owed=L.deficit-D.bill(levels).saves;
        m.draft(levels.slice());ui.gauge(owed);ui.label("$"+(owed/1000).toFixed(2)+"T IF IT PASSES");call.disabled=!levels.some(n=>n);
      };
      fixNames.forEach((name,n)=>{
        const b=ui.key(name+": as now",()=>{
          levels[n]=(levels[n]+1)%3;b.textContent=name+": "+sizes[levels[n]];show();ui.tell("","Would save $"+Math.round(D.bill(levels).saves)+" billion a year.");
        });
      });
      const call=ui.key("Call the vote",()=>{
        const r=D.bill(levels),owed=L.deficit-r.saves,won=r.yes>=5;
        m.vote(r.votes);ui.label((won?"PASSED ":"LOST ")+r.yes+" TO "+(9-r.yes));
        if(won)passed=true;else{lost=true;ui.gauge(L.deficit);ui.thud();}
        const words=!won?"Lost "+r.yes+" to "+(9-r.yes)+". Any one fix big enough to matter has a majority against it."
          :"Passed "+r.yes+" to "+(9-r.yes)+". "+(owed<=L.hold?"That is HOLD, and somebody gave ground on every side. Such deals are real, and rare.":"Washington still borrows "+money(owed)+".");
        if(!passed || !lost){ui.tell("MODEL",words+(won?" Now try a big one.":" Now try a small one."));return;}
        ui.finish("MODEL",words);
        if(!out)out=ui.key("Vote them all out",()=>{
          m.swap();ui.tell("MODEL","Nine new members. Same voters, so the same wants and the same fights.");
        });
      });
      show();
    };
    ui.say("Of the "+books.years+" budgets from "+books.onTime[0]+" to "+(books.onTime[0]+books.years-1)+", how many had every spending bill passed on time?");
    ui.slide("Budgets on time",0,books.years,1,said,v=>{said=v;ui.tell("",v+" of "+books.years);},v=>v+" budgets");
    ui.key("Lock it in",()=>{draft();ui.tell("FACT","Four. You said "+said+". The last was "+books.onTime[3]+".");});
  };
  const playMenu=(ui,m)=>{
    const P=L.prices,cash=v=>"$"+v;
    let said=100;
    const age=()=>{
      ui.clear();ui.say("The menu ages ten years. Your $100 note does not. How fast do prices rise?");
      ui.slide("Prices rise each year, percent",0,10,1,0,v=>{
        const left=Math.round(P.buys(v));
        m.set(v);ui.clip(v);ui.label(v?"$100 BUYS $"+left+" OF SUPPER":"FIVE PLATES");
        if(v<4)ui.tell("MODEL",v?"At "+v+"% a year, $100 buys $"+left+" of today’s food.":"No rise. $100 still buys five plates.");
        else ui.finish("VIEW","At "+v+"%, $100 buys $"+left+" of today’s food. The bill always gets paid: in tax, in cuts, or in what your money buys.");
      },v=>v+"% a year");
    };
    ui.say("$100 today. How much would the same shopping have cost ten years ago?");
    ui.slide("Ten years ago, in dollars",40,100,1,said,v=>{said=v;ui.tell("",cash(v));},cash);
    ui.key("Lock it in",()=>{age();ui.tell("FACT",cash(Math.round(P.kept()))+". You said "+cash(said)+".");});
  };
  const playThrottle=(ui,m)=>{
    let said=6;
    const coins=v=>v+" BTC",tried=new Set();
    const grab=()=>{
      ui.clear();ui.say("This throttle sets how much new bitcoin each block brings. Move it.");
      const shove=(name,run,words)=>ui.key(name,()=>{
        run();ui.thud();ui.label("STILL "+reward+" BTC");tried.add(name);
        if(tried.size<3)ui.tell("MODEL",words);
        else ui.finish("FACT","It will not move. That fixes how many coins there are. It does not fix a government’s budget, or bitcoin’s price.");
      });
      shove("Push it",()=>m.shove(1),"Bolted. Ten minutes or so later, the next block brings "+reward+" again.");
      shove("Pull it",()=>m.shove(-1),"Bolted that way too. Blocks keep arriving, about ten minutes apart.");
      shove("Call a vote",()=>m.vote(),"Nine to nothing in favor. Every computer checking the rules still turns down a bigger reward.");
    };
    ui.say("Every new block still brings new bitcoin. How many?");
    ui.slide("New bitcoin in each block",0,10,.125,said,v=>{said=v;ui.tell("",coins(v));},coins);
    ui.key("Lock it in",()=>{grab();ui.tell("FACT",reward+". You said "+said+". It halves every 210,000 blocks, about four years.");});
  };
  const [results,,statement,average,outlook,,security,shortfall,ratios,medicare,receipts,fell,fed,sale,late,surplus,alden,prices,core]=L.sources;
  const fixes={
    1:{question:"What if we just spent what we take in?",plate:"SPEND WHAT WE TAKE IN?",build:chutes,play:playChutes,
      evidence:[["FACT","Receipts, spending and borrowing for fiscal "+L.year+", rounded to $100 billion tokens.",results],
        ["MODEL","Filling chutes in order is our game. Congress and the law decide who is paid."]]},
    2:{question:"What if we just paid it off?",plate:"JUST PAY IT OFF?",build:loans,play:playLoans,
      evidence:[["FACT","Net interest and national defense, fiscal "+L.year+".",results],
        ["FACT","Notes and bonds by due date, and the rate each pays.",statement],
        ["FACT","The brass strip: the average rate on marketable debt each September.",average],
        ["MODEL","Every loan is renewed at "+L.notes.renewal.toFixed(1)+"%, the average on notes sold from July to September "+L.year+". The extra interest is added to the year’s borrowing. Short-term bills and inflation-linked debt are left out."]]},
    3:{question:"What if we just left it alone?",plate:"LEAVE IT ALONE?",build:handcar,play:playHandcar,
      evidence:[["FACT","Workers for each person drawing benefits, 1960 to 2002.",ratios],["FACT","The same for 2026, and the Trustees’ forecast for 2034.",shortfall],
        ["FACT","The Trustees expect the combined funds to run out in 2034, with tax then covering about 83% of benefits. The retirement fund alone runs out in late 2032. The tax rise and the benefit cut are what they say it would take, starting now, to last 75 years.",security],
        ["MODEL","Each choice is taken off fiscal "+L.year+"’s borrowing. The tax rise is charged on the pay taxed in 2025, and nobody changes how much they work.",medicare]]},
    4:{question:"What if we just cut the waste?",plate:"CUT THE WASTE?",build:ward,play:playWard,
      evidence:[["FACT","Medicare’s bill and patients in 2025, and the Trustees’ forecasts to 2035. The bill includes what premiums pay for.",medicare],
        ["FACT","The Trustees expect the hospital fund to run out in 2033, when its income would cover 89% of its costs.",medicare],
        ["MODEL","The price is the whole bill shared among the patients. We cut it for everyone. Nobody has measured that much waste."],
        ["MODEL","The last trim comes off Medicare and other health spending in fiscal "+L.year+".",results]]},
    5:{question:"What if we just cut the military?",plate:"CUT THE MILITARY?",build:fleet,play:playFleet,
      evidence:[["FACT","National defense spending and borrowing, fiscal "+L.year+".",results],
        ["MODEL","The cut is taken straight off that year’s borrowing. It leaves out what it would do to jobs, taxes and growth."],
        ["MODEL","HOLD is about "+money(L.hold)+" a year. Borrow that much and the debt grows no faster than CBO expects the economy to.",outlook]]},
    6:{question:"What if we just lowered rates?",plate:"LOWER RATES?",build:brake,play:playBrake,
      evidence:[["FACT","The Fed raised its target range to "+L.fed[0]+" to "+L.fed[1]+"% and said inflation remains elevated.",fed],
        ["MODEL","The change lands on all $"+(L.debt/1000).toFixed(1)+" trillion at once. In life it arrives as old loans are renewed, as in car 2. The Fed sets one short rate, not all of them."],
        ["MODEL","The price needle is our drawing. Nobody can say how far prices would move."],
        ["VIEW","With this much debt, raising rates feeds the interest bill and holding them low feeds prices. Lyn Alden calls it fiscal dominance.",alden]]},
    7:{question:"What if nobody lends?",plate:"NOBODY LENDS?",build:hammer,play:playHammer,
      evidence:[["FACT","From October 2025 to September 2026 Treasury held "+L.auctions.count+" auctions and all of them sold. The thinnest drew $"+L.auctions.least+" of bids for each $1 sold.",sale],
        ["FACT","On 29 September 2026 a bill paying $100 in a year sold for $"+L.auctions.price.toFixed(2)+", a "+L.yieldAt(L.auctions.price).toFixed(1)+"% return.",sale],
        ["MODEL","Ada, Fig, Flint and their prices are made up, and lower than real ones. As in a real auction, every winner pays the same price."],
        ["MODEL","The gauge renews one year of car 2’s notes at the yield you left behind.",statement]]},
    9:{question:"So why doesn’t somebody just do it?",plate:"JUST DO IT?",build:chamber,play:playChamber,
      evidence:[["FACT","Every spending bill was law on time for fiscal "+L.congress.onTime.join(", ")+", and for no other year from 1977 to 2026.",late],
        ["FACT","The brass plaque: the budget ran surpluses from 1998 to 2001, the largest $236 billion in 2000.",surplus],
        ["MODEL","The nine members and their votes are a game. They stand for no party and no real person."],
        ["MODEL","A little is a tenth off the spending, or a twentieth more tax. A lot is a tenth more tax, half the military, "+Math.round(L.security.share*100)+"% off benefits or a quarter off health.",results]]},
    8:{question:"What if we just taxed more?",plate:"TAX MORE?",build:till,play:playTill,
      evidence:[["FACT","Individual income tax fell from $2.63 trillion in fiscal 2022 to $2.18 trillion in 2023.",receipts],
        ["FACT","Treasury put that down mostly to smaller capital gains, with tax credit claims and delayed deadlines adding to it.",fell],
        ["MODEL","Every tax brings in the same share more, and nobody changes what they do. The fall is 2023’s, applied to fiscal "+L.year+"’s income tax."],
        ["MODEL","The share price bars are our drawing."]]},
    10:{question:"So who pays?",plate:"WHO PAYS?",build:menu,play:playMenu,
      evidence:[["FACT","Prices for all city shoppers, November 2016 to November 2026. They rose about "+(100*((L.prices.now/L.prices.then)**.1-1)).toFixed(1)+"% a year.",prices],
        ["MODEL","The note sits in a drawer. In a savings account it would earn interest."],
        ["MODEL","The cord’s sum leaves rising prices out. They lift taxes, spending and the interest lenders ask for, all at once."],
        ["VIEW","When a government will not raise tax or cut spending, Lyn Alden expects the currency to give way.",alden]]},
    11:{question:"What if nobody could touch the throttle?",plate:"HANDS OFF?",build:throttle,play:playThrottle,
      evidence:[["FACT","New bitcoin halves every 210,000 blocks, and the network aims for ten minutes a block. The last halving, at block 840,000, set it to "+reward+".",core],
        ["MODEL","The bolt and the vote are ours. Changing the rule would take the people who run Bitcoin’s computers choosing new software."],
        ["VIEW","A fixed supply is a rule about coins. Governments that owe dollars still owe them, and bitcoin’s price can fall."]]}
  };
  BL.pokerFixes={fixes,kit,gauge,turns,slips};
})();
