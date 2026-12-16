// Keep the centre of the shaft open below the pressure window.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,pi=Math.PI,tau=pi*2;
  const gold="#efaa4e",light="#ffdf91",dark="#16243a",bronze="#954c2f",blue="#28e6ee";
  const pack=(p,metal=0)=>{
    const g=M.merge(...p);g.fogPierce=1;g.castShadow=false;
    if(metal)g.tintedMetal=metal;
    return BL.pokerMarble.staticMesh(g);
  };
  const box=(x,y,z,w,h,d,color,e=.66)=>M.box({w,h,d,color,emissive:e,offset:{x,y,z}});
  const ring=(r,y,c,w=.09,n=40)=>M.moved(M.torus(r,w,c,.84,n,5),0,y,0);
  const rail=(a,b,w,c,e=.69)=>M.beam(...a,...b,w,c,e);
  const dot=(x,y,z,r,c,e=1)=>M.moved(M.lathe({profile:[[0,-r],[r,0],[0,r]],segments:6,color:c,emissive:e}),x,y,z);
  const drum=(x,y,z,r,h,c,e=.6,n=16)=>M.moved(M.lathe({profile:[[0,0],[r,0],[r,h],[0,h]],segments:n,color:c,emissive:e}),x,y,z);
  const mark=(r,c)=>{
    const g=M.geometry();BL.pokerFloor.coinMark(g,0,0,0,r,c);
    for(const f of g.faces)f.emissive=.98;
    return g;
  };
  const dial=(r,c)=>pack([drum(0,-.24,0,r,.24,dark),ring(r,.01,gold,.12),ring(r*.9,.02,c,.055),M.moved(mark(r*.75,c),0,.05,0)],.18);
  const block=()=>{
    const p=[M.bevelBox({w:3.7,h:3.7,d:3.7,bevel:.26,color:"#235064",emissive:.62})];
    for(const side of [-1,1])for(const z of [-1.69,1.69]){
      p.push(box(0,side*1.72,z,3.64,.21,.22,gold),box(side*1.72,0,z,.21,3.64,.22,gold),
        box(side*1.72,z,0,.22,.21,3.64,gold),dot(side*1.73,Math.sign(z)*1.73,1.72,.21,light));
    }
    for(const s of [-1,1]){
      const m=M.turnedX(mark(1.2,light),s*pi/2);
      if(s<0)M.turnedZ(m,pi);
      p.push(M.moved(m,0,0,s*1.88),M.moved(M.turnedX(ring(1.52,0,blue,.043),pi/2),0,0,s*1.9));
    }
    return pack(p,.36);
  };
  const sub=()=>{
    const p=[M.turnedZ(M.lathe({segments:18,profile:[[0,-3],[.47,-2.4],[1,-1.55],[1,1.57],[.81,2.11],[.27,2.46],[0,2.51]],
      color:t=>t<.3?bronze:t<.6?"#e49434":"#1d9bb0",emissive:.69}),-pi/2),box(0,1.12,0,1.23,.75,1.11,bronze),
      box(.24,1.72,0,.14,.56,.14,light),box(.44,1.99,0,.51,.14,.14,gold),
      M.prism([[-2.9,0],[-2.58,1.47],[-1.3,.4]],.24,bronze,.68)];
    for(const x of [-1.5,1.51,2.04])p.push(M.moved(M.turnedZ(ring(x>2?.79:1.01,0,gold,.08,18),pi/2),x,0,0));
    for(const s of [-1,1]){
      for(let i=-1;i<2;i++){
        p.push(M.moved(M.turnedX(ring(.28,0,light,.07,14),pi/2),i,0,s*.99),
          M.moved(M.turnedX(drum(0,0,0,.27,.08,blue,1),s*pi/2),i,0,s*.97));
      }
      p.push(box(-.78,-.41,s*1.2,1.52,.16,1.55,bronze),dot(1.88,-.45,s*.66,.155,light));
    }
    return pack(p,.46);
  };
  const temple=()=>{
    const p=[box(0,0,0,14,.45,6,"#345663"),box(0,7,0,13.6,.57,5,gold),
      box(0,7.6,0,11.8,.62,4,bronze),box(0,8.11,0,8.4,.53,3,gold)];
    for(let i=-3;i<=3;i++)if(i){
      const h=i===-2?3.56:6.8;
      p.push(drum(i*1.94,0,0,.53,h,"#386779"),drum(i*1.94,h-.55,0,.68,.52,gold),
        drum(i*1.94,.18,0,.74,.71,bronze),dot(i*1.94,1.1,-.52,.13,blue));
    }
    return pack(p,.17);
  };
  const wreck=()=>{
    const p=[rail([0,0,0],[1.5,10,0],.31,bronze),rail([-4,7,0],[5.5,6,0],.24,bronze)];
    for(let j=-6;j<=6;j++){
      const x=j*1.06,w=2.8*(1-(j/7)**2);
      for(const s of [-1,1])p.push(rail([x,-1,0],[x,j===-1?1:2.1,s*w],.25,gold));
      if(j!==2)p.push(box(x,1,0,1,.24,2*w,"#884839"));
    }
    for(const s of [-1,1])for(let i=0;i<3;i++)for(let j=-6;j<6;j++){
      const at=k=>[k*1.06,.22+i*.49,s*(1.3+i*.47)*(1-(k/7)**2)];
      if(j!==2 && j!==3)p.push(rail(at(j),at(j+1),.44,bronze));
    }
    return pack(p);
  };
  // A broken caldera seen through both rows of southern arches. Each ring grows
  // sideways faster than it deepens. Leave the shipping lane and whale tide open
  // in front of the near slope, with the summit framed by the central bay.
  const caldera=function* (add,cx,lite,slice){
    const rand=BL.math.mulberry32(210079),rock=M.geometry(),melt=M.geometry();
    const n=lite?34:108,steps=lite?6:16;
    const fire=["#6c211b","#bf3114","#fb490e","#ff8418","#ffbe43","#ffe898"].map(BL.math.hexToRgb);
    // Follow the same broken banks with the crust and incandescent core so no
    // ribbon floats off the surface when seen obliquely from a window seat.
    const courses=[-.9,-.69,-.37,-.084,.18,.51,.82];
    const peaks=[.63,1.15,1.73,2.88,1.26,2.04,.81];
    // Store across-stream position, downhill travel and stream identity
    // in the melt. The banks interpolate their heat and exposed ridges.
    const hot=[],cold=[];
    const vertex=(g,p)=>{
      if(g===melt){
        if(p.hot!==undefined)return p.hot;
        if(!lite)hot.push(Math.round((1+p.across)*127.5),Math.round(p.t*255),16+p.channel*32);
        return p.hot=M.pushVert(g,p.x,p.y,p.z);
      }
      if(p.cold!==undefined)return p.cold;
      if(!lite)cold.push(Math.min(255,Math.round(255*p.heat)),Math.round(255*p.exposure),0);
      return p.cold=M.pushVert(g,p.x,p.y,p.z);
    };
    const triangle=(a,b,c,band)=>{
      const lava=band>=0,g=lava?melt:rock;
      let color;
      if(lava){
        const k=band===1 || band===4?1:band===2 || band===3?3:0;
        color=fire[k+Math.floor(rand()*(k===3?3:2))];
      }else{
        const s=rand(),heat=(a.heat+b.heat+c.heat)/3;
        color=[9+14*s+108*heat,6+8*s+18*heat,11+9*s].map(Math.round);
      }
      M.face(g,[vertex(g,a),vertex(g,b),vertex(g,c)],color,{emissive:lava || !lite?1:.69});
      if(!lite)g.faces[g.faces.length-1].water=lava?"magmaFall":"basalt";
    };
    let last;
    for(let j=0;j<=n;j++){
      // The 17 m crater opens to a 208 m apron below the seabed.
      const t=j/n,w=8.5+95.5*Math.pow(t,1.12),depth=5.15+47.65*t*(.84+.16*t);
      const row=[],lines=[],bend=1.71*Math.sin(8*t)+.61*Math.sin(21*t);
      const point=(x,heat,across=0,channel=-1)=>{
        const bed=channel>=0,u=x/w,a=29*u+.79*Math.sin(9*t+u*7);
        const rib=Math.sin(a)+.46*Math.sin(2.68*a)+.24*Math.cos(6.8*a);
        const rough=bed?.055:.19+Math.min(.55,2*t);
        const levee=bed?.12*(1-across*across):(.4+1.44*Math.sin(pi*t))*rib+.48*heat;
        const y=-depth+levee+rough*(rand()-.5)-Math.abs(u)*(.97+4.68*t);
        const z=82+5*u*u-3.4*t+.34*Math.sin(t*19)+rough*(rand()-.5)-(bed?.1:.55)*rib;
        row.push({x:x+bend,y,z,t,across,channel,exposure:.5+.24*rib,heat:heat+.49*Math.exp(-t*10),band:-1});
      };
      // Let the middle streams spread on two shelves. Reserve room for the
      // smaller runs at the summit so the banks never fold over each other.
      const high=(t-.43)/.105,low=(t-.74)/.12,shelf=Math.exp(-high*high)+.83*Math.exp(-low*low);
      let span=.04;
      for(let i=0;i<courses.length;i++){
        const phase=i*4.37;
        const fork=i===3?.105*Math.sin(t*8):.053*Math.sin(12*t+phase);
        const drift=w*(courses[i]+fork)+Math.min(1,4*t)*(1.01*Math.sin(t*25+phase)+.29*Math.sin(77*t+phase));
        const wide=i===3?.68:i===2 || i===4?.4:.16;
        const r=peaks[i]*(.67+.16*Math.sin(26*t+phase)+rand()*.078+wide*shelf*.71)*(.78+t);
        lines.push({x:drift,r});
        span+=2*r+.04;
      }
      let bank=-w+.04;
      for(const line of lines){
        span-=line.r+.04;
        line.x=Math.max(bank+line.r,Math.min(w-span,line.x));
        bank=line.x+line.r+.04;
        span-=line.r;
      }
      let left=-w;
      for(let i=0;i<=lines.length;i++){
        const line=lines[i],right=line?line.x-line.r:w;
        for(let k=0;k<steps;k++){
          const f=(k+(k?.67*(rand()-.5):0))/steps;
          const glow=Math.exp(-Math.min(i?f:1,line?1-f:1)*(right-left)*.58);
          point(left+f*(right-left),glow);
        }
        if(!line){point(w,0);break;}
        let band=0;
        for(const d of [-1,-.72,-.37,0,.33,.68,1]){
          point(line.x+d*line.r,1,d,i);
          row[row.length-1].band=d===1?-1:band++;
        }
        left=line.x+line.r;
      }
      if(last){
        for(let k=1;k<row.length;k++){
          const a=last[k-1],b=last[k],c=row[k],d=row[k-1];
          triangle(a,b,c,a.band);triangle(a,c,d,a.band);
        }
      }else{
        // The far rim catches the light from the vent above the nearer lip.
        const rim=row.map(p=>({x:p.x,y:-2.18+.39*Math.sin(1.6*p.x)-.036*p.x*p.x,z:88,heat:.86,exposure:.69,across:p.x/8.5,channel:3,t:0}));
        for(let k=1;k<row.length;k++){
          const a=row[k-1],b=row[k],c=rim[k-1],d=rim[k];
          const band=a.band;
          triangle(a,c,d,band);triangle(a,d,b,band);
        }
      }
      last=row;
      if((j&7)===7)yield* BL.buildTasks.pause(slice);
    }
    if(!lite){
      rock.vertexPigment=new Uint8Array(cold);
      melt.vertexPigment=new Uint8Array(hot);
    }
    rock.castShadow=melt.castShadow=false;
    rock.fogPierce=melt.fogPierce=1;
    add(BL.pokerMarble.staticMesh(rock),cx);
    yield* BL.buildTasks.pause(slice);
    const core=add(BL.pokerMarble.staticMesh(melt),cx);
    yield* BL.buildTasks.pause(slice);
    const vents=[],spray=[];
    for(let i=0;i<(lite?16:70);i++){
      const a=rand()*tau,r=rand()**.5;
      spray.push(dot(4.87*Math.cos(a)*r,rand()*3.72,1.8*Math.sin(a)*r,.025+rand()**3*.094,
        i%3?"#ff8e34":"#ffe9a4",1));
    }
    const gas=pack(spray);
    for(let j=0;j<3;j++)vents.push(add(gas,cx,-5.8,79,j*tau/3));
    const update=t=>{
      core.glow=1+.06*Math.sin(t*1.31)+.035*Math.cos(t*2.57);
      for(let j=0;j<vents.length;j++){
        const v=vents[j],u=(t*.24+j/3)%1;
        v.position.y=-6+u*1.36;
        v.scale.y=.12+.88*Math.sin(pi*u);
        v.rotation.y=j*tau/3+t*.18;
        v.scale.x=.87+u*.61;
        v.glow=.6+.4*Math.sin(pi*u);
      }
    };
    return {rock,vents,update};
  };
  const buildSteps=function* (add,lite,slice){
    const rand=BL.math.mulberry32(20090103),cx=-6;
    const abyss=[],machinery=[],steam=[],links=[];
    // Cut out the bottom of the sea itself so the central pressure glass looks down to Genesis.
    for(const [x,z,w,d] of [[cx-64,6,96,168],[cx+64,6,96,168],[cx,-48,32,60],[cx,54,32,72]])
      abyss.push(box(x,-52.5,z,w,.62,d,"#071938",.91));
    const wall=M.lathe({profile:[[17,-50],[15,-63],[18,-83],[14,-97],[0,-97]],segments:32,
      color:t=>t<.32?"#0a2345":t<.62?"#081433":"#030c20",emissive:.95});
    abyss.push(M.moved(wall,cx,0,0));
    for(let j=0;j<42;j++){
      const a=tau*j/42,x=cx+16*Math.cos(a),z=16*Math.sin(a),h=rand()*17;
      abyss.push(M.moved(M.lathe({profile:[[3,-96],[3.5,-69],[2.1,-57],[2,-55+h],[.27,-51+h]],
        segments:6,color:t=>t<.45?"#0b1e37":t<.74?"#123953":"#23566c",emissive:.82}),x,0,z));
      for(let k=0;k<7;k++){
        const r=12.5+rand(),u=a+rand()*.1;
        abyss.push(dot(cx+r*Math.cos(u),-60-rand()*27,r*Math.sin(u),.043+rand()*.14,k%2?"#40eaea":"#b073ff"));
      }
    }
    for(let i=0;i<6;i++){
      const y=-34-i*10;
      abyss.push(M.moved(ring(12.35,y,i%2?gold:blue,.088,64),cx,0,0));
      for(let j=0;j<12;j++){
        const a=j*tau/12;
        abyss.push(dot(cx+12.3*Math.cos(a),y,12.3*Math.sin(a),.24,light));
      }
    }
    add(pack(abyss));yield* BL.buildTasks.pause(slice);
    const rune=dial(7.4,light),coin=add(rune,cx,-91);
    coin.rotation.y=pi;
    const stone=temple(),ruin=wreck(),ship=sub();
    add(stone,cx,-89,11,pi);add(stone,1,-42,67,pi,.84,.84);
    add(ruin,-13,-41,67,.27).rotation.z=-.21;
    // The port-side wreck rests on a basalt shelf, its lost cargo visible
    // just below the sill of the Sunken Crown.
    const keel=add(ruin,-48,-25.5,0,pi/2-.31,1.47,1.47);
    keel.scale.y=1.11;keel.rotation.z=.14;
    const hoard=[drum(-48,-48,0,8.34,21,"#19384e",.53,12)];
    for(const z of [-4,3]){
      hoard.push(box(-42,-26.34,z,1.41,.97,2.45,"#773825"),
        box(-42,-25.81,z,1.45,.106,2.49,gold),box(-42.61,-25.22,z,.22,1.26,2.49,bronze));
      for(const s of [-1,1])hoard.push(box(-41.25,-26.33,z+s*.83,.09,1.01,.14,gold),
        box(-42.45,-25.24,z+s*.83,.11,1.34,.15,gold));
      for(let j=0;j<19;j++)hoard.push(dot(-42+.47*Math.cos(j*2.7),-25.64+.14*Math.sin(j),z+.88*Math.sin(j*2.7),.199,j%4?gold:blue));
    }
    add(pack(hoard,.35));
    const survey=add(ship);
    const sanctuary=add(dial(2.9,gold),cx,-85.5,10.1,pi);sanctuary.rotation.x=pi/2;
    const link=block(),chain=[];
    for(let j=0;j<10;j++){
      const angle=.66+j*.49,x=cx+9.4*Math.cos(angle),y=-32.5-j*5.38,z=9.4*Math.sin(angle);
      links.push(add(link,x,y,z,pi*1.5-angle));
      if(j){
        const p=links[j-1].position;
        for(const s of [-1,1])chain.push(rail([p.x+s*.36,p.y,p.z],[x+s*.36,y,z],.3,gold));
        chain.push(dot((p.x+x)/2,(p.y+y)/2,(p.z+z)/2,.51,blue));
      }
    }
    add(pack(chain,.41));
    yield* BL.buildTasks.pause(slice);
    const volcano=yield* caldera(add,cx,lite,slice);
    for(let j=0;j<12;j++){
      const x=cx+(j<6?-1:1)*(13+rand()*14),z=57+rand()*13,y=-42+rand()*7;
      machinery.push(drum(x,-52,z,1.47,y+52,"#263952"),drum(x,y,z,1.2,.25,"#ff5935",.99),
        drum(x,y+.26,z,.76,.16,"#ffce65",1));
      const gas=[];
      for(let k=0;k<22;k++)gas.push(dot(rand()*1.79-.89,k*.37,rand()*1.76-.88,.04+.16*rand(),k%3?"#76d6d9":"#ff9853"));
      const plume=add(pack(gas),x,y,z);steam.push({plume,y});
    }
    // The crabs move along the ledges east of the southern glass.
    for(let j=0;j<4;j++){
      const x=15+j*4,z=50.5+j*.86;
      machinery.push(drum(x,-52,z,2.29,24.1,"#104668",.81,9),drum(x,-28,z,2.35,.1,"#259096",.69,9));
    }
    add(pack(machinery));yield* BL.buildTasks.pause(slice);
    // Rounded piles of basalt, coral fans and a tilted lantern mast anchor the wreck and ruins.
    const drift=[],floor=drum(0,-11,0,1,10,"#0f3050",.74,11);
    for(const [x,z] of [[-13,67],[1,67]]){
      const foot=add(floor,x,-40.95,z,0,7.7,4.7);
      foot.scale.y=.98;
      for(let k=0;k<24;k++){
        const a=tau*k/24,u=x+Math.cos(a)*6.87,v=z+Math.sin(a)*3.47,h=.62+rand()*.84;
        drift.push(M.moved(M.lathe({segments:7,profile:[[1.4,-3],[1.58,-.5],[.85,h*.83],[0,h]],
          color:k%3?"#184564":"#276487",emissive:.76}),u,-42.6,v));
        for(let i=0;i<4;i++){
          const tip=[u+rand()*1.5-.75,-42+h+rand(),v+rand()-.5];
          drift.push(rail([u,-42,v],tip,.084,k%2?"#df4765":"#9d7bf2"),dot(...tip,.098,k%2?light:blue));
        }
      }
    }
    for(let i=0;i<16;i++){
      const a=tau*i/16;
      drift.push(dot(-6+8.1*Math.cos(a),-90.82,8.1*Math.sin(a),.18,blue));
    }
    add(pack(drift));
    const subs=[add(ship),add(ship)];
    const ripple=pack([ring(1,0,light,.019,96),ring(.94,-.08,gold,.007,96)]);
    const wave=add(ripple,cx,-27.49,0);
    const update=(t,age,calm)=>{
      volcano.update(t);
      for(let i=0;i<steam.length;i++){
        const {plume,y}=steam[i],u=(t*.42+i*.13)%1;
        plume.position.y=y+u*.39;plume.rotation.y=t*.25+i;plume.glow=.81+.17*Math.sin(6.28*u);
      }
      for(let i=0;i<2;i++){
        const a=t*.053+i*pi,p=subs[i].position;
        p.x=cx+34*Math.sin(a);p.z=68+2*Math.cos(a);p.y=-18-i*9+.89*Math.sin(3*a);
        subs[i].rotation.y=Math.atan2(2*Math.sin(a),34*Math.cos(a));
      }
      const course=t*tau/72;
      survey.position.x=35.8+3.4*Math.cos(course);
      survey.position.y=-17.79+.57*Math.sin(course*2);
      survey.position.z=23*Math.sin(course);
      survey.rotation.y=Math.atan2(-23*Math.cos(course),-3.4*Math.sin(course));
      wave.visible=!calm && age>=6 && age<10;
      if(wave.visible)wave.scale.x=wave.scale.z=1+(age-6)*14;
      const head=links[0],k=calm?1:Math.min(1,Math.max(0,(age-10)/5));
      head.position.y=-32.5-(k<1?4*Math.sin(pi*k):0);
      head.rotation.y=1.5*pi-.66+k*tau;
      for(let i=0;i<links.length;i++)links[i].glow=age>=10 && age<20 && (calm || Math.abs(age-11-i*.64)<.66)?2.3:1;
    };
    return {links,update,subs,volcano,wave,coin,survey};
  };
  BL.pokerOceanModels=Object.freeze({buildSteps});
})();
