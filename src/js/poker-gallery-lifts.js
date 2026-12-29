// East lifts and the two public jetpack shafts. Coordinates are in hall metres.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene;
  const upper=-14.4,lower=-27.6,top=-1.8,slab=upper-.6,levels=[.04,upper,lower];
  const names=["Casino","Upper Gallery","Aquarium Lounge"];
  const hall=23.8,edge=30.4,pitch=7.5,carEdge=edge+2*pitch,rear=-40,back=-46.6,soffit=-.36;
  // Six columns of terrace checks on either side. Only the west
  // shaft runs the full five rows to the north rail.
  const inner=25,front=-7*Math.sqrt(10),tile=(front-rear)/5,tileY=-.112,far=inner+6*tile;
  const landing=(walk,rows)=>({walk,rows,wellX:inner+walk*tile,wellBack:rear+(5-rows)*tile});
  const westBank=landing(3,5),eastBank=landing(4,3);
  const bank=x=>x<0?westBank:eastBank;
  const shells=Object.freeze([
    Object.freeze({x0:-12-far,x1:-12-hall,z0:rear,z1:front}),
    Object.freeze({x0:hall,x1:far,z0:rear,z1:front}),
    Object.freeze({x0:edge,x1:far,z0:back,z1:rear})
  ]);
  const local=x=>x<0?-12-x:x;
  // Roof landings include the approach between the walkway and the
  // first car. A drop into the open well continues to its actual floor.
  const onLanding=(x,z)=>z>=rear && z<=front && local(x)>=24.85 && local(x)<=far;
  const inBank=(x,z)=>z<=front && z>=(x<0?rear:back) && local(x)>=edge && local(x)<=far;
  const inWell=(x,z)=>z>=bank(x).wellBack && z<=front && local(x)>=bank(x).wellX && local(x)<=far;
  const atCar=(cars,x)=>cars[x<edge+pitch?0:1];
  const inCar=(c,x,z)=>z<rear && z>=carZ-2.92 && Math.abs(x-c.x)<3.32;
  const stop=y=>Math.abs(y-.04)<.48?0:Math.abs(y-upper)<.48?1:Math.abs(y-lower)<.48?2:-1;
  // Both galleries overlap the doors by a body radius so a diagonal step has support.
  const heightAt=(x,z,y,cars)=>{
    if(z<back || z>front)return -Infinity;
    const i=stop(y),q=local(x);
    if(q>far)return -Infinity;
    if(inWell(x,z))return lower;
    if(i<0)return -Infinity;
    if(z<rear){
      if(!cars || x<edge)return -Infinity;
      const c=atCar(cars,x);
      return c.at===i && c.at===c.to && inCar(c,x,z)?levels[i]:-Infinity;
    }
    if(i===0)return onLanding(x,z)?levels[0]:-Infinity;
    return q>=hall?levels[i]:-Infinity;
  };
  // In the well the bottom is the only ground. On the open side the
  // nearest deck below the feet catches a flyer as they steer out.
  const deckAt=y=>y>=levels[0]-1e-6?levels[0]:y>=upper-1e-6?upper:lower;
  const supported=(x,z,y,cars)=>heightAt(x,z,y,cars)!==-Infinity ||
    y<0 && BL.pokerBasement.floorAt(x,z,y)!==-Infinity || y>-.28 &&
    (z>front || z<rear) && BL.pokerTerrace.promenadeClear(x,z,x,z,0);
  const clear=(ax,az,bx,bz,y,r,cars,feet=y,h=0)=>{
    const {wellX,wellBack}=bank(ax),steps=Math.ceil(Math.hypot(bx-ax,bz-az)/.16)||1;
    for(let i=1;i<=steps;i++){
      const x=ax+(bx-ax)*i/steps,z=az+(bz-az)*i/steps,q=local(x);
      if(q>wellX-r && z>wellBack-r && z<front+r){
        if(q>far-r || x<0 && (z<wellBack+r || z>front-r))return false;
        if(y<0 && z>front-r && z>=az)return false;
        // The east well opens onto both the lift lobby and the loggia.
        // Let a falling body move farther into the opening at any height.
        const inset=Math.min(q-wellX,z-wellBack,front-z);
        if(inset>=r || inset>=0 && inset>=Math.min(local(ax)-wellX,az-wellBack,front-az))continue;
        const deck=deckAt(feet);
        if(feet<deck-.01 || deck<0 && feet+h>(deck===upper?top:slab))return false;
      }
      if(z<rear+r && q>=edge && q<=far){
        if(!cars || x<0)return false;
        const c=atCar(cars,x),dx=Math.abs(x-c.x);
        if(c.at!==c.to || stop(y)!==c.at || dx>3.31-r || z<carZ-2.92+r ||
          z>rear-.65-r && feet+h>y+4.8)return false;
      }
      if(!supported(x-r,z,y,cars) || !supported(x+r,z,y,cars) ||
        !supported(x,z-r,y,cars) || !supported(x,z+r,y,cars))return false;
    }
    return true;
  };
  const ceilingAt=(x,z,y)=>{
    if(inWell(x,z))return Infinity;
    if(inBank(x,z)){
      const floor=deckAt(y);
      if(z<rear)return floor+5.9;
      return floor===lower?slab:floor===upper?top:Infinity;
    }
    return Infinity;
  };

  const centre=i=>edge+pitch*(i+.5),carZ=rear-3.25;
  const brass="#b78b4e",gilt="#e4c594",enamel="#1b3030",lamp="#ffe5ae",aqua="#87eadc";
  const bronze="#905834",ink="#211c1a";
  const mesh=(parts,glass=false)=>{
    const g=BL.pokerMarble.staticMesh(M.merge(...parts));g.castShadow=false;
    // Panels and door trim are already grouped by fixture.
    g.visibilityOrdered=true;
    if(glass){g.glassOpacity=.13;g.glassGrazing=.27;}
    return g;
  };
  const box=(x,y,z,w,h,d,color,e=.42)=>M.box({w,h,d,color,emissive:e,offset:{x,y,z}});
  const beam=M.beam;
  // The terrace cornice sits above a double-height car. Keep the
  // same marble columns, opal lanterns and inset signs as the loggia.
  const cornice=M.cached(()=>{
    const parts=[box(0,5.46,0,15,.98,.66,ink),box(0,4.93,0,15,.13,.77,gilt),
      box(0,5.96,0,15,.12,.78,brass),box(0,6.08,0,15.24,.14,.96,BL.pokerMarble.WHITE),
      box(0,5.07,.34,14.95,.046,.06,lamp,1)];
    for(const x of [-7.32,0,7.32]){
      parts.push(M.moved(M.merge(BL.pokerMarble.column({h:4.9,r:.33})),x,0,0),
        BL.pokerTerrace.terraceLamp(x,6.15,0));
    }
    for(const k of [-1,1])for(const dy of [-.16,0,.16])
      parts.push(box(k*5.43,5.5+dy,.34,dy?2.36:3,.045,.05,gilt,.8));
    return mesh(parts);
  });
  // Preserve the ice-blue controls against the submerged stone.
  const iceTrim=source=>{
    const g=M.merge(source),line=BL.math.hexToRgb("#a2e8fc"),edge=BL.math.hexToRgb("#285272"),dark=BL.math.hexToRgb("#091c2f");
    for(const f of g.faces){
      const [r,,b]=f.color;
      if(r>b)f.color=f.emissive>.8?line:r>100?edge:dark;
    }
    g.castShadow=false;
    return g;
  };
  const cabin=lite=>{
    const blue="#284e72",glass="#96d6cc";
    return {deck:BL.pokerGlacier.galleryIce(M.merge(box(0,-.075,0,6.98,.15,6.09,blue),
      box(0,6.045,0,6.98,.21,6.09,blue)),lite),
      walls:mesh([box(0,2.97,-2.99,6.98,5.94,.04,glass),
        ...[-1,1].map(k=>box(k*3.43,2.97,0,.04,5.94,6,glass))],true)};
  };
  // At rest the destination is the current floor. Passing a stop never changes the light.
  const stops=["G","B1","B2"];
  const keycap=(text,lit)=>M.cached(()=>{
    const cell=.088,word=BL.poolModels.carve(text,{joined:true,cell,color:lit?"#0b2940":"#dcf5ff",emissive:lit?.34:1});
    const rim=M.bevelBox({w:1.12,h:.74,d:.12,bevel:.047,color:lit?"#e4ffff":"#7696a6",emissive:lit?1:.53});
    const face=M.bevelBox({w:1.025,h:.645,d:.09,bevel:.035,color:lit?"#7ff4fb":"#102334",emissive:lit?.97:.44,offset:{x:0,y:0,z:.073}});
    return mesh([rim,face,M.moved(word.geometry,cell-word.width/2,2*cell,-.012)]);
  });
  // Both chevrons are part of the same square cap, even at the terminal
  // stops. The call belongs to this landing, not a direction of travel.
  const callCaps=[false,true].map(lit=>M.cached(()=>{
    const cap=[M.bevelBox({w:.354,h:.354,d:.044,bevel:.019,color:lit?"#69f6ff":"#142732",emissive:lit?1:.39})];
    for(const dir of [-1,1])for(const s of [-1,1]){
      cap.push(beam(s*.087,.035*dir,.029,0,.121*dir,.029,.031,lit?"#092337":"#d9ffff",lit?.32:.97));
    }
    return mesh(cap);
  }));
  const keys=stops.map(text=>[keycap(text,false),keycap(text,true)]);
  const plate=M.cached(()=>mesh([M.bevelBox({w:1.39,h:2.69,d:.13,bevel:.06,color:"#638597"}),
    box(0,0,.057,1.29,2.59,.05,"#091d2b")]));
  const band=M.cached(()=>mesh([box(0,1,.06,3.36,.21,.056,enamel),
    box(0,.86,.06,3.36,.04,.06,gilt),box(0,1.14,.06,3.36,.04,.06,gilt),
    box(0,.1,.06,3.36,.13,.06,brass),box(0,4.74,.06,3.36,.13,.06,brass)]));
  const leaf=M.cached(()=>mesh([box(0,2.41,0,3.36,4.8,.04,"#96d6cc"),
    box(0,.24,.025,3.36,.38,.035,enamel)],true));
  const trim=M.cached(()=>mesh([box(0,2.42,0,.073,4.84,.08,brass),
    box(0,1.32,.05,.075,.76,.05,lamp,.95),box(0,1.32,.092,.145,.145,.04,gilt,.9)]));
  // The landing is cut back to the moving doors. Grow the lintel
  // from the same jambs, beyond the call buttons and the car sweep.
  const portals=(lite)=>{
    const g=M.geometry(),n=lite?14:32,blue=BL.math.hexToRgb("#284e72");
    const stitch=(last,row)=>{
      if(!last)return;
      for(let i=1;i<row.length;i++){
        M.face(g,[last[i-1],row[i-1],row[i]],blue);
        M.face(g,[last[i-1],row[i],last[i]],blue);
      }
    };
    // Cut inward-facing walls into the stationary shaft. The folds stop outside
    // the moving deck. On the entrance side leave only the two door openings.
    const wall=(x,z,X,Z,base,lid,relief)=>{
      const dx=X-x,dz=Z-z,length=Math.hypot(dx,dz);
      const cols=lite?5:12,rows=Math.ceil((lid-base)/(lite?2.1:.92));
      let last;
      for(let i=0;i<=cols;i++){
        const u=i/cols,row=[];
        for(let j=0;j<=rows;j++){
          const v=j/rows,wave=Math.sin(i*2.37+j*1.74+x),fold=Math.sin(i*1.36-j*.59+z);
          const d=relief*Math.sin(Math.PI*u)*(.5+.26*fold+.24*wave);
          const h=base+(lid-base)*v+.28*wave*Math.sin(Math.PI*v);
          row.push(M.pushVert(g,x+u*dx-dz*d/length,h,z+u*dz+dx*d/length));
        }
        stitch(last,row);last=row;
      }
    };
    for(let i=0;i<2;i++){
      const left=centre(i)-3.68,right=centre(i)+3.68,north=back+.07,south=rear-.09;
      // Embed all three sides in the pit floor, below the moving deck.
      const pit=lower-.24;
      wall(left,north,right,north,pit,soffit,.2);
      wall(left,south,left,north,pit,soffit,.17);
      wall(right,north,right,south,pit,soffit,.17);
      for(const y of [lower,upper])wall(right,south,left,south,y+4.8,y===upper?soffit:upper,.09);
    }
    for(const y of [lower,upper]){
      // B2's arch ends inside the slab, below the B1 walking surface.
      const lid=y===upper?soffit:slab;
      for(let i=0;i<2;i++){
        const x=centre(i);
        let last;
        for(let j=0;j<=n;j++){
          const t=j/n,a=2*t-1,u=x+a*pitch/2;
          const fold=Math.sin(17*t+y+i),chip=Math.sin(63*t+x)*.5+.5;
          const h=y+4.89+.91*(1-a**4)+.17*chip;
          const row=[[h,-.04],[h,.24+.13*chip],[h+.48,.42+.18*fold],
            [y+7.32+.86*fold,.68+.57*chip],[lid-1.58+.46*chip,1.73+.65*fold],[lid+.15,3.49+1.11*chip],
            [lid+.15,-.04]].map(([v,d])=>M.pushVert(g,u,v,rear+d));
          stitch(last,row);last=row;
        }
      }
      for(let i=0;i<=2;i++){
        const x=edge+i*pitch;
        let last;
        for(let j=0;j<=14;j++){
          const t=j/14,h=y+8.7*t,branch=Math.max(0,h-y-4.22);
          const w=.25+.047*Math.cos(j*2+i)+branch**1.5*.39;
          const row=[];
          for(let k=0;k<=8;k++){
            const a=k*Math.PI/8,d=.77+.19*Math.sin(k*3+j*4+y);
            row.push(M.pushVert(g,x+w*Math.cos(a)*d,h,rear-.18+(.51+branch*.37)*Math.sin(a)*d));
          }
          stitch(last,row);last=row;
        }
      }
    }
    return BL.pokerGlacier.galleryIce(g,lite);
  };
  const build=(root,lite,register)=>{
    const cars=[],parts=[],panes=[],ceilings=[],{deck,walls}=cabin(lite);
    const blue="#284e72";
    const tiles=BL.pokerFloor.tiles(lite);
    const cold=new Map();
    const fitting=(g,below)=>{
      if(!below)return g;
      if(!cold.has(g))cold.set(g,BL.pokerMarble.staticMesh(iceTrim(g)));
      return cold.get(g);
    };
    const digits=keys.map(pair=>pair.map(make=>make())),caps=callCaps.map(make=>make());
    const rims=["#ab9675","#7c9cac"].map(color=>M.bevelBox({w:.435,h:.435,d:.065,color,bevel:.025,emissive:.36}));
    const add=(parent,g,x,y,z)=>{
      const n=S.createNode({geometry:g,position:{x,y,z}});n.glow=1;S.addChild(parent,n);return n;
    };
    const sign=(x,y,z)=>{
      const n=BL.pokerTerrace.entranceSign("AQUARIUM LIFTS");
      if(y<0){
        n.geometry=fitting(n.geometry,true);
        for(const face of n.children)face.geometry=fitting(face.geometry,true);
      }
      n.position.x=x;n.position.y=y;n.position.z=z;
      n.scale.x=n.scale.y=n.scale.z=1.47;S.addChild(root,n);
    };
    const pane=(x,z,w,d,y,h)=>panes.push(box(x,y+h/2,z,w,h,d,"#71b9b3"));
    // Turn the landing into the well with a broken lip. Its shoulders
    // stay below the walking surface and out of the jetpack path.
    const lip=M.geometry(),stone=BL.math.hexToRgb(blue);
    const fracture=(x,z,X,Z,y,base)=>{
      const dx=X-x,dz=Z-z,n=Math.ceil(Math.hypot(dx,dz)*(lite?.7:2));
      let last;
      for(let i=0;i<=n;i++){
        const t=i/n,u=x+t*dx,v=z+t*dz,c=.5+.5*Math.sin(u*4.2+v*3.5+y);
        const row=[[y-.01,.018],[y-.16,.043+.048*c],[base-.17-.29*c,.024],[base+.06,-.68-.42*c]]
          .map(([h,d])=>M.pushVert(lip,u+Math.sign(dz)*d,h,v-Math.sign(dx)*d));
        if(last)for(let j=1;j<row.length;j++){
          M.face(lip,[last[j-1],row[j],last[j]],stone);
          M.face(lip,[last[j-1],row[j-1],row[j]],stone);
        }
        last=row;
      }
    };
    ceilings.push(lip);
    for(const side of [-1,1]){
      const {walk,rows,wellX,wellBack}=bank(side),across=6-walk;
      const at=q=>side<0?-12-q:q,mid=at(edge+pitch),depth=front-rear,cz=(rear+front)/2;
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
      rail(corner,rear,at(side<0?wellX:edge),rear);
      span(corner,rear,corner,-rim.z);
      rail(corner,-rim.z,post,-rim.z,true);
      span(post,-rim.z,wall,-rim.z);
      rail(at(far),rear,at(far),front);
      if(side<0){
        rail(corner,front,at(wellX),front);
      }else rail(at(carEdge),rear,at(far),rear);
      // Keep the promenade side open at every landing.
      const well=at((wellX+far)/2),width=far-wellX,wellZ=(wellBack+front)/2;
      for(const [floor,y] of levels.entries()){
        // Only the outdoor terrace carries the marble checks.
        if(floor<2){
          const base=floor?slab:top;
          fracture(at(wellX),side>0?wellBack:front,at(wellX),side>0?front:wellBack,floor?upper:soffit,base);
          if(side>0)fracture(far,wellBack,wellX,wellBack,floor?upper:soffit,base);
          // Close the underside of the landing right up to the open well.
          const underside=floor?upper-.36:soffit,h=underside-(floor?slab:top);
          ceilings.push(box(at((hall+wellX)/2),underside-h/2,cz,wellX-hall,h,depth,enamel));
          if(wellBack>rear)ceilings.push(box(well,underside-h/2,(rear+wellBack)/2,width,h,wellBack-rear,enamel));
        }
        if(floor){
          const slab=(a,b,z0,z1)=>ceilings.push(box(at((a+b)/2),y-.18,(z0+z1)/2,b-a,.36,z1-z0,enamel));
          slab(hall,floor===2?far:wellX,rear,front);
          if(floor===1 && wellBack>rear)slab(wellX,far,rear,wellBack);
        }
        for(let i=0;i<6;i++)for(let j=0;j<5;j++){
          if(floor!==2 && i>=walk && j<rows)continue;
          const passage=floor && i<walk,w=passage?(wellX-hall)/walk:tile;
          const q=passage?hall+(i+.5)*w:inner+(i+.5)*tile;
          if(!floor){
            const set=(i+j)%2?tiles.field:tiles.border;
            const n=add(root,set[(j*3+i)%set.length],at(q),tileY,front-(j+.5)*tile);
            n.scale.x=n.scale.z=tile/4;
          }
          // Centre the chevrons on the last tile before the opening.
          if(i===walk-1 && j===Math.floor(rows/2))for(let k=-1;k<=1;k++){
            const x=at(q+k*.43);
            for(const end of [-1,1])parts.push(beam(x-side*.15,y+.046,wellZ+end*.59,x+side*.15,y+.046,wellZ,.075,floor?"#a3eaff":lamp,1));
          }
        }
        if(!floor){
          for(const z of [wellBack,front]){
            parts.push(box(well,y,z,width,.1,.15,brass));
            if(side>0)continue;
            parts.push(box(well,y+1.04,z,width,.085,.085,gilt),
              BL.pokerTerrace.terraceLamp(at(wellX),y+1.09,z));
            for(let i=0;i<=2*across;i++)parts.push(box(at(wellX+i*tile/2),y+.54,z,.08,1.08,.08,brass));
            pane(well,z,width,.04,y,1);
          }
          parts.push(box(at(wellX),y+.01,wellZ,.19,.045,front-wellBack-.15,brass));
        }
        if(side>0){
          if(!floor)add(root,cornice(),mid,y,rear);
          sign(mid,y+(floor?6.62:5.5),rear+(floor?1.57:.56));
        }
      }
      if(side<0)continue;
      // Landing controls call one specific car. The panel on its back
      // wall travels with it, within sight from the open doorway.
      pane(mid,back,15,.06,soffit,6.28-soffit);
      for(const q of [edge,edge+pitch,carEdge])pane(at(q),carZ,.06,6.5,soffit,6.28-soffit);
      add(root,portals(lite),0,0,0);
      // Close the extra width of the square landing alongside the last car.
      ceilings.push(box(at((carEdge+far)/2),lower/2,carZ,far-carEdge,-lower,6.5,blue),
        box(mid,lower-.35,carZ,15,.38,6.6,blue));
      for(const y of [lower,upper])ceilings.push(box(mid,y+5.47,rear+.04,15,1.34,.14,blue),
        box(mid,y-.055,rear-.1025,15,.11,.205,blue),
        box(mid,y+6.62,rear+.76,6.21,.84,1.32,blue));
      for(let i=0;i<2;i++){
        const x=at(centre(i)),body=add(root,deck,x,levels[0],carZ),doors=[];
        const panel=[];
        add(body,walls,0,0,0);
        const car={x,body,doors,panel,digits,number:i,calls:[],waiter:0,
          at:0,to:0,open:1,age:0,travel:0,path:{from:0,to:0},start:0,stamp:-1,pending:0,flash:0};
        cars.push(car);
        add(body,plate(),0,1.65,-2.83);
        for(let i=0;i<levels.length;i++){
          const key=add(body,digits[i][i===0?1:0],0,1.65+(1-i)*.83,-2.69);
          panel.push(key);
          register(key,car,-1,i);
        }
        for(const k of [-1,1]){
          const post=x+k*3.61;
          parts.push(box(post,3.15,carZ,.15,6.3,.2,brass),
            box(post,3.15,carZ+.12,.05,6.3,.05,aqua,.89));
        }
        parts.push(box(x,6.3,carZ,7.5,.17,6.5,brass));
        for(const [floor,y] of levels.entries()){
          if(!floor)parts.push(box(x,y+.01,rear,6.8,.04,.39,gilt));
          const post=floor?x-pitch/2:i?mid:mid-7.32;
          // A flat seat in the carved jamb keeps the face clear of facets.
          if(floor)ceilings.push(box(post,y+1.38,rear+.23,.45,.48,.41,blue));
          const button=add(root,rims[floor?1:0],post,y+1.38,rear+(floor?.47:.345));
          const cap=add(button,caps[0],0,0,.048);
          car.calls.push({floor,cap,caps});
          register(button,car,floor,floor);
          const pair=[];
          for(const k of [-1,1]){
            const n=add(root,leaf(),x+k*1.68,y,rear);
            add(n,fitting(band(),floor),0,0,0);
            add(n,fitting(trim(),floor),-k*1.67,0,0);
            pair.push(n);
          }
          doors.push(pair);
        }
      }
    }
    const {wall,windows}=BL.pokerGlacier.galleryWalls(lite);
    root.ice=S.createNode();S.addChild(root,root.ice);add(root.ice,wall,0,0,0);add(root.ice,windows,0,0,0);
    add(root,BL.pokerGlacier.galleryIce(M.merge(...ceilings),lite),0,0,0);
    add(root,mesh(parts),0,0,0);add(root,mesh(panes,true),0,0,0);
    return cars;
  };
  const door=650;
  const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  // Movement is relative to the button press. A room clock correction
  // can adjust the speed a little, never reverse a trip or skip a dock.
  const rideAge=(age,elapsed,target)=>{
    // Spread a missed render over the following frames. A slow device
    // still makes progress even when its rate stays below 20 fps.
    const step=elapsed>150?30:Math.min(elapsed,50),next=age+step,limit=step*.1;
    return next+Math.max(-limit,Math.min(limit,target-next));
  };
  const illuminate=(car,floor)=>{
    for(const call of car.calls){
      const active=call.floor===floor;
      call.cap.geometry=call.caps[active?1:0];
      call.cap.glow=active?1.55:1;
      call.cap.position.z=active?.034:.048;
    }
  };
  const pose=(car,at,to,moving,duration,open)=>{
    car.path.from=levels[at];car.path.to=levels[to];
    car.body.position.y=BL.rollerMotion.travelY(car.path,moving,duration);
    illuminate(car,at!==to && moving<duration?to:-1);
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
  // Older visits may be in the retired passage or on either of its
  // platforms. Resume at the nearest upper landing, facing the hall.
  const restoreLanding=spot=>{
    // Include saves in the former west cars, beyond today's glass rail.
    const q=local(spot.x);
    if((spot.z>=back && spot.z<=rear+.7 && q>=edge && q<=far || inWell(spot.x,spot.z)) &&
      spot.y>=lower-.48 && spot.y<=.52){
      const floor=spot.y<(upper+lower)/2?lower:spot.y<(levels[0]+upper)/2?upper:levels[0];
      const x=centre(spot.x<0 || q<edge+pitch?0:1);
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
  const create=(parent,dialog,pilot,avatar,hud,canvas,audio,lite,input)=>{
    const root=S.createNode();S.addChild(parent,root);
    const buttons=dialog.querySelectorAll("[data-stop]");
    const p=avatar.root.position,targets=[];
    let ride=null,focus=null,selected=null,from=0;
    // Pick only the visible face and recheck on release. A doorway can
    // close or the player can leave between pointer down and pointer up.
    const register=(node,car,floor,to)=>{
      const owner={kind:"galleryLift",car,floor,to,label:floor<0?"Go to "+stops[to]+" · "+names[to]:"Call lift",priority:2,pickRay:ray=>{
        if(!available(owner) || ray.dz>=0)return Infinity;
        const m=node.world,t=(m[14]+(floor<0?.13:.077)-ray.oz)/ray.dz;
        const half=floor<0?.41:.4;
        return Math.abs(ray.ox+t*ray.dx-m[12])<=(floor<0?.56:.46) && Math.abs(ray.oy+t*ray.dy-m[13])<=half?t:Infinity;
      }};
      input.add(node,owner);targets.push(node);
    };
    const cars=build(root,lite,register);
    for(const c of cars)pose(c,0,0,0,1,1);
    const near=()=>pilot.player===avatar && p.z>=back && p.z<=rear+5.5 && p.x>=edge-1.5 && p.x<=far &&
      !avatar.hop && !ride && stop(p.y-avatar.baseY)>=0;
    const available=({car,floor})=>near() && (floor<0?
      inCar(car,p.x,p.z) && car.at===stop(p.y-avatar.baseY):
      p.z>=rear && floor===stop(p.y-avatar.baseY) && Math.abs(p.x-car.x)<6.5);
    const toast=text=>hud.toast(text,"gallery-lift");
    const shared=()=>BL.net.state.room==="live";
    const light=(c,to)=>{
      for(let i=0;i<c.panel.length;i++)c.panel[i].geometry=c.digits[i][i===to?1:0];
    };
    const start=(c,from,to,stamp,age,travel)=>{
      // Every client carries its own occupant. A second Ooga can walk or
      // jump independently, even if someone else pressed the button.
      if(inCar(c,p.x,p.z) && stop(p.y-avatar.baseY-avatar.hop)===from){
        if(dialog.open){dialog.close();close();}
        ride=c;
      }
      c.at=from;c.to=to;c.start=stamp;c.age=age;c.travel=travel;
      c.flash=0;illuminate(c,to);light(c,to);
      if(dialog.open && selected===c)refresh();
    };
    const request=(c,floor,to)=>{
      if(c.at!==c.to){toast("Lift moving to "+names[c.to]);return;}
      if(c.pending)return;
      if(BL.net.state.room==="connecting" && BL.net.state.me){toast("Connecting to lifts");return;}
      const aboard=inCar(c,p.x,p.z);
      if(aboard && (avatar.hop || avatar.hopV>0 || p.z>rear-avatar.bodyRadius-.12)){
        toast("Step fully inside the lift");return;
      }
      if(!aboard)to=floor;
      if(shared() && c.stamp<0){BL.net.galleryOrder();toast("Connecting to lifts");return;}
      if(to===c.at){
        if(!aboard){
          c.flash=.75;illuminate(c,floor);
          toast("Lift here · Walk in and choose a floor");
        }
        return;
      }
      if(!aboard)toast("Lift called to "+names[to]);
      const now=BL.net.serverNow();
      if(shared()){
        // Light the selection immediately. Only the room starts a live car.
        c.flash=0;
        if(!aboard)illuminate(c,floor);
        light(c,to);c.pending=now+4000;
        BL.net.galleryOrder(c.number,to,c.stamp);
      }else{
        c.stamp=-1;
        start(c,c.at,to,now,0,2200+85*Math.abs(levels[to]-levels[c.at]));
      }
    };
    const press=owner=>{
      if(!available(owner) || dialog.open)return;
      request(owner.car,stop(p.y-avatar.baseY),owner.to);
    };
    const use=()=>{
      if(ride || dialog.open)return true;
      if(!near())return false;
      from=stop(p.y-avatar.baseY);
      selected=atCar(cars,p.x);
      if(!inCar(selected,p.x,p.z)){
        // At the shared jamb the button belongs to the car on the right.
        if(Math.abs(p.x-edge-pitch)<.55)selected=cars[1];
        request(selected,from,from);
        return true;
      }
      refresh();
      focus=document.activeElement || canvas;
      pilot.controls.reset();pilot.setMenuOpen(true,false);dialog.showModal();
      return true;
    };
    const refresh=()=>{
      const busy=selected.at!==selected.to;
      for(let i=0;i<levels.length;i++)buttons[i].disabled=busy || i===from;
      dialog.querySelector("p").textContent=busy?"Travelling to "+names[selected.to]:names[from]+" · Choose your destination";
    };
    const close=()=>{
      if(dialog.open || !focus)return;
      pilot.setMenuOpen(false,false);
      (focus?.isConnected && focus!==document.body?focus:canvas).focus({preventScroll:true});
      focus=null;
    };
    const choose=e=>{
      const b=e.target.closest("button");
      if(!b || b.disabled)return;
      dialog.close();close();
      if(b.hasAttribute("data-stop") && near() && from===stop(p.y-avatar.baseY))
        request(selected,from,Number(b.dataset.stop));
    };
    dialog.addEventListener("click",choose);dialog.addEventListener("close",close);
    hud.dismissOutside(dialog,()=>dialog.close());

    const clearRequest=c=>{
      c.pending=0;light(c,c.to);
      if(c.at===c.to && !c.flash)illuminate(c,-1);
    };
    const receive=msg=>{
      if(!msg.trips){
        const c=cars[msg.refused];
        if(c)clearRequest(c);
        toast("Lift unavailable · Please try again");
        return;
      }
      const now=BL.net.serverNow();
      for(let i=0;i<cars.length;i++){
        const c=cars[i],trip=msg.trips[i],stamp=trip?.start ?? 0;
        // Crossing sea level or reconnecting brings another snapshot.
        // Never restart the same ride, or rewind it on a late response.
        if(stamp<c.stamp)continue;
        if(stamp===c.stamp && msg.reply!==i)continue;
        if(stamp===c.stamp){clearRequest(c);continue;}
        c.pending=c.flash=0;
        c.stamp=stamp;
        c.start=stamp;
        c.waiter=trip?.waiter??0;
        const age=now-stamp;
        // A reconnect can miss the whole ride, or even the next departure.
        // If the deck left without us, step out at our own landing.
        const moving=trip && age<trip.travel+2*door;
        if(inCar(c,p.x,p.z)){
          const floor=stop(p.y-avatar.baseY-avatar.hop);
          if(floor>=0 && floor!==(moving?trip.from:trip?.to ?? 0)){
            ride=null;p.x=c.x;p.z=rear+3;
            if(dialog.open){dialog.close();close();}
          }
        }
        if(moving){
          start(c,trip.from,trip.to,stamp,age,trip.travel);
        }else{
          if(ride===c)ride=null;
          c.at=c.to=trip?.to ?? 0;
          pose(c,c.at,c.to,0,1,1);light(c,c.at);
          if(dialog.open && selected===c)refresh();
        }
      }
    };
    const unsubscribe=BL.net.subscribeGallery(receive);
    const service=BL.pokerService;
    let lastHint=0;
    const waiterTrip=(now,live)=>{
      const slot=service.windowAt(now);
      if(!slot || slot===lastHint || BL.net.state.room==="connecting")return;
      if(live){
        if(cars[0].stamp<0 || cars[1].stamp<0)return;
        lastHint=slot;
        BL.net.galleryOrder(undefined,undefined,undefined,true);
        return;
      }
      lastHint=slot;
      let free=0;
      for(let i=0;i<cars.length;i++){
        const c=cars[i];
        if(c.at===c.to && !c.pending && !c.flash && now-c.start>=12000 &&
          !(Math.abs(p.x-c.x)<4.1 && p.z<rear+4.5) && !(dialog.open && selected===c))free|=1<<i;
      }
      const plan=service.choose(slot,free,cars[0].at,cars[1].at);
      if(!plan)return;
      const c=cars[plan.car];
      c.waiter=slot;
      start(c,c.at,plan.to,plan.start,now-plan.start,2200+85*Math.abs(levels[plan.to]-levels[c.at]));
    };
    const waiterCar=at=>cars[1].waiter===at?cars[1]:cars[0].waiter===at?cars[0]:null;
    const update=(dt,now,calm)=>{
      const live=shared();
      waiterTrip(now,live);
      for(let i=0;i<cars.length;i++){
        const c=cars[i];
        if(c.flash>0){
          c.flash=Math.max(0,c.flash-dt);
          if(!c.flash)illuminate(c,-1);
        }
        if(c.pending && now>=c.pending){
          clearRequest(c);
          if(live)BL.net.galleryOrder();
        }
        if(c.at===c.to)continue;
        const prev=c.age,dock=door+c.travel;
        // A shared cabin keeps the room clock even while changing sockets.
        c.age=c.waiter>0 && c.start===c.waiter+service.board?now-c.start:
          c.stamp>0?rideAge(prev,dt*1000,now-c.start):calm?dock+door:prev+dt*1000;
        pose(c,c.at,c.to,c.age-door,c.travel,1-ease(c.age/door)+ease((c.age-dock)/door));
        if(c===ride)p.y=c.body.position.y+avatar.baseY+avatar.hop;
        if(prev<dock && c.age>=dock)audio.cue("arrival",c.x,carZ,levels[c.to]);
        if(c.age>=dock+door){
          c.at=c.to;
          if(dialog.open && selected===c)refresh();
          if(c===ride){ride=null;toast(names[c.at]);}
        }
      }
    };
    const carAt=(x,z)=>{
      if(z>=rear || !inBank(x,z))return null;
      const c=atCar(cars,x);
      return inCar(c,x,z)?c:null;
    };
    const movingCar=(x,z)=>{
      const c=carAt(x,z);
      return c && c.at!==c.to?c:null;
    };
    const roomIn=(c,x,z,r)=>Math.abs(x-c.x)<=3.31-r && z>=carZ-2.92+r && z<=rear-r-.12;
    // Keep remote riders on the moving deck between pose packets.
    const peer=(body,rec)=>{
      const c=movingCar(rec.x,rec.z);
      if(!c)return false;
      body.root.position.y=c.body.position.y+body.baseY;
      return true;
    };
    // A pet standing in a car goes up or down with it. Its follower finds a floor only as it steps.
    const carry=pet=>{
      if(!pet.warm || pet.mode || pet.drive || pet.remote)return;
      const c=carAt(pet.x,pet.z);
      if(!c)return;
      const y=c.at===c.to?levels[c.at]:c.body.position.y,rise=y-pet.feet;
      if(!rise || Math.abs(rise)>(c.at===c.to?.45:3))return;
      pet.feet=y;pet.node.position.y+=rise;
    };
    const dispose=()=>{
      unsubscribe();
      for(const n of targets)input.remove(n);
      dialog.removeEventListener("click",choose);dialog.removeEventListener("close",close);
      if(dialog.open)dialog.close();
      close();
    };
    return {root,near,use,press,update,peer,carry,dispose,waiterCar,
      // The deck of a car under way at (x, z), or -Infinity, and a step that keeps inside it.
      rideFloor:(x,z)=>{const c=movingCar(x,z);return c?c.body.position.y:-Infinity;},
      rideClear:(ax,az,bx,bz,r)=>{const c=movingCar(bx,bz);return !!c && c===movingCar(ax,az) && roomIn(c,bx,bz,r);},
      heightAt:(x,z,y)=>heightAt(x,z,y,cars),
      clear:(ax,az,bx,bz,y,r,feet,h)=>{
        // Never board a provisional G car while the first snapshot is in flight.
        if(bz<rear && bz<az && bx>=edge && shared() && atCar(cars,bx).stamp<0)return false;
        return clear(ax,az,bx,bz,y,r,cars,feet,h);
      },
      get inside(){return p.z<rear && inBank(p.x,p.z);},
      get inShaft(){return inWell(p.x,p.z);},
      // The moving deck carries only height. Walking and jumping use the ordinary crew step.
      get deckY(){return ride.body.position.y;},
      cabinClear:(x,z,r)=>roomIn(ride,x,z,r),
      get moving(){return !!ride;},get open(){return dialog.open;}};
  };
  BL.pokerGalleryLifts=Object.freeze({centre,upper,lower,top,slab,soffit,hall,edge,front,rear,back,inner,iceTrim,tile,tileY,far,shells,wellEdge:eastBank.wellX,onLanding,inBank,inWell,deckAt,heightAt,ceilingAt,
    clear,restoreLanding,rideAge,create});
})();
