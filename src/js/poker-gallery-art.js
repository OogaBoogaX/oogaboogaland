// The two public galleries. All relief lives on the suite walls, overhead
// or flush with the paving. The whole route from the cars stays walkable.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene,pi=Math.PI,tau=2*pi;
  const ink="#081c30",night="#102539",bronze="#855039",gold="#df9b4d",cream="#ffe2a2",opal="#96fff3";
  const pack=(g,metal=0)=>{
    g.castShadow=false;
    if(metal)g.tintedMetal=metal;
    return BL.pokerMarble.staticMesh(g);
  };
  const box=(x,y,z,w,h,d,color,emissive=.46)=>M.box({offset:{x,y,z},w,h,d,color,emissive});
  const beam=(a,b,w,c,e=.57)=>M.beam(...a,...b,w,c,e);
  // Artwork is laid out in metres in the local XY plane. Each facet is
  // convex and faces the visitor, including the reflected sections.
  const panel=()=>{
    const g=M.geometry();
    const pane=(z,c,e,...points)=>{
      const [a,b,d]=points;
      if((b[0]-a[0])*(d[1]-a[1])<(d[0]-a[0])*(b[1]-a[1]))points.reverse();
      M.face(g,points.map(p=>M.pushVert(g,p[0],p[1],z)),BL.math.hexToRgb(c),{emissive:e});
    };
    const stroke=(a,b,w,z,c,e=.83)=>{
      const dx=b[0]-a[0],dy=b[1]-a[1],k=w/(2*Math.hypot(dx,dy)),x=-dy*k,y=dx*k;
      pane(z,c,e,[a[0]+x,a[1]+y],[a[0]-x,a[1]-y],[b[0]-x,b[1]-y],[b[0]+x,b[1]+y]);
    };
    const radial=(x,y,r,h,a)=>[x+r*Math.cos(a),y+h*Math.sin(a)];
    const ring=(x,y,r,w,z,c,e,n=48)=>{
      const p=(i,d)=>radial(x,y,d,d,i*tau/n);
      for(let i=0;i<n;i++){
        if(w>=r)pane(z,c,e,[x,y],p(i,r),p(i+1,r));
        else pane(z,c,e,p(i,r),p(i+1,r),p(i+1,r-w),p(i,r-w));
      }
    };
    const gem=(x,y,w,h,z,c,e=.92)=>pane(z,c,e,[x-w,y],[x,y+h],[x+w,y],[x,y-h]);
    return {g,pane,stroke,radial,ring,gem};
  };

  const whale=({pane,stroke,ring,gem})=>{
    const spine=[[-6.67,5.74,.16],[-6.48,5.93,.5],[-5.84,5.91,.78],[-4.87,5.78,1.07],
      [-3.48,5.51,1.32],[-2.12,5.22,1.44],[-.4,4.88,1.31],[1.12,4.69,1.02],
      [2.44,4.68,.72],[3.65,4.97,.46],[4.45,5.46,.25],[4.91,6.02,.13]];
    const pt=(i,t)=>[spine[i][0],spine[i][1]+t*spine[i][2]];
    pane(.037,"#244d77",.8,[-3,5],[-3.58,2.04],[-2.59,2.96],[-1.56,4.62]);
    pane(.037,ink,.78,[.78,5.62],[2.17,6.23],[1.97,5.84],[2.61,5.29]);
    for(let i=1;i<spine.length;i++){
      for(const [a,b,c,d] of [[1,.71,"#457fb0","#2a5687"],[.71,.29,"#153b6c","#1b3862"],
        [.29,-.18,"#0e2342","#132949"],[-.18,-.46,"#3d7991","#245372"],[-.46,-1,"#9cc8c5","#edf0c8"]]){
        pane(.044,c,.83,pt(i-1,a),pt(i,a),pt(i-1,b));
        pane(.044,d,.82,pt(i,a),pt(i,b),pt(i-1,b));
      }
      for(const t of [1,-1])stroke(pt(i-1,t),pt(i,t),.049,.051,t>0?opal:cream);
      for(const t of [-.19,-.61,-.81])stroke(pt(i-1,t),pt(i,t),.024,.051,ink);
      if(i<9)gem(...pt(i,.85),.068,.037,.054,cream);
    }
    for(const [x,y] of [[2.94,7.89],[7.05,6.55]]){
      pane(.053,"#255980",.85,[4.56,5.48],[4.8,6.39],[x,y]);
      pane(.054,ink,.78,[4.79,6.38],[x,y],[4.61,6.98]);
      stroke([4.61,6.98],[x,y],.048,.058,opal);
    }
    const fin=[[-2.88,4.93],[-1.31,4.65],[1.39,2.16],[.31,2.25],[-1.36,3.02]];
    for(let i=0;i<fin.length;i++){
      const a=fin[i],b=fin[(i+1)%fin.length];
      pane(.06,i%2?"#408eaa":"#193865",.84,a,b,[-.71,3.42]);
      stroke(a,b,.042,.066,i<2?opal:cream);
    }
    ring(-4.8,5.7,.145,.145,.061,cream,1,12);
    ring(-4.82,5.71,.081,.081,.066,ink,.85,10);
    for(let i=0;i<12;i++)gem(-5.93+.22*i,6.06+.18*Math.sin(i*1.4),.039,.044,.06,opal);
  };

  // Silk streamers and a scalloped opaline bell. Three
  // medusae hang at different depths against the same moonlit water.
  const medusae=({pane,stroke,gem,radial},lite)=>{
    for(const [x,y,r] of [[-.67,5.52,2.72],[4.79,4.46,1.37],[-5.62,3.66,.93]]){
      const n=lite?10:24;
      for(let j=-5;j<=5;j++){
        const p=t=>[x+r*(j*.138+t*(.71*Math.sin(6*t+j*.43)+j*.112)),y-r*(.06+t*(1.37+.24*Math.cos(j*2)))];
        for(let i=0;i<n;i++){
          const t=i/n,a=p(t),b=p((i+1)/n);
          stroke(a,b,(1.12-t)*r*(j%2?.017:.055),.044,j%2?opal:j%4?"#f5898b":"#ffbb74",.94);
          if(!lite && i%5===2)gem(...a,.018*r,.026*r,.049,cream);
        }
      }
      const dome=(a,k)=>radial(x,y,r*k,r*.88*k,a);
      for(let i=0;i<n;i++){
        const a=i*pi/n,b=(i+1)*pi/n;
        for(const [k,l,c,d] of [[1,.84,opal,"#52cfde"],[.84,.56,"#467dba","#8c95e2"],[.56,.018,"#f08089","#ffbf8c"]]){
          pane(.055,i%2?c:d,.93,dome(a,k),dome(b,k),dome(b,l),dome(a,l));
        }
        stroke(dome(a,1),dome(b,1),.047,.06,cream,1);
        if(i%2===0)stroke(dome(a,.07),dome(a,1),.03,.061,night);
      }
      for(let j=-5;j<=5;j++){
        const a=x+j*r*.18;
        pane(.058,j%2?"#ffd690":"#ff947d",.99,[a-.09*r,y],[a+.09*r,y],[a,y-.14*r]);
      }
    }
  };

  // The companion windows face the opposite way across the atrium.
  // Taut rigging and curved courses on a three-masted clipper.
  const clipper=({pane,stroke,gem})=>{
    for(const [x,h,w] of [[-3.29,7.26,1.14],[-.32,8.77,1.44],[2.92,7.91,1.24]]){
      for(const s of [-1,1])stroke([x,h],[x+s*2.51,2.67],.04,.038,night);
      stroke([x,2.2],[x,h+.48],.11,.042,bronze);
      pane(.045,"#e56247",.86,[x,h+.52],[x-1.41,h+.22],[x,h-.01]);
      for(let j=0;j<3;j++){
        const y=h-(h-3.24)*j/3,tip=y-(h-3.24)/3+.103,d=w*(.63+j*.184);
        stroke([x-d-.16,y],[x+d+.16,y],.083,.047,gold);
        for(let i=-3;i<3;i++){
          const p=(k,low)=>[x+k*d/3*(low?1.14:1),low?tip+.19*(1-k*k/9):y];
          pane(.05,["#ce7546","#ecaa66","#ffe1a0","#fde5b9","#ffd07f","#da9456"][3+i],.81,
            p(i,0),p(i+1,0),p(i+1,1),p(i,1));
          stroke(p(i,1),p(i+1,1),.032,.056,ink);
        }
      }
    }
    stroke([3.66,2.62],[6.97,3.7],.112,.057,bronze);
    pane(.054,cream,.85,[3.94,5.98],[4.45,3.5],[6.27,3.72]);
    pane(.061,ink,.91,[-5.19,3.31],[5.66,3.03],[4.42,1.81],[-4.03,1.44]);
    stroke([-5.19,3.27],[5.66,3.05],.12,.065,gold);
    stroke([-4.67,2.36],[4.82,2.12],.062,.066,gold);
    for(let j=-7;j<=7;j++)gem(j*.596,2.71-.013*j,.108,.098,.068,cream);
    for(const [x,y] of [[-6.33,7.35],[-5.44,6.68],[5.74,8.02],[6.64,7.23]])
      for(const s of [-1,1])stroke([x,y],[x+s*.38,y+.25],.056,.06,opal);
  };
  const angelfish=({pane,stroke,gem,ring},lite)=>{
    for(const [x,y,r,k] of [[-1.56,5.42,2.49,1],[4.93,4.12,1.49,-1],[5.96,7.39,.78,-1]]){
      const p=(a,b)=>[x+k*r*a,y+r*b],n=lite?10:20;
      const fin=(s,t)=>p(-.86+1.69*t,s*(.05+.74*Math.sin(pi*t)));
      for(const s of [-1,1]){
        pane(.038,"#f98452",.85,p(-.6,0),p(-1.82,.79*s),p(-1.55,0));
        pane(.041,"#dc4e56",.85,p(.41,0),p(-1.28,s*1.33),p(-.72,0));
        for(let j=0;j<7;j++){
          stroke(p(-.6,0),p(-1.55-.27*j/6,s*j*.13),.032,.042,cream);
          stroke(p(-.52,0),p(-.8-.08*j,s*(.38+j*.156)),.035,.043,gold);
        }
        for(let j=0;j<n;j++){
          const a=j/n,b=(j+1)/n;
          const band=a<.11 || a>.23 && a<.36 || a>.56 && a<.69;
          pane(.049,band?ink:s>0?"#ffbf52":"#dc5847",.83,p(-.86+1.69*a,0),p(-.86+1.69*b,0),fin(s,b),fin(s,a));
          stroke(fin(s,a),fin(s,b),.048,.055,cream);
        }
        stroke(p(.34,-.22),p(-.53+s*.16,-1.25),.048,.061,cream);
      }
      pane(.062,"#ffeda8",.82,p(.03,.02),p(-.5,-.36),p(-.37,-.06));
      ring(...p(.51,.116),r*.157,r*.157,.063,night,.9,18);
      ring(...p(.54,.14),r*.06,r*.06,.067,opal,.97,12);
      for(let j=0;j<5;j++)gem(...p(.79+j*.104,.29+j*.181),.058,.072,.068,opal);
    }
  };

  const seascape=(deep,companion,lite)=>{
    const p=panel(),{g,pane,stroke,gem,ring}=p;
    const random=BL.math.mulberry32(deep?144:89);
    const sky=deep?["#0c173a","#102451","#1f366a","#254971","#15557a"]:["#192f54","#13617b","#298b94","#80c9b2","#edab5f"];
    // Sunburst, capped by the three matching fanlights above the frame.
    const origin=[deep?-1.62:1.83,3.4],n=lite?5:10;
    for(let j=0;j<4;j++){
      const corner=[[-8.6,.44],[8.6,.44],[8.6,10.03],[-8.6,10.03],[-8.6,.44]];
      const ray=(i,t)=>{
        const a=corner[j],b=corner[j+1];
        return [origin[0]+t*(a[0]+(b[0]-a[0])*i/n-origin[0]),origin[1]+t*(a[1]+(b[1]-a[1])*i/n-origin[1])];
      };
      for(let i=0;i<n;i++){
        for(let k=0;k<4;k++){
          const t=1-k/4,u=t-.25;
          const pts=[ray(i,t),ray(i+1,t),ray(i+1,u)];
          if(u)pts.push(ray(i,u));
          pane(0,sky[k+(i%2)],.74,...pts);
          stroke(ray(i,t),ray(i+1,t),.034,.006,night);
        }
        stroke(origin,ray(i,1),.034,.007,ink);
      }
    }
    const x=origin[0],y=5.52;
    for(const [r,w,c] of [[3.74,.066,gold],[3.52,.025,cream],[2.98,.089,bronze],[2.81,2.81,deep?"#174675":"#d0502e"],
      [2.6,2.6,deep?"#216186":"#ef873d"],[2.29,2.29,deep?"#16305c":"#f7aa52"]])
      ring(x,y,r,w,.008+(4-r)*.01,c,.71,lite?24:56);
    for(let j=0;j<36;j++){
      const a=j*tau/36;
      gem(x+3.31*Math.cos(a),y+3.31*Math.sin(a),.061,.086,.033,cream);
    }
    for(let j=0;j<(lite?35:92);j++){
      const x=random()*16-8,y=2+random()*7.35,r=.022+.06*random();
      if(!lite && j%7===0)ring(x,y,2*r,r*.5,.035,opal,.92,10);
      else gem(x,y,r,r*1.57,.035,j%3?opal:cream);
    }
    if(deep){
      if(companion)angelfish(p,lite);else medusae(p,lite);
    }else if(companion)clipper(p);else whale(p);
    // Layers of breaking waves disappear into the bronze sill.
    for(let j=0;j<3;j++){
      const wave=a=>[a,1.64-.41*j+.21*Math.sin(a*1.63+j*2)+.017*a*a];
      const n=lite?21:56;
      for(let i=0;i<n;i++){
        const a=wave((i/n-.5)*17.2),b=wave(((i+1)/n-.5)*17.2);
        pane(.07+.009*j,["#29878c","#165172","#102740"][j],.72,a,b,[b[0],.44],[a[0],.44]);
        stroke(a,b,j===1?.039:.056,.074+.009*j,j===1?gold:opal);
      }
    }
    // A shoal traced in amber foil.
    if(!companion)for(let j=0;j<22;j++){
      const x=(j%2?1:-1)*(4.1+random()*3.83),y=2.44+random()*1.35+(deep?3.53:0),r=.075+random()*.14;
      gem(x,y,r,.4*r,.097,cream);
      pane(.097,gold,.92,[x+r*.72,y],[x+1.62*r,y+r*.56],[x+1.62*r,y-r*.56]);
    }
    for(const s of [-1,1]){
      for(let j=0;j<4;j++){
        const a=[s*(8.36-.59*j),.56],b=[s*8.45,4.12-.69*j];
        stroke(a,b,.09,.1,gold);
      }
      for(const y of [.61,9.85])stroke([0,y],[s*8.49,y],.074,.1,cream);
    }
    return pack(g);
  };

  // High relief is confined to the jambs. The lights are ribbed opal
  // tubes set inside double bronze collars, all above shoulder level.
  const brass="#d79e54",oak="#532634";
  const bead=(x,y,z,r,color)=>M.moved(M.lathe({segments:8,profile:[[0,-r],[r,0],[0,r]],color,emissive:.94}),x,y,z);
  // Buttoned backs, gold piping and round cocktail trays stay within the
  // shared seats' walk boxes, with nothing on a sitter's hip or eye line.
  const upholstery=()=>{
    const p=[box(.469,.89,0,.169,.19,3.68,oak),box(.47,1,0,.18,.042,3.71,brass)];
    for(let j=-7;j<=7;j++){
      const z=j*.233;
      p.push(box(.35,.73,z,.16,.5,.227,j%2?"#802b48":"#a43950"),
        bead(.255,.781,z,.032,brass),bead(.564,.89,z,.03,brass));
    }
    for(const k of [-1,1])p.push(box(.16,.612,1.86*k,.66,.059,.135,brass),bead(.49,.996,1.87*k,.093,"#fff1c6"));
    return pack(M.merge(...p));
  };
  const tray=()=>{
    const p=[M.moved(M.torus(.32,.017,brass,.8,24,5),0,.411,0)];
    for(const k of [-1,1]){
      const x=.157*k;
      p.push(M.moved(M.lathe({segments:10,profile:[[0,.39],[.09,.392],[.017,.417],[.016,.555],[.112,.68],[0,.68]],
        color:h=>h<.65?brass:k>0?"#f27147":"#3ecfbb",emissive:.76}),x,0,.119*k),
        bead(x+.088,.709,.119*k,.05,k>0?"#ffcf65":"#ff6375"));
    }
    return pack(M.merge(...p));
  };
  // Keep the lit tubes separate from the frozen uprights and collars.
  const surround=(lite)=>{
    const parts=[],lamps=[];
    for(const [h,w,d,c,e] of [[.24,.47,.24,night,.6],[.48,.082,.28,gold,.69],[.55,.054,.24,cream,.87],
      [9.94,.088,.23,gold,.78],[10.05,.14,.29,bronze,.62]])
      parts.push(box(0,h,0,17.65,w,d,c,e));
    for(const s of [-1,1]){
      const x=s*8.51;
      parts.push(box(x,5.16,.012,.56,9.78,.28,night),box(x,5.22,.15,.33,9.47,.036,bronze));
      for(const k of [-1,1])parts.push(box(x+k*.18,5.08,.16,.043,9.52,.038,cream,.84));
      for(const h of [.27,.71,2.42,4.74,9.64,10.07])
        parts.push(box(x,h,.055,.71,.117,.32,gold,.71));
      for(const k of [-1,0,1]){
        const tx=x+.12*k;
        lamps.push(box(tx,3.56,.186,.092,1.94-.37*Math.abs(k),.075,k?gold:cream,.96));
        if(!lite)for(const h of [2.24,4.91])
          parts.push(beam([tx,h,.18],[x,h+(h>4?.65:-.65),.18],.039,gold));
      }
    }
    const frame=M.merge(...parts);
    frame.castShadow=false;
    const copper=pack(M.merge(frame),.52);
    return [BL.pokerIce.framework(frame,lite),pack(M.merge(...lamps),.27),copper];
  };

  // A suspended kinetic sculpture. Each rib is hinged to the preceding
  // rib so adjacent stained-glass sails share their entire moving edge.
  const rayKit=lite=>{
    const hull=[],sails=[],length=1.06;
    const shell=(x,y,z,rx,ry,rz,c,e)=>{
      const g=M.lathe({segments:lite?8:14,profile:[[0,-1],[.68,-.73],[1,0],[.68,.73],[0,1]],color:c,emissive:e});
      for(let i=0;i<g.verts.length;i+=3){
        g.verts[i]*=rx;g.verts[i+1]*=ry;g.verts[i+2]*=rz;
      }
      hull.push(M.moved(g,x,y,z));
    };
    shell(0,0,0,1,.45,2.18,bronze,.59);
    shell(0,-.17,-.29,.88,.4,1.74,cream,.84);
    for(const k of [-1,1]){
      const lip=[[k*.84,0,-1.14],[k*.99,.04,-1.99],[k*.74,-.04,-2.56],[k*.52,-.23,-2.69]];
      for(let j=1;j<lip.length;j++)hull.push(beam(lip[j-1],lip[j],.34-.057*j,gold));
      shell(k*.65,-.13,-1.67,.26,.25,.28,night,.57);
      shell(k*.68,-.15,-1.87,.147,.13,.13,opal,1);
      for(let i=0;i<6;i++){
        const z=-1.08+i*.34;
        hull.push(beam([k*.16,-.55,z],[k*.84,-.25,z+.29],.089,gold,.7));
      }
      const wing=[];
      const sections=[[-1.61,1.74],[-1.37,1.02],[-.98,.55],[-.41,.37],[.46,.57]];
      for(let i=0;i<4;i++){
        const g=M.geometry(),rib=[g];
        const pt=(j,t)=>{
          const [a,b]=sections[i+j];
          return [j*k*length,.19*(4-i-j)*t*(1-t),a+(b-a)*t];
        };
        const glass=(a,b,c,col)=>{
          const ix=[a,b,c].map(p=>M.pushVert(g,...p)),rgb=BL.math.hexToRgb(col);
          M.face(g,ix,rgb,{emissive:.84});M.face(g,ix.slice().reverse(),rgb,{emissive:.84});
        };
        for(let j=0;j<6;j++){
          const a=pt(0,j/6),b=pt(1,j/6),c=pt(1,(j+1)/6),d=pt(0,(j+1)/6);
          glass(a,b,c,["#ffe6a5","#34cece","#159295","#307993","#125069","#e9a555"][j]);
          glass(a,c,d,["#ffa243","#8ffdf0","#29bba8","#195577","#287e87","#fcce75"][j]);
          rib.push(beam(a,b,j?.045:.103,gold,.74),beam(a,d,.064,bronze,.78));
          if(!lite && (i+j)%2===0)rib.push(beam(a,c,.022,cream,.95));
        }
        rib.push(beam(pt(0,1),pt(1,1),.078,gold,.82));
        wing.push(pack(M.merge(...rib)));
      }
      sails.push(wing);
    }
    const tail=t=>[.39*Math.sin(5*t),.73*t*t,1.62+t*4.21];
    for(let j=0;j<15;j++)hull.push(beam(tail(j/15),tail((j+1)/15),.172-j*.009,j%3?gold:opal,.8));
    return {body:pack(M.merge(...hull),.23),sails,length};
  };
  const mobiles=(add,kit,cx,levels,clearance)=>{
    const joints=[];
    for(const y of levels)for(const k of [-1,1]){
      const h=k<0?6.3:5.34,x=cx+k*13.7,z=k<0?-21.2:-19.65,phase=k+(y===levels[0]?0:pi);
      const tether=M.merge(beam([0,.19,0],[0,clearance-h,0],.049,gold),
        M.lathe({segments:12,profile:[[.05,0],[.38,.29],[.25,.51],[.13,.58],[.13,.81],[0,.81]],color:gold,emissive:.68}));
      add(pack(tether),x,y+h,z);
      const body=add(kit.body,x,y+h,z,k*.71);
      body.rotation.x=-.21;
      for(let i=0;i<2;i++){
        let parent=body;
        for(let j=0;j<4;j++){
          const side=i?1:-1;
          const hinge=S.createNode({geometry:kit.sails[i][j],position:{x:side*(j?kit.length:.61),y:0,z:0}});
          S.addChild(parent,hinge);parent=hinge;
          joints.push({hinge,side,j,phase:phase-j*.82});
        }
      }
    }
    const update=(time,calm)=>{
      const t=calm?0:time*.76;
      for(let i=0;i<joints.length;i++){
        const {hinge,side,j,phase}=joints[i];
        hinge.rotation.z=side*((j?.074:-.12)+(.184-j*.016)*Math.sin(t+phase));
      }
    };
    return {update,joints};
  };

  // Sawn cross section of a nautilus. A logarithmic spiral ties the
  // chambers together, with the last chamber opening into the crossing.
  const pavement=(deep,lite)=>{
    const p=panel(),{g,ring,stroke,gem,pane}=p;
    const colors=deep?["#31528a","#4366ae","#63b5c9","#b27757"]:["#12726d","#2e9283","#75cebb","#dfb77a"];
    const n=lite?36:72;
    for(const [r,w,h,c] of [[4.52,4.52,.006,ink],[4.5,.11,.01,gold],[4.19,.06,.012,cream],
      [3.72,.055,.012,bronze],[3.59,.11,.012,colors[0]]])ring(0,0,r,w,h,c,.67,n);
    for(let j=0;j<36;j++){
      const a=j*tau/36;
      gem(3.95*Math.cos(a),3.95*Math.sin(a),.13,.13,.015,j%3?colors[2]:cream);
    }
    const coil=(u,k)=>{
      const t=(u-1)*tau*2.07-.36, r=3.26*Math.exp((u-1)*2.7)*k;
      return [r*Math.cos(t)-.38,r*Math.sin(t)+.46];
    };
    for(let i=0;i<n;i++){
      const u=i/n,v=(i+1)/n;
      const a=coil(u,1),b=coil(v,1),c=coil(v,.28),d=coil(u,.28);
      const j=Math.floor(i/(n/18));
      pane(.016,colors[j%3],.75,a,b,c,d);
      stroke(a,b,.031+u*.056,.021,cream);
      if(i%(n/18)===0)stroke(a,d,.05,.02,gold);
      if(i>n*.54){
        stroke(coil(u,.83),coil(v,.83),.029,.022,ink);
        stroke(coil(u,.92),coil(v,.92),.026,.022,gold);
      }
    }
    ring(-.38,.46,.26,.26,.024,cream,.9,16);
    for(let j=0;j<9;j++){
      const x=-1.4+j*.32,y=-1.91-.54*Math.sin(j*.35);
      gem(x,y,.068,.135,.023,gold);
    }
    for(const s of [-1,1]){
      for(const [w,h,c] of [[1.58,.002,bronze],[1.47,.004,cream],[1.38,.006,night],[1.16,.008,colors[0]],[1.06,.01,ink]]){
        const end=s*11.82,start=s*4.54;
        pane(h,c,.56,[start,-w],[start,w],[end,w],[end,-w]);
      }
      for(let j=0;j<6;j++){
        const x=s*(5.17+j*1.2);
        gem(x,0,.6,.96,.014,colors[1],.61);
        gem(x,0,.42,.69,.016,night,.67);
        gem(x,0,.15,.31,.018,cream,.79);
      }
    }
    return pack(M.turnedX(g,-pi/2));
  };

  const gate=lite=>{
    const {g,ring,stroke,gem}=panel(),parts=[g];
    for(const k of [-1,1]){
      for(const [x,w,h,z,c] of [[1.52,.61,4.47,0,bronze],[1.55,.47,4.36,.014,night],[1.55,.3,4.14,.028,gold]]){
        parts.push(box(k*x,h/2,z,w,h,.1,c));
      }
      for(const u of [-1,0,1])parts.push(box(k*1.55+u*.112,2.19,.065,.063,3.54,.061,u?bronze:cream,.83));
      for(const y of [.2,.53,3.74,4.03])parts.push(box(k*1.55,y,.056,.66,.127,.17,gold,.72));
      for(let j=0;j<4;j++){
        const a=[k*(1.86+j*.14),3.96-j*.12],b=[k*(1.86+j*.14),1.11+j*.31];
        stroke(a,b,.062,.087,j%2?bronze:gold);
        gem(...b,.08,.16,.1,cream);
      }
    }
    parts.push(box(0,3.711,.04,2.48,.88,.11,night));
    for(const s of [-1,1])for(let j=0;j<3;j++)
      parts.push(box(s*.85,3.53+j*.18,.11,.63-j*.1,.06,.042,j===1?cream:gold,.74));
    ring(0,3.71,.425,.042,.117,gold,.77,lite?16:36);
    return pack(M.merge(...parts),.26);
  };
  const doorLeaf=()=>{
    const {g,ring,stroke,gem}=panel();
    for(const [h,w,c] of [[1.36,.453,gold],[1.28,.38,bronze]]){
      for(const s of [-1,1]){
        stroke([s*w,-h],[s*w,h],.046,0,c);
        stroke([-w,s*h],[w,s*h],.046,0,c);
      }
    }
    for(const [r,w,h,c] of [[.363,.363,.008,night],[.327,.067,.016,gold],[.216,.216,.021,"#146578"]])
      ring(0,.51,r,w,h,c,.68,20);
    gem(0,.51,.072,.19,.028,cream);
    gem(0,.51,.165,.06,.03,cream);
    for(let i=-2;i<=2;i++)stroke([0,-1.14],[i*.15,.04-.04*i*i],.034,.008,gold);
    return pack(g);
  };

  // The Quantum Lattice has 19 sockets. Three open bays expose the ceiling
  // through the frame. Integer corner coordinates share each rail and joint.
  const latticeSteps=function* (add,lite,slice){
    const ice=[],frame=[],wiring=[],wave=[[],[],[]],cells=[],joints=new Map(),edges=new Set();
    const silver="#bbd6e7",brass="#ffc673",copper="#e49756",radius=1.12,dz=radius*Math.sqrt(3)/2;
    const cut=(x,z,profile,color,e=.24,segments=6)=>M.moved(M.lathe({segments,profile,color,emissive:e}),x,0,z);
    const corner=(u,v)=>{
      const key=u+32*v;
      let p=joints.get(key);
      if(!p){
        p={x:u*radius/2,z:v*dz,key};
        joints.set(key,p);
      }
      return p;
    };
    const around=[[2,0],[1,1],[-1,1],[-2,0],[-1,-1],[1,-1]];
    for(let q=-2;q<=2;q++)for(let r=-2;r<=2;r++){
      const band=Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r));
      if(band>2)continue;
      const u=3*q,v=2*r+q,x=u*radius/2,z=v*dz;
      const rim=around.map(([a,b])=>corner(u+a,v+b));
      for(let k=0;k<6;k++){
        const a=rim[k],b=rim[(k+1)%6],key=Math.min(a.key,b.key)*512+Math.max(a.key,b.key);
        if(edges.has(key))continue;
        edges.add(key);
        frame.push(beam([a.x,-1.21,a.z],[b.x,-1.21,b.z],.154,silver,.27));
        if(!lite)frame.push(beam([a.x,-1.11,a.z],[b.x,-1.11,b.z],.078,ink,.19));
      }
      if(!q && r===2 || Math.abs(q)===2 && !v)continue;
      cells.push({x,z,q,r,band});
      // Every lens is seated in the frame at the same height. Different
      // depths leave the facets visible in silhouette from the seats.
      const floor=-2.03+.135*band+.051*((v+8)%3);
      const blue=band===0?"#a8e3ff":(q+r)%2?"#438ac4":"#74c7ee";
      ice.push(cut(x,z,[[0,floor],[.845,floor],[.97,floor+.08],[1.025,floor+.23],
        [1.025,-1.23],[.94,-1.14],[0,-1.14]],t=>t<.16?blue:t<.32?"#b0e5ff":t<.49?"#75c6ef":"#28679c",.5));
      // An illuminated seam follows the bevel. Copper feeds meet on a
      // common plane below the lenses, insulated by the small ceramic hubs.
      if(!lite)wiring.push(cut(x,z,[[.845,floor+.003],[.856,floor-.009],[.882,floor+.017]],"#b4edff",.84));
      frame.push(cut(x,z,[[0,-2.142],[.151,-2.142],[.185,-2.11],[.079,-2.055],[.079,floor+.04],[0,floor+.04]],brass));
      wiring.push(cut(x,z,[[0,-2.215],[.092,-2.196],[.126,-2.151],[.126,-2.139]],"#f1ffff",1,lite?6:12));
      wave[band].push(cut(x,z,[[.18,-2.148],[.244,-2.148],[.251,-2.12],[.18,-2.12]],"#8affff",1),
        cut(x,z,[[.78,floor-.014],[.841,floor-.014],[.865,floor+.004]],"#a8ffff",1));
    }
    const glass=BL.pokerIce.frosted(BL.pokerIce.material(M.merge(...ice),lite));
    if(glass.frostSkin)glass.frostSkin=1.03;
    const lenses=pack(glass);
    yield* BL.buildTasks.pause(slice);
    for(const {x,z} of joints.values()){
      frame.push(cut(x,z,[[0,-1.37],[.103,-1.37],[.134,-1.33],[.134,-1.065],[.082,-1.03],[0,-1.03]],brass));
      if(!lite)frame.push(cut(x,z,[[0,-1.379],[.052,-1.379],[.052,-1.366]],ink));
    }
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const x=3.5*radius*sx,z=3*dz*sz;
      frame.push(cut(x,z,[[.128,-1.14],[.128,-.25],[.225,-.215],[.268,-.146],[.268,.012],[0,.012]],silver,.25,lite?8:16),
        cut(x,z,[[.126,-1.126],[.182,-1.09],[.182,-.951],[.117,-.917]],brass),
        cut(x,z,[[.126,-.36],[.153,-.36],[.153,-.23],[.126,-.23]],brass));
    }
    // Each diagonal is laid once. A measurement sends light out from
    // the centre across these same contacts without moving the fixture.
    for(const a of cells)for(const b of cells){
      if(b.q!==a.q+1 || b.r!==a.r && b.r!==a.r-1)continue;
      wiring.push(beam([a.x,-2.087,a.z],[b.x,-2.087,b.z],.039,copper,.69));
      wave[Math.max(a.band,b.band)].push(beam([a.x,-2.112,a.z],[b.x,-2.112,b.z],.026,"#c7ffff",1));
    }
    const alloy=M.merge(...frame);
    alloy.polishedMetal=.74;
    const parts=[pack(alloy),lenses,pack(M.merge(...wiring))];
    const bands=wave.map(group=>({mesh:pack(M.merge(...group)),nodes:[]}));
    // All sixteen pools of light share one soft projection just below the
    // contacts. No extra point lights or texture updates per measurement.
    let glow=null;
    if(!lite){
      const map=document.createElement("canvas");
      map.width=map.height=512;
      const ctx=map.getContext("2d");
      ctx.translate(256,256);ctx.scale(50,-50);
      for(const {x,z} of cells){
        const halo=ctx.createRadialGradient(x,z,0,x,z,.85);
        halo.addColorStop(0,"rgba(226,255,255,.96)");
        halo.addColorStop(.17,"rgba(111,220,255,.43)");
        halo.addColorStop(.46,"rgba(70,183,255,.14)");
        halo.addColorStop(1,"rgba(42,156,255,0)");
        ctx.fillStyle=halo;ctx.fillRect(x-.86,z-.86,1.72,1.72);
      }
      glow=M.panel({w:10.24,h:10.24,tilesX:1,tilesY:1,color:"#ffffff",emissive:1});
      glow.castShadow=false;
      glow.imageSurface={rect:[-5.12,-5.12,10.24,10.24],fallback:()=>map,blend:"add",soft:true,cutout:true,bright:.18};
    }
    yield* BL.buildTasks.pause(slice);
    const mount=(x,y,z,scale)=>{
      const place=g=>{
        const n=add(g,x,y,z,0,scale,scale);
        n.scale.y=scale;
        return n;
      };
      for(const g of parts)place(g);
      if(glow){
        const n=place(glow);
        n.position.y-=2.218*scale;n.rotation.x=pi/2;
      }
      for(const band of bands){
        const n=place(band.mesh);
        n.visible=false;
        band.nodes.push(n);
      }
    };
    let active=-1;
    const light=index=>{
      if(index===active)return;
      if(active>=0)for(const n of bands[active].nodes)n.visible=false;
      active=index;
      if(active>=0)for(const n of bands[active].nodes)n.visible=true;
    };
    return {mount,light,bands,lenses};
  };

  // Brass astronomical dials inset into the smoked panel on either
  // side of each suite. Opposing arcs trace the orbit of the moon.
  const orrery=lite=>{
    const {g,pane,ring,stroke,gem}=panel(),n=lite?20:40;
    pane(0,ink,.46,[-1,-1.51],[1,-1.51],[1,1.51],[-1,1.51]);
    for(const [r,w,c] of [[.96,.058,bronze],[.88,.024,cream],[.72,.026,gold],[.47,.019,gold],
      [.23,.23,gold],[.18,.18,cream]])ring(0,0,r,w,r<.21?.01:.006,c,.91,n);
    for(let i=0;i<24;i++){
      const a=tau*i/24;
      gem(.79*Math.cos(a),.79*Math.sin(a),.028,.028,.013,i%3?gold:cream);
    }
    for(const s of [-1,1]){
      stroke([0,1.36*s],[0,.95*s],.062,.012,gold);
      gem(0,1.28*s,.144,.21,.014,cream);
      for(const k of [-1,1])stroke([k*.12,1.39*s],[k*.91,.68*s],.024,.012,gold);
    }
    ring(.42,.58,.094,.094,.018,opal,.95,12);
    ring(-.38,-.27,.07,.07,.018,cream,.95,12);
    return pack(g);
  };

  // Four copper engravings face the volcano. Decode once per page and
  // retain just the four caption-free panels.
  const builders=M.cached(()=>{
    const image=new Image();
    const works=Array.from({length:4},()=>{
      const g=M.moved(M.panel({w:17.2,h:9.59,tilesX:12,tilesY:6,color:"#ffffff",emissive:.82}),0,5.235,0);
      const canvas=document.createElement("canvas");
      canvas.width=836;canvas.height=470;
      g.imageSurface={canvas,rect:[-8.6,.44,17.2,9.59],version:1,smooth:true};
      return pack(g);
    });
    image.onload=()=>{
      for(let i=0;i<works.length;i++){
        const surface=works[i].imageSurface,c=surface.canvas.getContext("2d");
        const w=image.naturalWidth/2,h=image.naturalHeight/2;
        c.drawImage(image,(i%2)*w+2,(i>>1)*h+2,w-4,h-4,0,0,836,470);
        surface.version++;
      }
    };
    image.src=BL.pokerBuildersArt;
    return works;
  });
  const seal=()=>{
    const {g,ring}=panel(),coin=M.geometry();
    ring(0,0,.79,.79,.04,"#170d0b",.38);
    ring(0,0,.78,.048,.06,gold,.76);
    ring(0,0,.68,.017,.065,cream,.68);
    BL.pokerFloor.coinMark(coin,0,0,0,.54,cream);
    return pack(M.merge(g,M.moved(M.turnedX(coin,pi/2),0,0,.08)),.28);
  };
  const buildSteps=function* (add,lite,slice,cx,levels,clearance){
    const [frame,lamps,copper]=surround(lite),prints=builders(),mark=seal(),jamb=gate(lite),dial=orrery(lite);
    yield* BL.buildTasks.pause(slice);
    for(const y of levels){
      const deep=y===levels[1],glass=seascape(deep,false,lite);
      yield* BL.buildTasks.pause(slice);
      const partner=seascape(deep,true,lite);
      yield* BL.buildTasks.pause(slice);
      const floor=pavement(deep,lite);
      for(const s of [-1,1]){
        const x=cx+s*20.9;
        for(const dir of [-1,1]){
          const yaw=dir<0?pi:0;
          const art=dir>0?prints[(deep?2:0)+(s>0?1:0)]:dir===s?partner:glass;
          add(art,x,y,dir*12.18,yaw);
          if(dir>0)add(mark,x,y+10.94,12.42);
          add(dial,cx+s*12.17,y+3.085,dir*6.4,-s*pi/2);
          add(dir>0?copper:frame,x,y,dir*12.183,yaw);
          add(lamps,x,y,dir*12.183,yaw);
        }
        add(floor,cx+s*14.3,y,-22,s<0?pi:0);
        add(jamb,cx+s*12.23,y,0,-s*pi/2);
      }
      yield* BL.buildTasks.pause(slice);
    }
    const rays=mobiles(add,rayKit(lite),cx,levels,clearance);
    yield* BL.buildTasks.pause(slice);
    return {rays,leaf:doorLeaf()};
  };
  BL.pokerGalleryArt=Object.freeze({panel,upholstery,tray,latticeSteps,buildSteps});
})();
