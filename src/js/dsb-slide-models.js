// Olympus spillway. The flume, running foam and rider all use the same arc-length samples.
(() => {
  "use strict";
  const BL=window.BL,S=BL.scene,M=BL.models,{clamp,hexToRgb,lerp}=BL.math;
  const TAU=2*Math.PI;
  const blue="#165288",white="#fffae6",gold="#ffb02e",red="#eb4337",navy="#123655",aqua="#63ece8";
  const add=(parent,geometry,x=0,y=0,z=0)=>{
    const n=S.createNode({geometry,position:{x,y,z}});S.addChild(parent,n);return n;
  };
  const box=(color,x,y,z,w,h,d,emissive=0)=>M.box({color,w,h,d,offset:{x,y,z},emissive});
  const spline=(a,b,c,d,u)=>b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)));
  // Beside and a little behind the Portara, facing whoever walks out of it. Only a turn to the right
  // shows the pad, the tower and the course, never the arrival's own view south over the island.
  const PAD={x:-55.5,z:-50.5,yaw:1.1};
  // The harbour houses stand 4.3 metres apart, less than the full channel's width.
  const GAP=[-42,9.4,24.5],SQUEEZE=.68;
  const course=()=>{
    // Roll over the brink, dive down the west face and spiral over the open sea.
    const upper=[
      [-64,94,-57],[-67.7,94,-58.6],[-70.5,93.5,-59.8],[-73,91.5,-60.9],
      [-75.6,86,-62],[-79,73,-63.5],[-82.8,57,-65.2],[-86.4,43,-66.8],
      [-90,35,-68.4],[-95.4,30,-70.6],[-104.1,28,-73.7],[-115.1,29,-72.8],
      [-126.1,33,-71.8],[-137,38,-76],[-143.7,40,-85],[-144.6,38,-96],
      [-139.3,32,-106.1],[-130.3,26,-112.7],[-119.3,22,-113.7],[-109.4,22,-109.3],
      [-102.7,26,-100.3],[-102.8,24,-89.2],[-109.3,19,-79.9],[-118.8,15,-76.2],
      [-128.1,10,-77.6],[-134.5,6,-84.6],[-135,4,-93.6],[-130.3,3,-101.6],
      [-121.8,3,-105.1],[-111.3,7,-102.9],[-99.9,17,-95.8]
    ];
    // Climb back under the plunge and round the hill's shoulder. The last dive threads the gap
    // between the Harbor store and the Harbor workshop, then kicks
    // off over the quay, turned east so the ambulance comes home past the fishing boat's patch.
    const path=upper.concat([
      [-90,26,-86],[-85,31,-75],[-85,32,-63],[-88,31.3,-51],[-90,30,-39],
      [-88,28.8,-27],[-82,27.6,-16],[-73.5,26.4,-7.5],[-64,24.8,-1.5],[-55,22,3.5],
      [-47.5,17.5,9.5],[-43,13,17],GAP,[-41.8,8,30],[-40.9,7.8,34.5],[-39.2,9.6,38.2],[-37.3,13.4,41]
    ]);
    const rows=[],marks=[];
    let length=0;
    for(let i=0;i<path.length-1;i++){
      const steps=i<upper.length?8:12;
      marks.push(rows.length);
      const a=path[Math.max(0,i-1)],b=path[i],c=path[i+1],d=path[Math.min(i+2,path.length-1)];
      for(let k=0;k<steps+(i===path.length-2?1:0);k++){
        const [x,y,z]=b.map((v,j)=>spline(a[j],v,c[j],d[j],k/steps)),p=rows.at(-1);
        if(p)length+=Math.hypot(x-p.x,y-p.y,z-p.z);
        rows.push({x,y,z,s:length});
      }
    }
    const gap=rows[marks[path.indexOf(GAP)]].s;
    for(let i=0;i<rows.length;i++){
      const a=rows[Math.max(0,i-1)],b=rows[Math.min(rows.length-1,i+1)],p=rows[i];
      const near=clamp((13-Math.abs(p.s-gap))/7,0,1);
      p.width=lerp(1,SQUEEZE,near*near*(3-2*near));
      const yaw=Math.atan2(b.x-a.x,b.z-a.z);
      // Unwrap both laps before interpolation so crossing south never spins the rider.
      p.yaw=yaw+(i?Math.round((a.yaw-yaw)/TAU)*TAU:0);
      p.pitch=-Math.atan2(b.y-a.y,Math.hypot(b.x-a.x,b.z-a.z));
    }
    const sample=(s,out)=>{
      let lo=0,hi=rows.length-1;
      while(hi-lo>1){const mid=(lo+hi)>>1;if(rows[mid].s<s)lo=mid;else hi=mid;}
      const a=rows[lo],b=rows[hi],u=(s-a.s)/(b.s-a.s);
      out.x=lerp(a.x,b.x,u);out.y=lerp(a.y,b.y,u);out.z=lerp(a.z,b.z,u);
      out.yaw=lerp(a.yaw,b.yaw,u);out.pitch=lerp(a.pitch,b.pitch,u);out.width=lerp(a.width,b.width,u);
    };
    return {rows,marks,length,sample,start:rows[0],end:rows.at(-1)};
  };

  // Continuous U section, glazed blue outside, a pair of luminous lane stripes and a rolled rim.
  const channel=track=>{
    const g=M.geometry();
    const profile=[[-1.56,0],[1.56,0],[1.86,.13],[2.1,.52],[2.22,1.02],[2.21,1.15],[2.36,1.22],[2.52,1.14],[2.5,.78],[2.4,.47],[2.17,0],[1.65,-.38],[-1.65,-.38],[-2.17,0],[-2.4,.47],[-2.5,.78],[-2.52,1.14],[-2.36,1.22],[-2.21,1.15],[-2.22,1.02],[-2.1,.52],[-1.86,.13]];
    const colors=["#4ab8c2",aqua,white,blue,gold,gold,gold,white,blue,blue,white,navy,white,blue,blue,white,gold,gold,gold,blue,white,aqua].map(hexToRgb);
    const n=profile.length;
    for(let i=0;i<track.rows.length;i++){
      const p=track.rows[i],c=Math.cos(p.yaw),s=Math.sin(p.yaw),base=i*n;
      for(const [x,y] of profile){
        const z=y*Math.sin(p.pitch);
        M.pushVert(g,p.x+x*p.width*c+z*s,p.y+y*Math.cos(p.pitch),p.z-x*p.width*s+z*c);
      }
      if(!i)continue;
      // Fixed spacing gives the rider a speed reference on the long drop.
      const marker=Math.floor(p.s/12)!==Math.floor(track.rows[i-1].s/12);
      for(let j=0;j<n;j++){
        const a=base+j,b=base+(j+1)%n;
        const stripe=j===4||j===18,band=marker&&((j>=7&&j<=15)||j===3||j===19);
        M.face(g,[a-n,a,b,b-n],band?colors[5]:colors[j],{emissive:stripe?.75:j===1||j===21?.32:.04});
        if(!j)g.faces.at(-1).water="aegean";
      }
    }
    const last=(track.rows.length-1)*n;
    for(const face of [[0,12,11,1],[1,11,10,2],[2,10,9,3],[3,9,8,4],[4,8,7,5],[5,7,6]]){
      M.face(g,face.map(j=>last+j),colors[7]);
      if(face[0])M.face(g,face.map(j=>last+(n+1-j)%n).reverse(),colors[7]);
    }
    return g;
  };
  // Water from the header tank rolls over the brink into the channel.
  const spill=sheet=>{
    const g=M.geometry();
    for(let i=0;i<=12;i++){
      const u=i/12,v=1.6*Math.sin(u*1.55)-.14;
      for(let j=0;j<=8;j++){
        const w=(j-4)*.28,d=v+.04*Math.sin(j*3.4+u*4);
        const a=M.pushVert(g,sheet.x+sheet.dx*d+sheet.nx*w,sheet.top+.035-2.1*u*u,sheet.z+sheet.dz*d+sheet.nz*w);
        if(i&&j){
          M.face(g,[a-10,a-9,a,a-1],[69,173,188]);
          M.face(g,[a-1,a,a-9,a-10],[69,173,188]);
        }
      }
    }
    for(const f of g.faces)f.water="aegean";
    g.castShadow=false;return g;
  };
  // Twin copper risers lift water out of the rock to the tank, with a cascade at the top.
  const tower=(start,ground)=>{
    const h=start.y-ground+1,parts=[],copper="#b46436";
    for(const side of [-1,1]){
      const x=side*2.25;
      parts.push(box(white,x,-h/2,0,1.06,h,1.12),
        M.moved(M.lathe({profile:[[.43,-h],[.43,1.85]],color:copper}),x,0,-.82),
        box(blue,x,1.08,-.5,1.02,2.95,1.3),box(gold,x,2.65,-.5,1.25,.26,1.5),
        M.beam(x,-9,0,x,-.66,5,.56,blue));
      for(let y=-1;y>-h+2;y-=10){
        parts.push(box(blue,x,y,0,1.34,.72,1.42),box(gold,x,y-.44,0,1.29,.16,1.39),
          box(copper,x,y,-.82,1.07,.22,1.04));
        if(y-10>-h)parts.push(M.beam(x,y,0,-x,y-10,0,.26,blue));
      }
    }
    parts.push(box(navy,0,-.69,2,5.34,.58,6.5),box(white,0,1.77,-.7,4.2,1.18,1.16),
      box(blue,0,2.41,-.7,4.36,.26,1.35),box(aqua,0,1.7,-.09,2.4,.19,.14,.65));
    return M.moved(M.turnedY(M.merge(...parts),start.yaw),start.x,start.y,start.z);
  };
  const trestles=(track,land,footings)=>{
    const {marks,rows}=track,parts=[];
    // Place the piers clear of the inner spiral, the underpass, the stream and the dogs' trails.
    const supports=[7,9,12,14,16,18,19,21,23,25,27,29,31,33,35,37,39,41,44].map(i=>marks[i]);
    for(const i of supports){
      const p=rows[i],base=land.heightAt(p.x,p.z)-.75,y=p.y-.52-Math.abs(Math.tan(p.pitch))*.82;
      parts.push(box(white,p.x,(base+y)/2,p.z,.75,y-base,.75),box(blue,p.x,y-.45,p.z,1,.38,1),
        box(gold,p.x,y-.68,p.z,.9,.12,.9),box(navy,p.x,y,p.z,1.25,.3,1.25));
      if(base>0)add(footings,box(white,p.x,base+2,p.z,.75,4,.75));
      // Seat each brace in the rolled underside, including on the steep launch lip.
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw),back=-.14*Math.sin(p.pitch);
      for(const side of [-1,1])parts.push(M.beam(p.x,y-2.2,p.z,p.x+side*1.95*p.width*c+back*s,p.y-.14*Math.cos(p.pitch),p.z-side*1.95*p.width*s+back*c,.32,blue));
    }
    // Rake struts from the foot of the last pier to a crossbeam under the belly of the kick.
    const p=rows[supports.at(-1)],q=rows[marks.at(-1)],c=1.3*Math.cos(q.yaw),s=1.3*Math.sin(q.yaw),y=q.y-1;
    for(const side of [-1,1])parts.push(M.beam(p.x,p.y-3,p.z,q.x+side*c,y,q.z-side*s,.32,blue));
    parts.push(M.beam(q.x-1.2*c,y+.1,q.z+1.2*s,q.x+1.2*c,y+.1,q.z-1.2*s,.42,navy));
    return M.merge(...parts);
  };
  const launch=M.cached(()=>{
    // Faceted planing hull, raised prow, twin outboards and an open aft stretcher.
    const hull=M.geometry(),parts=[hull],rings=[[-3.6,1.42],[-2.2,1.56],[1.8,1.5],[3.1,1],[4,.16]];
    for(let i=0;i<rings.length;i++){
      const [z,w]=rings[i],rise=Math.max(0,z-1.8)*.16;
      for(const [x,y] of [[-1,.86],[1,.86],[1,.64],[.97,.34],[.86,.04],[.56,-.48],[-.56,-.48],[-.86,.04],[-.97,.34],[-1,.64]])M.pushVert(hull,w*x,y+rise,z);
      if(!i)continue;
      for(let j=0;j<10;j++){
        const a=i*10+j,b=i*10+(j+1)%10;
        M.face(hull,[a-10,a,b,b-10],hexToRgb([white,navy,red,white,blue,navy,blue,white,red,navy][j]));
      }
    }
    M.face(hull,[0,1,2,3,4,5,6,7,8,9],hexToRgb(navy));
    M.face(hull,[49,48,47,46,45,44,43,42,41,40],hexToRgb(white));
    parts.push(box(white,0,1.32,.95,2.52,1,2.38),box("#25607c",0,2.05,.95,2.38,.96,2.17),
      box(white,0,2.61,.95,2.82,.22,2.62),box(navy,0,2.78,.9,2.56,.14,.71),
      box(navy,1,3,.3,.055,1.08,.055),box(red,0,1.36,2.16,.82,.22,.06),box(red,0,1.36,2.16,.22,.82,.06));
    for(const side of [-1,1]){
      parts.push(box(navy,side*.91,.4,-3.78,.56,1.14,.6),box(red,side*.91,.82,-3.78,.57,.21,.61),
        box(white,side*1.22,2,.94,.08,1.17,.16),box(red,side*1.27,1.34,.91,.08,.25,.92,.3),
        box(red,side*1.27,1.34,.91,.08,.83,.25,.3));
      if(side<0)parts.push(box(white,side*1.46,1.25,-1.9,.08,.09,3.14));
      for(const z of [-3.4,-.4])parts.push(box(white,side*1.46,1.06,z,.08,.41,.08));
    }
    return M.merge(...parts);
  });
  const foam=M.cached(()=>{
    const g=M.geometry();
    for(let i=0;i<9;i++){
      const x=Math.sin(i*7.3)*.72,z=Math.cos(i*5.1)*.55,r=.12+(i%3)*.11;
      const a=g.verts.length/3;
      for(let j=0;j<6;j++)M.pushVert(g,x+Math.cos(j)*r,.015*(i%2),z-Math.sin(j)*r);
      M.face(g,[a,a+1,a+2,a+3,a+4,a+5],[213,255,249],{emissive:.26});
    }
    g.castShadow=false;return g;
  });
  // The stretcher swings out through the open starboard rail on two
  // telescopic arms. Its origin is the top of the cushion.
  const ambulance=group=>{
    const boat=add(group,launch()),pad=add(boat,M.merge(
      box(navy,0,-.21,0,1.72,.17,3.12),box("#ff862b",0,-.09,0,1.68,.16,3.06),
      box("#ffedab",0,-.052,0,1.41,.11,2.94),
      box(blue,0,-.028,-.79,1.69,.08,.13),box(blue,0,-.028,.79,1.69,.08,.13)
    ),0,1.16,-1.86);
    boat.visible=false;
    const arms=[-3.04,-.68].map(z=>add(boat,box("#92b1be",.5,0,0,1,.145,.16),1.29,.98,z));
    const lift=(x,y,angle)=>{
      pad.position.x=x;pad.position.y=y;pad.rotation.z=angle;
      const span=x-1.29,dy=y-1.21;
      for(const arm of arms){
        arm.scale.x=Math.hypot(span,dy);arm.rotation.z=Math.atan2(dy,span);
      }
    };
    const label=BL.dsbModels.sign(boat,"RESCUE",0,1.24,-.27,.54,red);label.rotation.y=Math.PI;
    const lamps=["#ff122a","#147aff"].map((color,i)=>{
      const side=i?1:-1;
      const lens=add(boat,M.merge(box(color,0,0,0,1.13,.42,.66,1),
        box("#ffeedd",0,0,0,.79,.105,.69,1)),side*.65,3.06,.9);
      const flare=add(lens,M.lathe({segments:8,profile:[[.01,-.54],[1,0],[.01,.54]],color,emissive:1}));
      flare.geometry.glassOpacity=.28;flare.geometry.castShadow=false;
      const stern=add(boat,box(color,side*1.19,.83,-3.62,.49,.22,.15,1));
      return {lens,flare,stern};
    });
    const wash=Array.from({length:20},()=>add(boat,foam()));
    const run=(time,power)=>{
      const pulse=.5+.5*Math.sin(time*TAU*1.85);
      for(let i=0;i<lamps.length;i++){
        const {lens,flare,stern}=lamps[i],on=i?1-pulse:pulse;
        lens.glow=stern.glow=.08+on*2.6;
        flare.smokeOpacity=on*.52;flare.scale.x=flare.scale.z=.67+on*.78;
      }
      for(let i=0;i<wash.length;i++){
        const n=wash[i],u=(time*1.52+(i>>1)/10)%1,side=i%2?1:-1;
        n.visible=power>.03;
        n.position.x=side*(1.4+u*3.5*power);n.position.z=.6-u*(6+11*power);
        n.position.y=BL.dsbCoast.LEVEL-boat.position.y+.13+n.position.z*Math.sin(boat.rotation.x);
        n.rotation.y=-side*.21;n.scale.x=(.5+u)*power;n.scale.z=(2.9-u)*power;
      }
    };
    const lights=o=>{
      if(!boat.visible)return;
      const p=boat.position,j=o.lightCount++*8,a=o.lights;
      a[j]=p.x;a[j+1]=p.y+3.42;a[j+2]=p.z;a[j+3]=8;
      a[j+4]=lamps[0].lens.glow*1.7;a[j+5]=.22;a[j+6]=lamps[1].lens.glow*1.85;a[j+7]=0;
    };
    return {boat,pad,lamps,lift,run,lights};
  };
  // A pair of bow waves at the rider's hands. The heavier jets break up
  // into smaller beads as they rise and trail back past the rider.
  const bead=M.cached(()=>{
    const g=M.merge(M.lathe({segments:5,profile:[[.04,-.52],[.35,-.26],[.48,.06],[.34,.34],[.05,.46]],
      color:t=>t<.5?"#87e5f4":t<1?"#d6fbff":"#ffffff",emissive:.59}),
      M.moved(M.lathe({segments:4,profile:[[.01,-.17],[.18,0],[.01,.18]],color:"#edffff",emissive:.7}),.83,.52,.35));
    g.castShadow=false;return g;
  });
  // A rising sheet curls outwards into a broken, white-tipped crest. Its
  // radial reach and height animate independently as the crown falls open.
  const jet=M.cached(()=>{
    const g=M.lathe({segments:8,profile:[[.98,-.02],[.91,.14],[.67,.36],[.5,.62],[.32,.76],
      [.43,.84],[.28,.92],[.31,.96],[.04,1]],color:t=>t<.25?"#40c9df":t<.5?"#79e8f4":t<.7?"#bef8ff":"#efffff"});
    for(let i=0;i<g.verts.length;i+=3){
      const y=g.verts[i+1],r=1+.18*Math.sin(i*2.7);
      g.verts[i]*=r;
      g.verts[i+2]=g.verts[i+2]*.17*r+y*(.59+.41*y*y);
    }
    // Streaks of entrained air travel up the sides and fray the outline.
    const tones=["#8decf3","#b5f8ff","#dbffff","#ffffff"].map(hexToRgb),rand=BL.math.mulberry32(313);
    for(let i=0;i<12;i++){
      const y=.06+rand()*.87,a=i*2.4,w=.21+rand()*.22;
      BL.hubModels.puff(g,Math.cos(a)*(1-y*.67),y,y*(.59+.41*y*y)+Math.sin(a)*.1,w,.05+.13*rand(),.04,tones,rand,3,5);
    }
    for(const f of g.faces)f.emissive=.43;
    g.castShadow=false;return g;
  });
  const froth=M.cached(()=>{
    const g=M.geometry(),rand=BL.math.mulberry32(240);
    const tones=["#6ed6e7","#a6f4fc","#d4ffff","#ffffff"].map(hexToRgb);
    for(let i=0;i<11;i++){
      const a=i*2.4,d=i*.12,r=.72-i*.06;
      BL.hubModels.puff(g,d*Math.sin(a),rand()-.5,d*Math.cos(a),r,r*(.7+rand()),r,tones,rand,3,5);
    }
    for(const f of g.faces)f.emissive=.39;
    g.castShadow=false;return g;
  });
  const breaker=M.cached(()=>{
    const g=M.torus(1,.024,"#bbf9ff",.3,112,5);
    for(let i=0;i<g.verts.length;i+=3){
      const a=Math.atan2(g.verts[i],g.verts[i+2]);
      const swell=1+.018*Math.sin(13*a)+.009*Math.cos(29*a);
      g.verts[i]*=swell;g.verts[i+2]*=swell;
      g.verts[i+1]=g.verts[i+1]*(1+.53*Math.sin(17*a)+.28*Math.cos(31*a))+.022*Math.cos(26*a);
    }
    g.glassOpacity=.76;g.castShadow=false;return g;
  });
  const createPlume=group=>{
    const root=add(group,null),rand=BL.math.mulberry32(912),rings=[add(root,breaker()),add(root,breaker())];
    root.visible=false;
    const jets=Array.from({length:40},(_,i)=>{
      const n=add(root,jet()),cap=add(root,froth()),high=i<10;
      cap.rotation.y=n.rotation.y=i*2.4;n.rotation.z=(rand()-.5)*.17;
      return {n,cap,delay:high?.035+rand()*.14:rand()*.04,life:high?1.25+rand()*.41:.79+rand()*.59,
        height:i===0?34:high?18+rand()*13:4+rand()*13,reach:high?4+rand()*6:14+rand()*13,width:1.6+rand()*1.9};
    });
    const update=(x,y,z,t)=>{
      root.visible=t<2.35;if(!root.visible)return;
      root.position.x=x;root.position.y=y;root.position.z=z;
      for(let i=0;i<jets.length;i++){
        const j=jets[i];
        const {n,cap}=j,u=(t-j.delay)/j.life;
        cap.visible=u>0&&u<1;n.visible=cap.visible&&u<.85;if(!cap.visible)continue;
        const arc=4*u*(1-u),sheet=Math.min(1,(.85-u)*3.4);
        const height=j.height*arc,reach=.45+j.reach*u;
        if(n.visible){
          n.scale.x=j.width*arc*sheet;n.scale.y=height*sheet;n.scale.z=reach*sheet;
        }
        const r=reach*(.75+.22*Math.sin(i*7)+.28*u),lean=-height*Math.sin(n.rotation.z),a=n.rotation.y;
        cap.position.x=r*Math.sin(a)+lean*Math.cos(a);cap.position.z=r*Math.cos(a)-lean*Math.sin(a);
        cap.position.y=height*(.85+.15*Math.cos(i*5));
        cap.scale.x=cap.scale.z=j.width*arc*(.46+.48*u);cap.scale.y=arc*(.8+.075*height);
      }
      for(let i=0;i<rings.length;i++){
        const n=rings[i],u=(t-i*.26)/2.09;
        n.visible=u>=0&&u<1;if(!n.visible)continue;
        n.scale.x=n.scale.z=1+32*u*(1.6-.6*u);
        n.scale.y=7*(1-u)**2;n.position.y=.04;n.smokeOpacity=(1-u)*(1-u);
      }
    };
    return {root,update};
  };
  const createSpray=group=>{
    const root=add(group,null),rand=BL.math.mulberry32(4823);
    root.visible=false;
    const drops=Array.from({length:144},(_,i)=>{
      const side=i%2?1:-1,n=add(root,bead()),jet=i%6<2;
      n.rotation.z=-side*(.24+rand()*.62);n.rotation.x=-.32-rand()*.38;
      return {n,side,jet,phase:rand(),rate:2.3+rand()*2.4,x:.33+rand()*.24,
        z:.86+rand()*.44,rise:jet?.35+rand()*.36:.55+rand()*.82,size:jet?.045+rand()*.045:.012+rand()*.032};
    });
    const update=(at,camera,span,time,distance,speed)=>{
      root.visible=distance>0;
      if(!root.visible)return;
      const {position:eye,target}=camera,vx=target.x-eye.x,vz=target.z-eye.z;
      const s=Math.sin(at.yaw),c=Math.cos(at.yaw);
      // Follow the hands partway into each bend to keep both fans in view.
      root.rotation.y=at.yaw+.65*Math.atan2(vx*c-vz*s,vx*s+vz*c);root.rotation.x=at.pitch;
      const up=Math.sin(at.pitch),h=Math.cos(at.pitch);
      // Project the eye onto the water plane, even on the vertical drop.
      const dx=up*s,dz=up*c;
      const height=dx*(eye.x-at.x)+h*(eye.y-at.y)+dz*(eye.z-at.z);
      root.position.x=eye.x-height*dx;root.position.y=eye.y-height*h;root.position.z=eye.z-height*dz;
      const strength=Math.min(1,distance/2)*speed,clock=time+distance*.019;
      const width=Math.min(1.65,span),depth=width/span,count=32+Math.round(strength*56)*2;
      for(let i=0;i<drops.length;i++){
        const d=drops[i],n=d.n;
        n.visible=i<count;
        if(!n.visible)continue;
        const u=(clock*d.rate+d.phase)%1,r=d.size*(.6+.4*strength)*Math.sin(Math.PI*u);
        n.rotation.y=0;n.position.x=d.side*(d.x+u*.44)*width;
        n.position.y=.03+u*(d.rise*(.49+strength)-.51*u);
        n.position.z=depth*(d.z-.33*u);
        n.scale.x=n.scale.z=r;n.scale.y=r*(d.jet?3.8-1.7*u:1.1+strength);
      }
    };
    // Reuse the hand spray for the ballistic curtain of water at impact.
    const burst=(x,y,z,t)=>{
      root.visible=t<2.2;if(!root.visible)return;
      root.position.x=x;root.position.y=y;root.position.z=z;
      root.rotation.x=root.rotation.y=0;
      for(let i=0;i<drops.length;i++){
        const d=drops[i],n=d.n,a=i*2.4,high=i%3===0;
        const u=(t-d.phase*.21)/(high?1.18+d.z*.59:.55+d.z*.71);
        n.visible=u>0&&u<1;if(!n.visible)continue;
        const r=u*(high?6+d.rate*3:13+d.rate*5),size=d.size*16*(1-.55*u);
        n.position.x=Math.sin(a)*r;n.position.z=Math.cos(a)*r;
        n.position.y=4*u*(1-u)*(high?18+d.phase*20:3+d.phase*17);
        n.rotation.y=a;n.scale.x=n.scale.z=size;n.scale.y=size*(1+4*Math.abs(u-.5));
      }
    };
    return {root,update,burst};
  };
  // Pressure dock on the summit beside the Portara. Local +z faces the gate.
  const copper="#bd6838",brass="#ffc969",teal="#086369",oak="#663820";
  const drum=(r,lo,hi,color,emissive=0)=>M.lathe({segments:16,profile:[[0,lo],[r,lo],[r,hi],[0,hi]],color,emissive});
  const dockMesh=M.cached(()=>{
    const parts=[box(oak,0,-.26,0,4.9,.32,3.72),box(brass,0,-.16,1.87,4.92,.05,.04)];
    for(let i=0;i<12;i++){
      const z=(i-5.5)*.31;
      parts.push(M.bevelBox({w:4.9,h:.13,d:.304,bevel:.018,color:["#ad683c","#98502c","#b47747","#935331"][i%4],offset:{x:0,y:-.065,z}}));
      for(const x of [-2.24,2.24])parts.push(box(brass,x,0,z,.047,.01,.047));
    }
    for(const side of [-1,1]){
      const x=side*1.92;
      for(const z of [-1.46,1.44]){
        parts.push(box(oak,x,-1.35,z,.36,2.52,.36),box(copper,x,-.55,z,.41,.18,.41));
      }
      parts.push(box(oak,x,1.92,-1.42,.37,3.84,.36),
        M.beam(x,2.34,-1.42,x-side*.84,3.22,-1.42,.18,"#92552d"),
        M.moved(drum(.17,0,2.94,copper),x,0,-1.08),
        M.moved(drum(.29,0,1.45,teal),x,0,.11),
        M.moved(drum(.19,1.48,1.82,aqua,1),x,0,.11),
        M.moved(drum(.24,1.82,1.91,brass),x,0,.11));
      for(const y of [.09,1.46])parts.push(M.moved(drum(.32,y-.06,y+.06,brass),x,0,.11));
      for(const y of [.3,1.1,2.7])parts.push(M.moved(drum(.21,y-.075,y+.075,brass),x,0,-1.08));
      for(const y of [2.95,3.86])parts.push(box(brass,side*2.29,y,-1.15,.084,.084,.08));
      for(const d of [-1,1])for(const j of [1.48,1.78]){
        for(const h of [-1,1])parts.push(M.beam(side*j,3.36,-1.42+d*.27,side*(j+.22),3.36+h*.24,-1.42+d*.27,.07,aqua,.68));
      }
      parts.push(box(teal,side*1.35,.008,1.22,.58,.015,1.16));
      for(const z of [.98,1.36])for(const d of [-1,1]){
        parts.push(M.beam(side*1.35,.029,z-.1,side*1.35+d*.19,.029,z+.08,.044,aqua,.9));
      }
    }
    parts.push(box(brass,0,3.38,-1.42,5.04,1.35,.4),box(teal,0,3.38,-1.42,4.88,1.22,.49),
      box(oak,0,4.11,-1.42,5.25,.15,.69),box(copper,0,4.21,-1.42,5.31,.07,.74),
      drum(.99,0,.065,navy),drum(.95,.065,.11,brass));
    return M.merge(...parts);
  });
  const valve=M.cached(()=>{
    const parts=[M.turnedX(M.torus(.54,.062,copper,0,16,5),Math.PI/2),M.turnedX(drum(.16,-.1,.12,brass),Math.PI/2)];
    for(let i=0;i<8;i++){
      const a=i*TAU/8;
      parts.push(M.beam(0,0,0,.53*Math.cos(a),.53*Math.sin(a),0,.065,brass),
        M.turnedZ(box(teal,0,.57,0,.21,.19,.22),a));
    }
    return M.merge(...parts);
  });
  const piston=M.cached(()=>{
    const parts=[drum(.83,-.17,0,teal),drum(.86,-.22,-.16,brass),drum(.68,-.35,-.22,copper),
      drum(.51,-.42,-.35,aqua,1),drum(.75,0,.014,oak),M.moved(M.torus(.78,.031,aqua,.85,24,5),0,.018,0)];
    for(const side of [-1,1]){
      for(const z of [-.32,.32])parts.push(M.moved(drum(.05,0,.84,copper),side*.72,0,z));
      parts.push(M.beam(side*.72,.84,-.41,side*.72,.84,.41,.11,brass));
    }
    return M.merge(...parts);
  });
  const station=(group,land,structures)=>{
    // Keep both ends of the platform clear of the existing roaming dogs’ routes.
    const {x,z,yaw}=PAD,y=land.heightAt(x+1.86*Math.sin(yaw),z+1.86*Math.cos(yaw))+.12;
    const dock=add(group,dockMesh(),x,y,z);dock.rotation.y=yaw;
    for(const d of [-1,1]){
      BL.dsbModels.sign(dock,"OLYMPUS",.04*d,3.54,-1.42+d*.29,.5,brass).rotation.y=d<0?Math.PI:0;
      BL.dsbModels.sign(dock,"SLIDE",.055*d,2.91,-1.42+d*.29,.68,white).rotation.y=d<0?Math.PI:0;
    }
    const wheel=add(dock,valve(),1.92,2.12,-.79);
    // A fixed walk surface keeps the moving piston out of collision updates.
    const shell=S.createNode({position:{x,y,z},rotation:{x:0,y:yaw,z:0}});
    add(shell,box(oak,0,-.22,0,4.9,.44,3.72));
    add(shell,drum(.86,0,.25,teal));
    add(shell,box(teal,0,3.47,-1.42,5.25,1.52,.72));
    for(const side of [-1,1]){
      add(shell,box(oak,side*1.92,1.54,-1.27,.45,3.08,.72));
      add(shell,box(oak,side*1.92,.94,.11,.62,1.88,.62));
      add(shell,box(oak,side*1.92,-1.44,-1.46,.38,2.4,.38));
      add(shell,box(brass,side*.72,.45,0,.12,1.14,.85));
    }
    structures.push(shell);
    const pod=add(group,piston());
    const jet=add(pod,M.lathe({segments:10,profile:[[.02,-1],[.21,-.53],[.28,-.28],[.45,-.14],[.39,0]],
      color:t=>t<.25?"#2dc5dc":t<.55?"#75f2ee":"#e6ffff",emissive:.66}),0,-.42,0);
    jet.geometry.castShadow=false;
    const jets=Array.from({length:32},()=>add(jet,bead()));
    const exhaust=(t,power)=>{
      if(!jet.visible)return;
      for(let i=0;i<jets.length;i++){
        const n=jets[i],u=(i*.317+t*(2.1+.23*(i%5)))%1,a=i*2.4;
        const r=.34+u*u*(.6+.3*Math.sin(i*7)),size=power*(.06+.05*(i%3))*Math.sin(Math.PI*u);
        n.position.x=r*Math.sin(a);n.position.z=r*Math.cos(a);n.position.y=-u*1.47;
        n.scale.x=n.scale.z=size;n.scale.y=size*.74;
      }
    };
    const reset=()=>{
      const p=pod.position;p.x=x;p.y=y+.23;p.z=z;pod.rotation.y=yaw;jet.visible=false;
    };
    reset();
    return {x,y:y+.23,z,yaw,dock,wheel,pod,jet,exhaust,reset,shell};
  };
  const create=({root,land,structures})=>{
    const track=course(),group=add(root,null),start=track.start;
    // The course belongs to the exterior even between rides. Only the dock, the tower's legs and the piers on land have a footprint.
    const lift=station(group,land,structures),ride=add(group,null);
    add(ride,spill({x:start.x,z:start.z,top:start.y+1.8,dx:Math.sin(start.yaw),dz:Math.cos(start.yaw),nx:-Math.cos(start.yaw),nz:Math.sin(start.yaw)}));
    const ground=land.heightAt(start.x,start.z)-1;
    const legs=S.createNode({position:{x:start.x,y:ground,z:start.z},rotation:{x:0,y:start.yaw,z:0}});
    for(const side of [-1,1])add(legs,box(white,side*2.25,3,-.4,1.34,8,1.96));
    const footings=S.createNode({});
    structures.push(legs,footings);
    add(ride,tower(start,ground));add(ride,channel(track));add(ride,trestles(track,land,footings));
    const streaks=Array.from({length:84},()=>add(ride,foam())),p={};
    const flow=(time,low)=>{
      lift.wheel.rotation.z=time*1.45;
      for(let i=0;i<streaks.length;i++){
        const n=streaks[i];n.visible=!low||i%3!==0;if(!n.visible)continue;
        const s=(time*(i%3+6)+i*track.length/streaks.length)%track.length;
        track.sample(s,p);
        const x=(i%2?1:-1)*(i%5===0?.55:1.38+.1*Math.sin(i*13+s*.7))*p.width;
        n.position.x=p.x+x*Math.cos(p.yaw);n.position.y=p.y+.056;n.position.z=p.z-x*Math.sin(p.yaw);
        n.rotation.y=p.yaw;n.rotation.x=p.pitch;n.scale.x=.09+.04*(i%3);n.scale.z=Math.min(s,track.length-s,.5+(i%4)*.25);
      }
    };
    // Shared meshes, separate transforms. Allocate only for simultaneous visible guests.
    const guestPod=()=>add(group,piston()),guestBoat=()=>ambulance(group),guestPlume=()=>createPlume(group);
    return {track,lift,ride,guestPod,guestBoat,guestPlume,ambulance:ambulance(group),flow,spray:createSpray(group),plume:createPlume(group),dispose:()=>S.removeChild(root,group)};
  };
  BL.dsbSlideModels={create};
})();
