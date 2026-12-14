// The open shaft sits below the existing pressure window. The dive follows its
// axis, so all the heavy scenery stays outside the central seven metre radius.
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
  const dome=lite=>{
    const p=[drum(0,-37,0,4.8,37,"#113656"),drum(0,-.3,0,5.4,.6,bronze),
      M.lathe({segments:32,profile:[[5,0],[4.77,1.5],[3.94,3],[2.1,4.55],[0,5.1]],
        color:t=>t<.2?"#14728e":t<.5?"#29819a":"#55b7b2",emissive:.61}),ring(5,0,light),ring(4.04,3,gold),ring(2.14,4.55,gold),
      drum(0,4.95,0,.26,1.6,gold),dot(0,6.7,0,.32,light)];
    for(let j=0;j<16;j++){
      const a=j*tau/16,at=(r,y)=>[r*Math.cos(a),y,r*Math.sin(a)];
      for(let i=0;i<7;i++){
        const tip=k=>at(5.07*Math.cos(k*pi/14),5.09*Math.sin(k*pi/14));
        p.push(rail(tip(i),tip(i+1),.113,gold));
      }
      p.push(rail(at(4.85,0),at(4.85,-16),.21,bronze));
      if(!lite)for(let k=0;k<6;k++)p.push(dot(...at(4.93,-1.2-1.42*k),.17,(k+j)%4?light:blue));
    }
    for(let k=0;k<6;k++)p.push(ring(4.89,-.57-k*2.85,gold,.14));
    return pack(p,.28);
  };
  // The beacons narrow into an open lantern. The aperture lets the shoals
  // show through and keeps the high skyline clear of the surface.
  const beacon=()=>{
    const p=[M.lathe({segments:16,profile:[[4.4,-38],[3.6,-9],[2.3,-3],[3.8,-.7],[3.8,0],[0,0]],
      color:t=>t<.4?"#0c3450":"#146378",emissive:.68}),
      M.lathe({segments:16,profile:[[3.9,5],[3.1,5.4],[1.6,6.6],[.72,8.2],[.22,10.2],[0,11]],
        color:t=>t<.4?"#247681":"#62c5b0",emissive:.77}),
      ring(3.8,0,gold,.21),ring(3.9,5,gold,.19),ring(2.4,-3,blue),ring(3.63,-9,bronze,.28),
      drum(0,0,0,.76,5,"#f78032",.93),drum(0,1,0,.79,3,light,.99),dot(0,10.6,0,.35,light)];
    for(let j=0;j<8;j++){
      const a=j*pi/4,at=(r,y,u=0)=>[r*Math.cos(a+u),y,r*Math.sin(a+u)];
      p.push(rail(at(3.65,-9),at(2.36,-3),.17,bronze),rail(at(3,0),at(3,3),.23,gold),
        rail(at(3,3),at(3,4.88,pi/8),.17,light),rail(at(3,3),at(3,4.88,-pi/8),.17,light),
        rail(at(3.9,5),at(1.68,6.64),.14,gold),rail(at(1.68,6.64),at(.25,10.2),.1,gold));
    }
    return pack(p,.28);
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
  const buildSteps=function* (add,lite,slice){
    const rand=BL.math.mulberry32(20090103),cx=-6;
    const abyss=[],machinery=[],steam=[],links=[],gates=[],rays=[];
    // Cut out the bottom of the sea itself so the central pressure glass looks down to Genesis.
    for(const [x,z,w,d] of [[-56,6,68,168],[44,6,68,168],[cx,-48,32,60],[cx,54,32,72]])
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
    const halo=[],stud=pack([dot(0,0,0,.125,blue)]);
    for(let j=0;j<21;j++){
      const a=tau*j/21;
      halo.push(add(stud,cx+3.19*Math.sin(a),-85.5+3.19*Math.cos(a),9.91));
    }
    const door=pack([box(0,0,0,3.17,7,.36,bronze),...[-1,0,1].map(i=>box(i*1.23,0,-.22,.11,7,.16,gold))]);
    for(const s of [-1,1])gates.push(add(door,cx+s*1.6,-85.4,9.53));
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
    const city=dome(lite),tower=beacon(),turbines=[],rotor=[];
    // A rotating escapement around a stationary coin. Sweep the spokes back
    // and leave the water visible between them, even from the lower promenade.
    for(let i=0;i<21;i++){
      const a=i*tau/21,at=(r,u)=>[r*Math.cos(a+u),r*Math.sin(a+u),0];
      rotor.push(rail(at(2.2,0),at(4.8,.29),.12,i%3?gold:blue),
        rail(at(4.8,.29),at(5.54,.32),.24,bronze),dot(...at(5.54,.32),.14,light));
    }
    for(const r of [2.28,4.8,5.19])rotor.push(M.turnedX(ring(r,0,r===4.8?blue:gold,.12,64),pi/2));
    const wheel=pack(rotor,.36);
    const heights=[-23,-30,-16,-28,-29,-19,-26,-14,-24],depths=[86,80,84,88,82,86,80,83,87];
    for(let k=0;k<heights.length;k++){
      const x=cx+(k-4)*11.6,y=heights[k],z=depths[k];
      if(k===4){
        machinery.push(drum(x,-53,z,5.8,24,"#104057"),drum(x,y,z,6,.67,bronze),drum(x,y+.67,z,5.9,.18,light));
        for(const s of [-1,1])machinery.push(rail([x+s*4,y,z],[x+s*6,y+6.5,z],.62,bronze),
          rail([x+s*6,y+6.5,z],[x,y+6.5,z],.46,gold),dot(x+s*6,y+6.5,z,.49,blue));
        turbines.push(add(wheel,x,y+6.5,z-.7));
        const hub=add(dial(2.21,gold),x,y+6.5,z-1.1,pi);hub.rotation.x=pi/2;
      }else if(k===2 || k===5 || k===7)add(tower,x,y,z);
      else{
        add(city,x,y,z,k*.6);
        if(k===0 || k===6){
          const n=add(wheel,x,y-5,z-5.5);
          n.scale.x=n.scale.y=.52;turbines.push(n);
        }
      }
      if(!k)continue;
      const h=heights[k-1]-2,d=depths[k-1];
      const cable=t=>[x-11.6*(1-t),h+(y-2-h)*t-4.6*Math.sin(t*pi),d+(z-d)*t];
      for(let i=0;i<10;i++){
        const a=cable(i*.1),b=cable((i+1)*.1);
        machinery.push(rail(a,b,.19,gold),rail(a,[a[0],-35,a[2]],.089,bronze),dot(...a,.15,light));
      }
      machinery.push(rail([x-11.6,-35,d],[x,-35,z],.63,bronze));
    }
    yield* BL.buildTasks.pause(slice);
    for(let j=0;j<12;j++){
      const x=cx+(j<6?-1:1)*(13+rand()*14),z=57+rand()*13,y=-42+rand()*7;
      machinery.push(drum(x,-52,z,1.47,y+52,"#263952"),drum(x,y,z,1.2,.25,"#ff5935",.99),
        drum(x,y+.26,z,.76,.16,"#ffce65",1));
      const gas=[];
      for(let k=0;k<22;k++)gas.push(dot(rand()*1.79-.89,k*.37,rand()*1.76-.88,.04+.16*rand(),k%3?"#76d6d9":"#ff9853"));
      const plume=add(pack(gas),x,y,z);steam.push({plume,y});
    }
    // Low ledges support the scuttling residents below the southern glass.
    for(const s of [-1,1])for(let j=0;j<4;j++){
      const x=s*(15+j*4),z=50.5+j*.86;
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
    const robot=pack([box(0,0,0,1.8,1,1.35,gold),box(0,.1,-.76,1.42,.28,.22,blue,1),
      ...[-1,1].flatMap(s=>[rail([s*.71,0,0],[s*1.34,-.81,-.6],.21,bronze),dot(s*1.34,-.81,-.6,.21,light)])]);
    const bots=[add(robot),add(robot),add(robot)],subs=[add(ship),add(ship)];
    const beam=M.lathe({profile:[[2.7,-13],[.12,0]],segments:12,color:"#a6f6ff",emissive:.96});
    beam.glassOpacity=.071;beam.glassGrazing=0;beam.fogPierce=1;beam.castShadow=false;
    for(let i=0;i<4;i++)rays.push(add(beam,cx+(i-1.5)*17,-13,72));
    const ripple=pack([ring(1,0,light,.019,96),ring(.94,-.08,gold,.007,96)]);
    const wave=add(ripple,cx,-27.49,0);
    // A descending pair of echo arcs at each embarkation point.
    const echoes=[];
    for(const r of [.52,.92,1.32]){
      const pt=a=>[r*Math.cos(a),0,r*Math.sin(a)];
      for(let i=0;i<18;i++){
        const a=.24*pi+i*.52*pi/18;
        echoes.push(rail(pt(a),pt(a+.52*pi/18),.034,r<1?light:blue,.94));
      }
    }
    const sounder=pack(echoes);
    for(const y of [-14.4,-27.6])add(sounder,cx,y+.038,40.56);
    const update=(t,age,unlock,calm,signals)=>{
      for(let j=0;j<halo.length;j++)halo[j].visible=!!(signals>>j&1);
      sanctuary.glow=1+unlock*.35;
      for(let i=0;i<turbines.length;i++)turbines[i].rotation.z=t*(i%2?.29:-.33);
      for(let i=0;i<steam.length;i++){
        const {plume,y}=steam[i],u=(t*.42+i*.13)%1;
        plume.position.y=y+u*.39;plume.rotation.y=t*.25+i;plume.glow=.81+.17*Math.sin(6.28*u);
      }
      for(let i=0;i<bots.length;i++){
        const a=t*.21+i*2.12,p=bots[i].position;
        p.x=cx+22*Math.sin(a);p.y=-29+2.6*Math.cos(a*3);p.z=68+i;
        bots[i].rotation.z=.15*Math.cos(a*3);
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
      for(let i=0;i<rays.length;i++)rays[i].rotation.z=.72*Math.sin(.29*t+i);
      gates[0].position.x=cx-1.6-unlock*3.47;gates[1].position.x=cx+1.6+unlock*3.47;
      wave.visible=!calm && age>=6 && age<10;
      if(wave.visible)wave.scale.x=wave.scale.z=1+(age-6)*14;
      const head=links[0],k=calm?1:Math.min(1,Math.max(0,(age-10)/5));
      head.position.y=-32.5-(k<1?4*Math.sin(pi*k):0);
      head.rotation.y=1.5*pi-.66+k*tau;
      for(let i=0;i<links.length;i++)links[i].glow=age>=10 && age<20 && (calm || Math.abs(age-11-i*.64)<.66)?2.3:1;
    };
    return {links,update,gates,subs,bots,turbines,wave,coin,halo,survey};
  };
  BL.pokerOceanModels=Object.freeze({buildSteps});
})();
