// The north gallery looks through a breach in a submerged glacier. The two
// decks share the same chamber, Genesis block and refracted light.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,rgb=BL.math.hexToRgb,pi=Math.PI,tau=2*pi;
  const finish=g=>{
    g.castShadow=false;g.fogPierce=1;
    return BL.pokerMarble.staticMesh(g);
  };
  const sheet=(map,w,h,blend)=>{
    const g=M.panel({w,h,tilesX:1,tilesY:1,color:"#ffffff",emissive:1});
    g.imageSurface={rect:[-w/2,-h/2,w,h],fallback:()=>map,cutout:!!blend,soft:!!blend,blend,bright:blend?.24:.07};
    return finish(g);
  };
  const canvas=(w,h)=>{
    const map=document.createElement("canvas");
    map.width=w;map.height=h;
    return map.getContext("2d");
  };
  const bloom=(c,x,y,r,color)=>{
    const light=c.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,color);light.addColorStop(1,color.slice(0,7)+"00");
    c.fillStyle=light;c.fillRect(x-r,y-r,r*2,r*2);
  };
  // Rays live behind the block and ahead of the far wall. Bake their
  // striations once. The near curtain drifts against the far one.
  const curtain=back=>{
    const c=canvas(768,768),rand=BL.math.mulberry32(back?3901:3902);
    if(back){
      const deep=c.createLinearGradient(0,0,0,768);
      for(const [k,color] of [[0,"#091439"],[.17,"#22146b"],[.54,"#150e45"],[1,"#030d33"]])deep.addColorStop(k,color);
      c.fillStyle=deep;c.fillRect(0,0,768,768);
    }
    c.globalCompositeOperation="lighter";
    bloom(c,384,390,back?310:186,back?"#1f25c5ba":"#5122c88a");
    for(let j=0;j<530;j++){
      const x=rand()*768,q=x/768,bend=53*Math.sin(q*13)+24*Math.sin(q*33);
      const y=back?268+bend:185+47*Math.cos(q*18);
      const w=1+rand()**4*9,d=(384-x)*(back?.44:.23);
      const line=c.createLinearGradient(x,0,x+d,680);
      line.addColorStop(0,"#0547ff00");
      line.addColorStop(y/680,x<371 || x>446?"#2affe0":"#b480ff");
      line.addColorStop(.86,"#237aff00");
      c.fillStyle=line;c.globalAlpha=(.007+rand()**3*.132)*Math.sin(q*pi);
      c.beginPath();c.moveTo(x,0);c.lineTo(x+w,0);c.lineTo(x+d+w*.4,680);c.lineTo(x+d,680);c.fill();
    }
    // A narrow luminous fold in the veil, fading upward into the ice.
    if(!back)for(let x=3;x<768;x+=2){
      const q=x/768,y=410+41*Math.cos(17*q)+34*Math.sin(8*q);
      const ribbon=c.createLinearGradient(x,y-280,x,y+25);
      ribbon.addColorStop(0,"#224bff00");ribbon.addColorStop(.8,"#10afdb88");
      ribbon.addColorStop(.92,"#61ffef");ribbon.addColorStop(1,"#30dcff00");
      c.fillStyle=ribbon;c.globalAlpha=(.32+rand()*.38)*Math.sin(q*pi);
      c.fillRect(x,y-280,2,305);
    }
    for(let i=0;i<720;i++){
      c.globalAlpha=rand()**2;
      const x=rand()*768,y=rand()*768;
      bloom(c,x,y,1+rand()**5*4,"#ceffff");
    }
    return sheet(c.canvas,back?62:34,back?54:33,back?undefined:"add");
  };
  const tones=["#040e34","#09235b","#113e8e","#0757a9","#038bc3","#1fc8e6","#77efff","#c1fdff","#ffffff"].map(rgb);
  const color=t=>{
    const v=Math.max(0,Math.min(7.999,t*8)),i=Math.floor(v);
    return tones[i].map((c,k)=>Math.round(c+(tones[i+1][k]-c)*(v-i)));
  };
  // Nested, tilted shelves form one continuous mesh. The throat recedes
  // between the bright lip and a darker shoulder in front of each window.
  const cavern=function* (lite,slice){
    const rand=BL.math.mulberry32(82091),g=M.geometry(),ink=[];
    const bands=[[8.4,-72,.24],[9,-67,.36],[10.7,-62,.52],[11.5,-59,.96],
      [12.8,-57,.75],[15,-54,.39],[17,-56,.2],[19,-51,.46],[21,-49,.83],
      [23,-48,.47],[26,-52,.23],[30,-48,.39],[35,-46,.72],[40,-44,.24],[53,-48,.54],[84,-46,.18]];
    const count=lite?64:240;
    let last;
    for(let i=0;i<bands.length;i++){
      const [radius,depth,light]=bands[i],row=[];
      for(let j=0;j<count;j++){
        const a=tau*j/count,u=a+.03*i+.043*Math.sin(5*a+i*.23);
        const x=Math.cos(a),y=Math.sin(a),fold=.53*Math.sin(9*u)+.25*Math.sin(19*u)+.16*Math.sin(37*u)+.12*rand();
        const shift=1+.097*Math.cos(3*a+.21*i)+.066*Math.sin(6*a-.23*i)+.094*fold;
        const r=radius*shift;
        const X=x*r+.16*r*y+1.1*Math.sin(2*a+.27*i),Y=y*r*(1.29-.51*Math.max(0,y)*Math.min(1,i/12));
        const Z=depth+2.1*fold+1.15*Math.sin(3*a+i*.46)+.53*(rand()-.5);
        const tone=color(light*.9+.21*fold+.095*Math.sin(24*u)+.08*rand()+.072*y);
        ink.push(...tone);
        row.push(M.pushVert(g,X,Y,Z));
      }
      if(last)for(let j=0;j<count;j++){
        const k=(j+1)%count;
        const c=lite?ink.slice(3*row[j],3*row[j]+3):tones[4];
        M.face(g,[last[j],row[j],row[k]],c,{emissive:.93});
        M.face(g,[last[j],row[k],last[k]],c,{emissive:.93});
      }
      last=row;
      if(i%4===3)yield* BL.buildTasks.pause(slice);
    }
    if(!lite)g.vertexPigment=new Uint8Array(ink);
    return finish(BL.pokerIce.material(g,lite));
  };
  // Long cleavage planes and short, fractured crowns. The tips pick up
  // light from the central fissure while their submerged roots go cobalt.
  const teeth=(lite,ceiling)=>{
    const rand=BL.math.mulberry32(ceiling?64171:62033),g=M.geometry(),ink=[];
    const point=(x,y,z,t)=>{
      ink.push(...color(t));
      return M.pushVert(g,x,y,z);
    };
    for(let j=0;j<(lite?34:112);j++){
      const side=j%2?1:-1,d=7+rand()**1.45*35,x=d*side;
      const z=-41.9-rand()*5-.045*d;
      const r=(.15+rand()**1.7*2.5)*Math.min(1,d/10);
      // Taper toward the opening so the lift approaches see past the spires.
      const h=(ceiling?2.1+rand()*5.7+r*3.1:8+rand()*9+r*5.7)*Math.min(1,(d-3)/15);
      const y=ceiling?.6:-32-Math.min(d,18)*.22,sign=ceiling?-1:1;
      const lean=-side*h*(.035+.22*rand()),twist=rand()*tau;
      const sides=lite?4:6,base=[],neck=[],rim=[];
      for(let k=0;k<sides;k++){
        const a=twist+tau*k/sides,dx=r*Math.cos(a),dz=r*Math.sin(a);
        const light=.36-.18*side*dx/r+.27*rand();
        base.push(point(x+dx,y,z+dz,.35*light));
        neck.push(point(x+dx+lean*.56,y+sign*h*.56,z+dz+.53,light));
        rim.push(point(x+.47*dx+lean,y+sign*h*(.84+.1*Math.sin(a)),z+.47*dz+.9,light+.24));
      }
      const apex=point(x+lean-.29*side*r,y+sign*h,z+.8,.97);
      for(let k=0;k<sides;k++){
        const n=(k+1)%sides;
        const facet=(ids,t)=>M.face(g,ceiling?ids.reverse():ids,color(t),{emissive:.9});
        facet([base[k],neck[k],neck[n],base[n]],.24+.06*k);
        facet([neck[k],rim[k],rim[n],neck[n]],.41+.06*k);
        facet([rim[k],apex,rim[n]],.78+.03*k);
      }
    }
    if(!lite)g.vertexPigment=new Uint8Array(ink);
    return finish(BL.pokerIce.material(g,lite));
  };
  const genesis=lite=>{
    const g=M.bevelBox({w:8,h:8,d:8,bevel:.41,color:"#1679b4",emissive:.94});
    for(const f of g.faces){
      if(f.i.some(i=>Math.abs(g.verts[i*3+1])===4))f.color=rgb("#8beaff");
      else if(f.i.some(i=>Math.abs(g.verts[3*i])===4) && f.i.some(i=>Math.abs(g.verts[3*i+2])===4))f.color=rgb("#bafcff");
    }
    const trim=[],copper="#d3944c",white="#d6ffff";
    for(let j=0;j<4;j++){
      const line=(a,b,w,c)=>trim.push(M.turnedY(M.beam(...a,...b,w,c,.97),j*pi/2));
      for(const s of [-1,1]){
        line([s*3.58,-3.58,4],[s*3.58,3.58,4],.069,white);
        line([-3.58,s*3.58,4],[3.58,s*3.58,4],.069,white);
        for(const q of [-1,1]){
          line([s*2.5,q*3.21,4.02],[s*3.21,q*3.21,4.02],.077,copper);
          line([s*3.21,q*2.5,4.02],[s*3.21,q*3.21,4.02],.077,copper);
        }
      }
    }
    {
      const edge=M.geometry();
      BL.pokerFloor.coinMark(edge,0,0,0,2.48,"#fff2bc");
      for(const f of edge.faces)f.emissive=1;
      trim.push(M.moved(M.turnedX(edge,pi/2),0,0,4.075));
      const circle=M.torus(2.98,.065,copper,.96,64,5);
      trim.push(M.moved(M.turnedX(circle,pi/2),0,0,4.06));
    }
    return [finish(BL.pokerIce.material(g,lite)),finish(M.merge(...trim))];
  };
  // Broken plates on either side of the curving seams. Bake the fracture
  // network once for both decks. The water caustics move above the glass.
  const floe=M.cached(()=>{
    const c=canvas(1024,1024),rand=BL.math.mulberry32(44812);
    const line=(path,color,width)=>{
      c.lineWidth=width;c.strokeStyle=color;c.stroke(path);
    };
    const vein=(a,b,width,depth)=>{
      const path=new Path2D();
      path.moveTo(...a);
      const dx=b[0]-a[0],dy=b[1]-a[1],pieces=depth?7:4;
      for(let i=1;i<=pieces;i++){
        const t=i/pieces,d=i===pieces?0:(rand()-.5)*.135;
        const x=a[0]+dx*t-dy*d,y=a[1]+dy*t+dx*d;
        path.lineTo(x,y);
        if(depth && i<pieces && rand()<.45){
          const k=(i%2?1:-1)*(.12+.49*rand());
          vein([x,y],[x-dy*k+dx*.21,y+dx*k+dy*.21],width*.51,depth-1);
        }
      }
      line(path,"#06184294",width*2.7);
      c.save();c.translate(-1,-1);
      line(path,"#87e2ff80",width*2);line(path,"#e8ffffce",width);
      c.restore();
    };
    for(const s of [-1,1]){
      const centre=y=>512+s*(109+94*(1-y/1024)**2+16*Math.sin(y*.0097)+7*Math.sin(y*.028));
      // Let the crystal show all the way through both branches.
      for(let i=0;i<30;i++){
        const y=rand()*1024;
        bloom(c,centre(y),y,32+68*rand(),"#50dfff42");
      }
      for(let i=0;i<26;i++){
        const y=i*40,x=centre(y),r=40+rand()*(236-y*.18);
        vein([x,y],[x+(i%2?1:-1)*r,y+137*rand()-12],1.08+rand(),2);
      }
      for(let j=0;j<520;j++){
        const y=rand()*1024,x=centre(y)+(rand()-.5)*(60+145*(1-y/1024));
        bloom(c,x,y,2+rand()**3*11,"#90faff82");
      }
      let a=[centre(0),0];
      for(let j=1;j<=23;j++){
        const y=1024*j/23,b=[centre(y)+(rand()-.5)*(13+37*(1-j/23)),y];
        bloom(c,a[0],a[1],39,"#39ffff9c");
        vein(a,b,3.3,1);a=b;
      }
    }
    return sheet(c.canvas,19.8,19.87,"alpha");
  });
  const inlay=(add,lite,cx,y)=>{
    if(!lite){
      const pane=add(floe(),cx,y+.018,-23.94);
      pane.rotation.x=-pi/2;
    }else{
      const g=M.geometry();
      for(const s of [-1,1])for(let j=0;j<24;j++){
        const at=(i,k)=>[cx+s*(2.14+1.82*(i/24)**2+.11*Math.sin(i*4)+k*(.28+.038*i)),y+.018,-14-i*.823];
        M.face(g,[at(j,0),at(j,1),at(j+1,1),at(j+1,0)].map(p=>M.pushVert(g,...p)),rgb(j%2?"#72f8ff":"#4289df"),{emissive:.87});
      }
      add(finish(g));
    }
  };
  // The two currents exchange places three times, inside the glass on
  // the lower deck and on the walk outside the open balcony above it.
  // Pack travel and cross-stream distance just as the volcanic falls do.
  const confluence=(lite,balcony)=>{
    const melt=M.geometry(),frost=M.geometry(),trim=M.geometry(),hot=[],ice=[];
    const rand=BL.math.mulberry32(balcony?816:818);
    const brass=rgb("#ae7941"),gilt=rgb("#ffe4a6"),cyan=rgb("#b8feff"),amber=rgb("#ff8423");
    const line=(fire,side,heart)=>{
      const n=lite?40:144,g=fire?melt:frost;
      const sample=t=>{
        if(heart){
          const r=3.78-3.71*t,a=5.14*t+(fire?pi:0);
          return [r*Math.sin(a),-r*Math.cos(a),.024,
            (.11+.78*Math.sin(pi*t)**.76)*(1-.29*t)];
        }
        const u=fire?1-t:t,a=pi*u,s=Math.sin(a);
        const bend=Math.sin(4*a)*s*(balcony?.69:1.02);
        const x=2.14+(balcony?7.13:5.98)*s+(fire?-bend:bend);
        const z=-14.08*Math.cos(a);
        const over=Math.cos(4*a)*side*(fire?-1:1);
        const tail=Math.min(1,Math.max(.012,(.86-t)*3.9));
        const w=(.39+(balcony?.022:.26)*s+.064*Math.sin(5*a))*tail;
        return [side*x,z,.022+over*.012,w];
      };
      const cuts=lite?[-1,-.4,.4,1]:fire?[-1,-.6,0,.6,1]:[-1,-.91,-.81,-.69,-.53,-.31,-.13,-.04,.03,.21,.43,.54,.72,.91,1];
      const shades=lite?[.24,.81,.99,.25]:[.24,.85,.58,.37,.66,.48,.71,.97,.58,.45,.78,.49,.36,.82,.27];
      let prev,edges;
      for(let i=0;i<=n;i++){
        const t=i/n*(heart?1:.86),[x,z,y,w]=sample(t);
        const [px,pz]=sample(t-.0005),[qx,qz]=sample(t+.0005);
        const inv=1/(Math.hypot(qx-px,qz-pz)||1),nx=(qz-pz)*inv,nz=(px-qx)*inv;
        const width=w*(.97+.06*rand()),row=[],rims=[];
        for(let k=0;k<cuts.length;k++){
          const f=cuts[k],bend=fire?0:.14*Math.sin(t*38)+.068*Math.sin(t*97)+.11*(rand()-.5);
          const r=(f+(1-f*f)*bend)*width;
          row.push(M.pushVert(g,x+nx*r,y,z+nz*r));
          if(fire)hot.push(Math.round(127.5*(1+f)),Math.round(255*t*(heart?.33:.81)),heart?112:side>0?80:48);
          else ice.push(...color(shades[k]+.37*(rand()-.5)+.12*Math.sin(68*t+k)));
        }
        // Follow the broken banks with a hairline of light in a brass setting.
        for(const sign of [-1,1]){
          const edge=[];
          for(const d of [0,.032,.052]){
            const r=(width+d*Math.min(1,w*4))*sign;
            edge.push(M.pushVert(trim,x+nx*r,y,z+nz*r));
          }
          rims.push(edge);
        }
        if(prev){
          for(let j=1;j<row.length;j++){
            const ids=[prev[j-1],row[j-1],row[j],prev[j]];
            const ink=fire?amber:cyan;
            if(!fire && !lite){
              M.face(g,[ids[0],ids[1],ids[2]],ink,{emissive:.93});
              M.face(g,[ids[0],ids[2],ids[3]],ink,{emissive:.71});
              // Thin splinters cut across the direction of the current.
              if(rand()<.18){
                const a=3*ids[0],b=3*ids[2],p=g.verts;
                const at=(k,dx,dz)=>M.pushVert(trim,p[k]+dx,p[k+1]+.002,p[k+2]+dz);
                M.face(trim,[at(a,0,0),at(b,0,0),at(a,nx*.014,nz*.014)],cyan,{emissive:1});
              }
            }else{
              M.face(g,ids,ink,{emissive:1});
              if(!lite)g.faces[g.faces.length-1].water="magmaFall";
            }
          }
          for(let k=0;k<2;k++)for(let j=0;j<2;j++){
            const p=edges[k],q=rims[k],ids=[p[j],q[j],q[j+1],p[j+1]];
            M.face(trim,k?ids:ids.reverse(),j?brass:fire?gilt:cyan,{emissive:j?.51:.92});
          }
        }
        prev=row;edges=rims;
      }
    };
    for(const fire of [false,true]){
      for(const side of [-1,1])line(fire,side,false);
      if(!balcony)line(fire,1,true);
    }
    if(!lite){
      melt.vertexPigment=new Uint8Array(hot);
      frost.vertexPigment=new Uint8Array(ice);
      frost.chrome=.14;
    }
    return [finish(melt),finish(frost),finish(trim)];
  };
  // A wind-swept bed, shared between decks. The noise wraps at the edges,
  // from broad drifts down to grains. Bake the relief once at load time.
  const ashGrain=M.cachedSteps(function* (slice){
    const w=768,h=512,rand=BL.math.mulberry32(33201),c=canvas(w,h);
    const pixels=c.createImageData(w,h),ink=pixels.data,bed=new Float32Array(w*h);
    const lattice=new Float32Array(256*256);
    for(let i=0;i<lattice.length;i++)lattice[i]=rand()-.5;
    const noise=(x,y,n)=>{
      const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
      const a=i&(n-1),b=(i+1)&(n-1),p=(j&(n-1))*256,q=((j+1)&(n-1))*256;
      const tx=u*u*(3-2*u),ty=v*v*(3-2*v);
      return (1-ty)*(lattice[p+a]*(1-tx)+lattice[p+b]*tx)+ty*(lattice[q+a]*(1-tx)+lattice[q+b]*tx);
    };
    for(let j=0;j<h;j++){
      for(let i=0;i<w;i++){
        const x=i/w,y=j/h;
        const wind=noise(4*x,4*y,4),s=8*x+wind*.51,t=8*y+wind*1.21;
        const drift=noise(s,t,8),ripple=noise(s*2,t*4+drift*2,16);
        const rough=noise(64*x,64*y,64),dust=noise(256*x,256*y,256);
        const folded=Math.abs(noise(32*x+drift,32*y+wind,32)+.28*rough);
        const driftEdge=1-Math.abs(2*(t*3+drift*1.17-Math.floor(t*3+drift*1.17))-1);
        bed[j*w+i]=.49*drift+.21*ripple+.39*folded+.16*rough+.058*dust+.022*rand()+.13*driftEdge**3;
      }
      if(j%16===15)yield* BL.buildTasks.pause(slice);
    }
    for(let j=0;j<h;j++){
      for(let i=0;i<w;i++){
        const k=j*w+i,v=bed[k];
        const dx=v-bed[i?k-1:k+w-1],dy=v-bed[j?k-w:k+w*(h-1)];
        const grain=rand()-.5,pit=rand();
        const value=55+v*185+540*dx-792*dy+grain*55+(pit<.038?-61:pit>.975?91:0);
        ink[4*k]=value;ink[4*k+1]=value*.96;ink[4*k+2]=value*.93+6;ink[4*k+3]=255;
      }
      if(j%32===31)yield* BL.buildTasks.pause(slice);
    }
    c.putImageData(pixels,0,0);
    // Fine pumice gathers in patches, with a dark lee just under each grain.
    for(let i=0;i<250;i++){
      const x=12+rand()*(w-24),y=12+rand()*(h-24);
      for(let j=0;j<20;j++){
        const u=x+18*(rand()-.5),v=y+15*(rand()-.5),r=.3+rand()**4*1.9;
        c.fillStyle="#170f17a0";c.beginPath();c.arc(u,v,r,0,tau);c.fill();
        c.fillStyle="#d3c7bba0";c.fillRect(u-r*.56,v-r,r*1.13,r*.61);
      }
      if(i%50===49)yield* BL.buildTasks.pause(slice);
    }
    return c.canvas;
  });
  const ashSteps=function* (add,lite,slice,cx,lower,upper,half,front){
    const rand=BL.math.mulberry32(4689),bed=M.geometry(),grit=M.geometry();
    const w=half/2,d=(front-14)/3,n=lite?6:32,m=lite?4:24;
    // XY is the grain projection. Lay it flat with the relief below the
    // walking plane. The wind ridges stay shallow under the glass channels.
    let last;
    for(let i=0;i<=m;i++){
      const row=[];
      for(let j=0;j<=n;j++){
        const u=j/n,v=i/m;
        const drift=.021+.013*Math.sin(11*u+18*v)+.008*Math.sin(29*u-7*v);
        const depth=i && j && j<n && i<m?drift+.012*rand():0;
        row.push(M.pushVert(bed,u*w,v*d,-depth));
        if(i && j){
          const gray=lite?rgb(rand()<.5?"#342d2c":"#242129"):[255,255,255];
          M.face(bed,[last[j-1],last[j],row[j],row[j-1]],gray,{emissive:.63});
        }
      }
      last=row;
    }
    if(!lite)bed.imageSurface={rect:[0,0,w,d],canvas:yield* ashGrain.steps(slice),smooth:true};
    const ground=finish(bed);
    // Uneven windrows of lapilli catch the lava on their inner facets.
    // Keep the glass clean and the larger fragments against the skirting.
    const coal=["#0c0a0f","#21191c","#473737","#70605a","#df541e"].map(rgb);
    for(let i=0;i<(lite?62:570);i++){
      const sign=rand()<.5?-1:1,z=14.3+rand()*(front-14.6),t=(z-14)/31.84;
      const bank=2.14+.79*t*t,margin=.55+.24*t*t;
      const x=sign*(i%3?bank+(rand()<.5?-1:1)*(margin+.12+rand()**2*1.32):rand()*(half-.2));
      const gap=Math.abs(Math.abs(x)-bank)-margin;
      if(gap<.1)continue;
      const r=Math.min(.8*gap,.011+rand()**3*(z>front-1.4?.28:gap<.89?.23:.107));
      const h=r*(.16+.32*rand()),a=tau*rand(),row=[],crown=[];
      const stretch=.48+rand()*.99;
      for(let j=0;j<5;j++){
        const q=a+tau*(j+.22*rand())/5,dx=r*Math.cos(q),dz=r*stretch*Math.sin(q);
        row.push(M.pushVert(grit,x+dx,-.055,z+dz));
        crown.push(M.pushVert(grit,x+dx*(.4+.53*rand()),h*(.32+.68*rand()),z+dz*(.4+.52*rand())));
      }
      M.face(grit,[...crown].reverse(),coal[i%3],{emissive:.4});
      for(let j=0;j<5;j++){
        const lit=Math.cos(a+tau*(j+.5)/5)*sign*(Math.abs(x)-bank)<0;
        const c=lit && gap<.38 && rand()<.19?4:lit?2+i%2:i%2,k=(j+1)%5;
        M.face(grit,[row[k],row[j],crown[j],crown[k]],coal[c],{emissive:c===4?.93:.51});
      }
      if(i%112===111)yield* BL.buildTasks.pause(slice);
    }
    const scatter=finish(grit);
    for(const y of [lower,upper]){
      for(let i=0;i<4;i++)for(let j=0;j<3;j++)
        add(ground,cx-half+i*w,y,front-j*d).rotation.x=-pi/2;
      add(scatter,cx,y);
    }
  };
  // Keep the ceiling's mineral, refraction and glints. Across the much
  // wider deck, layer two finer cuts of the same ice into its top face.
  // Reflected edges meet even where the grain reverses.
  const floorIce=g=>{
    const surface=g.imageSurface;
    if(!surface)return;
    const image=new Image(),size=1024,c=canvas(3*size,size);
    c.fillStyle="#8c989c";c.fillRect(0,0,3*size,size);
    image.onload=()=>{
      for(let face=0;face<3;face++){
        c.save();
        c.translate((face+.5)*size,size/2);
        c.rotate(face*pi/2);
        c.drawImage(image,-size/2,-size/2,size,size);
        c.restore();
      }
      c.save();c.translate(2*size,0);
      for(const [n,opacity] of [[4,.54],[16,.47]]){
        if(n===16)c.globalCompositeOperation="overlay";
        c.globalAlpha=opacity;
        const step=size/n;
        for(let j=0;j<n;j++)for(let i=0;i<n;i++){
          c.save();c.translate((i+.5)*step,(j+.5)*step);
          c.scale(i%2?-1:1,j%2?-1:1);
          c.drawImage(image,-step/2,-step/2,step,step);c.restore();
        }
      }
      c.restore();surfaceMap.version++;
    };
    const surfaceMap={...surface,canvas:c.canvas,version:0};
    g.imageSurface=surfaceMap;
    image.src=BL.pokerIceMap;
  };
  // Fold the walk up the suite front. Local X follows the wall, Y is height,
  // Z points into the aisle. The two materials share every boundary vertex.
  const banks=function* (add,lite,slice,cx,lower,upper,clearance,rim){
    const rand=BL.math.mulberry32(13972),ice=M.geometry(),rock=M.geometry(),veins=M.geometry();
    const rimIce=M.geometry(),rimRock=M.geometry();
    const blues=["#295777","#487996","#6596b0","#86b4c7","#adcede"].map(rgb);
    const char=(lite?["#160f14","#302025","#493c39","#675149"]:["#665d65","#968585","#c4ac99","#ecceb8"]).map(rgb);
    const red=rgb("#bf330c"),flame=rgb("#ff741b"),cyan=rgb("#afffff");
    const step=lite?2:1;
    // Follow the same meandering freeze front around the corner. A second
    // shorter ripple breaks up the edge into tongues of ice and black scoria.
    const face=(g,a,b,c,color,e)=>{
      for(const side of [-1,1]){
        const point=p=>M.pushVert(g,side*(12.4-p[2]),p[1],p[0]);
        M.face(g,side>0?[point(a),point(b),point(c)]:[point(c),point(b),point(a)],color,{emissive:e});
      }
    };
    const facet=(a,b,c,balcony=false)=>{
      const x=(a[0]+b[0]+c[0])/3,y=(a[1]+b[1]+c[1])/3,d=(a[2]+b[2]+c[2])/3;
      const s=y-d,edge=x+2.4*Math.sin(1.46*s+.38*x)+1.03*Math.sin(3.1*s-.82*x)+.57*Math.cos(7*s+.6*x);
      const cold=edge<0,g=balcony?(cold?rimIce:rimRock):(cold?ice:rock);
      const k=Math.min(3,Math.floor(rand()*3+Math.min(1,d)*.8));
      const color=cold?blues[k+(edge<-.9?1:0)]:char[k];
      face(g,a,b,c,color,cold?.39:.57);
      if(lite || balcony || rand()>(cold?.024:.105))return;
      // A sliver of incandescent rock or exposed crystal along a fracture.
      const lift=p=>[p[0],p[1]+(d>.22?.002:0),p[2]+.002];
      const w=.012+.043*rand();
      const tip=a.map((v,i)=>(v+b[i])*(1-w)*.5+c[i]*w);
      face(veins,lift(a),lift(b),lift(tip),cold?cyan:rand()<.24?flame:red,.96);
    };
    // Exact knots land at the jambs and lintel. Leave the doorway clear,
    // and tuck the deep deposits against the wall behind the walking line.
    const xs=[],rows=[];
    const span=(list,a,b,n)=>{
      for(let i=0;i<n;i+=step)list.push(a+(b-a)*i/n);
    };
    span(xs,-14,-12,4);span(xs,-12,-4,14);span(xs,-4,-1.2,12);span(xs,-1.2,1.2,10);
    span(xs,1.2,4,12);span(xs,4,12,14);span(xs,12,14,4);xs.push(14);
    span(rows,-2.4,0,10);span(rows,0,3.25,8);span(rows,3.25,clearance,18);rows.push(clearance);
    let prev;
    for(let j=0;j<rows.length;j++){
      const h=rows[j],row=[];
      for(let i=0;i<xs.length;i++){
        const u=xs[i],edge=Math.abs(u),fixed=edge===14 || edge===12 || edge===1.2;
        const x=fixed?u:u+.155*(rand()-.5),atDoor=edge<=1.2;
        let y,d;
        if(h<0){
          d=-h;
          const bank=atDoor || edge>=12?0:Math.max(0,1.06-d*1.37);
          y=edge===14 || j===0?0:-.005-.056*rand()**2+bank*bank*(.17+.41*rand());
        }else{
          y=h===0?0:h===3.25 || h===clearance?h:h+.23*(rand()-.5);
          d=atDoor?.135:.136+.034*rand()**2;
          if(!h){
            if(atDoor || edge>=12)d=0;
            else y=.14+.13*rand();
          }
        }
        const p=[x,y,d];row.push(p);
        if(!i || !j)continue;
        const mid=Math.abs((xs[i-1]+u)/2);
        if(h>0 && (mid>12 || (mid<1.2 && h<=3.25)))continue;
        const a=prev[i-1],b=prev[i],c=p,e=row[i-1];
        if(rand()<.5){facet(a,b,c);facet(a,c,e);}
        else{facet(a,b,e);facet(b,c,e);}
      }
      prev=row;
      if(j%4===3)yield* BL.buildTasks.pause(slice);
    }
    // Only the upper gallery has paving between the walk and the oval.
    // Sweep half the rim, mirroring the return just like the walls.
    const quarter=rim.length/4;
    for(let i=-quarter;i<quarter;i++){
      const p=rim[(i+rim.length)%rim.length],q=rim[(i+1+rim.length)%rim.length];
      const a=[p.z,0,12.4+cx-p.x],b=[q.z,0,12.4+cx-q.x];
      const c=[q.outerZ,0,12.4+cx-q.outerX],d=[p.outerZ,0,12.4+cx-p.outerX];
      const mid=[(a[0]+b[0]+c[0]+d[0])/4,-.053*rand(),(a[2]+b[2]+c[2]+d[2])/4];
      facet(a,b,mid,true);facet(b,c,mid,true);facet(c,d,mid,true);facet(d,a,mid,true);
    }
    for(const g of [ice,rimIce])BL.pokerIce.frosted(BL.pokerIce.material(g,lite));
    if(!lite){
      const ash=yield* ashGrain.steps(slice),map=canvas(ash.width*3,ash.height);
      for(let i=0;i<3;i++)map.drawImage(ash,i*ash.width,0);
      rimRock.imageSurface=rock.imageSurface={canvas:map.canvas,atlas:true,atlasMin:[-12.4,-.12,-14],atlasMax:[12.4,clearance,14],rect:[0,0,1,1]};
    }
    add(finish(rimIce),cx,upper);add(finish(rimRock),cx,upper);
    const meshes=[finish(ice),finish(rock)];
    if(!lite)meshes.push(finish(veins));
    for(const y of [upper,lower])for(const g of meshes)add(g,cx,y);
  };
  // Broken pack ice. Keep the cut faces below the walking plane, with
  // the same refracting mineral as the ceiling. Both decks reuse the wings.
  const floorSteps=function* (add,lite,slice,cx,lower,upper,rim,half,rear,front,clearance){
    yield* banks(add,lite,slice,cx,lower,upper,clearance,rim);
    yield* ashSteps(add,lite,slice,cx,lower,upper,half,front);
    const rand=BL.math.mulberry32(13129),field=M.geometry();
    const blue=["#14324e","#195970","#437d9e","#4e92b7","#87c9df","#b4effa"].map(rgb);
    const stone=["#131722","#1d1b21","#271e23","#352328","#55291f","#8b391c"].map(rgb);
    const clamp=t=>Math.max(0,Math.min(1,t));
    const blend=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
    const cyan=rgb("#cbffff"),hot=rgb("#ff5713"),white=rgb("#fff4cd");
    const skin=g=>{
      if(!lite){
        BL.pokerIce.frosted(BL.pokerIce.material(g,false));
        if(g===field)floorIce(g);
      }
      return finish(g);
    };
    // A wandering melt line across both walks, centred on the change
    // from drifting ice to embers. The last dark cuts disappear into ash.
    const plate=(g,a,b,c)=>{
      const x=(a[0]+b[0]+c[0])/3,z=(a[1]+b[1]+c[1])/3;
      const edge=z+3.1*Math.sin(x*.82+z*.37)+1.64*Math.cos(x*2.1-z*.71);
      const heat=clamp(.51+edge*.10),cold=1-heat;
      const k=Math.floor(rand()*4);
      const shade=blend(blue[k+2],stone[k%3],heat);
      // The vault material selects frost by blue minus red. Keep the
      // intermediate facets inside its feathered range as the ash thickens.
      if(!lite && heat>0 && heat<1){
        const delta=49-12*heat;
        shade[0]=Math.max(0,shade[2]-delta);
        shade[2]=Math.round(shade[0]+delta);
        shade[0]=Math.round(shade[0]);
      }
      const top=lite?0:-.002-rand()*.024;
      const cuts=!lite && rand()<(z>11?.24:.72);
      const pts=[a,b,c],outer=[],inner=[];
      const inset=.11+.32*rand();
      for(const [u,v,h=0] of pts){
        outer.push(M.pushVert(g,u,h,v));
        if(cuts){
          const t=inset*(.3+rand());
          inner.push(M.pushVert(g,u+(x-u)*t,top,v+(z-v)*t));
        }
      }
      M.face(g,cuts?inner:outer,shade,{emissive:.31+.14*cold});
      if(!cuts)return;
      const light=blend(blue[1],hot,heat);
      for(let i=0;i<3;i++){
        const j=(i+1)%3;
        const face=blend(blue[(k+i)%5],stone[k%3],heat);
        M.face(g,[outer[i],inner[j],inner[i]],face,{emissive:.34});
        const bright=rand()<.21+.14*(1-Math.abs(heat*2-1));
        M.face(g,[outer[i],outer[j],inner[j]],bright?light:shade,{emissive:bright?.89:.42});
      }
    };
    // Triangles lean across the grain. Coincident edges descend to a
    // continuous bed, so the player never sees through the floor.
    const patch=function* (x0,x1,z0,z1,n,m){
      let prev;
      for(let i=0;i<=m;i++){
        const row=[];
        for(let j=0;j<=n;j++){
          const u=j && j<n?(rand()-.5)*.56:0,v=i && i<m?(rand()-.5)*.43:0;
          const z=z0+(z1-z0)*(i+v)/m;
          const h=i && i<m && j && j<n && !lite?-(.026+.19*rand()**2)*clamp((14-z)/13):0;
          row.push([x0+(x1-x0)*(j+u)/n,z,h]);
          if(!i || !j)continue;
          const a=prev[j-1],b=row[j-1],c=row[j],d=prev[j];
          if(rand()<.5){plate(field,a,b,c);plate(field,a,c,d);}
          else{plate(field,a,b,d);plate(field,b,c,d);}
        }
        prev=row;
        if(i%4===3)yield* BL.buildTasks.pause(slice);
      }
    };
    yield* patch(-half,half,rear,-14,lite?20:41,lite?7:19);
    for(const side of [-1,1])yield* patch(side<0?-half:12.4,side<0?-12.4:half,-14,14,lite?7:12,lite?10:23);
    // Carry the two channels round the glass. A broken, tapering core
    // threads each bank, ending inside the original lava spill at z=14.
    const seams=M.geometry(),ink=[],steps=lite?5:18;
    const pool=rgb("#054e78"),coal=rgb("#551201");
    const point=(x,z,tint)=>{
      ink.push(...tint);
      return M.pushVert(seams,x,.007,z);
    };
    const path=[[2.14,-14.12,0,-1],[6,-14.92,.08,-1],[10.18,-14.63,.28,-.96],
      [10.88,-13.81,.96,-.28],[11.18,-8,1,0],[10.61,-3,1,0],[11.03,2,1,0],
      [10.82,8,1,0],[10.91,13.71,.96,.28],[10.19,14.68,.28,.96],[6,14.95,.06,1],[2.14,14.17,0,1]];
    const n=(path.length-1)*steps;
    for(const side of [-1,1]){
      let prev;
      for(let i=0;i<=n;i++){
        const k=Math.min(path.length-2,Math.floor(i/steps)),f=i/steps-k;
        const [u,z,nx,dz]=path[k].map((a,j)=>a+(path[k+1][j]-a)*f);
        const d=rand()-.5,w=.019+.064*rand()**2,dx=side*nx;
        const x=u*side+dx*.37*d,Z=z+dz*.21*d;
        const heat=clamp(.5+.103*z+.09*d);
        const glow=heat<.5?blend(cyan,white,heat*2):blend(white,hot,heat*2-1);
        const bed=blend(pool,coal,heat),core=blend(glow,bed,rand()*.32);
        const row=[-w*(1.4+rand()),-w*.32,w*.47,w*(1.2+rand())].map((r,j)=>
          point(x+dx*r,Z+dz*r,j===0 || j===3?bed:core));
        if(prev)for(let j=0;j<3;j++){
          const ids=[prev[j],row[j],row[j+1],prev[j+1]];
          M.face(seams,side<0?ids.reverse():ids,j===1?glow:bed,{emissive:j===1?1:.73});
          if(!lite && j===1 && heat===1)seams.faces[seams.faces.length-1].water="magma";
        }
        if(!lite && i%4===1 && u>10.5 && Math.abs(z)<12){
          const reach=(rand()<.5?-1:1)*(.18+.31*rand());
          const along=.19+.31*rand(),X=x+dx*reach*.48;
          const a=point(X,Z+along*.6,core),b=point(X,Z+along*.6+.024,core);
          const tip=point(x+dx*reach,Z+along,bed);
          const branch=(ids)=>M.face(seams,dx*reach>0?ids:ids.reverse(),glow,{emissive:.88});
          branch([point(x,Z,core),point(x,Z+.052,core),b,a]);
          branch([a,b,tip]);
        }
        prev=row;
      }
    }
    if(!lite)seams.vertexPigment=new Uint8Array(ink);
    const ribbons=finish(seams);
    // Jagged ridges rise only within the sill. Leave both banks of
    // lifts and all of the open floor free of protruding crystals.
    const groups=[];
    for(const side of [-1,1])for(let i=0;i<10;i++){
      const t=(i+.4*rand())/10,x=side*(2+(half-10)*t),w=.42+1.3*rand();
      const h=(.2+1.76*t)*(.42+.72*rand()),z=rear+.18+.11*rand();
      const cluster=M.merge(BL.pokerIce.icicles([[-w/2,0,0],[w/2,0,0]],5+i%6,h,1257+i,lite));
      M.turnedZ(cluster,pi);
      const lean=side*(.17+.61*rand());
      for(let k=0;k<cluster.verts.length;k+=3)cluster.verts[k]-=lean*cluster.verts[k+1];
      groups.push(M.moved(cluster,x,-.07,z));
    }
    const ridge=skin(M.merge(...groups));
    yield* BL.buildTasks.pause(slice);
    const deck=skin(field);
    for(const y of [lower,upper]){
      add(deck,cx,y);add(ridge,cx,y);add(ribbons,cx,y);
      inlay(add,lite,cx,y);
      yield* BL.buildTasks.pause(slice);
      for(const part of confluence(lite,y===upper))add(part,cx,y);
    }
  };
  // Frost builds up under the waterline, breaking the straight reflection
  // across the crown. Keep the channel for the schools behind the block.
  const cornice=lite=>{
    const g=M.geometry(),rand=BL.math.mulberry32(32009);
    let prev;
    for(let j=0;j<=12;j++){
      const row=[];
      for(let i=-36;i<=36;i++){
        const x=i*1.02,z=-34.2-j*3;
        const h=1.45+.55*Math.cos(.6*x+j*.24)+.34*Math.sin(1.43*x-j*.4)+rand()*.68;
        row.push(M.pushVert(g,x,-h,z));
      }
      if(prev)for(let i=1;i<row.length;i++){
        const c=color(.41+.16*Math.sin(.66*i-j*.12)+.25*rand());
        M.face(g,[prev[i-1],row[i],prev[i]],c,{emissive:.78});
        M.face(g,[prev[i-1],row[i-1],row[i]],c,{emissive:.78});
      }
      prev=row;
    }
    return finish(BL.pokerIce.material(g,lite));
  };
  // The stream narrows to meet the underside of the frozen block. The
  // caustic ribbons and the chips between them ride the same rising helix.
  const column=()=>{
    const c=canvas(512,1024),rand=BL.math.mulberry32(3021);
    c.globalCompositeOperation="lighter";
    for(let j=0;j<180;j++){
      const x=rand()-.5,p=rand()*tau;
      const light=c.createLinearGradient(0,0,0,1024);
      light.addColorStop(0,"#deffff00");
      light.addColorStop(.14,"#87fcff");
      light.addColorStop(.57,j%3?"#39eaff":"#8774ff");
      light.addColorStop(1,"#029afa00");
      c.beginPath();
      for(let y=0;y<=1024;y+=8){
        const u=y/1024;
        c.lineTo(256+x*(96+405*u)+u*42*Math.sin(13*u+p)+32*Math.sin(u*8),y);
      }
      c.strokeStyle=light;c.lineWidth=.51+rand()**3*16;c.globalAlpha=.032+rand()**4*.18;c.stroke();
    }
    c.globalAlpha=1;
    bloom(c,256,130,152,"#55d8ffda");
    return sheet(c.canvas,13,24,"add");
  };
  const drift=(add,cx,lite)=>{
    const count=lite?38:256,rand=BL.math.mulberry32(33191);
    const chip=M.box({color:"#a9f9ff",emissive:1});
    for(let j=0;j<chip.faces.length;j++)chip.faces[j].color=color(.46+.11*j);
    const node=add(finish(chip)),data=new Float32Array(count*20),seed=new Float32Array(count*4);
    for(let j=0;j<seed.length;j++)seed[j]=rand();
    node.instanceData=data;node.instanceCount=count;node.instanceVersion=0;
    node.fixedInstanceCapacity=true;node.sightHidden=true;
    return (t,y,pulse)=>{
      for(let j=0;j<count;j++){
        const k=j*4,o=j*20,travel=seed[k]+t*(.057+.045*seed[k+1]),u=1-(travel-Math.floor(travel));
        const spin=t*.47+seed[k+2]*tau+u*5,orbit=(1.4+5.4*u)*(.34+.66*seed[k+1]);
        const q=spin*2.3,c=Math.cos(q),s=Math.sin(q);
        const size=(.033+.32*seed[k+3]**5)*Math.min(1,u*12,(1-u)*7)*(1+pulse*.55);
        data[o]=c*size;data[o+2]=-s*size;
        data[o+4]=s*size*.6;data[o+5]=size*.8;data[o+6]=c*size*.6;
        data[o+8]=s*size*.8;data[o+9]=-size*.6;data[o+10]=c*size*.8;
        data[o+12]=cx+orbit*Math.sin(spin);data[o+13]=y-3.1-u*17.5;
        data[o+14]=-57+orbit*Math.cos(spin);data[o+15]=data[o+16]=1;
      }
      node.instanceVersion++;
    };
  };
  const buildSteps=function* (add,lite,slice,cx){
    const y=-12.25;
    add(yield* cavern(lite,slice),cx,y-1.45);
    add(cornice(lite),cx);
    yield* BL.buildTasks.pause(slice);
    for(const above of [true,false]){
      add(teeth(lite,above),cx);
      yield* BL.buildTasks.pause(slice);
    }
    add(curtain(true),cx,y-3,-75);
    const veil=add(curtain(false),cx,y,-67);
    yield* BL.buildTasks.pause(slice);
    const current=drift(add,cx,lite),beam=lite?null:add(column(),cx,y-12,-57.9);
    const [stone,mark]=genesis(lite),ice=add(stone,cx,y,-57.6);
    ice.scale.x=ice.scale.y=ice.scale.z=.82;
    BL.scene.addChild(ice,BL.scene.createNode({geometry:mark}));
    const update=(t,pulse)=>{
      ice.rotation.y=-.35+.12*Math.sin(t*.22);
      ice.rotation.x=.19+.059*Math.sin(t*.35);
      ice.rotation.z=-.14+.058*Math.sin(t*.24);
      ice.position.y=y+.27*Math.sin(t*.47);
      current(t,ice.position.y,pulse);
      if(beam){
        beam.position.y=ice.position.y-12;
        beam.rotation.y=.16*Math.sin(.32*t);
        beam.smokeOpacity=.72+.12*Math.sin(t*1.17)+.16*pulse;
      }
      veil.position.x=cx+1.5*Math.sin(t*.13);
      veil.smokeOpacity=.61+.17*Math.sin(.43*t)+.2*pulse;
    };
    return update;
  };
  BL.pokerEmberGlacier=Object.freeze({buildSteps,floorSteps});
})();
