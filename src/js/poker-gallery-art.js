// Lounge furnishings and the measurement lights in the ice galleries.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,pi=Math.PI,tau=2*pi;
  const ink="#081c30";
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

  const brass="#d79e54",oak="#532634";
  const bead=(x,y,z,r,color)=>M.moved(M.lathe({segments:8,profile:[[0,-r],[r,0],[0,r]],color,emissive:.94}),x,y,z);
  // Sweep the upholstery around the same centre as the seated hips.
  // A sofa has six curved cushions. A chair wraps the same padded
  // back around a single round seat, dropping to arm height at each end.
  const radius=5.25,spacing=.275;
  const upholstery=(sofa,lite)=>{
    const g=M.geometry(),R=sofa?radius:0,n=sofa?6:1,half=sofa?3*spacing:1.99;
    const shell="#4a2037",walnut="#30202a",welt="#fbc5a5",cloth="#bd4b60",plum="#82354f";
    const parts=[g],point=(r,y,a)=>[r*Math.cos(a)-R,y,r*Math.sin(a)];
    const sweep=(start,end,count,profile)=>{
      let last;
      for(let i=0;i<=count;i++){
        const t=i/count,a=start+(end-start)*t,section=profile(t);
        const row=section.map(([r,y])=>M.pushVert(g,...point(r,y,a)));
        if(!i || i===count)M.face(g,i?row:row.slice().reverse(),BL.math.hexToRgb(section[0][2]),{emissive:.52});
        if(last)for(let k=0;k<row.length;k++){
          const j=(k+1)%row.length;
          const color=section[k][2];
          M.face(g,[last[k],last[j],row[j],row[k]],BL.math.hexToRgb(color),{emissive:color===welt?.96:.78});
        }
        last=row;
      }
    };
    const steps=lite?4:8,panels=sofa?18:9;
    const base=sofa?R-.56:.001;
    sweep(sofa?-half-.035:-pi,sofa?half+.035:pi,panels*2,()=>[
      [base+.08,.018,walnut],[R+.74,.018,walnut],[R+.74,.12,plum],[R+.84,.19,shell],
      [R+.84,.32,plum],[base,.32,plum],[base,.21,shell],[base+.08,.13,walnut]]);
    const back=sofa?R+.33:.57,outer=R+.89;
    const height=a=>1.34-(sofa?.13:.55)*Math.pow(Math.abs(a/half),4);
    sweep(-half,half,panels*3,t=>{
      const h=height((2*t-1)*half);
      return [[back,.22,shell],[outer-.04,.2,shell],[outer+.04,h-.14,plum],
        [outer,h-.05,cloth],[outer-.09,h,plum],[back+.09,h-.03,plum]];
    });
    // Rounded vertical channels have a raised welt along the crown.
    for(let i=0;i<panels;i++){
      const a=-half+2*half*i/panels,b=a+2*half/panels;
      sweep(a,b,steps,t=>{
        const puff=Math.sin(pi*t)**.54,h=height(a+t*(b-a))+.045*puff,r=back-.084*puff;
        return [[r,.36,plum],[back+.24,.34,plum],[back+.32,h-.055,cloth],
          [back+.22,h,"#cc6170"],[back+.12,h-.024,welt],[back+.103,h-.063,cloth],
          [r+.027,h-.15,puff<.4?plum:cloth],[r-.017,.64,plum]];
      });
    }
    if(sofa){
      for(let i=0;i<n;i++){
        const a=(i-3)*spacing;
        sweep(a+.002,a+spacing-.002,steps,t=>{
          const puff=.054*Math.sin(pi*t)**.48;
          return [[R-.49,.26,plum],[R+.39,.26,plum],[R+.38,.43+puff,cloth],
            [R-.37,.44+puff,cloth],[R-.51,.406+puff,welt],[R-.54,.38+puff,cloth],[R-.55,.323,plum]];
        });
      }
      for(const side of [-1,1]){
        const a=side*(half+.001);
        sweep(a-.033,a+.033,steps,t=>{
          const h=.75+.086*Math.sin(t*pi)**.5;
          return [[R-.5,.2,shell],[R+.8,.2,plum],[R+.79,h,cloth],[R-.42,h,welt],
            [R-.51,h-.04,cloth],[R-.54,h-.15,plum]];
        });
      }
    }else{
      parts.push(M.lathe({segments:lite?18:36,profile:[[0,.04],[.64,.04],[.75,.18],[.76,.28],
        [.72,.34],[.64,.34],[.68,.4],[.66,.445],[.59,.482],[.32,.494],[0,.494]],
        color:y=>y<.14?walnut:y<.33?shell:y<.36?welt:cloth,emissive:.65}));
    }
    return pack(M.merge(...parts));
  };
  const tray=()=>{
    const p=[M.lathe({segments:32,profile:[[0,.01],[.62,.01],[.65,.068],[.45,.14],[.4,.29],
      [.79,.35],[.84,.39],[.84,.43],[.78,.45],[0,.45]],color:h=>h<.32?oak:h<.42?"#9d7563":"#233448",emissive:.56}),
      M.moved(M.torus(.32,.017,brass,.8,24,5),0,.467,0)];
    for(const k of [-1,1]){
      const x=.157*k;
      p.push(M.moved(M.lathe({segments:10,profile:[[0,.39],[.09,.392],[.017,.417],[.016,.555],[.112,.68],[0,.68]],
        color:h=>h<.65?brass:k>0?"#f27147":"#3ecfbb",emissive:.76}),x,.056,.119*k),
        bead(x+.088,.765,.119*k,.05,k>0?"#ffcf65":"#ff6375"));
    }
    return pack(M.merge(...p));
  };
  // The Quantum Lattice has 19 sockets. Three open bays expose the ceiling
  // through the frame. Integer corner coordinates share each rail and joint.
  const latticeSteps=function* (add,lite,slice){
    const ice=[],frame=[],wiring=[],wave=[[],[],[]],cells=[],joints=new Map(),edges=new Set();
    const silver="#bbd6e7",contact="#78afce",wire="#b3e5f4",radius=1.12,dz=radius*Math.sqrt(3)/2;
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
      // An illuminated seam follows the bevel. Crystal feeds meet on a
      // common plane below the lenses, insulated by the small ceramic hubs.
      if(!lite)wiring.push(cut(x,z,[[.845,floor+.003],[.856,floor-.009],[.882,floor+.017]],"#b4edff",.84));
      frame.push(cut(x,z,[[0,-2.142],[.151,-2.142],[.185,-2.11],[.079,-2.055],[.079,floor+.04],[0,floor+.04]],contact));
      wiring.push(cut(x,z,[[0,-2.215],[.092,-2.196],[.126,-2.151],[.126,-2.139]],"#f1ffff",1,lite?6:12));
      wave[band].push(cut(x,z,[[.18,-2.148],[.244,-2.148],[.251,-2.12],[.18,-2.12]],"#8affff",1),
        cut(x,z,[[.78,floor-.014],[.841,floor-.014],[.865,floor+.004]],"#a8ffff",1));
    }
    const glass=BL.pokerIce.frosted(BL.pokerIce.material(M.merge(...ice),lite));
    if(glass.frostSkin)glass.frostSkin=1.03;
    const lenses=pack(glass);
    yield* BL.buildTasks.pause(slice);
    for(const {x,z} of joints.values()){
      frame.push(cut(x,z,[[0,-1.37],[.103,-1.37],[.134,-1.33],[.134,-1.065],[.082,-1.03],[0,-1.03]],contact));
      if(!lite)frame.push(cut(x,z,[[0,-1.379],[.052,-1.379],[.052,-1.366]],ink));
    }
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const x=3.5*radius*sx,z=3*dz*sz;
      frame.push(cut(x,z,[[.128,-1.14],[.128,-.25],[.225,-.215],[.268,-.146],[.268,.012],[0,.012]],silver,.25,lite?8:16),
        cut(x,z,[[.126,-1.126],[.182,-1.09],[.182,-.951],[.117,-.917]],contact),
        cut(x,z,[[.126,-.36],[.153,-.36],[.153,-.23],[.126,-.23]],contact));
    }
    // Each diagonal is laid once. A measurement sends light out from
    // the centre across these same contacts without moving the fixture.
    for(const a of cells)for(const b of cells){
      if(b.q!==a.q+1 || b.r!==a.r && b.r!==a.r-1)continue;
      wiring.push(beam([a.x,-2.087,a.z],[b.x,-2.087,b.z],.039,wire,.69));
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
      let map=null;
      const draw=()=>{
        map=document.createElement("canvas");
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
        return map;
      };
      glow=M.panel({w:10.24,h:10.24,tilesX:1,tilesY:1,color:"#ffffff",emissive:1});
      glow.castShadow=false;
      glow.imageSurface={rect:[-5.12,-5.12,10.24,10.24],fallback:()=>map || draw(),blend:"add",soft:true,cutout:true,bright:.18};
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

  BL.pokerGalleryArt=Object.freeze({panel,radius,spacing,upholstery,tray,latticeSteps});
})();
