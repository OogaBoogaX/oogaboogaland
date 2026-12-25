// The south harbor. One plan for the walking surface, timber, moorings and water contacts.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene,PI=Math.PI,TOP=1.35,START=43,REACH=52,WIDTH=3.2;
  const decks=[],berths=[];
  const deck=(id,x,z,w,d,side=0)=>{
    const p={id,x,z,w,d,top:TOP,side};decks.push(p);return p;
  };
  deck("quay",-39,START-1.5,22,3);
  for(const [id,x,side] of [["west",-43,-1],["east",-34,1]]){
    const pier=deck(id,x,START+REACH/2,WIDTH,REACH,side),edge=x+side*WIDTH/2;
    pier.arms=[];
    // The cove pinches near shore. Moor lengthwise until the first open-water finger.
    for(const z of [49,55])berths.push({x:edge+side*1.55,z,yaw:0,side});
    for(const offset of [18,30,42,REACH-1.8]){
      const head=offset>REACH-4,w=head?16:8,d=head?3.6:2.4,z=START+offset;
      const arm=deck(id+"-"+(head?"head":offset),edge+side*w/2,z,w,d,side);
      arm.head=head;pier.arms.push(arm);
      for(const bank of [-1,1]){
        if(bank===1&&(head||offset===30))continue;
        berths.push({x:arm.x+side*(head?1.9:bank*.35),z:z+bank*(d/2+1.55),yaw:-side*PI/2,side:bank*side});
      }
    }
  }
  const box=(x,y,z,w,h,d,color,bevel=0)=> (bevel?M.bevelBox:M.box)({w,h,d,color,bevel,offset:{x,y,z}});
  const turned=(profile,segments,color,emissive=0)=>M.lathe({profile,segments,color,emissive});
  const iron="#48322b",bronze="#a65d2c",brass="#efb357",oak="#814325",rope="#dfb478";
  // The trim and grain sit on a single flat collision face. End-to-end panels share no raised lips.
  const panels=M.scopedMap();
  const panel=(width,length,variant)=>{
    const key=width+"|"+length+"|"+variant;
    if(panels.has(key))return panels.get(key);
    const rand=BL.math.mulberry32(7134+variant),parts=[],marks=M.geometry(),half=width/2;
    const colors=["#bb7141","#c37b48","#a86036","#cf8952","#b2693f","#c7804e"];
    const n=Math.round(length/.34),step=length/n;
    parts.push(box(0,-.2,0,width-.12,.16,length,"#48261c"));
    for(const s of [-1,1]){
      parts.push(box(s*(half-.095),-.1,0,.19,.2,length,oak,.018),
        box(s*(half-.16),-.335,0,.26,.29,length,"#68351f",.022),
        box(s*(half-.032),-.24,0,.03,.035,length,"#bb713a"));
    }
    const far=M.merge(...parts);
    // Tapered latewood streaks, occasional knots and paired flush square-cut nails.
    const ink=(color,...points)=>M.face(marks,points.map(([x,z])=>M.pushVert(marks,x,.003,z)),color);
    for(let i=0;i<n;i++){
      const z=(i+.5)*step-length/2,c=colors[Math.floor(rand()*colors.length)],r=half-.2;
      parts.push(box(0,-.068,z,2*r,.136,step-.009,c,.012));
      // One flat face per distant plank, with identical seams and color.
      const rgb=BL.math.hexToRgb(c),h=step/2-.0165,u=r-.012;
      M.face(far,[[-u,z-h],[-u,z+h],[u,z+h],[u,z-h]].map(([x,b])=>M.pushVert(far,x,0,b)),rgb);
      const grain=rgb.map(v=>Math.round(v*.8));
      for(let j=0;j<3;j++){
        const x=(rand()-.5)*r,b=z+(j-1)*step*.26,l=(.2+rand()*.28)*r,t=(rand()-.5)*.046;
        ink(grain,[x-l,b],[x,b+t+.009],[x+l,b+.005],[x,b+t-.008]);
      }
      if(rand()<.35){
        const x=(rand()-.5)*r,b=z+.04;
        ink(grain,[x-.16,b],[x-.03,b+.034],[x+.06,b+.025],[x+.17,b],[x+.04,b-.031]);
        ink([100,53,32],[x-.061,b],[x,b+.015],[x+.05,b],[x,b-.016]);
      }
      for(const s of [-1,1])for(const dz of [-.073,.073]){
        const x=s*(r-.09),b=z+dz;
        ink([81,55,39],[x-.024,b],[x,b+.023],[x+.024,b],[x,b-.023]);
      }
    }
    const g=M.merge(...parts);
    for(const f of g.faces)f.emissive=.22;
    for(const f of far.faces)f.emissive=.22;
    for(const f of marks.faces)f.emissive=.15;
    g.collisionGeometry=box(0,-.23,0,width,.46,length,oak);
    marks.collisionGeometry=M.geometry();marks.castShadow=false;
    far.collisionGeometry=g.collisionGeometry;
    panels.set(key,{g,marks,far});return panels.get(key);
  };
  // Round piers are driven into the seabed. Dark soaked feet, an algae line, split grain and three hemp turns.
  const post=M.variants(variant=>{
    // Keep even the bare caps above the walker’s .6 m step, including on a shoulder turn.
    const lit=variant&1,far=variant>1,cap=lit?.59:.72;
    const parts=[turned([[.21,-6.5],[.21,-1.54],[.218,-1.45],[.21,-1.3],[.216,cap-.03],[.19,cap],[0,cap]],10,
      t=>["#453328","#515032","#735034","#884722","#bd7540","#d1965b"][Math.round(t*6)])];
    if(far)parts.push(turned([[.22,.125],[.257,.15],[.257,.32],[.22,.36]],8,rope));
    else{
      parts.push(M.moved(M.torus(.133,.009,oak,0,10,4),0,cap,0));
      for(let i=0;i<3;i++){
        const wrap=M.torus(.222,.041,i===1?"#c9975c":rope,0,16,5);
        // Shear each successive ring of the tube to carry a diagonal lay across the hemp.
        for(let j=0;j<wrap.verts.length;j+=3){
          const angle=Math.floor(j/48)*.067,x=wrap.verts[j],z=wrap.verts[j+2];
          wrap.verts[j]=x*Math.cos(angle)-z*Math.sin(angle);
          wrap.verts[j+2]=z*Math.cos(angle)+x*Math.sin(angle);
        }
        for(let j=1;j<wrap.faces.length;j+=2)wrap.faces[j].color=[184,131,77];
        parts.push(M.moved(wrap,0,.16+i*.079,0));
      }
    }
    if(lit){
      parts.push(turned([[.19,.58],[.2,.63],[.15,.67],[.16,.71]],8,bronze),
        turned([[.148,.7],[.148,1.01]],8,"#ffbd53",1),
        turned([[.22,1.01],[.22,1.05],[.085,1.16],[.06,1.2],[0,1.2]],8,iron),
        turned([[.225,1.026],[.225,1.05]],8,brass));
      if(!far)parts.push(M.moved(M.turnedX(M.torus(.073,.016,brass,0,10,4),PI/2),0,1.26,0));
      for(const x of [-.111,.111])for(const z of [-.111,.111])parts.push(box(x,.86,z,.033,.34,.033,iron));
    }
    const g=M.merge(...parts);for(const f of g.faces)if(!f.emissive)f.emissive=.14;
    const top=lit?1.3:cap;
    g.collisionGeometry=box(0,(top-6.5)/2,0,.44,top+6.5,.44,oak);return g;
  });
  const brace=M.cached(()=>{
    const parts=[];
    for(const s of [-1,1]){
      parts.push(M.beam(0,-1.22,0,0,-.34,s*1.05,.15,oak));
      for(const x of [-.082,.082])parts.push(box(x,-.87,s*.41,.033,.083,.083,brass,.01));
    }
    return M.merge(...parts);
  });
  const cleat=M.cached(()=>{
    const parts=[box(0,.03,0,.22,.06,.52,bronze,.018),box(0,.18,0,.13,.1,.42,brass,.024)];
    for(const s of [-1,1])parts.push(M.beam(0,.04,s*.09,0,.19,s*.13,.09,bronze),M.beam(0,.18,s*.18,0,.222,s*.34,.094,brass));
    const g=M.merge(...parts);for(const f of g.faces)f.emissive=.32;return g;
  });
  // A flared timber trestle carrying a cross-braced amber lens, a seamed verdigris roof and a turned finial.
  const beacon=M.cached(()=>{
    const parts=[box(0,.12,0,2.22,.24,2.22,"#5f3628",.055),box(0,.295,0,2.1,.12,2.1,bronze,.022)];
    const roof=[[1.58,3.76],[1.58,3.85],[1.05,4.03],[.56,4.36],[.19,4.8],[0,4.8]];
    parts.push(turned(roof,12,"#34776c"),turned([[1.6,3.76],[1.6,3.84]],12,brass),
      turned([[.23,4.71],[.24,4.85],[.12,4.91],[.165,5.02],[.12,5.13],[0,5.31]],12,brass));
    for(let i=0;i<12;i++){
      const a=i*PI/6,c=Math.cos(a),s=Math.sin(a);
      for(let j=1;j<4;j++){
        const [r,y]=roof[j],[rr,yy]=roof[j+1];
        parts.push(M.beam(c*r,y,s*r,c*rr,yy,s*rr,.046,"#70ac92"));
      }
    }
    for(const y of [1.98,3.62]){
      parts.push(box(0,y,0,2.18,.24,2.18,iron,.04),box(0,y+.04,0,2.21,.065,2.21,brass,.012));
    }
    parts.push(M.bevelBox({w:1.67,h:1.43,d:1.67,color:"#ffb93e",emissive:1,offset:{y:2.8},bevel:.065}));
    for(const x of [-1,1])for(const z of [-1,1]){
      parts.push(M.beam(x*.84,.32,z*.84,x*.57,1.95,z*.57,.34,oak),
        box(x*.83,.47,z*.83,.41,.21,.41,bronze,.035),box(x*.86,2.8,z*.86,.16,1.49,.16,iron,.025),
        M.beam(x*.81,2.1,z*.87,-x*.81,3.5,z*.87,.087,bronze),M.beam(x*.87,2.1,z*.81,x*.87,3.5,-z*.81,.087,bronze));
      for(const y of [.47,1.73]){
        const r=y<1?1.055:.77;
        parts.push(box(x*(r-.21),y,z*r,.093,.093,.045,brass,.015),box(x*r,y,z*(r-.21),.045,.093,.093,brass,.015));
      }
    }
    parts.push(box(0,1.74,0,1.57,.22,1.57,bronze,.035));
    const g=M.merge(...parts);for(const f of g.faces)if(!f.emissive)f.emissive=.22;
    g.collisionGeometry=M.merge(box(0,.98,0,2.16,1.96,2.16,oak),box(0,2.88,0,2.21,1.84,2.21,iron),turned(roof,12,bronze));
    return g;
  });
  const line=M.cached(()=>M.merge(M.beam(0,.16,0,.42,-.7,.18,.034,rope),M.beam(.42,-.7,.18,.96,-.9,.34,.034,rope)));
  // Broken, tapered streaks in the water plane. Reuse the same mesh under each lamp and
  // project it toward the eye, shortening the trail as the viewing angle gets steeper.
  const glitter=M.variants(phase=>{
    const g=M.geometry(),rand=BL.math.mulberry32(452+phase);
    for(let i=0;i<18;i++){
      const z=(i+rand()*.88)/18,r=Math.sin(PI*z),w=(.05+rand()*.24)*r;
      const x=(rand()-.5)*.35,d=.007+rand()*.019;
      M.face(g,[[x-w,z],[x,z+d],[x+w,z+.005],[x+.02,z-d]].map(([u,v])=>M.pushVert(g,u,0,v)),
        [255,155+Math.round(rand()*52),66],{emissive:.28+r*rand()*.66});
    }
    g.castShadow=false;g.collisionGeometry=M.geometry();g.glassOpacity=.72;
    return g;
  });
  const createSteps=function* (root,slice){
    const group=S.createNode({sightHidden:true}),beacons=[],lamps=[],contacts=[],fittings=[],details=[];
    S.addChild(root,group);
    const put=(geometry,x,z,yaw=0)=>{
      const node=S.createNode({geometry,position:{x,y:TOP,z},rotation:{x:0,y:yaw,z:0},sightHidden:true});
      S.addChild(group,node);return node;
    };
    const pile=(x,z,lit,yaw=0,braced=false)=>{
      const p=put(post(+lit),x,z,yaw);fittings.push(p);
      details.push({node:p,near:p.geometry,far:post(2+Number(lit))});
      if(braced)put(brace(),x,z,yaw);
      return p;
    };
    for(const d of decks){
      if(slice)yield* BL.buildTasks.pause(slice);
      const across=!d.arms,width=across?d.d:d.w,run=across?d.w:d.d,yaw=across?PI/2:0;
      const count=Math.ceil(run/4),length=run/count;
      for(let i=0;i<count;i++){
        const t=(i+.5)*length-run/2,x=d.x+(across?t:0),z=d.z+(across?0:t);
        const {g,marks,far}=panel(width,length,i%2);
        details.push({node:put(g,x,z,yaw),near:g,far,marks:put(marks,x,z,yaw)});
      }
      if(d.arms){
        for(let i=0;i<=REACH/4;i++){
          const z=START+i*4,lit=i%2===0;
          const inner=pile(d.x-d.side*WIDTH/2,z,lit,0,i>0&&i<REACH/4);
          if(lit)lamps.push(inner.position);
          if(i%4===0)contacts.push(inner.position);
          if(i<REACH/4){
            const outer=pile(d.x+d.side*WIDTH/2,z,i===0,0,i>0);
            if(i%4===0)contacts.push(outer.position);
          }
        }
      }else if(d.side){
        for(const s of [-1,1])for(let i=4;i<=run;i+=4){
          const x=d.x+d.side*(i-run/2),z=d.z+s*width/2;
          pile(x,z,i===run&&s===1,yaw,i<run);
          if(d.head&&i===4)fittings.push(put(cleat(),x+d.side,z-s*.13,yaw));
        }
        if(d.head){
          const tower=put(beacon(),d.x+d.side*(run/2-1.85),d.z);
          fittings.push(tower);beacons.push(tower.position);
        }
      }else for(const x of [-46.6,-39.8,-37.2,-30.4])pile(x,START,false);
    }
    // Two lines per caique, made fast at low bronze horns. Leave both the channel and every junction open.
    for(const b of berths)for(const s of [-1,1]){
      const c=Math.cos(b.yaw),a=Math.sin(b.yaw),dx=-b.side*1.68,dz=s*1.15;
      const x=b.x+dx*c+dz*a,z=b.z+dz*c-dx*a;
      fittings.push(put(cleat(),x,z,b.yaw));
      const tie=put(line(),x,z,b.yaw);tie.scale.x=b.side;tie.scale.z=-s;
    }
    const trails=beacons.concat(lamps).map((p,i)=>{
      const n=put(glitter(i%3),p.x,p.z);n.visible=false;
      n.position.y=BL.dsbCoast.LEVEL+.014;
      return {n,p,height:TOP+(i<2?2.8:.86)-BL.dsbCoast.LEVEL};
    });
    let last=-1,lastX=Infinity,lastY=0,lastZ=0;
    const update=(o,eye,budget)=>{
      const k=o.lampFactor,a=o.lights;
      if(last!==k){for(const n of group.children)n.glow=k;last=k;}
      if(Math.hypot(eye.x-lastX,eye.y-lastY,eye.z-lastZ)>1.5){
        lastX=eye.x;lastY=eye.y;lastZ=eye.z;
        for(const detail of details){
          const {node,marks}=detail,p=node.position,near=(p.x-eye.x)**2+(p.z-eye.z)**2+(p.y-eye.y)**2<27**2;
          node.geometry=near?detail.near:detail.far;
          if(marks)marks.visible=near;
        }
      }
      const fade=Math.max(0,Math.min(1,(40-Math.abs(eye.x+38.5))/16,(eye.z-25)/12,(140-eye.z)/26));
      const t=o.time||0;
      for(let i=0;i<trails.length;i++){
        const {n,p,height}=trails[i],dx=eye.x-p.x,dz=eye.z-p.z,d=Math.hypot(dx,dz);
        n.visible=k*fade>.01&&d>1&&eye.y<28;
        if(!n.visible)continue;
        const reach=Math.min(9,d*height/(height+eye.y-BL.dsbCoast.LEVEL));
        n.position.x=p.x+dx/d*.26;n.position.z=p.z+dz/d*.26;
        n.rotation.y=Math.atan2(dx,dz);
        n.scale.z=reach*(1+.04*Math.cos(t*2.3+i));
        n.scale.x=(i<2?1.9:1.1)+.29*Math.sin(t*3.5+i);
        n.smokeOpacity=k*fade*(.74+.22*Math.sin(t*2.7+i*5))*Math.min(1,reach*.52);
      }
      if(k*fade<=.001)return;
      // Reserve room for the path and venue lights. On low, use just the closest lamp pair.
      const heads=Math.min(2,budget),rows=Math.min(3,(budget-heads)>>1),pairs=lamps.length/2;
      const start=Math.min(pairs-rows,Math.max(0,Math.round((eye.z-START)/8)-(rows>>1)));
      for(let i=0;i<heads+rows*2;i++){
        const head=i<heads,p=head?beacons[i]:lamps[(i%2)*pairs+start+((i-heads)>>1)],j=o.lightCount++*8;
        const gain=k*fade*(head?2.8:1.8);
        a[j]=p.x;a[j+1]=p.y+(head?2.8:1);a[j+2]=p.z;a[j+3]=head?9:6;
        a[j+4]=gain;a[j+5]=gain*.65;a[j+6]=gain*.29;a[j+7]=0;
      }
    };
    return {group,fittings,contacts,update};
  };
  BL.dsbHarbor={decks,berths,createSteps};
})();
