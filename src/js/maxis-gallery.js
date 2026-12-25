// The rear lounge and the two decks share one lift. Only the car crosses floors.
// The standing rehearsal adds local guests without joining a room or reserving a chair.
(() => {
  "use strict";
  const BL=window.BL,S=BL.scene,{clamp,lerp}=BL.math;
  const floors=[2.4,7.15,10.4],pads=[11.94,11.79,16.62],cx=-11.47,edge=5.25;
  const level=y=>y===Infinity?0:y>=10.35?2:y>=7.1?1:0;
  const build=(root,floor,bounds,solids,surface)=>{
    const group=S.createNode(),bits=[];
    S.addChild(root,group);
    const b=(color,x,y,z,w,h,d,emissive=0)=>bits.push(BL.models.box({color,offset:{x,y,z},w,h,d,emissive}));
    const mesh=(parent,x,y,z)=>{
      const n=S.createNode({geometry:BL.models.merge(...bits),position:{x,y,z}});
      bits.length=0;S.addChild(parent,n);return n;
    };
    const word=(text,x,y,z,size,color,reverse=true)=>{
      const n=BL.dsbModels.sign(group,text,x,y,z,size,color);
      if(reverse)n.rotation.y=Math.PI;
    };
    const brass="#cf9145",wine="#6c242c",green="#173d33",wood="#412419",gold="#ffbb55";
    for(const d of [-1,1]){
      for(let z=-12;z<18;z+=3.5){
        b("#593726",d*12.76,10.82,z,.18,6.2,.27);b(brass,12.66*d,10.74,z,.03,5.6,.045,.25);
        b("#713336",12.79*d,10.75,z+1.75,.08,4.7,3.05);
      }
      for(const y of [8.36,13.25])b(brass,12.68*d,y,1.5,.25,.1,33,.32);
    }
    for(let j=0;j<58;j++)b(j%2?"#571e24":"#461421",-12+j*.42,11,-14.56,.39,5.45,.25);
    for(const y of [8.71,12.92])b("#8b5b2f",0,y,-14.16,25.6,.09,.2,.32);
    for(let x=-12;x<=12;x+=2){
      b("#643c24",x,12.1,17.71,.15,3.25,.18);b("#aa6833",x,12.15,17.57,.055,2.8,.09,.26);
      for(let i=0;i<5;i++)b(i%2?wine:"#481825",x+.22+i*.39,11.99,17.75,.36,3.1,.2);
    }
    for(let j=0;j<2;j++){
      const y=floors[j+1],z=7.65+5.25*j;
      const end=j?17.75:12.9;
      surface(1.32,(z+end)/2,22.96,end-z,y-.34,.34);
      surface(1.32,z,22.96,.15,y,.62);
      // The lift stays in the left bay. The front opens onto one aisle, the back onto the other.
      b(wood,1.32,y-.17,(z+end)/2,22.96,.34,end-z);
      if(!j)b(wood,-11.47,y-.17,10.55,2.62,.34,5.8);
      else b(wood,-11.47,y-.17,16.675,2.62,.34,2.15);
      if(j)b("#39251d",1.32,y-1.72,z+.13,22.96,3.14,.26);
      b(green,1.32,y-.13,z-.025,22.96,.45,.12);
      b("#94532b",1.32,y-.37,z-.02,23,.1,.18);
      b(brass,1.32,y+.04,z,23,.095,.18,.5);
      b(gold,1.32,y-.31,z-.12,23,.032,.045,.85);
      b("#522d1c",1.32,y+.53,z,23,.09,.12);b(brass,1.32,y+.58,z,23,.025,.14,.55);
      for(let x=-10;x<=12;x+=.4)b("#ae783a",x,y+.285,z,.035,.49,.038,.23);
      for(let x=-10;x<=12;x+=2){
        b(wood,x,y+.295,z,.12,.62,.12);b(gold,x,y+.635,z,.14,.065,.14,.78);
      }
      const wide=end-z,runner=end-1.11,depth=wide-2.09;
      b("#254c3f",1.30,y+.02,z+depth/2,22.87,.04,depth);
      b(wine,1.30,y+.02,runner,22.87,.04,1.87);
      for(const dz of [z+.19,z+depth-.10,runner-.81,runner+.81])b(brass,1.3,y+.05,dz,22.8,.016,.035,.42);
      for(let x=-9.7;x<12.5;x+=.62)for(const dz of [-.69,.69])b("#ba8154",x,y+.05,runner+dz,.086,.02,.086,.32);
      for(let x=-9;x<12;x+=2.5)b("#af794a",x,y-.138,z-.118,.116,.116,.027,.5);
      if(j)for(let x=-9;x<=11;x+=2){
        b("#5c3622",x,8.58,z-.03,1.88,2.68,.07);b("#2d231c",x,8.6,z-.08,1.65,2.36,.06);
        b("#1e3830",x,8.6,z-.122,1.52,2.22,.035);
        b("#b48041",x,9.56,z-.16,.85,.07,.06,.52);
      }
      for(const x of [-8,-4,0,4,8,12]){
        const h=j?13.09:9.84,dep=j?17.42:12.51;
        b("#aa6f39",x,h,dep,.36,.45,.29);b("#ffce76",x,h-.06,dep-.14,.21,.31,.14,.88);
      }
    }
    // Golden borders and lift bay on the unused side of the poster passage.
    b(wood,cx,6.21,13.45,2.62,1.86,.1);
    b(wood,cx,4.775,15.55,2.62,4.75,.1);
    b(wine,cx,2.423,11.3,2.42,.044,4.18);
    for(const x of [-12.5,-10.44])b(brass,x,2.453,11.3,.045,.015,4.18,.35);
    b("#39271c",-11.42,5.34,8.48,2.46,.68,.14);
    word("LIFT",-11.47,5.21,8.39,.39,gold);
    b(wood,-11.42,6.06,8.48,.052,.8,.05);
    // Brass caps finish exactly at the landing. Low step lights leave each opening clear.
    for(const side of [-1,1]){
      b("#392b1c",side*9.12,2.935,edge-.075,.15,1.07,.15);
      b(brass,side*9.12,3.49,edge-.075,.15,.055,.15,.45);
      for(const x of [.92,7.29,8.91])b(gold,side*x,2.421,edge-.09,.095,.035,.12,.78);
      for(let i=0;i<10;i++)b("#b9914f",side*(1.26+i*.63),2.421,edge+.023,.295,.019,.044,.36);
    }
    for(const x of [-10.12,-9.92]){
      b(wood,x,4.83,13.91,.08,1.2,1.09);
    }
    for(const x of [-12.715,-10.225]){
      b(wood,x,7.87,14.5,.13,10.97,2.2);
      b(green,x+(x<cx?.08:-.08),7.87,14.5,.05,10.97,2.14);
    }
    b(wood,cx,8.77,15.55,2.62,3.25,.1);
    b(wood,cx,11.67,13.45,2.62,3.38,.1);
    b(wood,cx,13.31,14.5,2.62,.12,2.2);
    b(wine,cx,7.176,12.01,2.38,.05,2.76);
    b(wine,cx,10.426,16.675,2.38,.05,2.15);
    for(const [y,z,d,t] of [[2.4,13.4,-1,"LIFT UP"],[7.15,13.4,-1,"LIFT"],[10.4,15.6,1,"LIFT DOWN"]]){
      for(const side of [-1,1]){
        b(wood,cx+side*1.18,y+1.21,z,.25,2.42,.17);
        b(brass,cx+side*1.09,y+1.21,z+.11*d,.068,2.42,.04,.34);
      }
      b(wood,cx,y+2.67,z,2.62,.58,.2);
      b("#152f28",cx,y+2.673,z+.117*d,2.46,.45,.05);
      word(t,cx,y+2.57,z+.16*d,.333,gold,d<0);
      b(brass,cx,y+.047,z,2.48,.037,.23,.45);
      for(const side of [-1,1]){
        b("#62432a",cx+side*1.19,y+1.3,z+d*.115,.16,.38,.06);
        b(gold,cx+side*1.19,y+1.3,z+d*.15,.098,.13,.042,.68);
      }
    }
    // Return the rail around the short wing beside the shaft.
    b(green,cx,7.02,7.65,2.63,.45,.13);b(brass,cx,7.69,7.65,2.63,.07,.13,.48);
    for(let x=-12.62;x< -10.16;x+=.4)b(brass,x,7.43,7.65,.035,.51,.035,.17);
    b(wood,-10.16,11.85,13.15,.12,3,.5);
    b(wood,-5.6,5.46,9.29,4.76,1.15,.16);
    word("MAXIS CLUB",-5.6,5.47,9.18,.54,"#eb8455");word("EXIT",-5.6,4.99,9.18,.38,"#ebc380");
    surface(cx,10.55,2.62,5.8,6.81,.34);
    surface(cx,16.675,2.62,2.15,10.06,.34);
    surface(1.32,13.03,22.96,.26,7.11,2.95);
    mesh(group,0,0,0);

    // All six sliding leaves share one mesh. Their origins sit on the jambs.
    b(green,.53,1.22,0,1.06,2.44,.1);
    for(const x of [.12,.94])b(brass,x,1.21,0,.024,2.11,.13,.32);
    for(const y of [.17,2.24])b(brass,.53,y,0,.82,.026,.13,.32);
    b(gold,.53,1.22,0,.22,.22,.14,.52);b(brass,1.027,1.22,0,.04,2.44,.14,.4);
    const leaf=BL.models.merge(...bits),doors=[];bits.length=0;
    for(let i=0;i<3;i++)for(const side of [-1,1]){
      const n=S.createNode({geometry:leaf,position:{x:cx+side*1.06,y:floors[i],z:i===2?15.6:13.4}});
      if(side>0)n.rotation.y=Math.PI;
      S.addChild(group,n);doors.push(n);
    }
    b(wood,0,-.054,0,2.33,.18,2.08);b(wine,0,.041,0,2.27,.016,2.07);
    for(const x of [-1.11,1.11]){
      b(brass,x,.91,0,.06,.06,2,.32);b(gold,x,2.2,0,.04,.04,1.85,.78);
    }
    b(wood,0,2.49,0,2.34,.13,2.065);b("#ffe7ab",0,2.416,0,1.35,.04,1.16,.85);
    const car=mesh(group,cx,floors[1],14.5);
    const door=(i,t)=>{doors[2*i].scale.x=doors[2*i+1].scale.x=1-.995*t;};
    // Feet select the surface. Jumping or walking toward a rail cannot change decks.
    const groundAt=(x,z,y)=>level(y)?floors[level(y)]:floor(x,z);
    const ceilingAt=(x,z,y)=>level(y)===2?13.85:level(y)===1?10.06:
      z>=7.5&&z<=13.5?6.81:z>13.5?10.06:13.85;
    const clear=(x,z,i,r)=>{
      if(x<bounds.minX+r||x>bounds.maxX-r||z<bounds.minZ+r||z>bounds.maxZ-r)return false;
      if(i===1)return z>=7.65+r&&z<=12.7-r;
      if(i===2)return z>=12.9+r&&(x>=-10.1+r||z>=15.65+r);
      for(const s of solids)if(x>s[0]-r&&x<s[1]+r&&z>s[2]-r&&z<s[3]+r)return false;
      return true;
    };
    const walkable=(ax,az,bx,bz,y,height,actor)=>{
      const i=level(y),r=actor?.bodyRadius||.4,steps=Math.max(1,Math.ceil(Math.hypot(bx-ax,bz-az)/.2));
      for(let n=0;n<=steps;n++){
        const x=lerp(ax,bx,n/steps),z=lerp(az,bz,n/steps);
        if(!clear(x,z,i,r)||!i&&actor&&actor===gallery.standing&&z<edge+r)return false;
      }
      return true;
    };
    const clampCamera=(p,focus,feet)=>{
      const i=level(feet);
      if(i===1)p.z=Math.min(p.z,12.46);
      else if(i===2){if(p.x< -10.1)p.z=Math.max(p.z,15.86);}
      else if(focus?.z>9&&focus.x< -2.9&&focus.x> -8.2){p.x=clamp(p.x,-7.9,-3.3);p.y=Math.min(5.9,p.y);}
      else if(focus?.z<9)p.z=Math.min(p.z,9);
      else if(focus?.x< -10.1&&focus.z<13.4)p.z=Math.min(p.z,13.13);
    };
    const gallery={groundAt,ceilingAt,walkable,clampCamera,car,door,standing:null};
    return gallery;
  };
  const names=["Rear lounge","Lower gallery","Upper gallery"];
  const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  const create=({room,avatar,pilot,camera,input,preview})=>{
    const lift=room.gallery,p=avatar.root.position;
    const panel=document.createElement("div"),buttons=[],label=document.createElement("span");
    panel.className="mx-lift";panel.hidden=true;panel.append(label);label.setAttribute("role","status");
    document.body.append(panel);
    const guests=preview?rehearsal(room,avatar):null;
    if(preview)lift.standing=avatar;
    let near=-1,requested=-1,last=1,from=1,to=1,elapsed=0,delay=0,sx=0,sz=0,rider=null;
    const landing=()=>{
      const feet=p.y-avatar.baseY,i=level(feet);
      if(avatar.camp.seat||avatar.hop||Math.abs(feet-floors[i])>.12||Math.abs(p.x-cx)>1.08)return -1;
      return i===2?p.z>=16.1?i:-1:p.z>=11.35&&p.z<13.4?i:-1;
    };
    const call=i=>{
      if(near<0||pilot.player!==avatar||near!==landing()||i===near||requested>=0||rider===avatar)return;
      requested=i;label.textContent="Lift called · "+names[i];
      for(const b of buttons)b.hidden=true;
      pilot.endLook();pilot.setActive(false);input.reset();
    };
    for(let i=0;i<3;i++){
      const b=document.createElement("button");b.type="button";b.onclick=()=>call(i);
      buttons.push(b);panel.append(b);
    }
    // The arrows walk off every landing. Only a focused destination button
    // takes them for the lift, before the window's movement listener.
    panel.onkeydown=e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
      if(e.key==="Enter"||e.key===" "){e.stopPropagation();return;}
      if(e.key!=="ArrowUp"&&e.key!=="ArrowDown")return;
      e.preventDefault();e.stopPropagation();
      const i=near+(e.key==="ArrowUp"?1:-1);
      if(!e.repeat&&i>=0&&i<3)call(i);
    };
    const onKey=e=>{
      if(near<0||requested>=0||rider===avatar||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return false;
      const i="123".indexOf(e.key);
      if(i<0||i===near)return false;
      e.preventDefault();if(!e.repeat)call(i);return true;
    };
    const prompt=i=>{
      if(i===near)return;
      near=i;panel.hidden=i<0;
      if(i<0)return;
      label.textContent=names[i]+" · Lift";
      for(let n=0;n<3;n++){
        buttons[n].hidden=n===i;
        buttons[n].textContent=(n===i+1?"↑ ":n===i-1?"↓ ":"")+(n+1)+" "+names[n];
      }
    };
    const ride=(guest,start,end)=>{
      rider=guest;from=start;to=end;
      delay=Math.abs(floors[from]-floors[last])*.16;elapsed=-delay;
      const q=guest===avatar?p:guest;
      sx=q.x;sz=q.z;
      if(guest===avatar){requested=-1;label.textContent="Riding to "+names[to];}
    };
    const travel=dt=>{
      elapsed+=dt;
      if(elapsed<0){
        lift.car.position.y=lerp(floors[last],floors[from],smooth(1+elapsed/delay));
        return;
      }
      // Finish boarding and close the doors before the car moves. A through ride skips the middle stop.
      const duration=Math.abs(to-from)===2?2.48:1.36;
      const t=elapsed<1.65?elapsed:elapsed<1.65+duration?1.65+(elapsed-1.65)*1.36/duration:elapsed-duration+1.36;
      const enter=smooth((t-.34)/.94),rise=smooth((t-1.65)/1.36),exit=smooth((t-3.37)/.93);
      lift.door(from,smooth(t/.34)-smooth((t-1.28)/.36));
      lift.door(to,smooth((t-3.01)/.36)-smooth((t-4.32)/.36));
      const x=lerp(sx,cx,enter),z=lerp(sz,14.5,enter)+(pads[to]-14.5)*exit;
      const y=lift.car.position.y=lerp(floors[from],floors[to],rise);
      if(rider===avatar){
        p.x=x;p.z=z;p.y=y+avatar.baseY;
        const angle=(from===2?Math.PI:0)+(from!==2&&to!==2?Math.PI*rise:0);
        avatar.root.rotation.y=angle;
        camera.up=null;
        const eye=camera.position,target=camera.target;
        eye.x=x;eye.y=y+Math.min(2.05,avatar.bodyHeight*.95);eye.z=z;
        target.x=x+Math.sin(angle);target.y=eye.y-.08;target.z=z+Math.cos(angle);
      }else guests.move(rider,x,y,z,dt);
      if(t<4.7)return;
      last=to;
      if(rider===avatar){
        pilot.setActive(true);input.reset();
        pilot.navigate({position:{x:cx,y,z:pads[to]},yaw:to===0?0:-Math.PI/2,pitch:.12,dist:3,framed:true});
        prompt(-1);
      }else guests.arrive(rider,to);
      rider=null;
    };
    const update=(dt,enabled)=>{
      if(requested<0&&rider!==avatar)prompt(enabled&&pilot.player===avatar?landing():-1);
      if(guests)guests.update(dt,rider,near);
      if(!rider){
        if(requested>=0)ride(avatar,near,requested);
        else if(guests?.waiting&&guests.waiting.stop!==near)ride(guests.waiting,guests.waiting.stop,guests.waiting.to);
      }
      if(rider)travel(dt);
    };
    return {onKey,update,get busy(){return requested>=0||rider===avatar;},dispose(){
      panel.remove();guests?.dispose();lift.standing=null;
      lift.door(from,0);lift.door(to,0);lift.car.position.y=floors[1];
    }};
  };
  // The optional offline crowd shares one car. Send one visitor at a time along
  // the rear runner, leaving the player priority at either end of the trip.
  const rehearsal=(room,avatar)=>{
    const audience=BL.maxisShow.audience(room),guests=[],group=S.createNode();
    const lounge=[[cx,7.41],[-3.72,6.47],[2.7,6.52],[5.88,11.51],[8.74,11.5],[5.15,8.92],[-1.46,7.45],[-6.46,7.53],[cx,7.52],[cx,11.94]];
    let seed=718392,passenger=null,next=2,departures=0;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    S.addChild(room.root,group);
    for(let i=0;i<19;i++){
      const {root,parts,traits}=BL.models.caveman(BL.contributors.traitsFor("maxis-extra-"+i%11));
      parts.club.visible=parts.gun.visible=false;S.addChild(group,root);
      const body={root,parts,traits,armRZ:parts.armR.rotation.z,armLZ:parts.armL.rotation.z,baseY:root.position.y};
      const stop=i<10?1:2,x=-8.6+(i%10)*2.09,z=(stop===1?8.65:13.9)+random()*1.9;
      guests.push({body,x,z,tx:x,tz:z,y:floors[stop],stop,to:0,phase:i,yaw:Math.PI,rest:random()*4,
        speed:1.2+.64*random(),rides:0,leg:0,age:0,stage:"roam"});
    }
    const move=(g,x,y,z,dt)=>{
      const dx=x-g.x,dz=z-g.z,d=Math.hypot(dx,dz),walk=d>dt*.2;
      g.x=x;g.y=y;g.z=z;g.phase+=d*4.35;
      const a=(walk?Math.atan2(dx,dz):Math.PI+Math.atan2(x,z+14.25))-g.yaw;
      g.yaw+=Math.atan2(Math.sin(a),Math.cos(a))*Math.min(1,dt*8);
      const {root,baseY}=g.body;
      BL.crew.poseGait(g.body,walk?BL.crew.GAIT.walk:BL.crew.GAIT.stand,g.phase,.04);
      root.rotation.y=g.yaw;root.position.x=x;root.position.y=y+baseY+.048;root.position.z=z;
    };
    const toward=(g,x,z,dt,speed=2.6)=>{
      const d=Math.hypot(x-g.x,z-g.z),k=d<.001?1:Math.min(1,speed*dt/d);
      move(g,lerp(g.x,x,k),g.y,lerp(g.z,z,k),dt);
      return k===1;
    };
    const roam=(g,dt)=>{
      const front=g.stop===1?7.65:12.9;
      if((g.rest-=dt)<=0&&(Math.hypot(g.x-g.tx,g.z-g.tz)<.18||g.age>7)){
        g.tx=-8.8+random()*19.5;g.tz=front+.96+random()*2.35;g.age=0;g.rest=.65+random()*2.4;
      }
      g.age+=dt;
      let dx=g.tx-g.x,dz=g.tz-g.z;
      const k=g.rest>0?0:Math.min(1,g.speed*dt/Math.max(.001,Math.hypot(dx,dz)));
      dx*=k;dz*=k;
      // Separate neighbours, including the driven Ooga, without blocking the player's path.
      for(let i=0;i<=guests.length;i++){
        const h=i===guests.length?avatar.root.position:guests[i];
        if(g===h||Math.abs((i===guests.length?h.y-avatar.baseY:h.y)-g.y)>.6)continue;
        const rx=g.x-h.x,rz=g.z-h.z,d=Math.hypot(rx,rz);
        if(d>1.56||d<.001)continue;
        const push=(1.56-d)*Math.min(.45,dt*4)/d;
        dx+=rx*push;dz+=rz*push;
      }
      move(g,clamp(g.x+dx,-9.05,11.45),g.y,clamp(g.z+dz,front+.94,front+3.64),dt);
    };
    const arrive=(g,i)=>{
      g.stop=i;g.rides++;g.leg=0;
      if(i)g.stage="exit";
      else {g.stage="lounge";g.to=2;}
    };
    const update=(dt,rider,near)=>{
      audience.update(dt);
      if(!passenger&&(next-=dt)<=0){
        let score=Infinity;
        for(const g of guests){
          const cost=g.rides*32+g.x+Math.abs(g.z-pads[g.stop]);
          if(cost<score){score=cost;passenger=g;}
        }
        passenger.to=++departures%6===0?0:3-passenger.stop;
        passenger.stage="approach";
      }
      for(const g of guests){
        if(g===rider)continue;
        if(g.stage==="roam")roam(g,dt);
        else if(g.stage==="approach"){
          if(toward(g,-9.4,pads[g.stop]-.95,dt))g.stage="door";
        }else if(g.stage==="door"){
          if(near===g.stop)move(g,g.x,g.y,g.z,dt);
          else if(toward(g,cx,pads[g.stop],dt))g.stage="wait";
        }else if(g.stage==="lounge"){
          const point=lounge[g.leg];
          if(toward(g,point[0],point[1],dt,2.2)&&++g.leg===lounge.length)g.stage="wait";
        }else if(g.stage==="exit"&&toward(g,-8.6,pads[g.stop],dt)){
          g.stage="roam";g.age=8;g.rest=0;passenger=null;next=1.6;
        }
      }
    };
    return {update,move,arrive,get waiting(){return passenger?.stage==="wait"?passenger:null;},
      dispose(){audience.dispose();S.removeChild(room.root,group);}};
  };
  BL.maxisGallery={build,create};
})();
