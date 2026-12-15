// The two decks share a transaction stream. The gallery bends it around
// the refrigerator on its own centreline.
(()=>{
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene,F=BL.pokerFloor,I=BL.pokerIce;
  const tau=2*Math.PI,depth=.54,mesh=BL.pokerMarble.staticMesh;
  const {CHANNEL_HALF,FORK,CODE_BED}=F.gallery;
  // The ceiling can use the whole space between the ice shelves. Allow the
  // code to run under the first ice facet, including on the coarser mesh.
  const half=2.86,spread=half/CHANNEL_HALF,projection=2.04,bedDepth=.068;
  const bendSteps=lite=>lite?24:64;
  // Only the outer margin and end rows disappear into the slab.
  const glacier=function* (add,lite,slice,cx,top,rear,front){
    const random=BL.math.mulberry32(4186);
    const blue=["#345c78","#527e9a","#6997ae","#93bbce","#b3d7e7","#dff7ff"].map(BL.math.hexToRgb);
    const ice=g=>{
      g.castShadow=false;
      return mesh(I.frosted(I.material(g,lite)));
    };
    for(const side of [-1,1]){
      const n=lite?52:108,m=lite?6:14,skin=M.geometry(),parts=[skin];
      let last;
      for(let i=0;i<=n;i++){
        const t=i/n,z=rear+(front-rear)*t;
        const edgeX=course(z,half)-(lite?.58:.42)+.14*random();
        // Keep the outer facets inside the gallery walls at both suites.
        const limit=10.96+.4*Math.cos(z*.72)+.24*random();
        const width=(limit-edgeX)*Math.pow(Math.sin(t*Math.PI),.45)*
          (.78+.075*Math.sin(t*31)+.06*Math.cos(t*49)+random()*.085)+.4;
        const row=[];
        for(let j=0;j<=m;j++){
          const u=j/m,v=u+(j>0&&j<m?(random()-.5)*.68/m:0);
          const x=side*(edgeX+v*width),Z=z+(i&&i<n&&j?(random()-.5)*.61:0);
          const mount=Math.max(0,1-Math.hypot(x,Z)/8);
          const edge=Math.min(1,m-j,i,n-i);
          const d=.63+.4*random()+.28*Math.sin(v*21+t*12)+mount*.91+.42*(1-t);
          const h=j?-d:-.25-.2*random();
          row.push(M.pushVert(skin,x,edge?h:.09,Z));
          if(!j){
            row.back=M.pushVert(skin,x,.09,Z);
            if(i){
              const a=last[0],b=row[0];
              const wall=[a,b,row.back,last.back];
              M.face(skin,side>0?wall:wall.reverse(),blue[3],{emissive:.37});
            }
          }
          if(!i || !j)continue;
          const a=last[j-1],b=last[j],c=row[j],e=row[j-1];
          const shade=Math.min(4,Math.floor(random()*3)+((j+i)%5===0?1:0)+(mount>.4?1:0));
          M.face(skin,side>0?[a,b,c]:[a,c,b],blue[shade],{emissive:.31});
          M.face(skin,side>0?[a,c,e]:[a,e,c],blue[shade+1],{emissive:.31});
        }
        if(last && i>2 && i<n-1){
          const at=k=>skin.verts.slice(k*3,k*3+3);
          if(i%3===1 || Math.abs(z)<6)parts.push(I.icicles([at(last[1]),at(row[1])],7,.44+random()*.86,179+i,lite));
          if(i%5===0 && !lite)parts.push(I.rimeCrust(row.slice(1,m-1).map(at)));
        }
        last=row;
      }
      add(ice(M.merge(...parts)),cx,top);
      yield* BL.buildTasks.pause(slice);
    }
    // Break up the ice jacket into flutes that narrow towards the shaft.
    // Keep the top tucked inside the copper ring and the bottom clear of the rotor.
    const segments=lite?24:72;
    const jacket=M.lathe({segments,profile:[[1.36,-2.48],[1.61,-2.18],[1.73,-1.69],
      [1.76,-1.24],[1.81,-.72],[1.78,-.39],[1.4,0]],color:"#83b0c7",emissive:.31});
    const collar=[jacket],v=jacket.verts;
    for(let i=0;i<segments;i++){
      const a=tau*i/segments,flute=.05*Math.sin(7*a)+.04*Math.cos(13*a)+.1*(random()-.5);
      for(let k=3*(segments+i);k<v.length;k+=3*segments){
        if(v[k+1]>-.5)break;
        const swell=flute+.08*(random()-.5);
        v[k]+=Math.cos(a)*swell;
        v[k+1]+=.13*Math.sin(5*a)+.14*(random()-.5);
        v[k+2]+=Math.sin(a)*swell;
      }
    }
    for(let i=0;i<24;i++){
      const p=t=>{
        const a=t*tau/24;
        return [1.6*Math.cos(a),-1.69+.13*Math.sin(5*a),1.6*Math.sin(a)];
      };
      collar.push(I.icicles([p(i),p(i+1)],6,1.04+random()*.79,330+i,lite));
    }
    // Match every vertex on the inside of the split. The ice thickens
    // between the flush channel edge and the recessed lip of the flange.
    const inset=M.geometry(),rows=2*FORK*bendSteps(lite)/BL.pokerHall.CODE_LENGTH,cols=lite?4:8;
    for(const side of [-1,1]){
      const noise=BL.math.mulberry32(4189);
      let last,root;
      for(let i=0;i<=rows;i++){
        const z=FORK*(2*i/rows-1),x=course(z,0),r=Math.hypot(x,z),row=[];
        const start=(BL.pokerQuantum.rimRadius-.12)/r;
        const a=Math.atan2(z,side*x),lobes=Math.sin(4*a)**2;
        const ridge=.37+.31*lobes+.09*Math.cos(15*a)+.11*(r-inner);
        for(let j=0;j<=cols;j++){
          const t=j/cols,k=start+(1-start)*t;
          const relief=Math.sin(Math.PI*t)**2*(ridge+.15*(noise()-.5));
          const h=.11*(1-t)+bedDepth*t+relief;
          row.push(M.pushVert(inset,side*x*k,-h,z*k));
          if(!i || !j)continue;
          const a=last[j-1],b=last[j],c=row[j],d=row[j-1];
          const shade=j<=cols/2?2:1;
          M.face(inset,side>0?[a,b,c]:[a,c,b],blue[shade],{emissive:.3});
          M.face(inset,side>0?[a,c,d]:[a,d,c],blue[shade+1],{emissive:.34});
        }
        // Plant clusters just inside the crest. Leave the axes open so the
        // mounting bolts read through the gaps from either gallery rail.
        if(i%(rows/24)===0){
          const k=row[cols/2]*3,point=inset.verts.slice(k,k+3);
          point[1]+=.15;
          if(root && Math.abs(z-.25)<4.5){
            const mid=Math.atan2(z-.25,course(z-.25,0));
            const growth=Math.sin(4*mid)**2;
            if(growth>.12){
              const length=.45+growth*(.83+.65*random());
              collar.push(I.icicles([root,point],5,length,450+i+side,lite));
            }
          }
          root=point;
        }
        last=row;
      }
    }
    add(ice(M.merge(...collar,inset)),cx,top);
  };
  // The rim includes the proud gold bead. Both banks are concentric arcs,
  // then cubic curves tangent to the arc and to the straight run at FORK.
  // The same curve guides each live packet at its own offset into the lane.
  const inner=BL.pokerQuantum.rimRadius+.8,join=.75,run=Math.sqrt(1-join*join);
  const course=(z,offset,packet,node)=>{
    const d=Math.abs(z);
    if(d>=FORK)return offset;
    const radius=inner+offset,arc=join*radius;
    let x,slope;
    if(d<=arc){
      x=Math.sqrt(radius*radius-d*d);
      slope=-d/x;
    }else{
      const length=FORK-arc,u=(d-arc)/length,t=1-u;
      const h=radius*run-offset,k=2*h-length*join/run;
      x=offset+t*t*(h+k*u);
      slope=t*(t*k-2*(h+k*u))/length;
    }
    if(node)node.rotation.y=packet.turn+Math.atan(Math.sign(packet.lane*z)*slope);
    return x;
  };
  // One thin sheet of moving glyphs. Use the live hall textures and
  // phase, but omit its side walls, black runner and inlaid coins.
  const sheet=(start,length,lite,offset=0)=>{
    const g=M.geometry(),color=[210,199,183],curved=start<FORK && start+length> -FORK;
    const steps=curved?bendSteps(lite):lite?10:1;
    for(const s of [-1,1]){
      let a,b;
      for(let i=0;i<=steps;i++){
        const v=offset+i*length/steps,z=start+v;
        const c=M.pushVert(g,s*course(z,0)/projection,v,0);
        const d=M.pushVert(g,s*course(z,half)/projection,v,0);
        if(i)M.face(g,s>0?[a,b,d,c]:[b,a,c,d],color,{emissive:.85});
        a=c;b=d;
      }
    }
    g.castShadow=false;
    return g;
  };
  const buildSteps=function* (add,lite,slice,cx,top,rear,front){
    yield* glacier(add,lite,slice,cx,top,rear,front);
    const y=top-bedDepth,bed=add(null,cx,y,0),packets=[];
    const period=BL.pokerHall.CODE_LENGTH;
    const strip=sheet(FORK,period,lite);
    const bind=channel=>{
      const shared=new Map();
      // Share the hall atlas and its scrolling offsets, without the pool's
      // amber wash. Canvas uses the unwashed warm sheet past the fork.
      const warm=channel.surface;
      const stream=warm?.rain?{...warm,rain:{...warm.rain,washScale:0,
        get revision(){return warm.rain.revision;}}}:warm;
      const lay=(surface,start)=>{
        const offset=Math.max(0,rear-start),length=Math.min(period,front-start)-offset;
        if(length<=0)return;
        const straight=length===period && (start>=FORK || start+length<=-FORK);
        let geometry=straight && shared.get(surface);
        if(!geometry){
          const g=straight?strip:sheet(start,length,lite,offset);
          geometry={...g,imageSurface:surface};
          if(straight)shared.set(surface,geometry);
        }
        const node=S.createNode({geometry,position:{x:0,y:0,z:start}});
        node.rotation.x=Math.PI/2;
        node.scale.x=projection;
        if(lite)node.depthBias=-.21;
        S.addChild(bed,node);
      };
      // Retain the vault's blue transition. Continue full periods to the
      // opposite header and clip the two end tiles without stretching the glyphs.
      for(const {start,surface} of channel.lining){
        if(start<FORK)lay(lite?surface:stream,start);
      }
      for(let start=FORK;start<front;start+=period)lay(stream,start);
      for(const p of channel.packets){
        const node=add(p.n.geometry);
        node.rotation.z=Math.PI;packets.push(node);
        if(lite)node.depthBias=-.63;
      }
    };
    // Stretch only the straight runs. Translate the whole queue as one
    // piece, leaving room for the final assembly to settle against the glass.
    const queue=F.LOCK_WELL.near+2,shift=rear+3.3-F.LOCK_WELL.near;
    const update=(channel,time,calm,painted)=>{
      if(!painted)channel.paint(time,calm);
      for(let i=0;i<packets.length;i++){
        const n=packets[i],packet=channel.packets[i],p=packet.n;
        n.visible=p.visible;
        if(!n.visible)continue;
        const z=p.position.z;
        n.position.z=z>FORK?FORK+(z-FORK)*(front-.34-FORK)/(channel.birth-FORK):
          z< -FORK?z+shift*Math.min(1,(z+FORK)/(queue+FORK)):z;
        if(Math.abs(z)<FORK){
          n.position.x=cx+Math.sign(packet.lane)*course(z,Math.abs(packet.lane)*spread,packet,n);
        }else{
          // Taper back into the vault queue before the first block docks.
          const fan=Math.min(1,Math.max(0,(z-F.LOCK_WELL.near-2)/5));
          n.position.x=cx+p.position.x*(1+(spread-1)*fan*fan*(3-2*fan));
          n.rotation.y=p.rotation.y;
        }
        n.position.y=y-depth*(p.position.y-CODE_BED);
        n.scale.x=p.scale.x;n.scale.z=p.scale.z;n.scale.y=depth*p.scale.y;
      }
    };
    return {bind,update,bed,packets};
  };
  BL.pokerCeiling=Object.freeze({buildSteps});
})();
