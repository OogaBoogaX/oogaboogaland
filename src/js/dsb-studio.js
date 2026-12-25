// DSB's creative loft is a cached interior separate from the island. The floor and step geometry share coordinates.
(() => {
  "use strict";
  const BL=window.BL,{createNode,addChild}=BL.scene,{block,sign}=BL.dsbModels;
  const build=()=>{
    const root=createNode({visible:false}),seats=[],privateSeats=[],solids=[],surfaces=[];
    let privateBed=null;
    const C={cream:"#ebddd0",plaster:"#d9c6c1",flush:"#cfb6b5",stone:"#a89fae",ink:"#29365d",indigo:"#334575",blue:"#556c9b",teal:"#477f94",rose:"#d67fb3",cyan:"#5acedb",violet:"#9c7dba",timber:"#9d7875",darkWood:"#53485e",amber:"#ffe0a2"};
    const W=48,Z0=-25.6,Z1=25.6,ceiling=15.65;
    const stepHeight=.2;
    const stageEdge=BL.studioStage.edge;
    const lowerFloor=(x,z)=>{
      if(z>=16)return 1.4;
      if(Math.abs(x)<3.45&&z>=10.8)return Math.min(7,Math.ceil((z-10.8)/(5.2/7)))*stepHeight;
      if(BL.studioStage.onDeck(x,z))return .6;
      if(Math.abs(x)<3&&z<-7.6&&z>=-9.4)return Math.min(3,Math.ceil((-z-7.6)/.6))*stepHeight;
      return 0;
    };
    // A real split-level interior: lower rooms remain beneath the upper floors. Supports are selected by feet height.
    const upperY=8.1, stair={left:-23.25,right:-19.40,start:11.0,end:-7.9,count:36};
    const tread=(stair.start-stair.end)/stair.count,riser=upperY/stair.count;
    const stairTop=z=>Math.max(0,Math.min(upperY,Math.ceil((stair.start-z)/tread-1e-8)*riser));
    const contains=(s,x,z,pad=0)=>x>=s[0]-pad-1e-8&&x<=s[1]+pad+1e-8&&z>=s[2]-pad-1e-8&&z<=s[3]+pad+1e-8;
    const support=(l,r,a,b,y,bottom)=>{surfaces.push([l,r,a,b,y]);solids.push([l,r,a,b,y,bottom,"support"]);};
    const floor=(x,z,feet,top,actor)=>{
      let y=lowerFloor(x,z);
      if(feet===undefined||feet===null)return y;
      const limit=feet+(actor?.hop>0 ? 1e-5 : .60001);
      for(const s of surfaces)if(s[4]<=limit&&s[4]>y&&contains(s,x,z))y=s[4];
      return y;
    };
    const bounds={minX:-23.55,maxX:23.55,minZ:-24.85,maxZ:24.85};
    const cuboid=(color,x,y,z,w,h,d)=>BL.models.bevelBox({color,w,h,d,bevel:Math.min(w,h,d)*.11,offset:{x,y,z}});
    const addMesh=(geometry,x=0,y=0,z=0,yaw=0)=>{const n=createNode({geometry,position:{x,y,z},rotation:{x:0,y:yaw,z:0}});addChild(root,n);return n;};
    // DSB's own community artwork. Keep images aspect-correct and use only the native picture pipeline.
    const pictureNodes=[],neonFrames=[];
    const imageQuad=(key,w,h,round=false)=>{
      const data=BL.dsbStudioArtwork?.[key];
      if(!data)throw Error("Missing DSB artwork: "+key);
      let image;
      // The picture renderer reliably handles a planar quad; a transparent corner mask clips
      // the dartboard image to its circular inner target without losing any of the figure.
      return {verts:[-w/2,-h/2,0,w/2,-h/2,0,w/2,h/2,0,-w/2,h/2,0],faces:[{i:[0,1,2,3],color:[255,255,255],emissive:.22}],lines:[],castShadow:false,
        imageSurface:{asset:{width:data.w,height:data.h,load:()=>{if(!image){image=new Image();image.src=data.src;}return image;}},rect:[-w/2,-h/2,w,h],cutout:round,bright:.035}};
    };
    const studioPoster=(key,x,y,z,yaw,maxW,maxH,frame=true)=>{
      const data=BL.dsbStudioArtwork?.[key];if(!data)throw Error("Missing DSB artwork: "+key);
      const fit=Math.min(maxW/data.w,maxH/data.h),w=data.w*fit,h=data.h*fit;
      const M=BL.models,normal={x:Math.sin(yaw),z:Math.cos(yaw)};
      const back=M.bevelBox({color:frame?"#53404f":"#695134",w:w+.15,h:h+.15,d:.105,bevel:.025});
      const mount=addMesh(back,x,y,z,yaw);
      // The unglazed print sits inside shallow walnut trim without hiding its supplied border.
      const print=addMesh(imageQuad(key,w,h),x+normal.x*.063,y,z+normal.z*.063,yaw);
      print.sightHidden=true;pictureNodes.push({key,node:print,w,h});
      return mount;
    };
    const wallBeam=(ax,ay,bx,by,z,thick,d,color)=>{const n=block(root,color,(ax+bx)/2,(ay+by)/2,z,Math.hypot(bx-ax,by-ay)+.025,thick,d);n.rotation.z=Math.atan2(by-ay,bx-ax);return n;};
    const sideBeam=(x,ay,az,by,bz,thick,d,color)=>{const n=block(root,color,x,(ay+by)/2,(az+bz)/2,d,thick,Math.hypot(by-ay,bz-az)+.025);n.rotation.x=-Math.atan2(by-ay,bz-az);return n;};
    // Stone mosaic floor: each block is a slightly different limewashed slab separated by pale mortar.
    block(root,"#d3c4c0",0,-.16,0,W,.32,Z1-Z0);
    const tiles=["#b7a8b8","#c0aeb6","#cbbec2","#ab9eb2","#c6b7b7","#b3a5bb","#b9b1bf","#d1c2bd"];
    const floorParts=[];
    for(let i=0;i<17;i++)for(let j=0;j<18;j++){
      const x=-22.59+i*2.824,z=-24.16+j*2.84;
      if(z>16.5||(x>=-12.6&&x<=21.6&&z<-9.4))continue;
      floorParts.push(BL.models.box({color:tiles[(i*17+j*11+(i*j%7))%tiles.length],w:2.774,h:.045,d:2.79,offset:{x,y:.008,z}}));
    }
    addMesh(BL.models.merge(...floorParts));
    // Tall chalk plaster shell, with an actual open panoramic arch on the right, not a painted wall.
    block(root,C.plaster,-24,7,0,.5,14,Z1-Z0);
    block(root,C.plaster,0,7,Z0,W,14,.5);
    block(root,C.cream,0,7,Z1,W,14,.5);
    // Two jambs, the low sill, and the faceted top of the right-hand 24-unit opening.
    for(const [a,b] of [[Z0,-21],[3,Z1]])block(root,C.plaster,24,7,(a+b)/2,.5,14,b-a);
    block(root,C.cream,24,.14,-9,.50,.28,24);
    block(root,C.cream,23.73,.29,-9,.86,.18,24.34);
    for(let i=0;i<36;i++){
      const z=-21+(i+.5)*24/36,opening=7.5+6*Math.sqrt(Math.max(0,1-((z+9)/12)**2));
      block(root,C.plaster,24,(14+opening)/2,z,.5,14-opening+.025,24/36+.03);
    }
    // Quiet geometric relief, pilasters, and soft sconces in the non-window wall.
    for(const z of [-23,-15,-7,1,9,17,23]){
      block(root,C.cream,-23.7,7,z,.36,13.6,.38);
      block(root,C.flush,-23.46,7,z,.10,13,.18);
      if(z>=-7){
        const y=z<=stair.start?Math.max(4,stairTop(z)+2.5):4;
        block(root,C.darkWood,-23.46,y,z,.16,.82,.55);
        block(root,C.amber,-23.30,y,z,.19,.52,.30,.8);
        block(root,C.cream,-23.2,y,z,.045,.58,.47);
      }
    }
    for(const z of [7,15,23,-23]){
      block(root,C.cream,23.7,7,z,.36,13.6,.42);
      block(root,C.flush,23.45,7,z,.1,13,.18);
      block(root,C.darkWood,23.43,4.0,z,.16,.84,.55);
      block(root,C.amber,23.27,4.0,z,.20,.53,.30,.8);
    }
    // Open pitched rafters and exposed wooden ceiling: this loft has no old low auditorium truss.
    for(const side of [-1,1]){
      wallBeam(0,ceiling,side*24,14,0,.40,Z1-Z0,C.darkWood);
      for(const z of [-23,-16,-9,-2,5,12,19,24]){
        wallBeam(0,ceiling-.37,side*23.9,13.63,z,.58,.7,C.timber);
        wallBeam(0,ceiling-.69,side*23.9,13.31,z,.14,.53,"#795f68");
      }
      for(const x of [6.8,13.6,20.4]){
        const y=ceiling-.52-(ceiling-14)*x/24;
        block(root,C.darkWood,side*x,y,0,.42,.55,Z1-Z0);
        block(root,C.timber,side*x,y-.32,0,.31,.16,Z1-Z0);
      }
    }
    block(root,C.darkWood,0,ceiling-.5,0,.82,.72,Z1-Z0);
    block(root,C.timber,0,ceiling-.93,0,.60,.14,Z1-Z0);
    // The Last Ferry. Each rib is cut from one curved profile, hung on the two
    // transverse rafters. The brass stringer follows its lower edge.
    const motion=typeof matchMedia==="function"?matchMedia("(prefers-reduced-motion: reduce)"):null;
    const sparks=[];
    const seaY=.055;
    let ferry,wake;
    const ripples=[];
    {
      const M=BL.models,parts=[],shell={verts:[],faces:[],lines:[],castShadow:false};
      const panel=(c,a,b,d,e,emissive=0)=>{
        const i=shell.verts.length/3;
        shell.verts.push(...a,...b,...d,...e);
        shell.faces.push({i:[i,i+1,i+2,i+3],color:BL.math.hexToRgb(c),emissive});
      };
      for(let i=-8;i<=8;i++){
        const t=i/8,x=i*1.12,span=1-.54*t*t,depth=.55+2.32*span+.52*Math.sin(t*5);
        const edge=(j,dx,dy)=>{
          const u=j/14*2-1;
          return [x+dx,13.02-depth*(1-u*u)+dy,-5.5+u*4.8*span];
        };
        for(let j=0;j<14;j++){
          const a=edge(j,-.235,0),b=edge(j,.235,0),c=edge(j+1,.235,0),d=edge(j+1,-.235,0);
          const A=edge(j,-.235,.34),B=edge(j,.235,.34),D=edge(j+1,-.235,.34),E=edge(j+1,.235,.34);
          panel(i%3?"#af6741":"#c18353",a,b,c,d,.18);
          panel("#754232",A,D,E,B);
          panel("#a35d3e",a,d,D,A,.12);
          panel("#8c4632",b,B,E,c,.14);
          if(j===0)panel("#51302c",a,A,B,b);
          if(j===13)panel("#cb8856",d,c,E,D,.24);
          if(j>=2&&j<12){
            const w=(j===2||j===11)?.038:.064;
            panel("#ffaf51",edge(j,-w,-.014),edge(j,w,-.014),edge(j+1,w,-.014),edge(j+1,-w,-.014),.98);
          }
        }
        for(const s of [-1,1]){
          const z=-5.5+s*3.5*span,y=13.31-depth*(1-(3.5/4.8)**2);
          parts.push(M.beam(x,y,z,x,14.9-Math.abs(x)*.069,z,.042,"#594037"),
            M.box({w:.57,h:.17,d:.27,color:"#935537",offset:{x,y,z}}));
        }
      }
      // Glass fishing floats in knotted nets. Reuse one mesh at several scales.
      const float=[M.lathe({segments:16,profile:[[0,-.71],[.38,-.61],[.64,-.34],[.72,0],[.64,.34],[.38,.61],[0,.71]],color:t=>t<.3?"#ff9433":t<.7?"#ffd06a":"#ee812d",emissive:.95}),
        M.lathe({segments:12,profile:[[0,.61],[.33,.62],[.29,.77],[.12,.85],[0,.85]],color:"#644030"})];
      for(let k=0;k<7;k++)for(const s of [-1,1]){
        const at=j=>{
          const a=j*Math.PI/8,r=.765*Math.sin(a),u=k*Math.PI*2/7+s*.225*j;
          return [r*Math.cos(u),.744*Math.cos(a),r*Math.sin(u)];
        };
        for(let j=0;j<8;j++)float.push(M.beam(...at(j),...at(j+1),.041,"#75422b"));
      }
      const net=M.merge(...float);
      for(const [x,y,z,s] of [[-12.2,9.85,-4,1.14],[13.5,10,-8,.93],[15.4,8.75,-8,.72],[-18.15,5.35,-11,.66]]){
        const n=addMesh(net,x,y,z);n.scale.x=n.scale.y=n.scale.z=s;
        parts.push(M.beam(x,y+.79*s,z,x,x<-17?7.62:15.43-Math.abs(x)*.069,z,.052,"#60412e"));
      }
      addMesh(M.merge(shell,...parts)).geometry.castShadow=false;
      // Fixed pool. A single short ripple of light comes off the sea and ends at the star.
      const glint=M.lathe({segments:5,profile:[[0,-1],[1,0],[0,1]],color:"#86fff1",emissive:1});
      glint.castShadow=false;
      for(let i=0;i<24;i++)sparks.push(addMesh(glint));
    }

    // A genuinely flat studio audience area, entered down the short central entry staircase, not a tiered cinema.
    block(root,C.plaster,0,.7,20.81,W,1.4,9.62);
    const entryParts=[];
    for(let i=0;i<17;i++)for(let j=0;j<4;j++)entryParts.push(BL.models.box({color:tiles[(i*3+j*5)%tiles.length],w:2.77,h:.045,d:2.35,offset:{x:-22.59+i*2.824,y:1.415,z:17.2+j*2.38}}));
    addMesh(BL.models.merge(...entryParts));
    for(let i=0;i<7;i++){
      const y=(i+1)*stepHeight,z=10.8+(i+.5)*5.2/7;
      block(root,C.plaster,0,y/2,z,6.9,y,5.2/7);
      block(root,"#8d839f",0,y+.016,z,6.80,.032,5.2/7-.02);
      block(root,C.amber,0,y-.045,z-5.2/14,6.65,.042,.065,.30);
    }
    // Plaster parapets with rounded corners preserve the central passage and visually frame the entrance.
    for(const side of [-1,1]){
      const x=side*12.92;
      addMesh(cuboid(C.cream,x,1.86,16.0,18.76,.92,.78));
      addMesh(cuboid(C.plaster,x,2.34,16.0,18.84,.16,.86));
      solids.push([side<0?-22.3:3.54,side<0?-3.54:22.3,15.56,16.42,2.45]);
      solids.push([side*3.54-.075,side*3.54+.075,10.8,16.0,2.5]);
      for(let i=0;i<7;i++){
        const y=(i+1)*.2,z=10.8+(i+.5)*5.2/7;
        block(root,C.indigo,side*3.54,y+.55,z,.11,1.1,.11);
        if(i<6)sideBeam(side*3.54,y+1,z,y+1.2,z+5.2/7,.10,.13,C.indigo);
      }
      // Small elevated ledges for creative objects, trailing plants and record crates.
      block(root,C.cream,side*22.2,2.0,18.3,1.85,1.2,4.2);
    }
    // Glazed chips in the limestone floor. The inside and outside edges use
    // one centre line, so the bends leave the two stand-up lanes clear.
    {
      const M=BL.models,tiles={verts:[],faces:[],lines:[],castShadow:false},parts=[];
      const tile=(c,points,e=0)=>{
        const i=tiles.verts.length/3;
        for(const p of points)tiles.verts.push(...p);
        tiles.faces.push({i:[i,i+1,i+2,i+3],color:BL.math.hexToRgb(c),emissive:e});
      };
      const at=(t,offset)=>[.88*Math.sin(t*Math.PI*4)*(.88+.12*Math.cos(t*7))+offset,.045,-7.59+t*18.38];
      for(let i=0;i<102;i++){
        const a=(i+.025)/102,b=(i+.975)/102;
        for(const [l,r,c] of [[-.205,-.157,"#c99657"],[-.145,.145,["#194788","#2762ae","#183d7d","#448eab","#2b4d92"][i%5]],[.157,.205,"#b47a40"]])
          tile(c,[at(a,l),at(b,l),at(b,r),at(a,r)],.16);
      }
      for(const side of [-1,1]){
        for(let i=0;i<10;i++){
          const x=side*1.68,z=-6.9+i*1.87;
          // Warm glaze around each brass fitting reads even when bloom is disabled.
          for(let k=0;k<12;k++){
            const a=k*Math.PI/6,b=(k+1)*Math.PI/6;
            const rim=(angle,r)=>[x+Math.cos(angle)*r,.044,z+Math.sin(angle)*r];
            tile("#db9761",[rim(a,.11),rim(b,.11),rim(b,.194),rim(a,.194)],.39);
          }
          parts.push(M.moved(M.lathe({segments:10,profile:[[.142,0],[.13,.022],[.087,.026]],color:"#96683f"}),x,.034,z),
            M.moved(M.lathe({segments:10,profile:[[.086,.02],[.082,.03],[0,.035]],color:"#ffc062",emissive:.98}),x,.034,z));
        }
        // Two woven runners below each bank, with a narrow diamond border.
        for(const z of [-1.4,5]){
          const x=6.26*side;
          const mat=(dx,dz,w,h,col)=>{
            const l=x+dx-w/2,r=l+w,a=z+dz-h/2,b=a+h;
            tile(col,[[l,.042,a],[l,.042,b],[r,.042,b],[r,.042,a]]);
          };
          mat(0,0,7.48,5.44,"#834544");
          for(const s of [-1,1]){
            mat(s*3.78,0,.076,5.44,"#cf946c");
            mat(0,s*2.76,7.64,.076,"#ce8c68");
            mat(s*3.94,0,.24,5.60,"#363353");
            mat(0,s*2.92,8.12,.24,"#403553");
            for(let i=0;i<20;i++){
              const u=x+(i-9.5)*.395,v=z+s*2.92;
              tile(i%2?"#e7b884":"#c96e50",[[u-.132,.051,v],[u,.051,v+.093],[u+.132,.051,v],[u,.051,v-.093]]);
            }
          }
        }
      }
      addMesh(M.merge(tiles,...parts)).geometry.castShadow=false;
    }
    // A warm coloured stage lip with chamfered ends, central staircase and the same .6-unit platform height.
    const left=-12.5,right=21.5,back=-24.8,front=-9.4;
    const footprint=[[left,back],[right,back],[right,-10.4],[right-1.6,-9.6],[right-3.0,front],[left+3,front],[left+1.6,-9.6],[left,-10.4]];
    const deck={verts:[],faces:[],lines:[]},rgb=BL.math.hexToRgb;
    for(const y of [0,.6])for(const [x,z] of footprint)deck.verts.push(x,y,z);
    const n=footprint.length;
    deck.faces.push({i:Array.from({length:n},(_,i)=>n+i).reverse(),color:rgb("#b39a9e"),emissive:0});
    for(let i=0;i<n;i++)deck.faces.push({i:[(i+1)%n,i,i+n,(i+1)%n+n],color:rgb("#826f8b"),emissive:0});
    addMesh(deck);
    const stageParts=[];
    for(let x=-11.0;x<20;x+=2.78)for(let z=-23.6;z<-9.55;z+=2.78)if(z<stageEdge(x)-1.0)stageParts.push(BL.models.box({color:tiles[(Math.round(x+12)*7+Math.round(z+25)*3)%tiles.length],w:2.72,h:.035,d:2.72,offset:{x,y:.616,z}}));
    addMesh(BL.models.merge(...stageParts));
    for(let i=0;i<3;i++){
      const y=(i+1)*.2,z=-7.6-(i+.5)*.6;
      block(root,C.flush,0,y/2,z,6,y,.6);
      block(root,C.cream,0,y+.018,z,5.88,.036,.58);
    }
    for(const side of [-1,1]){
      const x=side<0?-7.7:12.25,w=side<0?9.5:18.55;
      block(root,"#cfa8bd",x,.52,-9.38,w,.11,.08,.28);
    }
    // ARCHITECTURE: a real arched lower music room under the glazed upper control studio.
    // The openings are built around their apertures. The arched lower nook is genuinely accessible from the hall.
    const archWall=(x0,x1,z,base,top,c,w,spring,rise,color=C.plaster)=>{
      const a=c-w/2,b=c+w/2;
      for(const [l,r] of [[x0,a],[b,x1]])if(r>l){block(root,color,(l+r)/2,(base+top)/2,z,r-l,top-base,.64);solids.push([l,r,z-.34,z+.34,top]);}
      for(let i=0;i<20;i++){
        const x=a+(i+.5)*w/20,opening=spring+rise*Math.sqrt(Math.max(0,1-((x-c)/(w/2))**2));
        block(root,color,x,(opening+top)/2,z,w/20+.027,top-opening+.025,.64);
        solids.push([x-w/40,x+w/40,z-.32,z+.32,top,opening]);
      }
      for(let i=0;i<16;i++){
        const a=i*Math.PI/16,b=(i+1)*Math.PI/16;
        wallBeam(c-w/2*Math.cos(a),spring+rise*Math.sin(a),c-w/2*Math.cos(b),spring+rise*Math.sin(b),z+.34,.23,.22,C.cream);
      }
      for(const x of [c-w/2,c+w/2])block(root,C.cream,x,(base+spring)/2,z+.34,.23,spring-base,.23);
    };
    // Big arch front x−18, with lower studio interior behind it and a translucent upper booth from x−23 to−11.
    archWall(-24,-12.5,-8.5,0,7.85,-18.3,7.8,3.8,2.85);
    block(root,C.cream,-12.40,3.82,-14.5,.52,7.64,11.8);
    // A solid sided nook page is intentional: entrances face the main hall, the rear alcove is not a second exterior.
    solids.push([-12.7,-12.1,-20.4,-8.5,7.64]);
    // The upper music/control loft and rear viewing gallery now have actual walkable slabs.
    const loftDeck=(l,r,a,b)=>{
      const x=(l+r)/2,z=(a+b)/2,w=r-l,d=b-a;
      block(root,C.plaster,x,7.81,z,w,.46,d);
      block(root,C.cream,x,8.04,z,w,.12,d);
      support(l,r,a,b,upperY,7.58);
    };
    loftDeck(-23.75,-11.60,-25.15,-7.85);
    loftDeck(-12.50,-8.0,-25.50,-19.10);
    loftDeck(-8.0,8.0,-25.50,-20.90);
    loftDeck(8.0,22.30,-25.50,-19.10);
    // Long lime-plaster flight beside the music arch; shallow risers, indigo balustrade and warm nosing.
    // Filled stepped plinth prevents access from the side; all walking occurs on its top surfaces.
    const stepMeshes=[],stairMid=(stair.left+stair.right)/2,stairWidth=stair.right-stair.left;
    for(let i=0;i<stair.count;i++){
      const a=stair.start-(i+1)*tread,b=stair.start-i*tread,y=(i+1)*riser,z=(a+b)/2;
      stepMeshes.push(BL.models.box({color:C.plaster,w:stairWidth,h:y,d:tread+.006,offset:{x:stairMid,y:y/2,z}}));
      stepMeshes.push(BL.models.box({color:tiles[(i*3)%tiles.length],w:stairWidth-.06,h:.035,d:tread-.014,offset:{x:stairMid,y:y-.016,z}}));
      stepMeshes.push(BL.models.box({color:C.amber,w:stairWidth-.07,h:.040,d:.045,emissive:.25,offset:{x:stairMid,y:y-.045,z:b-.015}}));
      support(stair.left,stair.right,a,b,y,0);
      // A low plaster stair skirt follows the treads, with real guard rails above it.
      stepMeshes.push(BL.models.box({color:C.cream,w:.23,h:.29,d:tread+.008,offset:{x:stair.right-.06,y:y+.13,z}}));
      solids.push([stair.right-.175,stair.right+.055,a,b,y+1.12,0]);
      if(i%2===0||i===stair.count-1)stepMeshes.push(BL.models.box({color:C.indigo,w:.105,h:.87,d:.105,offset:{x:stair.right-.06,y:y+.68,z}}));
    }
    addMesh(BL.models.merge(...stepMeshes));
    sideBeam(stair.right-.06,.24+.97,stair.start-tread/2,upperY+1.10,stair.end+tread/2,.14,.21,C.darkWood);
    sideBeam(stair.right-.06,.24+.56,stair.start-tread/2,upperY+.68,stair.end+tread/2,.105,.13,C.indigo);
    // The first step is open; an unobtrusive directional plaque marks the way upstairs.
    block(root,C.indigo,-23.20,2.1,11.9,.13,1.05,2.72);
    const stairSign=sign(root,"PRIVATE ROOM",-23.10,2.18,11.9,.26,C.amber);stairSign.rotation.y=Math.PI/2;
    // Guard railing is built in short runs so the stair mouth and doors remain true openings.
    const guardX=(l,r,z)=>{
      const w=r-l;if(w<.05)return;const x=(l+r)/2;
      block(root,C.plaster,x,upperY+.31,z,w,.62,.27);
      block(root,C.cream,x,upperY+.66,z,w+.04,.12,.33);
      for(const yy of [upperY+.83,upperY+1.23])block(root,C.indigo,x,yy,z,w,.13,.14);
      for(let xx=l+.10;xx<r;xx+=.86)block(root,C.indigo,xx,upperY+.98,z,.10,.55,.10);
      solids.push([l,r,z-.18,z+.18,upperY+1.31,upperY]);
    };
    const guardZ=(x,a,b)=>{
      const d=b-a;if(d<.05)return;const z=(a+b)/2;
      block(root,C.plaster,x,upperY+.31,z,.27,.62,d);
      block(root,C.cream,x,upperY+.66,z,.33,.12,d+.04);
      for(const yy of [upperY+.83,upperY+1.23])block(root,C.indigo,x,yy,z,.14,.13,d);
      for(let zz=a+.10;zz<b;zz+=.86)block(root,C.indigo,x,upperY+.98,zz,.10,.55,.10);
      solids.push([x-.18,x+.18,a,b,upperY+1.31,upperY]);
    };
    guardX(-23.75,stair.left,-7.95);guardX(stair.right,-11.60,-7.95);
    guardZ(-11.60,-19.1,-7.95);
    // V7: Yellow's private room. The outer landing, stair access, rear promenade, and roof
    // slab keep the approved V6 footprint. The former transparent control booth now has opaque walls
    // and a generous open side doorway into a proper personal study/sleeping space.
    const bx=-17.4,bz=-16.0,bw=11.2,bd=12.4,baseY=upperY,topY=12.55,entryEdge=-19.18;
    block(root,C.cream,bx,topY,bz,bw+.45,.32,bd+.35);
    solids.push([-23.25,-11.55,-22.38,-9.62,topY+.16,topY-.16]);
    const cabinHeight=topY-baseY, cabinMid=(baseY+topY)/2;
    block(root,"#d9c9bf",(entryEdge-11.8)/2,cabinMid,-22.20,-11.8-entryEdge,cabinHeight,.33);
    solids.push([entryEdge,-11.8,-22.37,-22.03,topY,baseY]);
    block(root,C.plaster,-23.0,cabinMid,bz,.35,cabinHeight,bd);
    solids.push([-23.18,-22.82,-22.20,-9.80,topY,baseY]);
    // Warm whitewash on the audience-facing sides, cobalt joinery and dark timber kickboards.
    block(root,"#d9c4bb",(entryEdge-11.8)/2,cabinMid,-9.79,-11.8-entryEdge,cabinHeight,.33);
    block(root,"#d4c3bf",-11.76,cabinMid,bz,.34,cabinHeight,bd);
    solids.push([entryEdge,-11.70,-9.955,-9.625,topY,baseY],[-11.95,-11.57,-22.04,-9.62,topY,baseY]);
    for(const z of [-9.74,-22.20]){
      for(const x of [-23.0,entryEdge])block(root,C.indigo,x,10.16,z,.18,4.12,.22);
      block(root,C.indigo,(-23.0+entryEdge)/2,12.28,z,entryEdge+23.0+.12,.20,.25);
    }
    for(const z of [-21.9,-18.9,-15.9,-12.9,-9.74]){
      block(root,C.cream,-11.57,10.36,z,.12,4.14,.20);
      block(root,C.indigo,-11.56,8.29,z,.15,.23,.22);
    }
    for(const x of [entryEdge,-17.4,-14.6,-11.8])block(root,C.cream,x,10.38,-9.56,.19,4.24,.12);
    for(const y of [8.36,12.30]){
      block(root,C.indigo,(-11.8+entryEdge)/2,y,-9.56,-11.8-entryEdge,.15,.2);
      block(root,C.indigo,-11.56,y,bz,.20,.15,bd+.15);
    }
    block(root,C.plaster,(-11.8+entryEdge)/2,7.96,-9.67,-11.8-entryEdge+.2,.28,.45);
    block(root,C.rose,(-11.8+entryEdge)/2,8.22,-9.35,-11.8-entryEdge,.055,.09,.55);
    // The existing west passage remains 3.4m wide. A real opening, not a clickable portal, leads inside.
    const doorNear=-12.70,doorFar=-16.25,wallThick=.26,doorHeight=3.35;
    for(const [a,b] of [[-22.20,doorFar],[doorNear,-9.79]]){
      block(root,"#d0c0b9",entryEdge,cabinMid,(a+b)/2,wallThick,cabinHeight,b-a);
      solids.push([entryEdge-wallThick/2,entryEdge+wallThick/2,a,b,topY,baseY]);
      for(const x of [entryEdge-.16,entryEdge+.16])block(root,C.darkWood,x,baseY+.12,(a+b)/2,.07,.24,b-a);
      for(const x of [entryEdge-.16,entryEdge+.16])block(root,C.cream,x,topY-.20,(a+b)/2,.06,.22,b-a);
    }
    block(root,"#d9c9bf",entryEdge,baseY+(doorHeight+cabinHeight)/2,(doorFar+doorNear)/2,wallThick,cabinHeight-doorHeight,doorNear-doorFar);
    solids.push([entryEdge-wallThick/2,entryEdge+wallThick/2,doorFar,doorNear,topY,baseY+doorHeight]);
    for(const z of [doorFar,doorNear])block(root,C.indigo,entryEdge,baseY+doorHeight*.5,z,.38,doorHeight+.09,.15);
    block(root,C.indigo,entryEdge,baseY+doorHeight,(doorFar+doorNear)/2,.38,.16,doorNear-doorFar+.15);
    block(root,"#333b58",entryEdge-.168,baseY+3.89,(doorFar+doorNear)/2,.044,.66,2.77);
    sign(root,"YELLOW",entryEdge-.22,baseY+3.72,(doorFar+doorNear)/2,.59,"#ffdc75").rotation.y=-Math.PI/2;
    // Brass and purple practicals frame the doorway and a quiet pale blue skirting light.
    for(const z of [doorFar-.34,doorNear+.34]){
      block(root,C.darkWood,entryEdge-.195,10.52,z,.15,.67,.40);
      block(root,"#ffbd91",entryEdge-.275,10.52,z,.03,.49,.25,.78);
    }
    // The rear corridor passes behind the existing DSB crest to a genuine scenic viewing wing.
    guardX(-12.0,-8.0,-19.10);guardX(-8.0,8.0,-20.90);guardX(8.0,22.30,-19.10);
    guardZ(22.30,-25.50,-19.10);guardZ(-8.0,-20.90,-19.10);guardZ(8.0,-20.90,-19.10);
    // Tall rounded DSB centre panel extending above the gallery rail; screen/crest remain separate geometries.
    block(root,C.cream,0,4.9,-20.04,15.6,8.7,.64);
    for(let i=0;i<24;i++){
      const x=-7.8+(i+.5)*15.6/24,h=9.25+1.53*Math.sqrt(Math.max(0,1-(x/7.8)**2));
      block(root,C.cream,x,(8.97+h)/2,-20.04,15.6/24+.035,h-8.97+.04,.64);
    }
    solids.push([-7.85,7.85,-20.45,-19.7,10.8]);
    // Small rear arches frame the music equipment bays on either side of the main screen.
    archWall(-12.2,-8.0,-19.85,.6,7.8,-10.1,3.4,3.65,2.25,C.plaster);
    archWall(8.0,17.5,-19.85,.6,7.8,12.75,6.6,3.7,2.65,C.plaster);
    // Warm lamps at the stage and archive arch thresholds.
    for(const [x,y,z] of [[-13.25,5.0,-8.02],[-8.35,5.0,-19.45],[8.35,5.0,-19.45],[17.1,5.0,-19.45],[-19.0,10.9,-9.38],[-11.35,10.7,-9.38]]){
      block(root,C.darkWood,x,y,z,.48,.68,.18);
      block(root,C.amber,x,y,z+.13,.30,.44,.20,.78);
    }
    // Existing 39 seat IDs/order and all fit metadata. Wider spacing and level floor are intentional in this solo preview.
    const furnitureCache=new Map();
    const seatColors={"117,51,63":[58,87,137],"132,59,70":[68,96,152],"88,66,54":[118,89,87],"66,74,85":[64,87,136],"83,91,102":[79,106,158]};
    const deskColors={"112,71,47":[219,203,191],"197,141,83":[227,213,198],"173,121,74":[163,139,130],"104,70,47":[104,91,105],"60,48,51":[49,55,80]};
    const furniture=kind=>{if(furnitureCache.has(kind))return furnitureCache.get(kind);const src=BL.dressing.studio(kind),map=kind==="seat"||kind==="armchair"?seatColors:kind==="host-desk"||kind==="table"||kind==="lounge-table"||kind==="stool"?deskColors:null;const g=map?{...src,faces:src.faces.map(f=>({...f,color:map[f.color.join(",")]||f.color}))}:src;furnitureCache.set(kind,g);return g;};
    const prop=(kind,x,y,z)=>{const node=createNode({geometry:furniture(kind),position:{x,y,z}});addChild(root,node);return node;};
    // Reclaimed listening-room chairs: the identical native sitting anchors remain, but the
    // furniture carries a little wood grain, soft curved corners and three related velvet tones.
    // The three meshes are built once and instanced across the same row positions.
    const audienceLooks=[];
    const listeningChair=variant=>{
      if(audienceLooks[variant])return audienceLooks[variant];
      const M=BL.models,parts=[],upholstery=[["#344f79","#536c96"],["#3f636b","#66858a"],["#994f44","#be705a"]][variant];
      const b=(c,x,y,z,w,h,d)=>M.box({color:c,w,h,d,offset:{x,y,z}});
      const soft=(c,x,y,z,w,h,d,r)=>M.bevelBox({color:c,w,h,d,bevel:r,offset:{x,y,z}});
      parts.push(b("#554653",0,.44,0,1.05,.32,.80),soft(upholstery[0],0,.65,0,1.25,.22,.95,.07),
        soft(upholstery[1],0,1.12,.45,1.25,1.05,.25,.075));
      for(const x of [-.49,.49])for(const z of [-.30,.30])parts.push(b("#775849",x,.15,z,.14,.30,.15));
      // Back panel and warm piping face toward the entrance; arms remain at native fit height.
      parts.push(b("#554653",0,1.13,.584,1.07,.62,.035),b("#9f7d67",0,.805,.588,1.03,.055,.036));
      for(const x of [-.625,.625])parts.push(b("#8c7064",x,.745,0,.142,.06,.92),b("#927b69",x,.82,0,.15,.16,1));
      for(const x of [-.49,.49])parts.push(b("#826c63",x,1.14,.608,.042,.56,.018));
      for(const x of [-.43,.43])for(const y of [.91,1.35])parts.push(b("#cf9651",x,y,.61,.045,.045,.026));
      if(variant===2){
        parts.push(b("#d59d73",.19,1.29,.637,.41,.74,.04),b("#d59d73",.19,1.659,.45,.41,.045,.4));
        for(let j=0;j<7;j++)parts.push(b(j%3?"#824541":"#e8d4b5",.19,.98+j*.097,.662,.41,j%3?.044:.02,.015));
      }
      // Ground the timber feet against the rug without a shadow pass.
      for(let j=0;j<2;j++){
        const shade=M.lathe({profile:[[.79-.11*j,0],[0,0]],segments:16,color:j?"#39252c":"#4c2c30"});
        for(let k=2;k<shade.verts.length;k+=3)shade.verts[k]*=.76;
        parts.push(M.moved(shade,0,.08+j*.007,.045));
      }
      const g=M.merge(...parts);audienceLooks[variant]=g;return g;
    };

    // Public seat IDs and their room coordinates predate the flat floor. Preserve
    // the sitter's offset from the cushion, including the fit for a deep body.
    const publicSeat=(seat,x,y,z)=>{
      seat.studioId=seats.length;
      seat.roomOffset={x:x-seat.x,y:y-seat.floor,z:z-seat.z};
      seats.push(seat);
    };
    const audienceSeat=(x,z,roomX,roomY,roomZ)=>{const variant=Math.abs(x)>14?1:(Math.round((z+3)/3.2)+Math.round(Math.abs(x)/2.3))%4===0?2:0;const chair=createNode({geometry:listeningChair(variant),position:{x,y:0,z}});addChild(root,chair);chair.scale.y=.75;const seat={x,y:.4875,z,ry:Math.PI,viewYaw:Math.atan2(x,z+13.4),frontClearance:.21,seatFront:.475,trimHeight:.0825,floor:0,walkAt:{x,z:z-1.45},sitter:null,allowWeapons:true,lockMovement:true};publicSeat(seat,roomX,roomY,roomZ);solids.push([x-.66,x+.66,z-.42,z+.55,1.40]);return seat;};
    for(let row=0;row<4;row++)for(const side of [-1,1])for(let col=0;col<4;col++){
      audienceSeat(side*(2.8+col*2.3),-3+row*3.2,side*(2.4+col*1.6),(row+1)*.75,-2.1+row*3);
    }
    // Four quieter informal lounge seats preserve the original lounge seat IDs after the main audience.
    for(const side of [-1,1])for(const [z,roomZ] of [[4.2,.1],[9.2,4.6]]){
      audienceSeat(side*16,z,side*14,3,roomZ);
      prop("lounge-table",side*17.55,0,z-1.25);
      block(root,C.amber,side*17.55,1.0,z-1.25,.16,.23,.16,.65);
      solids.push([side*17.55-.53,side*17.55+.53,z-1.8,z-.7,1.1]);
    }
    const guestSeats=[];
    for(const [x,standX] of [[-5,-7],[-2,0]]){const facing=.30;guestSeats.push({x,y:1.25,z:-13.4,ry:facing,viewYaw:Math.PI+facing,frontClearance:.32,seatFront:.695,trimHeight:.11,floor:.6,walkAt:{x:standX,z:-13.4},sitter:null,allowWeapons:true,lockMovement:true});solids.push([x-1.04,x+1.04,-14.22,-12.58,2.15]);}
    const hostSeat={counterHeight:1.04,counterEdge:.94,x:5.8,y:1.25,z:-15.2,ry:0,viewYaw:Math.PI,frontClearance:.32,seatFront:.695,trimHeight:.11,floor:.6,walkAt:{x:9.1,z:-13.3},sitter:null,allowWeapons:true,lockMovement:true};
    publicSeat(hostSeat,4.2,.6,-15.2);
    publicSeat(guestSeats[0],-5,.6,-13.4);
    publicSeat(guestSeats[1],-2,.6,-13.4);
    const stageSeats=[...guestSeats,hostSeat];
    // The historic 7×3.5 local/media rectangle is retained. The larger real screen is a 12×6 scaled quad.
    const screenGeometry={verts:[-3.5,-1.75,0,3.5,-1.75,0,3.5,1.75,0,-3.5,1.75,0],faces:[{i:[0,1,2,3],color:[0,0,0],emissive:0}],lines:[],castShadow:false};
    const screen=createNode({geometry:screenGeometry,position:{x:0,y:4.15,z:-19.62},scale:{x:12/7,y:12/7,z:1}});addChild(root,screen);
    // The entrance is the threshold of Yellow's loft, not a theatre lobby.
    const exitDoor=block(root,C.indigo,0,3.10,25.24,2.8,3.15,.22);
    block(root,C.blue,0,3.10,25.07,2.25,2.65,.15);
    for(const x of [-1.56,1.56])block(root,C.cream,x,3.10,24.98,.23,3.40,.26);
    block(root,C.cream,0,4.80,24.98,3.3,.25,.26);
    sign(root,"EXIT",0,4.29,24.78,.44,C.cyan).rotation.y=Math.PI;
    // The original jukebox remains a decorative DSB Spaces cabinet, now backed by the rear wall.
    const jukebox=prop("jukebox",-9.2,1.4,24.58);jukebox.rotation.y=Math.PI;
    solids.push([-9.95,-8.45,23.78,25.18,4.18]);
    addMesh(cuboid(C.indigo,-9.2,4.69,25.13,3.18,.54,.24));
    const jbLabel=sign(root,"DSB SPACES",-9.2,4.54,24.98,.42,C.amber);jbLabel.rotation.y=Math.PI;
    // Flush glowing accent strips pick out the listening corner; none extend into its walking space.
    for(const x of [-10.44,-7.96])block(root,C.cyan,x,3.75,25.11,.07,2.3,.10,.55);
    // The DSB house broadcast platform: sculpted furniture instead of industrial theatre fittings.
    // All details are low-poly merged meshes; the central live video remains the native single quad.
    {
      const M=BL.models, rgb=BL.math.hexToRgb, cream="#f0d7c3", white="#f7ead7", midnight="#26314e", denim="#435d91", ink="#17233e", gold="#ffc06a", wood="#945f48", rosy="#e08aa3";
      const bx=(c,x,y,z,w,h,d,e=0)=>M.box({color:c,w,h,d,offset:{x,y,z},emissive:e});
      const bb=(c,x,y,z,w,h,d,bevel,e=0)=>M.bevelBox({color:c,w,h,d,bevel:Math.min(bevel,w*.45,h*.45,d*.45),offset:{x,y,z},emissive:e});
      const mov=(g,x,y,z)=>M.moved(g,x,y,z);
      const lat=(c,x,y,z,profile,e=0,segments=16)=>mov(M.lathe({profile,color:c,emissive:e,segments}),x,y,z);
      const disk=(c,x,y,z,r,h=.055,e=0)=>lat(c,x,y,z,[[0,-h/2],[r,-h/2],[r,h/2],[0,h/2]],e,24);
      const oval=(c,x,y,z,rx,rz,h=.045,e=0)=>{const g=M.lathe({profile:[[0,-h/2],[1,-h/2],[1,h/2],[0,h/2]],segments:48,color:c,emissive:e});for(let i=0;i<g.verts.length;i+=3){g.verts[i]*=rx;g.verts[i+2]*=rz;}return mov(g,x,y,z);};
      const vertDisk=(c,x,y,z,r,h=.055,e=0)=>mov(M.turnedX(M.lathe({profile:[[0,-h/2],[r,-h/2],[r,h/2],[0,h/2]],segments:32,color:c,emissive:e}),Math.PI/2),x,y,z);
      const mesh=(parts,x=0,y=0,z=0,yaw=0)=>{const n=createNode({geometry:M.merge(...parts),position:{x,y,z},rotation:{x:0,y:yaw,z:0}});addChild(root,n);return n;};
      const solid=(x,z,rx,rz,top)=>solids.push([x-rx,x+rx,z-rz,z+rz,top]);
      const art=()=>({verts:[],faces:[],lines:[],castShadow:false});
      const face=(g,c,points,z,e=.15)=>{let a=0;for(let i=0;i<points.length;i++){const p=points[i],q=points[(i+1)%points.length];a+=p[0]*q[1]-q[0]*p[1];}const ids=[];for(const p of points){ids.push(g.verts.length/3);g.verts.push(p[0],p[1],z);}if(a<0)ids.reverse();g.faces.push({i:ids,color:rgb(c),emissive:e});};
      const stroke=(g,c,points,z,w,e=.75)=>{for(let i=1;i<points.length;i++){const p=points[i-1],q=points[i],dx=q[0]-p[0],dy=q[1]-p[1],l=Math.hypot(dx,dy)||1,nx=-dy*w/(2*l),ny=dx*w/(2*l);face(g,c,[[p[0]+nx,p[1]+ny],[p[0]-nx,p[1]-ny],[q[0]-nx,q[1]-ny],[q[0]+nx,q[1]+ny]],z,e);}};
      const putArt=(g,x,y,z)=>addChild(root,createNode({geometry:g,position:{x,y,z}}));
      // A substantial carved wooden/ink bezel leaves the video opening itself empty for playback.
      mesh([bb("#624548",0,4.15,-19.88,12.84,6.82,.20,.08),bb(ink,0,4.15,-19.815,12.46,6.44,.085,.025),bx("#e9ad81",0,.91,-19.69,12.73,.075,.05,.22),bx("#e9ad81",0,7.39,-19.69,12.73,.075,.05,.18)]);
      // Real neon-look tubing: red glass coated over a dim base, three native brightness levels.
      // Keep the approved monogram silhouette, orbit and little star; avoid any rapid strobe.
      const glyphs=[[[0,0],[0,2],[.86,2],[1.35,1.8],[1.62,1.44],[1.62,.56],[1.35,.2],[.86,0],[0,0]],[[1.5,1.92],[.38,1.92],[0,1.64],[0,1.30],[.34,1.06],[1.11,.94],[1.47,.69],[1.47,.33],[1.15,.06],[0,.06]],[[0,0],[0,2],[.94,2],[1.42,1.8],[1.50,1.46],[1.23,1.13],[0,1.02],[1.21,1.02],[1.59,.70],[1.58,.35],[1.20,.06],[0,0]]];
      const orbit=[];for(let i=0;i<27;i++){const a=2.0+i*1.50*Math.PI/26;orbit.push([4.75*Math.cos(a),.39+1.42*Math.sin(a)]);}
      const star=[[4.35,2.1],[4.58,2.57],[4.79,2.1],[5.29,1.89],[4.79,1.72],[4.58,1.20],[4.35,1.72],[3.86,1.89]];
      for(const [i,tone,core,em] of [[0,"#591b35","#9f3443",.32],[1,"#e02e40","#ff7177",.88],[2,"#ff384c","#ffac9e",1.0]]){
        const logo=art();
        for(let k=0;k<glyphs.length;k++){const p=glyphs[k].map(([x,y])=>[x-3.15+k*2.08+y*.16,y]);
          stroke(logo,"#4f2336",p,.005,.48,.04);stroke(logo,tone,p,.041,.37,em);stroke(logo,core,p,.067,.095,em);}
        // Break the orbit around the subtitle so both lines stay clear from the back row.
        for(const arc of [orbit.slice(0,13),orbit.slice(19)]){
          stroke(logo,"#592739",arc,.015,.19,.04);stroke(logo,tone,arc,.043,.144,em);stroke(logo,core,arc,.066,.048,em);
        }
        // Bends of the small return tube, spaced to read from the landing.
        const word=[[[.43,.53],[.09,.53],[0,.46],[0,.33],[.08,.27],[.35,.27],[.43,.2],[.43,.07],[.35,0],[0,0]],
          [[0,.53],[.46,.53]],[[0,.53],[0,.1],[.09,0],[.34,0],[.43,.1],[.43,.53]],
          [[0,0],[0,.53],[.29,.53],[.43,.4],[.43,.13],[.29,0],[0,0]],[[.21,0],[.21,.53]],
          [[0,.12],[0,.41],[.1,.53],[.33,.53],[.43,.41],[.43,.12],[.33,0],[.1,0],[0,.12]]];
        for(let k=0;k<word.length;k++){
          const path=word[k].map(([x,y])=>[x+(k-2.5)*.82-.22,y-.76]);
          for(const pts of k===1?[path,[[-1.22,-.23],[-1.22,-.76]]]:[path]){
            stroke(logo,"#702537",pts,.005,.22,.07);stroke(logo,tone,pts,.041,.145,em);
            stroke(logo,core,pts,.067,.071,em);
          }
        }
        for(let j=0;j<star.length;j++)face(logo,tone,[[4.57,1.89],star[j],star[(j+1)%star.length]],.07,em);
        const parent=createNode({visible:i===1});addChild(root,parent);
        addChild(parent,createNode({geometry:logo,position:{x:0,y:8.35,z:-19.65}}));

        neonFrames.push(parent);
      }
      // An informal talk-corner: tapered timber legs, sculpted upholstery, mustard cushions, small pillows.
      const chair=(x,z,yaw,host=false)=>{
        const p=[bb(midnight,0,.39,0,1.92,.52,1.52,.14),bb(host?"#466181":denim,0,.65,.1,1.70,.22,1.19,.11),bb("#344a7a",0,1.17,-.55,1.89,1.05,.47,.18),bb(denim,0,1.19,-.337,1.59,.8,.21,.10)];
        for(const s of [-1,1]){p.push(bb(host?"#526c8d":"#486796",s*.86,.78,.08,.28,.46,1.38,.13));p.push(bb("#746050",s*.86,.93,.12,.19,.075,1.14,.035));}
        for(const xx of [-.69,.69])for(const zz of [-.53,.53])p.push(bb("#9f704d",xx,.12,zz,.17,.27,.15,.035));
        if(!host){const p1=bb("#d9a254",0,0,0,.67,.67,.19,.10);p.push(mov(M.turnedZ(p1,-.15),x<-3?.44:-.43,1.15,-.15));p.push(bb("#ffd683",x<-3?.44:-.43,1.15,-.04,.49,.42,.045,.02));}
        mesh(p,x,.6,z,yaw);solid(x,z,1.03,.82,2.31);
      };
      chair(-5,-13.4,.30);chair(-2,-13.4,.30);chair(5.8,-15.2,0,true);
      // Layered oval kilims, contrasting the room's flagstone rather than repeating an aisle carpet.
      const rug=(x,z,rx,rz,tone,edge,center)=>{const p=[oval(edge,0,.028,0,rx,rz),oval(tone,0,.054,0,rx-.13,rz-.13),oval(center,0,.078,0,rx-.34,rz-.34,.012)];for(let i=0;i<24;i++){const a=i*Math.PI/12;const g=bb(i%2?edge:tone,0,0,0,.15,.012,.27,.004);p.push(mov(M.turnedY(g,a),Math.sin(a)*(rx-.17),.095,Math.cos(a)*(rz-.17)));}mesh(p,x,.6,z);};
      rug(-3.55,-12.7,4.65,2.78,"#aa684e","#6f423b","#d79e59");rug(5.8,-13.7,3.8,2.71,"#78517f","#4b426e","#b6708f");rug(13.45,-12.1,2.05,1.72,"#605585","#403557","#8170b0");
      // Coffee table has a real rounded wood top, a pottery planter, espresso and note cards.
      const foliage=(p,x,y,z,s=1)=>{p.push(lat("#d79e77",x,y,z,[[0,0],[.22*s,0],[.31*s,.38*s],[.25*s,.41*s],[.19*s,.41*s]],0,12));p.push(bx("#725542",x,y+.38*s,z,.34*s,.025,.34*s));for(let i=0;i<7;i++){const a=i*2.399,dx=Math.sin(a)*(.18+.05*(i%3))*s,dz=Math.cos(a)*(.18+.05*(i%3))*s,yy=y+(.64+.13*(i%3))*s;p.push(M.beam(x,y+.35*s,z,x+dx,yy,z+dz,.035*s,"#596847"));p.push(mov(M.turnedY(M.turnedZ(bb(i%3?"#657b4d":"#8c9960",0,0,0,.35*s,.11*s,.19*s,.045*s),i%2?.37:-.37),a),x+dx,yy,z+dz));}};
      const cup=(p,x,y,z,c)=>{p.push(lat(c,x,y,z,[[0,0],[.13,0],[.15,.21],[.13,.23],[.10,.23],[.09,.07]],0,12),disk("#634938",x,y+.20,z,.09,.017));p.push(mov(M.turnedZ(M.torus(.077,.024,c,0,10,5),Math.PI/2),x+.145,y+.14,z));};
      {
        const p=[oval("#bd8861",0,.63,0,1.51,.80,.15)];for(const s of [-1,1])for(const t of [-1,1])p.push(M.beam(s*.94,.60,t*.43,s*1.07,.03,t*.55,.16,wood));
        foliage(p,0,.70,-.06,.78);cup(p,-.65,.705,.18,"#f5d4b8");cup(p,.67,.705,.19,"#6e9fa8");p.push(bb("#ccb391",.23,.717,-.47,.48,.025,.29,.008),bb("#855b75",.22,.748,-.46,.39,.032,.24,.009));mesh(p,-3.5,.6,-11.65);solid(-3.5,-11.65,1.51,.8,1.31);
      }
      // Distinct custom white host desk: rounded plaster body, graphic wave in cobalt, sunrise in gold.
      const dx=5.8,dz=-13.3;
      mesh([bb("#debaa6",0,.47,0,4.48,.91,1.72,.13),bb(white,0,.98,0,4.65,.12,1.88,.045),bb("#edc3ad",0,.125,.79,4.24,.16,.17,.034)],dx,.6,dz);
      solid(dx,dz,2.32,.94,1.64);
      const waves=art();
      const wave=(c,cy,th,phase)=>{for(let i=0;i<30;i++){const x=-2.08+i*4.16/30,n=-2.08+(i+1)*4.16/30,y=cy+.12*Math.sin(x*1.46+phase),q=cy+.12*Math.sin(n*1.46+phase);face(waves,c,[[x,y],[n,q],[n,q+th],[x,y+th]],.868,.14);}};
      const sun=[];for(let i=0;i<24;i++){const a=i*Math.PI/12;sun.push([1.13+.34*Math.cos(a),.57+.34*Math.sin(a)]);}face(waves,"#e9aa4d",sun,.86,.27);wave("#405b9a",.19,.20,.6);wave("#80628c",.37,.11,1.28);
      for(let i=0;i<3;i++){const x=-1.85+i*.20,y=.72+(i%2)*.10;const p=[];for(let j=0;j<12;j++){const a=j*Math.PI/6;p.push([x+.075*Math.cos(a),y+.075*Math.sin(a)]);}face(waves,["#a17569","#6e719a","#e5af55"][i],p,.873,.12);}
      putArt(waves,dx,.6,dz);
      // Laptop/monitor, jointed microphone arm, lamp and a small stack of show notes.
      {
        // Keep the middle of the host's view free. The little meter faces the chair on -Z.
        const p=[bb("#515569",-.64,1.07,.17,.53,.06,.33,.028),bb("#394057",-.64,1.15,.17,.09,.18,.09,.02),
          bb("#313b52",-.64,1.32,.17,.79,.40,.08,.034),bb("#1c243a",-.64,1.32,.122,.71,.327,.021,.01),
          bb("#a8b1c8",-.62,1.06,-.25,.67,.035,.23,.012),bb("#eed8aa",.42,1.06,.30,.67,.035,.37,.012),bb("#8d6381",.43,1.087,.31,.52,.028,.29,.010)];
        for(let j=0;j<31;j++){
          const h=.016+.19*Math.abs(Math.sin(j*.51)*Math.cos(j*2.1));
          p.push(bx(j%5?"#7acbc7":"#f6b971",-.94+j*.02,1.32,.108,.012,h,.009,.52));
        }
        const arm="#302944";
        p.push(disk(arm,-1.76,1.07,.44,.17,.11),M.beam(-1.76,1.10,.44,-1.76,1.55,.14,.065,arm),
          M.beam(-1.76,1.55,.14,-1.33,1.64,-.38,.057,arm),M.beam(-1.33,1.64,-.38,-.79,1.42,-.58,.05,arm),
          vertDisk("#343149",-.79,1.42,-.58,.082,.24),vertDisk("#cc975b",-.79,1.42,-.65,.086,.027,.22),
          vertDisk("#777082",-.79,1.42,-.714,.076,.045,.1));
        const lx=1.62,lz=-.05;p.push(disk("#9c735c",lx,1.06,lz,.25,.07),lat("#ba895b",lx,1.09,lz,[[.045,0],[.045,.41]],0,10),lat("#d69953",lx,1.46,lz,[[.32,0],[.30,.18],[.22,.3],[.08,.34]],.42),disk("#ffe2a0",lx,1.466,lz,.28,.025,.88));cup(p,1.03,1.04,.38,"#d9b7a2");
        mesh(p,dx,.6,dz);
      }
      // Arc lamp pools warm shade over the conversational corner, not a row of overhead spot boxes.
      {
        const p=[disk("#a67753",0,.07,0,.46,.13),lat("#ad805b",0,.10,0,[[.045,0],[.045,2.25]],0,12)];const path=[];for(let i=0;i<=12;i++){const a=i*Math.PI/2/12;path.push([1.8*(1-Math.cos(a)),2.35+1.52*Math.sin(a),0]);}for(let i=1;i<path.length;i++)p.push(M.beam(...path[i-1],...path[i],.075,"#ba906b"));p.push(lat("#f0c983",1.8,3.52,0,[[.56,0],[.52,.18],[.31,.43],[.075,.46]],.28),disk("#ffe8ae",1.8,3.531,0,.49,.026,.92));mesh(p,-8.8,.6,-15.8);solid(-8.8,-15.8,.47,.47,4.6);
      }
      // Backline: walnut-front amplifiers, analog rack meters / reel recorder, guitar cases and instruments.
      const amp=(x,z,w=1.65)=>{const p=[bb(wood,0,.64,0,w,1.28,.75,.07),bb("#453f52",0,.59,.395,w-.18,.90,.05,.02),bb("#b69d79",0,1.11,.40,w-.18,.21,.06,.025)];for(let i=0;i<6;i++)p.push(vertDisk(i===0?"#d6bf8c":"#514a50",(i-2.5)*w/8,1.12,.45,.045,.05,.12));for(let i=0;i<9;i++)p.push(bx("#71685e",-w*.39+i*w*.097,.59,.43,.025,.70,.015));p.push(bx("#b89f7c",0,.20,.445,w*.82,.05,.022));mesh(p,x,.6,z);solid(x,z,w/2+.03,.41,1.92);};
      amp(-10.35,-18.48,1.86);amp(15.10,-17.85,1.70);
      const rack=(x,y,z,w=1.65,h=3.45)=>{
        const p=[bb("#4d3e51",0,h/2,0,w,h,.88,.065),bb("#25293e",0,h/2,.455,w-.16,h-.18,.06,.025)];
        for(let i=0;i<6;i++){const yy=.28+i*(h*.60)/6;p.push(bb(i%2?"#78667b":"#4f5867",0,yy,.514,w-.23,.25,.07,.015));for(let j=0;j<5;j++)p.push(vertDisk(j===0?"#dab45b":"#aa9bad",-w*.34+j*w*.16,yy,.568,.042,.04,j===0?.37:0));p.push(bx("#efad65",w*.30,yy,.575,.12,.047,.02,.65));}
        const ry=h*.76;p.push(bb("#b8a49b",0,ry,.52,w-.23,h*.31,.07,.03));for(const s of [-1,1]){const xx=s*w*.22;p.push(vertDisk("#77717e",xx,ry+.18,.59,w*.22,.09),vertDisk("#d8c2ad",xx,ry+.18,.65,w*.18,.04));for(let j=0;j<3;j++){const a=j*Math.PI*2/3;p.push(vertDisk("#5a5662",xx+Math.cos(a)*w*.09,ry+.18+Math.sin(a)*w*.09,.68,w*.045,.025));}p.push(vertDisk("#bb9c78",xx,ry+.18,.70,.06,.035));}p.push(bx("#f2b76e",0,ry-.28,.60,w*.5,.10,.025,.53));mesh(p,x,y,z);
      };
      rack(10.55,.6,-18.65,1.85,3.6);solid(10.55,-18.65,.98,.46,4.2);
      rack(-8.65,.6,-18.65,1.45,2.75);solid(-8.65,-18.65,.78,.46,3.35);
      const guitar=(x,z,c,a)=>{const p=[];const body=[[-.31,-.54],[-.50,-.29],[-.46,.05],[-.20,.21],[-.18,.38],[.13,.38],[.26,.19],[.48,.12],[.50,-.24],[.31,-.51],[0,-.60]];for(let i=0;i<body.length;i++)p.push(mov(M.prism([[0,0],body[i],body[(i+1)%body.length]],.12,c),0,.92,0));p.push(bb("#dfc39e",0,1.65,.025,.16,1.16,.11,.03),bb("#5d4547",0,1.67,.095,.12,1.13,.04,.01),bb(c,0,2.31,.015,.25,.32,.13,.04));for(let j=0;j<8;j++)p.push(bx("#b8a896",0,1.21+j*.12,.127,.13,.015,.013));for(let j=0;j<4;j++)p.push(bx("#e8d1b3",-.045+j*.03,1.40,.15,.009,1.64,.008));p.push(bb("#e0c3a9",0,.81,.092,.35,.15,.06,.025),bb("#453b4a",0,.57,.10,.28,.10,.065,.028));for(const s of [-1,1])p.push(M.beam(0,.15,-.10,s*.43,.02,.29,.065,"#473d50"));const turned=p.map(g=>M.turnedZ(g,a));mesh(turned,x,.6,z,.13);solid(x,z,.56,.45,3.1);};
      guitar(-10.9,-16.55,"#b77650",.10);guitar(-9.45,-16.60,"#5e8a9b",-.08);guitar(12.55,-18.05,"#e3b46e",.06);
      const records=(x,z)=>{const p=[bb("#986749",0,.38,0,1.05,.76,.80,.05),bb("#7f533e",0,.47,.39,1.07,.48,.075,.025)];for(let i=0;i<7;i++)p.push(bb(["#d8a868","#b6758d","#647ba3","#cfa8a1"][i%4],-.39+i*.13,.81,.08,.075,.56,.65,.02));mesh(p,x,.6,z,.14);solid(x,z,.56,.44,1.68);};records(14.1,-18.8);
      // Open-mic on the unobstructed window-side stage, with a round stand and its own violet carpet.
      {
        const mouth=BL.contributors.traitsFor("YellowBrokeIt").height*14/16-.05,p=[disk("#302942",0,.06,0,.42,.10),lat("#c1a8ad",0,.11,0,[[.035,0],[.035,mouth-.14]],0,10),bb("#38334a",0,mouth,0,.20,.28,.18,.03),bb("#b9b1b8",0,mouth+.08,.01,.21,.13,.19,.045)];mesh(p,13.45,.6,-12.1);}
      // Pottery and modest olive foliage at the stage sides add the Yellow-house feeling, not decorative panels.
      for(const [x,z,s] of [[-8.8,-11.65,1.55],[16.4,-15.6,1.82]]){const p=[];foliage(p,0,0,0,s);mesh(p,x,.6,z);solid(x,z,.52,.52,.6+s);}

    }

    // V5: static, lived-in sound-making details, with the original stage furniture and clear routes unchanged.
    {
      const M=BL.models, oak="#a77c5e", walnut="#5b414b", cream="#f4dcbb", dark="#272b43", ink="#203452", cobalt="#405987", cyan="#61c9d2", rose="#dc729c", ochre="#dfb069";
      const b=(c,x,y,z,w,h,d,e=0)=>M.box({color:c,w,h,d,offset:{x,y,z},emissive:e});
      const bevel=(c,x,y,z,w,h,d,e=0)=>M.bevelBox({color:c,w,h,d,bevel:Math.min(w,h,d)*.15,offset:{x,y,z},emissive:e});
      const hdisc=(c,x,y,z,r,d,e=0,n=12)=>M.moved(M.lathe({color:c,profile:[[0,-d/2],[r,-d/2],[r,d/2],[0,d/2]],segments:n,emissive:e}),x,y,z);
      const disc=(c,x,y,z,r,d,e=0,n=18)=>M.moved(M.turnedX(M.lathe({color:c,profile:[[0,-d/2],[r,-d/2],[r,d/2],[0,d/2]],segments:n,emissive:e}),Math.PI/2),x,y,z);
      const put=(p,x=0,y=0,z=0,yaw=0)=>addMesh(M.merge(...p),x,y,z,yaw);
      const cable=(p,path,width=.035,c=dark,e=0)=>{for(let i=1;i<path.length;i++)p.push(M.beam(...path[i-1],...path[i],width,c,e));};
      const circle=(p,x,y,z,r,c,width=.044,e=.1,start=0,end=Math.PI*2,n=20)=>{const a=[];for(let i=0;i<=n;i++){const t=start+(end-start)*i/n;a.push([x+r*Math.cos(t),y+r*Math.sin(t),z]);}cable(p,a,width,c,e);};

      // Deep in the existing backline arches: layered cyan, navy and dusty-rose acoustic felt
      // slats, not extra walls. The dark recesses lend depth and reveal the bay beyond the instruments.
      for(const [x,w,seed] of [[-10.2,3.55,0],[12.85,5.55,2]]){
        const p=[bevel(walnut,0,0,0,w,4.52,.11),b(dark,0,0,.072,w-.18,4.32,.08)];
        const n=Math.floor(w/.22);
        for(let i=0;i<n;i++){
          const xx=(i-(n-1)/2)*(w-.30)/n, level=.2+.45*Math.sin(i*.48+seed)+.26*Math.cos(i*.83);
          p.push(b(i%5===0?oak:(i%3?ink:cobalt),xx,0,.132,.105,4.10,.10));
          p.push(b(i%4?cobalt:cyan,xx,level-.74,.196,.137,1.08+Math.abs(level),.07,.15));
          if(i%4===0)p.push(b(rose,xx,level+.84,.201,.105,.23,.08,.28));
        }
        put(p,x,3.52,-25.23,0);
      }

      // Left-stage sidewall: unique found-object signal relief, brass reels, pale cyan tube and
      // hand-made timber surround. Thin raised wall-mounted work, never part of player navigation.
      {
        const p=[bevel(walnut,0,0,0,4.05,3.82,.15),b("#3b3156",0,0,.092,3.83,3.60,.045)];
        for(let i=0;i<17;i++)p.push(b(i%4?ink:cobalt,-1.69+i*.21,0,.135,.11,3.28,.055));
        const reels=[[-.82,.62,1.00,ochre],[.91,-.48,.77,cyan]];
        for(const [x,y,r,c] of reels){
          p.push(disc(walnut,x,y,.20,r+.07,.08),disc(c,x,y,.255,r,.06,.24),disc(dark,x,y,.30,r*.83,.038));
          for(let j=0;j<3;j++){const a=j*Math.PI*2/3;p.push(M.beam(x+.15*r*Math.cos(a),y+.15*r*Math.sin(a),.33,x+.76*r*Math.cos(a),y+.76*r*Math.sin(a),.33,r*.12,c,.16));}
          circle(p,x,y,.34,r*.66,c,.025,.17,0,Math.PI*2,15);
          p.push(disc(c,x,y,.36,r*.19,.045,.24),disc(dark,x,y,.391,r*.066,.025));
        }
        // Unspooled illuminated tape has a deliberately irregular rhythm rather than a logo.
        cable(p,[[-1.60,-.79,.235],[-1.37,-1.05,.235],[-.61,-1.06,.235],[-.26,-.80,.235],[.06,.16,.235],[.4,.74,.235],[1.22,1.04,.235],[1.61,.91,.235]],.075,cyan,.72);
        for(const yy of [-1.76,1.76])p.push(b(oak,0,yy,.17,3.80,.095,.13));
        put(p,-12.06,4.49,-15.30,Math.PI/2);
      }

      // Scoop-like independent strips inside the two backline arch jambs, only above the floor.
      // Emissive cores match the other practical lighting; a dark housing keeps the luxe effect quiet.
      for(const [x,c] of [[-11.79,cyan],[-8.42,ochre],[9.36,ochre],[16.18,rose]]){
        const p=[bevel(walnut,0,0,0,.19,2.1,.10),bevel(c,0,0,.065,.070,1.78,.075,.68)];
        for(const y of [-.98,.98])p.push(b(oak,0,y,.09,.16,.08,.08));
        put(p,x,2.83,-19.35);
      }

      // Rug-level floor pedals and real low-profile cable loops beside the mic and backline.
      // They hug the deck, leave the original microphone approach and all seat walkAt points free.
      {
        const p=[bevel(dark,0,.045,0,1.09,.088,.68)];
        for(let i=0;i<3;i++){
          const x=(i-1)*.34,c=[ochre,cobalt,rose][i];
          p.push(bevel(c,x,.115,-.04,.27,.12,.43),b(dark,x,.181,-.08,.22,.025,.17));
          for(let j=0;j<3;j++)p.push(hdisc(cream,x-.071+j*.071,.206,-.14,.024,.036));
          p.push(hdisc("#a0a9b5",x,.19,.09,.049,.043),b(cyan,x+.071,.207,-.05,.034,.018,.024,.82));
        }
        for(const s of [-1,1])p.push(b(walnut,s*.49,.04,0,.045,.11,.73));
        put(p,13.50,.70,-13.10,.08);
        const cables=[];
        const arc=(x,z,r,a0,a1,n=14,y=.655)=>Array.from({length:n+1},(_,i)=>{const a=a0+(a1-a0)*i/n;return[x+Math.cos(a)*r,y,z+Math.sin(a)*r];});
        cable(cables,[[13.45,.65,-12.10],[13.74,.65,-12.31],[14.05,.65,-12.34],[14.17,.65,-12.62],[13.97,.65,-12.89]],.041,dark);
        cable(cables,[[14.0,.65,-13.38],[14.4,.65,-13.69],[14.78,.65,-14.3],[14.43,.65,-15.10],[14.55,.65,-15.97],[15.0,.65,-16.3],[15.10,.65,-17.48]],.041,dark);
        for(const r of [.30,.39,.48])cable(cables,arc(-10.00,-17.60,r,.12,Math.PI*2+.10,17),.036,dark);
        cable(cables,[[-10.35,.65,-18.48],[-10.16,.65,-18.01],[-9.77,.65,-17.67],[-9.32,.65,-17.40],[-9.45,.65,-16.60]],.040,dark);
        put(cables);
      }

      // On the desk, a small analog patch mixer, pads and a slightly tangled headphone lead.
      // These are fixed props on the existing desk top, not extra interaction targets.
      {
        const p=[bevel(dark,0,.045,0,.93,.09,.47),bevel("#72728d",0,.098,0,.85,.055,.40)];
        for(let i=0;i<6;i++){
          const x=-.34+i*.138;p.push(hdisc(dark,x,.141,-.11,.031,.045),b(ink,x,.126,.055,.025,.015,.19),b(cream,x,.150,.01+(i%3)*.035,.058,.043,.049),b(i%3?cyan:ochre,x,.145,-.028,.050,.016,.028,.75));
        }
        put(p,6.70,1.64,-13.56,.04);
        const lead=[];
        cable(lead,[[7.14,1.68,-13.52],[7.33,1.68,-13.43],[7.37,1.68,-13.13],[7.22,1.68,-12.99],[7.10,1.68,-13.11],[7.23,1.68,-13.23],[7.37,1.68,-13.19]],.025,dark);
        put(lead);
      }

      // Lower music room: a tactile note/patch panel over the synth area with hanging headphones,
      // coiled lead and tiny differing session cards. All attach to the inner face of the solid wall.
      {
        const p=[bevel(walnut,0,0,0,3.18,2.70,.12),b("#a88068",0,0,.075,2.98,2.5,.04)];
        for(let j=0;j<5;j++)for(let i=0;i<9;i++)p.push(disc(walnut,-1.20+i*.30,-.90+j*.45,.102,.018,.022,0,8));
        for(const [x,y,c,a] of [[.45,.73,cream,.10],[1.02,.68,rose,-.10],[.68,.17,ochre,-.12]]){
          const q=[b(c,0,0,0,.42,.48,.029),b(ink,0,.07,.019,.29,.025,.016),b(cobalt,-.045,-.06,.019,.19,.024,.016),b(ink,.02,-.16,.019,.24,.022,.015)];
          for(const g of q)p.push(M.moved(M.turnedZ(g,a),x,y,.139));p.push(disc(cream,x,y+.21,.174,.035,.038));
        }
        const strap=[];for(let i=0;i<=14;i++){const a=Math.PI*i/14;strap.push([-.75+.46*Math.cos(a),.03+.63*Math.sin(a),.225]);}
        cable(p,strap,.095,dark);for(const s of [-1,1])p.push(bevel(cobalt,-.75+s*.46,-.10,.22,.19,.39,.20),bevel(dark,-.75+s*.36,-.10,.245,.16,.27,.15));
        circle(p,.55,-.56,.21,.33,ink,.05,0,0,Math.PI*2,16);
        circle(p,.55,-.56,.24,.27,dark,.043,0,0,Math.PI*2,14);
        cable(p,[[.55,-.22,.25],[.82,-.18,.25],[1.13,-.30,.25],[1.22,-.54,.25],[1.06,-.80,.25]],.045,dark);
        put(p,-12.74,3.32,-17.10,-Math.PI/2);
      }
      // A restrained antique brass track of three little indicator lamps over the patch board.
      {
        const p=[bevel(walnut,0,0,0,2.10,.17,.17)];
        for(const [i,c] of [[-1,ochre],[0,rose],[1,cyan]])p.push(bevel(dark,i*.68,-.08,.12,.45,.17,.22),bevel(c,i*.68,-.15,.22,.28,.10,.14,.76));
        put(p,-12.74,4.87,-17.10,-Math.PI/2);
      }
    }

    // V6 stage: hand-glazed acoustic relief, sculpted ribs and quiet optical detail around the
    // existing broadcast set. All wall relief hugs the existing solid faces, clear of the screen and arches.
    {
      const M=BL.models, rgb=BL.math.hexToRgb, chalk="#ead6c4", putty="#b5a2a4", ink="#232c4b", indigo="#405a85", blue="#5b86a4", teal="#6fb9bb", copper="#aa7660", clay="#c88d77", gold="#efbd7b", blush="#cb86a5";
      const b=(c,x,y,z,w,h,d,e=0)=>M.box({color:c,w,h,d,offset:{x,y,z},emissive:e});
      const bevel=(c,x,y,z,w,h,d,e=0)=>M.bevelBox({color:c,w,h,d,bevel:Math.min(w,h,d)*.13,offset:{x,y,z},emissive:e});
      const put=(p,x=0,y=0,z=0,yaw=0)=>addMesh(M.merge(...p),x,y,z,yaw);
      const geo=()=>({verts:[],faces:[],lines:[]});
      const face=(g,c,pts,e=0)=>{const a=g.verts.length/3;for(const p of pts)g.verts.push(...p);g.faces.push({i:pts.map((_,i)=>a+i),color:rgb(c),emissive:e});};
      // A set of subtly flared, folded plaster reeds. Their facets model an actual sculpted sound diffuser,
      // while the asymmetric glazes take the colours of the two talk corners. No overlap with the media or crest.
      for(const side of [-1,1]){
        const p=[],g=geo(),baseZ=-19.704;
        p.push(b(putty,side*7.07,4.62,-19.67,1.22,7.53,.08),b(ink,side*7.07,4.62,-19.608,1.13,7.45,.055));
        for(let j=0;j<4;j++){
          const xx=side*(6.65+.285*j),bottom=.97+j*.17,top=9.16-.16*j+(side===1?.06:0),n=18;
          const slice=i=>{
            const t=i/n,y=bottom+t*(top-bottom),width=.078+.031*Math.sin(Math.PI*t),drift=side*.040*Math.sin(t*Math.PI*2+j*.64),depth=.14+.095*Math.sin(Math.PI*t)**2+.035*Math.sin(t*Math.PI*3+j*.8),x=xx+drift;
            return [[x-width,y,baseZ+.11],[x-width*.30,y,baseZ+depth],[x+width*.50,y,baseZ+depth+.055],[x+width,y,baseZ+.11]];
          };
          const colors=side<0?[chalk,clay,copper]:[chalk,blue,indigo];
          for(let i=0;i<n;i++){
            const a=slice(i),q=slice(i+1);
            for(let k=0;k<3;k++)face(g,colors[(k+j)%3],[a[k],a[k+1],q[k+1],q[k]],.045);
            face(g,putty,[a[3],a[0],q[0],q[3]],0);
            if(i%3===0){
              const t=(i+.42)/n,v=bottom+(top-bottom)*t;
              // Sparse luminous enamel in the grooves, no bright continuous strip flanking the screen.
              p.push(b(j%2?(side<0?gold:teal):(side<0?clay:blue),xx,v,baseZ+.31,.065,.11,.027,j===1||j===2?.55:.13));
            }
          }
          face(g,colors[j%3],slice(0).slice().reverse());face(g,colors[j%3],slice(n));
        }
        p.push(g);put(p);
      }
      // Real concentric arch bands in hand-glazed, slightly irregular ceramic. A short solid copper inlay
      // catches the existing practical lights. They follow the outside of the original arch trim;
      // every original opening, threshold light and accessible jamb remains visible and clear.
      const arcBand=(g,cx,spring,rx,ry,w,depth,z,a0,a1,n,colA,colB,colC,e=0)=>{
        const pt=(t,r,zz)=>[cx+(rx+r)*Math.cos(t),spring+(ry+r*.83)*Math.sin(t),zz];
        for(let i=0;i<n;i++){
          const a=a0+(a1-a0)*i/n,q=a0+(a1-a0)*(i+1)/n,za=z+depth;
          const v0=pt(a,0,z),v1=pt(q,0,z),v2=pt(q,w,z),v3=pt(a,w,z),f0=pt(a,0,za),f1=pt(q,0,za),f2=pt(q,w,za),f3=pt(a,w,za);
          face(g,i%7===2?colB:colA,[f0,f3,f2,f1],e);face(g,colC,[v0,f0,f1,v1]);face(g,colB,[v3,v2,f2,f3]);
          if(i===0)face(g,colC,[v0,v3,f3,f0]);if(i===n-1)face(g,colB,[v1,f1,f2,v2]);
        }
      };
      {
        const p=[],g=geo(),x=12.75,y=3.7,z=-19.48;
        arcBand(g,x,y,3.47,2.83,.24,.14,z,0,Math.PI,28,indigo,blue,ink,.05);
        arcBand(g,x,y,3.74,3.05,.12,.19,z,0,Math.PI,28,gold,copper,copper,.21);
        arcBand(g,x,y,3.90,3.18,.15,.13,z,0,Math.PI,28,chalk,putty,clay,.03);
        // Continue the right arch bands down as individual ceramic jamb tiles. Keep the two original
        // pink/amber vertical practical strips and the facade sconces in their own clear lanes.
        for(const s of [-1,1])for(let i=0;i<7;i++){
          const yy=1.12+i*.375;
          p.push(bevel(i%3===1?blue:indigo,x+s*3.59,yy,z+.055,.20,.343,.13),bevel(i%4===0?copper:gold,x+s*3.80,yy,z+.105,.095,.343,.18,.18),bevel(i%3===0?putty:chalk,x+s*3.974,yy,z+.075,.13,.343,.15));
        }
        // The narrow left arch receives only top relief (its sconce and jamb strips sit close to the opening).
        arcBand(g,-10.1,3.65,1.84,2.42,.095,.135,z,.56,Math.PI-.56,16,copper,clay,putty,.11);
        arcBand(g,-10.1,3.65,1.96,2.56,.105,.17,z,.62,Math.PI-.62,16,teal,blue,ink,.12);
        p.push(g);put(p);
      }
      // Original three-dimensional "Harbor Signal" sculpture in the deep backline wing at stage right.
      // Layered bent acoustic panels and an inset enamel wave form an abstract sea-and-radio-frequency relief.
      // The panel is entirely on the rear wall, under the gallery floor, behind the microphone lane.
      {
        const p=[],g=geo(),cx=19.40,cy=4.10,z=-25.20;
        p.push(bevel("#75606a",0,0,-.045,5.90,5.64,.15),bevel(ink,0,0,.052,5.66,5.41,.10));
        // A curved edge in each horizontal lamella is fixed to a wood backing. The contour and depth
        // vary from row to row instead of repeating a standard rectangular wooden slat.
        for(let k=0;k<11;k++){
          const y=-2.33+k*.46,amp=.15+.028*k,segments=22;
          const path=i=>{const t=i/segments,u=(t-.5)*5.30,curve=amp*Math.sin(t*5.55+k*.57)+.08*Math.sin(t*10.1+k*.34),front=.10+.14*Math.sin(Math.PI*t)**2+.06*Math.cos(t*7+k*.4),half=.16+.016*Math.sin(t*4+k);return [[u,y+curve-half,.09],[u,y+curve-half,front],[u,y+curve+half,front+.075],[u,y+curve+half,.09]];};
          for(let i=0;i<segments;i++){
            const a=path(i),q=path(i+1);
            face(g,k<5?(k%3?indigo:blue):k===9?copper:k%3?chalk:putty,[a[1],q[1],q[2],a[2]],.06);face(g,k<5?ink:clay,[a[0],q[0],q[1],a[1]]);face(g,k<5?blue:chalk,[a[2],q[2],q[3],a[3]]);
          }
          face(g,k<5?blue:clay,path(0).slice().reverse());face(g,k<5?blue:clay,path(segments));
        }
        // An asymmetric lenticular enamel sun perches on the acoustic horizon. It is an actual relief,
        // open in the middle so the acoustic strips remain visible through the geometric cutout.
        const arc=(r0,r1,c,a0,a1,e,depth)=>{
          for(let i=0;i<22;i++){
            const a=a0+(a1-a0)*i/22,q=a0+(a1-a0)*(i+1)/22;
            const pt=(r,t,z)=>[.82+r*Math.cos(t),.71+r*Math.sin(t)*.91,z];
            const a0p=pt(r0,a,.26),a1p=pt(r1,a,.26),q0p=pt(r0,q,.26),q1p=pt(r1,q,.26),a0f=pt(r0,a,depth),a1f=pt(r1,a,depth),q0f=pt(r0,q,depth),q1f=pt(r1,q,depth);
            face(g,c,[a0f,a1f,q1f,q0f],e);face(g,copper,[a1p,q1p,q1f,a1f]);face(g,putty,[a0p,a0f,q0f,q0p]);
          }
        };
        arc(1.05,1.35,gold,.12,Math.PI*1.78,.26,.41);arc(.77,.90,blush,.50,Math.PI*1.59,.20,.43);
        // A single, low-key aqua zigzag winds below the broken enamel disc.
        const wave=[];for(let i=0;i<=22;i++){const t=i/22;wave.push([-2.63+t*5.26,-1.03+.31*Math.sin(t*10.2)+.18*Math.cos(t*19.2),.36]);}
        for(let i=1;i<wave.length;i++)p.push(M.beam(...wave[i-1],...wave[i],.070,teal,.48));
        for(const xx of [-2.71,2.71])p.push(b(copper,xx,0,.16,.085,5.15,.095,.11));
        p.push(g);put(p,cx,cy,z);
      }
      // Inlaid glazed wave tiles on the broadcast riser. They decorate only its vertical face; the
      // central three steps and the stage-edge collision profile are untouched.
      for(const [a,d] of [[-9.36,-3.04],[3.04,18.36]]){
        const p=[],g=geo(),n=a<0?6:15,w=(d-a)/n;
        for(let i=0;i<n;i++){
          const x=a+w*(i+.5),last=a>0&&i===n-1;
          p.push(b(last?"#784124":i%4===0?blue:ink,x,.273,-9.376,w-.018,.31,.043));
          if(last){
            p.push(M.moved(BL.factoryModels.smoothBitcoin(.263,.022,"#ffcd6c",.83),x,.273,-9.326));
            continue;
          }
          for(let j=0;j<5;j++){
            const l=x-w*.487+j*w*.194,r=l+w*.194,y=.24+.083*Math.sin(l*1.62),v=.24+.083*Math.sin(r*1.62);
            face(g,i%3?teal:chalk,[[l,y,-9.345],[r,v,-9.345],[r,v+.064,-9.345],[l,y+.064,-9.345]],.36);
          }
        }
        p.push(b(clay,(a+d)/2,.094,-9.378,d-a,.045,.045),b(copper,(a+d)/2,.451,-9.378,d-a,.035,.043,.15),g);put(p);
      }
      // Personal things fixed on existing stage furniture: a woven runner over a guest-chair outside
      // arm, a cassette and pencil on the conversation table, and a quiet panel seam beneath the host lamp.
      {
        const p=[bevel("#b47773",-.87,.986,.04,.205,.048,.79),bevel("#b47773",-.985,.811,.04,.058,.36,.78)];
        for(let i=0;i<7;i++){
          const zz=-.28+i*.105,c=i%3===0?chalk:gold;
          p.push(b(c,-.87,1.012,zz,.203,.012,.031),b(c,-1.018,.811,zz,.014,.315,.026));
        }
        for(let i=0;i<7;i++)p.push(b(copper,-1.013,.61,-.29+i*.11,.018,.065,.022));
        put(p,-5,.6,-13.4,.30);
        const q=[bevel(ink,0,0,0,.41,.035,.25),b(clay,0,.024,.021,.34,.014,.11),b(chalk,-.092,.032,.021,.080,.012,.064),b(chalk,.092,.032,.021,.080,.012,.064),b(ink,0,.034,-.047,.17,.011,.035)];
        put(q,-4.21,1.322,-11.99,-.21);
        const pencil=M.turnedY(b(gold,0,0,0,.032,.031,.31),.48);
        put([pencil],-4.04,1.304,-11.92);
        put([b(copper,1.44,.702,.878,.62,.045,.025),b("#674e57",1.74,.61,.889,.045,.162,.024),b(gold,1.74,.625,.904,.020,.10,.018,.22)],5.8,.6,-13.3);
      }
    }

    // Cycladic music lounge: lived-in timber, woven surfaces, flowering bougainvillea, olive foliage and instrument gear.
    // Static meshes are merged per furnished pocket. The only collision footprints added are those of floor furniture.
    {
      const V=BL.models, cream="#ead5ba", pale="#f2e3cb", timber="#936a52", wood="#bc956e", dark="#483b48", navy="#384e76", blue="#597a9f", indigo="#3f476f", pink="#cc528b", pinkLight="#e77cae", green="#5e8051", green2="#819854", yellow="#ffce5a", teal="#6bb8c5";
      const q=(x,y,z,w,h,d,c,e=0)=>V.box({w,h,d,color:c,emissive:e,offset:{x,y,z}});
      const rounded=(x,y,z,w,h,d,c,e=0)=>V.bevelBox({w,h,d,color:c,emissive:e,bevel:Math.min(w,h,d)*.15,offset:{x,y,z}});
      const turn=(x,y,z,prof,c,e=0,n=12)=>V.moved(V.lathe({profile:prof,color:c,emissive:e,segments:n}),x,y,z);
      const orb=(x,y,z,r,c,e=0)=>turn(x,y,z,[[0,-r],[r*.7,-r*.7],[r,0],[r*.7,r*.7],[0,r]],c,e,8);
      const disk=(x,y,z,r,h,c,e=0)=>turn(x,y,z,[[0,-h/2],[r,-h/2],[r,h/2],[0,h/2]],c,e,18);
      const faceDisk=(x,y,z,r,h,c,e=0)=>V.moved(V.turnedX(V.lathe({profile:[[0,-h/2],[r,-h/2],[r,h/2],[0,h/2]],segments:18,color:c,emissive:e}),Math.PI/2),x,y,z);
      const put=(p,x,y,z,yaw=0)=>{const n=createNode({geometry:V.merge(...p),position:{x,y,z},rotation:{x:0,y:yaw,z:0}});addChild(root,n);return n;};
      const footprint=(x,z,w,d,yaw=0,top=undefined)=>{const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw)),hx=(w*c+d*s)/2,hz=(w*s+d*c)/2;solids.push([x-hx,x+hx,z-hz,z+hz,top]);};
      const pot=(x,y,z,flower=false,scale=1,solid=true)=>{
        const p=[turn(0,0,0,[[0,.03],[.36,.03],[.46,.21],[.48,.57],[.40,.69],[.35,.69],[.35,.59]],navy),disk(0,.59,0,.39,.035,"#56483d")];
        const trunk=flower?"#725441":"#8d8270";
        for(let stem=0;stem<(flower?5:3);stem++){
          const a=stem*2.39996+.12,rx=Math.sin(a)*(.35+.07*(stem%2)),rz=Math.cos(a)*(.35+.07*(stem%2)),h=1.28+.17*(stem%3);
          p.push(V.beam(0,.57,0,rx,h,rz,.055,trunk));
          for(let j=0;j<4;j++){
            const t=j/4,beta=a+j*1.72,px=rx*(.5+t)+.24*Math.sin(beta),pz=rz*(.5+t)+.24*Math.cos(beta),py=h*.82+.16*j;
            p.push(V.beam(rx,h-.16,rz,px,py,pz,.025,trunk));
            // Flat lanceolate olive foliage rather than a stock spherical tree.
            for(let k=0;k<3;k++){
              const g=V.turnedY(V.turnedX(q(0,0,0,.14,.08,.28,(j+k+stem)%3?green:green2),.42),beta+k*1.8);
              p.push(V.moved(g,px+.12*Math.sin(k*2.1),py+.07*k,pz+.10*Math.cos(k*2.1)));
            }
            if(flower)for(let k=0;k<3;k++)p.push(V.moved(V.turnedY(q(0,0,0,.18,.15,.18,(k+j)%2?pink:pinkLight,.05),k*1.3),px+.13*Math.sin(k*2.1),py+.22+.05*(k%2),pz+.13*Math.cos(k*2.1)));
          }
        }
        const n=put(p,x,y,z);n.scale.x=n.scale.y=n.scale.z=scale;if(solid)footprint(x,z,.96*scale,.96*scale,0,y+2.25*scale);return n;
      };
      const cascade=(x,y,z,yaw,flower=false,seed=0)=>{
        // A little rectangular planter on the rail, with deterministic asymmetric hanging strands and flowers.
        const p=[rounded(0,.13,0,1.56,.36,.52,timber),q(0,.32,0,1.39,.025,.42,"#674f42")];
        for(let i=0;i<6;i++){
          let prev=[-.63+i*.245,.36,.15],length=1.05+.28*((i+seed)%4);
          for(let j=0;j<6;j++){
            const t=(j+1)/6,next=[-.63+i*.245+.10*Math.sin(i*2.4+j*.8),.34-t*length,.23+.08*Math.sin(j*1.7+i)];
            p.push(V.beam(...prev,...next,.022,"#5d6e43"));
            for(const sign of [-1,1]){
              p.push(V.moved(V.turnedZ(q(0,0,0,.18,.11,.08,(i+j)%3?green:green2),sign*.66),next[0]+sign*.075,next[1]-.02,next[2]+.025));
              if(flower&&(i+j)%3===0)p.push(q(next[0]+sign*.08,next[1]+.025,next[2]+.10,.145,.14,.145,(i+j)%2?pinkLight:pink,.09));
            }
            prev=next;
          }
        }
        put(p,x,y,z,yaw);
      };
      const lampParts=(x,y,z,c=yellow)=>[disk(x,y+.045,z,.12,.08,timber),turn(x,y,z,[[.025,.08],[.028,.45]],dark),turn(x,y,z,[[.255,.41],[.18,.60],[.09,.69]],c,.75),disk(x,y+.417,z,.215,.025,cream,.49)];
      const lava=(x,y,z)=>[turn(x,y,z,[[.13,0],[.13,.08],[.09,.17]],navy),turn(x,y,z,[[.09,.17],[.17,.43],[.14,.55],[.05,.72]],teal,.55),orb(x-.01,y+.31,z+.03,.07,"#c1f5da",.9),orb(x+.03,y+.52,z+.01,.055,"#d3f5e3",.8),turn(x,y,z,[[.05,.72],[.10,.78],[.10,.80]],navy)];
      const crt=(x,y,z)=>[rounded(x,y+.26,z,.70,.53,.44,timber),rounded(x-.055,y+.28,z+.235,.52,.39,.07,dark,.03),rounded(x-.055,y+.28,z+.275,.46,.32,.022,"#4d91ae",.58),q(x-.05,y+.32,z+.291,.36,.018,.008,"#b9e5d6",.58),q(x-.12,y+.23,z+.292,.22,.022,.008,"#bdd4a8",.44),faceDisk(x+.255,y+.31,z+.228,.038,.03,cream),faceDisk(x+.255,y+.20,z+.228,.038,.03,cream)];
      const records=(x,y,z,count=10)=>{
        const p=[],cols=["#cc8290","#caae87",blue,"#769c9b",indigo,cream,"#b86c7d"];
        for(let i=0;i<count;i++){
          const dx=(i-(count-1)/2)*.057,h=.43+.027*(i%3);
          p.push(q(x+dx,y+h/2,z,.046,h,.35,cols[i%cols.length])); if(i%3===0)p.push(q(x+dx,y+.12,z+.183,.035,.021,.011,cream,.07));
        }
        return p;
      };
      const turntable=(x,y,z)=>[rounded(x,y+.06,z,.91,.12,.59,timber),rounded(x,y+.13,z,.85,.042,.53,dark),disk(x-.13,y+.16,z,.233,.025,"#302c38"),disk(x-.13,y+.18,z,.067,.012,pink,.15),disk(x-.13,y+.192,z,.016,.025,cream),disk(x+.33,y+.17,z-.15,.05,.06,dark),V.beam(x+.33,y+.21,z-.15,x+.10,y+.196,z+.13,.023,cream),q(x+.10,y+.19,z+.13,.06,.03,.075,dark)];
      const shelving=(x,y,z,yaw,w=2.8,h=1.5,high=false,solid=true)=>{
        const p=[q(0,h/2,-.25,w,h,.10,timber),rounded(0,.08,0,w,.12,.55,timber),rounded(0,h-.05,0,w,.12,.60,wood)];
        for(const a of [-1,0,1])p.push(q(a*(w/2-.06),h/2,0,.085,h,.55,wood));
        const shelves=h>2.0?[.68,1.35,2.0]:[.67];
        for(const yy of shelves)if(yy<h-.11)p.push(q(0,yy,0,w,.08,.55,wood));
        for(const side of [-1,1])for(let row=0;row<(h>2.0?3:2);row++){
          const cy=.145+row*.67,xx=side*w/4;
          p.push(...records(xx,cy,.005,Math.min(14,Math.floor(w/.23))));
          const n=side*w/4+.14; p.push(q(n,cy+.18,.22,.28,.36,.028,row?pink:blue,.06),faceDisk(n,cy+.18,.241,.096,.012,row?cream:yellow,.12));
        }
        if(!high){p.push(...crt(-w*.27,h,.005),...lava(w*.24,h,.015),...lampParts(w*.40,h,-.02));}
        else{p.push(...lava(w*.27,h,.025),...lampParts(-w*.31,h,.025));}
        put(p,x,y,z,yaw);if(solid)footprint(x,z,w,.64,yaw,y+h+.8);
      };
      const recordConsole=(x,y,z,yaw,w=2.4)=>{
        const p=[rounded(0,.08,0,w,.16,.82,cream),rounded(0,1.00,0,w,.16,.82,cream),
          rounded(-w/2+.075,.54,0,.15,1.0,.82,cream),rounded(w/2-.075,.54,0,.15,1.0,.82,cream),
          q(0,.54,-.35,w-.22,.80,.09,timber),q(0,.30,.15,w-.30,.075,.53,wood)];
        for(const a of [-1,1])p.push(...records(a*w*.24,.34,.15,Math.floor(w/.25)));
        p.push(q(0,.57,.10,.08,.73,.60,cream),...turntable(-w*.20,1.10,0),...lava(w*.32,1.11,0),
          V.moved(V.turnedX(V.torus(.18,.035,indigo,0,10,5),Math.PI/2),w*.15,1.22,.05),rounded(w*.04,1.17,.05,.15,.13,.18,navy),rounded(w*.26,1.17,.05,.15,.13,.18,navy));
        put(p,x,y,z,yaw);footprint(x,z,w,.86,yaw,y+1.9);
      };
      const keyboard=(x,y,z,yaw)=>{
        const p=[rounded(0,.88,0,1.78,.16,.71,timber),q(0,.97,-.11,1.63,.036,.38,navy)];
        for(let i=0;i<23;i++)p.push(q(-.76+i*.069,.991,.16,.061,.025,.31,cream));
        for(let i=0;i<22;i++)if(i%7!==2&&i%7!==6)p.push(q(-.725+i*.069,1.034,.09,.036,.049,.18,dark));
        for(let i=0;i<10;i++){p.push(disk(-.72+i*.16,1.014,-.23,.035,.045,dark),q(-.72+i*.16,1.005,-.05,.035,.019,.027,i%3?teal:yellow,.5));}
        for(const s of [-1,1]){p.push(V.beam(s*.66,.09,-.27,-s*.55,.80,-.27,.065,dark),V.beam(s*.66,.09,.27,-s*.55,.80,.27,.065,dark));}
        put(p,x,y,z,yaw);footprint(x,z,1.80,.74,yaw,y+1.06);
      };
      const guitar=(x,y,z,yaw,c)=>{
        const p=[rounded(0,.47,0,.52,.53,.15,c),rounded(0,.25,0,.39,.35,.15,c),rounded(0,.71,0,.20,.38,.15,c),q(0,1.07,.01,.115,.81,.10,timber),rounded(0,1.53,.01,.20,.28,.115,timber),faceDisk(0,.48,.10,.116,.018,dark),q(0,.35,.111,.24,.048,.03,dark)];
        for(let i=0;i<5;i++)p.push(q(-.04+.020*i,.96,.072,.006,1.16,.009,cream));
        for(let i=0;i<6;i++)p.push(q(0,.86+i*.092,.067,.12,.01,.009,cream));
        for(const s of [-1,1])for(let i=0;i<3;i++)p.push(q(s*.113,1.44+i*.07,.008,.06,.023,.035,cream));
        put(p,x,y,z,yaw);
      };
      const painter=(x,y,z,yaw,variant=0,w=2.05,h=2.45)=>{
        // Original Aegean print: compact vertical wall art; color bands and sun over a cubist settlement.
        const p=[rounded(0,0,0,w,h,.08,wood),q(0,0,.05,w-.13,h-.13,.022,cream),q(0,0,.067,w-.25,h-.25,.012,variant?indigo:"#805c96",.1)];
        p.push(faceDisk(variant?.35:-.30,h*.23,.079,h*.12,.008,variant?pinkLight:"#eca470",.28));
        for(let i=0;i<5;i++)p.push(q(0,-h*.36+i*.038,.080,w-.27,.045,.009,i%2?"#6e75a6":blue,.09));
        for(let i=0;i<5;i++){const xx=-w*.34+i*w*.14,base=-h*.20+i*.1*(variant?1:-1);p.push(q(xx,base,.086,w*.145,h*.19,.014,pale,.10),q(xx+.035,base-.035,.095,w*.04,h*.073,.01,indigo));if(i%2)p.push(q(xx,base+h*.10,.094,w*.17,.045,.01,blue));}
        put(p,x,y,z,yaw);
      };
      const lantern=(x,y,z,solid=true)=>{
        const p=[rounded(0,.05,0,.41,.10,.41,dark),rounded(0,.58,0,.43,.09,.43,dark),rounded(0,.31,0,.30,.49,.30,"#ffe2a4",1)];
        for(const a of [-1,1])for(const b of [-1,1])p.push(q(a*.177,.31,b*.177,.043,.48,.043,dark));
        p.push(V.moved(V.turnedX(V.torus(.11,.018,dark,0,12,5),Math.PI/2),0,.68,0));put(p,x,y,z);if(solid)footprint(x,z,.42,.42,0,y+.75);
      };
      const recordCrate=(x,y,z,yaw)=>{
        const p=[q(0,.05,0,.82,.10,.67,navy),q(0,.25,-.31,.82,.42,.065,navy)];for(const s of [-1,1]){p.push(q(s*.41,.25,0,.06,.42,.67,navy));for(let i=0;i<4;i++)p.push(q(0,.10+i*.092,s*.31,.81,.055,.05,navy));}p.push(...records(0,.10,0,12));
        put(p,x,y,z,yaw);footprint(x,z,.84,.68,yaw,y+.58);
      };
      const loungeSofa=(x,y,z,yaw,shade)=>{
        const p=[rounded(0,.22,0,2.72,.31,1.08,timber),rounded(0,.68,-.45,2.48,.88,.25,shade),rounded(-1.22,.49,.02,.28,.59,1.11,shade),rounded(1.22,.49,.02,.28,.59,1.11,shade)];
        for(const a of [-.57,.57])p.push(rounded(a,.42,.07,1.03,.22,.85,shade),rounded(a,.74,-.32,1.02,.52,.21,shade));
        for(const a of [-1,1])for(const b of [-1,1])p.push(q(a*1.04,.063,b*.37,.12,.126,.12,timber));
        p.push(V.moved(V.turnedZ(rounded(0,0,0,.43,.45,.17,yellow),-.21),-.78,.80,-.18));
        p.push(V.moved(V.turnedZ(rounded(0,0,0,.39,.39,.16,cream),.29),.80,.74,-.18));
        put(p,x,y,z,yaw);footprint(x,z,2.76,1.12,yaw,y+1.12);
      };
      const loungeTable=(x,y,z)=>{
        const p=[disk(0,.48,0,.42,.09,wood),disk(0,.07,0,.30,.10,timber),turn(0,0,0,[[.064,.12],[.064,.43]],timber),...lampParts(-.13,.53,.04),rounded(.17,.57,.10,.34,.055,.23,blue),q(.17,.61,.10,.30,.022,.19,cream)];
        put(p,x,y,z);footprint(x,z,.86,.86,0,y+1.20);
      };
      const wovenMat=(x,y,z,w,d,yaw)=>{
        const p=[q(0,.018,0,w,.036,d,"#a48b91")];
        for(const s of [-1,1]){p.push(q(s*(w/2-.13),.04,0,.12,.011,d-.25,pale),q(0,.04,s*(d/2-.13),w-.25,.011,.12,indigo));}
        for(let i=0;i<7;i++)p.push(q(0,.038,-d*.37+i*d*.123,w*.72,.012,.09,i%2?indigo:"#c09495"));
        put(p,x,y,z,yaw);
      };
      // Actual V2 architecture anchors (left ground arch, right lounge/entry, scenic upper mezzanine).
      // Both nook furniture clusters face the room from deep behind the open 7.8 m arch; its approach stays clear.
      shelving(-20.05,0,-18.05,0,3.55,2.43,false,true);
      keyboard(-16.35,0,-15.60,0);
      wovenMat(-17.3,0,-15.3,3.5,3.3,0);
      pot(-20.64,0,-11.80,false,1.0);
      pot(-14.65,0,-18.0,false,.9);
      guitar(-22.72,2.25,-15.85,Math.PI/2,navy);
      guitar(-22.72,2.21,-14.92,Math.PI/2,timber);
      guitar(-22.72,2.30,-13.95,Math.PI/2,"#a25d61");
      painter(-22.63,3.9,-11.85,Math.PI/2,0,1.63,1.90);
      // Record library against the rear wall; the retained jukebox keeps a clear 2.2m approach.
      recordConsole(-13.65,1.4,24.65,Math.PI,4.15);
      recordCrate(-11.82,1.4,22.94,Math.PI);
      studioPoster("grooves",-13.7,4.36,25.22,Math.PI,2.28,2.95);
      studioPoster("hodl",-16.2,4.53,25.22,Math.PI,1.72,2.05);
      pot(-17.2,1.4,24.25,false,1.07);
      // A low, informal listening lounge occupies the former counter area. The door's central passage
      // and the broad route between the opposing wall and stairway are deliberately left open.
      wovenMat(8.55,1.4,22.40,6.45,4.4,0);
      loungeSofa(6.9,1.4,24.30,Math.PI,navy);
      loungeTable(7.10,1.4,21.60);
      shelving(12.1,1.4,24.60,Math.PI,3.65,1.7,false,true);
      studioPoster("mixtape",6.25,4.42,25.22,Math.PI,2.45,3.05);
      studioPoster("banana",9.38,4.62,25.22,Math.PI,1.78,2.30);
      pot(15.05,1.4,24.45,true,1.1);
      const noteBoard=[rounded(0,0,0,1.9,1.26,.09,timber),q(0,0,.056,1.69,1.07,.024,wood)];
      for(let i=0;i<6;i++){
        const x=-.57+(i%3)*.51,y=.25-Math.floor(i/3)*.48;
        noteBoard.push(V.moved(V.turnedZ(q(0,0,0,.37,.38,.015,i%3===0?yellow:i%3===1?cream:pinkLight),.13*(i%3-1)),x,y,.088));
        noteBoard.push(disk(x,y+.13,.103,.028,.02,navy));
      }
      put(noteBoard,12.10,4.27,25.23,Math.PI);
      // Yellow's rear-wall gallery: three large handmade graphic reliefs with a cassette-era signal
      // motif. Their shadow gaps, raised shapes, artwork and physical fixtures dress the architecture,
      // not the floor. All pieces sit well above the peripheral furniture and leave the exit legible.
      {
        const aubergine="#2d304a", ink="#36354d", violet="#786797", coral="#ce768d", gold="#e1ae55", turquoise="#619d9b", ochre="#b28b60", warmWhite="#ead3a3";
        const panel=(w,h)=>[
          rounded(0,0,0,w,h,.12,ink), q(0,0,.068,w-.14,h-.14,.027,ochre),
          q(0,0,.088,w-.25,h-.25,.018,aubergine)
        ];
        const stroke=(p,pts,z,th,c,e=0)=>{
          for(let i=1;i<pts.length;i++)p.push(V.beam(pts[i-1][0],pts[i-1][1],z,pts[i][0],pts[i][1],z,th,c,e));
        };
        const arc=(p,x,y,r,start,end,z,th,c,e=0)=>{
          const pts=[],n=Math.ceil((end-start)*r*6);
          for(let i=0;i<=n;i++){const a=start+(end-start)*i/n;pts.push([x+r*Math.cos(a),y+r*Math.sin(a)]);}
          stroke(p,pts,z,th,c,e);
        };
        const tile=(p,x,y,w,h,c,z=.113,em=0)=>p.push(q(x,y,z,w,h,.024,c,em));
        const bolt=(p,x,y)=>p.push(faceDisk(x,y,.111,.035,.01,ochre));
        // A three-piece wall of DSB history, replacing the generic Sun / City / Signal triptych.
        // The anniversary is the centerpiece; the other two pieces are full-size, aspect-correct prints.
        studioPoster("skull",4.35,9.12,25.19,Math.PI,3.88,4.48);
        studioPoster("lastFerry",0,9.12,25.19,Math.PI,4.16,4.52);
        studioPoster("glitch",-4.35,9.12,25.19,Math.PI,3.88,4.48);
        // Tall wood-and-lacquer resonator panels flank the artwork: mismatched acoustic slats
        // and a removable brass color-strip, like pieces salvaged from an old recording booth.
        for(const s of [-1,1]){
          const p=[rounded(0,0,0,4.48,4.48,.10,ink),q(0,0,.057,4.34,4.33,.027,"#5b5059")];
          for(let i=0;i<18;i++){
            const x=-2.03+i*.239,c=i===3||i===14?turquoise:i%4===0?violet:i%3===0?ochre:timber;
            p.push(q(x,0,.09,.139,4.10,.065,c));
          }
          // Framed small lacquered "physical master" record, with a bright center and etched rings.
          p.push(rounded(s*.86,.40,.147,1.95,2.38,.092,aubergine),q(s*.86,.40,.201,1.79,2.22,.025,ink),
            faceDisk(s*.86,.51,.23,.70,.034,"#b18c67"),faceDisk(s*.86,.51,.255,.58,.019,aubergine),
            faceDisk(s*.86,.51,.27,.19,.024,gold,.10),faceDisk(s*.86,.51,.288,.041,.013,ink));
          for(const r of [.32,.43,.53])arc(p,s*.86,.51,r,0,Math.PI*2,.274,.012,"#876d6d");
          for(let i=0;i<3;i++)tile(p,s*.86,-.61+i*.12,.97-i*.20,.042,i===0?coral:warmWhite,.22);
          put(p,s*11.54,8.94,25.15,Math.PI);
        }
        // Two shallow wall lanterns, each hand-assembled from bronze trim and opal strips.
        // Lower wall remains accessible; the lantern's glow is independent of overhead light.
        for(const s of [-1,1]){
          const glass=s<0?"#9adbd0":"#ffe1a3",trim=s<0?"#7d9d9c":"#b98b59";
          const p=[rounded(0,0,0,.48,1.81,.12,ink),rounded(0,0,.14,.29,1.48,.14,glass,.72),
            q(0,-.78,.13,.43,.12,.19,trim),q(0,.78,.13,.43,.12,.19,trim),
            q(-.19,0,.16,.03,1.43,.08,trim),q(.19,0,.16,.03,1.43,.08,trim)];
          for(let j=0;j<3;j++)p.push(q(0,-.48+j*.48,.233,.33,.041,.033,trim));
          put(p,s*3.65,5.95,25.12,Math.PI);
        }
        // Display ledges with a set of record sleeves, tape labels and little hand-made relief.
        // Above the existing note board and platen, with no new footprint or false affordance.
        for(const s of [-1,1]){
          const p=[rounded(0,-.02,0,3.54,.12,.32,timber),q(0,-.093,-.055,3.28,.034,.18,ochre)];
          for(let i=0;i<5;i++){
            const x=-1.38+i*.69,h=.57+.07*(i%3);
            p.push(q(x,h*.5+.06,.026,.55,h,.078,[coral,blue,violet,ochre,turquoise][(i+(s>0?2:0))%5]));
            p.push(faceDisk(x,h*.56+.06,.079,.177,.019,i%2?gold:ink),faceDisk(x,h*.56+.06,.092,.057,.014,i%2?ink:gold));
            p.push(q(x,.13,.092,.41,.035,.018,warmWhite));
          }
          for(const x of [-1.4,1.4])p.push(V.beam(x,-.32,-.035,x,-.06,.105,.053,ink));
          put(p,s*15.46,6.12,25.13,Math.PI);
        }
        // Large vintage studio clock, under the central study but above exit.
        {
          const p=[faceDisk(0,0,0,.58,.11,ochre),faceDisk(0,0,.066,.52,.025,ink),faceDisk(0,0,.088,.47,.02,"#d4c6a9")];
          for(let i=0;i<12;i++){
            const a=i*Math.PI/6,outer=.417,inner=i%3?.38:.337;
            p.push(V.beam(inner*Math.sin(a),inner*Math.cos(a),.111,outer*Math.sin(a),outer*Math.cos(a),.111,i%3?.026:.038,ink));
          }
          p.push(V.beam(0,0,.129,-.15,.23,.129,.034,ink),V.beam(0,0,.141,.32,.11,.141,.023,ink),faceDisk(0,0,.16,.059,.022,gold));
          put(p,0,6.05,25.19,Math.PI);
        }
      }

      // Entry parapets support their own record displays and foliage without narrowing the central route.
      for(const s of [-1,1]){
        const yaw=0;
        recordConsole(s*17.65,1.4,18.75,yaw,2.90);
        pot(s*21.05,1.4,19.65,s<0,1.18);
        recordCrate(s*16.85,1.4,20.45,yaw);
        lantern(s*16.10,1.4,17.35);
        cascade(s*18.6,2.55,18.34,Math.PI,s>0,s>0?1:3);
      }
      // Informal soft furnishings framed against the side walls, leaving x=16 gallery chair stands unchanged.
      for(const s of [-1,1]){
        const yaw=s<0?Math.PI:-Math.PI/2;
        wovenMat(s<0?-17.50:20.10,0,s<0?14.65:6.65,3.45,3.35,0);
        loungeSofa(s<0?-17.50:21.02,0,s<0?14.65:6.65,yaw,s<0?navy:blue);
        loungeTable(s<0?-16.85:18.95,0,s<0?13.35:7.40);
        pot(s<0?-17.85:21.10,0,s<0?-4.10:3.65,false,1.10);
      }
      // Scenic mezzanine furniture: the center remains open above the DSB crest. Planters hang over the balustrades.
      painter(11.25,10.05,-24.76,0,1,1.52,1.60);
      painter(16.60,10.10,-24.76,0,0,1.40,1.70);
      cascade(-9.50,8.20,-19.20,0,true,1);
      cascade(9.50,8.20,-19.20,0,false,3);
      cascade(-11.15,8.20,-10.20,0,true,2);
      // A framed print next to the music nook and slight climbing foliage from the stage-level corner.
      pot(-17.8,0,-6.15,true,.88);

    }

    // V6 West wall, "Tidal Signal": an original kiln-fired ceramic relief following the climb to the loft.
    // Two bays respect the old plaster pilasters and sconce positions. All relief stays behind stair.left.
    {
      const M=BL.models, p=[], g={verts:[],faces:[],lines:[]};
      const rgb=BL.math.hexToRgb, wall=-23.75;
      const shell=["#e5d6c6","#d6c4bd","#ebdcd0","#cab7b3"], cobalt=["#315f94","#376da0","#2d527f","#4576a3"],
        sea=["#438d99","#48828c","#569fa7","#5b929b"], ink=["#3c4467","#3d517a","#48597f"],
        peach=["#c2868d","#d69997","#dea69c","#ba7b89"], gold=["#f1bd76","#e9ae69","#edc187","#d89c65"];
      const face=(c,vs,e=0)=>{
        const i=g.verts.length/3;for(const v of vs)g.verts.push(...v);
        g.faces.push({i:vs.map((_,j)=>i+j),color:rgb(c),emissive:e});
      };
      // Each tessera has a raised face and glazed edges. The plaster backing remains visible at its joints.
      const slab=(loA,hiA,loB,hiB,a,b,z0,z1,c,edge,e=0)=>{
        const pts=[[a,loA],[b,loB],[b,hiB],[a,hiA]],v=(i,z)=>[...pts[i],z];
        face(c,pts.map(q=>[...q,z1]),e);
        for(let i=0;i<4;i++){const j=(i+1)%4;face(edge,[v(i,z0),v(j,z0),v(j,z1),v(i,z1)]);}
      };
      const wave=u=>6.0+.26*(u+8.5)+.39*Math.sin((u+8.5)*.78)+.13*Math.sin((u+8.5)*2.1);
      const envelope=(u,a,b)=>.34+.66*Math.pow(Math.sin(Math.PI*Math.max(0,Math.min(1,(u-a)/(b-a)))),.48);
      const path=(u,a,b,off)=>wave(u)+off*envelope(u,a,b)+.13*Math.sin(u*1.52+off*1.2)*envelope(u,a,b);
      const bays=[[-8.56,-1.42],[-.58,6.52]];
      // A low golden sun emerges from behind the first curl: a real segmented ceramic disc, not a painting.
      {
        const u=-5.72,y=9.16,profile=[[0,.006],[1.68,.006],[1.73,.016],[1.68,.025],[0,.025]];
        p.push(M.moved(M.turnedX(M.lathe({color:"#dfb78a",profile,segments:40}),Math.PI/2),u,y,.003));
        const n=40,radii=[.55,1.02,1.52];
        for(let j=0;j<radii.length;j++){
          const ri=j?radii[j-1]+.017:0,ro=radii[j],depth=.032+j*.003;
          for(let i=0;i<n;i++){
            const a=(i+.07)*2*Math.PI/n,b=(i+.93)*2*Math.PI/n,
              v=(r,t)=>[u+r*Math.cos(t),y+r*Math.sin(t),depth];
            const c=gold[(i*3+j*5)%gold.length];
            // Use a single apex for the centre to avoid degenerate quad faces.
            face(c,ri?[v(ri,a),v(ro,a),v(ro,b),v(ri,b)]:[[u,y,depth],v(ro,a),v(ro,b)],.075);
          }
        }
        // Three small, broken rim segments catch the blue stair light and suggest a hand-applied copper inlay.
        for(const [a,b] of [[.35,1.30],[1.45,2.38],[2.50,3.52]]){
          let last=null;
          for(let i=0;i<=12;i++){
            const t=a+(b-a)*i/12,q=[u+1.63*Math.cos(t),y+1.63*Math.sin(t),.040];
            if(last)p.push(M.beam(...last,...q,.034,"#b77f63",.18));last=q;
          }
        }
      }
      for(const [a,b] of bays){
        // Undulating, thick chalk-lime ribbon under the ceramic; edges taper at each pilaster.
        // Narrow faceted sides give a tangible relief rather than flat rectangles or framed poster.
        const n=39;
        for(let i=0;i<n;i++){
          const l=a+(b-a)*i/n,r=a+(b-a)*(i+1)/n;
          const loL=path(l,a,b,-1.67),hiL=path(l,a,b,1.62),loR=path(r,a,b,-1.67),hiR=path(r,a,b,1.62);
          face("#d8c6b8",[[l,loL,.045],[r,loR,.045],[r,hiR,.045],[l,hiL,.045]]);
          face("#b3a5ab",[[l,loL,.004],[r,loR,.004],[r,loR,.045],[l,loL,.045]]);
          face("#efe0cf",[[l,hiL,.045],[r,hiR,.045],[r,hiR,.004],[l,hiL,.004]]);
        }
        const bands=[[-1.54,-1.25,shell,.069,.018],[-1.20,-.94,peach,.102,.018],[-.89,-.42,cobalt,.137,.025],
          [-.37,.22,sea,.182,.029],[.27,.68,ink,.137,.025],[.73,1.08,shell,.097,.022],[1.13,1.52,cobalt,.073,.018]];
        for(let j=0;j<bands.length;j++){
          const [low,high,palette,depth,gap]=bands[j],nx=j===3?27:34,
            drift=(j%3)*.10,span=(b-a)/nx;
          // Stagger the kiln joints between adjacent color bands so the curves remain continuous at a distance.
          for(let i=-1;i<=nx;i++){
            const l=Math.max(a+.034,a+(i+drift)*span+gap/2),r=Math.min(b-.034,a+(i+1+drift)*span-gap/2);
            if(r-l<.035)continue;
            const c=palette[(i+2*j+palette.length*2)%palette.length];
            const variation=(i%3)*.005,front=depth+variation;
            slab(path(l,a,b,low),path(l,a,b,high),path(r,a,b,low),path(r,a,b,high),l,r,.047,front,c,
              j===3?"#397884":j===2||j===4?"#35466c":"#b3a6ab",j===3?.045:0);
          }
        }
        // A slim, softly glowing cyan contour is embedded into the sculpted wave; the interrupted line
        // is meant as an analog signal, not another dominant neon sign.
        for(let j=0;j<3;j++){
          const l=a+(b-a)*(.09+j*.30),r=l+(b-a)*(.19+j*.013),n=10,off=-.675;let last=null;
          for(let i=0;i<=n;i++){
            const u=l+(r-l)*i/n,q=[u,path(u,a,b,off),.151];
            if(last)p.push(M.beam(...last,...q,.050,"#8edbd7",.38));last=q;
          }
        }
        // One thin hand-burnished brass line follows the top edge; there is still a lot of plain wall.
        for(let i=0;i<n;i++){
          const l=a+(b-a)*i/n,r=a+(b-a)*(i+1)/n;
          p.push(M.beam(l,path(l,a,b,1.42),.095,r,path(r,a,b,1.42),.095,.035,"#c3a17b",.115));
        }
      }
      // A handful of raised ceramic signal marks above the higher bay: individually carved, not text.
      for(let i=0;i<6;i++){
        const u=.50+i*.85,y=11.36+i*.14+.18*Math.sin(i*1.23),h=.14+.36*Math.abs(Math.sin(i*.94+.5));
        p.push(M.bevelBox({color:i%3===0?"#d1a26d":"#d6c4b8",w:.20+i*.018,h,d:.085,
          bevel:.018,offset:{x:u,y,z:.070},emissive:i%3===0?.12:0}));
      }
      // One lightweight merged wall-attached art mesh. Local positive depth turns toward the room.
      addMesh(M.merge(g,...p),wall,0,0,Math.PI/2);
    }

    // The entrance's shallow plasterwork is an inhabited record-library wall, not a ticket lobby.
    // These are actual faceted arch reveals and ceramic reliefs, backed by the existing wall; all
    // projections stay behind the walk bounds. No interaction, footprint, or lighting state is added.
    {
      const M=BL.models, white="#dfcbb5", pale="#efdcba", chalk="#ddcbc3", shadow="#736776",
        dark="#4f536b", teal="#78999b", green="#6c8c8d", indigo="#465779", rose="#bb858c",
        clay="#bb8272", brass="#b59664", sand="#c2aaa0", gold="#e0b56d";
      const rgb=BL.math.hexToRgb, q=(x,y,z,w,h,d,c,e=0)=>M.box({w,h,d,color:c,emissive:e,offset:{x,y,z}});
      const prism=(p,z,d,c,e=0)=>M.moved(M.prism(p,d,c,e),0,0,z);
      const put=(p,x,y,z,yaw=0)=>addMesh(M.merge(...p),x,y,z,yaw);
      const disk=(x,y,z,r,d,c,e=0,n=20)=>M.moved(M.turnedX(M.lathe({
        profile:[[0,-d/2],[r,-d/2],[r,d/2],[0,d/2]],segments:n,color:c,emissive:e}),Math.PI/2),x,y,z);
      // Two radii leave a genuine shallow reveal between the rim and the recessed tinted face.
      // The ellipse is deliberately segmental over the lounge, a taller round arch by the jukebox.
      const niche=(x,r,base,spring,rise,fill,rim,inner,width=.32)=>{
        const N=24,p=[],at=(i,a,b)=>[a*Math.cos(i*Math.PI/N),spring+b*Math.sin(i*Math.PI/N)];
        const outline=[[-r,base],[r,base],...Array.from({length:N+1},(_,i)=>at(i,r,rise))];
        p.push(prism(outline,.037,.035,fill));
        const ir=r-width,ih=rise-width*.80;
        // Chamfered arch bands with a muted contrasting inner return, and straight raised pilasters.
        for(const s of [-1,1]){
          p.push(q(s*(r-width/2),(base+spring)/2,.155,width,spring-base,.26,rim),
            q(s*(ir+.033),(base+spring)/2,.298,.066,spring-base,.042,inner),
            q(s*(r+.048),(base+spring)/2,.083,.086,spring-base,.11,shadow));
          p.push(q(s*(r-width/2),base+.115,.153,width+.12,.23,.29,rim));
        }
        for(let i=0;i<N;i++){
          const a=at(i,ir,ih),b=at(i,r,rise),c=at(i+1,r,rise),d=at(i+1,ir,ih);
          // Each prism has four planar, individually lit sides, rather than a flat arch graphic.
          p.push(prism([a,b,c,d],.164,.242,i%5===3?chalk:rim));
          const e=at(i,ir+.067,ih+.059),f=at(i+1,ir+.067,ih+.059);
          p.push(prism([a,e,f,d],.304,.027,inner,.08));
          const j=at(i,r+.092,rise+.079),k=at(i+1,r+.092,rise+.079);
          p.push(prism([b,j,k,c],.073,.090,shadow));
        }
        put(p,x,0,25.33,Math.PI);
      };
      // The turquoise niche dignifies the existing amber jukebox and its original DSB SPACES plaque.
      // The wider peach plaster bay frames the lounge, without covering the accepted prints or shelves.
      niche(-9.20,2.24,1.43,4.81,1.68,"#687d86",chalk,"#a3d8ce",.29);
      niche(9.30,5.16,1.43,5.54,1.05,"#bca29e",white,brass,.29);
      // A tiny opal fan above the jukebox looks like a hand-made radio grille, not another sign.
      {
        const p=[];
        for(let j=0;j<7;j++){
          const xx=(j-3)*.255,h=.19+.29*(1-Math.abs(j-3)/4);
          p.push(prism([[xx-.08,5.40],[xx+.08,5.40],[xx+.055,5.40+h],[xx-.055,5.40+h]],.121,.065,j%2?brass:sand));
        }
        p.push(q(0,5.29,.135,1.92,.057,.085,dark),q(0,5.325,.192,1.74,.021,.022,teal,.23));
        put(p,-9.20,0,25.25,Math.PI);
      }
      // The ends of the wall are sculpted niches; the artwork is fired earth and cream ceramic,
      // not another rectangle of framed artwork. Their asymmetry lends a little handmade character.
      niche(-19.80,1.61,2.12,8.35,1.65,"#a89ba6",chalk,indigo,.27);
      niche(19.60,1.77,2.45,7.44,1.84,"#99818b",white,clay,.31);
      {
        const p=[];
        // Layered ceramic "tideline": overlapping dished curves with a small moon at the top.
        // Narrow ribbons have differing lengths and slopes. All are in shallow relief.
        p.push(disk(.22,8.54,.18,.72,.10,pale,.055),disk(.22,8.54,.25,.58,.048,gold,.04),
          disk(.10,8.65,.282,.47,.031,sand));
        for(let j=0;j<9;j++){
          const y=2.86+j*.54,w=1.16+.13*Math.cos(j*.85);
          const tone=[indigo,green,sand,pale,clay,teal,white][j%7],N=12;
          for(let k=0;k<N;k++){
            const l=-w+2*w*k/N,r=-w+2*w*(k+1)/N;
            const yy=x=>y+.17*Math.sin(x*2.35+j*.59)+.08*x*(j%2?1:-1);
            const wth=.19+.035*Math.sin((k+.5)*Math.PI/N);
            p.push(prism([[l,yy(l)],[r,yy(r)],[r,yy(r)+wth],[l,yy(l)+wth]],
              .17+.02*(j%3),.115,tone,j===6?.07:0));
          }
        }
        put(p,-19.80,0,25.26,Math.PI);
      }
      {
        const p=[];
        // Three stylized relief vessels, as if handmade by a studio friend. Low shoulders,
        // faceted clay curves and paired handles distinguish them from the simple in-room pots.
        const vessel=(x,y,w,h,tone,band)=>{
          // Vertically stepped courses keep each face convex. The clear face silhouettes are
          // resolved with a closed back, instead of relying on concave polygon triangulation.
          const hgt=[0,.16,.46,.63,.75,.92,1],widths=[.36,.45,.48,.40,.18,.17,.29];
          for(let j=0;j<hgt.length-1;j++){
            const l=y+h*hgt[j],t=y+h*hgt[j+1],b=w*widths[j],c=w*widths[j+1];
            p.push(prism([[x-b,l],[x+b,l],[x+c,t],[x-c,t]],.165,.17,tone));
          }
          p.push(q(x,y+h*.945,.272,w*.54,.043,.033,band),q(x,y+h*.42,.272,w*.88,.072,.036,band));
          // Rounded handle loops have an actual opening above the shallow plaster face.
          for(const s of [-1,1]){
            const X=x+s*w*.43,Y=y+h*.58;
            for(let i=0;i<10;i++){
              const a=(-Math.PI/2)+i*Math.PI/10,b=a+Math.PI/10;
              p.push(M.beam(X+s*w*.21*Math.cos(a),Y+h*.21*Math.sin(a),.212,
                X+s*w*.21*Math.cos(b),Y+h*.21*Math.sin(b),.212,.058,band));
            }
          }
        };
        // Floating slim plinths in the decorative recess. Their front edge is still at z > 24.9.
        for(const y of [2.91,5.08])p.push(q(0,y,.19,2.76,.10,.34,brass),q(0,y+.041,.215,2.66,.018,.30,pale));
        vessel(-.58,2.98,.90,1.72,clay,pale);
        vessel(.59,2.98,.84,1.20,sand,indigo);
        vessel(.14,5.15,1.10,1.84,pale,green);
        // A little ceramic sun crest above the collection, with cut-away rings and an uneven rim.
        p.push(disk(0,7.91,.182,.77,.13,clay),disk(0,7.91,.256,.61,.028,dark),disk(0,7.91,.274,.32,.022,gold,.07));
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6,b=a+.16;
          p.push(prism([[.42*Math.cos(a),7.91+.42*Math.sin(a)],[.70*Math.cos(a),7.91+.70*Math.sin(a)],
            [.70*Math.cos(b),7.91+.70*Math.sin(b)],[.42*Math.cos(b),7.91+.42*Math.sin(b)]],.287,.025,pale));
        }
        put(p,19.60,0,25.26,Math.PI);
      }
      // Woven elliptical record mat: actual concentric bands and intermittent woven threads,
      // low enough that no new floor plane or collision is needed. It sits over the raised entry tile.
      {
        const g={verts:[],faces:[],lines:[],castShadow:false},N=40;
        const point=(a,r,y)=>[Math.cos(a)*5.00*r+.12*Math.sin(a*2)*r,y,Math.sin(a)*1.95*r];
        const f=(c,v)=>{const i=g.verts.length/3;for(const p of v)g.verts.push(...p);g.faces.push({i:v.map((_,k)=>i+k),color:rgb(c),emissive:0});};
        const rings=[0,.10,.17,.25,.32,.34,.49,.52,.65,.68,.78,.81,.91,.96,1];
        const colors=[sand,clay,brass,indigo,green,dark,teal,dark,rose,indigo,sand,clay,pale,dark];
        for(let j=0;j<rings.length-1;j++)for(let i=0;i<N;i++){
          const a=i*Math.PI*2/N,b=(i+1)*Math.PI*2/N,y=1.451+(j%3)*.0015;
          const c=j%3===0&&i%5===0?green:colors[j];
          if(j===0)f(c,[point(a,0,y),point(b,rings[1],y),point(a,rings[1],y)]);
          else f(c,[point(a,rings[j],y),point(b,rings[j],y),point(b,rings[j+1],y),point(a,rings[j+1],y)]);
        }
        // Every third short thread cuts the outer band at a slight diagonal, like hand weaving.
        for(let i=0;i<N;i+=2){
          const a=i*Math.PI*2/N,b=a+.033,c=a+.064;
          f(i%4?brass:pale,[point(a,.88,1.459),point(b,.88,1.459),point(c,.98,1.459),point(b,.98,1.459)]);
        }
        addMesh(g,-11.2,0,23.30);
      }
      // One folded throw hangs over the arm of the existing informal lounge sofa. The sculpture
      // follows the furniture surface, including its little drape down the front, entirely within
      // that sofa's present footprint.
      {
        const g={verts:[],faces:[],lines:[],castShadow:false},palette=[pale,rose,rose,indigo,brass,pale,clay,clay,indigo,pale];
        const zRows=[[-.15,.823],[.0,.821],[.20,.817],[.39,.806],[.51,.765],[.55,.62],[.55,.43]];
        for(let j=0;j<zRows.length-1;j++)for(let i=0;i<palette.length;i++){
          const pts=[];
          for(const [k,l] of [[i,j],[i+1,j],[i+1,j+1],[i,j+1]]){
            const u=-1.342+k*.057,[z,y]=zRows[l],drop=Math.min(.26*Math.max(0,(k-4)/6),Math.max(0,y-.49));
            pts.push([u,y-drop+.012*Math.sin(k*1.35+l*.70),z+.009*Math.sin(k*.91)]);
          }
          const b=g.verts.length/3;for(const v of pts)g.verts.push(...v);
          const ids=[b,b+3,b+2,b+1];g.faces.push({i:ids,color:rgb(palette[i]),emissive:0});
          g.faces.push({i:ids.slice().reverse(),color:rgb(palette[i]),emissive:0});
        }
        addMesh(g,6.9,1.4,24.3,Math.PI);
      }
      // A hand-painted ceramic frieze on the parapet face marks the transition down into the
      // broadcast hall. Large geometric motifs read at distance; it never narrows the central step.
      for(const s of [-1,1]){
        const p=[],col=s<0?"#829ca7":"#be8d9d";
        for(let i=0;i<22;i++){
          const x=-8.20+i*.78;
          p.push(q(x,1.89,0,.72,.42,.040,i%4===0?chalk:sand),
            prism([[x-.31,1.70],[x+.30,1.70],[x-.03,2.08]],.025,.016,i%3?indigo:col),
            prism([[x-.18,1.71],[x+.16,2.07],[x+.29,2.07],[x-.05,1.71]],.037,.015,i%5?clay:pale));
          if(i%4===1)p.push(disk(x+.18,1.99,.04,.055,.015,brass,.10,8));
        }
        p.push(q(0,2.135,0,17.42,.046,.054,indigo),q(0,1.645,0,17.42,.046,.054,indigo));
        put(p,s*12.92,0,15.59,Math.PI);
      }
      // In each entrance-facing side bay, a narrow acoustic wall relief of shaped oak fins hints
      // at a record library beyond. The fins sit between the existing pilasters and over planted
      // ledges: they project less than the existing architectural trims.
      for(const s of [-1,1]){
        const p=[],N=15;
        for(let i=0;i<N;i++){
          const x=-1.84+i*.263,t=i/(N-1),lo=5.0+.84*Math.sin(t*Math.PI*1.13),hi=8.95+.58*Math.sin(t*Math.PI*1.6);
          p.push(prism([[x-.064,lo],[x+.064,lo+.09],[x+.064,hi],[x-.064,hi-.11]],.065,.13,
            (i+s+18)%5===0?teal:i%3===0?brass:"#b28c79"));
        }
        p.push(q(0,4.64,.065,3.98,.084,.144,clay),q(0,9.79,.065,3.98,.075,.144,sand));
        put(p,s*23.75,0,20.05,-s*Math.PI/2);
      }
    }


    // The true, full-height Aegean window. Local X runs along the room's right wall,
    // local +Z faces the room, and negative Z extends outside. The harbor is fully 3D,
    // with volume and real parallax; only the very distant sky and island silhouettes are backdrop planes.
    {
      const W=BL.models,R=BL.math.hexToRgb,windowRoot=createNode({position:{x:24,y:0,z:-9},rotation:{x:0,y:-Math.PI/2,z:0}});
      addChild(root,windowRoot);
      const mesh=()=>({verts:[],faces:[],lines:[],castShadow:false});
      const face=(g,color,pts,e=0)=>{const ids=pts.map(p=>{const i=g.verts.length/3;g.verts.push(...p);return i;});g.faces.push({i:ids,color:R(color),emissive:e});};
      const q=(g,c,u0,y0,u1,y1,z,e=0)=>face(g,c,[[u0,y0,z],[u1,y0,z],[u1,y1,z],[u0,y1,z]],e);
      const top=(g,c,x0,z0,x1,z1,y,e=0)=>face(g,c,[[x0,y,z1],[x1,y,z1],[x1,y,z0],[x0,y,z0]],e);
      const B=(c,u,y,z,w,h,d,e=0)=>W.box({w,h,d,color:c,emissive:e,offset:{x:u,y,z}});
      const put=(g,pierce=.86)=>{g.castShadow=false;g.fogPierce=pierce;addChild(windowRoot,createNode({geometry:g}));return g;};
      const putParts=(p,pierce=.86)=>put(W.merge(...p),pierce);
      const ink='#1c244b',blue='#374b7d',edge='#6e75c5',glassbase=.30,spring=7.5,H=6,radius=12;
      const archY=u=>spring+H*Math.sqrt(Math.max(0,1-(u/radius)**2));
      const frame=[];
      const rail=(u0,y0,u1,y1,w=.18,d=.42,c=ink,z=.12)=>{
        const l=Math.hypot(u1-u0,y1-y0);frame.push(W.moved(W.turnedZ(W.box({w:l+.018,h:w,d,color:c,emissive:.04}),Math.atan2(y1-y0,u1-u0)),(u0+u1)/2,(y0+y1)/2,z));
      };
      // A substantial painted-metal arch and slim, continuous glazing bars. No filled panel is
      // placed over the view; the room's right wall itself has a genuine architectural cutout.
      for(const s of [-1,1]){
        rail(s*11.83,glassbase,s*11.83,spring,.36,.48,ink,.12);
        rail(s*11.66,glassbase,s*11.66,spring,.055,.04,edge,.376);
      }
      for(let j=0;j<32;j++){
        const a=j*Math.PI/32,b=(j+1)*Math.PI/32;
        const u0=11.83*Math.cos(a),u1=11.83*Math.cos(b),v0=spring+5.88*Math.sin(a),v1=spring+5.88*Math.sin(b);
        rail(u0,v0,u1,v1,.36,.48,ink,.12);
        rail(u0*.984,spring+(v0-spring)*.964,u1*.984,spring+(v1-spring)*.964,.06,.04,edge,.377);
      }
      rail(-11.82,glassbase+.06,11.82,glassbase+.06,.32,.6,ink,.13);
      for(const u of [-8,-4,0,4,8]){
        rail(u,glassbase+.18,u,archY(u)-.12,u===0?.23:.15,.35,ink,.15);
        rail(u-.065,glassbase+.18,u-.065,archY(u)-.15,.036,.035,blue,.345);
      }
      for(const y of [4.3,7.5,10.6]){
        const a=y>spring?radius*Math.sqrt(1-((y-spring)/H)**2):radius;
        rail(-a+.13,y,a-.13,y,.16,.35,ink,.15);
        rail(-a+.13,y+.075,a-.13,y+.075,.036,.035,blue,.345);
      }
      frame.push(B('#e7dbea',0,.20,.22,24.3,.24,.92));
      frame.push(B('#7891b4',0,.33,.54,23.9,.05,.07,.08));
      putParts(frame,0);
      // V6 hand-worked limestone architrave: a true raised, faceted band outside the opening.
      // The room-side ring follows the original ellipse without blanking any of the Aegean view.
      {
        const trim=mesh(), pale=['#e8d8ca','#d8c9c4','#e0ceca','#f0dfc7'];
        const axy=(a,extra,z)=>[(12.04+extra)*Math.cos(a),spring+(6.00+extra*.55)*Math.sin(a),z];
        for(let j=0;j<48;j++){
          const a=j*Math.PI/48,b=(j+1)*Math.PI/48,c=pale[(j*7+j%5)%pale.length];
          face(trim,c,[axy(a,.04,.48),axy(a,.52,.34),axy(b,.52,.34),axy(b,.04,.48)]);
          face(trim,'#b49a98',[axy(a,.04,.26),axy(a,.04,.48),axy(b,.04,.48),axy(b,.04,.26)]);
          face(trim,'#eadecb',[axy(a,.52,.34),axy(a,.55,.32),axy(b,.55,.32),axy(b,.52,.34)]);
          // Fine scored tile joins and occasional glazed ceramic inserts are part of the arch, not floating lights.
          if(j%4===0){
            const cc=j%8===0?'#315774':'#7994a5';
            face(trim,cc,[axy(a,.17,.495),axy(a,.39,.395),axy(a+.017,.39,.395),axy(a+.017,.17,.495)],.12);
          }
        }
        for(const s of [-1,1]){
          const a=s*12.08,b=s*12.58;
          const lo=Math.min(a,b),hi=Math.max(a,b);
          for(let j=0;j<10;j++){
            const y=.38+j*.712,h=.695;
            q(trim,pale[(j*3+2)%pale.length],lo,y,hi,y+h,.35);
          }
          // Indented cobalt reveal on each jamb, a restrained maritime detail.
          q(trim,'#557789',Math.min(a,a+s*.08),.43,Math.max(a,a+s*.08),spring,.465,.06);
        }
        put(trim,0);
        const sill=mesh(), glaze=['#d7c3b5','#526c98','#7096a2','#cfb0ad','#b0898f'];
        for(let i=0;i<46;i++){
          const u=-11.48+i*.51, color=glaze[i%7===0?2:i%5===0?4:i%3===0?1:0];
          q(sill,color,u-.239,.13,u+.239,.27,.704,.025);
          q(sill,i%2?'#c3ab99':'#d8c3ae',u-.24,.273,u+.24,.308,.706);
        }
        put(sill,0);
      }

      // Deterministic scenery variation, so the city is identical every time the room loads.
      let seed=8923477;
      const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
      const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
      const col=c=>'#'+c.map(v=>v.toString(16).padStart(2,'0')).join('');
      // Beyond the harbor: broad dusk sky with a warm violet-pink horizon and deep lapis zenith.
      // Sky wraps around each side so extreme viewing angles do not show the edge of a card.
      const sky=mesh();
      const skyStops=[[-5,[244,133,88]],[1,[237,118,95]],[4,[163,74,125]],[8,[74,65,147]],[14,[34,54,137]],[20,[25,41,105]],[30,[18,30,77]],[45,[15,20,46]]];
      const skyColor=y=>{let i=0;while(i<skyStops.length-2&&skyStops[i+1][0]<y)i++;const [a,ca]=skyStops[i],[b,cb]=skyStops[i+1];return col(mix(ca,cb,Math.max(0,Math.min(1,(y-a)/(b-a)))));};
      for(let y=-6;y<45;y+=.65){
        const c=skyColor(y+.325),y1=y+.651;
        q(sky,c,-84,y,84,y1,-35,.90);
        for(const s of [-1,1]){
          const u=s*84,pts=[[u,y,-35],[u,y,-.55],[u,y1,-.55],[u,y1,-35]];
          face(sky,c,s>0?pts:pts.reverse(),.90);
        }
      }
      // Flat, uneven clouds remain in a far atmospheric layer, apart from the terrain and houses.
      const clouds=mesh();
      for(let j=0;j<10;j++){
        const u=-55+j*12+rand()*11,y=4+rand()*10,len=5+rand()*11,h=.13+rand()*.28,z=-34.7;
        const c=j%3===0?'#99477d':j%3===1?'#644289':'#ae5687';
        face(clouds,c,[[u,y,z],[u+len*.17,y-.07,z],[u+len*.76,y-.08,z],[u+len,y+.05,z],[u+len*.64,y+h,z],[u+len*.24,y+h*.63,z]],.82);
      }
      // A tiny evening star / a few light points, not a fully night-black sky.
      for(let j=0;j<31;j++){
        const u=-78+rand()*156,y=10+rand()*24,r=.025+rand()*.035;
        face(clouds,j%4===0?'#ffc9df':'#8c94db',[[u-r,y,-34.5],[u,y-r,-34.5],[u+r,y,-34.5],[u,y+r,-34.5]],.8);
      }
      put(sky,1);put(clouds,1);
      const far=mesh();
      // Distant island silhouettes rise behind the 3-D peninsula, softly tinted by evening haze.
      const outline=(c,z,bottom,pts)=>{for(let i=0;i<pts.length-1;i++){const [a,h]=pts[i],[b,k]=pts[i+1];face(far,c,[[a,bottom,z],[b,bottom,z],[b,k,z],[a,h,z]],.66);}};
      outline('#9266b4',-32.9,-1.7,[[-84,1.4],[-60,2.1],[-48,1.4],[-41,2.0],[-35,3.8],[-29,3.1],[-22,4.0],[-16,2.6],[-8,1.4],[2,1.2],[15,1.5],[34,3],[48,2],[60,1.3],[84,1.7]]);
      outline('#695896',-30.8,-1.7,[[-84,.5],[-51,.7],[-42,1.1],[-38,2.2],[-34,2],[-31,2.75],[-26,2.25],[-20,1.7],[-15,1],[-7,.5],[12,.7],[27,1.7],[45,3.1],[57,1.5],[84,.8]]);
      put(far,1);
      // Actual water surface. Draw small broken light reflections and turquoise-purple wave facets
      // on its plane; the near waves, boats and distant houses shift independently with the camera.
      const water=mesh();
      const seaBands=['#142b54','#173a68','#193d71','#25447f','#305291','#564b93','#885887'];
      for(let j=0;j<seaBands.length;j++){
        const from=R(seaBands[j]),to=R(seaBands[Math.min(j+1,seaBands.length-1)]);
        for(let k=0;k<8;k++){
          const a=-.08-(j+k/8)*4.9,b=a-4.9/8;
          top(water,seaBands[j],-84,b,84,a,seaY,.69);
          water.faces[water.faces.length-1].color=from.map((v,i)=>Math.round(v+(to[i]-v)*k/8));
        }
      }
      for(let j=0;j<255;j++){
        const u=-65+rand()*130,d=1+rand()*33,span=.18+rand()*(d*.054+.7),ww=.028+rand()*.08;
        const lit=rand()<.16,c=lit?'#ad81c9':d<12?'#4b4689':d<22?'#7863ac':'#ba76bb';
        top(water,c,u-span,-d-ww,u+span,-d+ww,seaY+.012+(j%3)*.002,lit?.75:.53);
      }
      put(water,.96);
      // Two sets of short wavelets slide past each other, independently of the crossing.
      for(let k=0;k<2;k++){
        const streaks=mesh();
        for(let j=0;j<122;j++){
          const x=38*Math.sin(j*5.09+k*3.41),z=-.56-((j*2.83+k*.62)%10.7);
          const w=.16+.12*Math.cos(j*1.77);
          top(streaks,j%7?"#5269b1":"#bfa2cd",x-w,z,x+w,z+.024+(j%4)*.008,seaY+.008+k*.002,.58);
        }
        streaks.fogPierce=.96;
        const n=createNode({geometry:streaks});addChild(windowRoot,n);ripples.push(n);
      }
      const land=mesh(),landParts=[],houses=[],detail=mesh(),reflections=mesh(),shores=[];
      const stone=['#524765','#655274','#79627d','#504969','#82738f'];
      const white=['#c9bbd5','#d7c8d4','#d8d6e5','#e8d8c8','#c0c5e0','#acb4d7','#cbb1c4','#d6ccd9'];
      const trim=['#354b95','#5566aa','#4b879e','#79517b','#7180a3'];
      const warm=['#f6d69d','#e9ac78','#e5b3a5','#e9afd1','#ffedc5','#a7d6e7','#f2ca89'];
      const shore=u=>17.1-3.4*Math.tanh((u-5)/10)+1.4*Math.sin(u*.32)+.5*Math.cos(u*.75);
      const level=(u,row)=>.59+row*1.32+.27*Math.sin(u*.24+row*.35)+Math.max(0,(u+9)*.013);
      const shade=(u,row)=>stone[Math.abs(Math.round(u*2+row*3))%stone.length];
      // A solid tiered islet, from a harbor promenade to the high blue-domed chapel.
      for(let row=0;row<6;row++){
        const min=-10-row*1.45,max=43,step=2.2,dd=2.4;
        for(let u=min;u<max;u+=step){
          const s=u,t=Math.min(max,u+step),dn=shore((s+t)/2)+row*dd,df=dn+dd+.06;
          const y=level((s+t)/2,row),c=shade(u,row),bot=row===0?-.75:level((s+t)/2,row-1)-.07;
          landParts.push(B(c,(s+t)/2,(y+bot)/2,-(dn+df)/2,t-s+.04,y-bot,df-dn,.38));
          if(row===0){
            // Low seawall and a warm strip of stone quay, with gaps of dark harbor water.
            landParts.push(B('#bba8bf',(s+t)/2,y-.10,-dn+.03,t-s+.02,.23,.54,.48));
            landParts.push(B('#e1cdd4',(s+t)/2,y+.04,-dn-.06,t-s+.025,.085,.64,.58));
            if(Math.round((u-min)/step)%3===0){
              landParts.push(B('#493b5e',(s+t)/2,y+.32,-dn+.06,.055,.55,.055,.3));
              landParts.push(B('#ffdc99',(s+t)/2,y+.65,-dn+.06,.16,.13,.16,.93));
            }
            shores.push([(s+t)/2,dn]);
          }
        }
      }
      // Houses use a face-per-window treatment on full solid cuboids; blue doors, parapet roofs,
      // tiny rooftop terraces and changing heights make this read as a real island, not a skyline decal.
      // Preserve the model's real side-wall silhouettes instead of flattening them with bloom.
      // The concealed underside faces need not be submitted for island plaster fixed to terraces.
      const houseShell=(color,u,y,z,w,h,d,e=.42)=>{
        const g=B(color,u,y,z,w,h,d,e),shade=[1,.72,.77,.88,1.04];
        g.faces=g.faces.slice(0,5).map((f,i)=>({...f,color:f.color.map(v=>Math.max(0,Math.min(255,Math.round(v*shade[i]))))}));
        return g;
      };
      const house=(u,d,y,w,h,dep,j)=>{
        const z=-d,c=white[Math.floor(rand()*white.length)],c2=trim[Math.floor(rand()*trim.length)],zface=z+dep/2+.011;
        houses.push(houseShell(c,u,y+h/2,z,w,h,dep,.42));
        houses.push(houseShell(j%5===0?'#a6c4df':'#d7cddd',u,y+h+.055,z,w+.095,.11,dep+.095,.44));
        if(j%6===0||j%11===0){
          houses.push(B(c,u,y+h+.15,z+dep*.37,w+.08,.20,.10,.60));
          houses.push(B(c,u-w*.46,y+h+.15,z,.10,.20,dep*.84,.60));
          houses.push(B(c,u+w*.46,y+h+.15,z,.10,.20,dep*.84,.60));
        }
        if(j%7===0){houses.push(houseShell(white[(j+3)%white.length],u+w*.21,y+h+.29,z-dep*.18,w*.42,.47,dep*.45,.47));}
        const doorW=Math.min(.29,w*.27),doorH=Math.min(.51,h*.58);
        q(detail,c2,u-doorW/2,y+.025,u+doorW/2,y+doorH,zface,.47);
        // Luminous inset panes framed by low blue paint.
        const floors=h>1.3?2:1,cols=w>1.22?2:1;
        for(let iy=0;iy<floors;iy++)for(let ix=0;ix<cols;ix++){
          const x=u+(ix-(cols-1)/2)*w*.49,yy=y+h*(floors===2?.35+iy*.40:.68),ww=Math.min(.20,w*.18),hh=.19+rand()*.065;
          q(detail,c2,x-ww*.62,yy-hh*.61,x+ww*.62,yy+hh*.61,zface+.003,.44);
          const lit=rand()<.72,mc=lit?warm[Math.floor(rand()*warm.length)]:'#4d5a82';
          q(detail,mc,x-ww*.40,yy-hh*.45,x+ww*.40,yy+hh*.45,zface+.008,lit?.86:.30);
        }
        // Narrow side windows also appear when approaching the arch at an oblique angle.
        for(const s of [-1,1])if(rand()<.67){
          const x=u+s*(w/2+.012),yy=y+h*.65,zz=z+dep*.02,a=.085,b=.11,c=warm[Math.floor(rand()*warm.length)];
          const pts=[[x,yy-b,zz+a],[x,yy-b,zz-a],[x,yy+b,zz-a],[x,yy+b,zz+a]];
          face(detail,c,s>0?pts:pts.reverse(),.78);
        }
        if(j%10===0){
          houses.push(B('#6e77b0',u,y+.64*h,zface+.11,w*.82,.065,.24,.45));
          for(let k=0;k<4;k++)houses.push(B('#526792',u-w*.36+k*w*.24,y+.73*h,zface+.21,.028,.22,.035,.43));
          houses.push(B('#617db5',u,y+.82*h,zface+.21,w*.80,.035,.035,.45));
        }
      };
      let j=0;
      // Leave two narrow winding gaps for tiny stair lanes and chapels among the irregular massing.
      for(let row=0;row<6;row++){
        const min=-9-row*1.45,max=42;
        for(let u=min+.8+rand();u<max;){
          const w=.85+rand()*1.04,dep=.80+rand()*.72,offset=(rand()-.5)*.28;
          const chapelPlot=(row===5&&Math.abs(u-15.6)<2.05)||(row===2&&Math.abs(u+2.2)<1.70)||(row===4&&Math.abs(u+8.5)<1.95);
          const gap=chapelPlot||Math.abs(u-(3.5+row*.55))<.75||Math.abs(u-(17-row*.77))<.90;
          if(!gap&&rand()>.09){
            const y=level(u,row)+.015,d=shore(u)+row*2.4+1.24+offset;
            const h=.68+rand()*1.11+(row===0&&rand()<.44?.40:0);
            house(u,d,y,w,h,dep,j++);
          }
          u+=w+.28+rand()*.60;
        }
      }
      // White island chapel, blue hemispherical roofs, lantern and cross, offset from the terraces.
      const chapel=(u,d,y,s)=>{
        const z=-d,w=2.05*s,h=1.6*s,dep=1.65*s,c='#e1d7de';
        houses.push(houseShell(c,u,y+h/2,z,w,h,dep,.47));
        houses.push(houseShell(c,u,y+h*.9,z+.18*s,w*1.07,h*.27,dep*1.04,.47));
        const prof=[];for(let i=0;i<=6;i++){const t=i*Math.PI/12;prof.push([Math.cos(t)*.82*s,Math.sin(t)*.84*s]);}
        houses.push(W.moved(W.lathe({profile:prof,segments:14,color:t=>t<.33?'#3457a8':t<.66?'#457bc9':'#8cb9f0',emissive:.50}),u,y+h,z));
        houses.push(B('#b1caff',u,y+h+.87*s,z,.06*s,.37*s,.05*s,.65));
        houses.push(B('#f3d9aa',u,y+h+.98*s,z,.31*s,.06*s,.045*s,.76));
        const f=z+dep/2+.015;
        q(detail,'#3f5d9c',u-.26*s,y+.04,u+.26*s,y+.85*s,f,.52);
        for(const sgn of [-1,1])q(detail,'#ffdea4',u+sgn*.68*s-.12*s,y+.70*s,u+sgn*.68*s+.12*s,y+1.04*s,f,.95);
        houses.push(houseShell(c,u+.99*s,y+1.52*s,z-.36*s,.42*s,1.35*s,.43*s,.45));
        houses.push(B('#6888d2',u+.99*s,y+2.28*s,z-.36*s,.5*s,.17*s,.5*s,.66));
        q(detail,'#8e679e',u+.89*s,y+1.77*s,u+1.09*s,y+2.13*s,z-.36*s+.22*s,.45);
      };
      chapel(15.6,shore(15.6)+5*2.4+.98,level(15.6,5)+.22,1.12);
      chapel(-2.2,shore(-2.2)+2*2.4+1.27,level(-2.2,2)+.18,.92);
      chapel(-8.5,shore(-8.5)+4*2.4+.98,level(-8.5,4)+.19,1.10);
      // Cypress silhouettes punctuate the small terraced church courtyards.
      for(const [u,row] of [[-10.0,4],[-3.6,2],[13.9,5]]){
        const yy=level(u,row)+.07,zz=-shore(u)-row*2.4-.92;
        houses.push(W.moved(W.lathe({profile:[[.10,0],[.17,.23],[.25,.55],[.20,1.0],[.10,1.38],[.005,1.62]],segments:7,color:'#3a5662',emissive:.25}),u,yy,zz));
      }
      // A second seawall/pier projects out from the village into the water, with little bollards.
      for(let k=0;k<2;k++){
        const u=9.7+k*12,d=shore(u)-2.4,yy=level(u,0)-.02;
        landParts.push(B('#907998',u,yy-.24,-d,1.22,.55,4.5,.51));
        landParts.push(B('#c2b5dd',u,yy+.075,-d,1.36,.10,4.72,.60));
        for(let i=0;i<4;i++)for(const s of [-1,1]){
          landParts.push(B('#4b4d70',u+s*.49,yy+.24,-d-1.7+i*1.08,.10,.27,.11,.44));
          if(i===0||i===3)landParts.push(B('#ffd9a1',u+s*.49,yy+.43,-d-1.7+i*1.08,.13,.12,.13,.92));
        }
      }
      // Long shimmering vertical paths are broken into individual physical light strokes on the water.
      for(const [u,sd] of shores)for(let i=0;i<13;i++){
        const t=i/13,d=sd-.45-i*.39-rand()*.17;if(d<.6)continue;
        const x=u+(rand()-.5)*(.20+t*.70),w=(.10+rand()*.20)*(1+t*.9),dd=.035+rand()*.04;
        const c=warm[(i+Math.abs(Math.round(u)))%warm.length];
        top(reflections,c,x-w,-d-dd,x+w,-d+dd,seaY+.020+i*.0002,.49+(1-t)*.33);
      }
      // Reframe the real scenery toward the arrival sightline, without shifting or flattening the arch.
      // All of the solids and their projected water-light paths share this same physical offset.
      const villageOffset=-27.8;
      put(W.moved(W.merge(...landParts),villageOffset,0,0),.92);
      put(W.moved(W.merge(...houses),villageOffset,0,0),.94);
      put(W.moved(detail,villageOffset,0,0),.94);put(W.moved(reflections,villageOffset,0,0),.95);
      // Harbour boats: real faceted hull, deck, slender mast and two triangular sails; a small
      // moored skiff closer to the quay adds another scale cue without obstructing the foreground.
      const boat=(u,d,s,tint,rig=true,sail='#d7d1e6')=>{
        const z=-d,base=seaY+.045,p=mesh(),pieces=[];
        const xy=[[-1.02,0],[-.65,-.27],[.60,-.27],[1.14,0],[.60,.27],[-.65,.27]];
        const lo=xy.map(([x,v])=>[u+x*s*.84,base,z+v*s*.72]),hi=xy.map(([x,v])=>[u+x*s,base+.24*s,z+v*s]);
        for(let i=0;i<xy.length;i++){let k=(i+1)%xy.length;face(p,i%2?tint:'#334a79',[lo[k],lo[i],hi[i],hi[k]],.64);}
        face(p,'#e1d8e5',hi.slice().reverse(),.7);
        pieces.push(B('#efe7d9',u-.10*s,base+.29*s,z,.75*s,.12*s,.35*s,.68));
        if(rig){
          pieces.push(B('#e9c2c3',u-.12*s,base+1.46*s,z,.045*s,2.5*s,.045*s,.73));
          const a=[u-.10*s,base+2.69*s,z],b=[u-.10*s,base+.51*s,z],c=[u+.95*s,base+.51*s,z+.07*s];
          face(p,sail,[b,c,a],.65);face(p,sail,[a,c,b],.65);
          const v=[u-.22*s,base+2.32*s,z-.015*s],w=[u-.23*s,base+.54*s,z-.015*s],r=[u-.87*s,base+.54*s,z+.03*s];
          face(p,'#d7c5c6',[r,w,v],.67);face(p,'#d7c5c6',[v,w,r],.67);
          pieces.push(B('#f8dfb4',u-.12*s,base+2.72*s,z,.07*s,.09*s,.07*s,.95));
        }
        for(let i=0;i<8;i++){const xa=u-(1.2+i*.14)*s;top(p,i%2?'#9cc4e0':'#b77fd1',xa-.20*s,z-.060*s,xa+.20*s,z+.060*s,seaY+.023,.66);}
        put(W.merge(p,...pieces),.95);
      };
      // Short island ferry and its broken reflection share a course. Only the
      // boat rolls. The wake stays level with the sea and changes width.
      const hull=mesh(),trimParts=[],glints=mesh();
      const railPoints=[[-2.5,-.51],[1.38,-.56],[2.14,-.32],[2.62,0],[2.14,.32],[1.38,.56],[-2.5,.51]];
      const row=(y,s)=>railPoints.map(([x,z])=>[x*s,y+.15*Math.max(0,x-1.5),z*s]);
      const keel=row(-.22,.89),boot=row(.21,.97),gunwale=row(.38,1);
      for(let j=0;j<keel.length;j++){
        const k=(j+1)%keel.length;
        face(hull,"#8f2c35",[keel[k],keel[j],boot[j],boot[k]],.63);
        face(hull,"#e6bc84",[boot[k],boot[j],gunwale[j],gunwale[k]],.76);
      }
      face(hull,"#b27d53",gunwale.slice().reverse(),.58);
      trimParts.push(B("#e3b686",-.16,.64,0,3.68,.54,.85,.46),
        B("#2d4369",-.16,.94,0,3.87,.095,1,.72),B("#394770",.27,1.18,0,1.58,.43,.72,.43),
        B("#c47548",.27,1.42,0,1.77,.08,.85,.8),B("#293450",-.9,1.3,0,.34,.72,.33,.59),
        B("#bd433b",-.9,1.52,0,.35,.14,.34,.79),B("#cfab80",.22,1.91,0,.046,1,.045,.8),
        B("#fff1a3",.22,2.41,0,.116,.127,.116,1),B("#ffd983",1.074,1.22,0,.035,.22,.61,1));
      for(const s of [-1,1]){
        for(let j=0;j<11;j++)trimParts.push(B("#5c3c33",-1.77+j*.32,.67,s*.428,.263,.286,.023,.62),
          B(j%3?"#ffb538":"#ffed98",-1.77+j*.32,.67,s*.448,.207,.214,.021,.86));
        trimParts.push(B("#193958",-.16,.422,s*.449,3.69,.065,.04,.42));
        for(const x of [-1.94,1.62]){
          trimParts.push(W.moved(W.turnedX(W.torus(.114,.034,"#c2452f",.48,12,5),Math.PI/2),x,.49,s*.49));
          for(const h of [-.11,.11])trimParts.push(B("#f8ecd1",x,.49+h,s*.49,.058,.07,.075,.68));
        }
        for(let j=0;j<4;j++)trimParts.push(B("#ffcc74",-.30+j*.38,1.21,s*.37,.28,.21,.025,.84));
        trimParts.push(W.beam(-1.94,1.06,s*.36,.22,2.32,0,.024,"#eece93",.6),
          W.beam(.22,2.32,0,2.28,.64,s*.12,.023,"#f7d89d",.55));
      }
      for(let i=0;i<58;i++){
        const a=rand(),x=(rand()-.5)*(3.6+a),z=.55+a*4.38,w=.055+rand()*.37;
        top(glints,i%4?"#ffb552":"#ffeca8",x-w,z,x+w,z+.02+rand()*.065,seaY+.042,.86-.46*a);
      }
      for(let i=0;i<22;i++){
        const x=-2.34-rand()*4,z=(rand()-.5)*1.8;
        top(glints,"#81bcce",x-.19,z,x+.21,z+.048,seaY+.037,.52);
      }
      ferry=createNode({geometry:W.merge(hull,...trimParts),position:{x:0,y:seaY,z:-6.1}});
      wake=createNode({geometry:glints,position:{x:0,y:0,z:-6.1}});
      for(const n of [ferry,wake]){n.geometry.castShadow=false;n.geometry.fogPierce=.98;addChild(windowRoot,n);}
      boat(-22.0,8.0,1.30,'#d4a0ba',true,'#e0cadb');boat(-6.3,10.8,.68,'#bba0bd',false);boat(-13.0,12.0,.95,'#577bb4',true,'#aecae8');boat(3.2,7.6,.64,'#ac8da7',false);
    }

    // Dense close-range dressing: the entrance should look inhabited even at the top of the stairs.
    {
      const M=BL.models, cream="#ead7c0", wood="#b78964", brown="#825e4c", navy="#364e7c", blue="#587eab", plum="#8b6096", peach="#eaa17d", rose="#e967a0", dark="#4e3e4c", olive="#61804b", grass="#829654", gold="#ffd86f", pearl="#f7ead6";
      const b=(x,y,z,w,h,d,c,e=0)=>M.box({w,h,d,color:c,emissive:e,offset:{x,y,z}});
      const r=(x,y,z,w,h,d,c,e=0)=>M.bevelBox({w,h,d,color:c,emissive:e,bevel:Math.min(w,h,d)*.15,offset:{x,y,z}});
      const lat=(x,y,z,prof,c,e=0,n=12)=>M.moved(M.lathe({profile:prof,color:c,emissive:e,segments:n}),x,y,z);
      const disc=(x,y,z,R,h,c,e=0)=>lat(x,y,z,[[0,-h/2],[R,-h/2],[R,h/2],[0,h/2]],c,e,20);
      const fdisc=(x,y,z,R,h,c,e=0)=>M.moved(M.turnedX(M.lathe({profile:[[0,-h/2],[R,-h/2],[R,h/2],[0,h/2]],segments:22,color:c,emissive:e}),Math.PI/2),x,y,z);
      const put=(p,x,y,z,yaw=0)=>{const n=createNode({geometry:M.merge(...p),position:{x,y,z},rotation:{x:0,y:yaw,z:0}});addChild(root,n);return n;};
      const hit=(x,z,hx,hz,h)=>solids.push([x-hx,x+hx,z-hz,z+hz,h]);
      const flower=(x,y,z,scale=1,isFlower=true,collide=true)=>{
        const p=[lat(0,0,0,[[0,.03],[.36,.03],[.48,.20],[.46,.63],[.39,.69],[.33,.69],[.32,.60]],navy),disc(0,.61,0,.38,.04,brown)];
        // Bifurcating woody stems carry angular low-poly leaves and vivid original flower bracts.
        for(let stem=0;stem<(isFlower?7:5);stem++){
          const a=stem*2.399963,reach=.45+.18*(stem%3),sx=Math.sin(a)*reach,sz=Math.cos(a)*reach,hy=1.28+.32*(stem%3);
          p.push(M.beam(0,.65,0,sx,hy,sz,.052,brown));
          for(let j=0;j<4;j++){
            const t=j/4,beta=a+j*1.6,px=sx*(.58+t*.55)+.23*Math.sin(beta),pz=sz*(.58+t*.55)+.23*Math.cos(beta),py=hy*.82+.20*j;
            p.push(M.beam(sx,hy-.18,sz,px,py,pz,.032,brown));
            for(let k=0;k<4;k++)p.push(M.moved(M.turnedY(M.turnedX(b(0,0,0,.19,.09,.35,(j+k+stem)%3?olive:grass),.30),beta+k*1.8),px+.14*Math.sin(k*2.1),py+.055*k,pz+.12*Math.cos(k*2.1)));
            if(isFlower)for(let k=0;k<4;k++)p.push(M.moved(M.turnedY(b(0,0,0,.20,.14,.18,(k+j)%2?rose:"#ed8aad",.09),k*1.3),px+.18*Math.sin(k*1.8),py+.21+.045*(k%2),pz+.17*Math.cos(k*1.8)));
          }
        }
        const n=put(p,x,y,z);n.scale.x=n.scale.y=n.scale.z=scale;if(collide)hit(x,z,.50*scale,.50*scale,y+2.7*scale);
      };
      const vine=(x,y,z,yaw,seed,flowering=true)=>{
        const p=[r(0,.12,0,1.9,.30,.45,wood),b(0,.28,0,1.76,.03,.35,brown)];
        for(let i=0;i<8;i++){
          let prev=[-.79+i*.226,.28,.13],len=.9+.28*((i+seed)%5);
          for(let j=0;j<7;j++){
            const t=(j+1)/7,next=[-.79+i*.226+.13*Math.sin(i*1.5+j*.7),.30-t*len,.24+.06*Math.sin(j+i)];p.push(M.beam(...prev,...next,.026,brown));
            for(const a of [-1,1]){
              p.push(M.moved(M.turnedZ(b(0,0,0,.24,.14,.10,(i+j)%3?olive:grass),a*.46),next[0]+a*.085,next[1]-.02,next[2]));
              if(flowering&&(i+j+seed)%4<2){
                const size=.13+.032*((i*7+j+seed)%3);
                p.push(M.moved(M.turnedZ(b(0,0,0,size,.14,size,(i+j)%3?"#e82a82":"#ff79a6",.34),a*.62),next[0]+a*.077,next[1]+a*.045,next[2]+.09));
              }
            }
            prev=next;
          }
        }put(p,x,y,z,yaw);
      };
      const spines=(x,y,z,num)=>{const p=[],colors=["#9c7491","#ce8e7c",cream,blue,"#7faaa5",plum,"#e0c164"];
        for(let i=0;i<num;i++){const dx=(i-(num-1)/2)*.074,h=.44+.037*(i%4);p.push(b(x+dx,y+h/2,z,.06,h,.36,colors[i%colors.length]));if(i%3===0)p.push(b(x+dx,y+.13,z+.189,.046,.026,.008,pearl,.05));}return p;};
      const lamp=(x,y,z)=>[disc(x,y+.045,z,.145,.084,brown),lat(x,y,z,[[.032,.08],[.032,.54]],dark),lat(x,y,z,[[.28,.49],[.19,.71],[.08,.77]],gold,.72),disc(x,y+.50,z,.245,.023,cream,.5)];
      const lava=(x,y,z)=>[lat(x,y,z,[[.14,0],[.14,.11],[.10,.18]],navy),lat(x,y,z,[[.10,.18],[.19,.43],[.14,.66],[.05,.83]],"#42c4d6",.8),fdisc(x,y+.35,z+.13,.055,.012,"#c5f8dd",.8),fdisc(x+.025,y+.55,z+.12,.057,.012,"#c5ffde",.8),lat(x,y,z,[[.05,.83],[.11,.88],[.11,.93]],navy)];
      const turntable=(x,y,z)=>[r(x,y+.075,z,1.12,.15,.68,brown),r(x,y+.155,z,1.04,.04,.62,dark),disc(x-.15,y+.19,z,.275,.032,"#282637"),disc(x-.15,y+.208,z,.079,.014,rose,.2),disc(x-.15,y+.226,z,.02,.025,pearl),disc(x+.40,y+.205,z-.19,.06,.073,navy),M.beam(x+.40,y+.25,z-.19,x+.10,y+.234,z+.16,.028,pearl),b(x+.10,y+.227,z+.16,.072,.036,.089,dark)];
      const ledge=(s)=>{
        const x=s*8.15,y=1.4,z=17.03,w=2.95,d=1.15;
        const p=[r(0,.09,0,w,.18,d,cream),r(0,.93,0,w, .18,d,cream),r(-(w-.19)/2,.51,0,.19,.84,d,cream),r((w-.19)/2,.51,0,.19,.84,d,cream),b(0,.52,-.49,w-.28,.81,.11,wood),b(0,.44,.03,.08,.74,.92,cream)];
        for(const a of [-1,1])p.push(...spines(a*.72,.19,.10,14));
        p.push(...turntable(s<0?-.47:.46,1.04,-.04),...lava(s<0?.90:-.90,1.04,-.045),r(s<0?.15:-.15,1.13,.34,.43,.06,.30,blue),b(s<0?.15:-.15,1.17,.34,.39,.016,.25,pearl));
        // One sleeved record is intentionally propped upright beside the deck.
        const coverX=s<0?-1.07:1.07;p.push(r(coverX,1.37,-.31,.53,.60,.055,plum),fdisc(coverX,1.37,-.269,.17,.015,peach,.22),b(coverX,1.16,-.265,.42,.045,.009,cream));
        const jackets=[blue,peach,plum,cream];
        for(let i=0;i<4;i++){
          const xx=s*(.38+i*.19),yy=1.30+(i%2)*.13,zz=.28+i*.035;
          p.push(M.moved(M.turnedZ(b(0,0,0,.47,.47,.035,jackets[i]),s*(.12+i*.045)),xx,yy,zz));
          p.push(fdisc(xx,yy,zz+.024,.135,.009,i%2?navy:dark,.05),fdisc(xx,yy,zz+.034,.052,.009,i%2?gold:rose,.20));
        }
        put(p,x,y,z);hit(x,z,w/2,d/2,3.35);
      };
      const picture=(x,y,z,yaw,kind,w,h)=>{
        const p=[r(0,0,0,w,h,.10,wood),b(0,0,.061,w-.20,h-.20,.022,cream),b(0,0,.08,w-.35,h-.35,.012,kind?navy:plum,.10)];
        p.push(fdisc(kind?-.27*w:.24*w,.24*h,.095,.113*h,.015,kind?rose:peach,.27));
        // Large abstract Aegean composition: a blue sea and smooth, faceted ivory wave/roof horizons.
        for(let j=0;j<7;j++){
          const yy=-h*.34+j*h*.071,tone=[blue,navy,"#cf86a3",cream,plum,blue,pearl][j],width=w-.38;
          p.push(b(0,yy,.092,width,h*.052,.013,tone,.10));
        }
        for(let i=0;i<5;i++){const dx=-w*.33+i*w*.155,dy=-h*.12+i*h*.047*(kind?1:-1);p.push(b(dx,dy,.114,w*.15,h*.14,.018,cream,.08),b(dx+.02,dy-.03,.128,w*.04,h*.068,.010,navy));}
        put(p,x,y,z,yaw);
      };
      const bookshelf=(x,y,z,yaw,w=3.0,h=3.5,solid=true)=>{
        const p=[b(0,h/2,-.31,w,h,.10,brown),r(0,.07,0,w,.14,.65,brown),r(0,h-.065,0,w,.13,.69,wood)];
        for(const a of [-1,0,1])p.push(r(a*(w/2-.055),h/2,0,.10,h,.62,wood));
        for(let j=0;j<5;j++){
          const yy=.14+j*.655;if(j)p.push(r(0,yy-.06,0,w,.095,.64,wood));
          for(const a of [-1,1]){p.push(...spines(a*w*.25,yy,.045,13));if(j%2)p.push(r(a*w*.25+.16,yy+.20,.265,.29,.39,.025,j%3?blue:plum),fdisc(a*w*.25+.16,yy+.20,.283,.10,.01,peach,.16));}
        }
        p.push(...lamp(-.68,h,.02),...lava(.71,h,.01));put(p,x,y,z,yaw);if(solid){const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw));hit(x,z,c*w/2+s*.38,s*w/2+c*.38,y+h+.95);}
      };
      const living=(s)=>{
        const x=s*12.3,z=11.2;
        const chair=prop("armchair",x,0,z);chair.rotation.y=s*.15;hit(x,z,1.08,.91,1.16);
        const p=[disc(0,.56,0,.50,.12,wood),disc(0,.075,0,.32,.115,brown),lat(0,0,0,[[.082,.13],[.082,.50]],brown),...lamp(-.20,.62,-.06),r(.20,.66,.11,.44,.075,.32,blue),b(.20,.71,.11,.39,.026,.27,cream),lat(.27,.62,-.24,[[.065,0],[.085,.045],[.085,.18],[.065,.20]],pearl)];
        put(p,s*13.9,0,12.3);hit(s*13.9,12.3,.52,.52,1.40);
        const mat=[b(0,.052,0,3.85,.035,3.44,plum)];for(const a of [-1,1]){mat.push(b(a*1.8,.075,0,.10,.012,3.2,pearl),b(0,.075,a*1.58,3.6,.012,.10,pearl));}for(let j=0;j<7;j++)mat.push(b(0,.075,-1.30+j*.43,3.1,.012,.085,j%2?navy:rose));put(mat,s*13.1,0,11.55);
      };
      for(const s of [-1,1]){
        // Foreground objects sit on the back of the parapet and deliberately frame the view instead of the exit route.
        ledge(s);
        flower(s*5.96,2.42,16.02,.92,s<0,false);
        vine(s*9.80,2.45,15.99,Math.PI,s>0?1:3,true);
        living(s);
      }
      // Large wall art and full timber libraries occupy formerly empty stretches around the window and left lounge.
      studioPoster("hardTruth",23.61,6.12,10.65,-Math.PI/2,4.40,4.40);
      bookshelf(23.15,0,11.40,-Math.PI/2,3.30,3.5);
      flower(22.15,0,14.20,1.40,false,true);
      bookshelf(-18.05,0,-23.85,0,3.15,3.4);
      flower(-18.52,0,-.28,1.25,true,true);
      flower(-21.8,0,14.45,.96,false,true);
      // Blue louvres, a warm crack of lamplight and flowers on the studio flat.
      for(const x of [-18.3,-16,-13.2]){
        const p=[r(0,0,0,1.55,2.26,.12,navy),b(0,0,.08,1.27,2.05,.05,"#ffb047",.8),
          r(0,-1.18,0,1.81,.15,.44,cream)];
        for(const s of [-1,1]){
          for(let i=0;i<10;i++)p.push(M.moved(M.turnedX(b(0,0,0,.62,.175,.1,i%3?"#1c4161":"#295071"),-.33),s*.338,i*.20-.90,.18));
          for(const dx of [-.29,.29])p.push(b(s*.34+dx,0,.21,.065,2.13,.11,"#173759"));
        }
        put(p,x,10.83,-9.52);
      }
      vine(-15.28,8.85,-7.78,0,4);
      vine(-13.29,8.85,-7.78,0,2);
      vine(10.35,8.82,-18.98,0,1);
      // A low record counter inside the music arch, wall-backed to leave the open arch free.
      {
        const p=[r(0,.12,0,3.54,.2,.95,brown),r(0,1.15,0,3.69,.13,1.02,wood),b(0,.62,-.43,3.36,.95,.045,dark)];
        for(let j=-2;j<=2;j++)p.push(b(j*.828,.63,0,.072,.97,.96,wood));
        p.push(b(0,.78,0,3.32,.067,.93,brown));
        for(const x of [-1.22,.41,1.22])p.push(b(x,.91,.02,.62,.17,.75,navy),b(x,.94,.415,.48,.022,.022,gold));
        for(const x of [-1.22,-.41,.41,1.22]){
          p.push(...spines(x,.22,.35,10),b(x,.26,.52,.78,.13,.08,wood),b(x,.26,.565,.17,.06,.015,gold));
        }
        p.push(...turntable(-.55,1.22,0),...lamp(-1.4,1.22,-.13));
        for(const x of [.44,.88]){
          p.push(r(x,1.34,.17,.22,.23,.35,dark),r(x,1.34,.36,.17,.16,.04,wood));
        }
        p.push(M.tube({path:t=>({x:.66-.29*Math.cos(Math.PI*t),y:1.36+.46*Math.sin(Math.PI*t),z:.15}),radius:()=>.043,rings:14,segments:6,colorFn:()=>navy}),
          M.tube({path:t=>({x:.44-.78*t,y:1.25+.018*Math.sin(6*t),z:.32+.11*Math.sin(14*t)}),radius:()=>.014,rings:20,segments:5,colorFn:()=>dark}));
        p.push(r(1.44,1.59,-.09,.52,.74,.52,brown),fdisc(1.44,1.51,.181,.193,.052,dark),fdisc(1.44,1.51,.21,.083,.026,wood),fdisc(1.44,1.81,.18,.074,.04,navy));
        put(p,-13.36,0,-11.57,-Math.PI/2);
        hit(-13.36,-11.57,.52,1.85,2.02);
        studioPoster("grooves",-12.78,3.36,-11.18,-Math.PI/2,2.08,2.08);
        studioPoster("mixtape",-12.79,3.14,-13.47,-Math.PI/2,1.54,1.54);
      }
      // Near-edge upper plants are clearly visible above both sides of the stage crest.
      vine(12.40,8.25,-19.16,0,2,true);
      vine(19.55,8.25,-19.16,0,3,false);
      // Music nook's formerly bare inner/back walls: staggered framed artwork, warm wall lamps, and a tall rack.
      studioPoster("fearDoubt",-19.42,5.28,-25.24,0,2.48,2.65);
      picture(-16.43,4.15,-25.24,0,1,1.86,2.3);
      picture(-16.38,6.24,-25.24,0,0,1.66,1.54);
      // Existing back shelf at −18.05 remains; the tall rack sits deeper in the right corner behind the synth.
      bookshelf(-14.35,0,-20.60,0,2.42,3.35);
      const nookLight=[r(0,.0,0,.20,.71,.20,dark),M.beam(0,0,.10,0,-.08,.47,.045,dark),lat(0,-.24,.49,[[.34,-.14],[.24,.18],[.09,.24]],gold,.68),disc(0,-.37,.49,.30,.03,pearl,.75)];
      put(nookLight,-18.05,6.44,-25.08,0);
      // A tiny original record-jacket gallery mounted in a shallow teak acoustic panel.
      const acoustic=[b(0,0,0,2.65,2.7,.105,brown),b(0,0,.065,2.48,2.54,.035,navy)];
      for(let j=0;j<13;j++)acoustic.push(b(-1.14+j*.19,0,.105,.093,2.38,.065,j%3?wood:brown));
      for(let i=0;i<3;i++){
        const xx=(i-1)*.70,yy=i===1?.36:-.15,cc=[rose,blue,peach][i];
        acoustic.push(b(xx,yy,.17,.57,.57,.05,cream),b(xx,yy,.203,.49,.49,.025,cc),fdisc(xx,yy,.227,.162,.016,navy),fdisc(xx,yy,.244,.056,.01,i%2?gold:rose,.28));
      }
      put(acoustic,-23.64,4.42,-20.4,Math.PI/2);
      // Two warm iron lanterns at the entry parapet, static and free of collision.
      for(const sign of [-1,1]){
        const lantern=[r(0,.045,0,.34,.09,.34,dark),b(0,.275,0,.235,.38,.235,gold,.82),r(0,.50,0,.37,.09,.37,dark)];
        for(const a of [-1,1])for(const c of [-1,1])lantern.push(b(a*.14,.28,c*.14,.036,.42,.036,dark));
        lantern.push(M.beam(-.085,.54,0,-.085,.64,0,.026,brown),M.beam(-.085,.64,0,.085,.64,0,.026,brown),M.beam(.085,.64,0,.085,.54,0,.026,brown));
        put(lantern,sign*11.24,2.42,16.0);
      }
    }

    // V6 lower listening den: built-in Aegean plaster relief and suspended acoustic clouds.
    // These are static finishes on the existing interior shell and furniture, no new walk volumes.
    {
      const M=BL.models, cream="#d9c4aa", chalk="#e3d2c4", dark="#303143", slat="#9e7764",
        timber="#75564f", linen="#b5a0ac", teal="#698f98", blue="#455c86", clay="#c18785", brass="#c49d66", gold="#ffcf88";
      const b=(c,x,y,z,w,h,d,e=0)=>M.box({color:c,w,h,d,offset:{x,y,z},emissive:e});
      const r=(c,x,y,z,w,h,d,e=0)=>M.bevelBox({color:c,w,h,d,bevel:Math.min(w,h,d)*.15,offset:{x,y,z},emissive:e});
      const disk=(c,x,y,z,R,d,e=0,n=12)=>M.moved(M.lathe({color:c,profile:[[0,-d/2],[R,-d/2],[R,d/2],[0,d/2]],segments:n,emissive:e}),x,y,z);
      const verticalDisk=(c,x,y,z,R,d,e=0,n=12)=>M.moved(M.turnedX(M.lathe({color:c,profile:[[0,-d/2],[R,-d/2],[R,d/2],[0,d/2]],segments:n,emissive:e}),Math.PI/2),x,y,z);
      const lat=(c,x,y,z,profile,e=0,n=12)=>M.moved(M.lathe({color:c,profile,segments:n,emissive:e}),x,y,z);
      const put=(p,x=0,y=0,z=0,yaw=0)=>addMesh(M.merge(...p),x,y,z,yaw);
      const stroke=(p,pts,w,c,e=0)=>{for(let i=1;i<pts.length;i++)p.push(M.beam(...pts[i-1],...pts[i],w,c,e));};
      const rgb=BL.math.hexToRgb, geo=()=>({verts:[],faces:[],lines:[]});
      const quad=(g,c,pts,e=0)=>{const first=g.verts.length/3;for(const p of pts)g.verts.push(...p);g.faces.push({i:[first,first+1,first+2,first+3],color:rgb(c),emissive:e});};

      // Broad, plastered arch-in-arch frames the existing back-wall paintings and record cabinets.
      // Its field lies BEHIND the original picture frames, not across them; trim returns into the wall.
      {
        const p=[],g=geo();
        const shell=(radius,bottom,spring,rise,z,c)=>{
          const n=28,top=x=>spring+rise*Math.sqrt(Math.max(0,1-(x/radius)**2));
          for(let i=0;i<n;i++){
            const l=-radius+2*radius*i/n,h=-radius+2*radius*(i+1)/n;
            quad(g,c,[[l,bottom,z],[h,bottom,z],[h,top(h),z],[l,top(l),z]]);
          }
        };
        // Rear wall inner face is z -25.35. The thin layered finish stays above it and below the artwork.
        shell(4.98,.14,4.77,2.52,.012,"#c0a99b");
        shell(4.73,.19,4.77,2.30,.034,"#7f919f");
        shell(4.51,.22,4.77,2.10,.046,"#a3a0b0");
        const arc=(radius,spring,height,z)=>{
          const path=[[-radius,.32,z],[-radius,spring,z]];
          for(let i=1;i<=26;i++){const a=i*Math.PI/26;path.push([-radius*Math.cos(a),spring+height*Math.sin(a),z]);}
          path.push([radius,.32,z]);return path;
        };
        stroke(p,arc(4.89,4.77,2.43,.101),.105,chalk);
        stroke(p,arc(4.64,4.77,2.22,.080),.043,brass,.11);
        // Hand-glazed terracotta and deep cobalt bits make a small pattern along the pilaster feet.
        // Narrow strips at the far edges deliberately don't compete with the framed vinyl art.
        for(const s of [-1,1]){
          for(let j=0;j<8;j++){
            const yy=.44+j*.42;
            p.push(r(j%2?teal:blue,s*4.68,yy,.074,.19,.32,.034));
            if(j%3===0)p.push(r(clay,s*4.68,yy,.103,.10,.12,.028,.09));
          }
          p.push(b(timber,s*4.81,.23,.106,.23,.18,.11));
        }
        put([g,...p],-18.27,0,-25.35);
      }

      // Three irregular felt "sound clouds" suspend the practice ceiling. Sculpted surfaces, not repeated lamps:
      // each shallow fold has its own profile, soft contrasting underside, fine oak rims and a dim seam.
      const cloud=(x,z,w,d,y,yaw,variant)=>{
        const g=geo(),p=[],n=14,joints=[-1,-.38,.26,1];
        const P=(i,v,top=0)=>{
          const t=i/n*2-1,span=d*(.60+.40*Math.sin(Math.PI*i/n));
          return [t*w,y+.44*t*t+.13*Math.cos(t*2.35+variant)+.20*v*v+.13*v*Math.sin(t*2.6+variant)+top,v*span+.13*Math.sin(t*2.0+variant)];
        };
        const underside=[["#bfa7a7","#dec2ac","#9c8b9b"],["#8b8ba7","#bfb2af","#788699"],["#af92a0","#d2bca9","#9a8b9f"]][variant];
        const topTone=["#9c7d72","#82858e","#967780"][variant];
        for(let i=0;i<n;i++){
          for(let j=0;j<3;j++){
            const a=joints[j],v=joints[j+1];
            quad(g,underside[j],[P(i,a),P(i+1,a),P(i+1,v),P(i,v)],j===1?.06:.015);
            quad(g,topTone,[P(i,v,.16),P(i+1,v,.16),P(i+1,a,.16),P(i,a,.16)]);
          }
          for(const k of [-1,1]){
            const a=P(i,k),c=P(i+1,k);
            const edge=[a,c,P(i+1,k,.16),P(i,k,.16)];
            quad(g,slat,k<0?edge.reverse():edge);
            p.push(M.beam(...a,...c,.038,timber));
          }
          // Recessed-looking seam embedded just below a soft fold in the felt.
          if(i>1&&i<n-2){
            const q=P(i,-.38,-.022),c=P(i+1,-.38,-.022);
            p.push(M.beam(...q,...c,.042,variant===1?"#86cad0":gold,.54));
          }
        }
        for(const i of [0,n])for(let j=0;j<3;j++){
          const a=joints[j],v=joints[j+1];
          const cap=[P(i,a),P(i,v),P(i,v,.16),P(i,a,.16)];
          quad(g,slat,i===n?cap.reverse():cap);
        }
        for(const i of [3,11])for(const v of [-.61,.60]){
          const a=P(i,v,.16);
          p.push(M.beam(...a,a[0],7.56,a[2],.034,dark),disk(timber,a[0],7.54,a[2],.105,.06));
        }
        put([g,...p],x,0,z,yaw);
      };
      cloud(-18.38,-12.58,3.54,1.56,6.53,-.115,0);
      cloud(-18.27,-17.35,3.87,1.73,6.29,.155,1);
      cloud(-18.70,-21.88,3.45,1.43,6.51,-.14,2);

      // Three well-used wall guitars belong to a real acoustic hanger, rather than floating off plaster.
      // The soft, faceted pelmet is thin and fixed to the existing west wall.
      {
        const p=[r(timber,0,0,0,3.57,2.23,.12),r(dark,0,0,.076,3.37,2.05,.06)];
        for(let i=0;i<17;i++){
          const xx=-1.52+i*.19,h=1.77-.18*Math.cos(i*.48);
          p.push(r(i%5===0?teal:i%3===0?slat:linen,xx,0,.125,.095,h,.055));
        }
        // Three brass-finished lugs reach toward the existing pegheads at the actual instrument locations.
        for(const xx of [-.97,.01,.94]){
          p.push(r(brass,xx,.47,.168,.27,.11,.08));
          p.push(M.beam(xx-.09,.52,.180,xx-.09,.52,.39,.052,dark),
            M.beam(xx+.09,.52,.180,xx+.09,.52,.39,.052,dark));
        }
        for(const xx of [-1.57,1.57])for(const yy of [-.93,.93])p.push(verticalDisk(brass,xx,yy,.117,.037,.021));
        put(p,-23.28,3.23,-14.91,Math.PI/2);
      }

      // A sculptural slatted waveguide caps the existing switchboard on the side wall.
      // The individual cedar and glazed ceramic fins shift like an analog waveform, with one warm line.
      {
        const p=[r(timber,0,0,0,3.88,1.12,.10),b("#534752",0,0,.061,3.66,.94,.037)];
        for(let i=0;i<18;i++){
          const x=-1.62+i*.19,y=.14*Math.sin(i*.48),h=.44+.24*Math.abs(Math.sin(i*.71+.2));
          p.push(r(i%6===0?clay:i%3===0?teal:slat,x,y,.113,.105,h,.09));
          p.push(b(i%3===0?brass:cream,x,y+h*.43,.173,.075,.035,.025,i%6===0?.37:0));
        }
        const curve=[];for(let i=0;i<20;i++)curve.push([-1.70+i*3.4/19,-.24+.09*Math.sin(i*.64),.181]);
        stroke(p,curve,.024,gold,.42);
        put(p,-12.76,6.15,-17.06,-Math.PI/2);
      }

      // Personal lo-fi kit on the central shelf: compact stereo tape deck, labelled loose cassettes,
      // and a beat-up patch notebook. All sit within the existing cabinet top and collider.
      {
        const p=[r(timber,0,.12,0,.80,.24,.45),r(dark,0,.12,.235,.73,.19,.037),r(blue,-.08,.133,.261,.40,.122,.023)];
        for(const sx of [-.19,.04]){
          p.push(verticalDisk("#c4a99e",sx,.134,.282,.043,.018),verticalDisk(dark,sx,.134,.297,.018,.018));
        }
        p.push(b(cream,-.075,.064,.282,.35,.024,.016),verticalDisk(brass,.255,.128,.267,.047,.034));
        for(let j=0;j<3;j++)p.push(b(j===0?clay:cream,.18+.07*j,.092,.271,.039,.038,.02,j===0?.5:0));
        for(let j=0;j<4;j++)p.push(b("#a7c7bc",.085+j*.06,.047,.275,.035,.015,.017,.24));
        put(p,-20.01,2.43,-18.04);
        const boxTape=(color,a)=>{
          const p=[r(color,0,.037,0,.34,.074,.23),b("#ece1bd",0,.080,0,.25,.014,.15),
            disk(dark,-.075,.092,.014,.034,.014),disk(dark,.075,.092,.014,.034,.014),
            b(blue,0,.092,.074,.20,.012,.026)];
          put(p,-20.54+a*.03,2.43+a*.080,-17.89+a*.05,-.16+a*.20);
        };
        boxTape(clay,0);boxTape(teal,1);
      }
      // A leather-backed notebook, pencil, and a tiny ceramic cup inhabit the rear shelf.
      {
        const p=[r(blue,-.09,.042,.03,.43,.084,.31),b(chalk,-.09,.075,.03,.39,.018,.28),
          M.beam(-.31,.10,.16,.13,.10,-.075,.019,brass),
          lat(cream,.31,0,-.045,[[.085,.015],[.128,.035],[.139,.205],[.123,.217],[.110,.190],[.103,.078]],0,12),
          disk("#725750",.31,.185,-.045,.111,.013)];
        const handle=[];for(let i=0;i<=10;i++){const a=-Math.PI/2+Math.PI*i/10;handle.push([.445+.073*Math.cos(a),.120+.073*Math.sin(a),-.045]);}
        stroke(p,handle,.028,cream);put(p,-18.08,3.40,-23.86,.035);
      }

      // Small woven rhythm motif at the front of the existing practice rug, laid flat, no new threshold.
      {
        const p=[];
        for(let i=0;i<7;i++){
          const x=-1.2+i*.40,c=[clay,teal,chalk,blue][i%4];
          p.push(M.moved(M.turnedY(b(c,0,0,0,.19,.008,.19),Math.PI/4),x,.053,1.30));
          for(let j=0;j<2;j++)p.push(b(chalk,x+(j-.5)*.11,.055,1.54,.035,.010,.13));
        }
        put(p,-17.3,0,-15.3);
      }
    }

    // V7 walkable private loft and retained listening gallery. Keep the 3m clear route from the stair landing
    // (x -22..-19, z -9.5..-22) and the cross-gallery promenade at z -23 behind DSB crest.
    // Personal rest/desk anchors are local, separate from the preserved 39 public Studio seat IDs.
    {
      const U=BL.models, base=8.1;
      const walnut="#846453", biscuit="#d6b79c", cream="#f2dcc2", cocoa="#50434d", ink="#293149", denim="#465f88", violet="#655885", amber="#ffc787", peach="#e79aa8", cyan="#68c7cc";
      const b=(c,x,y,z,w,h,d,e=0)=>U.box({color:c,w,h,d,offset:{x,y,z},emissive:e});
      const r=(c,x,y,z,w,h,d,bevel,e=0)=>U.bevelBox({color:c,w,h,d,offset:{x,y,z},bevel:Math.min(bevel,w*.43,h*.43,d*.43),emissive:e});
      const l=(c,x,y,z,profile,e=0,segments=12)=>U.moved(U.lathe({color:c,profile,segments,emissive:e}),x,y,z);
      const d=(c,x,y,z,rx,h,e=0)=>l(c,x,y,z,[[0,-h/2],[rx,-h/2],[rx,h/2],[0,h/2]],e,14);
      const vd=(c,x,y,z,rx,h,e=0)=>U.moved(U.turnedX(U.lathe({color:c,profile:[[0,-h/2],[rx,-h/2],[rx,h/2],[0,h/2]],segments:12,emissive:e}),Math.PI/2),x,y,z);
      const put=(p,x,y,z,yaw=0)=>addChild(root,createNode({geometry:U.merge(...p),position:{x,y,z},rotation:{x:0,y:yaw,z:0}}));
      const hit=(x,z,rx,rz,h)=>solids.push([x-rx,x+rx,z-rz,z+rz,base+h,base]);
      // V7: Yellow's real desk, with dual low-blue monitors, ordinary wooden drawers and a ridiculous
      // but usable ceramic toilet as the desk chair. All props share native mesh builders.
      {
        const deskX=-15.45,deskZ=-10.97,deskTop=1.09;
        const p=[r("#86583d",0,.99,0,5.48,.20,1.67,.07),r("#b78d61",0,1.075,0,5.50,.075,1.70,.022),r("#5b4035",0,.08,.54,5.29,.10,.12,.02)];
        for(const x of [-2.10,2.10]){
          p.push(r("#936342",x,.46,0,.98,.92,1.47,.05),r("#ad7a50",x,.91,0,1.01,.07,1.5,.018));
          for(let i=0;i<3;i++){
            const y=.20+i*.286;
            p.push(r("#b58458",x,y,-.747,.87,.246,.075,.026),r("#362d30",x,y,-.80,.38,.06,.075,.02));
          }
        }
        // Scratches in the tabletop and uneven pale woodgrain, not immaculate furniture.
        for(let i=0;i<15;i++){
          const x=-2.50+(i*3.71%4.82),z=.64*Math.sin(i*3.21);
          p.push(b(i%3?"#a77951":"#d3a475",x,1.116,z,.36+.17*(i%4),.011,.020));
        }
        p.push(b("#292733",0,.93,-.824,2.97,.075,.040),b("#9b69a1",0,.93,-.85,2.8,.027,.014,.61));
        const screen=(x,y,z,variant)=>{
          const a=[r("#262636",x,y,z,1.99,1.17,.155,.05),r("#191e2f",x,y,z-.084,1.85,1.02,.04,.021,.12),r("#424756",x,y-.68,z,.16,.29,.15,.022),r("#1b2435",x,1.13,z,.59,.085,.42,.022)];
          // On one display a low-luminance music equalizer, on the other a yellow/teal market chart.
          a.push(b("#536d93",x,y+.41,z-.11,1.76,.05,.012,.34));
          if(variant===0){
            for(let i=0;i<19;i++){
              const h=.08+.49*Math.abs(Math.sin(i*.62+.4)*Math.cos(i*.29));
              a.push(b(i>11?"#d598af":"#62bad4",x-.81+i*.087,y-.31+h*.5,z-.117,.052,h,.012,.63));
            }
            for(let i=0;i<3;i++)a.push(b("#ae9a83",x-.50,y+.31-i*.075,z-.116,.61-.11*i,.025,.014,.43));
          }else{
            for(let i=0;i<4;i++)a.push(b("#39465f",x,y-.31+i*.195,z-.109,1.73,.014,.011,.30));
            for(let i=0;i<18;i++){
              const yy=y-.26+i*.027+Math.sin(i*1.1)*.085,xx=x-.785+i*.091,h=.085+.15*Math.abs(Math.cos(i*.96)),c=i%4===0?"#d46a83":"#62c8bc";
              a.push(b(c,xx,yy,z-.116,.010,h+.115,.011,.55),b(c,xx,yy,z-.119,.052,h,.012,.70));
            }
            a.push(b("#e9b766",x-.52,y+.33,z-.123,.55,.033,.014,.72));
          }
          a.push(b("#74d1d1",x+.86,y-.54,z-.11,.048,.022,.012,.62));
          return a;
        };
        p.push(...screen(-1.04,1.94,.27,0),...screen(1.05,1.94,.27,1));
        // Mechanical keyboard, mouse, wrist rest, papers and two desktop speakers.
        p.push(r("#212430",.0,1.135,-.463,1.56,.09,.52,.025),r("#513943",.0,1.183,-.48,1.52,.025,.49,.01));
        for(let j=0;j<4;j++)for(let i=0;i<13;i++)p.push(r(i%5===0?"#b35b60":"#644b55",-.69+i*.115,1.207,-.655+j*.115,.083,.026,.076,.008,.20));
        p.push(r("#3d3740",0,1.157,-.765,1.43,.055,.115,.008),r("#913d48",1.34,1.122,-.47,.66,.018,.56,.008),r("#2f303d",1.32,1.183,-.48,.20,.13,.33,.041),b("#8ca9c4",1.32,1.247,-.45,.025,.012,.08,.45));
        for(const x of [-2.20,2.22]){
          p.push(r("#2e2e36",x,1.49,.32,.49,.77,.50,.037),vd("#a77835",x,1.46,.058,.17,.044),vd("#272833",x,1.46,.029,.126,.041),vd("#aaa2a0",x,1.73,.058,.067,.039));
        }
        for(let i=0;i<6;i++)p.push(U.moved(U.turnedY(b(i%2?"#e6d9bb":"#b2b4a2",0,0,0,.49,.015,.39),.11*i-.28),-1.82+(i%3)*.10,1.121+i*.018,-.43+i*.012));
        p.push(r("#7d5055",2.45,1.145,-.31,.31,.058,.43,.018),b("#d5b684",2.45,1.181,-.31,.26,.02,.35));
        // Practical lamp and boom microphone, in character with the reference desk.
        p.push(d("#a99576",-2.53,1.13,.37,.20,.08),U.beam(-2.53,1.17,.37,-2.62,1.78,.40,.047,"#655257"),U.beam(-2.62,1.78,.40,-2.38,2.15,.42,.052,"#655257"),l("#657083",-2.38,2.1,.42,[[.28,-.04],[.23,.16],[.09,.22],[.035,.22]],.10,18),d("#ffdbab",-2.38,2.051,.42,.225,.035,.87));
        p.push(r("#38373e",1.93,1.15,.65,.14,.12,.17,.025),U.beam(1.93,1.20,.65,2.17,2.23,.23,.055,"#32313e"),U.beam(2.17,2.23,.23,1.63,2.22,-.43,.055,"#32313e"),U.moved(U.turnedX(U.lathe({color:"#222735",profile:[[.082,-.20],[.095,-.17],[.095,.13],[.069,.18],[0,.18]],segments:14}),Math.PI/2),1.63,2.17,-.50));
        // RGB PC tower is tucked into the right pedestal's opposite side; cables descend onto the floor.
        p.push(r("#252833",1.25,.51,-.08,.68,.84,.83,.045),r("#36435b",1.25,.51,-.52,.59,.74,.05,.015,.18));
        for(const y of [.29,.55,.77])p.push(U.moved(U.turnedY(U.turnedX(U.torus(.089,.022,"#79bcce",.64,16,5),Math.PI/2),Math.PI),1.25,y,-.555));
        for(let i=0;i<3;i++){
          const x=-.93+i*.69,a=i*.8;
          p.push(U.beam(x,.92,.57,x+.16,.32,.57,.027,"#443a4a"),U.beam(x+.16,.32,.57,x+.42*Math.cos(a),.048,.36,.025,"#443a4a"),U.beam(x+.42*Math.cos(a),.048,.36,x+.56,.049,-.85-i*.13,.026,"#443a4a"));
        }
        put(p,deskX,base,deskZ);
        // Only the desktop and two pedestals impede a walking Ooga. The centre under the desk stays clear for knees.
        hit(deskX,deskZ,2.77,.88,1.12);

        // The proper ceramic toilet: sculpted oval bowl with a real recessed dark well, porcelain trap pedestal,
        // tank/lid/flush lever and seat ring. The user's reference uses it in place of a rolling office chair.
        const toiletX=-15.20,toiletZ=-13.12;
        const porcelain="#ece7dc",rim="#f4efe4",shade="#c8c0bb",q=[];
        q.push(r(porcelain,0,.08,.04,.73,.16,.75,.07),l(porcelain,0,.09,.04,[[.29,0],[.27,.13],[.21,.25],[.27,.38],[.34,.40]],.02,24));
        const bowl=U.lathe({profile:[[.24,.28],[.34,.38],[.43,.49],[.46,.59],[.45,.635],[.35,.648],[.32,.585],[.29,.48],[.18,.43],[0,.42]],segments:32,color:t=>t<.62?porcelain:t<.83?shade:"#536d79"});
        for(let i=0;i<bowl.verts.length;i+=3){bowl.verts[i]*=1.17;bowl.verts[i+2]=bowl.verts[i+2]*1.30+.13;}
        q.push(bowl);
        const seatRing=U.torus(.408,.063,rim,.04,36,9);for(let i=0;i<seatRing.verts.length;i+=3){seatRing.verts[i]*=1.16;seatRing.verts[i+1]=seatRing.verts[i+1]*.70+.651;seatRing.verts[i+2]=seatRing.verts[i+2]*1.29+.13;}
        q.push(seatRing,d("#506d79",0,.456,.13,.19,.021,.08));
        q.push(r(porcelain,0,.91,-.45,1.02,.76,.49,.085),r(rim,0,1.315,-.46,1.08,.13,.54,.055));
        q.push(r("#979ca9",.32,1.17,-.717,.20,.064,.043,.018),r(porcelain,-.31,.74,-.33,.16,.09,.20,.04),r(porcelain,.31,.74,-.33,.16,.09,.20,.04));
        // Lifted lid leans against tank, leaving the ring visibly available.
        q.push(U.moved(U.turnedX(r(rim,0,0,0,.93,.97,.105,.05),-.13),0,1.05,-.28));
        put(q,toiletX,base,toiletZ);hit(toiletX,toiletZ,.60,.82,1.44);
        privateSeats.push({kind:"chair",name:"Sit on toilet",x:toiletX,y:base+.65,z:toiletZ,ry:0,viewYaw:Math.PI,frontClearance:.22,seatFront:.45,trimHeight:.045,floor:base,walkAt:{x:-17.10,y:base,z:-13.65},sitter:null,allowWeapons:false,lockMovement:true});

        // Unbranded drink cans: teal body, muted label, pull tabs and silver rims.
        // One modest shared mesh, instanced and rotated; a second variant is squashed and discarded.
        const canned=(crushed=false)=>{
          const g=U.lathe({profile:[[.09,0],[.124,.022],[.131,.055],[.131,.34],[.118,.38],[.101,.397]],segments:20,color:"#b7c8d6"});
          for(let i=0;i<g.faces.length;i++){
            const row=Math.floor(i/20);
            g.faces[i].color=BL.math.hexToRgb(row===2?"#426c69":row===1||row===3?"#c8d7e3":"#a4b9c9");
          }
          if(crushed)for(let i=0;i<g.verts.length;i+=3){const y=g.verts[i+1],k=1-.33*Math.sin(y/.397*Math.PI)**2;g.verts[i]*=k;g.verts[i+2]*=k;g.verts[i+1]*=.83;}
          const h=crushed?.329:.397,p=[g,d("#c8d0d5",0,h,0,.111,.022),d("#84919f",0,.012,0,.104,.022),d("#3f4654",.034,h+.016,0,.044,.007),U.moved(U.torus(.034,.009,"#dce4e5",0,12,5),-.025,h+.018,0)];
          // Small generic label on the two broad visible faces.
          for(const s of [-1,1]){
            const txt={verts:[],faces:[],lines:[]},word="SODA",cell=.0070;
            for(let i=0;i<word.length;i++)for(let row=0;row<5;row++){
              const g=BL.hubModels.SIGN_GLYPHS[word[i]];if(!g)continue;
              for(let j=0;j<g[row].length;j++)if(g[row][j]==="1"){
                const x=(i*4+j-7.5)*cell,y=h*.555-row*cell,n=txt.verts.length/3,px=x*s,z=.137*s;
                txt.verts.push(px,y,z,px+cell*.84*s,y,z,px+cell*.84*s,y+cell*.84,z,px,y+cell*.84,z);
                txt.faces.push({i:[n,n+1,n+2,n+3],color:BL.math.hexToRgb("#e1dec9"),emissive:.04});
              }
            }
            p.push(txt);
          }
          return U.merge(...p);
        };
        const full=canned(),bent=canned(true),placeCan=(x,y,z,i,fallen=false)=>{
          const n=createNode({geometry:i%5===0?bent:full,position:{x,y,z},rotation:{x:fallen?Math.PI/2:0,y:i*2.399,z:fallen?.18*Math.sin(i):.065*Math.sin(i*2)}});addChild(root,n);
        };
        const desktopCans=[[-2.23,-.65],[-1.95,-.65],[-2.57,-.39],[-2.36,-.09],[-1.66,-.49],[2.25,-.68],[2.51,-.02],[2.28,-.35],[-1.83,.56],[-.32,.59],[.41,.63],[1.84,.56]];
        desktopCans.forEach(([x,z],i)=>{const tipped=i===4||i===10;placeCan(deskX+x,base+1.12+(tipped?.136:0),deskZ+z,i,tipped);});
        // Floor piles collect under/around the desk and at the right wall. The west-side walk route remains clear.
        for(let i=0;i<31;i++){
          const wing=i<13?-1:1,local=i<13?i:i-13,x=deskX+wing*(1.9+.38*Math.sin(local*2.17)),z=-12.02-(local%6)*.54-.12*Math.sin(local*1.34);
          placeCan(x,base+(i%5!==0?.14:.015),z,i+12,i%5!==0);
        }
        for(let i=0;i<9;i++)placeCan(-12.57-.29*Math.sin(i*2.39),base+(i%3!==0?.14:.015),-15.02-.27*i,46+i,i%3!==0);
        // A red-yellow box of takeaway and a scrunched napkin, tucked against the desk pedestal.
        put([r("#bb855c",0,.12,0,.39,.24,.31,.025),b("#d4b28b",0,.25,0,.42,.04,.34),b("#a84e55",0,.255,.03,.16,.011,.21)],-17.75,base,-11.91,.37);
      }
      // V7: a real, restable low bed with rumpled linen, raised pillows and a tucked blanket.
      {
        const bedX=-14.78,bedZ=-19.60,matW=3.18,matD=4.82,matTop=.64;
        const p=[r("#825f50",0,.19,0,3.32,.28,4.94,.065),r("#524658",0,.335,0,matW+.05,.17,matD+.03,.045),r("#d0c5c6",0,.49,0,matW,.28,matD,.11),r("#d9cec4",0,.613,0,matW-.09,.054,matD-.11,.026)];
        for(const x of [-1.40,1.40])for(const z of [-2.17,2.17])p.push(r("#5b4746",x,.08,z,.19,.19,.21,.03));
        p.push(r("#7b625c",0,.67,-2.38,3.32,1.24,.18,.07),r("#b7a09a",0,.90,-2.268,3.01,.72,.09,.038));
        // Linen quilt seams trace the mattress edge. Raised pillows have irregular but soft rounded corners.
        for(const x of [-1.55,1.55])p.push(b("#b5a3ab",x,.537,0,.029,.035,4.64));
        for(const z of [-2.32,2.32])p.push(b("#b5a3ab",0,.537,z,3.08,.035,.027));
        p.push(U.moved(U.turnedY(r("#eee0d0",0,0,0,1.54,.22,.85,.095),.08),-.23,.75,-1.69),U.moved(U.turnedY(r("#b797a6",0,0,0,1.12,.18,.80,.077),-.17),.82,.73,-1.90));
        p.push(U.moved(U.turnedY(r("#f3e8d8",0,0,0,1.42,.045,.76,.022),.08),-.23,.855,-1.69));
        // A real wrinkled duvet is mostly shoved aside, leaving the lying surface unobstructed. A strip
        // tumbles down the left bed flank; the far-right foot remains flat for Zuzu.
        const cloth={verts:[],faces:[],lines:[],castShadow:true},col=BL.math.hexToRgb;
        const quad=(c,v)=>{const n=cloth.verts.length/3;for(const a of v)cloth.verts.push(...a);cloth.faces.push({i:[n,n+1,n+2,n+3],color:col(c),emissive:0});};
        const nx=16,nz=24,F=(i,j)=>{
          const u=i/nx,v=j/nz,z=-.95+3.25*v+.10*Math.sin(u*4.6)*(1-v),x=-1.64+u*(1.30+.29*Math.sin(v*5.8));
          const drape=.45*Math.max(0,1-u*5),fold=.10*Math.sin(u*10.4+v*7.9)*Math.sin(v*Math.PI)+.05*Math.cos(v*17.6+u*7.9),y=matTop+.032+.13*Math.sin(u*Math.PI)**2+.08*Math.sin(v*Math.PI)-drape+fold;
          return [x,y,z];
        };
        const weave=["#61546f","#776984","#85758c","#76647e","#a1879c"];
        for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
          const a=F(i,j),b0=F(i,j+1),c=F(i+1,j+1),d0=F(i+1,j);
          quad(i<2||j<2||j>=nz-2?"#9e879f":weave[(i+2*j)%5],[a,b0,c,d0]);
          quad("#554758",[d0,c,b0,a]);
        }
        p.push(cloth);
        // An untidy, folded throw at the left foot. The cat's right corner remains bare, pale linen.
        const throwX=-1.02,throwZ=1.78;
        p.push(U.moved(U.turnedY(r("#a58a94",0,0,0,.84,.14,.64,.06),-.21),throwX,.82,throwZ));
        for(let i=0;i<5;i++)p.push(U.moved(U.turnedY(b(i%2?"#795f76":"#9a7888",0,0,0,.038,.016,.59),-.21),throwX-.31+i*.15,.9,throwZ));
        const node=createNode({position:{x:bedX,y:base,z:bedZ}});addChild(root,node);addChild(node,createNode({geometry:U.merge(...p)}));
        hit(bedX,bedZ,1.68,2.48,1.32);
        privateBed={kind:"bed",node,x:bedX,y:base,z:bedZ,sr:0,cr:1,sleeper:null,sleep:{depth:matD,surface:matTop,pillowZ:-1.69,pillowTop:.877,wallInset:.12},collisionBoxes:new Float64Array([-1.59,0,-2.41,1.59,.64,2.41,-1.06,.64,-2.16,.60,.877,-1.20]),walkAt:{x:-17.45,y:base,z:-18.64},floor:base,standAt:{x:-17.45,z:-18.64},hearth:true};
        // A bedside cabinet with a cloth shade, a charging phone and someone's spare headphones.
        const sid=[r("#8c6651",0,.34,0,1.12,.68,1.09,.055),r("#bd9875",0,.70,0,1.22,.12,1.19,.041),r("#ab7959",0,.34,.56,.95,.32,.055,.025),r("#372e36",0,.34,.605,.26,.06,.055,.020)];
        sid.push(d("#786475",-.25,.79,-.12,.23,.07),l("#997a65",-.25,.81,-.12,[[.05,0],[.066,.13],[.032,.62]],0,12),l("#c5adb3",-.25,1.33,-.12,[[.32,0],[.27,.16],[.17,.29],[.15,.30]],.12,24),d("#ffc6aa",-.25,1.325,-.12,.24,.026,.71));
        sid.push(r("#282d3c",.28,.781,.27,.25,.055,.44,.026),r("#6692b0",.28,.815,.27,.21,.015,.39,.016,.32),U.beam(.28,.785,.04,.32,.78,-.20,.021,"#554858"));
        put(sid,-17.56,base,-21.11);hit(-17.56,-21.11,.63,.63,1.67);
        // A vertical open shelf on the inner partition, with a folded sweater and worn boots beneath.
        const rr=[r("#6d5160",0,.05,0,1.48,.10,.48,.03),r("#ae8068",0,.38,0,1.48,.10,.48,.03),r("#7d5963",0,.58,0,.50,.20,.35,.035),r("#c6a9a4",.40,.53,0,.35,.10,.32,.028)];
        put(rr,-18.80,base+.02,-20.71,Math.PI/2);
        for(const z of [-20.95,-20.48])put([r("#242b3d",0,.123,0,.25,.22,.43,.055),r("#535561",0,.025,.03,.28,.060,.46,.020),b("#c0ab9a",0,.244,.09,.13,.016,.08)],-18.42,base,z,Math.PI/2+.24);
      }
      // Low book/record storage, arranged tightly against the rear wall (frontage z -24.24).
      // No deep case or floor prop is placed in the narrow central passage behind the crest.
      const shelf=(x,z,w,high=false)=>{
        const h=high?1.64:1.28,p=[r(walnut,0,h*.5,0,w,h,.66,.05),b("#574b50",0,h*.5,.34,w-.17,h-.17,.04),r(biscuit,0,h+.025,0,w+.08,.08,.74,.032)];
        const rows=high?3:2,span=(h-.16)/rows;
        for(let row=0;row<rows;row++){
          const y=.11+row*span;p.push(b(biscuit,0,y+.04,.015,w-.12,.073,.64));
          const n=Math.max(9,Math.floor(w*5));
          for(let i=0;i<n;i++){
            const xx=-w*.43+i*w*.86/(n-1),bh=span*(.57+.20*((i*17+row*7)%7)/6),bw=w*.74/n;
            p.push(b(["#a97b84","#d5a77f","#535e87","#6b8c92","#b5a8b8","#dfbaa2"][((i*3+row*2)%6)],xx,y+.075+bh/2,.27,bw,bh,.17));
            if(i%3===0)p.push(b("#eee0cc",xx,y+.12+bh*.4,.365,bw*.58,.035,.014));
          }
        }
        put(p,x,base,z);hit(x,z,w/2+.055,.40,h+.08);
      };
      shelf(-18.15,-24.86,3.25,true);shelf(-10.0,-24.86,3.0,false);shelf(13.45,-24.86,3.45,true);shelf(18.75,-24.86,2.85,false);
      // Listening nook overlooks the harbor arch on the right, with a low coast-facing settee,
      // a warm side lamp and a record stack; keep the approach farther north free of furniture.
      {
        const p=[r(cocoa,0,.32,0,1.92,.47,.77,.13),r(denim,0,.58,.02,1.78,.20,.71,.10),r(violet,0,.96,-.31,1.91,.73,.23,.10)];
        for(const x of [-.88,.88])p.push(r(denim,x,.70,0,.22,.34,.73,.09));
        for(const [x,z] of [[-.68,-.26],[-.68,.26],[.68,-.26],[.68,.26]])p.push(r(walnut,x,.10,z,.10,.19,.10,.022));
        p.push(r("#d8a35f",-.50,.92,-.10,.49,.42,.14,.07));
        put(p,19.65,base,-20.28,Math.PI/2);hit(19.65,-20.28,.45,1.02,1.34);
        const table=[d(walnut,0,.10,0,.28,.12),l(walnut,0,.12,0,[[.06,0],[.065,.47]],0),d(biscuit,0,.62,0,.43,.10),b("#8b748d",-.06,.69,.08,.40,.044,.29),b("#e7ccab",-.06,.717,.08,.35,.018,.25),d(cocoa,.21,.70,-.10,.10,.066),l("#bc9878",.21,.69,-.10,[[.035,0],[.034,.34]],0),l(amber,.21,1.01,-.10,[[.19,0],[.18,.14],[.07,.23]],.65),d("#ffe7b0",.21,1.019,-.10,.155,.022,.80)];
        put(table,21.18,base,-20.06);hit(21.18,-20.06,.44,.44,1.28);
        const mat=[r("#ae8496",0,.023,0,2.68,.045,2.80,.018),r("#d2b0a4",0,.052,0,2.43,.020,2.55,.007)];for(let i=0;i<5;i++)mat.push(b(violet,0,.07,-.93+i*.465,2.16,.012,.063));put(mat,20.05,base,-20.43);
      }
      // Pottery at the parapet edge and one framed warm lamp against the wall, never in the rear lane.
      const plant=(x,z,tall=false)=>{
        const p=[l("#bb8d75",0,0,0,[[0,0],[.30,0],[.39,.38],[.35,.47],[.29,.48],[.28,.04]],0,14),b("#665548",0,.44,0,.40,.025,.40)];
        for(let i=0;i<8;i++){const a=i*2.399,dx=Math.sin(a)*(.20+.061*(i%3)),dz=Math.cos(a)*(.20+.061*(i%3)),y=.85+.12*(i%3)+(tall?.29:0);p.push(U.beam(0,.44,0,dx,y,dz,.026,"#68774f"),U.moved(U.turnedY(r(i%3?"#638250":"#85945d",0,0,0,.34,.12,.19,.045),a),dx,y,dz));}
        put(p,x,base,z);hit(x,z,.40,.40,tall?1.41:1.15);
      };
      plant(-9.65,-19.80,true);plant(10.02,-20.03,true);plant(17.65,-19.93,false);plant(22.00,-24.67,true);
    }

    // V5 gallery micro-stories. These are attached to the existing gallery shelving and table footprints;
    // no new floor obstruction, collider, seat, shared state or navigation waypoint.
    {
      const L=BL.models, base=8.1;
      const ink="#36374e", cobalt="#465780", dark="#2e3347", ivory="#e4c9a8", wood="#906954", oldBrass="#ab8453", amber="#ffca8e", peach="#e59b8c", coral="#ba727b", teal="#6caaa9", foliage="#748c6c", moss="#536e56", paper="#e8b88b";
      const b=(c,x,y,z,w,h,d,e=0)=>L.box({color:c,w,h,d,offset:{x,y,z},emissive:e});
      const r=(c,x,y,z,w,h,d,bv=.035,e=0)=>L.bevelBox({color:c,w,h,d,offset:{x,y,z},bevel:Math.min(bv,w*.4,h*.4,d*.4),emissive:e});
      const l=(c,x,y,z,profile,e=0,n=12)=>L.moved(L.lathe({color:c,profile,segments:n,emissive:e}),x,y,z);
      const disc=(c,x,y,z,rr,h,e=0)=>l(c,x,y,z,[[0,-h/2],[rr,-h/2],[rr,h/2],[0,h/2]],e);
      const ring=(R,t,c,x,y,z,e=0,yaw=0)=>L.moved(L.turnedY(L.turnedX(L.torus(R,t,c,e,18,6),Math.PI/2),yaw),x,y,z);
      const put=(p,x,y,z,yaw=0)=>addMesh(L.merge(...p),x,y,z,yaw);
      const cup=(c,x,y,z)=>[l(c,x,y,z,[[0,0],[.10,0],[.115,.17],[.099,.19],[.078,.19],[.078,.025]],0,12),disc("#765447",x,y+.158,z,.077,.016),ring(.062,.014,c,x+.12,y+.094,z,0,Math.PI/2)];
      const notebook=(c,x,y,z,w=.34,d=.23)=>[r(c,x,y+.038,z,w,.076,d,.016),b("#e9d4b8",x,y+.037,z+.006,w-.035,.045,d,.0),b("#d0aa81",x-w*.44,y+.079,z,.037,.012,d,.0),b("#c1966f",x+w*.21,y+.085,z-.015,.035,.01,d*.64)];
      const cassette=(x,y,z,c)=>[r(c,x,y+.045,z,.35,.09,.22,.025),r("#292c3c",x,y+.096,z,.235,.015,.08,.008),disc(ivory,x-.075,y+.11,z,.028,.012),disc(ivory,x+.075,y+.11,z,.028,.012),b("#d1a996",x,y+.103,z+.065,.27,.014,.028)];
      const reelBox=(x,y,z,c)=>[r(c,x,y+.055,z,.46,.11,.44,.017),disc("#493a4b",x,y+.118,z,.132,.02),disc(ivory,x,y+.131,z,.035,.014),b("#c6af98",x,y+.07,z+.225,.27,.036,.012)];
      // Rear listening shelves: deliberately small, personal artifacts, home-studio thrift finds.
      {
        const p=[...reelBox(-.83,0,0,ivory),...reelBox(-.79,.11,0,cobalt),...reelBox(-.85,.22,0,coral),...notebook(teal,.01,0,-.04,.47,.33),...cassette(.85,0,0,coral),...cassette(.81,.09,-.02,ivory)];
        put(p,-18.15,base+1.705,-24.86);
        put([...notebook(ivory,-.69,0,0,.48,.31),...notebook(cobalt,-.70,.077,-.015,.39,.27),...cup(amber,.69,0,.04),...cassette(.08,0,.04,teal)],-10,base+1.345,-24.86);
      }
      // Ribbed island ceramic/rice-paper lantern, amber pinpricks at its rim. Bonsai-sized bougainvillea
      // has deliberately loose asymmetric foliage and is contained on the shelf, away from the aisle.
      {
        const p=[disc(oldBrass,-.95,.035,.015,.18,.07),l(paper,-.95,.08,.015,[[0,0],[.16,0],[.21,.10],[.235,.29],[.19,.49],[.09,.54],[0,.54]],.47,20),disc(oldBrass,-.95,.614,.015,.08,.024),...cassette(.30,0,.02,ivory),...cassette(.35,.09,.01,teal)];
        for(const [y,rr] of [[.13,.205],[.22,.229],[.32,.238],[.41,.226],[.50,.205],[.58,.121]])p.push(disc("#cf9b72",-.95,y,.015,rr,.014,.19));
        const px=1.10;
        p.push(l("#ccaaa1",px,0,0,[[0,0],[.14,0],[.20,.13],[.18,.19],[.14,.20],[.11,.03]],0,14),disc("#73534e",px,.16,0,.145,.024));
        for(let i=0;i<9;i++){
          const a=i*2.399,dx=.14*Math.cos(a),dz=.12*Math.sin(a),dy=.35+.05*(i%3);
          p.push(L.beam(px,.18,0,px+dx,dy,dz,.018,moss),L.moved(L.turnedY(r(i%3?foliage:moss,0,0,0,.17,.07,.12,.028),a),px+dx,dy,dz));
          if(i%2===0)p.push(r(i%4===0?"#bd768b":"#cc9ca5",px+dx,dy+.047,dz,.10,.055,.10,.02));
        }
        put(p,13.45,base+1.705,-24.86);
      }
      // A small sculptural "Aegean moon" assembled from off-cuts: lapis, brass, coral and gentle glow.
      {
        const p=[r(dark,-.29,.047,0,.70,.094,.44,.022),r(oldBrass,-.29,.095,0,.63,.03,.38,.012),ring(.26,.032,cobalt,-.29,.39,0,0,.18),ring(.203,.018,teal,-.29,.39,.013,.24,.18),ring(.125,.023,amber,-.11,.38,.004,.40,-.42),r(oldBrass,-.29,.23,0,.045,.27,.046,.008),disc(oldBrass,-.29,.12,0,.105,.024),...reelBox(.64,0,0,coral),...cassette(.64,.11,0,ivory)];
        put(p,18.75,base+1.345,-24.86);
      }
      // A striped handwoven throw folded over the end of the settee; a second coffee ring on the
      // small side table. Nothing projects beyond either existing furniture collider.
      {
        const p=[r("#c7a69d",.59,.70,.14,.47,.032,.43,.01),r("#b18d92",.59,.57,.35,.47,.23,.03,.013)];
        for(let i=0;i<6;i++)p.push(b(i%2?teal:coral,.395+i*.078,.721,.14,.021,.01,.40),b(i%2?teal:coral,.395+i*.078,.57,.369,.021,.21,.008));
        put(p,19.65,base,-20.28,Math.PI/2);
        put([disc(wood,-.20,.682,-.20,.123,.021),...cup(ivory,-.20,.69,-.20)],21.18,base,-20.06);
      }
    }


    // V6: domestic ceramics and carved plaster above the upper-level cabinets, a tide relief
    // on the solid harbour jamb, and a warm fibre pendant. All finishes remain behind the
    // room's playable boundaries, above head height, or within existing furniture footprints.
    {
      const M=BL.models, base=upperY, chalk="#e3d1bf", alabaster="#ecdcc8", reveal="#ba9c92",
        sand="#d0aa8d", terracotta="#ba806e", wood="#856452", dark="#4f4052",
        indigo="#404a72", lake="#536f8c", teal="#5b969e", cream="#f1d5b3", amber="#ffc58b";
      const rgb=BL.math.hexToRgb, b=(c,x,y,z,w,h,d,e=0)=>M.box({color:c,w,h,d,offset:{x,y,z},emissive:e});
      const g=()=>({verts:[],faces:[],lines:[]});
      const quad=(mesh,c,verts,e=0)=>{const i=mesh.verts.length/3;for(const p of verts)mesh.verts.push(...p);mesh.faces.push({i:[i,i+1,i+2,i+3],color:rgb(c),emissive:e});};
      const tri=(mesh,c,a,bb,cc,e=0)=>{const i=mesh.verts.length/3;mesh.verts.push(...a,...bb,...cc);mesh.faces.push({i:[i,i+1,i+2],color:rgb(c),emissive:e});};
      const put=(p,x=0,y=0,z=0,yaw=0)=>addMesh(M.merge(...p),x,y,z,yaw);
      const plate=(c,x,y,z,r,h,e=0,n=24)=>M.moved(M.turnedX(M.lathe({color:c,profile:[[0,-h/2],[r,-h/2],[r,h/2],[0,h/2]],segments:n,emissive:e}),Math.PI/2),x,y,z);
      const curve=(c,x,y,z,rx,ry,w,depth,a=0,bb=Math.PI,e=0)=>{
        const mesh=g(),n=24;
        for(let i=0;i<n;i++){
          const aa=a+i*(bb-a)/n,cc=a+(i+1)*(bb-a)/n;
          const p=(s,r,z0)=>[x+(rx+r)*Math.cos(s),y+(ry+r)*Math.sin(s),z0];
          const ia=p(aa,-w/2,z),oa=p(aa,w/2,z),oc=p(cc,w/2,z),ic=p(cc,-w/2,z);
          quad(mesh,c,[ia,oa,oc,ic],e);
          if(depth>0){
            quad(mesh,c,[oa,p(aa,w/2,z-depth),p(cc,w/2,z-depth),oc],e);
            quad(mesh,c,[ic,p(cc,-w/2,z-depth),p(aa,-w/2,z-depth),ia],e);
          }
        }
        return mesh;
      };
      // The record cabinets are now set in two differently proportioned, shallow carved
      // recesses. Their art and lanterns stay exposed; a real return at the plaster edge
      // and an inset fired-clay lip cast soft relief under the existing gallery light.
      const niche=(x,spring,rx,ry,bottom,shade,variant)=>{
        const mesh=g(),p=[],n=22,innerX=rx-.24,innerY=ry-.23;
        const q=(a,rX,rY,z)=>[rX*Math.cos(a),rY*Math.sin(a),z];
        // Recessed back plate: no square corners or surface over the existing record jackets.
        p.push(b(shade,0,(bottom-spring)/2,.023,innerX*2,spring-bottom,.030));
        for(let i=0;i<n;i++){
          const a=i*Math.PI/n,c=(i+1)*Math.PI/n;
          tri(mesh,shade,[0,0,.039],q(a,innerX,innerY,.039),q(c,innerX,innerY,.039));
          const of=q(a,rx,ry,.205),on=q(c,rx,ry,.205),inf=q(a,innerX,innerY,.205),inn=q(c,innerX,innerY,.205);
          quad(mesh,alabaster,[inf,of,on,inn]);
          quad(mesh,chalk,[of,q(a,rx,ry,.012),q(c,rx,ry,.012),on]);
          quad(mesh,reveal,[inn,q(c,innerX,innerY,.039),q(a,innerX,innerY,.039),inf]);
          // Raised blue-glaze or sand-gold inner moulding, deeper than the recess field.
          if(i!==0&&i!==n-1){
            const rX=innerX-.039,rY=innerY-.039;
            quad(mesh,variant?teal:sand,[q(a,rX-.024,rY-.024,.211),q(a,rX+.024,rY+.024,.211),q(c,rX+.024,rY+.024,.211),q(c,rX-.024,rY-.024,.211)],.075);
          }
        }
        p.push(mesh);
        for(const s of [-1,1]){
          const u=s*(innerX+.12),hh=spring-bottom;
          p.push(b(alabaster,u,-hh/2,.132,.24,hh,.146),
            b(reveal,s*(innerX-.019),-hh/2,.094,.035,hh,.110),
            b(variant?teal:sand,s*(innerX-.044),-hh/2,.203,.033,hh,.018,.065),
            b(chalk,u,-hh+.038,.142,.34,.075,.16));
        }
        // A little relief in the tympanum is deliberately handmade rather than another print.
        if(variant===0){
          p.push(plate(cream,.03,.77,.075,.23,.055,.10,18),plate(terracotta,.03,.77,.113,.155,.026,.13,18));
          for(let i=0;i<5;i++){
            const u=-.60+i*.30;
            p.push(b(i%2?teal:lake,u,.43+.07*Math.sin(i*1.1),.072,.19,.042,.038,.06));
          }
        }else{
          for(let i=0;i<5;i++){
            const a=.1+i*.36,dx=.32*Math.cos(a),dy=.49+.32*Math.sin(a);
            p.push(M.beam(0,.37,.075,dx,dy,.075,.038,cream,.10));
          }
          p.push(plate(terracotta,0,.37,.079,.12,.038,.06,16));
        }
        put(p,x,spring,-25.35);
      };
      niche(13.45,11.37,2.28,1.48,9.27,"#a69ba6",0);
      niche(18.86,11.03,1.89,1.30,9.00,"#a398a1",1);

      // Tide memory: an original relief of moon, sunrise and sea; a handmade ceramic
      // medallion pinned to the solid jamb beside (never in) the panoramic harbour window.
      // Its closest surface is still beyond the upper parapet.
      {
        const p=[plate(chalk,0,0,.11,1.30,.16),plate(indigo,0,0,.217,1.13,.052),
          curve(cream,0,0,.259,1.18,1.18,.065,.045,0,2*Math.PI,.10),
          curve(lake,0,0,.267,1.065,1.065,.055,.027,0,Math.PI*2,.09)];
        p.push(plate(sand,-.39,.31,.272,.38,.068,.07,24),
          plate("#e8a96d",-.39,.31,.316,.31,.035,.18,24),
          plate(cream,.53,.44,.28,.119,.052,.25,18));
        for(let row=0;row<4;row++){
          const yy=-.28-row*.185,limit=Math.sqrt(Math.max(.1,1-yy*yy))*.96;
          for(let i=0;i<14;i++){
            const p0=-limit+2*limit*i/14,p1=-limit+2*limit*(i+1)/14;
            const y0=yy+.062*Math.sin(p0*4.9+row*.72),y1=yy+.062*Math.sin(p1*4.9+row*.72);
            p.push(M.beam(p0,y0,.281+row*.012,p1,y1,.281+row*.012,.065,[teal,"#819fb0",lake,"#617499"][row],row===0?.12:.035));
          }
        }
        for(let i=0;i<17;i++){
          const a=-.28+i*.105,x=Math.cos(a),y=Math.sin(a);
          p.push(M.beam(x*1.02,y*1.02,.273,x*(i%4===0?1.115:1.074),y*(i%4===0?1.115:1.074),.273,.024,i%4===0?cream:sand,.10));
        }
        // Mount onto the forward face of the pilaster rather than letting it cross the relief.
        put(p,23.54,11.20,-23.10,-Math.PI/2);
      }

      // An individually hung pleated paper lantern gives the listening nook the feeling of
      // someone's home. It borrows the warm gallery lamp pool; there is no new runtime light.
      {
        const p=[b(dark,0,1.40,0,.045,1.20,.045),
          M.moved(M.lathe({color:"#a78e82",segments:18,profile:[[.45,.32],[.35,.61],[.13,.75],[.045,.79]]}),0,0,0),
          M.moved(M.lathe({color:cream,segments:18,profile:[[.09,-.46],[.22,-.45],[.39,-.27],[.46,-.08],[.48,.13],[.45,.32]],emissive:.25}),0,0,0),
          M.moved(M.lathe({color:amber,segments:16,profile:[[0,-.44],[.10,-.44],[.12,-.41],[0,-.40]],emissive:.67}),0,0,0)];
        for(const [yy,rr] of [[.64,.29],[.46,.40],[.30,.451],[.13,.482],[-.08,.463],[-.27,.392],[-.43,.235]]){
          p.push(M.moved(M.torus(rr,.013,"#c79a83",.09,18,5),0,yy,0));
        }
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6,co=Math.cos(a),si=Math.sin(a);
          for(const [a0,a1] of [[[.35,.61],[.45,.32]],[[.45,.32],[.48,.13]],[[.48,.13],[.46,-.08]],[[.46,-.08],[.39,-.27]],[[.39,-.27],[.22,-.45]]]){
            p.push(M.beam(co*a0[0],a0[1],si*a0[0],co*a1[0],a1[1],si*a1[0],.014,"#c9a89a",.09));
          }
        }
        put(p,20.4,11.65,-20.4);
      }

      // A faded flax tapestry spills from the back of the coast-facing settee: an
      // irregular, woven indigo and clay pattern rather than pristine hotel upholstery.
      // The rear and top folds remain inside the seat's already-solid volume.
      {
        const mesh=g(),x0=-.75,x1=-.07,z=-.436,y0=.76,y1=1.314;
        const cols=18,rows=12,dx=(x1-x0)/cols,dy=(y1-y0)/rows;
        for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
          const x=x0+i*dx,y=y0+j*dy,edge=i<2||i>=cols-2;
          const t=Math.abs(i-(cols-1)/2)+Math.abs(j-(rows-1)/2)*1.5;
          const c=edge?indigo:j===1||j===rows-2?terracotta:t>6.9&&t<9.0?lake:t<3.0?terracotta:((i+j)%7===0?sand:cream);
          const z0=z-.006*Math.sin(i*.9);
          quad(mesh,c,[[x,y,z0],[x,y+dy-.002,z0],[x+dx-.002,y+dy-.002,z0],[x+dx-.002,y,z0]]);
        }
        const p=[mesh,b(cream,(x0+x1)/2,1.328,-.311,x1-x0,.021,.229),b(indigo,x0+.046,1.329,-.311,.038,.023,.228),b(indigo,x1-.047,1.329,-.311,.038,.023,.228)];
        for(let i=0;i<17;i++){
          const x=x0+.025+i*(x1-x0-.05)/16;
          p.push(M.beam(x,.76,-.437,x+.013*Math.sin(i),.695-.012*(i%3),-.438,.013,cream));
        }
        put(p,19.65,base,-20.28,Math.PI/2);
      }

    }


    // Personal objects on the new private room walls, not on the stair or the gallery.
    {
      const wallY=-Math.PI/2,M=BL.models;
      studioPoster("mixtape",-15.7,11.15,-21.97,0,3.65,2.25,false);
      // A restrained original black/orange Bitcoin print, independent from the supplied flag.
      let bitcoinCanvas;const bitcoin=()=>{if(bitcoinCanvas)return bitcoinCanvas;const cv=document.createElement("canvas");cv.width=512;cv.height=676;const g=cv.getContext("2d");
        g.fillStyle="#1c1c25";g.fillRect(0,0,512,676);g.fillStyle="#eda336";g.fillRect(14,14,484,648);
        g.fillStyle="#22202a";g.fillRect(24,24,464,628);g.fillStyle="#f7931a";g.beginPath();g.arc(256,279,179,0,Math.PI*2);g.fill();
        g.save();g.translate(256,279);g.rotate(.15);g.fillStyle="#fff6e3";g.font="bold 270px sans-serif";g.textAlign="center";g.textBaseline="middle";g.fillText("₿",0,11);g.restore();
        g.fillStyle="#f8d7a1";g.font="bold 51px monospace";g.textAlign="center";g.fillText("BITCOIN",256,542);g.font="24px monospace";g.fillText("21,000,000",256,590);
        return bitcoinCanvas=cv;};
      const bw=1.77,bh=2.34,bp={verts:[-bw/2,-bh/2,0,bw/2,-bh/2,0,bw/2,bh/2,0,-bw/2,bh/2,0],faces:[{i:[0,1,2,3],color:[255,255,255],emissive:.22}],lines:[],castShadow:false,
        imageSurface:{fallback:bitcoin,rect:[-bw/2,-bh/2,bw,bh],bright:.025}};
      addMesh(M.bevelBox({color:"#483946",w:bw+.14,h:bh+.14,d:.10,bevel:.025}),-11.98,10.62,-12.55,wallY);
      addMesh(bp,-12.045,10.62,-12.55,wallY);
      // Real circular target: alternating raised score wedges, a printed face, three lodged darts.
      const db={verts:[],faces:[],lines:[],castShadow:false},dc=BL.math.hexToRgb,outer=.87,inner=.62;
      for(let i=0;i<20;i++){const a=i*Math.PI/10,b=(i+1)*Math.PI/10;
        for(const [r1,r2,z,col] of [[inner,.70,.061,i%2?"#ad3941":"#4d8c66"],[.70,.81,.065,i%2?"#e1cda8":"#35313e"],[.81,outer,.068,i%2?"#a43d45":"#4c936a"]]){
          const j=db.verts.length/3;db.verts.push(r1*Math.cos(a),r1*Math.sin(a),z,r2*Math.cos(a),r2*Math.sin(a),z,r2*Math.cos(b),r2*Math.sin(b),z,r1*Math.cos(b),r1*Math.sin(b),z);
          db.faces.push({i:[j,j+1,j+2,j+3],color:dc(col),emissive:.04});
        }
      }
      const dx=-11.98,dy=10.25,dz=-15.55;
      const disk=M.turnedX(M.lathe({profile:[[.61,-.045],[.94,-.045],[.94,.045],[.61,.045]],segments:48,color:"#3a303c"}),Math.PI/2);
      addMesh(disk,dx,dy,dz,wallY);addMesh(db,dx,dy,dz,wallY);
      const fig=addMesh(imageQuad("dartFigure",1.24,1.24,true),dx-.145,dy,dz,wallY);fig.sightHidden=true;pictureNodes.push({key:"dartFigure",node:fig,w:1.24,h:1.24});
      const darts=[];
      for(const [u,v,du,dv,col] of [[-.17,.13,-.09,.12,"#d65059"],[.14,-.24,.15,.13,"#5ba0ad"],[.34,.32,.045,-.12,"#e0ad5b"]]){
        const end=[u+du,v+dv,.39];darts.push(M.beam(u,v,.153,...end,.027,"#9d9fa1"));
        darts.push(M.beam(...end,u+du*1.25,v+dv*1.25,.48,.083,col));
      }
      addMesh(M.merge(...darts),dx,dy,dz,wallY);
    }
    // The loft's wall art, ceramic cladding and timber surfaces are original static geometry.
    // These are thin architectural finishes; no new floor level, obstructing props, seats or controls.
    {
      const M=BL.models, oak="#997463", pale="#cfb49f", ivory="#ead9c5", sand="#d0a580",
        navy="#35486d", petrol="#457c87", midnight="#443f60", peach="#ce8c89", sun="#efba74", lilac="#ac98bb";
      const b=(c,x,y,z,w,h,d,e=0)=>M.box({color:c,w,h,d,offset:{x,y,z},emissive:e});
      const mesh=()=>({verts:[],faces:[],lines:[]});
      const face=(g,c,vs,e=0)=>{const i=g.verts.length/3;for(const v of vs)g.verts.push(...v);g.faces.push({i:[i,i+1,i+2,i+3],color:rgb(c),emissive:e});};
      const xy=(g,c,x,y,w,h,z,e=0)=>face(g,c,[[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z]],e);
      const xz=(g,c,x,z,w,d,y)=>face(g,c,[[x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2]]);
      const disc=(c,x,y,z,radius,thick=.025,e=0)=>M.moved(M.turnedX(M.lathe({color:c,profile:[[0,-thick/2],[radius,-thick/2],[radius,thick/2],[0,thick/2]],segments:22,emissive:e}),Math.PI/2),x,y,z);
      const put=(p,x,y,z,yaw=0)=>addMesh(M.merge(...p),x,y,z,yaw);
      // The stair's sloped support is a low gallery, starting with original fired-ceramic artwork.
      // Tiles have real joints. A warm sun, wave contours and a scattered Cycladic skyline echo the view.
      const mosaic=(w,h,wide)=>{
        const p=[b(ivory,0,0,0,w,h,.050),b(oak,0,0,.033,w-.12,h-.12,.022)],g=mesh(),
          nx=wide?26:15,ny=wide?17:10,dx=(w-.20)/nx,dy=(h-.20)/ny;
        for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
          const u=(i+.5)/nx,v=(j+.5)/ny,px=(i-(nx-1)/2)*dx,py=(j-(ny-1)/2)*dy,
            wave=.39+.075*Math.sin(u*8.6)+.036*Math.sin(u*22.2);
          let c;
          if(v<wave)c=["#53678a",petrol,navy,"#698d95"][((j+Math.floor(i*.38))%4)];
          else if(((u-.31)*w/h)**2+(v-.69)**2<.142**2)c=(i+j)%3?sun:"#f5d399";
          else if(wide&&u>.59&&v<wave+.075+.12*Math.floor((u-.59)*7))c=(i+j)%5?ivory:"#637697";
          else c=[peach,lilac,"#bc8d9f","#d4b0ae"][Math.min(3,Math.floor(v*4))];
          if(!wide&&Math.abs(v-(.52+.18*Math.sin(u*9.5)))<.072)c=sun;
          xy(g,c,px,py,dx-.018,dy-.018,.050,.13);
        }
        p.push(g);
        for(const y of [-h/2+.065,h/2-.065])p.push(b(pale,0,y,.045,w-.05,.075,.046));
        for(const x of [-w/2+.045,w/2-.045])p.push(b(pale,x,0,.045,.065,h-.05,.046));
        return p;
      };
      put(mosaic(5.1,3.55,true),stair.right+.035,3.3,-4.55,Math.PI/2);
      put(mosaic(3.10,1.88,false),stair.right+.035,1.88,1.0,Math.PI/2);
      // A discrete blue-and-ivory ceramic dado leads the eye all the way up the plinth.
      const dado=mesh();
      for(let i=0;i<36;i++){
        const z=8.24-i*.445,x=stair.right+.065;
        for(let row=0;row<2;row++){
          const y=.31+row*.18,c=(row+i)%3===0?navy:(i%4===0?petrol:ivory);
          face(dado,c,[[x,y-.08,z+.21],[x,y-.08,z-.21],[x,y+.08,z-.21],[x,y+.08,z+.21]],.08);
        }
      }
      addMesh(dado);
      // Four staggered laid timber surfaces replace the bare upper floor, keeping floor height intact.
      const deckFinish=(l,r,a,z)=>{
        const p=mesh(),rows=Math.ceil((r-l)/.66),pitch=(r-l)/rows;
        for(let i=0;i<rows;i++){
          const x=l+(i+.5)*pitch;
          let from=a,seq=0;
          while(from<z-.015){
            const to=Math.min(z,from+(seq===0&&i%2?1.01:2.06)),width=to-from;
            if(width>.014)xz(p,["#bd9e87","#c5ab95","#cdb39c","#bb9985","#c6a48b"][((i*3+seq*2)%5)],x,(from+to)/2,pitch-.025,width-.021,upperY+.014);
            seq++;from=to;
          }
        }
        addMesh(p);
      };
      deckFinish(-23.73,-11.62,-25.13,-7.87);
      deckFinish(-11.6,-8.02,-25.47,-19.13);
      deckFinish(-7.98,7.98,-25.47,-20.93);
      deckFinish(8.02,22.28,-25.47,-19.13);
      // A hand-woven geometric rug under Yellow's desk and chair; the stair lane remains clear.
      {
        const g=mesh(),cx=-15.75,cz=-13.95,w=6.5,d=5.1,cols=26,rows=21;
        for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
          const u=(i+.5)/cols,v=(j+.5)/rows,edge=Math.min(u,1-u,v,1-v),diamond=Math.abs((u-.5)*1.12)+Math.abs(v-.5),
            c=edge<.085?navy:edge<.13?ivory:Math.abs(diamond-.335)<.038?sun:diamond<.18?petrol:Math.abs(diamond-.235)<.04?ivory:((i+j)%5===0?lilac:midnight);
          xz(g,c,cx+(u-.5)*w,cz+(v-.5)*d,w/cols-.009,d/rows-.009,upperY+.027);
        }
        addMesh(g);
      }
      // Warm acoustic timber strips in the booth ceiling are trimmed well above the player's head.
      {
        const p=[];
        for(let i=0;i<14;i++){
          const z=-10.15-i*.82;
          p.push(b(i%3?oak:"#745c55",-17.4,12.305,z,10.45,.09,.13));
        }
        addMesh(M.merge(...p));
      }
      // Vintage, original record sleeves and a gallery of geometric recordings on the rear walls.
      // Faces are shallow, with no free-standing cabinet footprint in the upper corridor.
      const sleeve=(w,h,variant)=>{
        const tint=[petrol,peach,navy,lilac][variant%4],p=[b(oak,0,0,0,w,h,.07),b(ivory,0,0,.048,w-.10,h-.10,.025),b(tint,0,.03,.067,w-.25,h-.25,.015)];
        p.push(disc(variant%2?sun:midnight,-w*.06,h*.09,.085,w*.22,.016,.12),disc(ivory,-w*.06,h*.09,.101,w*.066,.015,.15));
        for(let j=0;j<4;j++)p.push(b(j===1?sun:ivory,0,-h*.19-j*.078,.093,w*(.55-.08*j),.035,.010,.08));
        return p;
      };
      const albumRow=(x,y,z,yaw,seed,count)=>{
        const p=[];
        for(let i=0;i<count;i++)for(const g of sleeve(.91,1.0,seed+i))p.push(M.moved(g,(i-(count-1)/2)*1.12,0,0));
        put(p,x,y,z,yaw);
      };
      albumRow(13.45,10.63,-25.28,0,1,3);
      albumRow(19.05,10.15,-25.28,0,3,2);
      // The west wall carries acoustic felt and an asymmetrical analog level indicator above the path.
      {
        const p=[b(oak,0,0,0,4.35,1.64,.075),b(midnight,0,0,.053,4.19,1.47,.04)];
        for(let i=0;i<29;i++){
          const x=(i-14)*.138,h=.20+.97*Math.abs(Math.sin(i*.48)*Math.cos(i*.22+.25));
          p.push(b(i%5===0?sun:(i%3?petrol:lilac),x,0,.084,.085,h,.034,.15));
        }
        put(p,-22.79,10.70,-15.75,Math.PI/2);
      }
      // Across the long gallery, reliefs show abstract sunset/sound contours on framed fabric.
      for(const [x,seed] of [[-5,0],[.15,1],[5.3,2]]){
        const p=[b(oak,0,0,0,3.42,1.83,.07),b(ivory,0,0,.05,3.25,1.64,.025),b(seed===1?navy:midnight,0,0,.067,3.07,1.46,.015)];
        p.push(disc(seed===1?peach:sun,.77,.31,.085,.24,.018,.20));
        for(let i=0;i<29;i++){
          const u=(i-14)*.103,y=.14*Math.sin(i*.54+seed*3)-.19,
            ht=.18+.19*Math.abs(Math.sin(i*.22+seed*1.1));
          p.push(b([petrol,lilac,ivory][(i+seed)%3],u,y,.092,.084,ht,.025,.10));
        }
        put(p,x,10.55+seed*.12,-25.28);
      }
    }

    // Zuzu sleeps curled at the foot of Yellow's bed. A static silhouette with
    // a separate breathing ribcage and sleepy green eyes, not a follower NPC.
    const zuzu=(()=>{
      const M=BL.models,rootCat=createNode({name:"Zuzu",position:{x:-13.84,y:8.755,z:-17.73},scale:{x:.78,y:.78,z:.78},rotation:{x:0,y:-1.35,z:0}});
      addChild(root,rootCat);
      const black="#232131",coal="#39354a",soft="#302d40",rim="#514555";
      const ell=(color,x,y,z,rx,ry,rz,e=.13)=>{
        const profile=[];
        for(let i=0;i<=10;i++){const a=i/10*Math.PI-Math.PI/2;profile.push([Math.cos(a),Math.sin(a)]);}
        const g=M.lathe({profile,segments:18,color,emissive:e});
        for(let i=0;i<g.verts.length;i+=3){g.verts[i]*=rx;g.verts[i+1]*=ry;g.verts[i+2]*=rz;}
        return M.moved(g,x,y,z);
      };
      const group=(parent,parts,smooth=true)=>{
        const g=M.merge(...parts);g.smooth=smooth;
        const n=createNode({geometry:g});addChild(parent,n);return n;
      };
      // The soft ribcage has its pivot at the sheet, so breathing does not
      // raise the cat's paws or make its body drift over the duvet.
      const breath=group(rootCat,[
        ell(black,.11,.265,-.04,.47,.255,.355),
        ell(soft,.28,.230,.135,.355,.225,.30),
        ell(coal,.33,.222,-.035,.25,.195,.275)
      ]);
      const tail=M.tube({path:t=>{
        const a=-.70+t*2.99;
        return {x:.045+.575*Math.cos(a),y:.109+.030*Math.sin(Math.PI*t)+.010*t,z:.025+.43*Math.sin(a)};
      },radius:t=>.106-.050*t,rings:26,segments:9,colorFn:t=>t<.42?soft:black});
      const footParts=[
        ell(black,-.35,.105,.385,.19,.085,.146),
        ell(black,-.17,.102,.41,.19,.083,.15),
        ell(black,.45,.112,.29,.21,.103,.155),
        tail,ell(black,-.33,.115,.348,.075,.072,.076),
        ell(soft,-.422,.235,.213,.25,.218,.242),
        ell(black,-.418,.185,.366,.172,.12,.143),
        ell(soft,-.512,.202,.388,.092,.084,.085),
        ell(soft,-.332,.202,.388,.092,.084,.085)
      ];
      group(rootCat,footParts);
      // A slipped cassette matches the sleeve downstairs. One loop disappears under a paw.
      const tape=(c,x,y,z,w,h,d)=>M.box({color:c,w,h,d,offset:{x,y,z}});
      const cassette=[tape("#ee6684",-1.48,.049,.06,.65,.08,.418),tape("#ffdea2",-1.48,.092,.06,.57,.014,.22)];
      for(const x of [-1.63,-1.33])cassette.push(M.moved(M.lathe({profile:[[.066,0],[.066,.014],[0,.014]],segments:12,color:"#332535"}),x,.098,.06));
      cassette.push(M.tube({path:t=>({x:-1.41+t*1.04+.12*Math.sin(t*11),y:.041+.015*Math.sin(t*8),z:.32+.15*Math.sin(t*13)}),radius:()=>.018,segments:5,rings:38,colorFn:()=>"#482536"}));
      group(rootCat,cassette,false);
      // The ears taper forward. No collar or contrasting coat markings.
      const ears=[];
      for(let side of [-1,1]){
        const x=-.418+side*.145,dx=side*.095;
        const ear=M.prism([[-.103,0],[.103,0],[dx,.26]],.09,black);
        const inner=M.prism([[-.060,.035],[.060,.035],[dx*.7,.19]],.012,"#975568");
        ears.push(M.moved(ear,x,.36,.175),M.moved(inner,x,.36,.225));
      }
      ears.push(M.moved(M.prism([[-.042,.016],[0,-.024],[.042,.016]],.025,"#b6787e"),-.422,.245,.464));
      for(const side of [-1,1])for(const dy of [-.024,.013])
        ears.push(M.beam(-.42+side*.078,.215+dy,.471,-.42+side*.319,.224+dy*2,.51,.0055,"#a89ba4",.19));
      group(rootCat,ears,false);
      // Thin eyelids with narrow jade slits; her eyes only stir for a breath.
      const eyeRoot=createNode({position:{x:-.422,y:.271,z:.402}});addChild(rootCat,eyeRoot);
      const irises=[],pupils=[];
      for(const side of [-1,1]){
        const x=side*.111;
        const lid=M.turnedZ(ell(rim,0,0,0,.066,.028,.020),side*.16);
        const iris=M.turnedZ(ell("#92c77c",0,0,0,.048,.018,.013,.38),side*.16);
        const pupil=ell("#171b16",0,0,0,.010,.018,.009);
        irises.push(M.moved(lid,x,0,0),M.moved(iris,x,.002,.018));
        pupils.push(M.moved(pupil,x,.002,.027));
      }
      group(eyeRoot,[...irises,...pupils]);
      eyeRoot.scale.y=.40;
      // One local, pooled purr; synthesize it after a browser gesture, with
      // spatial roll-off and the standard Pets/environment master controls.
      let context=null,channel=null,output=null,level=0,lastAt=-Infinity;
      const hush=()=>{
        if(output&&level){level=0;output.gain.setTargetAtTime(0,context.currentTime,.056);}
      };
      const visibility=()=>{if(document.hidden)hush();};
      const open=()=>{
        if(context)return true;
        if(typeof AudioContext==="undefined"||!navigator.userActivation?.hasBeenActive)return false;
        context=new AudioContext();
        channel=BL.sound.channel("pets");
        const gate=channel.node(context);
        output=context.createGain();output.gain.value=0;output.connect(gate);
        const grain=context.createGain();grain.gain.value=.42;grain.connect(output);
        const carrier=context.createOscillator();carrier.type="triangle";carrier.frequency.value=56;
        const voice=context.createGain();voice.gain.value=.16;carrier.connect(voice);voice.connect(grain);carrier.start();
        const buffer=context.createBuffer(1,context.sampleRate*2,context.sampleRate),data=buffer.getChannelData(0);
        let seed=0x5a755a75;
        for(let i=0;i<data.length;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;data[i]=(seed>>>0)/2147483648-1;}
        const noise=context.createBufferSource(),filter=context.createBiquadFilter(),low=context.createBiquadFilter();
        noise.buffer=buffer;noise.loop=true;filter.type="highpass";filter.frequency.value=70;low.type="lowpass";low.frequency.value=315;low.Q.value=.75;
        noise.connect(filter);filter.connect(low);low.connect(grain);noise.start();
        const pulse=context.createOscillator(),pulseAmount=context.createGain();
        pulse.type="sine";pulse.frequency.value=26;pulseAmount.gain.value=.34;
        pulse.connect(pulseAmount);pulseAmount.connect(grain.gain);pulse.start();
        if(context.state==="suspended")context.resume().catch(()=>{});
        document.addEventListener("visibilitychange",visibility);
        return true;
      };
      const update=(time,p,muted)=>{
        if(p){
          const wave=Math.sin(time*2.4);
          breath.scale.y=1+.026*wave;breath.scale.x=1+.008*wave;
          const cycle=time%15.7;eyeRoot.scale.y=.36+.64*Math.max(0,1-Math.abs(cycle-10.3)/.65);
        }
        const q=rootCat.position;
        const distance=p?Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z):Infinity;
        const near=!!p&&Math.abs(p.y-q.y)<2.5&&distance<4.2&&!document.hidden;
        if(channel)channel.show(near);
        if(!near||muted||BL.sound.muted){hush();return;}
        if(!open())return;
        if(time-lastAt<.12&&time>=lastAt)return;
        lastAt=time;
        const rolloff=Math.max(0,1-distance/4.2),gain=.23*Math.pow(rolloff,1.35)*(.80+.20*Math.sin(time*3.1));
        if(Math.abs(gain-level)>.0006){level=gain;output.gain.setTargetAtTime(gain,context.currentTime,.07);}
      };
      const dispose=()=>{
        hush();
        if(channel)channel.release();
        if(context){document.removeEventListener("visibilitychange",visibility);context.close().catch(()=>{});}
        context=channel=output=null;
      };
      return {node:rootCat,breath,update,dispose,get purrLevel(){return level;},get audioOpen(){return !!context;}};
    })();

    // Nighttime violet-blue ambience with independent practical pools instead of an auditorium flood.
    // The first ten light the show, ribs, record alcove and both levels on low. Extra spill fades on higher tiers.
    const lights=new Float32Array(BL.glRenderer.POINT_LIGHT_CAPACITY*8);
    lights.set([
       0,  6.2, 1.8, 16, 1.73,1.02,.49,0,
      -5,  4.1,-12.3, 11, 1.85,1.03,.48,0,
       6,  4.7,-13.7, 11, 1.78,.82,.42,0,
      21,  4.2, -4.8, 14, .24,.64,1.70,0,
     -16,  7.8, -5.6, 17, 1.64,.76,.35,0,
     -16, 10.9,-14.5, 9, 1.18,.78,.43,0,
      15, 10.3,-17.3, 10, 1.52,.89,.42,0,
       1,  6.9, 17.8, 13, 1.24,.68,.35,0,
     -16,  3.4,-12.7, 10, 1.75,.92,.42,0,
       0,  9.0,-18.95, 8.2, .75,.055,.10,0,
      -9,  4.3, 22.8, 8, .21,.91,1.15,0,
      -9,  3.8, 5.1, 10, 1.26,.53,.21,0,
       9,  3.8, 6.3, 10, 1.22,.59,.24,0
    ]);
    const lighting={clear:[.048,.043,.105],sky:[.40,.38,.54],ground:[.32,.25,.28],direct:[.84,.79,.96],directStrength:.16,ambientFloor:.25,sun:{x:.65,y:.85,z:.25},shadowCenter:{x:0,y:4.5,z:0},shadowExtent:38,shadowStrength:.30,bloomStrength:.72,fog:[.048,.043,.105],fogNear:70,fogFar:125,lights,lightCount:13};
    // Build the steward and the tally light once, only for a live show.
    let guard=null,tally=null;
    const security=(dt,time,live,toss)=>{
      if(!live){
        if(guard)guard.root.visible=tally.visible=false;
        return;
      }
      if(!guard){
        guard=BL.agent.create({groundAt:()=>.6,managed:true,form:"ape",scale:.94});
        addChild(root,guard.root);
        tally=createNode({position:{x:0,y:7.85,z:-19.42}});
        addChild(root,tally);
        block(tally,C.darkWood,0,0,0,4.94,.85,.14);
        block(tally,"#a21332",0,0,.08,4.83,.74,.08,.74);
        sign(tally,"ON AIR",.1,-.16,.14,.76,"#fff2ce");
        for(const x of [-1.93,1.93])block(tally,"#ffbc65",x,0,.15,.12,.12,.06,1);
      }
      guard.root.visible=tally.visible=true;
      const phase=time*.42,still=motion?.matches;
      const target=still?2.4:4.4*Math.sin(phase);
      // Scoop under the visitor, release at the top of the swing, then
      // ease back into patrol while they fly over the audience.
      const back=toss?Math.min(1,Math.max(0,(toss.t-.32)/.68)):1;
      const blend=back*back*(3-2*back);
      const x=toss?toss.x+(target-toss.x)*blend:target,dx=still?0:1.85*Math.cos(phase)*blend;
      guard.poseManaged(dt,x,.6,-10.65,Math.atan2(dx,1),Math.abs(dx),false,true);
      if(toss&&toss.t<.36){
        const lift=toss.t<.15?toss.t/.15:1-(toss.t-.15)/.21;
        guard.parts.armL.rotation.x=guard.parts.armR.rotation.x=-2.3*lift;
      }
    };
    let neonLevel=1;
    const updateNeon=time=>{
      // Mostly stable; asymmetrical slow current drift and infrequent soft dips, not a periodic strobe.
      const t=Number.isFinite(time)?time:0,phase=((t%23.9)+23.9)%23.9;
      const still=motion?.matches,tide=still?0:t;
      const progress=((tide+43)%94)/94;
      ferry.position.x=wake.position.x=progress*76-38;
      ferry.position.y=seaY+.039*Math.sin(tide*1.25);
      ferry.rotation.z=.018*Math.sin(tide*1.56);
      ferry.rotation.x=.033*Math.sin(tide*1.23);
      wake.scale.x=1+.083*Math.sin(tide*2.1);
      wake.scale.z=1+.09*Math.cos(tide*1.87);
      for(let j=0;j<ripples.length;j++){
        ripples[j].position.x=.25*Math.sin(tide*.82+j*2.8);
        ripples[j].position.z=.10*Math.sin(tide*1.33+j*2.4);
      }
      const ripple=(tide%16)/4.2;
      for(let j=0;j<sparks.length;j++){
        const spark=sparks[j],u=still?.26+j*.022:ripple-j*.011;
        spark.visible=u>0&&u<1;
        if(!spark.visible)continue;
        const lift=Math.sin(u*Math.PI),a=u*13.2+j*2.4;
        spark.position.x=23.2-18.62*u-3.3*lift+.22*lift*Math.sin(a);
        spark.position.y=6.3+3.94*u+3.2*lift+.45*lift*Math.cos(12*u)+.19*lift*Math.cos(a);
        spark.position.z=-8-11.55*u+6.3*lift;
        const size=(.047+.032*Math.cos(16*u+j*3.5))*lift;
        spark.scale.x=spark.scale.z=size;spark.scale.y=size*1.48;
      }
      const drift=.80+.12*Math.sin(t*.47)+.065*Math.sin(t*1.13+1.9);
      let next=still?1:phase>16.9&&phase<17.45?0:drift>.91?2:1;
      if(next!==neonLevel){neonFrames[neonLevel].visible=false;neonFrames[next].visible=true;neonLevel=next;}
      const strength=next===0?.37:next===2?1.03:.75+.11*Math.sin(tide*.51);
      lights[76]=strength;lights[77]=strength*.073;lights[78]=strength*.14;
    };
    const low=s=>s[5]??0, high=s=>s[4]??lowerFloor((s[0]+s[1])/2,(s[2]+s[3])/2)+1.8;
    const roofAt=x=>ceiling-(ceiling-14)*Math.abs(x)/24-.45;
    const ceilingAt=(x,z,feet=0)=>{
      let y=roofAt(x);
      for(const s of solids)if(s[5]!==undefined&&low(s)>feet+.025&&low(s)<y&&contains(s,x,z))y=low(s);
      return y;
    };
    const bodyClear=(x,z,y,height,actor,stepping)=>{
      const r=actor?.bodyRadius||.4;
      if(x<bounds.minX+r||x>bounds.maxX-r||z<bounds.minZ+r||z>bounds.maxZ-r||y+height>roofAt(x)+1e-5)return false;
      for(const s of solids){
        if(!contains(s,x,z,r))continue;
        // Step noses may overlap the circular body before the centre crosses them; actual floor rise still obeys .6.
        if(stepping&&s[6]==="support"&&high(s)<=y+.60001)continue;
        if(y<high(s)-1e-4&&y+height>low(s)+1e-4)return false;
      }
      return true;
    };
    const walkable=(ax,az,bx,bz,feet=lowerFloor(ax,az),height=1.8,actor)=>{
      const n=Math.max(1,Math.ceil(Math.hypot(bx-ax,bz-az)/.125));let y=feet;
      for(let i=0;i<=n;i++){
        const x=ax+(bx-ax)*i/n,z=az+(bz-az)*i/n,next=floor(x,z,y,y,actor);
        if(Math.abs(next-y)>.60001||!bodyClear(x,z,next,height,actor,true))return false;y=next;
      }
      return true;
    };
    const flyable=(ax,az,bx,bz,y,height=1.8,actor)=>{
      const n=Math.max(1,Math.ceil(Math.hypot(bx-ax,bz-az)/.125));
      for(let i=0;i<=n;i++){const x=ax+(bx-ax)*i/n,z=az+(bz-az)*i/n;
        if(y<lowerFloor(x,z)-1e-5||!bodyClear(x,z,y,height,actor,false))return false;}
      return true;
    };
    // Follow the actor's current level, then shorten the eye ray at architectural solids and actual roof slabs.
    const clampCamera=(p,focus,feet,actor)=>{
      if(!focus){p.y=Math.min(p.y,roofAt(p.x));return;}
      const level=feet??focus.y;
      const onFlight=focus.x>=stair.left&&focus.x<=stair.right&&focus.z>=stair.end&&focus.z<=stair.start;
      const eyeOnFlight=p.x>=stair.left-.15&&p.x<=stair.right+.15&&p.z>=stair.end&&p.z<=stair.start;
      const eyefloor=onFlight&&eyeOnFlight?stairTop(p.z):floor(p.x,p.z,level);
      const cap=ceilingAt(p.x,p.z,level)-.28;
      p.y=Math.max(eyefloor+.62,Math.min(p.y,cap));
      if(level>7.45&&!onFlight)p.y=Math.max(p.y,Math.min(cap,level+.58));
      // Only architectural collisions are camera-opaque; preserve a useful view beside chairs and tables.
      const sx=focus.x,sy=focus.y+(actor?.bodyHeight||1.8)*.70,sz=focus.z;
      const dx=p.x-sx,dy=p.y-sy,dz=p.z-sz,n=Math.max(1,Math.ceil(Math.hypot(dx,dy,dz)/.16));
      for(let i=1;i<=n;i++){
        const t=i/n,x=sx+dx*t,y=sy+dy*t,z=sz+dz*t;
        let blocked=false;
        for(const s of solids){
          if(s[5]===undefined&&high(s)<5)continue;
          if(contains(s,sx,sz,.08)&&sy>low(s)-.1&&sy<high(s)+.1)continue;
          if(contains(s,x,z,.13)&&y>low(s)-.14&&y<high(s)+.14){blocked=true;break;}
        }
        if(blocked){const u=Math.max(.08,(i-1)/n);p.x=sx+dx*u;p.y=sy+dy*u;p.z=sz+dz*u;break;}
      }
    };
    const upperNav={stairBottom:{x:-21.25,y:0,z:11.5},stairTop:{x:-21.25,y:upperY,z:-11.0},walkway:[{x:-21.25,y:upperY,z:-20.9},{x:-21.25,y:upperY,z:-23.50},{x:-6,y:upperY,z:-23.50},{x:7,y:upperY,z:-23.50},{x:19.1,y:upperY,z:-23.50}],under:{x:-18.5,y:0,z:-13.0}};
    const reviews={"studio-entry":{position:{x:5.2,y:1.4,z:20.55},yaw:-.80,pitch:.10,dist:3},"studio-mic":{position:{x:16,y:.6,z:-10.7},yaw:0,pitch:.09,dist:4},"studio-reveal":{position:{x:-.45,y:1.4,z:16.4},yaw:-.047,pitch:-.099,dist:6},"studio-records":{position:{x:-18.34,y:0,z:-10.18},yaw:-1.22,pitch:-.158,dist:1.9},"studio-harbour":{position:{x:21.6,y:0,z:-6.8},yaw:-1.28,pitch:-.06,dist:3.5},"studio-balcony":{position:{x:-13.5,y:0,z:9.5},yaw:-.54,pitch:.12,dist:4},"studio-stage":{position:{x:0,y:0,z:-5.2},yaw:0,pitch:-.10,dist:5},"studio-jukebox":{position:{x:-9.2,y:1.4,z:22.35},yaw:Math.PI,pitch:.1,dist:3},"studio-upstairs":{position:{x:-17.35,y:upperY,z:-15.3},yaw:-.95,pitch:.12,dist:2.4},"studio-private-desk":{position:{x:-17.10,y:upperY,z:-13.65},yaw:-2.28,pitch:.12,dist:2.4},"studio-private-bed":{position:{x:-17.45,y:upperY,z:-18.64},yaw:-1.84,pitch:.16,dist:2.3},"studio-gallery":{position:{x:18.8,y:upperY,z:-23.1},yaw:Math.PI,pitch:.08,dist:3},"studio-stairs":{position:{x:-21.25,y:stairTop(4.0),z:4.0},yaw:0,pitch:.1,dist:3}};
    // Keep a full follow view on the upper landing before the rear wall clamps the camera.
    return {id:"dsb-studio",root,exitDoor,seats,privateSeats,privateBed,screen,hostSeat,stageSeats,solids,surfaces,lighting,updateNeon,security,pictureNodes,groundAt:floor,walkable,flyable,ceilingAt,clampCamera,layered:true,upperNav,ceiling,spawnYaw:0,followDistance:5,previewStandby:imageQuad("lastFerry",7,3.5).imageSurface,reviews,
      get reducedMotion(){return motion?.matches;},
      zuzu,dispose:()=>{guard?.dispose();zuzu.dispose();},spawn:{x:0,y:1.4,z:19.5},exit:{x:0,y:1.4,z:24.0},jukeboxAt:{x:-9.2,y:1.4,z:22.35},bounds,
      tomatoContact:(ax,ay,az,p,seat)=>{const steps=Math.max(1,Math.ceil(Math.hypot(p.x-ax,p.y-ay,p.z-az)/.15));
        for(let i=1;i<=steps;i++){const k=i/steps,x=ax+(p.x-ax)*k,y=ay+(p.y-ay)*k,z=az+(p.z-az)*k;const base=lowerFloor(x,z);let hit=x<=bounds.minX||x>=bounds.maxX||z<=bounds.minZ||z>=bounds.maxZ||y>=roofAt(x)||y<=base+.12;
          if(!hit)for(const s of solids){if(seat&&contains(s,seat.x,seat.z)&&seat.floor>=low(s)-.1&&seat.floor<high(s))continue;
            if(contains(s,x,z)&&y>=low(s)&&y<=high(s)){hit=true;break;}}
          if(hit){p.x=x;p.y=Math.max(base+.12,y);p.z=z;return true;}}
        return false;}
    };
  };
  BL.dsbStudio={build};
})();
