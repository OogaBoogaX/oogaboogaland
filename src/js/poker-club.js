// The public portrait court, winners wall and terrace weather.
(() => {
  "use strict";
  const BL=window.BL, M=BL.models, S=BL.scene, tau=2*Math.PI;
  const brass="#c3995f", edge="#f0c888", copper="#a66240", dark="#30272a", enamel="#244b43", opal="#ffe7b4";
  const booth=Object.freeze({x:32,z:19,cameraZ:19-3.52});
  // Face the terrace from its hall-side edge, clear of the lift approach.
  const wall=Object.freeze({x:27,z:-18});
  const box=(x,y,z,w,h,d,color,emissive=.18)=>M.box({w,h,d,color,emissive,offset:{x,y,z}});
  const turn=(x,y,z,profile,color,n=12,emissive=.25)=>M.moved(M.lathe({profile,segments:n,color,emissive}),x,y,z);
  const node=(root,geometry,x=0,y=0,z=0)=>{
    const n=S.createNode({geometry,position:{x,y,z}}); S.addChild(root,n); return n;
  };
  const word=(value,cell,x,y,z,color=opal)=>{
    const text=BL.poolModels.carve(value,{ joined:true,cell,color,emissive:.78});
    return M.moved(text.geometry,x-text.width/2+cell/2,y+2*cell,z-.16);
  };
  const beam=M.beam;
  const lamp=(x,y,z,s=1)=>turn(x,y,z,[[0,0],[.18*s,0],[.22*s,.07*s],[.18*s,.45*s],[.09*s,.54*s],[0,.55*s]],opal,8,.87);
  const portraitCourt=(root,lite)=>{
    const frame=[], stand=[],court=node(root,null,booth.x,0,booth.z);
    court.rotation.y=Math.PI;
    for(const side of [-1,1]){
      const dx=side*1.83;
      frame.push(box(dx,1.61,0,.25,3.22,.54,brass),box(dx,1.61,.29,.15,2.94,.055,copper),
        box(dx,.18,.15,.46,.35,.69,dark),lamp(dx,1.95,.49));
      for(let i=0;i<5;i++){
        const bx=side*(1.24+i*.104), depth=Math.sin(i*1.6)*.07;
        frame.push(beam(bx,3.06,.15+depth,side*(1.59+i*.038),1.28,.33+depth,.13,i%2?"#60303e":"#824850"),
          beam(side*(1.59+i*.038),1.28,.33+depth,bx,.13,.26+depth,.14,i%2?"#683544":"#854654"));
      }
      frame.push(box(dx-side*.19,1.28,.36,.27,.065,.2,edge));
    }
    frame.push(box(0,1.56,-.16,3.74,3.12,.25,"#25272b"),box(0,3.12,0,4.07,.2,.58,brass),
      box(0,3.30,0,3.57,.18,.50,copper),box(0,3.49,0,3.12,.37,.43,dark),box(0,3.7,0,3.29,.06,.49,edge),word("MOON PORTRAITS",.044,0,3.49,.25),
      box(0,.035,.65,3.83,.07,1.74,dark),box(0,.082,1.44,3.74,.018,.026,brass),
      M.moved(M.torus(.38,.017,brass,.5,24,4),0,.088,.95));
    for(const side of [-1,1]){
      for(let i=0;i<4;i++){
        const dx=side*(1.61-i*.17);
        frame.push(beam(dx,3.06,.21,dx-side*.45,3.44-i*.064,.21,.041,edge));
      }
      for(const y of [.41,.52,2.72,2.82])frame.push(box(side*1.83,y,.04,.33,.053,.55,copper,.30));
    }
    for(const y of [.12,2.99])frame.push(box(0,y,.09,3.43,.034,.035,edge));
    node(court,M.merge(...frame));
    // The same crater field used on the turning moon, presented here as a shallow relief.
    const moon=node(court,BL.pokerHall.lunarSurface(true,lite),.26,1.78,.02);
    Object.assign(moon.scale,{x:.047,y:.047,z:.012});
    for(let i=0;i<3;i++){
      const a=i*tau/3;
      stand.push(beam(.49*Math.cos(a),.07,.49*Math.sin(a),0,1.20,0,.073,brass));
    }
    stand.push(box(0,1.39,0,.54,.39,.37,copper),box(0,1.39,.21,.47,.32,.08,dark),
      box(0,1.64,0,.21,.11,.19,brass));
    for(let i=0;i<5;i++)stand.push(box(0,1.39,-.22-i*.042,.39-i*.027,.31-i*.025,.04,i%2?brass:dark));
    const lens=M.turnedX(turn(0,0,0,[[0,0],[.13,0],[.13,.06],[0,.06]],"#5996a2",12,.59),-Math.PI/2);
    stand.push(M.moved(lens,0,1.39,-.43));
    return node(court,M.merge(...stand),0,0,booth.z-booth.cameraZ);
  };
  // One update per observed settlement. Every live hand contests the main pot. A share
  // of any pot takes a hand out of contention for the toughest loss, even in a split.
  const pokerNight=(previous,morning,table,s)=>{
    const night=previous?{...previous}:{morning,hands:0,showdowns:0,splits:0,largest:0,best:null,beat:null};
    let pot=0,split=false,main=null;
    for(const p of s.result.pots)if(!p.refund){
      if(!main)main=p;
      pot+=p.amount;
      if(p.winners.length>1)split=true;
    }
    night.hands++;
    night.largest=Math.max(night.largest,pot);
    if(!s.result.revealed)return night;
    night.showdowns++;
    if(split)night.splits++;
    // A departed seat may have taken its cards with it. Never substitute a side-pot hand.
    let winner=null,loser=null;
    for(const i of main.winners){
      winner=BL.pokerHud.showdownFive(s,i);
      if(winner)break;
    }
    if(!winner)return night;
    for(let i=0;i<s.seats.length;i++){
      if(s.result.pots.some(p=>!p.refund && p.winners.includes(i)))continue;
      const hand=BL.pokerHud.showdownFive(s,i);
      if(hand && hand.score<winner.score && (!loser || hand.score>loser.score))loser=hand;
    }
    const beats=(hand,record)=>{
      if(!record)return true;
      const score=BL.pokerRules.evaluate(record.cards).score;
      return hand.score>score || hand.score===score && pot>record.pot;
    };
    if(beats(winner,night.best))night.best={table,pot,cards:winner.cards,against:null};
    if(loser && beats(loser,night.beat)){
      // Compare the two featured hands on the turn. A tie then is no reversal.
      const turn=s.board.slice(0,4),before=i=>BL.pokerRules.evaluate(s.seats[i].cards.concat(turn)).score;
      night.beat={table,pot,cards:loser.cards,against:winner.cards,river:before(loser.seat)>before(winner.seat)};
    }
    return night;
  };
  const displayFrame=M.cached(()=>{
    const p=[box(0,1.72,0,5.28,3.42,.32,dark),box(0,3.26,.19,5.46,.17,.13,brass),
      box(0,3.59,0,3.38,.42,.27,copper),word("WALL OF FAME",.052,0,3.59,.17),
      box(0,.25,.04,5.48,.22,.51,copper),box(0,1.77,.19,5.15,2.86,.10,brass)];
    for(const side of [-1,1]){
      p.push(box(side*2.58,1.77,.2,.09,2.87,.15,copper),
        M.moved(BL.factoryModels.smoothBitcoin(.29,.032,brass,.61),side*1.94,3.57,.15));
      for(let j=0;j<3;j++)p.push(beam(side*(2.15+j*.085),3.45,.13,side*(2.28+j*.085),3.67,.13,.035,edge));
    }
    return M.merge(...p);
  });
  // Set matched ranks together, with the made hand before its kickers. An ace in a
  // five-high straight belongs at the low end. Sort a copy so a paint never alters a save.
  const displayHand=cards=>{
    const hand=BL.pokerRules.evaluate(cards),straight=hand.category===4 || hand.category===8;
    const rank=c=>c%13+2, counts=new Uint8Array(15);
    for(const c of cards)counts[rank(c)]++;
    const value=c=>straight && counts[2] && counts[14] && rank(c)===14?1:rank(c);
    const sorted=cards.slice().sort((a,b)=>counts[rank(b)]-counts[rank(a)] || value(b)-value(a));
    const high=rank(sorted[0]), low=rank(sorted[3]);
    const ranks=["","","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Jack","Queen","King","Ace"];
    const plural=r=>r===6?"Sixes":ranks[r]+"s", top=ranks[high];
    const names=[top+" high","Pair of "+plural(high),plural(high)+" and "+plural(low),"Three "+plural(high),
      top+"-high straight",top+"-high flush",plural(high)+" full of "+plural(low),"Four "+plural(high),
      high===14?"Royal flush":top+"-high straight flush"];
    return {cards:sorted,name:names[hand.category]};
  };
  // One enamel face for both renderers. Keep the paper below the glare of the lit lettering above.
  const fameWall=root=>{
    const n=node(root,displayFrame(),wall.x,0,wall.z);n.rotation.y=Math.PI/2;
    const w=5.04,h=2.76,g=M.panel({w,h,tilesX:1,tilesY:1,color:"#ffffff",emissive:.52});
    // Painted for its texture when the figures change, the canvas then let go. Canvas 2D keeps its own.
    let c=null,felt=null,shown=null,kept=null,at=-1;
    const paint=()=>{
      const canvas=document.createElement("canvas");canvas.width=1280;canvas.height=700;
      c=canvas.getContext("2d");
      if(shown)draw(...shown);
      c=felt=null;
      return canvas;
    };
    const surface=g.imageSurface={picture:{paint},rect:[-w/2,-h/2,w,h],smooth:true,version:0,
      get canvas(){if(at!==surface.version){kept=paint();at=surface.version;}return kept;}};
    g.castShadow=false;
    node(n,g,0,1.77,.265).depthBias=-.08;
    const gold="#f6ca80",cream="#fff4d9",mint="#a5ded0",rose="#ffad94",ink="#0a2025";
    const number=new Intl.NumberFormat("en-US");
    const fill=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
    const text=(str,x,y,size,max,color=cream,font="Georgia,serif")=>{
      c.font="bold "+size+"px "+font;c.fillStyle=color;c.fillText(str,x,y,max);
    };
    const label=(str,x,y,max,color=gold)=>text(str,x,y,26,max,color,"system-ui,sans-serif");
    const cards=(hand,x,y,size,fan=false)=>{
      for(let i=-2;i<=2;i++){
        const card=hand?.cards[i+2],name=hand?BL.pokerRules.cardName(card):"";
        c.save();c.translate(x+i*size*1.08,y+(fan?i*i*5:0));c.scale(size/100,size/100);
        if(fan)c.rotate(i*.083);
        c.beginPath();c.roundRect(-50,-70,100,140,8);
        c.fillStyle=hand?"#e8deca":"#14383d";c.fill();c.lineWidth=3;c.strokeStyle=hand?"#c4a777":"#60857b";c.stroke();
        if(hand){
          const color=name[1]==="♥" || name[1]==="♦"?"#aa1928":"#111419";
          text(name[0]==="T"?"10":name[0],0,-26,72,89,color);
          text(name[1],0,35,64,76,color);
        }else{
          c.strokeRect(-41,-61,82,122);
          text("♦",0,2,52,60,"#60857b");
        }
        c.restore();
      }
    };
    const detail=hand=>BL.pokerTableHud.tables[hand.table][0]+"  ·  "+number.format(hand.pot)+" in the pot";
    const stat=(x,title,value)=>{
      label(title,x,33,290,mint);text(number.format(value || 0),x,78,47,284);
    };
    const draw=(wins,night)=>{
      felt=c.createLinearGradient(0,110,0,478);
      felt.addColorStop(0,enamel);felt.addColorStop(1,"#102f31");
      c.textAlign="center";c.textBaseline="middle";
      fill(0,0,1280,700,ink);
      stat(160,"POKER HANDS",night?.hands);stat(480,"SHOWDOWNS",night?.showdowns);
      stat(800,"SPLIT HANDS",night?.splits);stat(1120,"BIGGEST POT",night?.largest);
      for(const x of [320,640,960])fill(x,22,2,70,"#53706a");
      fill(0,114,1280,362,felt);fill(640,114,640,362,"#402630");
      for(const y of [111,476])fill(0,y,1280,3,brass);
      fill(639,114,3,362,brass);
      const best=night?.best,beat=night?.beat,top=best && displayHand(best.cards);
      label("HAND OF THE NIGHT",320,151,560);
      cards(top,320,252,96,true);
      text(top?top.name:"Waiting for a showdown",320,385,47,584);
      label(best?detail(best):"Best five cards at the table",320,441,578,mint);
      label(beat?.river?"TOUGHEST BEAT  ·  RIVER REVERSAL":"TOUGHEST BEAT",960,151,560,rose);
      const lost=beat && displayHand(beat.cards),won=beat && displayHand(beat.against);
      cards(lost,842,237,66);cards(won,842,359,66);
      label("LOST",1148,214,198,rose);text(lost?lost.name:"—",1148,257,34,216);
      label("WON",1148,336,198,gold);text(won?won.name:"—",1148,379,34,216);
      label(beat?detail(beat):"Strongest hand to miss every pot",960,441,580,rose);
      label("TONIGHT’S TOP PAYOUTS",640,514,550);
      for(const x of [28,854])fill(x,513,398,2,brass);
      for(let i=0;i<3;i++){
        const row=wins[i],cx=214+426*i;
        if(i)fill(cx-214,549,2,125,"#53706a");
        text((i+1)+"  ·  "+(row?row.name:"Open"),cx,566,36,387);
        text(row?number.format(row.amount)+" chips":"—",cx,615,42,389,gold);
        label(row?(row.game==="blackjack"?"Blackjack ":"Poker ")+(row.table+1):"100+ chips",cx,662,382,mint);
      }
    };
    return (wins,night)=>{shown=[wins,night];surface.version++;};
  };
  const weather=(root,lite)=>{
    // A few banks of snow beyond the terrace rail, all flakes in each bank share a single mesh.
    const random=BL.math.mulberry32(7721), banks=[], flecks=[];
    for(let i=0;i<(lite?15:46);i++){
      const size=.019+random()*.036;
      flecks.push(box(random()*13,random()*7,(random()-.5)*45,size,size*1.3,size,"#d8e4eb",.55));
    }
    const g=M.merge(...flecks);g.castShadow=false;
    for(let i=0;i<3;i++)banks.push(node(root,g,53,0,0));
    const fog=turn(0,0,0,[[0,-.07],[.12,-.035],[.15,.018],[.089,.069],[0,.083]],"#becbd4",7,.28);
    fog.smokeOpacity=.19;fog.castShadow=false;
    const breath=node(root,fog);breath.visible=false;
    let cycle=-1,bx=0,by=0,bz=0,dx=0,dz=0;
    return (time,calm,salon,actor)=>{
      for(let i=0;i<banks.length;i++){
        const b=banks[i];b.visible=!calm && (salon<0 || salon===2);
        b.position.y=15-(time*.48+i*7)%21;b.position.z=Math.sin(time*.12+i)*1.3;b.position.x=54+i*3;
      }
      breath.visible=false;
      if(salon!==1 || calm || !actor){cycle=-1;return;}
      const beat=Math.floor(time/4.4),u=(time/4.4-beat)*3.3;
      if(u>=1)return;
      if(beat!==cycle){
        cycle=beat;const p=actor.root.position,yaw=actor.root.rotation.y;
        dx=Math.sin(yaw);dz=Math.cos(yaw);bx=p.x+dx*.24;bz=p.z+dz*.24;by=p.y-actor.baseY+actor.traits.height*.83;
      }
      breath.visible=true;breath.smokeOpacity=.26*(1-u);breath.scale.x=breath.scale.z=.46+u*1.35;breath.scale.y=.4+u;
      breath.position.x=bx+dx*u*.67;breath.position.z=bz+dz*u*.67;breath.position.y=by+u*.21;
    };
  };
  // `top` is the height a body in the air passes over.
  const fixtures=[{x:booth.x,z:booth.z,hx:2.06,hz:.32,top:3.75},{x:booth.x,z:booth.cameraZ,hx:.45,hz:.47,top:1.7},
    {x:wall.x,z:wall.z,hx:.29,hz:2.74,top:3.82}];
  BL.pokerClub=Object.freeze({booth,wall,fixtures,portraitCourt,fameWall,pokerNight,weather});
})();
