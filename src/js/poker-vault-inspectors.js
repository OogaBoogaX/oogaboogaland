// The archive attendants share the house clanker's face. Their bulky
// parkas carry jointed sleeves so the pencil stays on the moving page.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene,{cos,sin,PI}=Math;
  const pack=BL.pokerMarble.staticMesh,leather="#382a2c",navy="#152539",honey="#f6b254";
  const put=(parent,geometry,x=0,y=0,z=0)=>{
    const n=S.createNode({geometry,position:{x,y,z}});
    S.addChild(parent,n);return n;
  };
  const pad=(x,y,z,w,h,d,color,bevel=.025,emissive=.47)=>
    M.bevelBox({w,h,d,color,bevel,emissive,offset:{x,y,z}});
  const round=(profile,color,depth=1,segments=12)=>{
    const g=M.lathe({profile,color,segments,emissive:.5});
    for(let i=2;i<g.verts.length;i+=3)g.verts[i]*=depth;
    return g;
  };
  const coat=(cloth,shadow)=>{
    const parts=[round([[0,.69],[.51,.69],[.516,.78],[.475,1.1],[.535,1.6],[.42,1.86],[0,1.86]],shadow,.711),
      pad(0,1.22,.454,.081,1.04,.041,navy,.013),pad(0,1.22,.479,.019,1.03,.015,honey,.006),
      pad(0,1.59,.498,.055,.096,.021,honey,.009)];
    for(let i=0;i<5;i++){
      const y=.769+i*.21,r=[.56,.554,.56,.604,.627][i];
      parts.push(round([[r-.065,y-.032],[r,y+.006],[r+.018,y+.097],[r-.004,y+.177],
        [r-.08,y+.216]],cloth,.44/r,16));
    }
    for(const side of [-1,1]){
      parts.push(pad(side*.304,1.032,.37,.285,.251,.097,shadow),
        pad(side*.304,1.133,.42,.302,.081,.05,cloth,.018),
        pad(side*.304,1.13,.452,.036,.035,.016,honey,.006));
    }
    // A stitched reflective strip spans the shoulders above the quilting.
    parts.push(M.moved(round([[.628,-.029],[.635,0],[.628,.029]],"#f5dfb1",.72,16),0,1.7,0));
    parts.push(pad(.24,1.56,.423,.229,.12,.025,navy,.01),pad(.24,1.58,.439,.174,.028,.014,honey,.005),
      pad(.209,1.535,.439,.112,.015,.014,"#ffefcc",.004));
    return pack(M.merge(...parts));
  };
  const hood=cloth=>{
    // A deep open cowl with two interleaved rows of uneven shearling tufts.
    const parts=[M.moved(M.turnedX(round([[0,-.47],[.31,-.39],[.482,-.2],[.513,.118],
      [.46,.345],[.37,.36],[.37,.08]],cloth,1.04,16),PI/2),0,.218,0)];
    const wool=["#ecd5aa","#fff1d3","#d9b68c","#fff8e5"];
    for(let j=0;j<2;j++)for(let i=0;i<25;i++){
      const a=(i+.5*j)*PI*2/25,r=.43-.052*j+.013*cos(a*7),size=.135+.018*sin(9*a);
      const puff=pad(0,0,0,size,size*1.09,size*1.18,wool[(i+2*j)%4],.042,.62);
      parts.push(M.moved(M.turnedZ(puff,a+.11*sin(a*11)),r*cos(a),.22+1.07*r*sin(a),
        .329+.056*j+.051*sin(a)));
    }
    return pack(M.merge(...parts));
  };
  const kit=()=>{
    const board=[pad(0,0,0,.63,.042,.515,leather,.016),pad(0,.027,0,.563,.018,.464,"#ffebbf",.007,.72),
      pad(0,.051,.211,.19,.026,.071,"#7b8b96",.008),pad(0,.067,.211,.097,.013,.039,navy,.004)];
    for(let j=0;j<5;j++){
      const z=.131-j*.076;
      board.push(pad(.194,.039,z,.028,.004,.03,"#856338",.001),
        pad(-.025,.039,z,.33,.004,.007,"#78909b",.001));
    }
    return {head:BL.clankerDress.ref("ape").head.geometry,board:pack(M.merge(...board)),
      nib:pack(M.merge(pad(0,.132,0,.027,.235,.027,"#ffc735",.006),
        pad(0,.014,0,.013,.028,.013,navy,.003),pad(0,.264,0,.03,.04,.03,"#e26850",.005))),
      boot:pack(M.merge(pad(0,.13,.064,.335,.207,.485,leather,.06),
        pad(0,.052,.077,.36,.101,.515,navy,.029),pad(0,.235,0,.35,.079,.35,"#a16c42",.03))),
      thigh:pack(round([[0,-.28],[.137,-.2],[.175,.01],[.2,.8],[.19,1.1],[0,1.16]],navy,1.04,10)),
      shin:pack(round([[0,-.14],[.158,-.06],[.18,.27],[.154,.36],[.173,.83],
        [.162,1.09],[.124,1.23],[0,1.29]],"#243950",1.03,10)),
      mitt:pack(M.merge(pad(0,0,0,.217,.193,.254,leather,.068),
        pad(.095,.035,.04,.109,.128,.132,"#855038",.045))),
      mark:pack(pad(0,0,0,.17,.005,.014,navy,.002))};
  };
  // Sleeves and trouser legs are built along +y between their joints.
  const join=(n,x,y,z,u,v,w)=>{
    const a=u-x,b=v-y,c=w-z;
    n.position.x=x;n.position.y=y;n.position.z=z;
    n.scale.y=Math.hypot(a,b,c);
    n.rotation.z=-Math.atan2(a,Math.hypot(b,c));n.rotation.x=Math.atan2(c,b);
  };
  const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  const wrap=a=>Math.atan2(sin(a),cos(a));
  // Two steps to turn out, five down the aisle, two to face the plaque.
  // Ease over the first and last strides and keep a steady speed between.
  const distance=q=>q<=2?0:q<3?(q-2)**2/8:q<=6?(q-2.5)/4:q<7?1-(7-q)**2/8:1;
  const heading=(path,q)=>path.a.yaw+path.turn*smooth(q/2)+path.settle*smooth((q-7)/2);
  const route=(a,b)=>{
    const dx=b.x-a.x,dz=b.z-a.z,yaw=Math.atan2(dx,dz);
    const path={a,dx,dz,turn:wrap(yaw-a.yaw),settle:wrap(b.yaw-yaw),plants:[]};
    // Store the footprints in hall coordinates once. A planted sole never
    // inherits a turn or a translation from the coat above it.
    for(let j=0;j<2;j++){
      const plant=q=>{
        const yaw=heading(path,q),t=distance(q),x=j?.232:-.232;
        return {x:a.x+dx*t+x*cos(yaw),z:a.z+dz*t-x*sin(yaw),yaw};
      };
      const feet=[plant(0)],first=path.turn>0?1:0;
      for(let k=0;k<9;k++){
        const moving=(first+k)%2===j;
        feet.push(moving?plant(k>=7?9:k+1.5):feet[k]);
      }
      path.plants.push(feet);
    }
    return path;
  };
  const inspector=(hall,shared,wing,bays,cloth,shadow,phase)=>{
    const hipY=.92,root=put(hall,null),body=put(root,coat(cloth,shadow),0,hipY-.86);
    const head=put(body,shared.head,0,1.748,.071);
    head.scale.x=head.scale.y=head.scale.z=BL.clankerBody.K;
    put(head,hood(cloth));
    const upper=pack(round([[0,-.18],[.185,-.1],[.24,.09],[.241,.4],[.211,.5],
      [.233,.58],[.207,.97],[.137,1.18],[0,1.19]],cloth));
    const sleeve=pack(M.merge(round([[0,-.18],[.164,-.12],[.221,.06],[.2,.38],[.185,.43],
      [.196,.5],[.17,.79],[.136,.86],[0,.86]],cloth),
      round([[.147,.77],[.15,.81],[.124,.96],[0,.97]],navy),
      round([[.163,.785],[.163,.833]],honey)));
    const boots=[],legs=[],arms=[];
    for(const s of [-1,1]){
      boots.push(put(root,shared.boot));
      legs.push({thigh:put(root,shared.thigh),shin:put(root,shared.shin)});
      const arm=put(body,upper);
      join(arm,s*.51,1.626,0,s*.664,1.136,.295);
      const wrist=put(body,shared.mitt);wrist.scale.x=-s;
      arms.push({lower:put(body,sleeve),wrist});
    }
    const desk=put(body,shared.board,.032,1.32,.778),pencil=put(desk,shared.nib);
    pencil.rotation.z=.49;
    const marks=[];
    for(let j=0;j<3;j++)marks.push(put(desk,shared.mark,0,.045,.131-j*.076));
    const side=Math.sign(wing.x);
    const palm=(i,x,y,z)=>{
      const a=arms[i],p=a.wrist.position;
      p.x=x;p.y=y;p.z=z;
      join(a.lower,i?.664:-.664,1.136,.295,x,y,z);
    };
    const stops=[],paths=[];
    for(let i=0;i<wing.count;i++){
      const a=bays[wing.first+i];
      stops.push({x:a.x+a.s*3.24-side*.78*a.c,z:a.z+a.c*3.24+side*.78*a.s,yaw:a.yaw+side*(PI-.22)});
    }
    for(let i=0;i<stops.length-1;i++)paths.push(route(stops[i],stops[i+1]));
    for(let i=stops.length-1;i>0;i--)paths.push(route(stops[i],stops[i-1]));
    return time=>{
      const cycle=time/8.8+phase,t=(cycle%1)*8.8,path=paths[Math.floor(cycle)%paths.length];
      const writing=smooth((t-1.38)/.8)*(1-smooth((t-4.86)/.6));
      const q=Math.max(0,(t-5.47)*9/3.33),step=Math.min(8,Math.floor(q)),swing=smooth(q-step);
      const yaw=heading(path,q),c=cos(yaw),s=sin(yaw),walk=distance(q);
      root.position.x=path.a.x+path.dx*walk;
      root.position.z=path.a.z+path.dz*walk;
      root.rotation.y=yaw;
      body.rotation.y=-side*.48*writing;
      head.rotation.x=.10+.32*writing;
      head.rotation.y=side*(.18-.25*writing);
      for(let j=0;j<2;j++){
        const foot=boots[j],plants=path.plants[j],a=plants[step],b=plants[step+1];
        const dx=a.x+(b.x-a.x)*swing-root.position.x,dz=a.z+(b.z-a.z)*swing-root.position.z;
        const x=foot.position.x=c*dx-s*dz,z=foot.position.z=s*dx+c*dz;
        foot.rotation.y=a.yaw+(b.yaw-a.yaw)*swing-yaw;
        foot.position.y=a===b?0:.32*swing*(1-swing);
        // Bend the knee forward in the hip/ankle plane, keeping both
        // segments the same length as the heel clears the floor.
        const hip=j?.216:-.216,ankle=foot.position.y+.212,dy=hipY-ankle;
        const span=Math.hypot(dy,z),bend=Math.sqrt(Math.max(0,.37**2-(span**2+(hip-x)**2)/4))/span;
        const kx=(hip+x)/2,ky=(ankle+hipY)/2+z*bend,kz=z/2+dy*bend;
        join(legs[j].thigh,kx,ky,kz,hip,hipY,0);
        join(legs[j].shin,x,ankle,z,kx,ky,kz);
      }
      const tick=Math.max(0,Math.min(3,(t-2.16)*1.13));
      const row=Math.min(2,Math.floor(tick)),u=tick-row,stroke=smooth(u/.77);
      const reset=row<2?smooth((u-.77)/.23):0;
      for(let j=0;j<3;j++){
        const amount=smooth((tick-j)/.77);
        marks[j].visible=amount>0 && t<5.83;
        marks[j].scale.x=amount;marks[j].position.x=.125-.085*amount;
      }
      const x=.125-.17*(stroke-reset)*writing;
      const z=.131-.076*(row+reset)*writing;
      const lift=.075*(1-writing)+.053*sin(PI*reset);
      pencil.position.x=x;pencil.position.y=.046+lift;pencil.position.z=z;
      const tilt=-.34-.12*writing;
      desk.rotation.x=tilt;
      palm(1,.348,1.311,.736);
      palm(0,.032+x-.084,1.32+(.192+lift)*cos(tilt)-z*sin(tilt),
        .778+(.192+lift)*sin(tilt)+z*cos(tilt));
    };
  };
  const build=(root,wings,bays)=>{
    const shared=kit();
    const west=inspector(root,shared,wings[0],bays,"#e77925","#934821",1.32);
    const east=inspector(root,shared,wings[1],bays,"#c53d38","#722631",5.71);
    let time=0;
    return (dt,calm)=>{
      if(!calm)time+=dt;
      west(time);east(time);
    };
  };
  BL.pokerVaultInspectors=Object.freeze({build});
})();
