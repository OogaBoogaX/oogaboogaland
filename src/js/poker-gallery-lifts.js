// Twin banks on the public promenade. Coordinates are in hall metres.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene;
  const upper=-14.4,lower=-27.6,levels=[.04,upper,lower];
  const names=["Casino","Upper Gallery","Aquarium Lounge"];
  const edge=30.4,far=45.4,front=-22.14,rear=-40,back=-46.6,soffit=-.36;
  const shells=Object.freeze([-1,1].map(side=>Object.freeze({
    x0:side<0?-12-far:edge,x1:side<0?-12-edge:far,z0:back,z1:front
  })));
  const local=x=>x<0?-12-x:x;
  const inBank=(x,z)=>z<=front && z>=back && local(x)>=edge && local(x)<=far;
  const stop=y=>Math.abs(y-.04)<.48?0:Math.abs(y-upper)<.48?1:Math.abs(y-lower)<.48?2:-1;
  // Both galleries overlap the doors by a body radius so a diagonal step has support.
  const heightAt=(x,z,y)=>{
    if(z<rear || z>front)return -Infinity;
    const i=stop(y),q=local(x);
    if(i<0 || q>far)return -Infinity;
    if(i===0)return q>=24.85 ? .04:-Infinity;
    if(q>=edge)return levels[i];
    return q>=17.4 && z<=(q<=23.4?-33.2:-34)?levels[i]:-Infinity;
  };
  const supported=(x,z,y)=>heightAt(x,z,y)!==-Infinity || y>-.28 &&
    (z>front || z<rear) && BL.pokerTerrace.promenadeClear(x,z,x,z,0);
  const clear=(ax,az,bx,bz,y,r)=>{
    const steps=Math.ceil(Math.hypot(bx-ax,bz-az)/.16)||1;
    for(let i=1;i<=steps;i++){
      const x=ax+(bx-ax)*i/steps,z=az+(bz-az)*i/steps;
      if(!supported(x-r,z,y) || !supported(x+r,z,y) || !supported(x,z-r,y) || !supported(x,z+r,y))return false;
    }
    return true;
  };
  const ceilingAt=(x,z,y)=>{
    if(local(x)>=edge || local(x)<17.4 || z<rear || z> -34)return Infinity;
    const floor=y<upper-.48?lower:upper;
    return y>=floor-.48 && y<floor+3.2?floor+3.2:Infinity;
  };
  // A four-metre orbit can put the eye behind the mullions at the
  // elbow. Follow the inside of the glass and duck under the nameplate.
  const passageView=(p,y,margin)=>{
    const q=local(p.x),pad=.21+margin;
    if(q>edge+pad || p.z> -33.2)return;
    if(q<17.4+pad)p.x=p.x<0?-12-17.4-pad:17.4+pad;
    p.z=Math.max(rear+pad,p.z);
    const lintel=2.36+Math.max(0,Math.abs(q-27.08)-.35)*.42;
    p.y=Math.min(p.y,y+Math.min(2.94,lintel)-margin);
  };
  const doorwayView=(a,p,y,margin)=>{
    if(a.z<rear || Math.min(a.z,p.z)>-33.2 || Math.max(a.z,p.z)>-28 || stop(y)<1 ||
      Math.max(Math.abs(local(a.x)-20.4),Math.abs(local(p.x)-20.4))>3-margin)return false;
    p.z=Math.max(p.z,a.z-4);
    passageView(p,y,margin);
    p.y=BL.math.clamp(p.y,y+margin,y+3.2-margin);
    return true;
  };
  const clampView=(a,p,y,margin)=>{
    const d=Math.hypot(p.x-a.x,p.z-a.z);
    if(d>4){p.x=a.x+(p.x-a.x)*4/d;p.z=a.z+(p.z-a.z)*4/d;}
    if(local(a.x)<edge && a.z<=-34){
      // Release the eye progressively as it swings past either jamb.
      const q=local(p.x),pad=.21+margin;
      const opening=Math.max(0,23.4-pad-q,q-edge-pad);
      p.z=Math.min(p.z,-34-pad+opening*2);
      passageView(p,y,margin);
    }
    p.y=BL.math.clamp(p.y,y+margin,y+3.2-margin);
  };

  // Each car spans 7 by 6 metres. Four rows of five standing places;
  // separate exit strips let the next group gather by the doors.
  const pitch=7.5,centre=i=>edge+pitch*(i+.5),carZ=rear-3.25;
  const slotX=i=>(i%5-2)*1.32,slotZ=i=>carZ+(Math.floor(i/5)-1.5)*1.32;
  const brass="#bf864c",gilt="#ecbc72",enamel="#113338",iron="#24313d",lamp="#ffdf99",aqua="#59e1cd";
  const mesh=(parts,glass=false)=>{
    const g=BL.pokerMarble.staticMesh(M.merge(...parts));g.castShadow=false;
    if(glass){g.glassOpacity=.13;g.glassGrazing=.27;}
    return g;
  };
  const box=(x,y,z,w,h,d,color,e=.42)=>M.box({w,h,d,color,emissive:e,offset:{x,y,z}});
  const beam=M.beam;
  // Cut stone inlays, shared by both banks. Keep every pattern flush
  // with the paving so the entire landing stays open for a crowd.
  const jade="#177472",pearl="#f7e5b4",bronze="#905834",ink="#0a232f";
  const stone=["#bcab91","#c3b199","#bca991","#c8b79c"];
  const finishes=[
    {stone,jade,enamel,gilt,brass,aqua,panes:["#0b3846","#1b6365","#248786","#134d5b"]},
    {stone:["#94b4aa","#a7c6bc","#9fbaaf","#a5bdb4"],jade:"#248783",enamel:"#103946",
      gilt:"#f4d699",brass:"#c19857",aqua:"#89ffe0",panes:["#114556","#217e80","#79daca","#258e99"]},
    {stone:["#596b87","#627697","#536886","#637691"],jade:"#275992",enamel:"#101f40",
      gilt:"#ffaf74",brass:"#d8804d",aqua:"#7edfff",panes:["#193361","#2351a1","#51addb","#366eae"]}
  ];
  const pavements=finishes.map(({stone,jade,enamel,gilt,brass,aqua},floor)=>M.cached(()=>{
    const g=M.geometry(),tau=2*Math.PI;
    const tile=(h,color,e,...points)=>{
      const ix=points.map(([x,z])=>M.pushVert(g,x,h,z));
      const [a,b,c]=points;
      if((b[0]-a[0])*(c[1]-a[1])>(b[1]-a[1])*(c[0]-a[0]))ix.reverse();
      M.face(g,ix,BL.math.hexToRgb(color),{emissive:e});
    };
    const rect=(x,z,w,d,h,c,e)=>tile(h,c,e,[x-w,z-d],[x+w,z-d],[x+w,z+d],[x-w,z+d]);
    const point=(x,z,t,r)=>[x+Math.sin(t)*r,z-Math.cos(t)*r];
    const band=(x,z,a,b,r,s,h,c,e)=>tile(h,c,e,point(x,z,a,r),point(x,z,b,r),point(x,z,b,s),point(x,z,a,s));
    // A border of lozenges around the stone field.
    const depth=front-rear;
    for(let i=0;i<10;i++)for(let j=0;j<12;j++)
      rect((i-4.5)*1.5,(j+.5)*depth/12,.744,depth/24-.006,.003,
        stone[(i+3*j+i*j)%4],.44);
    for(const k of [-1,1]){
      rect(k*7.09,depth/2,.41,depth/2,.006,enamel,.54);
      rect(k*6.68,depth/2,.035,depth/2,.009,gilt,.83);
      rect(k*7.39,depth/2,.044,depth/2,.009,brass,.74);
      for(let j=0;j<18;j++){
        const x=k*7.03,z=(j+.5)*depth/18;
        tile(.01,j%3?jade:pearl,.76,[x-.23,z],[x,z-.44],[x+.23,z],[x,z+.44]);
      }
      // Rounded ends to the two runners, with a brass threshold and
      // luminous shell pointing to the opening beneath each lantern.
      const x=k*pitch/2;
      for(const [w,h,col,e] of [[2.75,.007,bronze,.51],[2.66,.009,gilt,.79],[2.56,.011,enamel,.54],
        [2.33,.013,jade,.62],[2.25,.015,ink,.51]]){
        rect(x,2.25,w,2.25,h,col,e);
        for(let i=0;i<20;i++)
          tile(h,col,e,[x,4.5],point(x,4.5,Math.PI*(.5+i/20),w),point(x,4.5,Math.PI*(.55+i/20),w));
      }
      for(let i=-5;i<=5;i++){
        const t=i*.214,r=1.91-.06*Math.abs(i);
        tile(.019,i%2?jade:"#298f88",.73,[x,4.02],point(x,4.02,Math.PI+t-.098,r),point(x,4.02,Math.PI+t+.098,r));
      }
      for(const z of [3.27,3.85])for(const s of [-1,1])
        tile(.024,z<3.5?pearl:aqua,1,[x,z-.34],[x+s*.85,z+.12],[x+s*.72,z+.25],[x,z-.08]);
      for(const s of [-1,1])for(const z of [1,1.7,2.4,3.1,3.8])
        rect(x+s*2.07,z,.037,.19,.02,lamp,.91);
    }
    // The minute track surrounds a compass on the terrace and
    // a different sea creature on each underwater floor.
    const z=11.48,P=(t,r)=>point(0,z,t,r);
    for(let i=0;i<64;i++){
      const a=i*tau/64,b=(i+1)*tau/64;
      tile(.007,ink,.55,[0,z],P(a,4.57),P(b,4.57));
      for(const [r,s,c,e] of [[4.43,4.56,brass,.72],[4.29,4.35,pearl,.84],[3.83,4.22,i%2?jade:enamel,.68],
        [3.65,3.77,gilt,.8],[.53,.64,gilt,.83],[.25,.48,jade,.85]])if(!floor || r>1)band(0,z,a,b,r,s,.011,c,e);
      band(0,z,a+.035,b-.035,i%4?4:3.85,4.18,.015,i%4?pearl:aqua,.94);
      if(floor || i%4)continue;
      const r=i%16===0?3.58:i%8===0?3.13:2.26;
      for(const k of [-1,1]){
        const tip=P(a,r),hip=P(a+k*.21,.98),base=P(a,.67);
        tile(.015,k<0?i%8?jade:gilt:i%8?"#62ccc0":pearl,.79,base,tip,hip);
      }
    }
    // B1 scallop. Each rib has two facets and a rounded, gilt lip.
    if(floor===1){
      for(let j=-5;j<=5;j++){
        const t=j*.244,r=4.75-Math.abs(j)*.29,hinge=[0,z+1.82];
        const fan=(a,d)=>point(...hinge,t+a,d);
        for(const k of [-1,1]){
          const tip=fan(k*.111,r-.21);
          tile(.016,k<0?"#59c7ba":"#278187",.82,hinge,tip,fan(0,r));
          tile(.019,k<0?pearl:gilt,.92,tip,fan(0,r),fan(0,r+.13));
          tile(.02,k<0?pearl:"#92e2d0",.86,hinge,fan(k*.048,r*.72),fan(0,r*.84));
        }
      }
      for(let i=0;i<32;i++){
        const a=tau*i/32,b=tau*(i+1)/32;
        band(0,z+1.8,a,b,.86,.98,.021,gilt,.95);
        tile(.022,ink,.7,[0,z+1.8],point(0,z+1.8,a,.86),point(0,z+1.8,b,.86));
        tile(.024,i<14?"#92c8bf":pearl,1,[-.21,z+1.56],point(0,z+1.8,a,.7),point(0,z+1.8,b,.7));
      }
    }
    // B2 manta. Split the swept wings into rays of lapis and opal.
    if(floor===2){
      for(const k of [-1,1]){
        const wing=(x,d)=>[k*x,z+d],heart=wing(0,-.61);
        const rim=[[0,-1.51],[.55,-1.46],[.82,-2.06],[.82,-1.24],[1.31,-.88],
          [2.14,-.64],[3.42,-.47],[2.57,.02],[1.51,.82],[.69,1.02],[0,1.76]];
        for(let j=1;j<rim.length;j++){
          const a=wing(...rim[j-1]),b=wing(...rim[j]);
          tile(.016,[pearl,"#6fc4f5","#3179bd","#1a5288","#4ca6d7"][j%5],.9,heart,a,b);
          tile(.018,j<7?pearl:gilt,.95,a,b,[b[0]*.88,b[1]*.88+heart[1]*.12],[a[0]*.88,a[1]*.88+heart[1]*.12]);
        }
        tile(.019,aqua,.96,wing(0,.87),wing(.14,1.46),wing(0,3.43));
        for(const [x,d,r] of [[1.28,-1.94,.09],[1.68,-1.58,.16],[.36,-2.48,.19],[.97,-2.72,.075]])
          for(let i=0;i<12;i++)band(k*x,z+d,i*tau/12,(i+1)*tau/12,r*.61,r,.019,aqua,.96);
      }
    }
    return mesh([g]);
  }));
  // The matching inlay turns through a quarter circle at the gallery.
  const passages=finishes.map(({brass,gilt,enamel,jade})=>[-1,1].map(side=>M.cached(()=>{
    const g=M.geometry();
    for(const [r,h,col] of [[2.22,.004,brass],[2.13,.008,gilt],[2.05,.012,enamel],[1.86,.016,jade],[1.76,.02,ink]]){
      const v=(x,z)=>M.pushVert(g,x*side,h,z),c=BL.math.hexToRgb(col);
      const face=ix=>M.face(g,side<0?ix.reverse():ix,c,{emissive:.68});
      face([v(0,-r),v(0,0),v(r,r),v(10,r),v(10,-r)]);
      face([v(-r,0),v(-r,3),v(r,3),v(r,r),v(0,0)]);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/24,b=(i+1)*Math.PI/24;
        face([v(0,0),v(-r*Math.sin(a),-r*Math.cos(a)),v(-r*Math.sin(b),-r*Math.cos(b))]);
      }
    }
    return mesh([g]);
  })));
  // The lanterns and the stepped glass fan are above the two door
  // heads. The central nameplate hangs clear of both camera paths.
  const crowns=finishes.map(({jade,enamel,gilt,brass,aqua,panes})=>M.cached(()=>{
    const p=[],g=M.geometry(),pi=Math.PI;
    const arch=(t,r)=>[7.32*r*Math.cos(t),2.92+2.84*r*Math.sin(t),.1];
    p.push(box(0,2.8,0,15,.57,.78,ink),box(0,2.57,.41,15,.085,.16,gilt,.75),
      box(0,2.98,.4,15,.095,.16,brass),box(0,2.86,.41,14.7,.038,.063,aqua,.94));
    for(let j=0;j<48;j++){
      const a=j*pi/48,b=(j+1)*pi/48;
      for(const [r,s,col,e] of [[0,.69,ink,.44],[.69,.85,panes[j%4],.73],[.85,.94,panes[(j+2)%4],.85],[.94,1,enamel,.6]]){
        const points=[arch(a,s),arch(b,s),arch(b,r)];
        if(r)points.push(arch(a,r));
        M.face(g,points.map(v=>M.pushVert(g,...v)),BL.math.hexToRgb(col),{emissive:e});
      }
      for(const [r,w,col,e] of [[1,.16,gilt,.8],[.94,.045,aqua,.98],[.85,.065,brass,.74],[.69,.085,gilt,.8]])
        p.push(beam(...arch(a,r),...arch(b,r),w,col,e));
      if(!(j%2))p.push(beam(...arch(a,.69),...arch(a,1),.063,gilt,.72));
      if(j%4===2){
        const [x,y]=arch(a,.775);
        p.push(M.moved(M.turnedZ(box(0,0,0,.145,.145,.092,pearl,.96),pi/4),x,y,.18));
      }
    }
    p.push(g);
    for(const k of [-1,1]){
      // Three tiers of receding bronze fins lead into the sign.
      for(let i=0;i<3;i++){
        const w=4.52-i*.76,x=k*(w/2+1.69),y=3.21+i*.29;
        p.push(box(x,y,.27,w,.25,.36,bronze),box(x,y,.47,w-.13,.132,.07,i===0?gilt:jade,.81));
      }
      for(let j=-6;j<=6;j++){
        const x=k*pitch/2+j*.426;
        p.push(M.moved(M.turnedZ(box(0,0,0,.084,.084,.06,j%3?brass:lamp,.91),pi/4),x,2.71,.43));
      }
    }
    for(const k of [-1,0,1]){
      const x=k*7.33,h=k?3.32:5.67;
      p.push(box(x,h,.08,.72,.21,.77,bronze),box(x,h+.13,.08,.62,.09,.69,gilt),
        M.moved(M.lathe({segments:8,profile:[[.26,0],[.3,.54],[.21,.66],[0,.66]],color:lamp,emissive:1}),x,h+.17,.08),
        M.moved(M.lathe({segments:8,profile:[[.39,0],[.39,.09],[.12,.31],[.065,.54],[0,.65]],color:brass,emissive:.66}),x,h+.82,.08));
      for(const dx of [-.22,.22])p.push(beam(x+dx,h+.16,.3,x+dx,h+.84,.3,.06,bronze,.68));
    }
    return mesh(p);
  }));
  const iceFrame=(parts,lite)=>{
    const g=M.merge(...parts);
    g.castShadow=false;
    return BL.pokerIce.framework(g,lite);
  };
  const cabin=lite=>{
    const frame=[],glass=[],rails=[];
    for(const y of [-.11,3.06]){
      for(const k of [-1,1]){
        frame.push(box(0,y,k*3,7,.18,.15,brass),box(k*3.43,y,0,.14,.18,6,brass));
        frame.push(box(0,y+.06,k*2.88,6.8,.04,.05,aqua,.96));
      }
      glass.push(box(0,y+.084,0,6.8,.04,5.94,"#76c2c3"));
    }
    for(const k of [-1,1]){
      glass.push(box(k*3.43,1.5,0,.04,3,6,"#78bbb4"));
      for(const z of [-3,0,3]){
        rails.push(box(k*3.4,1.5,z,.11,3,.11,brass));
        for(const y of [.15,2.85])rails.push(box(k*3.4,y,z,.16,.21,.16,gilt));
      }
      rails.push(box(k*3.35,1,0,.08,.08,6,gilt));
      frame.push(box(k*2.59,-.09,0,.065,.09,6,brass));
    }
    glass.push(box(0,1.5,-3,6.8,3,.04,"#78bbb4"));
    rails.push(box(0,1,-2.94,6.8,.08,.08,gilt));
    frame.push(box(0,2.94,0,6.8,.06,.09,lamp,.93));
    // The glass floor reads as a porthole, with a solid deck around it.
    for(const k of [-1,1]){
      frame.push(box(0,-.058,k*2.54,6.8,.108,.89,enamel),box(k*2.99,-.058,0,.81,.108,4.2,enamel));
      frame.push(box(k*2.55,.002,0,.06,.015,4.2,gilt),box(0,.002,k*2.1,5.14,.015,.06,gilt));
    }
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16,x=Math.sin(a),z=Math.cos(a),r=i%4?1.96:2.06;
      frame.push(beam(x*1.88,.012,z*1.88,x*r,.012,z*r,i%4?.033:.065,i%4?gilt:aqua,.92));
    }
    for(const r of [1.75,1.88])frame.push(M.moved(M.torus(r,.023,gilt,.7,32,5),0,.008,0));
    return [mesh(frame),mesh(glass,true),iceFrame(rails,lite)];
  };
  const portal=M.cached(()=>{
    const parts=[];
    for(const k of [-1,1]){
      const x=k*3.51;
      parts.push(M.moved(M.lathe({segments:12,profile:[[.21,0],[.21,.13],[.14,.29],[.12,2.28],[.2,2.42],[.2,2.53],[0,2.53]],color:brass,emissive:.57}),x,0,0));
      parts.push(box(x,1.32,.12,.056,1.82,.048,aqua,.98),box(k*2.94,2.46,0,1.18,.12,.18,gilt));
      parts.push(beam(x,.3,.08,x-k*.48,.04,.08,.1,gilt,.6));
    }
    parts.push(box(0,2.49,0,7,.16,.12,enamel),box(0,.012,.14,6.8,.022,.23,gilt));
    return mesh(parts);
  });
  const leaf=M.cached(()=>mesh([box(0,1.21,0,3.36,2.4,.04,"#96d6cc"),box(0,.24,.025,3.36,.38,.035,enamel)],true));
  const trim=M.cached(()=>mesh([box(0,1.22,0,.073,2.44,.08,brass),box(0,1.13,.05,.075,.64,.05,lamp,.95),
    box(0,1.17,.092,.145,.145,.04,gilt,.9)]));
  const build=(root,lite)=>{
    const cars=[],parts=[],panes=[],supports=[],[deck,glass,rails]=cabin(lite);
    const add=(parent,g,x,y,z)=>{
      const n=S.createNode({geometry:g,position:{x,y,z}});n.glow=1;S.addChild(parent,n);return n;
    };
    const sign=(x,y,z,text,scale,yaw=0)=>{
      const n=BL.pokerTerrace.entranceSign(text);
      n.position.x=x;n.position.y=y;n.position.z=z;n.rotation.y=yaw;
      n.scale.x=n.scale.y=n.scale.z=scale;S.addChild(root,n);
    };
    const pane=(x,z,w,d,y,h)=>panes.push(box(x,y+h/2,z,w,h,d,"#71b9b3"));
    for(const side of [-1,1]){
      const at=q=>side<0?-12-q:q,mid=at((edge+far)/2),depth=front-rear,cz=(rear+front)/2;
      const span=(u,v,a,b)=>{
        for(const h of [.14,.89,1.06])parts.push(beam(u,h,v,a,h,b,h===1.06?.11:.057,gilt,.66));
        pane((u+a)/2,(v+b)/2,Math.max(.035,Math.abs(u-a)),Math.max(.035,Math.abs(v-b)),.14,.75);
      };
      const rail=(u,v,a,b,returning=false)=>{
        const count=Math.ceil(Math.hypot(u-a,v-b)/1.7);
        span(u,v,a,b);
        for(let i=0;i<=count;i++){
          const x=u+(a-u)*i/count,z=v+(b-v)*i/count;
          parts.push(beam(x,.04,z,x,1.06,z,.094,brass,.63),box(x,.13,z,.18,.17,.18,bronze));
          if(i===count || !(i%3) && !returning)parts.push(BL.pokerTerrace.terraceLamp(x,1.08,z));
        }
      };
      // Turn the same glass rail around the short step in the marble.
      // Leave room for the last lamp before the rail meets the ice.
      const rim=BL.pokerGlazing.RAIL,corner=at(rim.x),wall=at(BL.pokerTreasuryLayout.bounds.x1);
      const post=at(BL.pokerTreasuryLayout.bounds.x1+.46);
      rail(corner,rear,at(edge),rear);
      span(corner,rear,corner,-rim.z);
      rail(corner,-rim.z,post,-rim.z,true);
      span(post,-rim.z,wall,-rim.z);
      rail(at(far),rear,at(far),front);
      rail(at(side<0?28.05:36.4),front,at(far),front);
      pane(at(far),cz, .05,depth,lower,-lower);
      pane(mid,front,far-edge,.05,lower,-lower);
      pane(at(edge),(front-34)/2,.05,front+34,lower,-lower);
      pane(at(edge),-37,.05,6,upper+3.2,-upper-3.2);
      pane(at(edge),-37,.05,6,lower+3.2,upper-lower-3.2);
      for(const x of [at(edge),at(far)])for(let z=rear;z<front;z+=3.5){
        if(x===at(edge) && z< -34)continue;
        supports.push(box(x,lower/2,z,.11,-lower,.11,brass));
      }
      parts.push(box(mid,-.43,cz,15,.14,depth,iron));
      for(const [floor,y] of levels.entries()){
        parts.push(box(mid,y-.08,cz,15,.16,depth,iron));
        add(root,pavements[floor](),mid,y,rear);
        add(root,crowns[floor](),mid,y,rear);
        sign(mid,y+3.93,rear+.63,"AQUARIUM LIFT",1.73);
        if(floor){
          add(root,passages[floor][side<0?0:1](),at(20.4),y,-37);
          const midX=at(23.9);
          parts.push(box(midX,y-.09,-37,13,.18,6,iron));
          supports.push(box(midX,y+3.28,-37,13,.16,6,iron));
          pane(midX,-40,13,.05,y,3.2);pane(at(17.4),-37,.05,6,y,3.2);pane(at(26.9),-34,7,.05,y,3.2);
          // Ribbed glass passage. All the relief is in the jambs and
          // soffit, leaving the six-metre turning bay free of obstacles.
          const {enamel,jade,brass,gilt,aqua}=finishes[floor];
          for(const k of [-1,1]){
            const z=-37+k*2.9;
            supports.push(box(midX,y+.13,z,13,.25,.14,enamel),box(midX,y+.26,z,13,.045,.15,gilt,.81),
              box(midX,y+3.04,z,13,.31,.18,brass));
            parts.push(box(midX,y+2.9,z,13,.072,.2,lamp,.99),
              box(midX,y+3.16,-37+k*1.66,13,.06,.093,aqua,.95));
          }
          for(const q of [17.54,20.4,23.54,26.9,30.28]){
            const x=at(q);
            supports.push(box(x,y+3.12,-37,.26,.16,6,brass),box(x,y+3.02,-37,.09,.055,4.72,gilt,.85));
            parts.push(box(x,y+2.98,-37,.32,.06,.74,lamp,1));
            for(const k of [-1,1]){
              if(k>0 && q<23.4)continue;
              const z=-37+k*2.91;
              supports.push(beam(x,y+2.37,z,x,y+3.08,-37+k*2.18,.18,brass,.76));
              parts.push(beam(x,y+2.32,z,x,y+3.01,-37+k*2.18,.064,aqua,.96));
              supports.push(box(x,y+1.53,z,.24,3.06,.15,enamel));
              parts.push(box(x,y+1.56,z-k*.09,.1,1.64,.034,lamp,1));
              for(const h of [.57,.74,2.38,2.55])
                supports.push(box(x,y+h,z,.32,.09,.2,gilt,.87));
            }
          }
          // Trace the exit through the glass passage and around its turn.
          for(const q of [22,24.3,26.6,28.9])for(const k of [-1,1]){
            parts.push(beam(at(q+.23),y+.045,-37+k*.48,at(q-.12),y+.045,-37,.08,aqua,.98),
              box(at(q),y+.033,-37+k*1.57,.47,.018,.075,lamp,.96));
          }
          for(const k of [-1,1])parts.push(beam(at(20.4+k*.48),y+.045,-36.2,at(20.4),y+.045,-35.85,.08,aqua,.98));
          // Hang the floor name under the first crossbeam. Keep the
          // facing lights high so the two directions never share a sign.
          sign(at(27.08),y+2.72,-37,names[floor].toUpperCase(),.97,side*Math.PI/2);
          for(const k of [-1,1]){
            supports.push(box(at(edge),y+3.35,-37+k*1.46,.28,.22,2.91,bronze),
              box(at(edge+.15),y+3.37,-37+k*1.46,.065,.074,2.8,gilt,.92));
            for(const q of [18.97,21.97,25.22,28.59]){
              const x=at(q);
              supports.push(beam(x,y+3.145,-37+k*1.25,x+1.29,y+3.145,-37,.058,gilt,.87),
                beam(x,y+3.145,-37+k*1.25,x-1.29,y+3.145,-37,.058,gilt,.87),
                beam(x,y+3.13,-37+k*.64,x+.71,y+3.13,-37,.074,jade,.93),
                beam(x,y+3.13,-37+k*.64,x-.71,y+3.13,-37,.074,jade,.93));
            }
          }
        }
      }
      // Glazed shaft and a lit path from the promenade to both portals.
      pane(mid,back,15,.06,lower,3.18-lower);
      for(const q of [edge,far])pane(at(q),carZ,.06,6.5,lower,3.18-lower);
      for(let i=0;i<2;i++){
        const x=at(centre(i)),body=add(root,deck,x,levels[0],carZ),doors=[];
        add(body,glass,0,0,0);add(body,rails,0,0,0);
        cars.push({x,body,doors,index:i,number:cars.length});
        for(const k of [-1,1]){
          const post=x+k*3.61;
          supports.push(box(post,lower/2,carZ,.15,-lower,.2,brass));
          parts.push(box(post,1.6,carZ,.15,3.2,.2,brass),
            box(post,(lower+3.2)/2,carZ+.12,.05,3.2-lower,.05,aqua,.89));
        }
        parts.push(box(x,3.18,carZ,7.5,.17,6.5,enamel));
        for(const y of levels){
          add(root,portal(),x,y,rear+.04);
          const pair=[];
          for(const k of [-1,1]){
            const n=add(root,leaf(),x+k*1.68,y,rear);
            add(n,trim(),-k*1.67,0,0);pair.push(n);
          }
          doors.push(pair);
        }
      }
    }
    add(root,iceFrame(supports,lite),0,0,0);
    add(root,mesh(parts),0,0,0);add(root,mesh(panes,true),0,0,0);
    return cars;
  };
  // In a live room both banks use the server clock, a half lap between
  // cars. A private trip can run directly to the requested landing.
  // One open interval for people leaving, then one for those boarding.
  const door=750,assign=800,unload=1050,enter=2550,dwell=5400,leg=10500,lap=leg*levels.length;
  // Waiting is a stationary gait, like a seat. Older pages render it
  // standing. Each of the four cars has a distinct code at each stop.
  const leaving=1099,queueCode=(number,from)=>1100+number*levels.length+from;
  const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  const mix=(a,b,t)=>a+(b-a)*t;
  const turn=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
  // A new welcome resets the network offset. Keep advancing on the
  // monotonic clock, correcting at most 10% per frame toward room time.
  const rideAge=(age,elapsed,target)=>{
    // Spread a missed render over the following frames. A slow device
    // still makes progress even when its rate stays below 20 fps.
    const step=elapsed>150?30:Math.min(elapsed,50),next=age+step,limit=step*.1;
    return next+Math.max(-limit,Math.min(limit,target-next));
  };
  const phase=(time,index)=>(time+index*lap/2)%lap;
  const pose=(car,at,to,moving,duration,open)=>{
    car.from=levels[at];car.to=levels[to];
    car.body.position.y=BL.rollerMotion.travelY(car,moving,duration);
    car.open=open;
    const dock=moving<=0?at:to;
    for(let i=0;i<levels.length;i++){
      const gap=i===dock?open:0;
      for(let k=0;k<2;k++){
        const node=car.doors[i][k];
        node.visible=gap<.99;
        node.position.x=car.x+(k?1:-1)*(1.68+gap*1.68);
        node.scale.x=1-gap;
      }
    }
  };
  const mark=(x,rec)=>{
    const col=Math.round((rec.x-x)/1.32+2),row=Math.round((rec.z-carZ)/1.32+1.5),i=5*row+col;
    return col>=0 && col<5 && row>=0 && row<4 &&
      Math.abs(rec.x-x-slotX(i))<=.04 && Math.abs(rec.z-slotZ(i))<=.04?i:-1;
  };
  // Use the same opening snapshot on each client. Keep through riders
  // on their marks and sort the new group left to right on the landing.
  // Position packets have millimetre precision, so compare like for like.
  const approachLane=(x,mm)=>Math.max(0,Math.min(4,Math.round((mm-x*1000)/1320)+2));
  const place=(x,id,others,zone,queue,startX,ride)=>{
    let ahead=0,taken=0,count=1,exits=0;
    const here=Math.round(startX*1000);
    let lanes=1<<approachLane(x,here);
    for(const rec of others.values()){
      if(rec.zone!==zone || rec.id===id || !rec.body || rec.poseZone && rec.poseZone!==zone)continue;
      if(rec.visual?.[17]===queue){
        const at=Math.round(rec.x*1000);
        lanes|=1<<approachLane(x,at);
        if(at<here || at===here && rec.id<id)ahead++;
        count++;
      }else{
        const i=mark(x,rec);
        if(i<0)continue;
        if(rec.visual?.[17]===leaving)exits|=1<<(i%5);
        else taken|=1<<i;
      }
    }
    // Start in the lane each walker approached. Even with a delayed
    // roster, visitors approaching apart choose different places. Fill
    // spare rows next, keeping exit lanes clear as long as possible.
    let seats=0;
    for(let pass=0;pass<3 && count;pass++)for(let i=0;i<20 && count;i++){
      const slot=(7+i*7)%20,lane=1<<(slot%5);
      const priority=exits & lane?2:i<5 && (lanes & lane)?0:1;
      if(priority!==pass || taken & (1<<slot))continue;
      seats|=1<<slot;count--;
    }
    for(let col=0;col<5;col++)for(let slot=col;slot<20;slot+=5)
      if(seats & (1<<slot) && ahead--===0){
        // When several people share a lane, form the four rows before
        // walking through the doorway. Keep a lone walker's approach.
        const lane=seats & (((1<<15)|(1<<10)|(1<<5)|1)<<col);
        if(ride && (lane & (lane-1)))ride.line=-36.5+slotZ(slot)-carZ;
        return slot;
      }
    return -1;
  };
  // Older visits may be in the retired passage or on either of its
  // platforms. Resume at the nearest upper landing, facing the hall.
  const restoreLanding=spot=>{
    if(spot.z<=rear && inBank(spot.x,spot.z) && spot.y>=lower-.48 && spot.y<=.52){
      // A tab restored in the shaft has no moving support of its own.
      const floor=spot.y<(upper+lower)/2?lower:spot.y<(levels[0]+upper)/2?upper:levels[0];
      const x=centre(local(spot.x)<edge+pitch?0:1);
      spot.x=spot.x<0?-12-x:x;spot.z=-37;spot.y=floor;
      spot.yaw=Math.PI+Math.sign(spot.x)*Math.PI/2;
      return;
    }
    if(Math.abs(spot.y+3.2)>.005 || spot.z<rear || spot.z>front || local(spot.x)>far ||
      spot.z> -37 && local(spot.x)<edge)return;
    const west=spot.x< -6;
    spot.x=west?-12-centre(0):centre(0);spot.y=upper;spot.z=-37;
    spot.yaw=Math.PI+(west?-1:1)*Math.PI/2;
  };
  const create=(parent,dialog,pilot,avatar,hud,canvas,audio,lite)=>{
    const root=S.createNode();S.addChild(parent,root);
    const cars=build(root,lite),buttons=dialog.querySelectorAll("[data-stop]"),p=avatar.root.position;
    let ride=null,focus=null,from=0,car=null,parked=-1,closing=null,closed=0;
    const share=visual=>{
      if(!ride?.online)return;
      if(ride.age<unload)visual[17]=queueCode(ride.car.number,from);
      else if(ride.age>=ride.dock-1000 && ride.age<ride.dock+unload)visual[17]=leaving;
    };
    const near=()=>p.z>=rear && p.z<=rear+5.5 && local(p.x)>=edge && local(p.x)<=far &&
      !avatar.hop && stop(p.y-avatar.baseY)>=0;
    const exitZ=r=>{
      const z=r.to===0?-32:-37;
      return r.online?Math.max(rear+.7,z+slotZ(r.slot)-carZ):z;
    };
    const arrive=skip=>{
      const r=ride;
      ride=null;
      if(!skip && !r.online){closing=r.car;closed=0;}
      if(skip)pilot.navigate({position:{x:r.car.x+slotX(r.slot),y:levels[r.to],z:exitZ(r)},
        yaw:r.yaw,pitch:.23,dist:3.72});
      BL.crew.poseGait(avatar,BL.crew.GAIT.stand);
      hud.toast(names[r.to],"gallery-lift");
    };
    const use=()=>{
      if(ride){arrive(true);return true;}
      if(dialog.open)return true;
      if(!near())return false;
      from=stop(p.y-avatar.baseY);
      car=cars[(p.x<0?0:2)+(local(p.x)<edge+pitch?0:1)];
      for(let i=0;i<levels.length;i++)buttons[i].disabled=i===from;
      dialog.querySelector("p").textContent="Current floor · "+names[from];
      focus=document.activeElement || canvas;
      pilot.controls.reset();pilot.setMenuOpen(true,false);dialog.showModal();
      return true;
    };
    const choose=e=>{
      const b=e.target.closest("button");
      if(!b || b.disabled)return;
      // The browser queues the close event. Release input immediately
      // so even an instant trip can be followed by a step in this frame.
      dialog.close();close();
      if(!b.hasAttribute("data-stop"))return;
      closing=null;
      const to=Number(b.dataset.stop),online=BL.net.state.room==="live",now=BL.net.serverNow();
      const wait=c=>(from*leg-phase(now,c.index)+lap)%lap;
      if(online){
        const other=cars[(car.x<0?0:2)+1-car.index];
        if(wait(other)<wait(car))car=other;
      }
      const t=online?wait(car):0;
      const slot=7;
      const board=online?dwell-door:door+Math.max(1350,Math.hypot(car.x-p.x,slotZ(slot)-p.z)*225);
      const travel=online?leg-dwell:Math.min(BL.rollerMotion.travel,2200+125*Math.abs(levels[to]-levels[from]));
      const depart=online?dwell:board+door;
      const dock=online?((to-from+levels.length)%levels.length)*leg:depart+travel;
      const duration=online?enter-unload:to===0?2400:1650,exitAt=dock+(online?unload:door);
      ride={car,to,slot,online,start:now+t,wall:online?performance.now():0,age:-t,board,travel,depart,dock,duration,exitAt,end:exitAt+duration,
        x:p.x,z:p.z,line:p.z,seconds:0,title:names[to],face:avatar.root.rotation.y,phase:0,yaw:Math.sign(car.x)*Math.PI/2,
        entryYaw:pilot.orbit.yaw,dist:pilot.orbit.dist,pitch:pilot.orbit.pitch,exitYaw:null,assigned:false};
      if(matchMedia("(prefers-reduced-motion: reduce)").matches)arrive(true);
      else if(t>0)hud.toast("Lift requested · "+names[to],"gallery-lift");
    };
    const close=()=>{
      if(dialog.open || !focus)return;
      pilot.setMenuOpen(false,false);
      (focus?.isConnected && focus!==document.body?focus:canvas).focus({preventScroll:true});
      focus=null;
    };
    const placeRider=(r,t)=>{
      if(!r.online || r.assigned || t<assign)return;
      const net=BL.net;
      const next=place(r.car.x,net.state.selfId,net.remotes,net.state.zone,queueCode(r.car.number,from),r.x,r);
      if(next<0){
        // Wait on the landing instead of backing out of a full car.
        r.car=cars[(r.car.x<0?0:2)+1-r.car.index];
        r.start+=lap/2;r.age-=lap/2;
        hud.toast("Lift full · Waiting for the next car","gallery-lift");
      }else{
        r.slot=next;r.assigned=true;
      }
    };
    const rider=(r,dt)=>{
      const t=r.age,c=r.car,o=pilot.orbit;
      const begin=r.online?enter:door;
      const walk=ease((t-begin)/(r.board-begin));
      const exit=ease((t-r.exitAt)/r.duration);
      const sx=c.x+slotX(r.slot),sz=slotZ(r.slot),x=p.x,z=p.z;
      const align=r.online?ease((t-unload)/(enter-unload)):ease(t/door);
      p.x=mix(r.x,sx,align);
      const line=mix(r.z,r.line,align);
      p.z=mix(mix(line,sz,walk),exitZ(r),exit);
      p.y=(t<0 || t>=r.dock?levels[t<0?from:r.to]:c.body.position.y)+avatar.baseY;
      const dist=Math.hypot(p.x-x,p.z-z);
      r.phase+=dist*4.8;
      const direction=dist>.0001?Math.atan2(p.x-x,p.z-z):t>=r.dock?0:Math.PI;
      const face=turn(direction,r.yaw+Math.PI,ease((exit-.63)/.37));
      r.face=turn(r.face,face,1-Math.exp(-12*dt));
      avatar.root.rotation.y=r.face;
      BL.crew.poseGait(avatar,dist>.0001?BL.crew.GAIT.walk:BL.crew.GAIT.stand,r.phase);
      // Keep the pilot's own camera and first-person eye. Give the player
      // the view during travel, easing round to face the passage on exit.
      if(t<0){r.entryYaw=o.yaw;r.dist=o.dist;r.pitch=o.pitch;}
      else if(t<=r.board){
        const k=ease(t/(r.board*.7));
        o.yaw=o.tYaw=turn(r.entryYaw,0,k);
        if(pilot.view!=="first-person"){o.tDist=mix(r.dist,3.54,k);o.tPitch=mix(r.pitch,.32,k);}
      }else if(t>=r.dock){
        if(r.exitYaw===null)r.exitYaw=o.yaw;
        o.yaw=o.tYaw=turn(r.exitYaw,r.yaw,ease((t-r.exitAt+door*.4)/(r.duration+door*.4)));
        if(pilot.view!=="first-person"){o.tDist=3.72;o.tPitch=.23;}
      }
    };
    const update=(dt,now,calm)=>{
      const r=ride;
      if(r){
        const prev=r.age;
        if(r.online){
          const wall=performance.now();
          // On return from a suspended tab, never re-board a departed car.
          if(wall-r.wall>1000 && now-r.start>=r.end){arrive(true);return;}
          r.age=rideAge(prev,wall-r.wall,now-r.start);
          r.wall=wall;
          // Drive the cabin, doors, rider and camera from one timeline,
          // even while the socket is reconnecting or absent.
          now=r.start+r.age;
        }else r.age+=dt*1000;
        if(calm){arrive(true);return;}
        if(prev<r.dock && r.age>=r.dock)audio.cue("arrival",r.car.x,carZ,levels[r.to]);
        placeRider(r,r.age);
        const seconds=Math.max(0,Math.ceil(-r.age/1000));
        if(seconds!==r.seconds){
          r.seconds=seconds;
          r.title=seconds?names[r.to]+" · "+seconds+" s":names[r.to];
        }
      }
      const live=r?r.online:BL.net.state.room==="live";
      const floor=stop(p.y-avatar.baseY);
      if(!live && !r && (floor<0 || parked===floor) && !closing)return;
      if(closing){
        closed+=dt*1000;
        if(closed>=door || live || floor<0)closing=null;
      }
      parked=live || r?-1:floor;
      for(const c of cars){
        if(live){
          const t=phase(now,c.index),at=Math.floor(t/leg),age=t-at*leg;
          pose(c,at,(at+1)%levels.length,age-dwell,leg-dwell,ease(Math.min(age,dwell-age)/door));
        }else if(r && r.car===c){
          pose(c,from,r.to,r.age-r.depart,r.travel,ease(r.age/door)-ease((r.age-r.board)/door)+ease((r.age-r.dock)/door));
        }else if(!r && floor>=0)pose(c,floor,floor,0,1,c===closing?1-ease(closed/door):0);
      }
      if(r){
        rider(r,dt);
        if(r.age>=r.end)arrive(false);
      }
    };
    dialog.addEventListener("click",choose);dialog.addEventListener("close",close);
    hud.dismissOutside(dialog,()=>dialog.close());
    // Use the same cabin clock for passengers between room snapshots.
    // A delayed pose can still be walking through the door when our
    // car has started moving. Its feet belong on the deck throughout.
    const peer=(body,rec)=>{
      if(rec.z>=rear || !inBank(rec.x,rec.z))return false;
      const c=cars[(rec.x<0?0:2)+(local(rec.x)<edge+pitch?0:1)];
      if(Math.abs(rec.x-c.x)>3.4 || rec.z<carZ-3)return false;
      // A walker can cross another row's mark. Preserve the remote
      // pool's horizontal easing and only lock feet to the car floor.
      body.root.position.y=c.body.position.y+body.baseY;
      return true;
    };
    // Let the boom pass through the open doorway. Draw it inside the
    // glass before the leaves meet and keep its height below the lintel.
    const clampCamera=eye=>{
      const r=ride,c=r.car,y=p.y-avatar.baseY;
      // Carry the gallery's orbit limit through the whole approach.
      // On the open terrace the camera can trail farther as the player
      // walks in. Let it settle before closing the doors.
      if(y<-.07 && (r.age<r.depart || r.age>=r.dock))clampView(p,eye,y,.22);
      if(r.age<0)return;
      const inside=ease((rear+.6-p.z)/1.8)*ease(r.age/door);
      eye.y=mix(eye.y,BL.math.clamp(eye.y,y+.27,y+2.15),inside);
      eye.x=mix(eye.x,BL.math.clamp(eye.x,c.x-3.12,c.x+3.12),inside);
      eye.z=mix(eye.z,Math.max(eye.z,carZ-2.7),inside);
      if(p.z<rear-.6)eye.z=Math.min(eye.z,rear-.45+c.open*7);
    };
    const dispose=()=>{
      dialog.removeEventListener("click",choose);dialog.removeEventListener("close",close);
      if(dialog.open)dialog.close();
    };
    return {root,near,use,update,clampCamera,peer,share,dispose,get tracking(){return ride && ride.age>=ride.depart-60;},get moving(){return !!ride;},get open(){return dialog.open;},
      get title(){return ride?ride.title:"Aquarium lift";}};
  };
  BL.pokerGalleryLifts=Object.freeze({upper,lower,soffit,edge,front,rear,shells,inBank,heightAt,ceilingAt,
    clear,doorwayView,clampView,restoreLanding,rideAge,place,queueCode,leaving,slotX,slotZ,create});
})();
