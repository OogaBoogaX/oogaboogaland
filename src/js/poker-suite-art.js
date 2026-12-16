// B1 salons. The arch, sliding panels and the room behind them use one
// set of materials. A west/east pair instances the same finished meshes.
(()=>{
  "use strict";
  const BL=window.BL,M=BL.models,{sin,cos,PI}=Math,tau=2*PI;
  const width=5.6,height=5.6,half=width/2;
  const rooms=[
    {dz:1,title:"Frost Crown",wall:"#1d435e",silk:"#193951",light:"#d7faff",trim:"#8cc1d6",lamp:[1.31,2.39,2.84]},
    {dz:0,title:"Quantum Relay",wall:"#13222c",silk:"#174946",light:"#93fff5",trim:"#cd9061",lamp:[1.72,2.15,2.31]},
    {dz:-1,title:"Ember Forge",wall:"#25181a",silk:"#662126",light:"#ffd581",trim:"#ce8542",lamp:[3.91,1.65,.68]}
  ];
  const copper="#a75935",nickel="#718590",black="#10141b",coal="#312328",blue="#426c8c";
  const pack=(g,metal=0)=>{
    g.castShadow=false;
    if(metal)g.tintedMetal=metal;
    return BL.pokerMarble.staticMesh(g);
  };
  const box=(x,y,z,w,h,d,color,emissive=.26)=>M.box({w,h,d,color,emissive,offset:{x,y,z}});
  const trim=(x,y,z,w,h,d,color,emissive=.23)=>M.bevelBox({w,h,d,color,emissive,offset:{x,y,z}});
  const bar=(a,b,w,c,e=.37)=>M.beam(...a,...b,w,c,e);
  const turn=(x,y,z,profile,color,segments=12,e=.29)=>M.moved(M.lathe({segments,profile,color,emissive:e}),x,y,z);
  const noise=i=>.5+.5*sin(i*47.13+2.8*cos(i*3.2));
  const crystal=(x,y,z,r,h,a,i)=>{
    const g=M.lathe({segments:6,profile:[[r,0],[.94*r,h*.67],[.66*r,h*.87],[0,h]],
      color:i%3?"#619ec0":"#b6e3ed",emissive:.48});
    return M.moved(M.turnedZ(g,a),x,y,z);
  };
  // Reuse the volcano's flowing material. The three pigment channels are
  // distance across the flow, distance down it and the stream's phase.
  const fall=(g,x,y,z,w,h,phase,lite)=>{
    const n=lite?9:32;
    let last;
    for(let j=0;j<=n;j++){
      const t=j/n,row=[];
      for(let i=0;i<=6;i++){
        const u=i/6,d=u-.5;
        const X=x+w*(d*(.85+.25*noise(phase+j))+.13*sin(phase+t*10)+.08*sin(27*t));
        row.push(M.pushVert(g,X,y+h*(1-t),z+.035*sin(i*3+j)+.22*t**9));
        if(!lite)g.vertexPigment.push(Math.round(u*255),Math.round(t*255),phase);
        if(!last || !i)continue;
        M.face(g,[last[i-1],row[i-1],row[i],last[i]],BL.math.hexToRgb(i===1 || i===6?"#a4250b":"#ff8229"),{emissive:1});
        if(!lite)g.faces[g.faces.length-1].water="magmaFall";
      }
      last=row;
    }
  };
  const molten=()=>{const g=M.geometry();g.vertexPigment=[];return g;};
  const flow=g=>{g.vertexPigment=new Uint8Array(g.vertexPigment);return pack(g);};
  // A bay of the refrigerator, with bundled cooling pipes, insulators
  // and collars. The conductor behind the winding is visible between turns.
  const winding=(parts,x,h,z,r,t,lite)=>{
    parts.push(turn(x,0,z,[[r*.8,0],[r*.8,h]],black));
    for(let i=-2;i<=2;i++)parts.push(turn(x+i*r*.29,0,z+r*.62,[[.043,0],[.043,h]],i%2?nickel:copper,6));
    for(const y of [.12,.47,h*.42,h*.46,h*.86,h-.17]){
      parts.push(turn(x,y,z,[[r,-.1],[r,.02],[r*.94,.08],[0,.08]],nickel),
        turn(x,y,z,[[r+.015,-.054],[r+.015,-.028]],t.light,12,.93));
    }
    const count=lite?7:14;
    for(let j=0;j<count;j++){
      const y=h*(.5+.32*j/count);
      parts.push(turn(x,y,z,[[r*.85,-.04],[r*.96,0],[r*.89,.055]],j%3?copper:t.trim,12));
    }
  };
  // Extruded arch stones, with the top of the mouth exactly at the lintel.
  const arch=(parts,r,w,z,d,c,e,n,rough)=>{
    const at=(i,R)=>[R*cos(i*PI/n),height-half+R*sin(i*PI/n)];
    for(let i=0;i<n;i++){
      const outer=j=>at(j,r+w+rough*noise(j));
      parts.push(M.moved(M.prism([at(i,r),outer(i),outer(i+1),at(i+1,r)],d,c,e),0,0,z));
    }
  };
  // The spill starts under a broken basalt ledge. Its backlit cleft
  // hides the straight edge of the animated sheet at each spring.
  const spring=(parts,g,x,y,z,w,h,phase,lite)=>{
    fall(g,x,y,z,w,h,phase,lite);
    const lip=y+h;
    parts.push(trim(x,lip+.07,z-.12,w*1.64,.45,.38,black),
      box(x,lip-.054,z+.08,w*1.1,.12,.08,"#ff8b23",.96));
    for(let j=-2;j<=2;j++){
      const d=.09+.23*noise(phase+j);
      parts.push(turn(x+w*.32*j,lip-d,z+.16,[[0,0],[.22*w,.09],[.25*w,.45+d],[0,.55+d]],j%2?coal:black,6));
    }
  };
  // A small tapered inset in the crown. The room number stays fixed
  // while the shackle clears the right socket on an available room.
  const keystone=t=>{
    const plate=(w,b,y,d,z,c)=>M.moved(M.prism([[-b,-.36+y],[b,-.36+y],
      [w,.98-y],[-w,.98-y]],d,c,.46),0,0,z);
    return pack(M.merge(plate(.54,.34,0,.34,-.15,t.trim),plate(.516,.316,.024,.03,.027,black)));
  };
  const number=(id,t)=>{
    const cell=.106,word=BL.poolModels.carve("P"+(id+1),{joined:true,cell,color:t.light,emissive:.86});
    return pack(M.moved(word.geometry,cell-word.width/2,.62+2*cell,-.085));
  };
  const lock=(t,shut)=>{
    const color=shut?"#fa8961":t.light,tip=shut?.066:.126;
    const loop=M.tube({path:u=>({x:-.133*cos(u*PI),y:tip+.133*sin(u*PI),z:.075}),
      radius:()=>.027,rings:12,segments:6,colorFn:()=>color,emissive:.78});
    return pack(M.merge(loop,
      bar([-.133,-.04,.075],[-.133,tip,.075],.052,color,.78),
      bar([.133,shut?-.04:.084,.075],[.133,tip,.075],.052,color,.78),
      trim(0,-.132,.079,.47,.276,.072,t.trim,.58),
      trim(0,-.132,.117,.42,.235,.026,color,.72),
      M.moved(M.turnedX(turn(0,0,0,[[.046,0],[.046,.015],[0,.015]],black,12),PI/2),0,-.108,.128),
      box(0,-.16,.132,.041,.083,.016,black)));
  };
  const entrance=(t,lite)=>{
    const parts=[],g=molten(),ice=t.dz===1,ember=t.dz===-1,n=lite?16:36;
    const skin=ice?blue:ember?coal:black;
    // Set the back of the arch and its roots on the outer skin, clear
    // of both the moving panels and the neighbouring room's lining.
    arch(parts,half,ice?1.1:.78,.32,.42,skin,.31,n,!t.dz?0:.6);
    if(!ice){
      arch(parts,half+.08,.15,.56,.13,ember?"#733527":nickel,.35,n,0);
      arch(parts,half+.25,.038,.54,.04,ember?"#ff9b39":t.light,.98,n,0);
    }
    for(const k of [-1,1]){
      const x=k*(half+.49);
      parts.push(trim(x,1.49,.31,.99,3.02,.4,skin));
      if(ice){
        for(let j=0;j<13;j++){
          const f=noise(j+k*4),a=j*.117;
          parts.push(crystal(k*(half+.45+.19*j),-.07,.36+.35*f,.24+.17*f,(5.7-j*.35)*(.52+.46*f),-k*(.04+.18*f),j),
            crystal(k*3.58*cos(a),2.8+3.58*sin(a),.55,.44,1.1+1.68*f,k*(a-PI*.5),j));
        }
      }else if(ember){
        for(let j=0;j<11;j++){
          const f=noise(j+k),h=(6.56-.36*j)*(.57+.55*f);
          parts.push(turn(x+k*.27*j,-.05,.47+.24*f,[[.36,0],[.32,h-.18],[.25,h],[0,h]],j%2?coal:"#45272a",6));
        }
        spring(parts,g,x,.04,.98,.47,4.27,k<0?25:170,lite);
        parts.push(turn(x,0,.91,[[.74,0],[.85,.24],[.81,.33],[0,.33]],black,10),
          turn(x,.34,.91,[[.66,0],[0,0]],"#ff8925",12,1));
      }else{
        winding(parts,x,4.71,.49,.37,t,lite);
        for(let i=0;i<4;i++){
          const u=x+k*(.62+i*.14),h=4.71-.26*i;
          parts.push(bar([u,.14,.51],[u,h,.51],.086,i%2?t.trim:nickel),
            bar([u,h,.51],[k*(half-.14),h+.84,.51],.084,copper));
        }
        for(let j=0;j<8;j++)parts.push(box(k*(half+.08),.17+j*.35,.55,.061,.28,.06,t.light,.91));
      }
    }
    if(!t.dz)for(let j=0;j<29;j++){
      const a=PI*j/28;
      parts.push(M.moved(M.turnedZ(trim(0,0,0,.23,.36,.25,j%4?nickel:t.trim),a),3.37*cos(a),half+3.37*sin(a),.5));
    }
    const stone=g=>ice?BL.pokerGlacier.layered(g,lite):pack(g,!t.dz?.48:0);
    // The backing and ribs both travel within ±6 cm of the centreline.
    const panels=[trim(0,height/2,-.02,half,height-.03,.08,skin)];
    if(!ice)for(let i=0;i<7;i++)panels.push(trim((i-3)*.391,height/2,.037,.36,height-.2,.046,i%2?t.wall:skin));
    return {frame:stone(M.merge(...parts)),leaf:stone(M.merge(...panels)),fall:ember?flow(g):null};
  };
  // The lining faces local +Z. Keep the arch at its real width on both
  // lengths of wall, with room behind the lining for the sliding leaves.
  const backing=(parts,span,door,c)=>{
    if(!door){parts.push(box(0,6.3,0,2*span,12.6,.08,c));return;}
    parts.push(box(0,9.1,0,2*span,7,.08,c));
    for(const k of [-1,1])parts.push(box(k*(span+half)/2,half,0,span-half,height,.08,c));
  };
  // Fractured strata rise from the sill and fold back over the ceiling.
  // Use the same cuts for both rocks, with cooler, broader faces in ice.
  const strata=(parts,span,door,ice,lite)=>{
    const g=M.geometry(),n=lite?12:26;
    const colors=(ice?["#21436a","#315b80","#436f98","#709fc0"]:["#1b1118","#382028","#502529","#77312a"]).map(BL.math.hexToRgb);
    const cut=(a,b,c,i)=>M.face(g,[a,b,c],colors[i],{emissive:.46});
    const fold=(start,end,base)=>{
      let last;
      for(let j=0;j<=n;j++){
        const x=start+(end-start)*j/n,f=noise(x+base),row=[];
        for(let i=0;i<=8;i++){
          const seed=i*43+x,r=noise(seed),u=i/8,edge=j===0 || j===n;
          const v=base+(12.6-base)*u;
          const X=edge?x:x+(noise(seed+8)-.5)*.54*(end-start)/n;
          const y=v+(i===0 || i===8?0:(r-.5)*.77*(1-base/12.6));
          const ridge=.5+.5*cos(x*1.53+y*.49+1.8*f);
          row.push(M.pushVert(g,X,y,.08+(.12+.26*ridge)*noise(seed+7)+.19*(2*u-1)**4));
          if(!last || !i)continue;
          const a=last[i-1],b=row[i-1],c=row[i],d=last[i];
          cut(a,b,c,Math.floor(3*r));cut(a,c,d,Math.floor(3.99*noise(seed+5)));
        }
        last=row;
      }
    };
    if(door){
      fold(-span,-half,0);fold(half,span,0);fold(-half,half,height);
    }else fold(-span,span,0);
    parts.push(g);
  };
  const frost=(parts,span,door,lite)=>{
    // Layered fans and fine rime follow the shoulders of the carved bay.
    for(const k of [-1,1]){
      for(let j=0;j<15;j++){
        const u=j/14,x=k*(span-.61-u*(span-4.63)),r=noise(x);
        parts.push(crystal(x,0,.32,.27+.18*r,(.96+.84*r)*(1+2.75*(1-u)**2),k*.21*r,j),
          crystal(x,12.54,.43,.39+.23*r,2+3.48*(1-u)**2+2*noise(j+k),PI-k*.14,j+1));
      }
      const edge=[[k*3.7,9.65,.34],[k*(span-.55),7.14,.34]];
      parts.push(BL.pokerIce.icicles(edge,23,1.51,82+k,lite));
      for(let i=0;i<3;i++){
        const x=span-.69-i*.47;
        parts.push(BL.pokerIce.frostFern([[k*x,.21,.63],[k*(x-.54),2.2,.61],
          [k*(x-1.26),3.5,.55],[k*(x-1.47),4.14,.52]],.31,51+i));
      }
    }
    if(door){
      arch(parts,half,.82,.41,.46,blue,.49,lite?12:32,.32);
      for(const k of [-1,1])for(let j=0;j<4;j++)
        parts.push(crystal(k*(3.16+.24*j),0,.45,.29,4.1-.51*j,-k*.04,j));
    }else if(span<10){
      // The cut crystal at the head of the table grows from six seams.
      for(let j=0;j<12;j++){
        const a=tau*j/12;
        parts.push(crystal(.54*sin(a),4.97+.54*cos(a),.48,j%2?.34:.49,j%2?2.18:3.03,-a,j));
      }
      // Keep the fine edges out of the shell's photo projection. Each
      // branch has a pale bevel on one side and a darker return.
      const p=BL.pokerGalleryArt.panel();
      for(let j=0;j<12;j++){
        const a=tau*j/12,len=j%2?2.42:3.36;
        const ray=(d,b=0)=>p.radial(0,4.97,d,d,a+b);
        p.pane(.99,"#224c76",.52,ray(.1),ray(1.49,-.23),ray(len));
        p.pane(.99,"#428bb0",.51,ray(.1),ray(len),ray(1.49,.23));
        p.gem(...ray(len+.17),.043,.106,1,"#a4edff");
        if(j%2)continue;
        const start=ray(.34),tip=ray(3.05);
        for(const k of [-1,1]){
          const edge=ray(1.86,.071*k);
          p.pane(1.01,k<0?"#75c1df":"#d6faff",.77,start,edge,tip);
          for(const d of [1.12,1.87]){
            const root=ray(d),b=ray(d+.41,.36*k);
            p.pane(1.02,"#7abbde",.74,root,ray(d+.2),b);
            p.stroke(root,b,.038,1.03,"#d6faff");
          }
          p.stroke(edge,tip,.031,1.04,"#e6fdff");
          p.pane(1.05,k<0?"#5da8cb":"#c2efff",.87,[0,4.97],ray(.48),ray(.32,k*PI/6));
        }
      }
      return [BL.pokerGlacier.layered(M.merge(...parts),lite),pack(p.g)];
    }else{
      for(let j=-8;j<=8;j++){
        const h=1.4+1.7*cos(j*.52)**2;
        parts.push(crystal(j*.57,0,.3,.49,h,.28*sin(j),j),
          crystal(j*.57,12.52,.26,.54,h+1.91,PI+.2*sin(j),j+1));
      }
    }
    return [BL.pokerGlacier.layered(M.merge(...parts),lite)];
  };
  const forge=(parts,span,door,lite)=>{
    // Cascades break through the overhang at different heights. Bake heat
    // into the adjacent basalt using the volcano's own material.
    const vents=door?[[-5.57,.41,4.6],[5.48,.53,5.16]]:span>10?
      [[-8.7,.87,6.68],[-6.96,.34,5.61],[4.27,.44,5.29],[6.19,1.17,8.43]]:
      [[-4.89,.46,5.3],[-.86,1.25,8.17],[.51,.41,7.68],[4.14,.69,6.81]];
    const g=molten(),n=Math.ceil(span/.54);
    for(let i=-n;i<=n;i++){
      const x=i*(span-.44)/n,f=noise(i+span),r=.34+.12*f;
      if(door && Math.abs(x)<half+r)continue;
      const h=1.73+1.18*cos(1.43*x)+1.49*f,top=6.08+2.6*noise(x+2);
      parts.push(turn(x,0,.27,[[r,0],[r*.94,.63*h],[.73*r,h],[0,h+.14]],coal,6),
        turn(x,top,.34,[[0,0],[r,.43],[r*.94,12.58-top]],black,6));
    }
    if(door)arch(parts,half,.75,.38,.41,coal,.29,lite?14:32,.43);
    for(const [x,w,h] of vents){
      const phase=Math.round(112+10*x);
      fall(g,x,.12,.81,w,h,phase,lite);
      // Follow the lip across the rock, then flare the sheet where it
      // pools between the hot stones. Both surfaces share the flow shader.
      for(const foot of [false,true]){
        let a,b;
        for(let i=0;i<=16;i++){
          const u=i/16,s=2*u-1,X=x+s*(foot?w+.48:.79*w);
          const y=foot?.14+.044*noise(X):h+.09-.12*s*s;
          const z=foot?1.26-.29*s*s:.88;
          const c=M.pushVert(g,X,y,z),d=M.pushVert(g,X,y+(foot?.09:.23+.14*noise(X)),.35);
          if(!lite)g.vertexPigment.push(255*u,foot?255:18,phase,255*u,foot?235:0,phase);
          if(i){
            M.face(g,[a,c,d,b],BL.math.hexToRgb("#ff7921"),{emissive:1});
            if(!lite)g.faces[g.faces.length-1].water="magmaFall";
          }
          a=c;b=d;
        }
      }
      for(let j=-4;j<=4;j++){
        const r=.22+.16*noise(phase+j),u=x+j*.32*w;
        parts.push(turn(u,0,1.19,[[r,0],[r*.79,.05+.12*noise(j)],[0,.13]],coal,6),
          turn(u,h+.24+.16*noise(u),.72,[[0,0],[r,.16],[r*.84,1.34],[0,1.63]],black,6));
      }
    }
    // Interlocking spurs frame the vents and carry their heat across the
    // face of the wall. Taper their feet into the cooling rock at deck level.
    for(const [x,w,h] of vents)for(const k of [-1,1]){
      const u=x+k*(w*.65+.43);
      for(let i=0;i<3;i++){
        const X=u+k*i*.33,H=h*(.34+.23*noise(i+x+k)),r=.23+.09*noise(X);
        parts.push(turn(X,0,.55,[[r,0],[r*.94,H*.72],[.65*r,H],[0,H+.17]],coal,6),
          turn(X,h+.46+.33*i,.57,[[0,0],[r,.11],[r*1.13,4.6]],coal,6));
      }
    }
    const rock=M.merge(...parts);
    if(!lite){
      const v=rock.verts,p=rock.vertexPigment=new Uint8Array(v.length);
      for(let i=0;i<v.length;i+=3){
        let d=9;
        for(const [x,w,h] of vents)d=Math.min(d,Math.hypot(Math.max(0,Math.abs(v[i]-x)-w*.48),Math.max(0,v[i+1]-h)));
        p[i]=Math.round(36+216*Math.exp(-d*1.29));
        p[i+1]=Math.round(94+145*noise(v[i]+v[i+1]*.21));
      }
      for(const f of rock.faces)f.water="basalt";
    }
    return [pack(rock),flow(g)];
  };
  // Machined copper cooling circuits feed a recessed ceramic iris.
  const relay=(parts,span,door,t,lite)=>{
    const p=BL.pokerGalleryArt.panel(),cy=4.84;
    for(const k of [-1,1]){
      const edge=span-1.13;
      // Recess the wiring in dark ceramic flutes. Vented copper caps
      // terminate the two runs where they meet the ceiling ribs.
      const start=door?3.4:0,end=edge-3.25;
      for(let i=0;i<8;i++){
        const w=(end-start)/8,x=k*(start+w*(i+.5));
        parts.push(trim(x,5.15,.079,w-.027,9.61,.072,i%2?"#10212b":"#122630",.36));
      }
      for(const y of [1.07,8.97]){
        const x=k*(edge-1.32);
        parts.push(trim(x,y,.67,3.88,.68,.26,t.wall,.42));
        for(let i=-7;i<=7;i++)parts.push(trim(x+i*.236,y,.82,.141,.47,.084,i%4?nickel:t.trim,.56));
      }
      for(const y of [.73,9.66])parts.push(box(k*(edge-1.32),y,.8,3.81,.038,.057,t.light,.86));
      for(let j=0;j<3;j++){
        const x=k*(edge-j*1.32);
        parts.push(trim(x,6.19,.07,1.27,12.34,.18,t.wall),
          trim(x,5.25,.19,1.12,10.35,.16,black));
        if(j!==1)winding(parts,x,9.67-j*.63,.47,.37,t,lite);
        else for(let i=0;i<11;i++){
          const y=1.35+.73*i;
          parts.push(trim(x,y,.26,1.07,.61,.19,"#243441"),box(x,y+.16,.36,.82,.027,.022,nickel));
          for(let m=0;m<5;m++)p.gem(x-.31+.15*m,y-.073,.039,.046,.37,noise(i*5+m)>.54?t.light:t.trim);
        }
      }
      for(let j=0;j<7;j++){
        const y=cy+(j-3)*.39,x=door?Math.sqrt(3.32**2-(y-half)**2):2.53;
        const bend=(door?4.32:2.94)+.09*Math.abs(j-3),Y=y+.35*(j-3);
        const route=[[k*x,y],[k*bend,y],[k*(bend+Math.abs(Y-y)),Y],[k*end,Y]];
        for(let i=1;i<route.length;i++){
          if(i===2 && j===3)continue;
          p.stroke(route[i-1],route[i],.105,.19,copper,.54);
          p.stroke(route[i-1],route[i],.027,.202,j%3?t.trim:t.light,.89);
        }
        p.ring(k*end,Y,.093,.093,.22,t.light,.94,8);
      }
      for(const y of [.32,.57,9.95,10.24]){
        const start=door && y<1?half+.3:0;
        parts.push(trim(k*(span+start)/2,y,.47,span-start,.13,.17,copper));
      }
    }
    if(door){
      arch(parts,half,.61,.21,.29,t.wall,.4,32,0);
      arch(parts,half+.07,.18,.4,.12,t.trim,.54,32,0);
      arch(parts,half+.28,.043,.39,.084,t.light,.93,32,0);
      for(const k of [-1,1])for(const [x,w,z,d,c] of [[.31,.62,.21,.29,t.wall],[.16,.18,.4,.12,t.trim],[.3,.043,.39,.084,t.light]])
        parts.push(trim(k*(half+x),half/2,z,w,half,d,c,.68));
    }else{
      const bezel=(r,z,w,c)=>parts.push(M.moved(M.turnedX(turn(0,0,0,
        [[r-w,0],[r,0],[r,.11],[r-.061,.18],[r-w,.18],[r-w,0]],c,lite?24:60,.44),PI/2),0,cy,z));
      bezel(3.23,.1,.38,nickel);bezel(2.91,.25,.26,copper);bezel(1.31,.31,.28,t.trim);
      p.ring(0,cy,2.68,2.68,.29,"#071421",.49);
      for(let j=0;j<36;j++){
        const a=tau*j/36,b=a+.12;
        const at=(r,u)=>p.radial(0,cy,r,r,u);
        p.pane(.31,j%3?"#21404d":"#39515c",.44,at(1.18,a),at(2.68,a+.48),at(2.68,b+.48),at(1.18,b));
        p.stroke(at(2.96,a),at(j%3?3.05:3.18,a),.042,.296,j%3?black:t.light);
      }
      for(const r of [.99,1.41,2.56,2.62])p.ring(0,cy,r,.035,.5,t.light,.96);
      for(let j=0;j<3;j++){
        const a=j*PI/3;
        const point=u=>[.92*sin(u)*cos(a)-.35*cos(u)*sin(a),cy+.92*sin(u)*sin(a)+.35*cos(u)*cos(a)];
        for(let i=0;i<32;i++){
          p.stroke(point(i*tau/32),point((i+1)*tau/32),.038,.51+j*.008,t.trim,.94);
        }
      }
      p.ring(0,cy,.18,.18,.55,t.light,1,12);
    }
    return [pack(M.merge(...parts,p.g),.42)];
  };
  const lining=(t,span,door,lite)=>{
    const parts=[];
    backing(parts,span,door,t.dz===1?blue:t.dz?coal:black);
    if(!t.dz)return relay(parts,span,door,t,lite);
    strata(parts,span,door,t.dz===1,lite);
    return t.dz===1?frost(parts,span,door,lite):forge(parts,span,door,lite);
  };
  // The lining sits just under the gallery's lens array. Keep the middle
  // of the floor flat, including the strip under the rug and both sills.
  const lid=10.42;
  const surfaces=(t,door,shoreAt,lite)=>{
    const ember=t.dz<0,rock=M.geometry(),detail=M.geometry();
    const n=ember?(lite?20:48):12,m=ember?(lite?16:36):8;
    const seed=BL.math.mulberry32(5421),pigment=[],fault=[],widths=[];
    const paint=(g,ids,c,e)=>M.face(g,ids,BL.math.hexToRgb(c),{emissive:e});
    for(const roof of [false,true]){
      const h=roof?lid:.012,sign=roof?-1:1;
      // Interpolate the same fissure across neighbouring triangles, even
      // on the sloped roof. A darker rind surrounds the narrow orange core.
      const fracture=(a,b,c,color)=>{
        paint(rock,[a,b,c],color,.63);
        if((fault[a]<0)===(fault[b]<0)){
          if((fault[b]<0)===(fault[c]<0))return;
          [a,b,c]=[c,a,b];
        }else if((fault[a]<0)===(fault[c]<0))[a,b,c]=[b,c,a];
        if(!widths[a] && !widths[b] && !widths[c])return;
        const v=rock.verts;
        const at=(i,offset,depth)=>{
          const s=fault[a]/(fault[a]-fault[i]);
          const k=s+offset*(widths[a]+s*(widths[i]-widths[a]))*s*(1-s);
          return M.pushVert(detail,v[a*3]+k*(v[i*3]-v[a*3]),
            v[a*3+1]+k*(v[i*3+1]-v[a*3+1])+sign*depth,v[a*3+2]+k*(v[i*3+2]-v[a*3+2]));
        };
        const seam=(w,y,tint)=>paint(detail,[at(b,-w,y),at(b,w,y),at(c,w,y),at(c,-w,y)],tint,.95);
        seam(.22,.004,"#bc360c");
        seam(.071,.007,"#ff9931");
      };
      let last;
      for(let j=0;j<=n;j++){
        const z=24*j/n-12,out=shoreAt(z),left=Math.min(door,out),right=Math.max(door,out),row=[];
        for(let i=0;i<=m;i++){
          const edge=!i || i===m || !j || j===n;
          const x=i===0?left:i===m?right:16*i/m-8;
          const X=x+(ember && !edge?(seed()-.5)*.29:0);
          const Z=z+(ember && !edge?(seed()-.5)*.31:0);
          const r=Math.hypot(X,Z*.81);
          const wave=sin(1.52*X+.73*Z)+.73*cos(1.87*Z-X);
          const band=Math.max(0,Math.min(1,(r-4.8)/3.5));
          const f=sin(.93*X+.54*Z+1.02*sin(1.35*Z))+.42*wave+.61*(seed()-.5);
          const heat=.105+.024*wave+band*(.08+.57*Math.exp(-Math.abs(f)*1.63));
          const relief=roof && ember?(.29+.18*wave+.41*seed())*band:0;
          const v=M.pushVert(rock,X,h-Math.max(0,relief),Z);
          if(ember){
            fault.push(f);
            widths.push(Math.max(0,band-.21)*(.35+1.32*seed()));
            if(!lite)pigment.push(Math.round(248*heat),Math.round(95+157*seed()),0);
          }
          row.push(v);
          if(!j || !i)continue;
          const a=last[i-1],b=last[i],c=row[i],d=row[i-1];
          if(ember){
            const color=heat>.44?"#5a2924":"#321e23";
            if(roof){fracture(a,b,d,color);fracture(d,b,c,color);}
            else{fracture(a,d,b,color);fracture(d,c,b,color);}
          }else{
            paint(rock,roof?[a,b,c,d]:[a,d,c,b],"#08121c",.34);
            // Fold a narrow polished edge around each gunmetal panel.
            const corners=roof?[a,b,c,d]:[a,d,c,b],p=rock.verts;
            const inset=(id,k,y)=>M.pushVert(detail,p[id*3]+k*((p[a*3]+p[c*3])/2-p[id*3]),
              h+sign*y,p[id*3+2]+k*((p[a*3+2]+p[c*3+2])/2-p[id*3+2]));
            const rim=corners.map(id=>inset(id,.013,.001)),plate=corners.map(id=>inset(id,.04,.006));
            for(let l=0;l<4;l++){
              const k=(l+1)%4;
              paint(detail,[rim[l],rim[k],plate[k],plate[l]],l<2?"#354e5b":"#162a37",.39);
            }
            paint(detail,plate,(i+j)%2?"#142934":"#162b37",.44);
          }
        }
        last=row;
      }
    }
    if(ember && !lite){
      rock.vertexPigment=new Uint8Array(pigment);
      for(const f of rock.faces)f.water="basalt";
    }
    return [pack(rock),pack(detail,ember?0:.38)];
  };
  // A dial outside the oval rug echoes the suspension rings. Long traces
  // run out under the four banks of coils on the relay walls.
  const inlay=t=>{
    const p=BL.pokerGalleryArt.panel(),ember=t.dz<0;
    const pt=(a,r)=>p.radial(0,0,5.11*r,3.88*r,a);
    const n=96;
    for(let i=0;i<n;i++){
      const a=tau*i/n,b=tau*(i+1)/n;
      for(const r of [1,1.074])p.pane(.021,t.trim,.73,pt(a,r),pt(a,r+.009),pt(b,r+.009),pt(b,r));
      if(i%8<6)p.pane(.022,ember?"#ea742b":t.light,.67,pt(a,1.034),pt(a,1.044),pt(b,1.044),pt(b,1.034));
      else if(i%8===7)p.gem(...pt(a,1.039),.065,.065,.023,t.light,.95);
    }
    if(!ember)for(const sx of [-1,1])for(const sy of [-1,1]){
      for(let i=0;i<3;i++){
        const start=pt(.82-i*.046,1.09),x=5.11+.23*i,z=6.58-.23*i;
        const route=[start,[x,start[1]+x-start[0]],[x,z],[x+1.13,z+1.13],[x+1.13,11.81]];
        for(const a of route){a[0]*=sx;a[1]*=sy;}
        for(let j=1;j<route.length;j++)p.stroke(route[j-1],route[j],.045,.022,i===1?t.light:t.trim,.72);
        for(const a of [route[0],route[2]])p.ring(...a,.083,.052,.025,t.light,.9,10);
      }
    }
    return pack(M.turnedX(p.g,-PI/2));
  };
  // The chandelier hangs from a stepped oculus. The dark throat hides
  // the shared ice fixture above it, including the lit glass in its centre.
  const crown=t=>{
    const ember=t.dz<0,parts=[],segments=ember?12:48;
    const rim=(r,w,h,c,e)=>parts.push(turn(0,0,0,
      [[r-w,0],[r-w,-h+.045],[r-w+.052,-h],[r-.04,-h],[r,-h+.045],[r,0]],c,segments,e));
    rim(2.17,.18,.27,t.trim,.48);rim(2.67,.12,.21,t.trim,.48);
    rim(3.21,.21,.31,t.trim,.51);rim(3.51,.14,.18,t.light,.92);
    rim(4.13,.41,.36,ember?coal:nickel,.46);rim(4.21,.08,.23,t.trim,.75);
    const edgeX=7.41,edgeZ=11.46;
    if(!ember)for(const k of [-1,1]){
      for(const [d,w,c] of [[0,.24,t.wall],[.21,.055,t.trim]]){
        parts.push(box(k*(edgeX+d),-.12,0,w,.26,2*(edgeZ+d),c,.48),
          box(0,-.12,k*(edgeZ+d),2*(edgeX+d)-w,.26,w,c,.48));
      }
    }
    for(let j=0;j<24;j++){
      const a=j*tau/24,s=sin(a),c=cos(a);
      const end=Math.min(edgeX/Math.abs(s),edgeZ/Math.abs(c));
      const at=(r,y)=>[s*r,y,c*r];
      if(ember){
        const r=4.1+noise(j)*.6;
        parts.push(turn(...at(r,-.54+.17*sin(j)),[[0,0],[.54,.12],[.68,.9]],j%3?coal:"#583229",6,.42));
      }else{
        parts.push(bar(at(3.51,-.08),at(end,-.08),.19,t.wall,.41),
          bar(at(4.19,-.18),at(end,-.18),.041,j%3?copper:t.light,.8));
        for(const r of [4.57,6.61])parts.push(turn(...at(r,-.22),[[0,0],[.13,0],[.18,.13]],t.trim,8,.71));
      }
    }
    return pack(M.merge(...parts),ember?.16:.47);
  };
  // Space places by travel along the oval, starting at the far end.
  // The same normals face the upholstery, the rail markers and the walk blocks.
  const aRail=3.04,bRail=2.07;
  const seats=(()=>{
    const n=512,arc=new Float64Array(n+1),out=[];
    for(let j=1;j<=n;j++){
      const a=(j-.5)*tau/n;
      arc[j]=arc[j-1]+Math.hypot(aRail*cos(a),bRail*sin(a));
    }
    for(let i=0,j=1;i<BL.pokerRules.SUITE_SEATS;i++){
      const d=arc[n]*i/BL.pokerRules.SUITE_SEATS;
      while(arc[j]<d)j++;
      const a=(j-1+(d-arc[j-1])/(arc[j]-arc[j-1]))*tau/n;
      const x=aRail*sin(a),z=-bRail*cos(a),yaw=Math.atan2(-x/(aRail*aRail),-z/(bRail*bRail));
      out.push({x:x-.47*sin(yaw),z:z-.47*cos(yaw),yaw,railX:x,railZ:z});
    }
    return out;
  })();
  // The crest is woven into the centre of the cloth and repeated in
  // miniature on the back of every chair.
  const crest=(t,r)=>{
    const p=BL.pokerGalleryArt.panel(),c=t.trim;
    const line=(x,y,u,v)=>p.stroke([r*x,r*y],[r*u,r*v],.075*r,.002,c,.74);
    if(t.dz>0){
      for(let i=0;i<6;i++){
        const a=i*tau/6,x=sin(a),y=cos(a);
        line(0,0,x,y);
        for(const k of [-1,1])line(.48*x,.48*y,.72*x+k*.22*y,.72*y-k*.22*x);
      }
      p.gem(0,0,.17*r,.24*r,.004,t.light);
    }else if(!t.dz){
      p.ring(0,0,.68*r,.09*r,.001,c,.73,24);
      for(let i=0;i<8;i++){
        const a=i*tau/8;
        line(.67*sin(a),.67*cos(a),sin(a),cos(a));
      }
      p.ring(0,0,.26*r,.26*r,.003,t.light,.9,12);
    }else{
      p.pane(.001,c,.8,[0,r],[-.56*r,-.21*r],[0,-.95*r],[.56*r,-.21*r]);
      p.gem(0,-.18*r,.39*r,.58*r,.003,t.wall,.52);
      p.gem(0,-.24*r,.19*r,.35*r,.005,t.light);
    }
    return p.g;
  };
  const table=(t,lite)=>{
    const ice=t.dz>0,ember=t.dz<0,parts=[],band=ice?"#83dbfc":ember?"#ff611b":t.light;
    const leather=ice?"#35658a":ember?"#8c3030":"#193740";
    const n=lite?40:80;
    const oval=(profile,c,e=.38,k=n)=>{
      const g=turn(0,0,0,profile,c,k,e);
      for(let i=0;i<g.verts.length;i+=3)g.verts[i]*=aRail/bRail;
      parts.push(g);
    };
    const strip=(r,y,h,c,e)=>oval([[r,y],[r,y+h]],c,e);
    // A stepped foot, recessed light and a faceted drum under the apron.
    const sides=ice?12:ember?8:24;
    oval([[1.3,.027],[1.3,.085],[1.24,.13],[.96,.14],[.83,.23],[1.08,.52],[1.48,.59]],t.wall,.38,sides);
    for(const [r,y] of [[1.31,.072],[.98,.136],[1.11,.51]])oval([[r,y],[r,y+.033]],t.trim,.61,sides);
    oval([[.864,.222],[.897,.26]],band,.92,sides);
    oval([[.94,.53],[1.93,.56],[2.06,.625],[2.06,.74],[1.88,.77],[0,.77]],black);
    strip(2.067,.64,.023,t.trim,.63);
    strip(2.07,.698,.024,band,.91);
    oval([[1.92,.743],[2.077,.743],[2.113,.784],[2.113,.86],[2.082,.912],
      [1.96,.912],[1.924,.883],[1.902,.809],[1.902,.76]],leather,.55);
    strip(2.117,.807,.014,t.trim,.72);
    // Stitch a fine line around the inside edge of the leather.
    oval([[2.002,.915],[1.989,.915]],t.trim,.61);
    oval([[1.93,.783],[0,.783]],t.silk,.54);
    for(const [r,w] of [[1.47,.014],[1.51,.006],[1.84,.009]])oval([[r,.788],[r-w,.788]],t.trim,.67);
    for(const s of seats){
      const x=s.railX,z=s.railZ;
      parts.push(M.moved(M.turnedY(trim(0,0,0,.194,.014,.092,t.trim,.68),s.yaw),x,.914,z),
        M.moved(M.turnedY(box(0,0,0,.12,.008,.034,band,.96),s.yaw),x,.925,z));
    }
    parts.push(M.moved(M.turnedX(crest(t,.42),-PI/2),0,.79,0));
    return pack(M.merge(...parts));
  };
  const chair=t=>{
    const ice=t.dz>0,ember=t.dz<0,parts=[];
    const velvet=ice?"#386a94":ember?"#97343b":"#216369";
    const frame=ice?"#264661":ember?"#451b20":"#122231";
    if(t.dz){
      for(const k of [-1,1])for(const j of [-1,1]){
        parts.push(bar([k*.353,.04,j*.29],[k*.31,.35,j*.224],.084,frame),
          turn(k*.353,.014,j*.29,[[.059,0],[.059,.079],[.049,.094]],t.trim,8,.57));
      }
    }else{
      parts.push(turn(0,.02,0,[[.36,0],[.36,.062],[.28,.095],[.135,.11],[.135,.26],[.32,.31]],black,12),
        turn(0,.02,0,[[.366,.046],[.366,.068]],t.light,12,.86),
        turn(0,.02,0,[[.15,.13],[.15,.19]],t.trim));
    }
    parts.push(trim(0,.31,0,.89,.13,.79,frame),trim(0,.371,0,.873,.029,.778,t.trim,.59),
      trim(0,.436,.025,.817,.145,.739,velvet,.47));
    // Wrap the back and its piping in one continuous sweep. The upholstery
    // sits inside it in nine narrow flutes, clear of the padded armrests.
    const back=M.geometry(),rim=BL.math.hexToRgb(t.trim),shell=BL.math.hexToRgb(frame);
    let last;
    for(let j=-9;j<=9;j++){
      const u=j/9,a=u*1.45,x=.412*sin(a),z=-.44+.355*(1-cos(a));
      const top=ice?1.47-.58*Math.abs(u):ember?1.37-.47*u*u:1.32-.44*Math.max(0,2*Math.abs(u)-1);
      const v=(d,h)=>M.pushVert(back,x-d*sin(a),h,z+d*cos(a));
      const row=[v(-.075,.31),v(-.075,top-.057),v(-.082,top-.035),v(-.052,top),
        v(.049,top),v(.078,top-.04),v(.078,.31)];
      if(last)for(let i=1;i<row.length;i++){
        const edge=i>=2 && i<=5;
        M.face(back,[last[i-1],last[i],row[i],row[i-1]],edge?rim:shell,{emissive:edge?.67:.42});
      }
      if(j===-9 || j===9)M.face(back,j<0?row.slice().reverse():row,shell,{emissive:.4});
      if(!(j%2))parts.push(M.moved(M.turnedY(trim(0,(top+.41)/2,.082,.128,top-.51,.099,velvet,.52),-a),x,0,z));
      last=row;
    }
    parts.push(back);
    for(const k of [-1,1])parts.push(trim(k*.399,.58,.038,.13,.42,.54,frame),
      trim(k*.399,.751,.043,.143,.037,.564,t.trim,.65),trim(k*.399,.812,.043,.153,.093,.566,velvet,.55));
    const sides=ice?6:ember?8:24;
    const inset=turn(0,0,0,[[.181,-.068],[.194,0],[.182,.013],[.163,.013],[.159,.006]],t.trim,sides,.66);
    const cushion=turn(0,0,0,[[.164,.008],[0,.008]],t.wall,sides,.54);
    parts.push(M.moved(M.turnedX(M.merge(inset,cushion),-PI/2),0,.948,-.519),
      M.moved(M.turnedY(crest(t,.127),PI),0,.948,-.529));
    return pack(M.merge(...parts));
  };
  const buildSteps=function* (lite,slice,t){
    const art=entrance(t,lite);
    yield* BL.buildTasks.pause(slice);
    art.keystone=keystone(t);
    art.locks=[lock(t,false),lock(t,true)];
    art.wall=lining(t,8.9,false,lite);
    yield* BL.buildTasks.pause(slice);
    if(t.dz)art.side=lining(t,12,false,lite);
    art.reveal=lining(t,t.dz?8.9:12,true,lite);
    yield* BL.buildTasks.pause(slice);
    if(t.dz!==1){
      art.inlay=inlay(t);
      art.crown=crown(t);
    }
    art.table=table(t,lite);
    art.chair=chair(t);
    yield* BL.buildTasks.pause(slice);
    // A low woven surround ties the seats to the felt, clear of the
    // walking surface at the thresholds and the viewing bay.
    const weave=BL.pokerGalleryArt.panel();
    weave.ring(0,0,1,1,0,t.dz===-1?"#441922":t.dz?"#11273b":"#10292f",.34,80);
    for(const r of [.76,.935,.962,.982])weave.ring(0,0,r,.004,.001,t.trim,.47,80);
    for(let j=0;j<80;j++){
      const a=j*tau/80;
      const p=r=>weave.radial(0,0,r,r,a),mid=weave.radial(0,0,.865,.865,a+PI/80);
      weave.stroke(p(.78),mid,.003,.002,t.silk,.49);
      weave.stroke(mid,p(.92),.003,.002,t.silk,.49);
      if(j%2===0)weave.gem(...mid,.006,.007,.003,t.trim,.63);
    }
    art.rug=pack(M.turnedX(weave.g,-PI/2));
    // Recessed, concentric light baffles below the measurement lattice.
    const halo=[];
    for(let i=0;i<3;i++){
      const r=2.12+i*.43,y=5.36+i*.21;
      halo.push(turn(0,y,0,[[r-.16,0],[r,0],[r,.17],[r-.16,.17],[r-.16,0]],t.trim,48),
        turn(0,y-.028,0,[[r-.13,0],[r-.02,0],[r-.02,.026]],t.light,48,.95));
      for(let j=0;j<6;j++){
        const a=tau*j/6;
        halo.push(bar([r*sin(a),y+.15,r*cos(a)],[r*sin(a),10.6,r*cos(a)],.033,t.trim));
      }
    }
    art.halo=pack(M.merge(...halo),.41);
    return art;
  };
  BL.pokerSuiteArt=Object.freeze({rooms,seats,aRail,bRail,width,height,lid,number,surfaces,buildSteps});
})();
