// Shared default Ooga meshes and poses. Load after LifeHash, Body Frame V2 and ooga-sculpt.js.
// The game owns the pose, weapon slots, grip, rifle and sling.
(function(scope){
  "use strict";
  const models=[],poses=new WeakMap(),elbows=new WeakMap();
  // Rigid turns from the club grip into the stock, handguard and pistol grip.
  const stockTurn=[0,Math.SQRT1_2,0,Math.SQRT1_2],guardTurn=[-.5,-.5,-.5,.5],pistolTurn=[-.5,.5,-.5,.5];
  function template(slim,detail){
    const m=scope.BL.oogaSculpt(slim,detail,false,false), byName=Object.fromEntries(m.parts.map(p=>[p.name,p]));
    const posed=scope.BL.oogaSculpt(slim,detail,true,true);
    byName.closed=posed.parts.find(p=>p.name==="head");
    byName.club=posed.parts.find(p=>p.name==="club");
    const sourceSide=slim?1:-1;
    byName.hold=posed.parts.find(p=>p.name===byName.club.parent);
    byName.loose=posed.parts.find(p=>p.name.startsWith("fingers")&&p!==byName.hold);
    const colors={};
    for(const [key,c] of Object.entries(m.palette))colors[key]=c.match(/../g).map(x=>parseInt(x,16));
    // Keep the same colour draws as the old default. Never recolour an
    // existing template in place when another owner or outfit is built.
    const original={...colors};
    function palette(traits){
      if(!traits.stoneIdentity){Object.assign(colors,original);return;}
      const skin=scope.BL.math.hexToRgb(traits.skin),hair=scope.BL.math.hexToRgb(traits.hair);
      const tint=(rgb,r,g,b)=>rgb.map((c,i)=>Math.min(255,Math.round(c*[r,g,b][i])));
      Object.assign(colors,{skin,hair,beard:hair,hide:scope.BL.math.hexToRgb(traits.fur),
        sheen:hair.map(c=>Math.min(255,c+24)),warm:tint(skin,1.04,.96,.97),
        crease:tint(skin,.65,.47,.51),lip:tint(skin,.74,.54,.62),
        areola:tint(skin,.83,.69,.76),bodyHair:tint(skin,.61,.51,.54)});
    }
    // A change of stature or colour can reuse all of the triangle indices.
    const topology=new Map();
    function mesh(key,unit,map,mirror=false){
      const p=byName[key],verts=[];
      const pivot=key==="hold"?byName.club.pivot:p.pivot;
      for(const pos of p.v){
        const local=pos.map((v,i)=>v-pivot[i]);
        const [x,y,z]=map?map(...local):local;
        verts.push(unit*x,unit*y,unit*z);
      }
      const id=mirror?key+"-mirror":key;
      let indices=topology.get(id);
      if(!indices){
        indices=p.faces.map(([a,b,c])=>mirror?[a,c,b]:[a,b,c]);
        topology.set(id,indices);
      }
      return {verts,faces:p.faces.map((f,i)=>({i:indices[i],color:colors[f[3]],emissive:0})),lines:[]};
    }
    // Faces and torsos share a mesh with hair, eyes, hide and metal.
    // Supply the sculpt's normals only on skin. The renderer keeps its
    // ordinary face normals where the supplied vector is zero.
    function skinMesh(key,unit){
      const g=mesh(key,unit),p=byName[key];
      const normals=g.normals=new Float32Array(g.verts.length);
      for(const [a,b,c,mat] of p.faces){
        // Studio culls back faces. Give the mane, beard, highlights and
        // inked brows/lashes a matching inside on both head expressions.
        if(mat==="hair"||mat==="beard"||mat==="sheen"||mat==="ink"){
          g.faces.push({i:[a,c,b],color:colors[mat],emissive:0});
          continue;
        }
        if(mat!=="skin"&&mat!=="warm"&&mat!=="areola"&&mat!=="crease")continue;
        normals.set(p.n[a],3*a);normals.set(p.n[b],3*b);normals.set(p.n[c],3*c);
      }
      return key==="torso"?g:rigid(g);
    }
    // Project both the club and curled fingers into the SAME handle frame.
    // In OBL the wrist turns the thumb toward the tip, along local +/-X.
    const grip=(x,y,z)=>byName.club.gripAxes.map(([i,j,k])=>x*i+y*j+z*k);
    function hand(side,unit){
      const hold=mesh("hold",unit,(x,y,z)=>{
        const [across,up,front]=grip(x,y,z);
        return [side*up,-front,-sourceSide*across];
      },side!==sourceSide);
      // Undo the portrait's wrist splay before the game rolls the hand inward.
      const yaw=-sourceSide*(.42-.15),c=Math.cos(yaw),s=Math.sin(yaw);
      const loose=mesh("loose",unit,(x,y,z)=>[side*(z*c-x*s),y,sourceSide*(x*c+z*s)],side===sourceSide);
      // Keep the same wrist anchor while the index reaches for the trigger.
      const size=m.scale*(slim?1:1.14)*unit;
      hold.heel=[-side*.12*size,.52*m.scale*unit+.60*size,-.16*size];
      const pair={hold,loose};
      if(side<0){
        const t=scope.BL.oogaSculpt.triggerHand(slim,detail),verts=[];
        for(const [a,b,d] of t.v)verts.push(a*size,-d*size,-b*size);
        pair.trigger={verts,lines:[],heel:hold.heel,roll:t.roll,reach:t.reach/16,drop:t.pitch*m.scale*(slim?1:1.14)/16,
          faces:t.faces.map(([a,b,c])=>({i:[a,c,b],color:colors.skin,emissive:0}))};
      }
      for(const g of Object.values(pair)){
        g.characterPart=g.smooth=true;
        poses.set(rigid(g),pair);
      }
      return side<0?hold:loose;
    }
    return {m,mesh,skinMesh,grip,hand,byName,palette};
  }
  function shape(traits){
    // The two close-up examples keep their original sampling. The cast
    // reuses a lighter surface of the same sculpt across every scene.
    const slim=!!traits.slim,cast=!!traits.stoneIdentity,index=+slim+(cast?2:0);
    return models[index]??(models[index]=template(slim,cast?.46:.8));
  }
  function club(k){
    const {mesh,grip}=shape(k.traits);
    return {default:mesh("club",k.u,grip),rest:{x:.36,z:0}};
  }
  // The V2 lap hinge is for sitting. For walking, keep a continuous piece of
  // hide all the way around the waist. Its trim and spots use the same weights.
  const wraps=new WeakMap();
  const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  // Work in hip space. The deep point floats below the knee rather than
  // extending the thigh's swing in a straight line to the tip.
  function skirtWeights(w,x,y,z,scale){
    // Measure below the hip in proportion to leg length. Both ties sit
    // at the same height above the hip, so the pinning band stays fixed.
    const depth=-y/scale,d=Math.max(0,.19+depth);
    const reach=scale*Math.min(3.14,Math.max(0,.72+depth))*smooth((1.17-y)/1.24);
    const face=smooth(Math.abs(z)/(1.95*scale)),middle=1-smooth(Math.abs(x)/(1.53*scale));
    const loose=smooth((d-.52)/2.6),fold=loose*(.085+.64*middle);
    w.push(smooth(.5+x/(2.76*scale)),face,reach,loose,Math.sign(z),z*fold,x*loose*.042,
      scale*middle*loose*Math.max(0,d-2.75),middle);
  }
  function shapeSkirt(out,rest,w,u,r,l,lagR,lagL,tuck,curled=false){
    const sr=Math.sin(r),sl=Math.sin(l);
    const trailR=Math.sin(lagR)-sr,trailL=Math.sin(lagL)-sl;
    for(let i=0,j=0;j<w.length;i+=3,j+=9){
      const left=w[j],face=w[j+1],reach=w[j+2],loose=w[j+3],side=w[j+4];
      // Pull the side seam along with its thigh. The far face is free to
      // trail back a little, with the leading thigh supporting the hide.
      const a=sr+loose*.31*trailR,b=sl+loose*.31*trailL;
      const ar=a*(side*a>0?.78:.22),bl=b*(side*b>0?.78:.22);
      const seam=.69*(a+(b-a)*left),edge=(ar+(bl-ar)*left)*(1-.25*w[j+8]);
      // Both thighs turn forward together in a side curl. Let the front
      // rest over both knees while the lining follows the lower fold.
      const sweep=curled?(a+(b-a)*left)*(.8+.19*side*face):seam+(edge-seam)*face;
      out[i]=rest[i]-u*tuck*w[j+6];
      out[i+1]=rest[i+1]+u*(reach*.48*sweep*sweep+tuck*.57*w[j+7]);
      out[i+2]=rest[i+2]+u*(reach*sweep-tuck*w[j+5]);
    }
  }
  // Prints sit on the outer face. The hide and leather underneath stay
  // opaque from both directions, including the seated and moving pieces.
  const lined=mat=>mat==="hide"||mat==="leather"||mat==="rim";
  function wrapPattern(torso,cut,u,pivot,m){
    const verts=[],faces=[],weights=[],indices=new Map();
    function vertex(j,inside){
      // Separate indices keep the lining's normals from cancelling the outside.
      const id=inside?~j:j;
      if(indices.has(id))return indices.get(id);
      const index=verts.length/3,v=torso.verts;
      const x=v[j*3],y=v[j*3+1],z=v[j*3+2];
      verts.push(x-pivot.x,y-pivot.y,z-pivot.z);
      skirtWeights(weights,x/u,y/u,z/u,m.hip/7);
      indices.set(id,index);
      return index;
    }
    for(let i=cut.skirt;i<cut.belt;i++){
      const f=torso.faces[i];
      faces.push({...f,i:f.i.map(j=>vertex(j,false))});
      if(i<cut.faces.length&&lined(cut.faces[i][3]))faces.push({...f,i:f.i.map(j=>vertex(j,true)).reverse()});
    }
    // Two unreferenced corners enclose the full stride for the cached bounds.
    verts.push(-5*u,-5*u-pivot.y,-6*u-pivot.z,5*u,2*u-pivot.y,6*u-pivot.z);
    return {faces,slim:m.female,u,rest:Float32Array.from(verts),weights:Float32Array.from(weights)};
  }
  // Weld the shared ring in one indexed skin so the lighting averages
  // across the joint. Keep the forearm node as the hand's moving parent.
  function fitElbow(arm,fore){
    const pattern=elbows.get(fore.geometry);
    if(!pattern)return;
    const upper=arm.geometry,base=upper.verts.length/3;
    const {end,cols}=pattern.seam,first=end-cols;
    const index=i=>i>=first&&i<end?i-first:base+i;
    const faces=upper.faces.concat(fore.geometry.faces.map(f=>({...f,i:f.i.map(index)})));
    const geo={...upper,faces,verts:upper.verts.concat(pattern.rest),dynamic:true,revision:0};
    arm.geometry=geo;
    fore.geometry=null;
    const weights=new Float32Array(base);
    for(let i=0;i<base;i++)weights[i]=smooth((upper.verts[i*3+1]/pattern.unit+2.95)/4.25);
    fore.studyElbow={pattern,geo,base:base*3,upper:upper.verts,weights,turn:new Float32Array(4),seated:false,
      x:NaN,z:NaN,dx:0,dy:0,dz:0};
    flexElbow(fore);
  }
  // Keep the deltoid seated on the collar as the rifle turns the arm.
  // Move only the upper skin in the arm's local frame, fading to zero
  // before the shared elbow ring. The shoulder pivot and aim stay fixed.
  function seatShoulder(arm,fore,side){
    const joint=fore.studyElbow,v=joint.geo.verts,rest=joint.upper;
    if(!side){
      if(!joint.seated)return;
      for(let i=0;i<joint.base;i++)v[i]=rest[i];
      joint.seated=false;
      joint.geo.revision++;
      return;
    }
    const q=arm.quaternion,last=joint.turn,u=joint.pattern.unit;
    if(joint.seated&&last[0]===q[0]&&last[1]===q[1]&&last[2]===q[2]&&last[3]===q[3])return;
    joint.seated=true;
    last.set(q);
    const lift=smooth(2*(q[0]*q[0]+q[2]*q[2]));
    foreTurn[0]=-q[0];foreTurn[1]=-q[1];foreTurn[2]=-q[2];foreTurn[3]=q[3];
    scope.BL.math.quat.rotateVec(offset,foreTurn,-side*u*(.41+.33*lift),-u*.055,0);
    const x=offset[0],y=offset[1],z=offset[2];
    scope.BL.math.quat.rotateVec(offset,foreTurn,0,1,0);
    const ux=offset[0],uy=offset[1],uz=offset[2];
    for(let i=0;i<joint.base;i+=3){
      const w=joint.weights[i/3];
      // Ease the upper and lower bulges together as the arm approaches horizontal.
      const squeeze=.16*lift*(ux*rest[i]+uy*rest[i+1]+uz*rest[i+2]);
      v[i]=rest[i]+w*(x-ux*squeeze);
      v[i+1]=rest[i+1]+w*(y-uy*squeeze);
      v[i+2]=rest[i+2]+w*(z-uz*squeeze);
    }
    joint.geo.revision++;
  }
  function flexElbow(fore,hand){
    const joint=fore.studyElbow,x=fore.rotation.x,z=fore.rotation.z;
    const geo=joint.geo,v=geo.verts,p=joint.pattern;
    const heel=hand?.quaternion&&hand.geometry?.heel,rest=heel?p.straight:p.rest;
    let dx=0,dy=0,dz=0;
    if(heel){
      scope.BL.math.quat.rotateVec(offset,hand.quaternion,heel[0],heel[1],heel[2]);
      dx=hand.position.x+offset[0];
      dy=hand.position.y+offset[1];
      dz=hand.position.z+offset[2];
    }
    if(joint.x===x&&joint.z===z&&dx===joint.dx&&dy===joint.dy&&dz===joint.dz)return;
    joint.x=x;joint.z=z;joint.dx=dx;joint.dy=dy;joint.dz=dz;
    // Rotate each cross section perpendicular to the elbow-to-palm axis.
    // Only the distance between rings changes, never their thickness.
    const len=heel?Math.hypot(dx,dy,dz):1;
    const ax=-dx/len,az=-dz/len,k=1/(1-dy/len);
    for(let i=0;i<p.rings.length;i++){
      const ring=p.rings[i],a=x*ring.weight,b=z*ring.weight;
      const cx=Math.cos(a),sx=Math.sin(a),cz=Math.cos(b),sz=Math.sin(b);
      for(let j=ring.first;j<ring.end;j+=3){
        let u=rest[j],h=rest[j+1],d=rest[j+2];
        if(heel){
          const t=ring.weight,along=t*h/p.wrist,tilt=t*(ax*u+az*d);
          u+=dx*along-ax*tilt*k;
          d+=dz*along-az*tilt*k;
          h+=dy*along-h*t-tilt;
        }
        const y=u*sz+h*cz,at=joint.base+j;
        v[at]=fore.position.x+u*cz-h*sz;
        v[at+1]=fore.position.y+y*cx-d*sx;
        v[at+2]=fore.position.z+y*sx+d*cx;
      }
    }
    geo.revision++;
  }
  // Called only when the studio installs a body. Clones share the pattern but
  // each keeps its own vertex buffer and the last motion of each thigh.
  function fitSkirt(p){
    const pattern=wraps.get(p.torso.skins?.moving);
    if(!pattern)return;
    fitElbow(p.armR,p.forearmR);fitElbow(p.armL,p.forearmL);
    if(p.loin.studyWrap?.pattern===pattern)return;
    const geo={verts:pattern.rest.slice(),faces:pattern.faces,lines:[],characterPart:true,
      dynamic:true,smooth:true,revision:0};
    p.loin.studyWrap={pattern,geo,right:0,left:0,tuck:0,resting:restRig(pattern.slim)};
  }
  // Wardrobe swaps keep the live nodes. Reset private meshes before fitting
  // the new joints. A painted outfit uses the original knees and hem, so
  // park the V2 children until the sculpted body is worn again.
  function refit(p,target){
    for(const key of ["armR","armL","forearmR","forearmL","fingersR","fingersL","legR","legL","torso"]){
      p[key].geometry=target[key].geometry;
      p[key].skins=target[key].skins;
    }
    p.forearmR.studyElbow=p.forearmL.studyElbow=p.loin.studyWrap=null;
    for(const key of ["loin","fringeL","fringeR","fringeBack"]){
      p[key].visible=false;
      if(target[key]){
        p[key].geometry=target[key].geometry;
        p[key].skins=target[key].skins;
      }
    }
    for(const s of ["R","L"]){
      const key="shin"+s,leg=p["leg"+s],shin=p[key]||leg.parkedShin;
      scope.BL.bodyFrameV2.setStrideLift(leg,0);
      shin.visible=false;
      for(const node of p["knee"+s])node.visible=false;
      if(!target[key]){
        leg.parkedShin=shin;
        p[key]=null;
      }else{
        p[key]=shin;
        shin.skins=target[key].skins;
        for(const node of p["knee"+s])node.skins=target["knee"+s][0].skins;
        for(const part of ["foot"+s,"toes"+s])p[part].geometry=target[part].geometry;
      }
    }
    if(target.shinR)fitSkirt(p);
  }
  function drape(cave,dt){
    const p=cave.parts,cloth=p.loin.studyWrap;
    if(!cloth)return;
    const travel=cave.bedTravel;
    const lying=(travel.mode==="rest"||travel.mode==="lie"||cave.camp.seat?.lying);
    const curled=lying&&p.shinR.visible&&cloth.resting.pose!==null;
    const walking=p.shinR.visible&&!lying;
    if(!walking&&!lying&&p.torso.geometry!==p.torso.skins.rest&&p.torso.geometry!==cloth.pattern.upper){
      cloth.left=cloth.right=cloth.tuck=0;
      return;
    }
    const r=walking||curled?-p.legR.rotation.x:0,l=walking||curled?-p.legL.rotation.x:0;
    // Contact pushes the fabric immediately. Let the loose hem settle a little
    // later as the thigh retreats, including the last step before stopping.
    const follow=lying?1:1-Math.exp(-17*dt);
    const tuck=lying?(travel.mode==="lie"?smooth(travel.phase):1):0;
    const settled=cloth.tuck===1&&tuck===1&&cloth.left===l&&cloth.right===r;
    cloth.right+=(r-cloth.right)*follow;
    cloth.left+=(l-cloth.left)*follow;
    cloth.tuck=tuck;
    if(!walking&&!curled&&Math.abs(cloth.left)+Math.abs(cloth.right)<.003)cloth.left=cloth.right=0;
    if(!walking&&!lying&&cloth.left===0&&cloth.right===0){
      p.torso.geometry=p.torso.skins.rest;
      p.loin.visible=false;
      return;
    }
    const geo=cloth.geo,out=geo.verts,rest=cloth.pattern.rest,w=cloth.pattern.weights;
    p.torso.geometry=cloth.pattern.upper;
    p.loin.visible=true;
    p.loin.geometry=geo;
    p.loin.rotation.x=0;
    if(settled)return;
    shapeSkirt(out,rest,w,cloth.pattern.u,r,l,cloth.right,cloth.left,tuck,curled);
    geo.revision++;
  }
  // Fit the pillow to the head, allowing hair to overlap the bedding.
  // Fit the four poses once, in the same local units as the shoulder sockets.
  function sideLeg(slim,side,low){
    // Hip flexion, inward turn, lean, knee bend and ankle pitch.
    return low?[.32,0,-side*.043,.69,-.12]:
      [.51,side*(slim?.36:.38),side*(slim?.104:.114),.99,-.18];
  }
  function restRig(slim){
    const q=scope.BL.math.quat,tilt=q.create(),half=Math.PI/2;
    const rig={pose:null,from:new Float64Array(30),state:new Float64Array(30),offset:new Float64Array(3)};
    for(const pose of ["back","left","right","stomach"]){
      const side=pose==="left"?1:pose==="right"?-1:0,prone=pose==="stomach";
      const rot=q.create(),v=new Float64Array(30);
      q.fromEuler(rot,side?0:prone?half:-half,side?side*half:prone?Math.PI:0,-side*half);
      const pitch=side?.062:prone?.018:.058;
      q.fromEuler(tilt,pitch,0,0);
      q.multiply(rot,tilt,rot);
      // Face down, support the brow and cheeks so the nose sinks into the pillow.
      const h=side?(slim?3.29:3.82):prone?(slim?2.99:3.18):(slim?1.93:2.32);
      const radius=prone?(slim?1.88:2.18):side?(slim?2.73:3.06):(slim?2.55:2.86);
      const contact=h+11.7*Math.sin(pitch)-1.44-radius;
      v[0]=h;v[1]=side*contact;v[2]=side?0:prone?contact:-contact;
      v[3]=prone?0:side?-.09*side:.1;
      v[11]=prone&&!slim?.34:0;
      for(const s of [-1,1]){
        const i=s<0?4:12,low=s===side;
        // Shoulder X/Z, pitch, splay, elbow bend, forearm sweep and palm twist.
        const x=slim?4.02:5.02;
        if(side){
          // Draw the top knee forward a little farther, then fold its
          // calf back to meet the lower one. Mirror when rolling over.
          v.set(sideLeg(slim,side,low),s<0?20:25);
          // Bring the lower shoulder forward on the sheet. Let the upper
          // elbow drop toward the ribs and the wrist rest across the waist.
          if(low)v.set([s*(slim?2.8:3.28),1.96,-1.37,-s*.018,-.89,s*.08,-s*1.53],i);
          else v.set([s*x,slim?.43:.58,-.74,-s*(slim?.14:.17),slim?.11:.07,-s*1.08,-s*1.35],i);
        }else if(prone){
          // Mirror the wrist roll and account for the relaxed hand's .15 radian splay.
          v.set([s*x,.61,-.31,s*.39,.12,-s*.34,-s*(Math.PI-.15)],i);
        }else{
          v.set([s*x,-.17,.14,s*.23,-.13,-s*.17,Math.PI],i);
        }
      }
      rig[pose]={rot,v};
    }
    return rig;
  }
  function restArm(arm,fore,hand,v,i,u){
    arm.quaternion=null;
    arm.position.x=v[i]*u;arm.position.z=v[i+1]*u;
    arm.rotation.x=v[i+2];arm.rotation.y=0;arm.rotation.z=v[i+3];
    fore.rotation.x=v[i+4];fore.rotation.z=v[i+5];
    scope.BL.math.quat.fromEuler(hand.quaternion,0,v[i+6],0);
  }
  function restLeg(leg,knee,shin,foot,toes,v,i){
    const bend=v[i+3],bent=bend>1e-6;
    leg.rotation.x=-v[i];leg.rotation.y=v[i+1];leg.rotation.z=v[i+2];
    leg.geometry=bent?leg.skins.thigh:leg.skins.stand;
    shin.visible=bent;
    shin.geometry=shin.skins.calf;
    shin.rotation.x=bend;
    foot.rotation.x=v[i+4];
    // Leave the upper toes just above the lower foot as the knees settle.
    foot.rotation.y=-1.18*v[i+1];
    toes.rotation.x=0;
    // Close the V2 knee with the same three chords as the walking rig.
    const half=bend/(2*knee.length),h=Math.sin(half),d=Math.cos(half);
    for(let j=0;j<knee.length;j++){
      const strip=knee[j];
      strip.visible=bent;
      if(!bent)continue;
      strip.geometry=strip.skins.band;
      strip.rotation.x=(2*j+1)*half;
      strip.scale.y=h;strip.scale.z=d;
    }
  }
  function restPose(cave){
    const p=cave.parts,cloth=p.loin.studyWrap;
    if(!cloth)return;
    const t=cave.bedTravel,rig=cloth.resting,u=cloth.pattern.u,q=scope.BL.math.quat;
    if(t.mode!=="rest"&&t.mode!=="lie"){
      if(rig.pose){
        rig.pose=null;
        p.legR.rotation.y=p.legL.rotation.y=0;
        p.footR.rotation.y=p.footL.rotation.y=0;
        p.armL.position.z=p.armR.position.z=0;
        p.forearmL.rotation.z=p.forearmR.rotation.z=0;
      }
      const seat=cave.camp.seat;
      if(seat?.lying&&!seat.exit&&!seat.fall){
        const k=seat.entry?smooth(seat.entry.time/.9):1;
        p.armL.rotation.z=.12*k;p.armR.rotation.z=-.12*k;
        p.armL.rotation.x=p.armR.rotation.x=.11*k;
        p.forearmL.rotation.x=p.forearmR.rotation.x=-.14;
        q.fromEuler(p.fingersR.quaternion,0,Math.PI,0);
        q.fromEuler(p.fingersL.quaternion,0,Math.PI,0);
        flexElbow(p.forearmR);flexElbow(p.forearmL);
      }
      return;
    }
    // Outdoor bedrolls and remote presentations have no fitted pillow.
    const bed=cave.bedroll;
    if(!bed?.sleep||bed.outdoor)return;
    const target=rig[t.pose],v=rig.state,root=cave.root;
    const k=smooth(t.mode==="lie"?t.phase:t.roll);
    if(rig.pose!==t.pose){
      if(rig.pose)rig.from.set(v);
      else{
        rig.from.fill(0);
        rig.from[2]=cave.sleepParts.headZ/u;
        rig.from[4]=cave.sleepParts.armRX/u;rig.from[12]=cave.sleepParts.armLX/u;
        rig.from[8]=rig.from[16]=-.28;
      }
      rig.pose=t.pose;
    }
    for(let i=0;i<v.length;i++)v[i]=rig.from[i]+(target.v[i]-rig.from[i])*k;
    // Keep the native approach and roll timing. At rest hair may sink into
    // the sheet without the standard full-hair bounds lifting the shoulders.
    const pos=root.position;
    q.copy(cave.sleepRotation,cave.sleepFromRotation);
    const yaw=bed.node.rotation.y;
    q.fromEuler(foreTurn,0,yaw,0);
    q.multiply(foreTurn,foreTurn,target.rot);
    q.slerpTo(cave.sleepRotation,foreTurn,k);
    root.quaternion=cave.sleepRotation;
    const y=bed.y+bed.sleep.surface+target.v[0]*u;
    pos.y=t.fromY+(y-t.fromY)*k+(t.mode==="rest"?.085:.12)*Math.sin(Math.PI*k);
    const along=bed.sleep.pillowZ+cave.sleepParts.headY+3.05*u;
    pos.x=t.fromX+(bed.x+Math.sin(yaw)*along-t.fromX)*k;
    pos.z=t.fromZ+(bed.z+Math.cos(yaw)*along-t.fromZ)*k;
    const head=p.head;
    head.position.x=v[1]*u;head.position.y=cave.sleepParts.headY+v[11]*u;head.position.z=v[2]*u;
    head.rotation.y=v[3];
    restArm(p.armR,p.forearmR,p.fingersR,v,4,u);
    restArm(p.armL,p.forearmL,p.fingersL,v,12,u);
    flexElbow(p.forearmR);flexElbow(p.forearmL);
    restLeg(p.legR,p.kneeR,p.shinR,p.footR,p.toesR,v,20);
    restLeg(p.legL,p.kneeL,p.shinL,p.footL,p.toesL,v,25);
    q.rotateVec(rig.offset,cave.sleepRotation,head.position.x,head.position.y+3.5*u,head.position.z);
    cave.sleepHead.x=pos.x+rig.offset[0];cave.sleepHead.y=pos.y+rig.offset[1];cave.sleepHead.z=pos.z+rig.offset[2];
  }
  // At the pad floor the orbit loses its vertical reach. Keep the eye
  // outside the feet until there is room to look up from underneath.
  function clearFeet(cave,pilot,camera){
    if(!cave.parts.loin?.studyWrap||pilot.view!=="orbit"||pilot.closeMix>0)return;
    const p=camera.position,root=cave.root.position,h=cave.traits.height;
    if(p.y>=root.y||cave.camp.seat||cave.bedTravel.mode)return;
    const gap=root.y-cave.baseY-p.y-camera.near;
    const radius=1.35*h*(1-smooth(gap/(.38*h)));
    const dx=p.x-root.x,dz=p.z-root.z;
    if(dx*dx+dz*dz>=radius*radius)return;
    p.x=root.x+Math.sin(pilot.orbit.yaw)*radius;
    p.z=root.z+Math.cos(pilot.orbit.yaw)*radius;
  }
  const foreTurn=new Float32Array(4),offset=new Float64Array(3);
  // Leave OBL's rifle, shoulders and bent elbows where poseEquipment put them.
  // Express the centre of each wooden section in the forearm's own frame.
  function wrapRifle(cave,arm,fore,hand,turn,y,z){
    const q=scope.BL.math.quat,gun=cave.parts.gun,size=cave.traits.height*gun.scale.x;
    q.rotateVec(offset,gun.quaternion,0,y*size,z*size);
    const x=gun.position.x+offset[0]-arm.position.x;
    y=gun.position.y+offset[1]-arm.position.y;
    z=gun.position.z+offset[2]-arm.position.z;
    const a=arm.quaternion;
    q.rotateVec(offset,a,0,fore.position.y*cave.armScale,fore.position.z*cave.armScale);
    q.fromEuler(foreTurn,fore.rotation.x,0,0);
    q.multiply(foreTurn,a,foreTurn);
    foreTurn[0]*=-1;foreTurn[1]*=-1;foreTurn[2]*=-1;
    q.multiply(hand.quaternion,foreTurn,gun.quaternion);
    q.rotateVec(offset,foreTurn,x-offset[0],y-offset[1],z-offset[2]);
    hand.position.x=offset[0]/cave.armScale;
    hand.position.y=offset[1]/cave.armScale;
    hand.position.z=offset[2]/cave.armScale;
    // Roll around the handle until the palm faces back toward the elbow.
    // In grip coordinates X runs across the knuckles and +Y is the heel.
    q.multiply(hand.quaternion,hand.quaternion,turn);
    const h=hand.quaternion;
    foreTurn[0]=-h[0];foreTurn[1]=-h[1];foreTurn[2]=-h[2];foreTurn[3]=h[3];
    q.rotateVec(offset,foreTurn,-hand.position.x,-hand.position.y,-hand.position.z);
    // In combat keep the index aligned to the guard through recoil.
    q.fromEuler(foreTurn,turn===pistolTurn?hand.geometry.roll:Math.atan2(offset[2],offset[1]),0,0);
    q.multiply(h,h,foreTurn);
  }
  function releaseRifle(hand,length){
    hand.position.x=hand.position.z=0;
    hand.position.y=-length;
  }
  const slingTilt=new Float32Array(4);
  function seatGear(cave){
    const {club,gun}=cave.parts,jet=cave.jet,h=cave.traits.height;
    const packed=jet?.node?.parent===cave.root&&jet.side;
    const slung=club.visible&&club.parent===cave.root;
    if(!packed){
      if(!slung)return;
      // The head is thicker than the grip. Tip the handle in toward
      // the waist around the middle of the sling, preserving its roll.
      const tilt=cave.template.traits.slim?-.20:-.12,dy=club.position.y-.28*h;
      club.position.z=-cave.back-.034*h+dy*Math.sin(tilt);
      club.position.y+=dy*(Math.cos(tilt)-1);
      if(club.quaternion){
        const q=scope.BL.math.quat;
        q.fromEuler(slingTilt,tilt,0,0);
        q.multiply(club.quaternion,slingTilt,club.quaternion);
      }else club.rotation.x=tilt;
      return;
    }
    // Fit the receiver or club head against the side of the tank.
    const z=-cave.back-.45*jet.depth;
    if(cave.weapon.carry==="back"&&gun.visible){
      gun.position.x=jet.side+.046*h;
      gun.position.z=z;
    }
    if(slung&&cave.clubLeanPacked){
      const profile=cave.clubSlingProfile,middle=(profile[2]+profile[profile.length-3])/2;
      club.position.x=jet.side+.056*h+Math.sin(club.rotation.z)*middle;
      club.position.z=z;
    }
  }
  function poseGrip(cave){
    const p=cave.parts,r=poses.get(p.fingersR.geometry);
    if(!r||!p.loin?.studyWrap)return;
    const l=poses.get(p.fingersL.geometry),w=cave.weapon,gun=w.carry==="hands";
    seatGear(cave);
    const rifle=gun&&p.armR.quaternion&&p.gun.quaternion&&w.equipped&&p.gun.visible&&!cave.gunSkin&&p.gunBody.visible&&!w.reloading&&!w.reloadHandoff&&
      !w.swapTime&&!w.bashTime&&!cave.health.stunned&&!cave.grabbedBy;
    const carry=rifle&&p.armL.quaternion&&!w.aiming&&!w.recoil&&!w.burstRemaining;
    p.fingersR.geometry=rifle&&!carry?r.trigger:gun||p.club.visible&&p.club.parent===p.armR?r.hold:r.loose;
    p.fingersL.geometry=carry||p.snack.visible||p.club.visible&&p.club.parent===p.armL?l.hold:l.loose;
    if(carry){
      // Give the wider knuckles room beside the receiver.
      const slim=cave.template.traits.slim;
      wrapRifle(cave,p.armR,p.forearmR,p.fingersR,stockTurn,-.023,slim?-.315:-.342);
      wrapRifle(cave,p.armL,p.forearmL,p.fingersL,guardTurn,.004,slim?.242:.256);
    }else{
      if(rifle){
        // Centre the finger between the receiver and guard. The sights
        // resize the gun, so keep the same reach from the trigger face.
        const scale=p.gun.scale.x;
        wrapRifle(cave,p.armR,p.forearmR,p.fingersR,pistolTurn,-.0945-r.trigger.drop/scale,-.106-r.trigger.reach/scale);
      }else releaseRifle(p.fingersR,cave.elbow.length);
      releaseRifle(p.fingersL,cave.elbow.length);
    }
    seatShoulder(p.armR,p.forearmR,rifle?-1:0);
    seatShoulder(p.armL,p.forearmL,carry?1:0);
    flexElbow(p.forearmR,p.fingersR);flexElbow(p.forearmL,p.fingersL);
  }
  // Only finished, rigid skins may be packed. Elbows and hems have
  // clone-owned vertex buffers that stay editable during the animation.
  function rigid(g){
    if(scope.BL.compactGeometry?.enabled)scope.BL.compactGeometry.pack(g,{immutable:true,renderOnly:true});
    return g;
  }
  function pendant(k,identity,seat){
    const g=scope.BL.oogaSculpt.stone(identity,!!k.traits.slim,seat);
    for(let i=0;i<g.verts.length;i++)g.verts[i]*=k.u;
    return rigid(g);
  }
  // The stride builder splits triangles into separate corners. Restore
  // shared vertices within each rigid piece after its final fit, so the
  // renderer can average adjacent face normals without joining joints.
  function smoothPiece(g){
    const v=g.verts,indices=new Map(),verts=[];
    for(const face of g.faces){
      const ids=face.i;
      for(let i=0;i<ids.length;i++){
        const j=3*ids[i],x=v[j],y=v[j+1],z=v[j+2],key=x+","+y+","+z;
        let index=indices.get(key);
        if(index===undefined){
          index=verts.length/3;
          indices.set(key,index);
          verts.push(x,y,z);
        }
        ids[i]=index;
      }
    }
    g.verts=verts;
    g.smooth=true;
  }
  function model(k,wear,identity){
    const slim=!!k.traits.slim,{m,mesh,skinMesh,hand,byName,palette}=shape(k.traits);
    palette(k.traits);
    const u=k.u,scale=m.scale;
    // Saved block garments and shaped bodies were fitted on the wardrobe's
    // original trunk. Keep that fit, including the arms, gloves and footwear.
    if(k.traits.wardrobe?.paint||k.traits.bodyShape){
      const body=wear(),BL=scope.BL,profile=BL.heroBody.trunk(slim,k.traits.bodyShape);
      const y=slim?6.08:5.24,base=profile.front(y)+.12,slope=(profile.front(y+.82)-profile.front(y-.82))/1.64;
      const cord=BL.models.tube({rings:32,segments:6,radius:()=>.078*u,colorFn:()=>"#763e24",
        path:t=>{
          const a=2*t-1,h=y+.87+Math.abs(a)*(8.25-y);
          return {x:a*(slim?1.91:2.41)*u,y:h*u,z:(profile.front(h)+.12)*u};
        }});
      body.torso=BL.models.merge(body.torso,cord);
      BL.scene.addChild(k.parts.torso,BL.scene.createNode({geometry:pendant(k,identity,{base,slope}),fittedStone:true}));
      if(!k.traits.wardrobe?.head){
        body.portrait=body.headOpen=skinMesh("head",u);
        body.headClosed=skinMesh("closed",u);
      }
      return body;
    }
    const stock=scope.BL.heroBody.build(k,{skin:k.traits.skin,slim});
    // Match the game's hand target (10 down, 2.4 forward) in unscaled arm space.
    const reach=Math.hypot(10,2.4), ratio=Math.hypot(9.18,1.31)/reach;
    const armScale=scale*ratio,ey=-4.38/ratio,ez=-.39/ratio;
    const length=Math.hypot(10+ey,2.4-ez),rest=Math.atan2(2.4-ez,10+ey);
    const angle=Math.atan2(1.7,4.8),c=Math.cos(angle),s=Math.sin(angle);
    const elbow={...stock.elbow,y:ey*u,z:ez*u,length:length*u,rest,relaxed:angle,deltoid:.78*u/ratio};
    function upper(side){
      const g=mesh(side<0?"armR":"armL",u/armScale,(x,y,z)=>[x+side*1.16*y/4.38,y,z]);
      g.smooth=true;
      return g;
    }
    function fore(side){
      const name=side<0?"forearmR":"forearmL",seam=byName[name].elbow,rings=[];
      const centres=[];
      let index=0;
      const g=mesh(name,u/armScale,(x,y,z)=>{
        const along=y*c-z*s,foreX=x+side*.21*along/Math.hypot(4.8,1.7);
        const foreY=along*(length*ratio-.64)/Math.hypot(4.8,1.7),foreZ=y*s+z*c;
        const i=index++,t=seam.weights[i],w=1-t;
        const last=rings.at(-1);
        if(last&&last.weight===t)last.end+=3;
        else rings.push({weight:t,first:3*i,end:3*i+3});
        if(!w)return [foreX,foreY,foreZ];
        // Blend the two rig alignments in a common rest frame. The upper
        // edge uses exactly the same shear and scale as the upper arm.
        const h=w*y+t*(foreY*c+foreZ*s),d=w*z+t*(foreZ*c-foreY*s);
        const ct=Math.cos(t*angle),st=Math.sin(t*angle);
        return [w*(x+side*1.16*y/4.38)+t*foreX,h*ct-d*st,h*st+d*ct];
      });
      g.smooth=true;
      // Remove the relaxed wrist curve for a grip. Use the same centre
      // line for the surface and its hairs, blending out around the elbow.
      for(let i=0;i<seam.end&&seam.weights[i]===1;i+=seam.cols){
        const row=[0,0,0];
        for(let j=0;j<3*seam.cols;j++)row[j%3]+=g.verts[i*3+j]/seam.cols;
        centres.push(row);
      }
      const straight=g.verts.slice(),wrist=centres[0][1];
      for(let i=0;i<straight.length;i+=3){
        const y=straight[i+1],w=smooth((y-centres.at(-1)[1])/(.34*wrist));
        if(!w)continue;
        let j=1;
        while(centres[j][1]<y)j++;
        const a=centres[j-1],b=centres[j],t=Math.max(0,(y-a[1])/(b[1]-a[1]));
        straight[i]-=w*(a[0]+t*(b[0]-a[0]));
        straight[i+2]-=w*(a[2]+t*(b[2]-a[2]));
      }
      elbows.set(g,{rest:g.verts,straight,rings,seam,wrist,unit:u/ratio});
      return g;
    }
    // Keep the rifle's reach measurements in the same units as the custom hands.
    const size=slim?scale/.74:1;
    // The V2 builder adds a unit to a seven-unit leg and splits it at ring 3.4.
    // Fit that input profile to the study's hip height and original knee ring.
    const strideUnit=m.hip*u/8;
    function leg(key){
      const g=mesh(key,u,(x,y,z)=>{
        const d=-y*7.9/m.hip;
        const depth=d<=3.72?d*3.4/3.72:3.4+(d-3.72)*3.6/(7.9-3.72);
        return [x,-depth*m.hip/8,z*(z>0?.91:1)];
      });
      // The seated and ground poses inherit this flag from the standing mesh.
      g.smooth=true;
      g.foot=byName[key].foot;
      g.toes=byName[key].toes;
      return g;
    }
    const headOpen=k.traits.wardrobe?.head?null:skinMesh("head",u);
    const torso=skinMesh("torso",u);
    // Keep the translucent stone out of both opaque torso skins.
    const scene=scope.BL.scene;
    scene.addChild(k.parts.torso,scene.createNode({geometry:pendant(k,identity,m.seat),fittedStone:true}));
    // Preserve the V2 seated lap. The walking torso omits the entire wrap.
    const panel=[],fixed=[],cut=byName.torso,source={...torso},upperFaces=[];
    torso.faces.forEach((face,i)=>{
      const skirt=i>=cut.skirt&&i<cut.belt;
      const target=skirt&&face.i.every(j=>torso.verts[3*j+2]>1.25*u)?panel:fixed;
      target.push(face);
      if(!skirt)upperFaces.push(face);
      if(i<cut.faces.length&&lined(cut.faces[i][3])){
        const inside={...face,i:face.i.slice().reverse()};
        target.push(inside);
        if(!skirt)upperFaces.push(inside);
      }
    });
    torso.faces=fixed.concat(panel);
    torso.fringe=torso.belt=0;
    torso.flap=fixed.length;
    torso.buckle=torso.faces.length;
    const body={...stock,torso,headOpen,headClosed:headOpen&&skinMesh("closed",u),portrait:headOpen,
      arm:upper(-1),armL:upper(1),forearm:fore(-1),forearmL:fore(1),
      handR:hand(-1,u/armScale),handL:hand(1,u/armScale),
      fist:{palm:stock.fist.palm*size,span:stock.fist.span*size,tip:stock.fist.tip.map(v=>v*size)},
      leg:leg("legR"),legL:leg("legL"),legX:m.legX*u,armX:m.armX*u,
      armDrop:(8.36-m.shoulder+m.hip)*u,armScale,elbow,
      // Seat the flat mount just inside the curved back at the shoulder blades.
      back:(slim?2.17:2.35)*u};
    // Build once at this character's scale. Crew drives the shared walk/run cycle.
    scope.BL.bodyFrameV2.stride({parts:k.parts,u:strideUnit},body);
    const p=k.parts,skins=p.torso.skins;
    // The study has no separate fringe. Only the lap panel leaves this
    // torso for seated poses, so retain the original indexed fixed faces.
    skins.seated=skins.moving={...source,faces:fixed};
    for(const side of ["R","L"]){
      smoothPiece(p["leg"+side].skins.thigh);
      smoothPiece(p["shin"+side].skins.calf);
      smoothPiece(p["foot"+side].geometry);
      smoothPiece(p["toes"+side].geometry);
      p["knee"+side][0].skins.band.smooth=true;
    }
    const pattern=wrapPattern(source,cut,u,k.parts.loin.position,m);
    pattern.upper={...source,faces:upperFaces,characterPart:true};
    wraps.set(k.parts.torso.skins.moving,pattern);
    rigid(torso);rigid(skins.moving);rigid(pattern.upper);
    return body;
  }
  const dress={model:(k,wear)=>model(k,wear,k.traits.stoneIdentity),club};
  scope.BL.oogaRig={model,club,dress,fitSkirt,refit,restPose,drape,poseGrip,clearFeet};
})(window);
