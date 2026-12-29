// The Genesis Vault's continuous intake and delivery queue. Only a parent-linked header advances the display.
// The last packaged snapshot keeps the same epoch layout while the live feed connects.
(() => {
  "use strict";
  const BL=window.BL, M=BL.models, S=BL.scene;
  const ARCHIVE=BL.pokerEpochs.tip;
  const genesis={"id":"000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f","height":0,"parent":null,"time":1231006505,"txCount":1};
  const GOLD="#efba60";
  const add=(root,geometry,x=0,y=0,z=0)=>{
    const n=S.createNode({geometry,position:{x,y,z}}); S.addChild(root,n); return n;
  };
  const box=(w,h,d,color,emissive=0)=>M.box({w,h,d,color,emissive});
  const bevel=(w,h,d,b,color,emissive)=>M.bevelBox({w,h,d,bevel:b,color,emissive});
  const cut=(text,cell,color)=>{
    const g=BL.pokerIce.line(text,cell,color,true).geometry;
    for(let i=2;i<g.verts.length;i+=3)g.verts[i]*=.10;
    return g;
  };
  const {route,slots,pressZ,depthY:BLOCK_Y,freezeAt,departTime,lowerTime,landTime,resetTime}=BL.pokerGlacier;
  // The press draws loose packets into the sealed block's 3 by 3 by 3 grid.
  // The copper skids touch the next lid at a pitch of 61 cm.
  const grid={x:.5,y:.19,z:.594,w:.49,h:.18,d:.584};
  const arrival=freezeAt+.36,sealed=arrival+1.46;
  const tier=.61;
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  const suffix=hash=>hash.slice(-6).toUpperCase();
  const pack=BL.pokerMarble.staticMesh;
  // One cut and one mineral finish from the end of the fork through
  // the stack. Compress the unit cube to the die, bevels included.
  const faceIce="#56c6f9";
  const crystal=()=>bevel(1,1,1,.048,faceIce,.49);
  const finish=(g,lite,packed=false)=>{
    BL.pokerIce.material(g,lite);
    if(g.imageSurface){
      const x=grid.x/(packed?2:2*grid.w),y=grid.y/(packed?2:2*grid.h),z=grid.z/(packed?2:2*grid.d);
      g.imageSurface.atlasCells=3;
      g.imageSurface.atlasMin=[-x,-y,-z];g.imageSurface.atlasMax=[x,y,z];
      g.frostSkin=1;
    }
    g.castShadow=false;
    return g;
  };
  // The renderer keys a batch by geometry. The heap and the overflow
  // shoulders share the atlas but need distinct instance buffers.
  const chunk=lite=>finish(lite?box(1,1,1,faceIce,.49):crystal(),lite);
  const cells=lite=>{
    const pieces=[];
    for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
      const g=lite?box(grid.w,grid.h,grid.d,faceIce,.49):crystal();
      if(!lite)for(let i=0;i<g.verts.length;i+=3){
        g.verts[i]*=grid.w;g.verts[i+1]*=grid.h;g.verts[i+2]*=grid.d;
      }
      pieces.push(M.moved(g,x*grid.x,y*grid.y,z*grid.z));
    }
    return pack(finish(M.merge(...pieces),lite,true));
  };
  const cargo=M.cached(()=>cells(false)),simpleCargo=M.cached(()=>cells(true));
  const copper="#9e5125",amber="#e89037",enamel="#071d30";
  // Sweep a single faceted ribbon around each corner. The trim and gold
  // share edges, never overlapping faces. Stop cross straps at each seam.
  const makeStraps=(open=false)=>{
    const skin=M.geometry(),pieces=[skin],x=.588,z=.69,half=.048;
    const profile=[[-half,0],[-.039,.72],[-.021,1],[.025,1],[.041,.72],[half,0]];
    const colors=[copper,"#ffdf91",GOLD,amber,"#a85626"].map(BL.math.hexToRgb);
    const light=[.47,.82,.71,.64,.48];
    const ribbon=(a,b)=>{
      let u,v;
      for(let i=0;i<profile.length;i++){
        const [offset,t]=profile[i];
        const left=M.pushVert(skin,...a(offset,t)),right=M.pushVert(skin,...b(offset,t));
        if(i)M.face(skin,[u,v,right,left],colors[i-1],{emissive:light[i-1]});
        u=left;v=right;
      }
    };
    // The top and feet share the 61 cm pitch of a stacked package.
    const lid=t=>.283+.022*t;
    for(const s of [-1,1]){
      const top=(k,d,t)=>[s*x+d,lid(t),k*(.889+.014*t)];
      if(!open)ribbon((d,t)=>top(-1,d,t),(d,t)=>top(1,d,t));
      for(const k of [-1,1]){
        const lower=(d,t)=>[s*x+d,-lid(t),k*(.889+.014*t)];
        const upper=(d,t)=>top(k,d,t);
        ribbon(k>0?upper:lower,k>0?lower:upper);
        // The small inset diamond fits inside the clearance between parcels.
        pieces.push(M.moved(bevel(.137,.139,.018,.013,"#562d1c",.45),s*x,0,.906*k),
          M.moved(M.turnedZ(box(.081,.081,.009,GOLD,.84),Math.PI/4),s*x,0,.916*k),
          M.moved(M.turnedZ(box(.042,.042,.005,"#ff942d",.81),Math.PI/4),s*x,0,.922*k));
      }
      ribbon((d,t)=>[s*x+d,-lid(t),.889+.014*t],(d,t)=>[s*x+d,-lid(t),-.889-.014*t]);
      // On the lid, run from right to left with the ribbon width along Z.
      const cross=(u,d,t)=>[u,.282+.018*t,s*z+d*.82];
      const end=(k,d,t)=>cross(k*(.747+.017*t),d,t);
      if(!open)ribbon((d,t)=>cross(x-half,d,t),(d,t)=>cross(-x+half,d,t));
      for(const k of [-1,1]){
        const edge=(d,t)=>cross(k*(x+half),d,t),fold=(d,t)=>end(k,d,t);
        const foot=(d,t)=>[k*(.747+.017*t),-.296,s*z+d*.82];
        if(!open)ribbon(k>0?fold:edge,k>0?edge:fold);
        ribbon(k>0?foot:fold,k>0?fold:foot);
      }
    }
    const g=M.merge(...pieces);g.castShadow=false;
    return pack(g);
  };
  const straps=M.cached(()=>makeStraps());
  const makePlaques=wide=>{
    const pieces=[];
    // Nest a chamfered enamel insert inside a thin stepped brass lip.
    const badge=M.geometry();
    const rim=(x,y,z,r)=>[[-x+r,-y],[x-r,-y],[x,-y+r],[x,y-r],[x-r,y],[-x+r,y],[-x,y-r],[-x,-y+r]]
      .map(([u,v])=>M.pushVert(badge,u,v,z));
    let outer=rim(.538,.166,-.011,.049);
    for(const [x,y,z,r,c] of [[.532,.16,.008,.046,copper],[.517,.145,.016,.04,GOLD],[.507,.135,.012,.036,"#7e431c"]]){
      const inner=rim(x,y,z,r);
      for(let j=0;j<8;j++){
        const k=(j+1)%8;
        M.face(badge,[outer[j],outer[k],inner[k],inner[j]],BL.math.hexToRgb(c),{emissive:.68});
      }
      outer=inner;
    }
    M.face(badge,outer,BL.math.hexToRgb(enamel),{emissive:.42});
    for(const s of [-1,1]){
      const mark=[[0,.031],[-.018,0],[0,-.031],[.018,0]];
      M.face(badge,mark.map(([x,y])=>M.pushVert(badge,.46*s+x,y,.016)),BL.math.hexToRgb(GOLD),{emissive:.72});
    }
    pieces.push(M.moved(M.turnedX(M.merge(badge),-Math.PI/2),0,.282,0));
    for(let i=0;i<4;i++){
      const face=M.moved(M.merge(badge),0,0,(i+Number(wide))%2?.751:.891);
      pieces.push(M.turnedY(face,i*Math.PI/2));
    }
    const g=M.merge(...pieces);g.castShadow=false;
    return pack(g);
  };
  const plaques=M.cached(()=>makePlaques(false));
  // Use the serial's 5-by-7 alphabet for the small stamps as well, so
  // the V in PREV retains its point when the lid is viewed up close.
  const glyph=(g,ch,center,cell,height,ink)=>{
    const rows=BL.jumbotronFont.FONT[ch];
    for(let j=0;j<7;j++)for(let i=0;i<5;){
      if(!(rows[j]&(16>>i))){i++;continue;}
      const left=i++;
      while(i<5 && (rows[j]&(16>>i)))i++;
      const x=center+(left-2.5)*cell,r=x+(i-left)*cell,y=(3.5-j)*height;
      M.face(g,[[x,y],[x,y-height],[r,y-height],[r,y]].map(([a,b])=>M.pushVert(g,a,b,0)),ink,{emissive:.89});
    }
  };
  // All five impressions of each digit share one mesh per place. Changing
  // the tip reuses those meshes, with no texture or draw call per serial.
  const digits=M.scopedMap();
  const digit=(value,place,wide=false)=>{
    const key=wide?"genesis":place*10+value;
    if(digits.has(key))return digits.get(key);
    const cell=Math.abs(place)%2?.023:.0205;
    const g=M.geometry();
    glyph(g,value,place*3*cell,cell,.027,BL.math.hexToRgb("#ddfbff"));
    const faces=[M.moved(M.turnedX(M.merge(g),-Math.PI/2),0,.301,0)];
    for(let j=0;j<4;j++)faces.push(M.turnedY(M.moved(M.merge(g),0,0,(j+Number(wide))%2?.77:.91),j*Math.PI/2));
    const mesh=M.merge(...faces);mesh.castShadow=false;
    const result=pack(mesh);digits.set(key,result);return result;
  };
  // Opposite edges of adjacent lids carry the same six-character excerpt.
  // Keep the inlay below the skids so it also fits between stored packages.
  const stampZ=.439,stampY=.29,stampX=.115,cell=.0225;
  const bezel=caption=>{
    const letters=M.geometry(),ink=BL.math.hexToRgb(GOLD);
    for(let i=0;i<caption.length;i++)glyph(letters,caption[i],(i-1.5)*.057,.0095,.011,ink);
    const g=M.merge(bevel(.924,.189,.018,.008,"#3b7582",.49),
      M.moved(bevel(.898,.167,.012,.005,enamel,.39),0,0,.006),
      M.moved(letters,-.293,0,.013),
      M.moved(box(.009,.108,.005,"#568da5",.62),-.148,0,.013),
      M.moved(M.turnedZ(box(.036,.036,.008,GOLD,.67),Math.PI/4),.414,0,.011));
    g.castShadow=false;
    return pack(g);
  };
  const hashPlate=M.cached(()=>bezel("HASH")),prevPlate=M.cached(()=>bezel("PREV"));
  const inscription=(plate,z)=>{
    const base=add(plate,z>0?hashPlate():prevPlate(),0,stampY,z);
    base.rotation.x=-Math.PI/2;
    base.visible=false;
    return add(base,null,stampX,0,.013);
  };
  const engrave=(node,hash)=>{
    node.parent.visible=!!hash;
    node.geometry=hash?cut(suffix(hash),cell,"#78deec"):null;
  };
  // Only the assembly pad needs moving letters. All sixteen hex characters
  // share the scene's cache, regardless of how many blocks arrive.
  const hex=M.scopedMap();
  const impression=ch=>{
    if(!hex.has(ch)){
      const g=M.merge(bevel(.087,.151,.015,.006,"#21cfee",.94),
        M.moved(box(.078,.14,.01,"#07445d",.55),0,0,.006),
        M.moved(cut(ch,cell,"#e0ffff"),0,0,.012));
      g.castShadow=false;hex.set(ch,pack(g));
    }
    return hex.get(ch);
  };
  const shipment=(root,lite,wide=false)=>{
    const node=add(root,lite?simpleCargo():cargo(),0,BLOCK_Y);
    const wrap=add(node,straps()),plate=add(node,wide?makePlaques(true):plaques());
    const label=Array.from({length:7},()=>add(plate,null));
    const own=inscription(plate,stampZ),parent=inscription(plate,-stampZ);
    return {node,own,parent,wrap,plate,label,stamp(chain,i){
      const h=chain.heightAt(i),b=chain.headers[i] || BL.pokerEpochs.headers.get(h);
      if(this.number!==h){
        this.number=h;
        const text=h<0?"":String(h);
        for(let j=0;j<label.length;j++)label[j].geometry=j<text.length?digit(+text[j],2*j+1-text.length):null;
      }
      if(this.header===b)return;
      this.header=b;
      engrave(own,b?.id);
      engrave(parent,b?.parent);
    }};
  };
  const build=(root,lite)=>{
    const rail=add(root,null);
    const parcel=shipment(rail,lite);
    // The two pairs of loose ends close over the lid before the finished
    // single-piece straps take over. No overlapping lid faces stay behind.
    const sides=add(parcel.node,makeStraps(true)),bands=[];
    const longBand=bevel(.096,.022,.903,.008,GOLD,.77),shortBand=bevel(.764,.017,.078,.006,GOLD,.77);
    for(const s of [-1,1])for(const k of [-1,1]){
      const length=add(parcel.node,longBand,k*.588,.294);
      const cross=add(parcel.node,shortBand,0,.291,k*.69);
      bands.push({s,length,cross});
    }
    const convey=BL.pokerGlacier.conveyor(rail,lite,BLOCK_Y-tier/2);
    // Strike the parent and block hash excerpts into their own bezels.
    // The fitted type replaces the last moving character on contact.
    const letters=Array.from({length:12},(_,i)=>{
      const n=add(rail,null,stampX+(i%6-2.5)*4*cell,0,pressZ+(i<6?-stampZ:stampZ));
      n.rotation.x=-Math.PI/2;n.visible=false;
      return n;
    });
    const stagger=.067,flight=.39,settled=11*stagger+flight;
    const strike=age=>{
      const t=age-sealed;
      parcel.parent.visible=t>=5*stagger+flight;
      parcel.own.visible=t>=settled;
      for(let i=0;i<letters.length;i++){
        const n=letters[i],u=smooth((t-i*stagger)/flight);
        n.visible=!!n.geometry && t>=i*stagger && t<(i<6?5*stagger:11*stagger)+flight;
        if(!n.visible)continue;
        n.position.y=BLOCK_Y+stampY+.023+.29*(1-u);
        n.glow=1+1.36*u*(1-u);
      }
    };
    let headers=ARCHIVE, source=null, mode="archive", age=Infinity, sounded=false, cycle=0,resting=false,pending=false;
    const bind=()=>{
      parcel.stamp(display,0);
      const b=headers[0];
      for(let i=0;i<letters.length;i++){
        const hash=i<6?b.parent:b.id;
        letters[i].geometry=hash?impression(hash[hash.length-6+i%6].toUpperCase()):null;
      }
    };
    const start=kind=>{mode=kind;age=0;sounded=false;cycle++;};
    const replay=()=>{if(age<resetTime)return false;start("replay");return true;};
    const update=(dt,calm,cue,walker)=>{
      const rows=BL.chain.snapshot.headers;
      if(resting && age===Infinity && (!rows?.length || rows===source))return;
      if(rows?.length && rows!==source){
        const old=headers[0],changed=rows[0].id!==old.id;
        // Finish the current delivery before accepting another linked tip.
        // The existing bounded header history doubles as the arrival queue.
        let next=-1;
        if(changed && source && !calm && !document.hidden && BL.chain.snapshot.headerArrival &&
          (age<resetTime || Date.now()-BL.chain.snapshot.headerSeenAt<15000 || pending)){
          for(let i=0;i<rows.length;i++)if(rows[i].parent===old.id && rows[i].height===old.height+1){
            next=i;break;
          }
        }
        pending=next>=0 && (age<resetTime || next>0);
        if(next<0 || age===Infinity){
          source=next>0?rows.slice(next):rows;headers=source;bind();
          if(next>=0)start("live");
          else if(changed){age=Infinity;mode="tip";}
        }
      }
      // An Ooga already crossing gets right of way. Hold the parcel at the
      // stop until the glass is clear, without advancing the lift or the count.
      if(age<=lowerTime && age+dt>=lowerTime && walker && BL.pokerGlacier.onHatch(walker))age=lowerTime;
      else age+=dt;
      if(calm || age>=resetTime)age=Infinity;
      resting=age===Infinity;
      const form=smooth((age-arrival)/.84);
      // Hold the settled cells until the ribbons start. The sealed mesh
      // replaces them in one frame without a second shell over the top.
      parcel.node.visible=age>=arrival && age<landTime;
      if(parcel.node.visible)route(parcel.node,-1+slots*smooth((age-departTime)/(lowerTime-departTime)));
      parcel.wrap.visible=form===1;
      sides.visible=form>0 && form<1;
      const rise=smooth(form/.52);
      sides.scale.y=rise;
      sides.position.y=(rise-1)*tier/2;
      const along=smooth((form-.41)/.54),across=smooth((form-.51)/.49);
      for(let i=0;i<bands.length;i++){
        const {s,length,cross}=bands[i];
        length.visible=along>0 && form<1;
        length.scale.z=along;length.position.z=s*.903*(1-along/2);
        cross.visible=across>0 && form<1;
        cross.scale.x=across;cross.position.x=s*.764*(1-across/2);
      }
      parcel.plate.visible=age>=sealed-.59;
      for(let i=0;i<parcel.label.length;i++)parcel.label[i].visible=age>=sealed-.52+.075*i;
      strike(age);
      convey(parcel.node,age);
      if(age>=sealed+settled && !sounded && mode!=="tip" && mode!=="archive"){sounded=true;if(cue)cue();}
      if(resting)mode=source?"tip":"archive";
    };
    // The mempool is never part of the numbered inventory. Only the
    // current tip is withheld, and only until its feet touch the rack.
    const display={rail,parcel,replay,update,get deliveryTime(){return age;},
      heightAt(i){return headers[0].height-i;},
      get archiveStart(){return age<landTime?1:0;},get headers(){return headers;},get mode(){return mode;},
      get cycle(){return cycle;},get assembly(){return Math.min(1,age/freezeAt);},get onPad(){return age<arrival;},
      get historical(){return !source;}};
    bind();update(0,true);return display;
  };
  // Present the lid upright. Keep both die surrounds but leave room for
  // the full header fields in place of the usual six-character excerpts.
  const origin=(root,lite)=>{
    const parcel=shipment(root,lite,true);
    parcel.label[0].geometry=digit(0,0,true);
    parcel.own.parent.visible=parcel.parent.parent.visible=true;
    // Long edge along the pedestal, lid toward the aisle. Counterturn
    // the inlays so the header and serial remain upright.
    parcel.node.rotation.z=parcel.node.rotation.y=Math.PI/2;
    parcel.plate.rotation.y=-Math.PI/2;
    parcel.own.parent.position.z=.385;
    parcel.parent.parent.position.z=-.385;
    return parcel;
  };
  BL.pokerIceChain=Object.freeze({build,shipment,grid,tier,origin,genesis,chunk,crystal,finish});
})();
