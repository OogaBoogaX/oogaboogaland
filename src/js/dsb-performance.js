// Noderunner's resident DJ and regulars. All coordinates are local to the
// pergola. The performers and the lights are visual, outside the solid set.
(() => {
  "use strict";
  const BL=window.BL,S=BL.scene,M=BL.models,{block}=BL.dsbModels;
  const TAU=Math.PI*2,cyan="#37ffed",pink="#ff4977",honey="#ffb83e",ink="#171831",ivory="#fff2cb";
  const part=(color,x,y,z,w,h,d,emissive=0)=>M.box({color,w,h,d,offset:{x,y,z},emissive});
  const put=(parent,geometry,x=0,y=0,z=0)=>{
    const node=S.createNode({geometry,position:{x,y,z}});S.addChild(parent,node);return node;
  };
  const round=(r,h,color,glow=0)=>M.lathe({profile:[[0,0],[r,0],[r,h],[0,h]],segments:24,color,emissive:glow});
  const trim=(r,color)=>M.torus(r,.018,color,.9,24,4);
  const clamp=x=>Math.min(1,Math.max(0,x));
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
  const windowed=(t,a,b)=>smooth((t-a)*2)*smooth((b-t)*2);

  // A limb runs along local +Z. Solve the knee/elbow on the circle between
  // the joints, bending the knees forward and elbows outward and down.
  const span=(n,x,y,z,u,v,w)=>{
    const dx=u-x,dy=v-y,dz=w-z,d=Math.hypot(dx,dy,dz);
    n.position.x=(x+u)*.5;n.position.y=(y+v)*.5;n.position.z=(z+w)*.5;
    n.rotation.y=Math.atan2(dx,dz);n.rotation.x=-Math.atan2(dy,Math.hypot(dx,dz));
    n.scale.z=d+.07;
  };
  const bend=(limb,x,y,z,u,v,w,len,bx,by,bz)=>{
    const dx=u-x,dy=v-y,dz=w-z,d2=dx*dx+dy*dy+1e-8+dz*dz;
    const dot=(dx*bx+dy*by+dz*bz)/d2;
    bx-=dx*dot;by-=dy*dot;bz-=dz*dot;
    const k=Math.sqrt(Math.max(0,len*len-d2*.25))/Math.max(.001,Math.hypot(bx,by,bz));
    const ex=(x+u)*.5+k*bx,ey=(y+v)*.5+k*by,ez=(z+w)*.5+k*bz;
    span(limb.upper,x,y,z,ex,ey,ez);span(limb.lower,ex,ey,ez,u,v,w);
    limb.end.position.x=u;limb.end.position.y=v;limb.end.position.z=w;
  };
  // Wardrobe, hair, skin, accent. A few chunky merged meshes per islander.
  const RISER=.255;
  const cast=[
    ["#168899","#291728","#b9643a",honey],["#da4563","#421f37","#e89761",ivory],
    ["#5150ac","#2c2022","#8e482d",cyan],["#069e99","#bf5932","#f8b274",honey],
    ["#f39221","#4d2927","#a15434",ink],["#246bb1","#f8be57","#f1a471",ivory],
    ["#943f95","#211a2c","#713e2f",pink]
  ];
  const person=(parent,id,x,y,z,size,yaw)=>{
    const [shirt,hair,skin,accent]=cast[id],dj=id===0;
    const root=put(parent,null,x,y,z);root.rotation.y=yaw;root.scale.x=root.scale.y=root.scale.z=size;
    const face=[],outfit=[],add=(...args)=>face.push(part(...args)),wear=(...args)=>outfit.push(part(...args));
    wear(shirt,0,.32,0,.67,.64,.43);wear(ink,0,.02,0,.61,.19,.41);
    wear(skin,0,.66,0,.3,.2,.28);wear(accent,0,.09,0,.69,.055,.45);
    wear(dj?ink:accent,0,.38,.219,.21,.51,.03);
    for(const s of [-1,1]){
      wear(accent,s*.205,.5,.237,.09,.17,.045);
      wear(accent,s*.14,.39,.24,.07,.09,.045);
      for(let j=0;j<3;j++)wear(accent,s*(id%3===1?.14:.1+j*.07),.23+j*.125,-.22,.08,.09,.025);
    }
    if(!dj&&id%3===1)wear(accent,0,.54,-.221,.46,.067,.026);
    if(!dj&&id%3===2)wear(accent,0,.38,-.222,.078,.4,.028);
    if(dj){
      wear(honey,0,.31,.272,.135,.135,.05,.34);
      for(const s of [-1,1])for(let i=0;i<3;i++)wear(ivory,s*.275,.19+i*.115,.226,.045,.045,.03);
    }
    add(skin,0,.32,0,.76,.65,.64);add(hair,0,.645,-.02,.82,.19,.73);
    add(hair,0,.41,-.306,.8,.47,.15);add(skin,0,.26,.345,.12,.105,.095);
    add("#54222a",0,.122,.324,.28,.087,.032);add(ivory,0,.15,.345,.21,.036,.012);
    if(dj){
      add(hair,0,.031,.05,.72,.14,.55);add(hair,0,.05,.31,.55,.08,.09);
      add(ink,0,.38,.354,.8,.055,.034);
      add(honey,0,.86,-.04,.84,.062,.17,.45);
    }
    for(const s of [-1,1]){
      add(hair,s*.35,.46,-.04,.105,.28,.58);
      add(skin,s*.398,.265,0,.112,.149,.14);
      if(dj||id===2||id===5){
        add(ink,s*.195,.35,.352,.312,.166,.065);
        add(dj?cyan:accent,s*.19,.385,.39,.225,.034,.017,.8);
        add(dj?cyan:accent,s*.233,.348,.39,.047,.045,.017,.7);
      }else{
        add(ink,s*.18,.335,.325,.074,.105,.039);add(hair,s*.187,.447,.328,.16,.05,.034);
      }
      if(dj){
        add(honey,s*.437,.627,-.04,.065,.43,.17,.38);
        add(ink,s*.455,.31,0,.18,.375,.37);
        add(cyan,s*.55,.31,0,.04,.238,.234,.94);add(ink,s*.57,.31,0,.05,.145,.14);
        add(hair,s*.29,.706,0,.3,.19,.5);
      }else if(id%2){
        add(hair,s*.349,.27,-.25,.226,.65,.32);add(accent,s*.429,.17,.116,.065,.135,.07,.45);
      }
    }
    if(dj||id===4||id===6){
      for(let i=-2;i<=2;i++)add(hair,i*.153,.73+.08*Math.cos(i*2),.12,.18,.21,.46);
    }else if(id===2||id===5){
      add(accent,0,.716,0,.84,.2,.74);add(shirt,0,.64,.385,.86,.06,.37);
    }else add(hair,0,.825,-.21,.4,.32,.34);
    const body=put(root,M.merge(...outfit)),head=put(body,M.merge(...face),0,.66,.018);
    const arms=[],legs=[];
    for(const side of [-1,1]){
      const piece=(color,w)=>block(root,color,0,0,0,w,w,1);
      const end=put(root,M.merge(part(skin,0,0,0,.186,.172,.19),part(accent,0,.025,-.069,.2,.184,.058,.32)));
      arms.push({side,upper:piece(shirt,.213),lower:piece(skin,.164),end});
      const shoe=put(root,M.merge(part(ink,0,0,.044,.21,.15,.32),part(ivory,0,-.045,.044,.222,.063,.332),part(accent,0,.033,.13,.216,.055,.097)));
      legs.push({side,upper:piece(ink,.211),lower:piece(skin,.168),end:shoe});
    }
    return {root,body,head,arms,legs,x,z,yaw,size,id};
  };
  // Open the circle toward the promenade so the soloist and DJ stay visible.
  // The line runs 4,2,0,1,3,5. Each linked pair shares one hand target.
  const angles=[-2.69,2.69,-1.78,1.78,-.87,.87],next=[2,0,4,1,-1,3],prev=[1,3,0,5,2,-1];
  const pose=(p,beat,drive,hit,cheer,motion,circle=0,crowd=null)=>{
    const {body,head,id}=p,dj=id===0;
    const b=beat-id*.046,t=b*TAU;
    const swing=Math.sin(t*(id===4||id===1?.25:.5)+id*1.24),nod=Math.cos(t-.48);
    const flow=.26+.74*drive,phrase=(b+64)%32;
    const listen=dj?windowed(phrase,7,10)*motion:0;
    const raise=dj?Math.max(cheer,windowed(phrase,23,26)*clamp(drive*1.55)*motion):Math.max(cheer,windowed((phrase+id*3)%16,8,13)*drive);
    const groove=motion*flow,shift=dj?.175*Math.sin(t/8)*motion:0;
    const clap=!dj&&id%3===1?windowed(phrase%8,1,6)*groove:0;
    const sway=swing+circle*(Math.sin(t*.5)-swing);
    const x=shift+groove*sway*(dj?.085:.145),y=.782-groove*((.5+.5*nod)*(id===3||id===5?.17:.098)+hit*.043);
    const lean=dj?.028+.049*(1-raise)+.032*nod*groove:.055*groove*nod;
    body.position.x=x;body.position.y=y;body.position.z=lean;
    body.rotation.x=lean;body.rotation.z=-sway*.075*groove;
    body.rotation.y=groove*(dj?.18*Math.sin(t/8):.22*Math.sin(t*.5+id));
    head.rotation.x=(dj?.1-.25*raise:.02)+groove*(.138*nod+.086*hit);
    head.rotation.y=.31*Math.sin(t*.125+id)*motion;head.rotation.z=.23*listen-.09*swing*groove;
    for(let i=0;i<2;i++){
      const s=p.arms[i].side,step=dj?0:groove*Math.max(0,-s*sway);
      const kick=circle*motion*windowed(beat%4,3,4)*Math.max(0,-s);
      bend(p.legs[i],x+s*.155,y,lean,s*(.218+.118*step),.081+.12*step+.16*kick,s*.075+.14*step+.32*kick,.364,s*.3,0,1);
      const shoulder=x+s*.372,sy=y+.53-s*.024*swing*groove,sz=lean*1.5-s*.35*Math.sin(body.rotation.y);
      let u,v,w;
      if(dj){
        // Cue a record, ride the centre faders, cup a headphone, call for the drop.
        const ride=windowed((phrase+(s<0?0:16))%32,2,15);
        const cue=s<0?listen:raise;
        u=s*(.784-.61*ride)+.057*Math.sin(t*.5)*groove;
        v=1.354-RISER-.033*ride+.036*hit;w=.762-.105*ride+.127*Math.sin(t*.5)*groove;
        u+=(x+s*(s<0?.565:.66+.135*swing)-u)*cue;
        v+=(y+(s<0?.989:1.34+.11*nod)-v)*cue;
        w+=((s<0?.33:.54)-w)*cue;
      }else{
        const point=(id===2||id===6)&&s===1?.64+.29*swing:0;
        const hands=Math.max(point,raise*(s<0&&id%2?.25:1))*motion,pump=Math.sin(t*.5+s*1.1+id);
        u=x+s*(.54+.157*pump*groove+.15*hands);
        v=y+.34+groove*(.24*pump+.12*swing*s)+hands*.86;
        w=.523+.12*groove*Math.sin(t*.5+id+s)-hands*.25;
        const close=clamp(clap*1.5);
        u+=(x+s*(.099+.16*(1-nod))-u)*close;
        v+=(y+.64+.08*nod-v)*close;w+=(.696-w)*close;
      }
      if(circle){
        const other=crowd[(s<0?next:prev)[id-1]];
        if(!other){
          u+=circle*(s*.68-u);v+=circle*(y+1.14+.13*motion*nod-v);w+=circle*(.34-w);
        }else{
          const a=p.root.position,b=other.root.position;
          const dx=(b.x-a.x)*.5/p.size,dz=(b.z-a.z)*.5/p.size;
          const c=Math.cos(p.root.rotation.y),sn=Math.sin(p.root.rotation.y);
          const level=(1.25+.14*motion*Math.sin(beat*Math.PI))*(p.size+other.size)*.5;
          // Let go across a wide gap instead of stretching either arm.
          const reach=circle*smooth((1.28*(p.size+other.size)-Math.hypot(b.x-a.x,b.z-a.z))/.42);
          u+=reach*(c*dx-sn*dz-u);w+=reach*(sn*dx+c*dz-w);
          v+=reach*((level+(b.y-a.y)*.5)/p.size-v);
        }
      }
      bend(p.arms[i],shoulder,sy,sz,u,v,w,.403,s*.9,-1,-.2);
    }
  };

  const create=({root,ground,floor,camera})=>{
    const rig=put(root,null,0,floor,0),deck=[],bars=[],records=[],cones=[],bulbs=[];
    const add=(...args)=>deck.push(part(...args));
    const reduced=typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)");
    // Teak slats, brass rails, inlaid meter and two direct-drive decks.
    for(let j=-12;j<=12;j++)add(j%2?"#a45030":"#c6703c",j*.19,.55,6.258,.173,1.02,.047);
    for(const h of [.105,1.068])add(honey,0,h,6.29,4.84,.044,.07,.42);
    add(ink,0,.587,6.31,3.94,.755,.07);
    for(let i=-14;i<=14;i++){
      const color=Math.abs(i)<5?honey:Math.abs(i)<10?pink:cyan;
      bars.push(block(rig,color,i*.129,.586,6.359,.093,.09,.042,.97));
    }
    add(ink,0,RISER/2,5,2.32,RISER,.84);
    for(let i=-2;i<=2;i++){
      add("#0b101e",i*.131,1.174,5.67,.045,.022,.35);
      add(ivory,i*.131,1.205,5.64+.088*Math.sin(i*2),.082,.044,.067,.4);
      for(let j=0;j<3;j++)add(j===1?pink:cyan,i*.131,1.211,5.91+j*.11,.067,.083,.068,.68);
    }
    for(const side of [-1,1]){
      const color=side<0?cyan:pink,x=.895*side;
      add("#101527",x,1.17,5.84,.964,.056,.79);
      const record=put(rig,M.merge(round(.367,.047,"#87909d"),M.moved(round(.34,.022,ink),0,.048,0),
        M.moved(round(.123,.014,color,.61),0,.071,0),M.moved(trim(.354,color),0,.048,0),
        part(ivory,.22,.072,0,.126,.008,.024,.62),part(ink,0,.086,0,.038,.015,.04)),x,1.197,5.84);
      records.push(record);
      add("#ddc195",side*1.28,1.276,5.94,.044,.05,.389);
      add("#ddc195",side*1.21,1.274,5.754,.18,.051,.044);
      for(let i=0;i<4;i++)for(let j=0;j<3;j++)add([honey,cyan,pink][j],side*(1.54+i*.144),1.176,5.65+j*.164,.105,.046,.108,.86);
      for(let j=0;j<2;j++){
        const y=.684+j*.994,r=j?.298:.393;
        const cone=put(rig,M.merge(M.lathe({profile:[[0,0],[r,0],[r,.08],[.14,.024],[.09,.107],[0,.107]],segments:20,color:"#293147"}),
          M.moved(trim(r,color),0,.079,0),M.moved(round(.102,.034,"#0f1024"),0,.096,0)),side*3.15,y,5.7);
        cone.rotation.x=Math.PI/2;cones.push(cone);
      }
      for(let i=0;i<5;i++)add(i%2?honey:color,side*3.15+.132*(i-2),2.174,5.721,.11,.044,.04,.72);
    }
    // Strings frame the screen from the sides, clear of the type even at an angle.
    for(const s of [-1,1]){
      let px=s*3.02,py=6.45;
      for(let i=1;i<=8;i++){
        const x=s*(3.02+i*.196),y=6.45-i*.203-.78*Math.sin(i*Math.PI/8);
        const cable=M.box({w:Math.hypot(x-px,y-py),h:.033,d:.033,color:ink});
        deck.push(M.moved(M.turnedZ(cable,Math.atan2(y-py,x-px)),(px+x)/2,(py+y)/2,4.51));
        const color=[ivory,cyan,honey,pink][i%4];
        add(ink,x,y-.071,4.51,.062,.16,.06);
        bulbs.push(block(rig,color,x,y-.201,4.51,.128,.157,.128,1));
        px=x;py=y;
      }
      // Aegean bunting runs forward to the blue posts on both sides.
      for(let i=0;i<5;i++){
        const pennant=M.prism([[-.165,0],[0,-.43],[.165,0]],.032,[ivory,"#159fc4",pink,honey,ivory][i],.27);
        deck.push(M.moved(M.turnedY(pennant,-s*1.14),s*(3.76+i*.18),4.29+.09*i,4.62+i*.39));
      }
      add(ink,s*3.71,5.44,4.51,.038,2.4,.038);
      const line=M.turnedZ(M.box({w:2.19,h:.029,d:.032,color:ink}),.202);
      deck.push(M.moved(M.turnedY(line,s>0?-1.14:1.14-Math.PI),s*4.16,4.49,5.49));
    }
    put(rig,M.merge(...deck));
    const people=put(root,null),dj=person(people,0,0,floor+RISER,5.04,1,0),crowd=[];
    for(const [x,z,scale,yaw] of [[-1.48,7.42,.87,2.64],[1.61,7.5,.92,-2.54],[-3.19,7.91,.97,2.13],[3.28,8.21,.82,-2.05],[-2.31,9.18,.91,2.72],[2.1,9.48,.99,-2.72]]){
      crowd.push(person(people,crowd.length+1,x,ground(x,z),z,scale,yaw));
    }
    let beat=0,cheer=0,drive=.42,hit=0,circleStart=-Infinity,circle=0;
    const onTrack=requested=>{cheer=requested?4.5:2.7;circleStart=requested?Math.ceil(beat):-Infinity;};

    // Layer the visitor's steps over the driven rig. Leave the collision body,
    // camera, carried equipment and network position entirely under crew control.
    const limbs=["armR","armL","legR","legL","torso","head"];
    // One saved transform per posed limb, reused up to the remote pool's high
    // water mark. Restore even players who left between snapshots.
    const rest=[];
    let used=0,stepBeat=0,stepHit=0,joined=0;
    const q=BL.math.quat,rotation=q.create(),shoulder=new Float64Array(3),raised=new Float64Array(3);
    const releasePose=()=>{
      while(used){
        const r=rest[--used],n=r.node;
        n.rotation.x=r.x;n.rotation.z=r.z;n.poseLean=r.lean;
        if(r.worn){r.worn=false;n.poseOffset=null;r.node=null;continue;}
        n.position.x=r.px;n.position.y=r.y;n.position.z=r.pz;r.node=null;
      }
    };
    // What rides on the back is the torso's sibling, so it takes the torso's sway and lift itself. The move is drawn
    // through `poseOffset`: a pack put on, taken off or refitted mid-dance keeps the seat crew.js gave it.
    const wear=(node,lean,lift)=>{
      const r=rest[used]||(rest[used]={});used++;
      const offset=r.offset||(r.offset={x:0,y:0,z:0});
      r.worn=true;r.node=node;r.x=node.rotation.x;r.z=node.rotation.z;r.lean=node.poseLean;
      offset.x=offset.z=0;offset.y=lift;
      node.poseLean+=lean;node.poseOffset=offset;
      return offset;
    };
    const dance=avatar=>{
      const motion=reduced?.matches ? .18 : 1,t=stepBeat*TAU,wave=Math.sin(t*.5),pulse=.5+.5*Math.cos(t);
      const lift=motion*avatar.traits.height*(.058*pulse+.024*stepHit),lean=motion*wave*.1;
      for(let i=0;i<limbs.length;i++){
        const r=rest[used]||(rest[used]={}),n=avatar.parts[limbs[i]],side=i%2?1:-1;
        used++;
        r.node=n;r.x=n.rotation.x;r.z=n.rotation.z;r.lean=n.poseLean;
        r.px=n.position.x;r.y=n.position.y;r.pz=n.position.z;
        if(i<2||i>=4)n.poseLean+=lean;
        if(i<2){
          const raise=.5+.5*Math.sin(.25*t+side*1.17);
          n.rotation.x=-.38-motion*((1-circle)*raise*1.98+.2*pulse);
          n.rotation.z=side*(.36+motion*(.37+.18*wave*side+circle*.79));
          // As in crew's melee pose, rotate about the deltoid so a raised
          // modelled arm keeps its shoulder against the moving torso.
          if(avatar.elbow?.deltoid&&!n.quaternion){
            const d=avatar.elbow.deltoid*avatar.armScale;
            q.fromEuler(rotation,r.x,n.rotation.y,r.z);
            q.rotateVec(shoulder,rotation,0,-d,0);
            q.fromEuler(rotation,n.rotation.x,n.rotation.y,n.rotation.z);
            q.rotateVec(raised,rotation,0,-d,0);
            n.position.x+=shoulder[0]-raised[0];n.position.y+=shoulder[1]-raised[1];n.position.z+=shoulder[2]-raised[2];
          }
        }else if(i<4){
          const step=Math.max(0,-wave*side),kick=i===2?windowed(stepBeat%4,3,4)*circle:0;
          n.rotation.x=-motion*(.29*step+.52*kick);
          n.rotation.z=side*.21*motion*step;
          n.position.y+=avatar.traits.height*.046*step*motion;
        }else if(i===5){
          n.rotation.z-=motion*wave*.15;
          n.rotation.x+=motion*(.15*Math.cos(t-.3)+.085*stepHit);
        }
        n.position.y+=lift;
      }
      const {head,board}=avatar.parts,jet=avatar.jet;
      // Foot rockets stay with the feet. A shell's pack turns about its head pivot, as crew.js `followShell` seats it.
      if(jet&&!avatar.traits.footRockets){
        const n=jet.node,offset=wear(n,lean,lift);
        if(jet.mountY!==undefined){
          n.rotation.x=head.rotation.x;n.rotation.z=head.rotation.z;
          q.fromEuler(rotation,head.rotation.x,head.rotation.y,head.rotation.z);
          q.rotateVec(raised,rotation,0,jet.mountY,jet.mountZ);
          offset.x=head.position.x+raised[0]-n.position.x;offset.y=head.position.y+raised[1]-n.position.y;offset.z=head.position.z+raised[2]-n.position.z;
        }
      }
      // A skater's board, unless he is still stepping off it.
      if(board&&!avatar.skate)wear(board,lean,lift);
      BL.crew.reseatPet(avatar);
    };
    const update=(dt,rhythm,near,lx,lz,live=true,clock=null,lead=0,visitors=null,count=0,party=false)=>{
      const still=reduced?.matches,active=rhythm?.playing;
      const measured=rhythm?.analysed;
      const energy=active?rhythm.energy:.28;
      // With other players here, a late join or a muted radio must land on
      // the same DJ phrase, lighting and turntable angles as the dancers.
      if(party)drive=active?energy:.5;
      else drive+=(energy-drive)*(1-Math.exp(-dt*4));
      cheer=Math.max(0,cheer-dt);
      const call=still?0:party?(lead===2?windowed(clock%16,12,16):0):smooth(cheer*2)*smooth((4.5-cheer)*4);
      if(active){
        // Follow the current fractional beat without resetting a phrase on reconnect.
        const error=rhythm.beat-beat;
        beat+=dt*(rhythm.rate+Math.max(-.75,Math.min(.75,6*(error-Math.round(error)))));
      }else beat+=dt*.94;
      const showBeat=party?clock:beat,t=showBeat*TAU;
      hit=still?0:measured?rhythm.kick:drive*Math.pow(.5+.5*Math.cos(t),5);
      const motion=still?.15:1;
      if(!live)circleStart=-Infinity;
      const elapsed=beat-circleStart;
      // Eight four-beat phrases, a side step, close, step and lifted foot.
      // Ease into the formation first, then link hands and travel together.
      // A participating listener can keep the circle going for the song.
      // Absolute room time lets newcomers pick up the current step immediately.
      joined=clamp(joined+(lead===2?1:-1)*dt*1.6);
      // While players are dancing, the room's move wins over a late local poll.
      const opening=party||lead&&clock!==null?0:smooth(elapsed/3)*smooth((36-elapsed)/3);
      circle=Math.max(smooth(joined),opening);
      stepBeat=clock??beat;
      const stepTime=stepBeat*TAU;
      stepHit=clock===null?hit:still?0:Math.pow(.5+.5*Math.cos(stepTime),5);
      if(!near){people.visible=false;return;}
      people.visible=true;
      pose(dj,showBeat,drive,hit,call,motion);
      const link=smooth((circle-.5)*2),turn=motion*(.237*Math.sin(stepTime/16)+.043*Math.sin(stepTime*.5));
      // Widen the two ends of the line for partners dancing side by side.
      // Never move a player's feet or change their collision envelope.
      let width=Math.abs(lx)<2.5&&Math.abs(lz-9.24)<1.6?Math.abs(lx):0;
      for(let i=0;i<count;i++){
        const v=visitors[i];
        if(Math.abs(v.x)<2.5&&Math.abs(v.z-9.24)<1.6)width=Math.max(width,Math.abs(v.x));
      }
      const openingWidth=1.12+Math.min(1.68,width);
      for(let i=0;i<crowd.length;i++){
        const p=crowd[i],side=Math.sign(p.x);
        // Make the same room for a partner as for the visitor on this page.
        let distance=Math.hypot(p.x-lx,p.z-lz);
        for(let j=0;j<count;j++)distance=Math.min(distance,Math.hypot(p.x-visitors[j].x,p.z-visitors[j].z));
        const yieldBy=smooth((1.54-distance)/.93);
        let x=p.x+side*yieldBy*(Math.abs(p.x)>3?.83:.68),z=p.z+yieldBy*(i<2?-.36:.5);
        const angle=angles[i]+turn;
        if(circle){
          const radius=1.84+motion*.055*Math.cos(stepTime*.25);
          const spread=i>=4?openingWidth:i>=2?openingWidth+.16:.52;
          x+=circle*(side*Math.max(spread,Math.abs(radius*Math.sin(angle)))-x);
          z+=circle*(9.24+radius*Math.cos(angle)-z);
          // The ring opens around anyone passing through it.
          let gap=Math.hypot(x-lx,z-lz);
          for(let j=0;j<count;j++)gap=Math.min(gap,Math.hypot(x-visitors[j].x,z-visitors[j].z));
          const push=circle*smooth((1.22-gap)/.94);
          x+=push*Math.sin(angle);z=Math.max(7.01,z+push*Math.cos(angle));
        }
        const a=1-Math.exp(-dt*11);
        p.root.position.x+=(x-p.root.position.x)*a;p.root.position.z+=(z-p.root.position.z)*a;
        if(Math.abs(x-p.root.position.x)+Math.abs(z-p.root.position.z)>.0001)p.root.position.y=ground(p.root.position.x,p.root.position.z);
        const yaw=p.yaw+motion*.2*Math.sin(t*.25+i);
        p.root.rotation.y=yaw+circle*(angle-side*Math.PI-yaw);
      }
      for(let i=0;i<crowd.length;i++){
        pose(crowd[i],stepBeat,drive,stepHit,call,motion,link,crowd);
      }
      for(let i=0;i<2;i++){
        const r=records[i].rotation,side=i?1:-1;
        if(party)r.y=still?0:t*.25+side*Math.sin(t)*.15;
        else r.y+=dt*motion*(3.49+hit*side*2);
      }
      for(let i=0;i<cones.length;i++)cones[i].position.z=5.7+hit*.058;
      for(let i=0;i<bars.length;i++){
        const bar=bars[i],k=Math.abs(i-14)/14;
        const band=measured?(1-k)*hit+k*rhythm.high:hit;
        const wave=.5+.5*Math.sin(t*.5+i*.68+Math.sin(t*.125+i));
        bar.scale.y=.044+motion*.606*clamp(.14*drive+wave*drive*.57+band*.54+call*.29);
        bar.glow=.68+.45*hit;
      }
      for(let i=0;i<bulbs.length;i++)bulbs[i].glow=.95+motion*(.3*Math.sin(t*.25+i)+hit*.43);
    };
    const lights=(o,at)=>{
      const k=o.lampFactor;
      if(k<=.001||!camera||Math.hypot(camera.position.x-at[0].x,camera.position.z-at[0].z)>25)return;
      for(let i=0;i<2;i++){
        const j=o.lightCount*8,a=o.lights;if(j+8>a.length)return;
        const power=k*(1.36+.44*hit+.18*drive);
        a[j]=at[i].x;a[j+1]=floor+2.96;a[j+2]=at[i].z;a[j+3]=5.8;
        a[j+4]=power*(i?1:.12);a[j+5]=power*(i?.22:.85);a[j+6]=power*(i?.38:1);a[j+7]=.25;
        o.lightCount++;
      }
    };
    return {update,lights,onTrack,dance,releasePose};
  };
  BL.dsbPerformance={create};
})();
