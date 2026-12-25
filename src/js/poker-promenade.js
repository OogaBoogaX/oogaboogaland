// Veined marble rails, gilt star windows and post lanterns along the chapel crossing.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, K = BL.pokerMarble, C = BL.pokerCrossing;
  const bay=C.SPAN/2, railY=1.05, gold="#edbc66", bronze="#59402d";
  // The reflection sheets follow the same cuts as the stone.
  const hand={w:.17,h:.11,y:.985}, sill={w:.15,h:.16,y:.12}, postWidth=.19, capWidth=.226;
  // The same lantern sits on the landing caps. Keep the finial at the top of their camera boxes.
  const railLamp = lite => {
    const segments=lite?4:8, p=[];
    const turn=(profile,color,emissive)=>p.push(M.lathe({segments,profile,color,emissive}));
    turn([[.11,0],[.11,.035],[.068,.073],[.068,.105],[.119,.135]],t=>t<.3?K.GOLD:bronze,.32);
    turn([[.119,.135],[.119,.16],[.103,.17]],gold,.55);
    turn([[.103,.17],[.119,.39],[.108,.448]],t=>t<.5?"#ffe5a4":"#ffb955",.97);
    for(let i=0;i<segments;i++){
      const a=i*2*Math.PI/segments, x=Math.cos(a), z=Math.sin(a);
      p.push(M.beam(.103*x,.16,.103*z,.124*x,.45,.124*z,.016,K.GOLD,.42));
    }
    if(!lite)turn([[.121,.375],[.122,.39]],gold,.54);
    turn([[.108,.448],[.147,.448],[.147,.472]],gold,.52);
    turn([[.147,.472],[.066,.53],[.028,.55]],bronze,.29);
    turn([[.028,.55],[.042,.57],[0,.61]],gold,.58);
    return M.merge(...p);
  };
  // A cut amber star in a teal diamond, finished on both faces of the glass.
  const windowStar = lite => {
    const g=M.geometry(), rgb=BL.math.hexToRgb, p=[g], h=.565;
    const amber=rgb("#f39a36"), honey=rgb("#ffe297"), teal=rgb("#277574");
    for(const side of [-1,1]){
      const apex=M.pushVert(g,side*.055,h,0), rim=[];
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4, r=i%2?.38:1;
        rim.push(M.pushVert(g,side*.012,h+.29*r*Math.sin(a),-.36*r*Math.cos(a)));
      }
      for(let i=0;i<8;i++){
        const a=rim[i], b=rim[(i+1)%8];
        M.face(g,side>0?[apex,a,b]:[apex,b,a],i%2?amber:honey,{emissive:.69});
        if(i%2===0){
          const c=rim[(i+2)%8];
          M.face(g,side>0?[a,c,b]:[a,b,c],teal,{emissive:.42});
        }
      }
    }
    // Stretch each continuous ring along the pane, keeping the mitres closed.
    const surround=(segments,r,width,thickness,color)=>{
      const ring=M.turnedZ(M.ring({segments,r,thickness,color,emissive:.44}),Math.PI/2);
      for(let i=2;i<ring.verts.length;i+=3)ring.verts[i]*=width/r;
      p.push(M.moved(ring,0,h,0));
    };
    surround(8,.337,.49,.025,K.WHITE);
    surround(4,.29,.36,.018,gold);
    if(!lite)for(const s of [-1,1]){
      // Tapering gold lances run from the stone surround towards each post.
      for(const side of [-1,1]){
        const tip=M.pushVert(g,.006*side,h,s*1.12), root=M.pushVert(g,.006*side,h,s*.49);
        for(const dy of [-.085,.085]){
          const knee=M.pushVert(g,.018*side,h+dy,s*.72);
          M.face(g,side*s*dy>0?[root,knee,tip]:[tip,knee,root],rgb(dy>0?gold:K.GOLD),{emissive:.48});
        }
      }
    }
    return M.merge(...p);
  };
  const kit = lite => ({star:windowStar(lite),lamp:railLamp(lite)});
  const railParts = (parts,glass,x,y,from,to,kit) => {
    // Two panels per span keep the rails short enough for Canvas to sort by face centre.
    const count=Math.round((from-to)/bay), tint=BL.math.hexToRgb("#92c7ca");
    const stone=(spec,level,z)=>{
      const g=M.merge(K.slab(spec));
      for(const f of g.faces)f.emissive=.36;
      parts.push(M.moved(g,x,y+level,z));
    };
    const trim=(w,h,d,level,z,color)=>parts.push(M.box({w,h,d,color,offset:{x,y:y+level,z},emissive:.42}));
    for(let i=1;i<=count;i++){
      const z=from-i*bay, centre=z+bay/2, seed=41+i%4;
      stone({w:hand.w,h:hand.h,d:bay,seed,veins:3,on:"top",square:true},hand.y,centre);
      stone({w:sill.w,h:sill.h,d:bay,seed:seed+4,veins:4,square:true},sill.y,centre);
      trim(.15,.022,bay,.919,centre,gold);
      trim(.14,.022,bay,.211,centre,gold);
      const ids=[[z,.22],[z+bay,.22],[z+bay,.91],[z,.91]].map(([pz,py])=>M.pushVert(glass,x,y+py,pz));
      M.face(glass,ids,tint);
      M.face(glass,ids.slice().reverse(),tint);
      parts.push(M.moved(M.merge(kit.star),x,y,centre));
      // Each bay owns its last post except at the island, where the parapet carries the lamp.
      if(i===count && to===C.LAND_Z)continue;
      stone({w:postWidth,h:.81,d:postWidth,seed:seed+8,veins:8,on:"sides",square:true},.575,z);
      trim(.214,.17,.214,.085,z,K.SHADE);
      trim(.21,.032,.21,.186,z,gold);
      trim(.214,.035,.214,.96,z,K.GOLD);
      trim(capWidth,.074,capWidth,railY-.037,z,K.WHITE);
      // The lookout benches face the middle post at seated eye height.
      if(i%2===0 && Math.abs(z-C.LOOKOUT.z)>.01)parts.push(M.moved(M.merge(kit.lamp),x,y+railY,z));
    }
  };
  // On High the handrails share one horizontal capture. Each inward-facing plane
  // gets a separate view, since a reflection at deck height would slide as the eye moves.
  const polish = (parent,runs) => {
    const S=BL.scene, root=S.createNode({visible:false}), sides=[], black=[0,0,0];
    S.addChild(parent,root);
    const sheet=(x,y,z,pitch,yaw)=>{
      const geometry=M.geometry();
      geometry.reflector=geometry.restGloss=geometry.trimReflectionInstances=true;
      geometry.gloss=BL.pokerFloor.GLOSS;
      geometry.castShadow=false;
      const node=S.createNode({geometry,position:{x,y,z},rotation:{x:pitch,y:yaw,z:0},sightHidden:true});
      S.addChild(root,node);
      return node;
    };
    const rect=(node,x,y,w,h,depth)=>{
      const g=node.geometry;
      M.face(g,[M.pushVert(g,x-w,y-h,depth),M.pushVert(g,x+w,y-h,depth),
        M.pushVert(g,x+w,y+h,depth),M.pushVert(g,x-w,y+h,depth)],black);
    };
    // Clear the veins, which rise 4 mm over the slab.
    const lift=.005, height=hand.y+hand.h/2, cap=capWidth/2, half=bay/2-cap;
    const top=sheet(0,C.DECK_Y+height+lift,0,-Math.PI/2,0);
    for(const {x,z,endX,endZ,nx,nz} of runs){
      const d=nx*x+nz*z+postWidth/2+lift;
      let wall=sides.find(s=>s.nx===nx && s.nz===nz && s.d===d);
      if(!wall){
        const node=sheet(nx*d,C.DECK_Y,nz*d,0,Math.atan2(nx,nz));
        wall={node,nx,nz,d};
        sides.push(wall);
      }
      const count=Math.round(Math.hypot(endX-x,endZ-z)/bay), dx=(endX-x)/count, dz=(endZ-z)/count;
      for(let i=1;i<=count;i++){
        const px=x+i*dx, pz=z+i*dz, cx=px-dx/2, cz=pz-dz/2;
        // Local XY on the horizontal sheet is (x,-z). On a wall X runs along
        // its tangent. Stop at the posts so the additive sheets never overlap.
        const u=nz*cx-nx*cz;
        rect(top,cx,-cz,nx?hand.w/2:half,nx?half:hand.w/2,0);
        rect(wall.node,u,hand.y,half,hand.h/2,(hand.w-postWidth)/2);
        rect(wall.node,u,sill.y,half,sill.h/2,(sill.w-postWidth)/2);
        if(i===count && endZ===C.LAND_Z)continue;
        rect(top,px,-pz,cap,cap,railY-height);
        // Only the exposed shaft between the gold collars.
        rect(wall.node,nz*px-nx*pz,.572,postWidth/2,.37,0);
      }
    }
    // The caps and recessed sills sit a few millimetres off their common plane.
    // Keep the capture crop flat so the renderer clips just four corners per sheet.
    for(const node of root.children){
      const {min,max}=S.boundsOf(node.geometry);
      node.mirrorCaptureGeometry={verts:[min[0],min[1],0,max[0],max[1],0]};
    }
    const update=(camera,fog)=>{
      const p=camera.position,t=camera.target, x=-p.z,z=p.x;
      const lateral=Math.abs(x-C.X)-C.HALF;
      const deck=Math.max(z-C.HEAD_Z,C.LAND_Z-z,lateral);
      const lookout=Math.max(Math.abs(z-C.LOOKOUT.z)-C.LOOKOUT.half,lateral-C.LOOKOUT.reach);
      const away=Math.max(Math.min(deck,lookout),Math.abs(p.y-C.DECK_Y));
      const strength=(1-fog)*BL.math.clamp((8-away)/4,0,1);
      root.visible=strength>.01;
      if(!root.visible)return;
      const gloss=BL.pokerFloor.GLOSS*strength;
      top.geometry.gloss=gloss;
      const dx=p.z-t.z, dz=t.x-p.x, length=Math.hypot(dx,t.y-p.y,dz);
      for(let i=0;i<sides.length;i++){
        const s=sides[i], distance=x*s.nx+z*s.nz-s.d;
        const facing=-(dx*s.nx+dz*s.nz)/length;
        const weight=BL.math.clamp((6-distance)/2,0,1)*BL.math.clamp(facing*4,0,1);
        s.node.visible=distance>0 && weight>.01;
        if(s.node.visible)s.node.geometry.gloss=gloss*weight;
      }
    };
    return {root,update};
  };
  BL.pokerPromenade=Object.freeze({railLamp,kit,railParts,polish});
})();
