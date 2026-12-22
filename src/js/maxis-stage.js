// Stage and seating for an offline showing. The room still owns all sit and stand points.
(() => {
  "use strict";
  const BL=window.BL,S=BL.scene,{clamp,lerp}=BL.math;
  const label=i=>i<40?String.fromCharCode(65+(i>>3))+(i%8<4?4-i%8:i%8+1):
    i<43?"L"+(i-39):i<46?"R"+(i-42):"F"+(i-45);
  const map=(parent,room,crowd,avatar,select)=>{
    const box=document.createElement("details");
    box.innerHTML=`<summary>Choose a seat</summary><div class="mx-map"><b>SCREEN</b></div>
      <p>Gold seats are free. Shaded seats are occupied. L and R are the galleries. Row F is at the bar.</p>
      <button data-space>Free alternate seats</button><output></output>`;
    parent.appendChild(box);
    const grid=box.querySelector(".mx-map"),note=box.querySelector("output"),free=box.querySelector("button");
    const buttons=[];
    const row=indices=>{
      const line=document.createElement("div");line.className="mx-row";
      for(const i of indices){
        const button=document.createElement("button");
        buttons[i]=button;
        button.onclick=()=>{
          if(crowd.busy||room.seats[i].sitter||crowd.taken(i))return;
          if(!select(room.seats[i]))note.textContent="Stand up and try again.";
        };
        line.appendChild(button);
      }
      grid.appendChild(line);
    };
    for(let i=0;i<40;i+=8)row([i+3,i+2,i+1,i,i+4,i+5,i+6,i+7]);
    row([40,41,42,43,44,45]);row([46,47,48,49]);
    let revision=-1,seat=null;
    const update=()=>{
      if(!box.open||!box.parentElement.closest("dialog").open)return;
      if(revision===crowd.revision&&seat===avatar.camp.seat)return;
      revision=crowd.revision;seat=avatar.camp.seat;
      free.disabled=crowd.busy;note.textContent=crowd.busy?"Wait for the aisle to clear.":"";
      for(let i=0;i<buttons.length;i++){
        const button=buttons[i],own=room.seats[i]===seat;
        const occupied=crowd.taken(i)||!!room.seats[i].sitter;
        button.textContent=(own?"✓":"")+label(i);
        button.disabled=occupied||crowd.busy;
        button.setAttribute("aria-label",label(i)+(own?" your seat":occupied?" occupied":" available"));
        button.setAttribute("aria-pressed",String(own));
      }
    };
    free.onclick=()=>{crowd.half();update();};
    box.ontoggle=update;
    return update;
  };

  // Centre stairs, galleries and bar all join the landing before the poster passage.
  const route=(room,seat,index)=>{
    const lane=-5.6+(index%3-1)*.86;
    const points=[],add=(x,z)=>{
      const a=points[points.length-1],d=a?Math.hypot(x-a.x,z-a.z):0;
      if(a&&d<.01)return;
      points.push({x,z,d:(a?a.d:0)+d});
    };
    const x=seat.walkAt.x,z=seat.walkAt.z;
    add(lane,16.4);add(lane,7.65);
    if(index<40){const aisle=Math.sign(x)*.39;add(aisle,7.65);add(aisle,z);}
    else if(index<46)add(x,7.65);
    add(x,z);add(seat.x,seat.z);
    return points;
  };
  const legs=(g,up)=>{
    if(up===g.up)return;
    g.up=up;
    const p=g.body.parts;
    if(p.shinR)BL.bodyFrameV2.poseSeatedLegs(p,up?"stand":"seated");
    else p.legL.rotation.x=p.legR.rotation.x=up?0:-Math.PI/2;
  };
  const pose=(room,g,progress,rise,dt)=>{
    const {seat,body,path}=g,r=body.root,p=body.parts,last=path[path.length-1];
    const distance=clamp(progress,0,last.d);
    let i=1;
    while(i<path.length-1&&distance>path[i].d)i++;
    const a=path[i-1],b=path[i],u=(distance-a.d)/(b.d-a.d);
    const x=lerp(a.x,b.x,u),z=lerp(a.z,b.z,u),settle=b===last?u:0;
    const step=Math.sin(distance*4.2+g.phase)*(1-settle)*(g.leaving?-1:1);
    const lift=clamp(rise+1-settle,0,1);
    legs(g,lift>.45);
    if(g.up){p.legL.rotation.x=step*.45;p.legR.rotation.x=-step*.45;}
    if(!rise)for(const a of g.arms){
      if(a.side<0&&g.holding)continue;
      a.arm.rotation.x=a.rest+step*.31*a.side;
    }
    r.position.x=x;r.position.z=z;
    // These short legs would stand at sitting height on the floor. During an
    // ovation the extras stand on their cushions, keeping the aisle clear.
    const base=rise?seat.y:room.groundAt(x,z);
    r.position.y=lerp(g.y,base+g.hip,lift)+.045*Math.abs(step);
    // Round the turn without cutting through the seats beside the aisle.
    const yaw=settle>.15?seat.ry:Math.atan2(b.x-a.x,b.z-a.z)+(g.leaving?Math.PI:0);
    const diff=yaw-r.rotation.y;
    r.rotation.y=distance<=0||distance>=last.d?yaw:r.rotation.y+Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-dt*15));
    g.actor.x=x;g.actor.z=r.position.z;g.actor.y=lerp(seat.y,base,lift);
  };

  // Fit the actual edges of the off-axis screen. A front-row or narrow phone view
  // can pull back over the seats without moving the visitor or the aiming camera.
  const sightline=(seat,aspect,short)=>{
    const depth=clamp(Math.max(seat.z+14.1,8.6/Math.min(1,aspect)),9.6,20.25);
    const x=clamp(seat.x,-6.55,6.55),z=depth-14.25;
    // The lower ray must clear the tallest seated head in row A, even
    // from the bar. Keep the upper ray under the rear lighting rig.
    const y=Math.max(seat.y+1.72,.725+.289*depth);
    const yaw=(Math.atan2(x+6.7,depth)+Math.atan2(x-6.7,depth))*.5;
    const c=Math.cos(yaw),s=Math.sin(yaw),near=depth*c+x*s-6.7*Math.abs(s);
    const pitch=(Math.atan2(y-.725,near)+Math.atan2(y-7.775,near))*.5;
    const cp=Math.cos(pitch),sp=Math.sin(pitch);
    // Leave the screen clear of the return and controls buttons.
    const edge=short?.64:.78;
    let tangent=0;
    for(const dx of [x-6.7,x+6.7])for(const dy of [y-.725,y-7.775]){
      const flat=depth*c+dx*s,d=flat*cp+dy*sp;
      tangent=Math.max(tangent,Math.abs(dx*c-depth*s)/((aspect<1?.91:.79)*aspect*d),Math.abs(dy*cp-flat*sp)/(edge*d));
    }
    const dist=(depth*c+x*s)/cp;
    return {target:{x:x-s*cp*dist,y:y-sp*dist,z:z-c*cp*dist},yaw,pitch,dist,
      fov:2*Math.atan(Math.max(.24,tangent))};
  };

  // A pair of pleated velvet wings retracts into the existing side curtains.
  const stage=(room,renderer)=>{
    const root=S.createNode({position:{...room.screen.position}});root.position.z+=.145;S.addChild(room.root,root);
    const parts=[];
    for(let j=0;j<22;j++){
      parts.push(BL.models.box({w:.32,h:7.1,d:j%2?.14:.28,offset:{x:(j+.5)*.31,y:0,z:0},color:j%2?"#581422":"#a02c39",emissive:.19}));
    }
    parts.push(BL.models.box({w:.055,h:7.1,d:.33,offset:{x:.035,y:0,z:0},color:"#ebb550",emissive:.35}));
    const fabric=BL.models.merge(...parts);
    const wings=[-1,1].map(side=>{
      const n=S.createNode({geometry:fabric});S.addChild(root,n);if(side<0)n.rotation.y=Math.PI;return n;
    });
    const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=540;
    const ctx=canvas.getContext("2d"),surface={canvas,version:1,rect:[-6.7,-3.525,13.4,7.05],smooth:true};
    const slate=S.createNode({visible:false,geometry:{imageSurface:surface,castShadow:false,
      verts:[-6.7,-3.525,0,6.7,-3.525,0,6.7,3.525,0,-6.7,3.525,0],lines:[],
      faces:[{i:[0,1,2,3],color:[255,255,255],emissive:1}]}});
    slate.position.z=.22;S.addChild(root,slate);
    let closure=0,last="",lastSeconds=-1,short=false,breakCard=false;
    const update=(dt,event,closed)=>{
      const now=Date.now();
      const interval=event?.interval,until=interval?event.resume:event?.start;
      const card=!!event&&(interval||now<until&&until-now<=300000);
      const target=closed||card?1:0;
      closure+=clamp(target-closure,-dt*1.25,dt*1.25);
      for(let i=0;i<2;i++){
        const n=wings[i];n.visible=closure>0;
        n.scale.x=.08+closure*.92;n.position.x=(i?1:-1)*6.83*(1-closure);
      }
      slate.visible=card;
      if(!card){last="";return;}
      const seconds=Math.max(0,Math.ceil((until-now)/1000));
      // Leave room below the timer for the remote on landscape phones.
      const compact=innerHeight<=530;
      if(last===event.title&&seconds===lastSeconds&&compact===short&&breakCard===interval)return;
      last=event.title;lastSeconds=seconds;short=compact;breakCard=interval;
      ctx.fillStyle="#10221f";ctx.fillRect(0,0,1024,540);
      ctx.strokeStyle="#c99c5e";ctx.lineWidth=3;ctx.strokeRect(26,26,972,488);ctx.strokeRect(34,34,956,472);
      ctx.textAlign="center";ctx.fillStyle="#e8b96d";ctx.font="bold 27px system-ui";
      if(!short)ctx.fillText("M A X I S    •    C L U B",512,112);
      ctx.font="bold 66px Georgia,serif";ctx.fillStyle="#fff0cc";ctx.fillText(event.title,512,short?141:225,850);
      ctx.font="30px system-ui";ctx.fillText(interval?"Intermission · Returns in":"Screening begins in",512,short?212:312);
      ctx.font="bold 90px monospace";ctx.fillStyle="#f7bd65";ctx.fillText(Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0"),512,short?323:430);
      surface.version++;
    };
    return {update,dispose:()=>{
      S.removeChild(room.root,root);renderer.releaseGeometry(slate.geometry);renderer.releaseGeometry(fabric);
    }};
  };
  BL.maxisStage={map,route,pose,label,stage,sightline};
})();
