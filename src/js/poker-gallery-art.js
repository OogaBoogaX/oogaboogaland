// The two public galleries. All relief lives on the suite walls, overhead
// or flush with the paving. The whole route from the cars stays walkable.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene,pi=Math.PI,tau=2*pi;
  const ink="#081c30",night="#102539",bronze="#855039",gold="#df9b4d",cream="#ffe2a2",opal="#96fff3";
  const pack=(g,metal=0)=>{
    g.castShadow=false;
    if(metal)g.tintedMetal=metal;
    return BL.pokerMarble.staticMesh(g);
  };
  const box=(x,y,z,w,h,d,color,emissive=.46)=>M.box({offset:{x,y,z},w,h,d,color,emissive});
  const beam=(a,b,w,c,e=.57)=>M.beam(...a,...b,w,c,e);
  // Artwork is laid out in metres in the local XY plane. Each facet is
  // convex and faces the visitor, including the reflected sections.
  const panel=()=>{
    const g=M.geometry();
    const pane=(z,c,e,...points)=>{
      const [a,b,d]=points;
      if((b[0]-a[0])*(d[1]-a[1])<(d[0]-a[0])*(b[1]-a[1]))points.reverse();
      M.face(g,points.map(p=>M.pushVert(g,p[0],p[1],z)),BL.math.hexToRgb(c),{emissive:e});
    };
    const stroke=(a,b,w,z,c,e=.83)=>{
      const dx=b[0]-a[0],dy=b[1]-a[1],k=w/(2*Math.hypot(dx,dy)),x=-dy*k,y=dx*k;
      pane(z,c,e,[a[0]+x,a[1]+y],[a[0]-x,a[1]-y],[b[0]-x,b[1]-y],[b[0]+x,b[1]+y]);
    };
    const radial=(x,y,r,h,a)=>[x+r*Math.cos(a),y+h*Math.sin(a)];
    const ring=(x,y,r,w,z,c,e,n=48)=>{
      const p=(i,d)=>radial(x,y,d,d,i*tau/n);
      for(let i=0;i<n;i++){
        if(w>=r)pane(z,c,e,[x,y],p(i,r),p(i+1,r));
        else pane(z,c,e,p(i,r),p(i+1,r),p(i+1,r-w),p(i,r-w));
      }
    };
    const gem=(x,y,w,h,z,c,e=.92)=>pane(z,c,e,[x-w,y],[x,y+h],[x+w,y],[x,y-h]);
    return {g,pane,stroke,radial,ring,gem};
  };

  // High relief is confined to the jambs. The lights are ribbed opal
  // tubes set inside double bronze collars, all above shoulder level.
  const brass="#d79e54",oak="#532634";
  const bead=(x,y,z,r,color)=>M.moved(M.lathe({segments:8,profile:[[0,-r],[r,0],[0,r]],color,emissive:.94}),x,y,z);
  // Buttoned backs, gold piping and round cocktail trays stay within the
  // shared seats' walk boxes, with nothing on a sitter's hip or eye line.
  const upholstery=()=>{
    const p=[box(.469,.89,0,.169,.19,3.68,oak),box(.47,1,0,.18,.042,3.71,brass)];
    for(let j=-7;j<=7;j++){
      const z=j*.233;
      p.push(box(.35,.73,z,.16,.5,.227,j%2?"#802b48":"#a43950"),
        bead(.255,.781,z,.032,brass),bead(.564,.89,z,.03,brass));
    }
    for(const k of [-1,1])p.push(box(.16,.612,1.86*k,.66,.059,.135,brass),bead(.49,.996,1.87*k,.093,"#fff1c6"));
    return pack(M.merge(...p));
  };
  const tray=()=>{
    const p=[M.moved(M.torus(.32,.017,brass,.8,24,5),0,.411,0)];
    for(const k of [-1,1]){
      const x=.157*k;
      p.push(M.moved(M.lathe({segments:10,profile:[[0,.39],[.09,.392],[.017,.417],[.016,.555],[.112,.68],[0,.68]],
        color:h=>h<.65?brass:k>0?"#f27147":"#3ecfbb",emissive:.76}),x,0,.119*k),
        bead(x+.088,.709,.119*k,.05,k>0?"#ffcf65":"#ff6375"));
    }
    return pack(M.merge(...p));
  };
  // Keep the lit tubes separate from the frozen uprights and collars.
  const surround=(lite)=>{
    const parts=[],lamps=[];
    for(const [h,w,d,c,e] of [[.24,.47,.24,night,.6],[.48,.082,.28,gold,.69],[.55,.054,.24,cream,.87],
      [9.94,.088,.23,gold,.78],[10.05,.14,.29,bronze,.62]])
      parts.push(box(0,h,0,17.65,w,d,c,e));
    for(const s of [-1,1]){
      const x=s*8.51;
      parts.push(box(x,5.16,.012,.56,9.78,.28,night),box(x,5.22,.15,.33,9.47,.036,bronze));
      for(const k of [-1,1])parts.push(box(x+k*.18,5.08,.16,.043,9.52,.038,cream,.84));
      for(const h of [.27,.71,2.42,4.74,9.64,10.07])
        parts.push(box(x,h,.055,.71,.117,.32,gold,.71));
      for(const k of [-1,0,1]){
        const tx=x+.12*k;
        lamps.push(box(tx,3.56,.186,.092,1.94-.37*Math.abs(k),.075,k?gold:cream,.96));
        if(!lite)for(const h of [2.24,4.91])
          parts.push(beam([tx,h,.18],[x,h+(h>4?.65:-.65),.18],.039,gold));
      }
    }
    const frame=M.merge(...parts);
    frame.castShadow=false;
    const copper=pack(M.merge(frame),.52);
    return [BL.pokerIce.framework(frame,lite),pack(M.merge(...lamps),.27),copper];
  };

  // A suspended kinetic sculpture. Each rib is hinged to the preceding
  // rib so adjacent stained-glass sails share their entire moving edge.
  const rayKit=lite=>{
    const hull=[],sails=[],length=1.06;
    const shell=(x,y,z,rx,ry,rz,c,e)=>{
      const g=M.lathe({segments:lite?8:14,profile:[[0,-1],[.68,-.73],[1,0],[.68,.73],[0,1]],color:c,emissive:e});
      for(let i=0;i<g.verts.length;i+=3){
        g.verts[i]*=rx;g.verts[i+1]*=ry;g.verts[i+2]*=rz;
      }
      hull.push(M.moved(g,x,y,z));
    };
    shell(0,0,0,1,.45,2.18,bronze,.59);
    shell(0,-.17,-.29,.88,.4,1.74,cream,.84);
    for(const k of [-1,1]){
      const lip=[[k*.84,0,-1.14],[k*.99,.04,-1.99],[k*.74,-.04,-2.56],[k*.52,-.23,-2.69]];
      for(let j=1;j<lip.length;j++)hull.push(beam(lip[j-1],lip[j],.34-.057*j,gold));
      shell(k*.65,-.13,-1.67,.26,.25,.28,night,.57);
      shell(k*.68,-.15,-1.87,.147,.13,.13,opal,1);
      for(let i=0;i<6;i++){
        const z=-1.08+i*.34;
        hull.push(beam([k*.16,-.55,z],[k*.84,-.25,z+.29],.089,gold,.7));
      }
      const wing=[];
      const sections=[[-1.61,1.74],[-1.37,1.02],[-.98,.55],[-.41,.37],[.46,.57]];
      for(let i=0;i<4;i++){
        const g=M.geometry(),rib=[g];
        const pt=(j,t)=>{
          const [a,b]=sections[i+j];
          return [j*k*length,.19*(4-i-j)*t*(1-t),a+(b-a)*t];
        };
        const glass=(a,b,c,col)=>{
          const ix=[a,b,c].map(p=>M.pushVert(g,...p)),rgb=BL.math.hexToRgb(col);
          M.face(g,ix,rgb,{emissive:.84});M.face(g,ix.slice().reverse(),rgb,{emissive:.84});
        };
        for(let j=0;j<6;j++){
          const a=pt(0,j/6),b=pt(1,j/6),c=pt(1,(j+1)/6),d=pt(0,(j+1)/6);
          glass(a,b,c,["#ffe6a5","#34cece","#159295","#307993","#125069","#e9a555"][j]);
          glass(a,c,d,["#ffa243","#8ffdf0","#29bba8","#195577","#287e87","#fcce75"][j]);
          rib.push(beam(a,b,j?.045:.103,gold,.74),beam(a,d,.064,bronze,.78));
          if(!lite && (i+j)%2===0)rib.push(beam(a,c,.022,cream,.95));
        }
        rib.push(beam(pt(0,1),pt(1,1),.078,gold,.82));
        wing.push(pack(M.merge(...rib)));
      }
      sails.push(wing);
    }
    const tail=t=>[.39*Math.sin(5*t),.73*t*t,1.62+t*4.21];
    for(let j=0;j<15;j++)hull.push(beam(tail(j/15),tail((j+1)/15),.172-j*.009,j%3?gold:opal,.8));
    return {body:pack(M.merge(...hull),.23),sails,length};
  };
  const mobiles=(add,kit,cx,levels,clearance)=>{
    const joints=[];
    for(const y of levels)for(const k of [-1,1]){
      const h=k<0?6.3:5.34,x=cx+k*13.7,z=k<0?-21.2:-19.65,phase=k+(y===levels[0]?0:pi);
      const tether=M.merge(beam([0,.19,0],[0,clearance-h,0],.049,gold),
        M.lathe({segments:12,profile:[[.05,0],[.38,.29],[.25,.51],[.13,.58],[.13,.81],[0,.81]],color:gold,emissive:.68}));
      add(pack(tether),x,y+h,z);
      const body=add(kit.body,x,y+h,z,k*.71);
      body.rotation.x=-.21;
      for(let i=0;i<2;i++){
        let parent=body;
        for(let j=0;j<4;j++){
          const side=i?1:-1;
          const hinge=S.createNode({geometry:kit.sails[i][j],position:{x:side*(j?kit.length:.61),y:0,z:0}});
          S.addChild(parent,hinge);parent=hinge;
          joints.push({hinge,side,j,phase:phase-j*.82});
        }
      }
    }
    const update=(time,calm)=>{
      const t=calm?0:time*.76;
      for(let i=0;i<joints.length;i++){
        const {hinge,side,j,phase}=joints[i];
        hinge.rotation.z=side*((j?.074:-.12)+(.184-j*.016)*Math.sin(t+phase));
      }
    };
    return {update,joints};
  };

  const gate=lite=>{
    const {g,ring,stroke,gem}=panel(),parts=[g];
    for(const k of [-1,1]){
      for(const [x,w,h,z,c] of [[1.52,.61,4.47,0,bronze],[1.55,.47,4.36,.014,night],[1.55,.3,4.14,.028,gold]]){
        parts.push(box(k*x,h/2,z,w,h,.1,c));
      }
      for(const u of [-1,0,1])parts.push(box(k*1.55+u*.112,2.19,.065,.063,3.54,.061,u?bronze:cream,.83));
      for(const y of [.2,.53,3.74,4.03])parts.push(box(k*1.55,y,.056,.66,.127,.17,gold,.72));
      for(let j=0;j<4;j++){
        const a=[k*(1.86+j*.14),3.96-j*.12],b=[k*(1.86+j*.14),1.11+j*.31];
        stroke(a,b,.062,.087,j%2?bronze:gold);
        gem(...b,.08,.16,.1,cream);
      }
    }
    parts.push(box(0,3.711,.04,2.48,.88,.11,night));
    for(const s of [-1,1])for(let j=0;j<3;j++)
      parts.push(box(s*.85,3.53+j*.18,.11,.63-j*.1,.06,.042,j===1?cream:gold,.74));
    ring(0,3.71,.425,.042,.117,gold,.77,lite?16:36);
    return pack(M.merge(...parts),.26);
  };
  const doorLeaf=()=>{
    const {g,ring,stroke,gem}=panel();
    for(const [h,w,c] of [[1.36,.453,gold],[1.28,.38,bronze]]){
      for(const s of [-1,1]){
        stroke([s*w,-h],[s*w,h],.046,0,c);
        stroke([-w,s*h],[w,s*h],.046,0,c);
      }
    }
    for(const [r,w,h,c] of [[.363,.363,.008,night],[.327,.067,.016,gold],[.216,.216,.021,"#146578"]])
      ring(0,.51,r,w,h,c,.68,20);
    gem(0,.51,.072,.19,.028,cream);
    gem(0,.51,.165,.06,.03,cream);
    for(let i=-2;i<=2;i++)stroke([0,-1.14],[i*.15,.04-.04*i*i],.034,.008,gold);
    return pack(g);
  };

  // The Quantum Lattice has 19 sockets. Three open bays expose the ceiling
  // through the frame. Integer corner coordinates share each rail and joint.
  const latticeSteps=function* (add,lite,slice){
    const ice=[],frame=[],wiring=[],wave=[[],[],[]],cells=[],joints=new Map(),edges=new Set();
    const silver="#bbd6e7",brass="#ffc673",copper="#e49756",radius=1.12,dz=radius*Math.sqrt(3)/2;
    const cut=(x,z,profile,color,e=.24,segments=6)=>M.moved(M.lathe({segments,profile,color,emissive:e}),x,0,z);
    const corner=(u,v)=>{
      const key=u+32*v;
      let p=joints.get(key);
      if(!p){
        p={x:u*radius/2,z:v*dz,key};
        joints.set(key,p);
      }
      return p;
    };
    const around=[[2,0],[1,1],[-1,1],[-2,0],[-1,-1],[1,-1]];
    for(let q=-2;q<=2;q++)for(let r=-2;r<=2;r++){
      const band=Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r));
      if(band>2)continue;
      const u=3*q,v=2*r+q,x=u*radius/2,z=v*dz;
      const rim=around.map(([a,b])=>corner(u+a,v+b));
      for(let k=0;k<6;k++){
        const a=rim[k],b=rim[(k+1)%6],key=Math.min(a.key,b.key)*512+Math.max(a.key,b.key);
        if(edges.has(key))continue;
        edges.add(key);
        frame.push(beam([a.x,-1.21,a.z],[b.x,-1.21,b.z],.154,silver,.27));
        if(!lite)frame.push(beam([a.x,-1.11,a.z],[b.x,-1.11,b.z],.078,ink,.19));
      }
      if(!q && r===2 || Math.abs(q)===2 && !v)continue;
      cells.push({x,z,q,r,band});
      // Every lens is seated in the frame at the same height. Different
      // depths leave the facets visible in silhouette from the seats.
      const floor=-2.03+.135*band+.051*((v+8)%3);
      const blue=band===0?"#a8e3ff":(q+r)%2?"#438ac4":"#74c7ee";
      ice.push(cut(x,z,[[0,floor],[.845,floor],[.97,floor+.08],[1.025,floor+.23],
        [1.025,-1.23],[.94,-1.14],[0,-1.14]],t=>t<.16?blue:t<.32?"#b0e5ff":t<.49?"#75c6ef":"#28679c",.5));
      // An illuminated seam follows the bevel. Copper feeds meet on a
      // common plane below the lenses, insulated by the small ceramic hubs.
      if(!lite)wiring.push(cut(x,z,[[.845,floor+.003],[.856,floor-.009],[.882,floor+.017]],"#b4edff",.84));
      frame.push(cut(x,z,[[0,-2.142],[.151,-2.142],[.185,-2.11],[.079,-2.055],[.079,floor+.04],[0,floor+.04]],brass));
      wiring.push(cut(x,z,[[0,-2.215],[.092,-2.196],[.126,-2.151],[.126,-2.139]],"#f1ffff",1,lite?6:12));
      wave[band].push(cut(x,z,[[.18,-2.148],[.244,-2.148],[.251,-2.12],[.18,-2.12]],"#8affff",1),
        cut(x,z,[[.78,floor-.014],[.841,floor-.014],[.865,floor+.004]],"#a8ffff",1));
    }
    const glass=BL.pokerIce.frosted(BL.pokerIce.material(M.merge(...ice),lite));
    if(glass.frostSkin)glass.frostSkin=1.03;
    const lenses=pack(glass);
    yield* BL.buildTasks.pause(slice);
    for(const {x,z} of joints.values()){
      frame.push(cut(x,z,[[0,-1.37],[.103,-1.37],[.134,-1.33],[.134,-1.065],[.082,-1.03],[0,-1.03]],brass));
      if(!lite)frame.push(cut(x,z,[[0,-1.379],[.052,-1.379],[.052,-1.366]],ink));
    }
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const x=3.5*radius*sx,z=3*dz*sz;
      frame.push(cut(x,z,[[.128,-1.14],[.128,-.25],[.225,-.215],[.268,-.146],[.268,.012],[0,.012]],silver,.25,lite?8:16),
        cut(x,z,[[.126,-1.126],[.182,-1.09],[.182,-.951],[.117,-.917]],brass),
        cut(x,z,[[.126,-.36],[.153,-.36],[.153,-.23],[.126,-.23]],brass));
    }
    // Each diagonal is laid once. A measurement sends light out from
    // the centre across these same contacts without moving the fixture.
    for(const a of cells)for(const b of cells){
      if(b.q!==a.q+1 || b.r!==a.r && b.r!==a.r-1)continue;
      wiring.push(beam([a.x,-2.087,a.z],[b.x,-2.087,b.z],.039,copper,.69));
      wave[Math.max(a.band,b.band)].push(beam([a.x,-2.112,a.z],[b.x,-2.112,b.z],.026,"#c7ffff",1));
    }
    const alloy=M.merge(...frame);
    alloy.polishedMetal=.74;
    const parts=[pack(alloy),lenses,pack(M.merge(...wiring))];
    const bands=wave.map(group=>({mesh:pack(M.merge(...group)),nodes:[]}));
    // All sixteen pools of light share one soft projection just below the
    // contacts. No extra point lights or texture updates per measurement.
    let glow=null;
    if(!lite){
      const map=document.createElement("canvas");
      map.width=map.height=512;
      const ctx=map.getContext("2d");
      ctx.translate(256,256);ctx.scale(50,-50);
      for(const {x,z} of cells){
        const halo=ctx.createRadialGradient(x,z,0,x,z,.85);
        halo.addColorStop(0,"rgba(226,255,255,.96)");
        halo.addColorStop(.17,"rgba(111,220,255,.43)");
        halo.addColorStop(.46,"rgba(70,183,255,.14)");
        halo.addColorStop(1,"rgba(42,156,255,0)");
        ctx.fillStyle=halo;ctx.fillRect(x-.86,z-.86,1.72,1.72);
      }
      glow=M.panel({w:10.24,h:10.24,tilesX:1,tilesY:1,color:"#ffffff",emissive:1});
      glow.castShadow=false;
      glow.imageSurface={rect:[-5.12,-5.12,10.24,10.24],fallback:()=>map,blend:"add",soft:true,cutout:true,bright:.18};
    }
    yield* BL.buildTasks.pause(slice);
    const mount=(x,y,z,scale)=>{
      const place=g=>{
        const n=add(g,x,y,z,0,scale,scale);
        n.scale.y=scale;
        return n;
      };
      for(const g of parts)place(g);
      if(glow){
        const n=place(glow);
        n.position.y-=2.218*scale;n.rotation.x=pi/2;
      }
      for(const band of bands){
        const n=place(band.mesh);
        n.visible=false;
        band.nodes.push(n);
      }
    };
    let active=-1;
    const light=index=>{
      if(index===active)return;
      if(active>=0)for(const n of bands[active].nodes)n.visible=false;
      active=index;
      if(active>=0)for(const n of bands[active].nodes)n.visible=true;
    };
    return {mount,light,bands,lenses};
  };

  // Brass astronomical dials inset into the smoked panel on either
  // side of each suite. Opposing arcs trace the orbit of the moon.
  const orrery=lite=>{
    const {g,pane,ring,stroke,gem}=panel(),n=lite?20:40;
    pane(0,ink,.46,[-1,-1.51],[1,-1.51],[1,1.51],[-1,1.51]);
    for(const [r,w,c] of [[.96,.058,bronze],[.88,.024,cream],[.72,.026,gold],[.47,.019,gold],
      [.23,.23,gold],[.18,.18,cream]])ring(0,0,r,w,r<.21?.01:.006,c,.91,n);
    for(let i=0;i<24;i++){
      const a=tau*i/24;
      gem(.79*Math.cos(a),.79*Math.sin(a),.028,.028,.013,i%3?gold:cream);
    }
    for(const s of [-1,1]){
      stroke([0,1.36*s],[0,.95*s],.062,.012,gold);
      gem(0,1.28*s,.144,.21,.014,cream);
      for(const k of [-1,1])stroke([k*.12,1.39*s],[k*.91,.68*s],.024,.012,gold);
    }
    ring(.42,.58,.094,.094,.018,opal,.95,12);
    ring(-.38,-.27,.07,.07,.018,cream,.95,12);
    return pack(g);
  };

  // Each gallery decodes one atlas per page. Crop inside each quadrant
  // so filtering never draws the neighbouring panel into a frame.
  const muralSet=source=>{
    const image=new Image();
    const works=Array.from({length:4},()=>{
      const g=M.moved(M.panel({w:17.2,h:9.59,tilesX:12,tilesY:6,color:"#ffffff",emissive:.82}),0,5.235,0);
      const canvas=document.createElement("canvas");
      canvas.width=836;canvas.height=470;
      g.imageSurface={canvas,rect:[-8.6,.44,17.2,9.59],version:1,smooth:true};
      return pack(g);
    });
    image.onload=()=>{
      for(let i=0;i<works.length;i++){
        const surface=works[i].imageSurface,c=surface.canvas.getContext("2d");
        const w=image.naturalWidth/2,h=image.naturalHeight/2;
        c.drawImage(image,(i%2)*w+2,(i>>1)*h+2,w-4,h-4,0,0,836,470);
        surface.version++;
      }
    };
    image.src=source;
    return works;
  };
  const builders=M.cached(()=>muralSet(BL.pokerBuildersArt));
  const glaciers=M.cached(()=>muralSet(BL.pokerGlacierArt));
  const seal=()=>{
    const {g,ring}=panel(),coin=M.geometry();
    ring(0,0,.79,.79,.04,"#170d0b",.38);
    ring(0,0,.78,.048,.06,gold,.76);
    ring(0,0,.68,.017,.065,cream,.68);
    BL.pokerFloor.coinMark(coin,0,0,0,.54,cream);
    return pack(M.merge(g,M.moved(M.turnedX(coin,pi/2),0,0,.08)),.28);
  };
  const buildSteps=function* (add,lite,slice,cx,levels,clearance){
    const [frame,lamps,copper]=surround(lite),prints=builders(),ice=glaciers(),mark=seal(),jamb=gate(lite),dial=orrery(lite);
    yield* BL.buildTasks.pause(slice);
    for(const y of levels){
      const row=y===levels[1]?2:0;
      for(const s of [-1,1]){
        const x=cx+s*20.9;
        for(const dir of [-1,1]){
          const yaw=dir<0?pi:0;
          const art=(dir>0?prints:ice)[row+(s>0?1:0)];
          add(art,x,y,dir*12.18,yaw);
          if(dir>0)add(mark,x,y+10.94,12.42);
          add(dial,cx+s*12.17,y+3.085,dir*6.4,-s*pi/2);
          add(dir>0?copper:frame,x,y,dir*12.183,yaw);
          add(lamps,x,y,dir*12.183,yaw);
        }
        add(jamb,cx+s*12.23,y,0,-s*pi/2);
      }
      yield* BL.buildTasks.pause(slice);
    }
    const rays=mobiles(add,rayKit(lite),cx,levels,clearance);
    yield* BL.buildTasks.pause(slice);
    return {rays,leaf:doorLeaf()};
  };
  BL.pokerGalleryArt=Object.freeze({panel,upholstery,tray,latticeSteps,buildSteps});
})();
