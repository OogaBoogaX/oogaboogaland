// Three two-seat sections per wall, clear of the glass. Local +z faces
// the visitor. Feet, chairs and displays all use the same local coordinates.
(()=>{
  "use strict";
  const BL=window.BL,S=BL.scene,M=BL.models,R=BL.pokerSlotRules,floor=BL.pokerGalleryLifts.lower;
  const width=2.15,seatZ=2.09;
  // Bank centres follow shallow arcs about the atrium axis at x=-6.
  // Each wall bows toward the aisle, with both cabinets in each pair fanning out.
  // Keep the bank order tied to the existing cabinet ids and jackpots.
  // The two cross aisles under the B1 doors run through the gaps at
  // z = ±12. Let the end pairs span those aisles and clear the cut glass.
  const sideBank=(side,row)=>({x:-6+side*(24+.25*row*row),z:12*row,
    yaw:side*(-Math.PI/2+.02*row),spread:row?3.2:2.8});
  const northBank=col=>({x:-6+13.4*col,z:-30-1.5*col*col,yaw:.22*col,spread:2.15});
  const banks=[northBank(-1),northBank(1),sideBank(1,-1),sideBank(1,1),
    sideBank(-1,1),sideBank(-1,-1),sideBank(1,0),sideBank(-1,0),northBank(0)];
  // Fascia, line lights, marquee break, signature symbol and the free last-reel cue.
  const themes=[
    ["#7123ba","#ec9bff","Wen","Rocket","LAUNCH DELAYED","NEXT STOP   •   LOW EARTH ORBIT"],
    ["#804016","#ffce67","Exit","Train","LAST CALL","FOUNDERS BOARD FIRST"],
    ["#cf082b","#24e7ff","Bitcoin Is","Microphone","CORRECTION","SOURCES SAY “THIS TIME FOR REAL”"],
    ["#ba1228","#ff7064","Ban It","Stamp","APPEAL","STILL PRODUCING BLOCKS"],
    ["#006b86","#56ffec","Mostly","Scales","REBALANCE","ONE DOLLAR   •   GIVE OR TAKE"],
    ["#136432","#85ff65","Trust Me","Safe","SECOND AUDIT","RESERVES VERIFIED BY BRO"],
    ["#a21c87","#ff9af5","Persian Rug","Carpet","UNROLL","LIQUIDITY HAS LEFT THE PALACE"],
    ["#5625ab","#ad9cff","Dev Left","Laptop","RECONNECT","LAST SEEN   •   BEFORE THE SALE"],
    ["#346e0b","#d9ff44","Infinite","Windmill","NEW CROP","PAID IN MORE OF ITSELF"],
    ["#ba2213","#ffc340","Proof of","Steak","SECOND HELPING","MEDIUM RARE   •   WELL STAKED"],
    ["#0c45a7","#6cddff","One Whale,","Whale","RECOUNT","99% TURNOUT   •   ONE VOTER"],
    ["#493766","#e5bdff","Decentralized","Printer","PAPER JAM","ALL NODES REPORT TO FLOOR 3"],
    ["#b33e06","#ff973a","Out of","Pump","REFUEL","TRANSACTION FAILED   •   FEE PAID"],
    ["#915309","#ffe93e","Toll","Barrier","RETURN TRIP","RECEIPT FEE NOT INCLUDED"],
    ["#89392a","#ffad87","Boil the","Tea","MORE STEAM","ENOUGH ENERGY FOR ONE CUP"],
    ["#13576c","#69ff81","Quantum","Atom","SUPERPOSITION","2 + 2   •   STILL COMPUTING"],
    ["#ac0763","#ff75df","Bubble","Bubble","REINFLATE","NO BUBBLE   •   JUST PRICE DISCOVERY"],
    ["#005274","#4cffe4","Deep","Treasure chest","RESURFACE","LIQUIDITY LOCKED   •   ON THE SEABED"]
  ];
  const places=R.machines.map(game=>{
    const i=game.index,bank=banks[i>>1],side=i%2?1:-1,shift=side*bank.spread;
    const x=bank.x+shift*Math.cos(bank.yaw),z=bank.z-shift*Math.sin(bank.yaw);
    const yaw=bank.yaw+side*.16,sn=Math.sin(yaw),cs=Math.cos(yaw);
    const point=(u,v)=>({x:x+cs*u+sn*v,y:floor,z:z-sn*u+cs*v});
    return {game,x,z,yaw,sn,cs,point,stool:{x:0,z:seatZ,hx:.36,hz:.37},rise:1.43+.06*((i*3)%4),theme:themes[i]};
  });
  const body={x:0,z:-.28,hx:.725*width,hz:.955};
  const walkHeight=(a,b)=>{
    for(let i=0;i<places.length;i++){
      const m=places[i],dx=a-m.x,dz=b-m.z;
      if(Math.abs(dx)>3 || Math.abs(dz)>3)continue;
      const u=m.cs*dx-m.sn*dz,v=m.sn*dx+m.cs*dz;
      if(Math.abs(u)<body.hx && Math.abs(v-body.z)<body.hz)return floor+1.1+2.9*m.rise;
      if(Math.abs(u)<m.stool.hx && Math.abs(v-m.stool.z)<m.stool.hz)return floor+1.12;
    }
    return floor;
  };
  const clear=(ax,az,bx,bz,y,r)=>{
    if(y<floor-.5 || y>floor+6)return true;
    for(let i=0;i<places.length;i++){
      const m=places[i],dx=ax-m.x,dz=az-m.z;
      if(Math.abs(dx)>5 || Math.abs(dz)>5 || y>=floor+1.1+2.9*m.rise)continue;
      const u=m.cs*dx-m.sn*dz,v=m.sn*dx+m.cs*dz,U=m.cs*(bx-m.x)-m.sn*(bz-m.z),V=m.sn*(bx-m.x)+m.cs*(bz-m.z);
      if(BL.pokerModels.crosses(u,v,U,V,r,body) || y<floor+1.12 && BL.pokerModels.crosses(u,v,U,V,r,m.stool))return false;
    }
    return true;
  };
  const black="#101526",gun="#283448",bronze="#a9541d",gold="#ffb741",white="#fff7ca";
  const format=new Intl.NumberFormat("en-US");
  const money=n=>format.format(n);
  const depth=y=>.08+.228*(y-2.15)**2;
  // The first 16 portraits and tokens have separate 4×4 sheets. The north
  // pair shares a 2×2 sheet with portraits above the corresponding tokens.
  const tile=(c,art,index,token,x,y,size,pad=3)=>{
    const pair=index>=16,cols=pair?2:4;
    const sheet=pair?art.north:token?art.tokens:art.cast;
    if(!art.ready || !sheet.naturalWidth)return false;
    const k=pair?index-16+(token?2:0):index,d=sheet.naturalWidth/cols;
    c.drawImage(sheet,k%cols*d+pad,Math.floor(k/cols)*d+pad,d-2*pad,d-2*pad,x,y,size,size);
    return true;
  };
  const build=(place,art)=>{
    const {game,x,z,yaw,point,rise,theme}=place,[base,blue]=theme;
    const root=S.createNode({position:{x,y:floor,z},rotation:{x:0,y:yaw,z:0}});
    // The volcanic wash starts four metres south of the gallery centre.
    const dark=z>4;
    const mount=(geometry,u=0,y=0,v=0)=>{
      geometry.skipFirelight=true;
      const n=S.createNode({geometry,position:{x:u,y,z:v}});
      S.addChild(root,n);return n;
    };
    const parts=[];
    const box=(x,y,z,w,h,d,color,emissive=.38,bevel=.012)=>parts.push(M.bevelBox({w,h,d,color,emissive,bevel,offset:{x,y,z}}));
    const disc=(x,y,z,r,h,color,emissive=.4)=>parts.push(M.moved(M.lathe({segments:28,color,emissive,
      profile:[[0,0],[r*.94,0],[r,h*.25],[r,h*.8],[r*.93,h],[0,h]]}),x,y,z));
    const beam=(u,y,v,a,b,d,size,color,e)=>parts.push(M.beam(u,y,v,a,b,d,size,color,e));
    // Plinth, cash door and projecting wrist rail.
    box(0,.08,-.28,1.44,.16,1.85,black,.45,.05);
    box(0,.118,-.28,1.45,.031,1.86,gold,1.4);
    if(dark){
      box(0,.045,-.28,1.45,.042,1.86,blue,1.35,.01);
      box(0,.839,.49,1.19,.036,.038,blue,1.35,.008);
      for(const s of [-1,1])box(s*.548,.50,.401,.023,.59,.026,blue,1.25,.006);
    }
    box(0,.53,-.365,1.24,.80,1.54,gun,.4,.09);
    box(0,.55,.407,.76,.6,.06,black);
    box(0,.58,.449,.65,.45,.04,bronze);
    box(0,.58,.476,.62,.42,.022,black);
    for(let j=0;j<7;j++)box(0,.44+j*.025,.491,.45,.009,.01,gun,.55,.002);
    box(0,.70,.50,.43,.035,.016,blue,1.3);
    box(0,.96,-.28,1.44,.19,1.89,black,.46,.055);
    box(0,.932,-.28,1.45,.024,1.91,gold,1.3,.006);
    box(0,1.036,.59,1.4,.088,.16,gun,.54,.04);
    for(const u of [-.45,-.17,.045]){
      box(u,1.067,.475,.188,.031,.125,bronze);
      box(u,1.088,.475,.175,.022,.113,blue,1.4);
      box(u,1.105,.475,.154,.02,.092,black);
    }
    disc(.377,1.05,.534,.161,.044,bronze);disc(.377,1.094,.534,.147,.02,white,1.4);disc(.377,1.106,.534,.131,.022,gold,1.2);
    // Extend the housing 56 cm behind the glass within the walk block.
    // The rear hatch and illuminated side rails face the perimeter aisle.
    box(0,2.135,-.61,1.26,2.24,1.165,black,.42,.07);
    box(0,2.12,-1.194,1.04,1.85,.036,gun,.54);
    box(0,2.12,-1.215,.97,1.77,.017,black,.54,.004);
    for(let j=0;j<8;j++)box(0,2.58+j*.045,-1.225,.74,.019,.016,gun,.72,.004);
    for(const s of [-1,1]){
      box(s*.63,2.135,-.67,.064,2.14,.81,gun,.5,.03);
      box(s*.666,2.135,-.99,.019,2.045,.048,blue,1.35,.008);
      box(s*.666,2.135,-.39,.02,2.045,.039,bronze,.85,.008);
      box(s*.54,2.12,-1.195,.017,1.92,.021,blue,1.2,.006);
    }
    const display=BL.pokerSlotFaces.create(place,art,tile,themes),glass=M.panel({w:1.216,h:2.1,tilesX:1,tilesY:24,color:"#ffffff",emissive:.82});
    for(let k=0;k<glass.verts.length;k+=3){
      const y=glass.verts[k+1]+=2.15;
      glass.verts[k+2]=depth(y);
    }
    glass.imageSurface=display.surface;glass.castShadow=false;
    const face=mount(glass);
    for(let i=0;i<24;i++){
      const y=1.1+i*2.1/24,Y=y+2.1/24,v=depth(y),V=depth(Y);
      for(const s of [-1,1]){
        box(s*.659,(y+Y)/2,(v+V)/4-.12,.118,.095,.28+(v+V)/2,gun,.48,.006);
        beam(s*.629,y,v+.035,s*.629,Y,V+.035,.031,blue,1.24);
        beam(s*.697,y,v+.032,s*.697,Y,V+.032,.032,bronze,.85);
        for(let j=0;j<2;j++){
          const a=(j+.5)/2;
          box(s*.667,y+(Y-y)*a,v+(V-v)*a+.037,.021,.017,.022,i%5===0?white:gold,1.45,.002);
        }
      }
    }
    for(const y of [1.076,3.215])box(0,y,depth(y)-.045,1.34,.038,.12,blue,1.38);
    for(let i=0;i<3;i++)box(0,3.26+i*.07,-.375,1.39-i*.18,.075,1.45-i*.12,i===1?blue:black,i===1?1.25:.5);
    disc(0,3.435,0,.32,.07,bronze);disc(0,3.505,0,.305,.035,white,1.2);
    let beacon=null;
    if(game.id==="obituary"){
      disc(0,3.54,0,.265,.367,"#ff184a",.93);disc(0,3.907,0,.242,.063,"#ff184a",1.24);
      disc(0,3.97,0,.194,.03,"#ff7997",1);
      beacon=mount(M.box({w:.115,h:.32,d:.543,color:"#ffebc6",emissive:1.65}),0,1.1+(3.73-1.1)*rise,0);
      beacon.scale.y=rise;beacon.scale.x=width;
    }else{
      // A backlit enamel medallion carries this machine's high-paying symbol.
      const badge=M.panel({w:.70,h:.70,tilesX:1,tilesY:1,color:"#ffffff",emissive:.74});
      const canvas=document.createElement("canvas");canvas.width=canvas.height=192;
      badge.imageSurface={canvas,version:0,rect:[-.35,-.35,.70,.70],smooth:true};
      art.badge(badge.imageSurface,game.index);
      mount(badge,0,1.1+2.62*rise,.12);
      box(0,3.72,.035,.38,.52,.12,blue,1.2);
      for(const sign of [-1,1]){
        const bars=2+game.index%4;
        for(let j=0;j<bars;j++){
          const h=.12+.30*(game.index%2?(j+1)/bars:1-j/bars);
          box(sign*(.25+j*.085),3.44+h*.5,0,.062,h,.16,base,.8);
          box(sign*(.25+j*.085),3.45+h,.015,.063,.029,.17,blue,1.42);
        }
      }
    }
    for(const s of [-1,1])for(let i=0;i<3;i++){
      const a=.45*(i-1);beam(.35*s,3.72+.36*a,0,.56*s,3.72+.57*a,0,.024,blue,1.5);
    }
    const frame=mount(M.merge(...parts));parts.length=0;
    // Widen the deck and stretch the tower above it, keeping the controls at hand height.
    frame.scale.x=face.scale.x=width;
    const verts=frame.geometry.verts;
    for(let i=1;i<verts.length;i+=3)if(verts[i]>1.1)verts[i]=1.1+(verts[i]-1.1)*rise;
    face.scale.y=rise;face.position.y=1.1*(1-rise);
    disc(0,0,1.31,.352,.072,black);disc(0,.07,1.31,.319,.034,gold,1);
    disc(0,.10,1.31,.096,.4,gun);disc(0,.23,1.31,.18,.022,bronze);
    if(dark){
      disc(0,.057,1.31,.353,.027,blue,1.25);
      box(0,.46,1.31,.69,.035,.60,blue,1.25,.016);
      box(0,1.074,1.61,.64,.033,.133,blue,1.25,.015);
    }
    box(0,.48,1.31,.685,.085,.59,gold,.78,.04);
    box(0,.56,1.31,.69,.14,.605,black,.56,.063);
    box(0,.83,1.612,.678,.57,.104,bronze,.69,.043);
    box(0,.85,1.61,.653,.54,.132,black,.49,.053);
    for(let i=-2;i<=2;i++)box(i*.119,.88,1.543,.109,.397,.067,base,.49,.029);
    const node=mount(M.merge(...parts),0,0,seatZ-1.31),seat={...point(0,seatZ),floor,top:.63,yaw:yaw+Math.PI,node,label:game.title,slot:game};
    // A regular pulls the stool forward. Leave behind its fully extended
    // back even if the player walked into the gap before taking the seat.
    seat.walkAt=point(0,seatZ+1.2);
    return {root,face,frame,seat,beacon,display,place,game};
  };
  const artwork=()=>{
    const badges=[],art={ready:false};
    art.badge=(surface,index)=>{
      if(!art.ready){badges.push({surface,index});return;}
      tile(surface.canvas.getContext("2d"),art,index,true,0,0,192,2);
      surface.version++;
    };
    const sheets=["news","icons","cast","tokens","north"];
    let pending=sheets.length;
    const loaded=()=>{
      if(--pending)return;
      art.ready=true;
      for(const {surface,index} of badges)art.badge(surface,index);
      badges.length=0;
    };
    for(const k of sheets){
      const img=art[k]=new Image();
      img.onload=img.onerror=loaded;img.src=BL.pokerSlotArt[k];
    }
    return art;
  };
  BL.pokerSlotMachine=Object.freeze({build,artwork,places,clear,walkHeight,floor,money});
})();
