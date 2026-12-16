// The Ember Den's house combo. Hall coordinates, with the players facing +z.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene, Q = BL.math.quat;
  const stand = Object.freeze({ kind:"bandstand", x:-16.06, z:-33.87, hx:6.76, hz:2.04, solid:true });
  // A pair of bongos on its own stand beside the hats, for the drummer's left
  // hand. Kit coordinates: x to his left, z forward, y the height of the heads.
  // Both kits tip the heads toward his shoulder by `tilt` radians.
  // Leave space for both rims and the tuning lugs between the shells.
  const bongos = Object.freeze({ x:1.45, y:.86, z:.5, tilt:.3, gap:.196 });
  // The crash hangs off a boom. Its stand clears the front of the kick.
  const boom = Object.freeze({ x:-.68, y:1.36, z:1.84 });
  const firesideCrash=.36;
  const brass="#d49746", gold="#ffda83", ebony="#17141e", cream="#ffedc8", oxblood="#76203c";
  const blue="#123549", teal="#226569", steel="#adc1c4", pearl="#fff0bd";
  const halfPi=Math.PI/2, clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{ x=clamp(x); return x*x*(3-2*x); };
  function put(parent,geometry,x=0,y=0,z=0,yaw=0) {
    const n=S.createNode({geometry,position:{x,y,z}});
    n.rotation.y=yaw;
    if(parent)S.addChild(parent,n);
    return n;
  }
  // The reduced floor capture keeps character parts even below its prop
  // size cutoff. Keep the silhouette, leaving strings, valves and individual
  // finger joints to the full capture. Both use the live playing pose.
  function putPart(parent,geometry,x,y,z,yaw) {
    return put(parent,M.characterGeometry(geometry),x,y,z,yaw);
  }
  const box=(x,y,z,w,h,d,color,emissive=.38)=>M.box({w,h,d,color,emissive,offset:{x,y,z}});
  const lathe=(profile,color,emissive=.44,segments=12)=>M.lathe({profile,color,emissive,segments});
  const disc=(x,y,z,r,d,c,e=.5,n=16)=>M.moved(M.turnedX(lathe([[0,0],[r,0],[r,d],[0,d]],c,e,n),halfPi),x,y,z);
  const line=(a,b,w,c,e=.48)=>M.beam(...a,...b,w,c,e);
  function stage(far=false) {
    const w=2*stand.hx,d=2*stand.hz,front=stand.hz,back=-front+.16;
    const p=[box(0,.21,0,w,.42,d,"#311520"),box(0,.438,0,w-.08,.036,d-.08,oxblood),
      box(0,.09,0,w+.02,.054,d+.02,brass),box(0,.39,0,w+.028,.036,d+.028,gold,.67)];
    // Recessed footlights and a brass fan at each end of the velvet apron.
    p.push(box(0,.238,front,w-.064,.203,.026,"#142334"),
      box(0,.135,front,w-.065,.017,.04,brass),box(0,.333,front,w-.065,.017,.04,brass));
    const lights=11,spacing=(stand.hx-.53)/lights,fan=stand.hx-.21;
    for(let i=-lights;i<=lights;i++){
      const x=i*spacing;
      if(far){p.push(box(x,.234,front+.037,.11,.1,.04,pearl,1.16));continue;}
      p.push(disc(x,.234,front+.013,.082,.024,brass),disc(x,.234,front+.037,.049,.025,pearl,1.16,10));
      if(i<lights)for(const side of [-1,1]){
        const u=x+spacing/2;
        p.push(line([u-.152,.234,front+.019],[u,.234+.066*side,front+.019],.014,brass),
          line([u,.234+.066*side,front+.019],[u+.152,.234,front+.019],.014,brass));
      }
    }
    for(const side of [-1,1]){
      if(far){
        const x=side*(stand.hx-.391);
        p.push(box(x,.86,1.133,.17,.8,.17,brass),disc(x,1.42,1.133,.18,.12,pearl,1.12,8));
        continue;
      }
      for(let j=-2;j<=2;j++)p.push(line([side*fan,.146,front+.026],[side*(fan+.067*j),.322,front+.026],.019,gold));
      for(const inset of [.143,.221]){
        const end=stand.hx-inset,z=front-inset;
        p.push(box(0,.458,side*z,2*(end-.249),.006,.016,brass),
          box(side*end,.458,0,.016,.006,2*(z-.249),brass));
        for(const edge of [-1,1])p.push(line([side*(end-.25),.458,edge*z],[side*end,.458,edge*(z-.25)],.015,brass));
      }
      // Opal globe lamps sit outboard of the front line.
      const x=side*(stand.hx-.391),z=1.133;
      p.push(M.moved(lathe([[0,0],[.219,0],[.219,.047],[.129,.091],[.087,.168],[.077,.664],
        [.129,.727],[.159,.764],[.144,.815],[0,.815]],brass),x,.46,z),
        M.moved(lathe([[.088,.178],[.094,.183],[.088,.629],[.081,.664]],blue),x,.46,z),
        M.moved(lathe([[.118,0],[.176,.083],[.19,.17],[.164,.25],[.081,.315],[0,.328]],pearl,1.12,16),x,1.259,z));
    }
    // Stepped lacquer screen, a crescent over a skyline.
    for(let i=-7;i<=7;i++){
      const x=i*.86,h=4.93-.2*Math.abs(i);
      p.push(box(x,h/2+.22,back,.854,h-.44,.15,blue),
        box(x,h,back,.856,.052,.19,brass),box(x-.412,h/2+.22,back+.081,.022,h-.44,.022,"#507477"));
      if(far){
        const v=2.45+.58*Math.sin(i*2.7)+.32*Math.cos(i*17);
        p.push(box(x,v/2+.22,back+.11,.63,v-.44,.047,ebony),
          box(x,v-.18,back+.14,.14,.071,.014,gold,.88),box(x-.17,v-.43,back+.14,.12,.06,.014,"#82cace",.88));
        continue;
      }
      for(let k=-1;k<=1;k++){
        const u=x+k*.271,v=2.45+.58*Math.sin(i*2.7+k*1.5)+.32*Math.cos(i*17+k);
        p.push(box(u,v/2+.22,back+.11,.253,v-.44,.047,k?ebony:"#102030"));
        if(k===0 && Math.abs(i)!==2 && i!==1)p.push(box(u,v+.059,back+.11,.162,.128,.045,ebony),
          box(u,v+.198,back+.11,.018,.162,.021,brass));
        for(let j=0;j<3;j++)if((i+j+k)%3)
          p.push(box(u,v-.13-.14*j,back+.14,.118,.05,.013,(i+j)%2?gold:"#82cace",.88));
      }
    }
    for(const side of [-1,1]){
      for(const [x,y,r] of [[.94,4.342,.078],[1.68,4.197,.043],[2.429,3.454,.054],[3.75,3.317,.063],[4.657,3.512,.034]]){
        p.push(M.moved(M.prism([[0,-r],[.26*r,-.22*r],[.86*r,0],[.26*r,.22*r],
          [0,r],[-.26*r,.22*r],[-.86*r,0],[-.26*r,-.22*r]],.014,pearl,.94),side*x,y,back+.114));
      }
    }
    p.push(disc(0,3.99,back+.09,.73,.026,gold,1.05,32),disc(.216,4.135,back+.12,.615,.016,blue,.48,32));
    for(const side of [-1,1]){
      for(let j=0;j<3;j++){
        const y=3.71+.127*j,w=3.91-j*.65;
        p.push(box(side*(1+w/2),y,back+.16,w,.027,.04,brass,.69));
      }
      for(let j=0;j<3;j++){
        const x=side*(stand.hx-.46+j*.15),h=3.56-.34*j;
        p.push(box(x,h/2+.22,back+.07,.125,h-.44,.29,teal),box(x,h/2+.22,back+.23,.048,h-.44,.04,brass),
          box(x,h,back+.07,.128,.115,.29,pearl,1.09));
      }
    }
    return M.merge(...p);
  }

  // Search by absolute position every frame. A late arrival, a seek and a loop
  // all land on the same gesture, with the contact at the attack, not after it.
  function prior(notes,stride,t) {
    let lo=0,hi=notes.length/stride;
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(notes[mid*stride]<=t)lo=mid+1;else hi=mid;
    }
    return (lo-1)*stride;
  }
  // Peaks of the smoothed level of each recording, in score ticks. The
  // band shares a phrase, with each player leaning in at a different time.
  const peaks={
    docks:[770,962,1165,1570,1895,2095,2480,2673,3419,3602,4067,4282,4554,4904,5093,5718,5947,6402,6652,7035,7327,7610,7831,8034,8209],
    fourway:[176,534,798,1222,1424,2165,2653,2909,3155,3536,3838,4248,4456,4732,5101,5391,5794,6156,6340,6563,6767,7032,7547,8090,8582,8892,9180,9811,10077,10307,10526,10939,11236,11721,12143,12416,13200,13633,13927,14194,14439,14677],
    shadows:[392,579,950,1247,1570,2412,2621,2925,3210,3412,3803,3983,4183,4365,4737,4952,5447,5715,5915,6312,6509,6782,7074,7283,7672,8028,8598,8888,9378,9663,10038,10235,10420,10625,10898,11217,11483,11660,11942,12172,12733,12967,13234,13704,14001,14640,14839,15414,15955,16307,16826,17099,17281,17667,17863,18294,18497],
    joy:[190,544,1048,1246,1544,1849,2533,2717,3193,4120,4297,4630,4966,5249,5551,5792,6212,6941,7300,7951,8142,8439,8635,8923,9217,9424,9603,10033],
    fireside:[189,672,1273,1491,1814,2343,2593,2925,3181,3649,3849,4243,4537,4815,5067,5244,5426,5889,6142,6478,6756,7204,7413],
    midnight:[311,788,1005,1374,1595,1792,2061,2238,2793,3209,3400,3589,3861,4333,4787,5074,5385,5775,5978,6296,6549,6802,7111,7325,7593,8025,8221,8431],
    rain:[53,377,873,1194,1704,2297,2635,2819,3546,3733,4000,4411,4722,4989,5223,5750,6022,6286,6561,6749,7026,7339,7706,7908,8179],
    swing:[255,438,828,1117,1616,1901,2443,2653,2840,3246,3463,3679,4043,4368,4835,5016,5214,5526,5989,6196,6424,6659,7242,7459,7735,8221,8456],
  };
  // Piano leads, in score ticks. Four-Way hands off to the bass
  // well before the trumpet returns. Joy is a piano trio throughout.
  const pianoLeads={
    swing:[0,771],fourway:[5670,9344],midnight:[0,530,4149,6642],
    shadows:[0,1673,12267,15214],rain:[0,719,3313,5470],joy:[0,10234],
    fireside:[0,618,4149,5932],docks:[0,716]
  };
  // Featured entrances, long tones, fills and runs. Each cue pairs a
  // score tick with a chair in stage order (bass, drums, horn, piano).
  const exchanges={
    swing:[255,3,828,2,1616,2,2443,0,3463,1,4043,3,5016,2,5526,1,6424,3,6659,0,7459,2,8221,1],
    fourway:[534,1,1222,0,2165,0,2653,2,3155,1,3838,2,4248,3,5101,0,5794,3,6767,0,7547,3,8090,3,
      8582,0,9180,1,10307,0,10939,0,12143,3,13200,2,13360,1,13633,1,13890,1,14194,1,14677,2],
    midnight:[311,3,788,2,1374,2,1792,3,2238,1,2793,0,3209,2,4333,3,5074,0,5775,3,6296,3,6802,2,7593,1,8025,2],
    shadows:[392,3,1247,3,1885,0,2412,2,3412,0,3983,2,4737,2,5447,2,6312,3,6509,0,6869,1,7283,2,
      8028,0,8598,2,9378,0,10235,2,10898,1,11217,2,11660,1,12172,2,12733,3,13704,0,14640,3,
      15414,2,15955,1,16307,0,17099,3,17667,2,18497,2],
    rain:[377,3,873,2,1704,2,2297,1,2819,0,3546,3,4411,3,4722,1,5223,3,5750,2,6561,2,7026,1,7706,3,8179,0],
    joy:[190,3,544,1,1048,0,1849,3,2717,1,3193,1,4120,3,4966,0,5551,3,6212,0,6941,1,7300,0,8142,3,8923,0,9424,1,10033,3],
    fireside:[189,3,672,2,1273,1,1814,3,2343,0,2925,2,3849,2,4537,3,5067,1,5426,3,5889,0,6478,2,7204,3],
    docks:[770,2,1165,2,1570,3,2095,2,2673,2,3419,3,4067,2,4554,2,5093,2,5718,3,6402,2,7035,3,7610,2,8034,2]
  };
  function phrase(times,t) {
    const i=prior(times,1,t);
    return Math.max(i<0?0:1-ease((t-times[i])/78),i+1===times.length?0:1-ease((times[i+1]-t)/92));
  }
  // Cue an entrance across any intervening short notes. The horn player
  // breathes first, then the other three answer the same pickup.
  function entrance(notes,t) {
    let cue=0;
    for(let i=prior(notes,3,t-38)+3;i<notes.length && notes[i]<t+55;i+=3){
      if(i && notes[i]-notes[i-2]<35)continue;
      const age=t-notes[i];
      cue=Math.max(cue,ease((age+55)/41)*ease((38-age)/52));
    }
    return cue;
  }
  // A wide pulse carries the wrist and a short one closes the fingers.
  // Use the available space between attacks even in a fast run.
  function stroke(notes,stride,i,t,rise=5,fall=8) {
    const after=i<0?Infinity:t-notes[i],before=i+stride<notes.length?notes[i+stride]-t:Infinity;
    return 1-ease(after/fall)*ease(before/rise);
  }
  function distance(events,t) {
    const i=prior(events,1,t);
    return Math.min(i<0?Infinity:t-events[i],i+1<events.length?events[i+1]-t:Infinity);
  }
  function shiftAt(notes,i,t,span) {
    if(i+2>=notes.length)return 0;
    const ticks=i<0?span:Math.min(span,notes[i+2]-notes[i]);
    return ease(1-(notes[i+2]-t)/ticks);
  }
  function aim(n,x,y,z,u,v,w) {
    const dx=u-x,dy=v-y,dz=w-z;
    n.position.x=x;n.position.y=y;n.position.z=z;
    n.rotation.y=Math.atan2(dx,dz);n.rotation.x=-Math.atan2(dy,Math.hypot(dx,dz));
    n.scale.z=Math.hypot(dx,dy,dz);
  }
  // Swing each sleeve from its rest direction without rolling the cloth.
  // Yaw from the elbow's horizontal projection spins as the arm passes
  // through vertical. Upper arms hang down and forearms point forward.
  const hanging=Q.create();
  Q.fromAxisAngle(hanging,1,0,0,halfPi);
  function aimSleeve(n,x,y,z,u,v,w,upper) {
    const dx=u-x,dy=v-y,dz=w-z,length=Math.hypot(dx,dy,dz),q=n.quaternion;
    n.position.x=x;n.position.y=y;n.position.z=z;
    n.scale.z=length;
    // Shortest arc [rest cross direction, length + rest dot direction].
    q[0]=upper?-dz:-dy;q[1]=upper?0:dx;q[2]=upper?dx:0;
    q[3]=length+(upper?-dy:dz);
    if(q[3]<1e-9)Q.fromAxisAngle(q,1,0,0,Math.PI);
    else Q.normalize(q);
    if(upper)Q.multiply(q,q,hanging);
  }
  const shirt="#dcd9c9";
  // The house tailor wraps the lapels, pocket and skirt onto the posed
  // jacket. Fit only the collar and silk over that same surface.
  function dress(rig,role) {
    if(!rig.wear.fitted)return;
    const tie=role==="bass" || role==="keys",detail=[];
    const panel=(points,z,c)=>detail.push(M.moved(M.prism(points,.006,c,.12),0,0,z));
    for(const side of [-1,1]){
      const fold=[[tie?.034:.071,.997],[.122,.879],[.218,1.093],[.122,1.096]];
      if(side<0)fold.reverse();
      panel(fold.map(([x,y])=>[side*x,y]),.331,"#efe9dc");
    }
    if(tie){
      const silk=role==="bass"?"#532b33":"#263745";
      // Line the blade like the house ties. A different diagonal covers
      // the seams where the wrap subdivides the front over the chest.
      const blade=[[0,.374],[.054,.443],[.031,1.02],[-.031,1.02],[-.054,.443]];
      panel(blade,.31,silk);
      panel(blade.slice(2).concat(blade.slice(0,2)),.304,silk);
      panel([[-.032,.99],[.032,.99],[.057,1.065],[-.057,1.065]],.322,silk);
    }else{
      panel([[0,.831],[.126,1.1],[-.126,1.1]],.312,"#392c24");
      detail.push(box(0,.657,.313,.014,.352,.007,"#aaa99e",.1));
      for(const y of [.58,.76])detail.push(disc(0,y,.321,.013,.006,shirt,.21,8));
    }
    rig.wear.vest(M.merge(...detail),{edge:.035,gap:.0095,hug:.3,surfaceNormals:true,oldHx:.6});
  }
  function stageParts() {
    const cloth=BL.clankerDress.jacketColor("jazz");
    const sleeve=(profile,c)=>M.turnedX(lathe(profile,c,c===cloth?0:.4,10),halfPi);
    const skin="#221e20";
    const upper=sleeve([[0,-.32],[.16,-.224],[.229,.045],[.217,.36],[.185,.934],[.144,1.135],[0,1.26]],cloth);
    const lower=M.merge(sleeve([[0,-.235],[.159,-.105],[.184,.036],[.192,.22],[.143,.783],[0,.81]],cloth),
      sleeve([[.145,.747],[.144,.803],[.136,.837]],cloth),sleeve([[0,.829],[.126,.829],[.117,.906],[0,.915]],shirt),
      sleeve([[0,.894],[.089,.894],[.082,1.069],[0,1.09]],skin));
    const stool=[lathe([[0,0],[.37,0],[.36,.04],[.068,.1],[.068,.428],[.412,.453],[.435,.56],[0,.56]],ebony),
      lathe([[.415,.46],[.429,.486]],brass)];
    // The soloist steps back to his stool. Keep the tread behind his heels.
    const soloStool=M.merge(...stool,box(0,.292,.493,.89,.04,.181,ebony),
      box(0,.298,.58,.89,.028,.02,brass),line([0,.18,0],[0,.27,.493],.047,steel));
    const drumStool=M.merge(...stool);
    stool.push(box(0,.297,.596,.885,.043,.214,ebony),
      box(0,.305,.705,.877,.028,.024,brass));
    for(const side of [-1,1])stool.push(line([0,.16,0],[side*.358,.28,.598],.047,steel));
    return {upper,lower,soloStool,drumStool,stool:M.merge(...stool)};
  }
  function playerParts(parts) {
    const {curvedFinger,bolster}=BL.pokerConcert,local=(x,y,z)=>[x,y,z],tips="#342c29";
    return {...parts,
      // The pianist and horn player share broad knuckles and rounded pads.
      root:M.merge(curvedFinger([[0,0,-.022,.03],[0,.006,.018,.033],[0,.005,.067,.029],
        [0,0,.095,.026]],tips,local),bolster(local,0,0,.094,.063,.065,.062,tips)),
      // The horn grip folds farther back than the pianist's. Start
      // with a narrow socket at the pivot and flare only past the palm.
      hornRoot:M.merge(curvedFinger([[0,0,0,.011],[0,0,.023,.024],[0,.003,.048,.031],
        [0,.004,.074,.029],[0,0,.095,.026]],tips,local),bolster(local,0,0,.094,.063,.065,.062,tips)),
      tip:curvedFinger([[0,0,-.014,.025],[0,.005,.016,.027],[0,.01,.049,.026],
        [0,.007,.075,.024],[0,.001,.09,.02],[0,-.002,.096,.012]],tips,local),
      shadow:M.merge(lathe([[0,0],[1.22,0],[1.22,.002],[0,.002]],"#802139",.41,24),
        lathe([[0,.002],[1.059,.002],[1.059,.004],[0,.004]],"#89263a",.42,24),
        lathe([[0,.004],[.84,.004],[.84,.006],[0,.006]],"#611932",.41,20))};
  }
  // Both keyboard and horn use the quartet's rounded palm and tapered
  // fingers. Solve in the plane of each knuckle, keeping both bones the
  // same length as the pad follows the key down and back up.
  function keyHand(hand,parts,side,keys) {
    const {bolster,curvedFinger}=BL.pokerConcert,local=(x,y,z)=>[x,y,z];
    const lower=!keys && side<0,width=keys?.072:lower?.061:.068,skin="#1a191a";
    const palm=[];
    if(lower){
      // One continuous back from the cuff to the knuckle line. Broaden
      // across the metacarpals and taper down the little-finger side.
      const back=M.turnedX(lathe([[0,-.071],[.076,-.053],[.098,-.018],[.122,.028],
        [.135,.079],[.136,.117],[.118,.145],[0,.154]],t=>t<.22?skin:t<.42?"#221f20":t<.67?"#292424":"#342c29",.49,16),halfPi);
      const v=back.verts;
      for(let i=0;i<v.length;i+=3){
        const x=v[i],z=v[i+2],f=ease((z+.018)/.134);
        v[i+1]=v[i+1]*(.84-.425*f)+f*(.035-1.45*x*x+.076*x);
        v[i+2]+=f*(.082*x-1.4*x*x);
      }
      palm.push(back);
    }else palm.push(bolster(local,0,0,.025,4*width,.168,.19,skin),
      bolster(local,0,.024,.079,4*width,.12,.123,"#1e1e20"));
    const thumb=keys?[[.075,0,.016,.046],[.123,-.017,.056,.042],[.155,-.043,.117,.035],
        [.165,-.054,.148,.029],[.162,-.058,.161,.017]]
      :[[.067,-.014,.014,.043],[.092,-.071,.071,.038],[.094,-.111,.147,.03],[.09,-.115,.211,.02]];
    const thumbMesh=curvedFinger(thumb.map(([x,y,z,r])=>[-side*x,y,z,r]),"#2b2929",local);
    hand.thumb=put(hand,thumbMesh);
    const fingers=[],sizes=keys?[.99,1.04,1,.93]:[.98,1.02,1,.89];
    // Set the pivots inside the arch, the middle knuckle leading.
    const arch=lower?[[.019,.101],[.026,.11],[.022,.105],[.008,.091]]:null;
    for(let j=0;j<4;j++){
      const x=side*(j-1.5)*width,y=lower?arch[j][0]:.024,z=lower?arch[j][1]:.096;
      if(!lower)palm.push(bolster(local,x,.024,.091,.083,.087,.094,skin));
      const base=put(hand,keys?parts.root:parts.hornRoot,x,y,z);
      const end=put(base,parts.tip,0,0,.094);
      const size=sizes[j];
      base.scale.x=base.scale.y=base.scale.z=size;
      // Turn the bending plane so each pad stays over its own key.
      const fan=keys?0:side*(j-1.5)*(.057-width);
      const flex=Q.create();
      base.quaternion=Q.create();
      fingers.push((height,reach,across=0)=>{
        const dx=across+fan,dy=height-y,dz=Math.hypot(reach-z,dx);
        const bend=Math.acos(clamp(Math.hypot(dy,dz)/(.188*size)));
        const angle=Math.atan2(-dy,dz)-bend,yaw=Math.atan2(dx,reach-z);
        Q.fromEuler(base.quaternion,0,yaw,0);
        Q.fromEuler(flex,angle,0,0);
        Q.multiply(base.quaternion,base.quaternion,flex);
        end.rotation.x=2*bend;
      });
    }
    hand.geometry=M.characterGeometry(M.merge(...palm));
    return fingers;
  }
  // Measure the standing leg in stage units before posing the stool.
  // Aim both bones from their standing directions, keeping the shoe level.
  function standLeg(rig,side) {
    const hip=rig.drawn("leg"+side),knee=rig.drawn("shin"+side),foot=rig.drawn("shin"+side+"Foot");
    const upper=hip.quaternion.slice(),lower=Q.create(),shoe=Q.create();
    Q.multiply(lower,upper,knee.quaternion);
    Q.multiply(shoe,lower,foot.quaternion);
    const turn=Q.create(),inv=Q.create();
    function bone(a,b,base) {
      const x=b.world[12]-a.world[12],y=b.world[13]-a.world[13],z=b.world[14]-a.world[14];
      const length=Math.hypot(x,y,z);
      function swing(out,u,v,w) {
        turn[0]=y*w-z*v;turn[1]=z*u-x*w;turn[2]=x*v-y*u;
        turn[3]=length*Math.hypot(u,v,w)+x*u+y*v+z*w;
        Q.normalize(turn);
        Q.copy(out,Q.multiply(turn,turn,base));
      }
      return {x,y,z,length,swing};
    }
    function relative(out,parent,world){
      inv[0]=-parent[0];inv[1]=-parent[1];inv[2]=-parent[2];inv[3]=parent[3];
      Q.copy(out,Q.multiply(inv,inv,world));
    }
    const a=bone(hip,knee,upper),b=bone(knee,foot,lower);
    return (root,step,lift)=>{
      const x=a.x+b.x-root.x-.39*step,y=a.y+b.y-root.y+.104*lift,z=a.z+b.z-root.z+.24*step;
      const d=Math.hypot(x,y,z),u=x/d,v=y/d,w=z/d;
      const along=(a.length*a.length-b.length*b.length+d*d)/(2*d);
      // Project the knee forward as the hips sink onto the leading leg.
      const forward=.32*(step+lift-root.y),dot=a.x*u+a.y*v+(a.z+forward)*w;
      const px=a.x-u*dot,py=a.y-v*dot,pz=a.z+forward-w*dot;
      const bend=Math.sqrt(Math.max(0,a.length*a.length-along*along))/Math.max(.0001,Math.hypot(px,py,pz));
      const kx=u*along+px*bend,ky=v*along+py*bend,kz=w*along+pz*bend;
      a.swing(hip.quaternion,kx,ky,kz);
      b.swing(knee.quaternion,x-kx,y-ky,z-kz);
      Q.fromEuler(turn,.12*lift,-.29*step,0);
      relative(foot.quaternion,knee.quaternion,Q.multiply(turn,turn,shoe));
      relative(knee.quaternion,hip.quaternion,knee.quaternion);
    };
  }

  // Sample the house rig's own standing and stool poses once. Blend the
  // joint chains from the song clock so a seek also lands on the seat.
  function soloSeat(rig,seat,parts) {
    const z=-.68;
    putPart(seat,parts.soloStool,0,0,z);
    const stool={stool:true};
    function setPose(down){
      rig.poseManaged(1,0,down?.58:0,down?z:0,0,0,false,!down,down?"sit":"",stool);
    }
    let last=0;
    if(!rig.body)return amount=>{
      if((amount>=.5)!==(last>=.5))setPose(amount>=.5);
      last=amount;
    };
    const leading=standLeg(rig,"R"),planted=standLeg(rig,"L");
    let moving=false;
    const nodes=new Set();
    for(const name of ["head","armR","armL","shinR","shinL","shinRFoot","shinLFoot","abdomenMesh","weldNode"]){
      for(let n=rig.drawn(name);n && n!==seat;n=n.parent)nodes.add(n);
    }
    const pose=n=>({ ...n.position,q:n.quaternion?.slice(),scale:{...n.scale} });
    const joints=Array.from(nodes,n=>({n,a:pose(n)}));
    // The house rig eases a new move over 200 ms, consuming at most
    // 100 ms per sync. Finish that fade before saving the bent legs and
    // hip height, or the full stool offset lifts a half-standing body.
    function settle(down){
      setPose(down);
      S.updateWorld(rig.root);
      rig.body.notePosed(.1);
      S.updateWorld(rig.root);
    }
    settle(true);
    for(const joint of joints)joint.b=pose(joint.n);
    settle(false);
    const head=rig.drawn("head"),spine=rig.drawn("abdomen");
    // One clock drives both directions, including the landing frame.
    // Don't start another house pose change halfway to the stool.
    return (amount,step,weight)=>{
      for(let j=0;j<joints.length;j++){
        const {n,a,b}=joints[j];
        // Restore the legs and root once after a step. During the step
        // the leg solver supplies their pose from the standing joints.
        if(amount===last && (!moving || step>0) && n!==head && n!==spine)continue;
        n.position.x=a.x+(b.x-a.x)*amount;
        n.position.y=a.y+(b.y-a.y)*amount;
        n.position.z=a.z+(b.z-a.z)*amount;
        n.scale.x=a.scale.x+(b.scale.x-a.scale.x)*amount;
        n.scale.y=a.scale.y+(b.scale.y-a.scale.y)*amount;
        n.scale.z=a.scale.z+(b.scale.z-a.scale.z)*amount;
        if(a.q && b.q){
          Q.copy(n.quaternion,a.q);
          Q.slerpTo(n.quaternion,b.q,amount);
        }
      }
      moving=step>0;
      if(moving){
        const lift=4*step*(1-step),root=rig.root.position;
        root.x=-.305*weight;root.z=.162*weight;root.y=-.113*weight-.042*lift;
        leading(root,step,lift);
        planted(root,0,0);
      }
      last=amount;
    };
  }

  // A broad fade across rests keeps the wash steady between attacks.
  // The horn's release is explicit, including its longest held notes.
  function inPhrase(notes,stride,i,t) {
    const age=i<0?Infinity:t-notes[i+(stride===3?1:0)];
    const wait=i+stride>=notes.length?Infinity:notes[i+stride]-t;
    return 1-ease((age-90)/84)*ease((wait-18)/63);
  }
  // Use the warm highlight already carried by each instance. Keep the
  // fixed hall lamps, parked instruments and shared suit meshes untouched.
  function stageLight(body,arms,keys) {
    // The pianist is nearest the bar lamp. Warm the other players
    // through their own highlights without taking a lamp from the room.
    const bright=keys?.054:.105,shade=keys?.21:.06;
    let last=0;
    function wash(node,level) {
      if(node.geometry){
        // The negative half of the renderer's highlight channel
        // attenuates the incoming colour, including the house light.
        node.highlight=Math.max(0,level);
        node.scorch=Math.max(0,-level);
      }
      for(let i=0;i<node.children.length;i++)wash(node.children[i],level);
    }
    return (music,playing)=>{
      const level=music*(bright*playing-shade*(1-playing));
      if(level===last)return;
      last=level;
      wash(body,level);wash(arms,level);
    };
  }

  const chairPositions={
    bass:[-4.22,-.44,.21],drums:[-.68,-.95,.073],lead:[1.93,.11,-.43],keys:[5.02,-.44,-.74]
  };
  function accessories(head,lead,keys,parts) {
    if(lead){
      const hat=putPart(head,parts.hat ||= M.merge(
        lathe([[0,0],[.413,0],[.418,.018],[.35,.036],[.318,.207],[.286,.231],[.218,.211],[0,.211]],"#242527",.36,20),
        lathe([[.352,.037],[.345,.085]],"#171719",.36,20)),0,.46,.167);
      hat.scale.z=1.095;hat.rotation.z=-.053;
    }
    if(keys && !parts.glasses){
      // Open wire frames keep both eyes visible through a blink.
      const metal="#725946",glasses=[line([-.028,.309,.51],[.028,.309,.51],.009,metal)];
      for(const side of [-1,1]){
        const rim=M.turnedX(M.torus(.08,.006,metal,.4,20,5),halfPi);
        for(let k=1;k<rim.verts.length;k+=3)rim.verts[k]*=.8;
        glasses.push(M.moved(rim,side*.106,.305,.509),line([side*.184,.31,.507],[side*.273,.31,.45],.009,metal),
          line([side*.273,.31,.45],[side*.293,.256,.177],.009,metal));
      }
      parts.glasses=M.merge(...glasses);
    }
    if(keys)putPart(head,parts.glasses);
  }

  function musician(group,parts,role) {
    const [x,z,yaw]=chairPositions[role];
    const drummer=role==="drums",seated=drummer || role==="keys";
    const seat=put(group,null,x,.458,z,yaw),rig=BL.pokerCrowdModels.houseAgent(seat,0,0,0,false,"jazz");
    dress(rig,role);
    const stoolX=drummer?.34:0,stoolZ=drummer?-.115:0;
    put(seat,parts.shadow,stoolX,0,stoolZ+.13).scale.z=.76;
    if(seated){
      putPart(seat,drummer?parts.drumStool:parts.stool,stoolX,0,stoolZ);
      rig.poseManaged(1,stoolX,.58,stoolZ,0,0,false,false,"sit",{stool:true});
    }
    // Read the dressed joints in the player's own frame before the stage is placed.
    S.updateWorld(rig.root);
    const head=rig.drawn("head"),arms=put(seat,null);
    const lead=role==="lead",keys=role==="keys",bass=role==="bass";
    const sit=lead?soloSeat(rig,seat,parts):null;
    let shoulderLift=0,twist=0,rest=0,down=0,step=0,shift=0;
    const waist=seated?.99:1.06,sy=seated?1.55:1.63,sz=seated?.104:.168;
    const shoulder=new Float64Array(3);
    const shoulderWorld=lead && rig.body?new Float64Array(3):null;
    const spine=rig.body && rig.drawn("abdomen"),spineBase=spine?.quaternion.slice(),sway=Q.create();
    const base=head.quaternion?.slice(),nod=Q.create(),turn=Q.create(),sync=rig.root.beforeWorld;
    rig.root.beforeWorld=parent=>{
      if(sync)sync(parent);
      rig.drawn("armL").visible=rig.drawn("armR").visible=false;
      if(sit)sit(down,step,shift);
      if(spine)Q.copy(spine.quaternion,Q.multiply(turn,sway,sit?spine.quaternion:spineBase));
      if(base)Q.copy(head.quaternion,Q.multiply(turn,sit?head.quaternion:base,nod));
    };
    accessories(head,lead,keys,parts);
    const chair=bass?0:role==="drums"?1:lead?2:3,part=keys?0:bass?1:2;
    function arm(side) {
      const upper=putPart(arms,parts.upper),lower=putPart(arms,parts.lower),hand=put(arms,null);
      upper.quaternion=Q.create();lower.quaternion=Q.create();
      const fingers=lead || keys?keyHand(hand,parts,side,keys):null;
      // Heel to shoulder in the same waist frame as the jacket. Pull the
      // elbow back at rest, then let it open out as the wrist comes up.
      const socket=shoulderWorld?rig.drawn(side>0?"armL":"armR"):null;
      function move(x,y,z,sling=0,inverse=null,leadX=0,guide=0,strokeArm=null) {
        Q.rotateVec(shoulder,sway,.466*side,sy-waist,sz);
        const pose=rig.root,co=Math.cos(pose.rotation.y),si=Math.sin(pose.rotation.y);
        let ax=pose.position.x+co*shoulder[0]+si*shoulder[2];
        let ay=waist+shoulder[1]+shoulderLift+(bass?pose.position.y:0);
        let az=pose.position.z+co*shoulder[2]-si*shoulder[0];
        const follow=Math.max(down,step);
        if(socket && inverse && follow>0){
          // Hidden arms have stale world matrices. Follow the shoulder
          // pivot from clanker-model in the posed chest's frame.
          const p=socket.position;
          Q.rotateVec(shoulder,socket.quaternion,-side*1.2*.053,-.5*.053,1.7*.053);
          BL.math.mat4.transformPoint(shoulderWorld,socket.parent.world,p.x+shoulder[0],p.y+shoulder[1],p.z+shoulder[2]);
          BL.math.mat4.transformPoint(shoulder,inverse,shoulderWorld[0],shoulderWorld[1],shoulderWorld[2]);
          ax+=(shoulder[0]-ax)*follow;ay+=(shoulder[1]-ay)*follow;az+=(shoulder[2]-az)*follow;
        }
        let ex,ey,ez;
        if(guide){
          strokeArm.align(ax,ay,az,x,y,z,hand.quaternion,guide);
          x=strokeArm.wx;y=strokeArm.wy;z=strokeArm.wz;
        }
        if(guide===1){
          ex=strokeArm.x;ey=strokeArm.y;ez=strokeArm.z;
        }else{
          const dx=x-ax,dy=y-ay,dz=z-az,d=Math.hypot(dx,dy,dz)||1;
          const u=dx/d,v=dy/d,w=dz/d,back=ease((-v-.49)*2.2);
          // A suspended horn lets the upper arms drop alongside the ribs.
          let px=side*(drummer?.445+Math.max(0,-side*twist):.53-.34*back-.23*rest-.26*sling+.36*down)+leadX;
          // Lift the elbow as the paired sticks come out of the bag.
          let py=drummer?.84*sling-1:-1,pz=drummer?-.88+.47*sling:-.88*back-.52*rest-.38*sling;
          // Blend the elbow direction, keeping both sleeve lengths as
          // the drummer lifts or puts away the sticks.
          if(guide){
            px+=(strokeArm.x-ax-px)*guide;
            py+=(strokeArm.y-ay-py)*guide;
            pz+=(strokeArm.z-az-pz)*guide;
          }
          const dot=px*u+py*v+pz*w;
          const a=px-dot*u,b=py-dot*v,c=pz-dot*w;
          const reach=.5*d+.012/d,bend=Math.sqrt(Math.max(.002,.57*.57-reach*reach))/Math.max(.001,Math.hypot(a,b,c));
          ex=ax+u*reach+a*bend;ey=ay+v*reach+b*bend;ez=az+w*reach+c*bend;
        }
        aimSleeve(upper,ax,ay,az,ex,ey,ez,true);
        aimSleeve(lower,ex,ey,ez,x,y,z,false);
        hand.position.x=x;hand.position.y=y;hand.position.z=z;
      }
      move.wrist=hand;move.fingers=fingers;move.forearm=lower;
      return move;
    }
    const delay=lead?0:keys?6:seated?10:3,offset=delay*.47;
    function look(feel,focus,gaze,weight,swell=0,reach=0,noteAge=0,relax=0,arc=0,linger=0) {
      down=lead?feel.sitting:0;
      if(lead){ step=feel.hornStep;shift=feel.hornWeight; }
      rest=relax;
      // Listeners breathe and blink without marking every beat.
      const t=feel.t-delay,time=t*.02;
      // A single breath before this player's first attack, even when
      // several parts enter together. Let each finish their own phrase.
      const first=lead?feel.hornIn:drummer?feel.drumsIn:bass?feel.bassIn:feel.keysIn;
      const last=lead?feel.hornOut:drummer?feel.drumsOut:bass?feel.bassOut:feel.keysOut;
      const pickup=first-feel.t,leadIn=lead?58:keys?41:drummer?34:49;
      const poise=feel.calm?0:ease((leadIn-pickup)/(.64*leadIn))*ease((pickup+6)/(.58*leadIn));
      const settleOut=ease((last+36+delay-feel.t)/(34+delay));
      const motion=feel.calm?0:feel.music*(weight===0?.2:1)*(.23+.77*settleOut);
      // Leave the deliberate reach for a stand or bag intact in the gap.
      const pause=1-feel.ready;
      gaze+=(.14*(bass || drummer?1:-1)-gaze)*pause;
      focus+=(.04-focus)*pause;
      const line=phrase(feel.peaks,t),inhale=phrase(feel.peaks,t+47);
      const cue=entrance(feel.horn,t),swing=Math.sin(time*1.57+offset);
      const breath=motion*(.54*Math.sin(time*1.79+offset)+inhale+cue*.8);
      const beat=Math.sin((t+5)*Math.PI/feel.period);
      const groove=motion*(.32+.68*weight),hold=motion*linger;
      // Glance across the kit during a phrase, then bring the eyes back
      // before a fill. Let the shoulders trail the turn of the head.
      const pocket=drummer?feel.sweep:0;
      let glance=0,follow=0,drive=0;
      if(drummer){
        const i=prior(feel.peaks,1,t+66);
        if(i>=0){
          const age=t-feel.peaks[i],length=53+((i*31)%46);
          const target=i%5===0?.72:i%5===2?-.62:i%5===4?.42:0;
          const attention=motion*(1-feel.fill);
          glance=target*attention*ease((age+66)/31)*ease((length-age)/32);
          follow=target*attention*ease((age+54)/45)*ease((length+10-age)/47);
        }
        gaze+=glance-.43*feel.stow;
        focus+=.19*feel.stow+motion*.084*feel.fill-.145*Math.abs(glance);
        drive=.42+.36*line+.35*feel.fill+.16*Math.sin(.86*time);
      }
      let rock=drummer?groove*(.066*swing-.042*drive*Math.cos(pocket-.21)-.054*line
        +.036*Math.sin(.73*time))+.075*follow-.41*feel.stow
        :groove*(.084*swing+.039*Math.sin(.77*time+offset)+.028*beat+.045*line)*(1-.62*hold)+.133*arc+(bass?feel.bassRock:0);
      let lean=drummer?.038-.105*feel.floorReach+groove*(.053+.026*drive*Math.cos(pocket-.54)+.077*line-.061*inhale+.068*feel.fill)-.064*Math.abs(follow)
        :groove*(.042+.046*Math.cos(time*1.14+offset)+.083*line-.046*inhale-.068*swell)-.06*hold-.056*arc+(bass?feel.bassLean:0);
      lean-=(lead?.038:.024)*poise;
      focus-=.048*poise;
      shoulderLift=.018*breath+.022*groove*swell+.018*hold+(lead?.031:.017)*poise;
      // Turn the jacket and shoulder sockets together. Lead with the
      // ride shoulder as the right hand passes across the body.
      twist=0;
      if(drummer)twist=feel.crossing*.22-.76*feel.stow+.18*follow
        +groove*(.069*drive*Math.sin(pocket+.48)+.072*Math.sin(.98*time+.6)+.069*cue);
      if(bass)twist=feel.bassTurn;
      // Follow the run across the keyboard. Lean in on the build,
      // then come up through the phrase peak with the head trailing.
      const solo=keys?motion*feel.pianoLead:0;
      let release=0,tiltBack=0;
      if(solo){
        const side=feel.pianoSide,push=feel.pianoPush;
        release=phrase(feel.peaks,t-9);
        tiltBack=solo*(.173*release+.053*Math.cos(time*1.72)-.087*inhale);
        rock+=solo*(.111*side+.075*Math.sin(time*1.32+.7)+.045*beat);
        lean+=solo*(.093*push+.114*inhale-.151*release+.044*beat);
        twist+=solo*(.136*side+.054*Math.sin(time*1.6));
        shoulderLift+=solo*(.038*inhale-.024*release+.02*beat);
        gaze+=solo*(.178*side-.12*release);
      }
      // Start the turn at the ribs on a held note. Let the head trail
      // the opening shoulder while the bell follows the breath.
      if(lead)twist=.106*arc-.069*hold+.045*relax*motion-.24*shift;
      // One or two listeners catch the phrase first. A third sometimes
      // joins, then the featured player can return the look on release.
      let watch=0,answer=0,direction=0;
      const feature=feel.feature;
      if(down && feature && feature!==seat && !feel.calm){
        // Seated farther back, follow a phrase from the stool. Turn
        // the eyes first, let the shoulders follow and linger over
        // the keyboard or kit before settling back between phrases.
        const age=feel.cueAge+9,length=213+(feel.cue*41)%107;
        const dx=feature.position.x-x+.68*Math.sin(yaw),dz=feature.position.z-z+.68*Math.cos(yaw);
        direction=Math.max(-1.31,Math.min(1.66,Math.atan2(dx,dz)-yaw));
        const listen=feel.music*down;
        watch=listen*ease(age/42)*ease((length-age)/56);
        const follow=listen*ease((age-9)/53)*ease((length+7-age)/62);
        twist+=.29*direction*follow;
        lean+=.044*follow;
        answer=watch*((feature===feel.bassist?-.036:.092)+.032*Math.sin(.87*time));
      }else if(feature && feel.cueAge<143 && !feel.calm){
        const cue=feel.cue,reply=feature===seat;
        const rank=(chair+cue)%4,age=feel.cueAge-(reply?59:rank*12-12);
        const length=reply?80:76+(cue*13+chair*17)%35;
        if(reply?cue%3===1:rank!==3 || cue%4===0){
          const target=reply?feel.partner:feature;
          const angle=Math.atan2(target.position.x-x,target.position.z-z)-yaw;
          direction=Math.max(-1.18,Math.min(1.18,angle));
          watch=feel.music*ease(age/24)*ease((length-age)/29)*(lead?.29+.71*feel.hornFree:1);
          answer=watch*(.119*(1-ease(Math.abs(age-43)/14))-.051*(1-ease(Math.abs(age-27)/14)));
          twist+=direction*watch*(drummer?.055:.126);
        }
      }
      // Let the drummer glance around without pulling the far shoulder across
      // the kit. Keep the full turn to pick up the next pair of sticks.
      const followBody=drummer?.32+.68*feel.stow:1;
      const swivel=followBody*(.46*rock+.12*gaze+twist);
      Q.fromEuler(sway,lean+.29*Math.abs(reach)+.58*down*(1-down),swivel,followBody*(-rock-.12*gaze)-.255*reach);
      const facing=gaze+.084*arc-.53*twist+groove*.071*Math.sin(time*1.23+offset)+motion*cue*(lead?-.13:keys?-.23:drummer?.34:.19);
      const turn=(facing+watch*(direction-swivel-facing))*(drummer?1-.42*feel.ready:1);
      // Take turns settling into a phrase. The soloist follows sustained
      // notes and comes up for air before reaching for either stand.
      let settle=0;
      if(lead){
        settle=Math.max(ease((swell-.32)/.52)*ease((93-noteAge)/28),ease((hold-.12)/.51));
      }else{
        const i=prior(feel.peaks,1,t+36);
        if(i>=0 && i%3===part){
          const age=t-feel.peaks[i];
          settle=ease((age+36)/23)*ease((42-age)/29);
        }
      }
      if(solo){
        // Linger with closed eyes over selected resolutions, then
        // reopen before the next run. Leave the quartet blink intact.
        const i=prior(feel.peaks,1,t+14);
        if(i>=0 && i%3!==1){
          const age=t-feel.peaks[i],end=37+11*(i%3);
          settle=Math.max(settle,feel.pianoLead*ease((age+14)/14)*ease((end-age)/19));
        }
      }
      const close=motion*settle*(1-Math.abs(reach))*(1-watch);
      const nodBeat=drummer?drive*(.031*Math.cos(2*pocket-.94)+.044*Math.cos(pocket-.63)):.048*beat;
      const dip=focus*(1-.88*watch)+answer+groove*(nodBeat*(1-.85*hold)+.055*line-.11*swell)-.044*breath+.059*close-.051*hold-.043*arc-tiltBack*(1-watch);
      const tilt=rock*(drummer?.28:.52)-.152*arc-.072*swell*motion+(bass || keys?-.042:.048)*close+solo*(.095*Math.sin(1.41*time+.3)-.081*release);
      if(base)Q.fromEuler(nod,dip,turn,tilt);
      else {head.rotation.x=dip;head.rotation.y=turn;head.rotation.z=tilt;}
      rig.body?.setEyeClosure(BL.pokerPerformance.eyeClosure(feel.clock,chair,close,feel.calm));
    }
    return {seat,rig,head,arms,look,sway,light:stageLight(rig.root,arms,keys),left:arm(1),right:arm(-1)};
  }

  // Work in the bass's frame. As on the cello, the heel cradles the
  // neck and the knuckles reach independently of the thumb and cuff.
  function bassHands(player,frame) {
    const {bolster,curvedFinger,celloHeel,stopArch,aimStop}=BL.pokerConcert;
    const skin="#1a191a",tip="#2b2929",local=(x,y,z)=>[x,y,z];
    const neck=(x,y,z)=>[x,y-.634,z-.18],turn=Q.create();
    const left=putPart(frame,M.merge(...celloHeel(neck)));
    const palm=put(left,null,.15,0,-.165),ridge=[],pads=[];
    const back=putPart(palm,bolster(local,0,0,.067,.184,.277,.2,"#1e1e20"));
    const row=put(palm,null),arch=stopArch(local);
    ridge.push(bolster(local,0,0,-.024,.159,.297,.152,"#1e1e20"));
    for(let j=0;j<4;j++){
      const along=(1.5-j)*.072;
      ridge.push(bolster(local,0,along,0,.119,.101,.115,skin));
      const pad=put(row,arch,0,along);
      pad.quaternion=Q.create();
      pads.push(pad);
    }
    row.geometry=M.characterGeometry(M.merge(...ridge));

    // Brace the thumb and alternate two independently jointed fingers.
    // The ring and little fingers stay curled clear of the vibrating string.
    const grip=[bolster(local,-.233,.013,-.042,.22,.296,.188,skin),
      bolster(local,-.17,.016,.004,.194,.28,.147,"#1e1e20"),
      curvedFinger([[-.236,.067,-.053,.05],[-.188,.129,-.081,.041],
        [-.127,.146,-.074,.034],[-.096,.141,-.051,.023]],tip,local,[0,1,0])];
    for(let j=0;j<4;j++){
      const y=.109-.07*j;
      grip.push(bolster(local,-.123,y,.037,.107,.105,.11,skin));
      if(j>=2)grip.push(curvedFinger([[-.13,y,.045,.033],[-.068,y-.009,.067,.031],
        [-.031-.01*j,y-.029,.047,.028],[-.033-.014*j,y-.046,.011,.023],
        [-.061-.012*j,y-.059,-.006,.016]],tip,local,[0,1,0]));
    }
    const right=putPart(frame,M.merge(...grip)),wrist=new Float64Array(3);
    right.quaternion=Q.create();
    const joint=(r,end)=>put(right,M.turnedX(lathe([[0,-.23],[r,0],[end,.96],[end*.72,1.13],[0,1.2]],tip,.51,9),halfPi));
    function plucker(j) {
      const root=joint(.036,.033),middle=joint(.033,.026),last=joint(.027,.019);
      const y=.109-.07*j;
      return (across,attack,recoil,playing)=>{
        // The tilted wrist sets the middle finger farther across the string.
        const draw=.43*across+.005+(.012*j-.009)*attack-.031*recoil-.043*(1-attack)*(.85+.15*j);
        const curl=.031*recoil+.02*(1-playing);
        aim(root,-.123,y,.037,-.052+.38*draw,y-.002,.068+curl);
        aim(middle,-.052+.38*draw,y-.002,.068+curl,.001+draw,y-.026,.048+curl);
        aim(last,.001+draw,y-.026,.048+curl,draw-.008,y-.061-.009*recoil,
          -.011+.032*(1-attack)+.027*recoil);
      };
    }
    const index=plucker(0),middle=plucker(1);
    return (lean,a,b,phase,string,playing,pull,recoil,odd,approach,depart,mix,travel)=>{
      const co=Math.cos(lean),si=Math.sin(lean);
      // Start the elbow while the thumb still supports the old position.
      // Follow with the heel, leaving time to seat the pad before the pluck.
      const lead=ease(phase/.68),move=ease((phase-.19)/.68);
      const slide=b.center-a.center,reach=b.x-a.x;
      const ahead=playing*(lead-move)*clamp(6*Math.abs(slide)+11*Math.abs(reach));
      const elbow=ahead*(.32*Math.tanh(5*slide)-1.1*reach);
      const y=1.96+playing*(a.center+slide*move-1.96);
      const x=playing*(a.x+reach*lead);
      const roll=playing*(a.roll+(b.roll-a.roll)*lead);
      const cy=y+roll,span=(cy-1.105)/1.265,slope=(.085-.0076*mix)/1.265;
      const z=.18+slope*(2.37-cy),depth=.138-.35*x+.012*ahead;
      left.position.y=cy;left.position.z=z;
      palm.rotation.x=Math.atan2(roll,depth);
      row.position.z=Math.hypot(roll,depth);
      row.rotation.x=-palm.rotation.x;
      back.scale.z=row.position.z/.134;

      // A free finger can reach across a string before its neighbour
      // releases. Reusing the same finger needs a lift first. Keep a
      // repeated stop planted and leave every pad clear on open notes.
      const same=a.finger===b.finger,held=same && a.string===b.string && !slide;
      const release=held?0:ease((phase-(slide?.08:same?.19:.42))/.25);
      const prepare=held?0:ease((phase-(same?.43:.08))/(same?.36:.6));
      const press=held?0:ease((phase-.62)/.34);
      const spread=.072-.023*mix*playing*ease((.73-span)/.42);
      // On upright the ring finger backs up the pinky. Let it follow
      // toward the same string without taking over the sounding stop.
      const support=(1-mix)*playing*((a.finger===3?1-release:0)+(b.finger===3?press:0));
      for(let j=0;j<4;j++){
        const pad=pads[j],dy=pad.position.y;
        const old=j===a.finger,next=j===b.finger;
        const down=1-playing+playing*((old?1-release:0)+(next?press:0));
        const from=old?playing*(1-(same?prepare:release)):0,to=next?playing*prepare:0;
        const clear=1-down,ready=from+to;
        const brace=j===2?support:0;
        const curl=j===3?.032:j===2?.009:j===0?.014:-.005;
        const hover=.32*x+playing*curl;
        const across=hover*(1-ready)+a.x*from+b.x*to-.006+.7*brace*(x-hover);
        const along=(1.5-j)*spread*(1-ready)+a.offset*from+b.offset*to;
        const lift=clear*(.035+.004*j-.016*ready+.017*ahead-.027*brace);
        // Let the arch flatten on the far string and curl back as the
        // finger comes off. The pad stays on the sloping string plane.
        pad.scale.z=1+.15*clear+2.6*across;
        aimStop(pad,turn,.15-across,dy-along,.171-depth-slope*(along-roll)+lift);
      }
      const wx=.144-.12*x,wy=cy-.042+.025*elbow;
      player.left(frame.position.x+si*wy+co*wx,frame.position.y+co*wy-si*wx,
        frame.position.z+z-.208-.019*ahead,0,null,elbow);

      // At rest, drape the right hand over the bass's upper shoulder.
      const rest=1-playing,across=string*(.044-.0026*mix),follow=.014*pull+.024*recoil;
      const rx=(.57*across-follow)*playing-.153*rest;
      const ry=(1.085+.013*recoil)*playing+1.218*rest;
      const rz=(.276-.006*mix+.019*recoil)*playing+.195*rest+.24*playing*rest;
      right.position.x=rx;right.position.y=ry;right.position.z=rz;
      // Carry the bass from the shoulder with a loose, straighter
      // wrist. Roll the fingers over the edge once it is in position.
      Q.fromEuler(right.quaternion,-.19*rest,-.34*rest,-(.92-.56*travel)*rest-.17*playing);
      Q.rotateVec(wrist,right.quaternion,-.286,.026,-.094);
      const u=rx+wrist[0],v=ry+wrist[1];
      player.right(frame.position.x+co*u+si*v,frame.position.y+co*v-si*u,frame.position.z+rz+wrist[2]);
      index(across,odd?approach:depart,odd?0:recoil,playing);
      middle(across,odd?depart:approach,odd?recoil:0,playing);
    };
  }

  const bassRack=-1.08,bassCradle=1.28;
  function placeElectric(frame,lift,sway,rock=0,dip=0) {
    const angle=1.207*lift+sway,co=Math.cos(angle),si=Math.sin(angle);
    frame.rotation.z=-angle;
    frame.position.x=bassRack*(1-lift)-.305*lift-.96*si+.34*rock;
    frame.position.y=.55+.464*lift+.22*Math.sin(Math.PI*lift)-.96*co-.21*dip;
    frame.position.z=.308+.129*lift+.24*Math.sin(Math.PI*lift)+.24*dip;
  }
  function placeUpright(frame,stand,sway) {
    frame.position.x=bassCradle*(1-stand)+.13*stand;
    frame.position.z=.09+.6*stand+.33*Math.sin(stand*Math.PI);
    frame.rotation.z=-.19*stand-.101*(1-stand)-sway*stand;
  }

  // The two basses share a scale and string spacing in neck coordinates.
  // Rotate around the plucking hand so the headstock clears the cymbals.
  function electricBass(seat,strings) {
    const body=M.geometry(),maple="#dfa567",guard="#f2dfb1",black="#151219";
    const edge=[[0,.485],[.133,.488],[.244,.537],[.302,.631],[.307,.738],
      [.255,.87],[.229,.942],[.242,1.036],[.284,1.161],[.265,1.245],
      [.219,1.254],[.189,1.176],[.148,1.105],[.095,1.115],[.046,1.21],
      [-.063,1.23],[-.123,1.171],[-.167,1.217],[-.182,1.377],
      [-.213,1.448],[-.26,1.415],[-.279,1.305],[-.247,1.036],
      [-.266,.927],[-.337,.782],[-.335,.663],[-.273,.567],[-.171,.512]];
    let prev;
    function layer(scale,z,color) {
      const ring=edge.map(([x,y])=>M.pushVert(body,x*scale,.9+(y-.9)*scale,z));
      if(prev)for(let j=0;j<ring.length;j++){
        const k=(j+1)%ring.length;
        M.face(body,[prev[j],prev[k],ring[k],ring[j]],BL.math.hexToRgb(color),{emissive:.43});
      }
      prev=ring;
    }
    layer(.95,.088,black);
    M.face(body,prev.slice().reverse(),BL.math.hexToRgb(oxblood),{emissive:.32});
    layer(1,.111,oxblood);layer(1,.185,"#562014");layer(.974,.202,"#973c19");
    layer(.88,.209,"#c35923");layer(.69,.213,maple);
    M.face(body,prev,BL.math.hexToRgb("#cf7332"),{emissive:.48});
    const p=[body,line([0,1.115,.16],[0,2.39,.085],.131,maple),
      box(0,.793,.225,.213,.107,.023,steel),box(0,.785,.243,.182,.026,.023,black)];
    // The fingerboard slopes back from the bridge like the upright's.
    p.push(M.moved(M.turnedX(box(0,0,0,.146,1.13,.028,black),-.067),0,1.814,.185),
      box(0,2.36,.166,.14,.019,.025,guard),box(-.036,2.532,.105,.173,.322,.066,maple),
      disc(-.056,2.685,.071,.103,.069,maple));
    for(let j=1;j<=20;j++){
      const y=.81+1.56*Math.pow(2,-j/12),z=.265-.067*(y-1.105);
      p.push(box(0,y,z-.016,.144,.008,.012,steel));
      if([3,5,7,9,12,15,17,19].includes(j)){
        p.push(disc(j===12?.03:0,y+.019,z-.02,.011,.006,cream));
        if(j===12)p.push(disc(-.03,y+.019,z-.02,.011,.006,cream));
      }
    }
    for(const side of [-1,1]){
      const panel=disc(.062*side,.99,.213,.151,.011,guard);
      for(let j=1;j<panel.verts.length;j+=3)panel.verts[j]=.99+(panel.verts[j]-.99)*1.46;
      p.push(panel,box(.047*side,.976+.032*side,.237,.113,.056,.024,black),
        disc(.212,.727+.052*side,.213,.029,.034,steel),disc(.212,.727+.052*side,.247,.022,.004,black));
    }
    for(let j=0;j<4;j++){
      const x=(j-1.5)*.045,y=2.417+j*.083;
      p.push(box(x,.806,.254,.034,.062,.026,steel),disc(x,.976+Math.sign(x)*.032,.249,.009,.006,steel),
        line([x*.58,2.365,.18],[-.061,y,.161],.006,steel),disc(-.061,y,.137,.019,.029,steel),
        box(-.162,y,.101,.104,.014,.016,steel),box(-.215,y,.101,.044,.058,.028,steel));
    }
    const frame=putPart(seat,M.merge(...p));
    for(let j=0;j<4;j++){
      const w=.008-j*.001,wire=box(0,0,.5,w,w,1,pearl);
      strings.push(put(frame,wire),put(frame,wire),put(frame,wire));
    }
    const strap=putPart(seat,box(0,0,.5,.07,.018,1,"#412a21"));
    // Small backline cabinet with a recessed grille and head controls.
    const amp=[box(0,.364,0,.895,.712,.494,ebony),box(0,.326,.25,.812,.552,.019,"#352e2a"),
      box(0,.645,.25,.811,.064,.016,brass)];
    for(let j=-8;j<=8;j++)amp.push(box(.045*j,.326,.264,.009,.523,.012,"#73614d"));
    for(let j=0;j<5;j++)amp.push(disc(.067*j-.283,.645,.259,.023,.021,black));
    putPart(seat,M.merge(...amp),-1.62,0,-.74,.1);
    const stand=[line([0,.04,.18],[0,1.32,.18],.036,steel),
      line([0,1.31,.18],[0,1.31,.371],.039,ebony)];
    for(const side of [-1,1]){
      const x=.162*side;
      stand.push(line([0,.31,.18],[x,.115,.536],.042,ebony),
        line([x,.115,.536],[x,.207,.586],.041,brass),
        line([0,.113,.18],[.27*side,.036,.552],.045,steel));
    }
    putPart(seat,M.merge(...stand),bassRack);
    const shoulder=new Float64Array(3);
    return (lift,sway,body,pose,rock,dip)=>{
      placeElectric(frame,lift,sway,rock,dip);
      strap.visible=lift>.02;
      if(strap.visible){
        const co=Math.cos(-frame.rotation.z),si=Math.sin(-frame.rotation.z);
        const x=frame.position.x+1.41*si-.233*co,y=frame.position.y+1.41*co+.233*si,z=frame.position.z+.13;
        // Keep the strap on the same moving shoulder as the sleeve.
        Q.rotateVec(shoulder,pose,.36,.7,.25);
        aim(strap,x,y,z,x+(body.position.x+shoulder[0]-x)*lift,
          y+(body.position.y+1.06+shoulder[1]-y)*lift,z+(body.position.z+shoulder[2]-z)*lift);
      }
      return frame;
    };
  }

  // Toe landings in score ticks. Pick out a few runs with the drummer,
  // following the live pulse through the fills and leaving space between.
  const bassTaps={
    fourway:[1168,1197,1227,1256,2090,2119,2148,2178,2858,2888,2918,2947,2976,
      3797,3826,3856,4411,4440,4470,4499,5054,5084,5112,5142,5170,5748,5778,5807,
      6702,6730,6760,6789,6818,7490,7519,7548,7577,8546,8576,8604,8632,
      9152,9182,9211,10266,10295,10323,10352,10908,10937,10966,10996],
    shadows:[2333,2372,2410,2449,3372,3411,3450,3488,4146,4186,4223,
      6444,6482,6520,6558,7251,7287,7326,7363,7977,8014,8050,8086,9340,9381,9418,
      10828,10867,10903,10943,10978,11599,11634,11673,11711,11935,11973,12011,
      12670,12708,12749,12785,13665,13701,13736,13774,14598,14637,14673,14710,
      15346,15384,15422,15458,15496,16262,16298,16337,17063,17103,17141,17180]
  };

  function basses(player) {
    const frame=put(player.seat,null,.13,0,.69),wood="#943b19",maple="#efa95e";
    // A carved top, deep ribs and a flatter back. Carry one continuous
    // outline through the binding, corners and two lines of purfling.
    const edge=[[0,.178],[.123,.184],[.248,.217],[.347,.273],[.418,.348],[.453,.436],
      [.461,.533],[.442,.618],[.39,.689],[.317,.738],[.339,.773],[.293,.777],
      [.258,.803],[.235,.855],[.231,.913],[.248,.974],[.279,1.007],[.318,1.016],
      [.292,1.04],[.333,1.112],[.345,1.187],[.33,1.253],[.296,1.313],[.23,1.374],
      [.129,1.451],[.075,1.522],[0,1.531]];
    const outline=edge.concat(edge.slice(1,-1).reverse().map(([x,y])=>[-x,y]));
    const body=M.geometry(),p=[body];
    let previous;
    function plate(scale,z,color) {
      const ring=outline.map(([x,y])=>M.pushVert(body,x*scale,.866+(y-.866)*scale,z));
      const rgb=BL.math.hexToRgb(color);
      if(previous)for(let j=0;j<ring.length;j++){
        const k=(j+1)%ring.length;
        M.face(body,[previous[j],previous[k],ring[k],ring[j]],rgb,{emissive:.42});
      }
      previous=ring;
    }
    plate(.98,-.145,wood);
    M.face(body,previous.slice().reverse(),BL.math.hexToRgb(wood),{emissive:.37});
    plate(1,-.134,maple);plate(1,-.122,wood);plate(.974,-.117,"#52200f");
    plate(.974,.109,"#662312");plate(1,.114,"#45150b");plate(1,.125,maple);
    plate(.979,.131,"#c86d30");plate(.96,.132,"#431b10");plate(.947,.132,maple);
    plate(.931,.132,"#401610");plate(.803,.145,"#993f1b");plate(.57,.167,"#a7461e");
    const crown=M.pushVert(body,0,.866,.183),top=BL.math.hexToRgb("#aa4a1f");
    for(let j=0;j<previous.length;j++)M.face(body,
      [previous[j],previous[(j+1)%previous.length],crown],top,{emissive:.42});
    // The strings fan out from the nut over a tapered, pitched fingerboard.
    const panel=(pts,z,d,c)=>M.moved(M.prism(pts,d,c,.42),0,0,z);
    p.push(lathe([[0,0],[.031,0],[.031,.021],[.014,.035],[.014,.19]],steel),
      lathe([[.019,.128],[.04,.155],[.042,.21]],ebony),
      panel([[-.086,1.37],[.086,1.37],[.052,2.4],[-.052,2.4]],.059,.166,wood),
      M.moved(M.turnedX(M.prism([[-.098,0],[.098,0],[.055,1.343],[-.055,1.343]],.045,ebony,.4),-.063),0,1.032,.229),
      box(0,2.368,.167,.117,.021,.024,cream),
      panel([[-.031,.233],[.031,.233],[.082,.531],[0,.547],[-.082,.531]],.204,.046,ebony),
      line([0,.181,.122],[0,.26,.202],.024,ebony),box(0,.514,.229,.151,.012,.01,maple),
      panel([[-.121,.783],[.121,.783],[.129,.807],[0,.819],[-.129,.807]],.263,.042,maple),
      panel([[-.061,2.37],[.061,2.37],[.083,2.593],[-.083,2.593]],.038,.116,wood),
      box(0,2.481,.101,.078,.191,.016,ebony),disc(0,2.639,-.061,.094,.176,wood),
      disc(0,2.639,.115,.077,.015,"#572313"));
    let prev;
    for(let i=0;i<=24;i++){
      const r=.076-.0028*i,a=.452*i,pt=[r*Math.sin(a),2.639-r*Math.cos(a),.131];
      if(prev)p.push(line(prev,pt,.012,maple));
      prev=pt;
    }
    for(const side of [-1,1]){
      const f=[[.122,1.018,.175],[.15,1.026,.171],[.172,1.007,.166],[.169,.969,.159],
        [.139,.893,.166],[.135,.846,.168],[.155,.776,.17],[.19,.717,.169],[.19,.682,.169],[.163,.67,.172]];
      for(let i=1;i<f.length;i++){
        const [x,y,z]=f[i-1],[u,v,w]=f[i];
        p.push(line([x*side,y,z],[u*side,v,w],i===1 || i===9?.013:.02,ebony,.26));
      }
      p.push(disc(.122*side,1.018,.16,.021,.022,ebony),disc(.163*side,.67,.16,.028,.019,ebony),
        line([.118*side,.829,.17],[.167*side,.813,.17],.014,ebony),
        box(.083*side,.793,.182,.062,.038,.024,maple),
        line([.083*side,.793,.183],[.059*side,.796,.249],.033,maple),
        line([.059*side,.796,.244],[.026*side,.8,.261],.021,maple));
      for(let i=0;i<2;i++){
        const y=2.428+i*.103+.018*side;
        p.push(box(.104*side,y,.04,.115,.015,.02,brass),box(.156*side,y,.04,.034,.054,.041,ebony),
          disc(.074*side,y,.088,.031,.018,brass),disc(.074*side,y,.106,.013,.011,steel));
      }
    }
    const strings=[];
    for(let k=0;k<4;k++){
      const x=k-1.5,w=.0095-.0013*k;
      p.push(line([x*.037,.495,.232],[x*.048,.81,.285],w,steel),
        disc(x*.037,.495,.225,.01,.01,brass),
        line([x*.026,2.37,.18],[Math.sign(x)*.073,2.428+(k===1 || k===2?.103:0)+.018*Math.sign(x),.114],w,steel));
      const wire=box(0,0,.5,w,w,1,k<2?steel:cream,.63);
      strings.push(put(frame,wire),put(frame,wire),put(frame,wire));
    }
    putPart(frame,M.merge(...p));
    const wires=[],electric=electricBass(player.seat,wires),grip=put(player.arms,null),hands=bassHands(player,grip);
    // A low cradle catches the upright when the player takes the electric.
    for(const side of [-1,1]){
      const x=bassCradle+.28*side;
      put(player.seat,line([bassCradle,.048,.09],[x,.176,.193],.048,ebony));
      put(player.seat,line([x,.176,.193],[x,.267,.29],.046,ebony));
    }
    // Move with the instrument, pivot toward its neck, then cross to the
    // other stand empty-handed. The shoulders follow the same planted body.
    const playerRoot=player.rig.root,stepTurn=Q.create();
    const legs=["legR","legL"].map(name=>{
      const n=player.rig.drawn(name);
      return {n,base:n.quaternion?.slice()};
    });
    const foot=player.rig.drawn("shinRFoot"),flat=foot?.quaternion?.slice();
    const shin=foot?.parent,knee=flat && {...shin.position},rise=new Float64Array(3);
    let stride=0,toe=0;
    const sync=playerRoot.beforeWorld;
    playerRoot.beforeWorld=parent=>{
      sync(parent);
      for(let j=0;j<2;j++){
        const {n,base}=legs[j];
        if(!base)continue;
        const swing=j?stride:-stride;
        Q.fromEuler(stepTurn,-.13*Math.max(0,swing),0,.29*swing);
        Q.copy(n.quaternion,Q.multiply(stepTurn,stepTurn,base));
      }
      if(flat){
        // Roll over the heel. Compensate at the ankle in shin space so
        // the back of the foot stays on the stage as the toe comes up.
        Q.fromEuler(stepTurn,-toe,0,0);
        Q.copy(foot.quaternion,Q.multiply(stepTurn,flat,stepTurn));
        const s=Math.sin(toe),d=1-Math.cos(toe);
        Q.rotateVec(rise,flat,0,.109*s-.115*d,-.115*s-.109*d);
        Q.rotateVecIn(rise,shin.quaternion,rise);
        shin.position.x=knee.x+rise[0];shin.position.y=knee.y+rise[1];shin.position.z=knee.z+rise[2];
      }
    };
    // Choose the string under this hand position, falling back to
    // the open string when the chart leaves the stopping fingers up.
    function course(n,pos,width) {
      const k=Math.min(3,Math.max(0,Math.floor((n-28-pos)/5)));
      return n<=43 && (n-28)%5===0 && n-28-5*k>pos+width?(n-28)/5:k;
    }
    // The string vibrates only between the bridge and the stop.
    // A fretted note ends at the fret wire, just ahead of the fingertip.
    function wire(nodes,k,x,bend,y,electric) {
      const j=k*3,tail=nodes[j+2],u=x*(electric?.0414:.044),v=x*(electric?.0261:.026);
      const z=electric?.2574:.265,span=(y-1.105)/1.265;
      const sx=u+(v-u)*span,sz=z+(.18-z)*span;
      aim(nodes[j],x*(electric?.045:.048),.81,electric?.277:.285,u+bend,1.105,z);
      aim(nodes[j+1],u+bend,1.105,z,sx,y,sz);
      tail.visible=y<2.37;
      if(tail.visible)aim(tail,sx,y,sz,v,2.37,.18);
    }
    // Open strings need clearance. On the electric stop just behind
    // the fret, on the upright stop exactly at the sounding length.
    const stop=f=>.81+1.56*Math.pow(2,-f/12);
    // Anchor the thumb midway between index and pinky. Open strings
    // free the hand to shift without sending the wrist back to the nut.
    const current={},upcoming={};
    function fret(hand,string,f,pos,width,mix) {
      const center=.5*(stop(pos)+stop(pos+width)),y=f?stop(f):center;
      hand.center=center+.016*mix;
      hand.offset=y-center;
      hand.finger=!f?-1:width===2 && f-pos===2?3:f-pos;
      hand.roll=f?.011*(hand.finger-1.5):0;
      hand.string=string;
      const span=(y+.016*mix-1.105)/1.265;
      hand.x=(string-1.5)*(.044-.018*span+mix*(.0027*span-.0026));
    }
    return (score,t,feel)=>{
      const notes=score.bass,i=prior(notes,2,t);
      player.light(feel.music,inPhrase(notes,2,i,t));
      const mix=feel.electric,lift=feel.bassLift,stand=lift*(1-mix);
      const travel=1-lift,side=1-2*mix;
      playerRoot.position.x=travel*(.63*side+.046);
      playerRoot.position.z=-travel*(.38-.085*side);
      playerRoot.rotation.y=travel*side*.68;
      stride=-Math.sin(Math.PI*(2*lift+2*mix));
      playerRoot.position.y=-.057*travel+.034*stride*stride;
      const electricPart=mix>=.5,width=electricPart?3:2;
      const positions=score.bassPositions,j=notes.length?prior(positions,2,t):-2;
      const pos=j<0?1:positions[j+1],hasNext=i+2<notes.length;
      const nextPos=hasNext && positions[j+2]===notes[i+2]?positions[j+3]:pos;
      const n=i<0?36:notes[i+1],next=hasNext?notes[i+3]:n;
      const string=course(n,pos,width),to=course(next,nextPos,width),f=n-28-string*5,g=next-28-to*5;
      const delta=i<0?100:t-notes[i],until=hasNext?notes[i+2]-t:100,gap=delta+until;
      // Keep a stop through the attack and release the plucking finger
      // before the other one arrives, even on the fastest solo notes.
      const shift=shiftAt(notes,i,t,Math.min(11,.48*gap));
      const from=stop(f || pos),target=stop(g || nextPos);
      fret(current,string,f,pos,width,mix);
      fret(upcoming,to,g,nextPos,width,mix);
      const distance=Math.abs(upcoming.center-current.center);
      const leadTime=Math.min(.88*gap,16+Math.min(11,35*distance)+2*Math.abs(to-string));
      const phase=hasNext?clamp(1-until/leadTime):0;
      // Set the opening stop and line up the plucking hand first.
      // Only the fingertip pulls the string in the last six ticks.
      const contact=i<0?to-1.5:string-1.5+(to-string)*shift;
      const playing=i<0?lift*ease((58-until)/39):1-ease((delta-38)/39)*ease((until-38)/39);
      const pull=ease(1-until/Math.min(6,.48*gap)),release=1-ease(delta/Math.min(10,.72*gap));
      const odd=(i&2)!==0,depart=1-ease(delta/Math.min(5,.46*gap));
      const recoil=release*ease(delta/Math.min(4,.32*gap));
      for(let k=0;k<4;k++){
        const x=k-1.5,bend=-.018*((k===string?release*Math.cos(delta*2.45):0)+(k===to?pull:0));
        const end=k===to && g && pull?target:k===string && f && release?from:2.37;
        wire(strings,k,x,bend*(1-mix),electricPart?2.37:end,false);
        wire(wires,k,x,bend*mix,electricPart?end:2.37,true);
      }
      // Build into a run, settle on the beat, then let the head follow.
      // Both wrists inherit the neck motion through the common grip below.
      const active=feel.calm?0:feel.music*mix*lift*playing;
      let rock=0,dip=0,turn=0,nod=0,neck=0;
      toe=0;
      if(active && feel.taps){
        const taps=feel.taps,span=.76*feel.period;
        const j=prior(taps,1,t+span),untilTap=j<0?Infinity:taps[j]-t;
        const run=stroke(taps,1,prior(taps,1,t),t,56,67);
        const line=phrase(feel.peaks,t),wind=phrase(feel.peaks,t+49);
        const push=active*(.42+.42*line+.31*run);
        const swayAcross=Math.sin(t*.019+.6),swing=Math.sin(t*.041-.3);
        const accent=stroke(taps,1,prior(taps,1,t-3),t-3,14,17);
        toe=active*(.17+.065*line+.025*swing)*ease((span-untilTap)/(.53*span))*ease(untilTap/(.47*span));
        rock=push*(.118*swayAcross+.061*swing)+active*.053*run;
        dip=push*(.042+.069*line-.091*wind+.054*accent);
        turn=.62*rock+active*(.105*wind-.068*line);
        nod=push*(.087*line-.105*wind+.088*accent+.053*Math.sin(t*.04-.75));
        neck=.48*rock+.61*dip+push*(.043*swing-.071*wind);
      }
      feel.bassRock=rock;feel.bassLean=dip;feel.bassTurn=turn;
      player.look(feel,.026+.055*playing+nod,.31-.18*playing+turn,notes.length?.37+.63*playing:0);
      // Park first, move both empty hands between the necks, then lift.
      // All three transforms come straight from the playhead, even on a seek.
      const sway=feel.calm || !notes.length?0:feel.music*(.026*Math.sin(t*.031)+.032*phrase(feel.peaks,t));
      placeUpright(frame,stand,sway);
      const guitar=electric(lift*mix,.7*sway*mix+neck,playerRoot,player.sway,rock,dip);
      const through=4*mix*(1-mix);
      grip.position.x=frame.position.x+(guitar.position.x-frame.position.x)*mix;
      grip.position.y=guitar.position.y*mix-.19*through;
      grip.position.z=frame.position.z+(guitar.position.z-frame.position.z)*mix+.295*through;
      grip.rotation.z=frame.rotation.z+(guitar.rotation.z-frame.rotation.z)*mix;
      hands(-grip.rotation.z,i<0?upcoming:current,upcoming,phase,contact*playing,
        playing,Math.max(pull,depart),recoil,odd,pull,depart,mix,travel);
    };
  }

  function drums(player) {
    const lapX=player.rig.root.position.x,lapZ=player.rig.root.position.z+.35;
    const forward=.21,seat=put(player.seat,null,0,0,forward),p=[];
    const snareX=.47,snareY=.816,snareZ=.69,tomX=-.86,rideY=1.185,rideZ=1.19;
    const chrome="#b5c5cf",rim="#52616b",bronze="#b17931";
    // Lacquered shells with recessed skins. The kick has wood hoops,
    // the shallow snare has a throw lever and a pair of reinforcing beads.
    function drum(r,h,kick=false,snare=false) {
      const g=kick?[lathe([[r,0],[r,h]],"#155457",.43,24)]:[
        lathe([[0,0],[r,0],[r,h],[0,h]],snare?"#21636c":"#155457",.43,24),
        lathe([[r,h],[r,h+.012],[0,h+.012]],"#f4e3be",.52,24)];
      for(const y of [0,h]){
        g.push(M.moved(lathe([[r-.016,-.016],[r+.019,-.016],[r+.019,.014],[r+.015,.02],
          [r-.009,.02],[r-.016,.014],[r-.016,-.016]],kick?"#98532d":chrome,.45,24),0,y,0),
          M.moved(lathe([[r+.02,-.008],[r+.02,.004]],kick?brass:rim,.43,24),0,y,0));
      }
      const count=kick?10:8;
      for(let i=0;i<count;i++){
        const a=i*Math.PI*2/count,x=(r+.024)*Math.sin(a),z=(r+.024)*Math.cos(a);
        g.push(box(x,h/2,z,.013,h+.047,.013,chrome));
        for(const y of [0,h]){
          const v=y?-.065:.065;
          g.push(box(x,y,z,.035,.025,.035,brass),
            M.turnedY(box(0,y+v,r+.012,.044,.068,.042,rim),a),
            M.turnedY(box(0,y+v,r+.035,.029,.053,.01,chrome),a));
        }
      }
      if(snare){
        for(const y of [.078,.117])g.push(lathe([[r+.001,y-.005],[r+.007,y],[r+.001,y+.005]],steel,.42,24));
        g.push(box(.118,.096,.324,.063,.12,.037,steel),line([.118,.128,.35],[.19,.203,.35],.014,ebony));
      }
      return M.merge(...g);
    }
    function standAt(x,y,z,spread) {
      p.push(M.moved(lathe([[.023,.075],[.023,.256],[.036,.262],[.036,.303],[.021,.314],
        [.021,y*.68],[.031,y*.68],[.031,y*.68+.045],[.013,y*.68+.046],[.013,y]],chrome,.46,8),x,0,z));
      for(let j=0;j<3;j++){
        const dx=spread*Math.sin(j*2.094),dz=spread*Math.cos(j*2.094);
        p.push(line([x,.29,z],[x+dx,.034,z+dz],.025,steel),
          line([x,.113,z],[x+.54*dx,.152,z+.54*dz],.013,rim),
          box(x+dx,.025,z+dz,.062,.05,.063,ebony));
      }
    }
    // One flexible skin on each side of the kick. Print the rings and
    // crescent into the front mesh so they follow the head all the way
    // back inside the hoop on the return stroke.
    const ink="#181722",edge=.472;
    const colors=["#debf91",cream,ink,brass,ink,ink,ink,gold,ink,ink];
    const profile=[edge,.432,.39,.362,.35,.275,.214,.172,.139,.066,0];
    const face=M.turnedX(lathe(profile.map(r=>[r,0]),u=>colors[Math.round(u*colors.length)],.46,32),halfPi);
    const batter=M.turnedX(lathe([[edge,0],[.31,0],[.16,0],[.08,0],[0,0]],"#dbbe94",.4,24),-halfPi);
    // The dark cutout is a circle offset from the gold disc. Intersect
    // each spoke with that circle and stop at the outer edge of the moon.
    for(let j=0;j<32;j++){
      const a=j*Math.PI/16,x=Math.cos(a),y=-Math.sin(a),d=.055*x+.047*y;
      const r=Math.min(.17199,d+Math.sqrt(.139**2-.055**2-.047**2+d*d));
      const i=3*(8*32+j);
      face.verts[i]=r*x;face.verts[i+1]=r*y;
    }
    const heads=M.merge(M.moved(face,0,0,.548),batter);
    heads.smooth=heads.dynamic=true;
    heads.revision=0;
    const kickZ=1.05,hinge=kickZ-.115;
    putPart(seat,heads,0,.524,kickZ);
    const verts=heads.verts,flat=face.verts;
    const flex=new Float32Array(verts.length/3),overtone=new Float32Array(flex.length);
    for(let i=0;i<flex.length;i++){
      const r2=(verts[3*i]**2+verts[3*i+1]**2)/(edge*edge);
      flex[i]=Math.max(0,1-r2)*(1-.4*r2);
      overtone[i]=flex[i]*(1-5*r2);
    }
    // Feathered kicks start closer to the head and rebound less. Keep
    // full contact at the attack, easing back to rest across longer gaps.
    function kickPressure(age,velocity,span) {
      if(age>=18)return 0;
      const close=.8*(1-velocity/127);
      return 1-(1-close)*ease(age/span)-close*ease(age/18);
    }
    // Sum in song time so quick doubles can reinforce a ringing skin.
    // The smaller, faster mode moves the shoulder opposite the centre.
    let ringing=false;
    function vibrate(score,k,t,calm){
      const hits=score.kick;
      let push=0,ripple=0,impact=0;
      if(!calm)for(;k>=0 && t-hits[k]<19;k--){
        const age=t-hits[k],fade=score.kickVelocity[k]/127*ease((19-age)/6);
        push+=.057*Math.exp(-.164*age)*Math.sin(1.06*age)*fade;
        ripple+=.016*Math.exp(-.25*age)*Math.sin(1.83*age)*fade;
        impact+=.023*Math.exp(-.36*age)*Math.sin(1.37*age)*fade;
      }
      const moving=push!==0 || ripple!==0 || impact!==0;
      if(!moving && !ringing)return;
      ringing=moving;
      // Foreshorten the print slightly as the skin bows in either
      // direction. Both the depth and radial travel vanish at the rim.
      const pull=Math.min(.036,14*push*push);
      let i=0,j=0;
      for(;j<flat.length;i++,j+=3){
        const scale=1-pull*flex[i];
        verts[j]=flat[j]*scale;verts[j+1]=flat[j+1]*scale;
        verts[j+2]=.548+push*flex[i]+ripple*overtone[i];
      }
      for(;j<verts.length;i++,j+=3)verts[j+2]=impact*flex[i];
      heads.revision++;
    }
    p.push(M.moved(M.turnedX(drum(.485,.548,true),halfPi),0,.524,kickZ),
      M.moved(drum(.303,.195,false,true),snareX,snareY,snareZ),M.moved(drum(.328,.49),tomX,.325,.59));
    for(const side of [-1,1]){
      p.push(line([side*.357,.39,1.29],[side*.556,.027,1.4],.033,steel),
        box(side*.556,.03,1.4,.078,.06,.072,ebony));
    }
    standAt(snareX,snareY,snareZ,.226);
    // Three separate floor tom legs clamp directly to the shell.
    for(let j=0;j<3;j++){
      const x=Math.sin(j*2.094+.59),z=Math.cos(j*2.094+.59);
      const a=tomX+.355*x,b=.59+.355*z,u=a+.094*x,v=b+.094*z;
      p.push(line([a,.647,b],[a,.254,b],.022,steel),line([a,.254,b],[u,.031,v],.022,steel),
        box(a,.485,b,.061,.095,.061,chrome),box(u,.028,v,.058,.056,.058,ebony));
    }
    // A thin spun bow and raised bell. The grooves share the same profile
    // as the striking surface, so the brush can follow its slope.
    function cymbal(r) {
      const g=lathe([[0,-.006],[r,-.012],[r,0],[.28*r,.049*r],[.216*r,.098*r],
        [.158*r,.126*r],[0,.126*r]],bronze,.43,32);
      const parts=[g];
      for(const f of [.36,.41,.68,.72,.91]){
        const y=r*.068*(1-f)+.002;
        parts.push(lathe([[r*f+.005,y],[r*f-.005,y+.001]],f>.7?"#edbb68":"#75451a",.47,32));
      }
      return M.merge(...parts);
    }
    const clutch=(x,y,z)=>M.merge(M.moved(lathe([[.035,0],[.035,.033],[.015,.034],[.015,.09],[0,.09]],rim,.46,10),x,y,z),
      box(x,y+.062,z,.084,.013,.019,steel));
    // Keep the inside bow within a crossed right stick's reach, above
    // and outside the left hand's snare sweep.
    const hatX=1.046,hatZ=.858,hatY=1.292;
    standAt(hatX,hatY+.121,hatZ,.27);
    p.push(M.moved(M.turnedX(cymbal(.307),Math.PI),hatX,hatY,hatZ));
    const hat=putPart(seat,M.merge(cymbal(.312),clutch(0,.039,0)),hatX,hatY+.036,hatZ);
    standAt(-.92,rideY+.062,rideZ,.274);
    const ride=putPart(seat,cymbal(.49),-.92,rideY,rideZ);
    p.push(clutch(-.92,rideY+.06,rideZ));
    // Rawhide heads on tapered wooden shells, joined by a centre block and
    // clamped to a short stand. The smaller macho sits nearer the snare.
    const bongoYaw=Math.atan2(bongos.x,bongos.z+forward);
    const bongoShell=(r,h)=>M.merge(lathe([[.78*r,-h],[.9*r,-.45*h],[r,-.06*h],[r,0],[0,0]],"#8a5529",.42,18),
      lathe([[r+.012,-.03],[r+.012,.012],[0,.012]],"#e8d3a4",.5,18),
      lathe([[r+.014,-.042],[r+.022,-.036],[r+.022,.016],[r+.006,.022]],chrome,.47,18),
      ...[0,1,2,3].map(j=>M.turnedY(box(0,-.09,r+.03,.022,.12,.02,chrome),j*halfPi+.4)));
    const bongoPair=M.merge(M.moved(bongoShell(.15,.24),-bongos.gap,0,0),
      M.moved(bongoShell(.185,.26),bongos.gap+.03,0,0),box(0,-.1,0,.17,.08,.07,"#6e4220"),
      box(0,-.17,0,.05,.09,.05,chrome));
    p.push(M.moved(M.turnedY(M.turnedX(bongoPair,-bongos.tilt),bongoYaw),bongos.x,bongos.y,bongos.z));
    standAt(bongos.x,bongos.y-.21,bongos.z,.2);
    // Each head's centre, a little above the skin, after the same tilt and turn.
    const bongoHead=(x,out)=>{
      const y=.025*Math.cos(bongos.tilt),z=-.025*Math.sin(bongos.tilt);
      out[0]=bongos.x+x*Math.cos(bongoYaw)+z*Math.sin(bongoYaw);out[1]=bongos.y+y;
      out[2]=bongos.z-x*Math.sin(bongoYaw)+z*Math.cos(bongoYaw);
      return out;
    };
    const macho=bongoHead(-bongos.gap,[0,0,0]),hembra=bongoHead(bongos.gap+.03,[0,0,0]);
    const bongoAim=-.3,bongoDip=.2+bongos.tilt;
    const rackX=.259,rackY=1.26,rackZ=1.234,crashX=-.382,crashY=1.62,crashZ=1.415,crashRadius=.352;
    p.push(M.moved(drum(.236,.236,false),rackX,rackY-.236,rackZ),
      line([0,.957,1.14],[rackX,1.127,rackZ],.048,chrome));
    // Aim the right knee along the kick linkage and open the left toward
    // the hats before reading the ankles for the pedal mounts.
    const kickYaw=-.096,hatYaw=.46;
    for(const side of [-1,1]){
      const leg=player.rig.drawn(side>0?"legL":"legR");
      if(!leg.quaternion)continue;
      const open=Q.create(),sync=player.rig.root.beforeWorld;
      Q.fromEuler(open,0,side>0?hatYaw:kickYaw,0);
      Q.multiply(open,open,leg.quaternion);
      player.rig.root.beforeWorld=parent=>{
        sync(parent);
        Q.copy(leg.quaternion,open);
      };
    }
    S.updateWorld(player.rig.root);
    // Raised pedals share a tread and a telescoping drive rod. Each heel
    // pivots between two bearings, with the toe clevis under the last rib.
    const axle=(x,y,z,r,len,color)=>M.moved(M.turnedY(disc(0,0,-len/2,r,len,color,.46,10),halfPi),x,y,z);
    const toe=.398,pinY=-.041,treadRubber="#343841";
    const tread=[box(0,0,.14,.31,.028,.556,steel),box(0,.014,.14,.286,.009,.53,treadRubber),
      axle(0,pinY,toe,.025,.106,brass),box(0,-.022,toe,.054,.047,.039,rim)];
    for(let j=0;j<8;j++)tread.push(box(0,.02,.025+j*.052,.249,.007,.016,j===7?brass:rim));
    const plate=M.merge(...tread),rod=M.merge(box(0,0,.5,.019,.019,1,chrome),
      box(0,0,.29,.031,.031,.52,rim),box(0,0,.55,.037,.037,.052,brass));
    function pedal(name,travel,yaw) {
      const foot=player.rig.drawn(name),rest=foot?.quaternion?.slice(),tilt=Q.create();
      const ankle=foot?.world,x=ankle?ankle[12]:lapX+Math.sign(yaw)*.45,z=ankle?ankle[14]-forward:0;
      const y=ankle?ankle[13]-.141:.32;
      const board=put(seat,plate,x,y,z,yaw),link=put(seat,rod);
      const frame=[box(0,.026,.109,.374,.042,.526,ebony),box(0,.053,.109,.36,.018,.508,rim),
        axle(0,y,0,.024,.389,chrome)];
      for(const side of [-1,1]){
        const a=side*.17;
        frame.push(line([a,.06,0],[a,y,0],.033,steel),
          line([a,.06,.304],[a,y-.042,0],.023,chrome),
          axle(a,y,0,.044,.031,treadRubber),axle(side*.193,y,0,.023,.012,brass),
          box(a,.072,0,.048,.047,.068,brass));
      }
      p.push(M.moved(M.turnedY(M.merge(...frame),yaw),x,0,z));
      if(rest){
        const sync=player.rig.root.beforeWorld;
        player.rig.root.beforeWorld=parent=>{
          sync(parent);
          Q.fromEuler(tilt,board.rotation.x,0,0);
          Q.copy(foot.quaternion,Q.multiply(tilt,rest,tilt));
        };
      }
      const dx=Math.sin(yaw),dz=Math.cos(yaw);
      return (pressure,u,v,w)=>{
        const angle=board.rotation.x=-travel*(1-pressure);
        const c=Math.cos(angle),s=Math.sin(angle),reach=toe*c+pinY*s;
        aim(link,x+dx*reach,y+pinY*c-toe*s,z+dz*reach,u,v,w);
      };
    }
    const kickPedal=pedal("shinRFoot",.185,kickYaw),hatPedal=pedal("shinLFoot",.15,hatYaw);
    // The pull collar follows the top cymbal vertically. The kick rod turns an
    // offset crank on the beater axle, clamped to the bottom hoop.
    const collar=.131,crank=.101,pivot=.113;
    const pull=put(seat,M.merge(lathe([[.031,-.034],[.042,-.024],[.042,.024],[.031,.034]],brass,.46,10),
      axle(0,0,-.036,.022,.097,rim)),hatX,collar,hatZ);
    p.push(box(hatX,.043,hatZ,.145,.086,.135,rim),
      box(0,.028,hinge+.044,.286,.044,.211,treadRubber),box(0,.059,kickZ-.02,.16,.021,.078,brass),
      axle(0,pivot,hinge,.025,.285,steel));
    for(const side of [-1,1])p.push(box(side*.115,.084,hinge,.039,.104,.069,rim),
      axle(side*.115,pivot,hinge,.042,.043,chrome),axle(side*.144,pivot,hinge,.022,.014,brass));
    // Two double pockets on the near side of the floor tom. The straps,
    // handles and the picking hand all use the same frame on the hoop.
    const bagAngle=.13,bagY=.911,leather="#49291e",piping="#b67747";
    const bag=put(seat,null,tomX-.438*Math.sin(bagAngle),0,.59-.438*Math.cos(bagAngle),bagAngle);
    const pockets=[box(0,.492,.077,.478,.611,.028,leather),
      box(0,.48,-.072,.49,.47,.026,"#301c19"),
      box(0,.704,-.088,.495,.026,.024,piping),
      box(0,.241,0,.493,.029,.178,leather)];
    for(let k=-1;k<=1;k++){
      const x=.23*k;
      pockets.push(box(x,.473,0,.014,.462,.162,leather),box(x,.48,-.089,.009,.442,.009,piping));
      if(k)pockets.push(line([x,.697,.07],[x*.84,.827,.155],.027,leather),
        disc(x,.683,-.102,.016,.011,brass));
    }
    bag.geometry=M.characterGeometry(M.merge(...pockets));
    const beater=put(seat,M.merge(axle(0,0,0,.045,.082,treadRubber),
      box(-.068,crank/2,0,.031,crank,.035,steel),axle(-.068,crank,0,.023,.059,brass),
      line([0,0,0],[0,.392,0],.019,chrome),box(0,.31,0,.034,.036,.034,brass),
      disc(0,.392,-.048,.059,.025,treadRubber),disc(0,.392,-.023,.057,.072,cream)),0,pivot,hinge);
    // The boom climbs from a tilter on the stand to a short post under the
    // bell, low enough to clear the rim at full rock. A weight balances it.
    standAt(boom.x,boom.y,boom.z,.235);
    const reachX=crashX-boom.x,reachZ=crashZ-boom.z,armY=crashY-.075,rise=armY-boom.y;
    const along=k=>[boom.x+reachX*k,boom.y+rise*k,boom.z+reachZ*k];
    const tilter=M.turnedY(M.merge(disc(0,0,-.034,.041,.068,rim,.46,12),disc(0,0,.034,.025,.014,brass,.5,10),
      box(0,.004,.06,.074,.019,.016,chrome)),Math.atan2(reachX,reachZ)+halfPi);
    p.push(line(along(-.46),along(1),.024,chrome),line(along(-.47),along(-.27),.066,rim),
      line(along(-.275),along(-.255),.073,brass),M.moved(tilter,boom.x,boom.y,boom.z),
      box(crashX,armY,crashZ,.046,.042,.046,rim),
      M.moved(lathe([[.013,0],[.013,.075]],chrome,.46,8),crashX,armY,crashZ));
    const crash=putPart(seat,cymbal(crashRadius),crashX,crashY,crashZ);
    p.push(clutch(crashX,crashY+.042,crashZ));
    putPart(seat,M.merge(...p));
    const brush=M.merge(M.turnedX(lathe([[0,-.239],[.019,-.239],[.023,-.227],[.022,.186],[.019,.252]],"#ad6637",.48,10),halfPi),
      disc(0,0,.236,.023,.054,chrome),disc(0,0,-.228,.024,.017,brass),disc(0,0,.188,.022,.012,ebony));
    const wires=[];
    for(let j=-6;j<=6;j++)wires.push(line([.002*j,0,.286],[.018*j,0,.548-.001*j*j],.006,"#657382",.44));
    const fan=M.merge(...wires),offset=new Float64Array(3);
    // Light maple sticks with a long taper and a round bead. The tip
    // and brush fan share a contact point in the tool's local frame.
    const maple=M.turnedX(lathe([[0,-.244],[.012,-.244],[.018,-.233],[.018,.269],
      [.016,.341],[.009,.493],[.009,.51],[.015,.519],[.015,.536],[.009,.545],[0,.548]],
      t=>t<.23?"#bc8052":t<.43?"#78462b":"#eabb7d",.53,12),halfPi);
    // Traditional left grip. The stick passes through the thumb-index web
    // and rests on the ring finger. The middle finger guides it from above.
    function cradle(digits) {
      const {bolster,curvedFinger}=BL.pokerConcert,local=(x,y,z)=>[x,y,z],skin="#222122";
      // The butt exits beside the thumb, clear of the wrist. Curl the
      // index back toward the thumb and let the middle reach farther.
      const palm=[bolster(local,.008,-.114,-.055,.205,.163,.264,skin),
        bolster(local,.062,-.083,.037,.146,.157,.206,"#242123"),
        curvedFinger([[-.018,-.108,-.091,.058],[-.039,-.066,-.086,.05],
          [-.06,-.021,-.081,.042],[-.058,.039,-.052,.036],
          [-.06,.066,-.008,.035],[-.053,.078,.028,.027]],"#382f2b",local,[0,0,1])];
      for(let j=0;j<4;j++){
        const high=j<2,z=[.024,.09,.105,.076][j],y=[.05,.046,-.048,-.104][j];
        const base=[.081,y-.077,z-.041],r=.031-.002*j;
        const joint=[high?.018:-.026,y+(high?.036:-.024),z,r];
        const root=curvedFinger([[...base,r+.007],[.094,y-.008,z-.012,r+.005],
          [high?.062:.026,y+(high?.029:-.022),z+.006,r+.003],joint],skin,local,[0,0,1]);
        const tip=curvedFinger([joint,[high?-.018:-.037,y+(high?.023:-.004),z+.003,r],
          [-.019,y+(high?-.003:.005),z-.016,r-.004],
          [high?-.012:.002,y,z-.032,r-.011]],"#3a302d",local,[0,0,1]);
        digits.push({base,bend:joint,root,tip});
      }
      return palm;
    }
    // The grip starts palm down, with the back of the hand above the shaft.
    // The index pad meets the thumb and the other fingers cup the butt.
    function overhand(digits) {
      const {curvedFinger}=BL.pokerConcert,local=(x,y,z)=>[x,y,z];
      const palm=M.turnedX(lathe([[0,-.21],[.074,-.168],[.098,-.094],[.106,-.026],
        [.099,.039],[.077,.081],[.044,.11],[0,.118]],"#242123",.5,14),halfPi);
      // Taper from the cuff into one sloping row of knuckles.
      const v=palm.verts;
      for(let i=0;i<v.length;i+=3){
        const f=ease((v[i+2]+.174)/.259);
        v[i]=v[i]*.87-.099+.081*f;
        v[i+1]=.137-.038*f+v[i+1]*(.83-.18*f)+.09*v[i];
      }
      const thumb=curvedFinger([[-.042,.107,-.135,.057],[.017,.076,-.068,.048],
        [.053,.045,-.014,.041],[.055,.021,.041,.036],[.05,.013,.083,.031],
        [.049,.012,.108,.022],[.048,.012,.116,.012]],"#332c2b",local,[0,1,0]);
      for(let j=0;j<4;j++){
        const z=[.088,.008,-.069,-.141][j],r=[.032,.033,.03,.026][j];
        const x=[-.075,-.088,-.089,-.081][j],slant=[.012,.003,-.002,-.006][j];
        const base=[x,.089,z-.012],bend=[x+.016,-.019,z+slant,r*.94];
        const root=curvedFinger([[...base,r],[x-.015,.052,z,r*1.08],
          [x-.011,.013,z+slant,r],[x,-.007,z+slant,r],bend],"#302b2b",local,[0,0,1]);
        const tip=curvedFinger([[x+.009,-.015,z+slant,r*.94],bend,
          [-.039,-.039,z+slant,r*.94],[-.009,-.044,z,r*.9],
          [.019,-.042,z-.003,r*.82],[.036,-.026,z-.006,r*.71],
          [.04,-.016,z-.009,r*.46]],"#372e2b",local,[0,0,1]);
        digits.push({base,bend,root,tip});
      }
      return [palm,thumb];
    }
    // Cross-stick coordinates start at the planted butt. The thumb and
    // index pinch opposite sides of the shaft. The other three pads bear
    // on the head, with their knuckles tucked into the moving palm.
    function rimGrip(wrist) {
      const {bolster,curvedFinger}=BL.pokerConcert,local=(x,y,z)=>[x,y,z];
      const palm=putPart(wrist,M.merge(
        bolster(local,.111,.095,.053,.219,.147,.218,"#221f20"),
        bolster(local,.127,.092,.126,.244,.122,.139,"#282425"),
        curvedFinger([[.072,.087,.018,.055],[.009,.076,.05,.046],
          [-.036,.054,.081,.038],[-.052,.023,.119,.033],
          [-.05,.012,.15,.028],[-.047,.012,.164,.016]],"#332c2b",local),
        curvedFinger([[.055,.096,.106,.039],[.047,.085,.162,.036],
          [.048,.053,.203,.032],[.05,.021,.212,.03],
          [.046,.009,.191,.026],[.042,.009,.174,.017]],"#372e2b",local)));
      // Undo the shaft's quarter turn so the back faces up.
      palm.rotation.z=-halfPi;
      const fingers=[];
      for(let j=0;j<3;j++){
        const x=.109+.061*j,z=.286-.018*j-.009*j*j,r=.029-.002*j;
        fingers.push(curvedFinger([[x,.106,.116,r+.005],[x,.093,z-.089,r+.003],
          [x+.006,.065,z-.044,r],[x+.01,.023,z-.016,r],
          [x+.012,.005-.002*j,z,r*.83],[x+.012,.001-.002*j,z+.015,r*.56],
          [x+.012,.001-.002*j,z+.022,.008]],"#352e2c",local));
      }
      return {palm,pads:putPart(palm,M.merge(...fingers))};
    }
    const strokeArm={x:0,y:0,z:0,wx:0,wy:0,wz:0,angle:0,stick:null,contact:0,side:0,align};
    // Lean the handles toward the reaching hand, centring each pair
    // in its pocket .37 below the grip.
    const pocket=.115,bagTilt=.235,handle=.37*Math.tan(bagTilt);
    const correction=Q.create(),neutral=Q.create();
    // Express the mirrored palm in the cradle's wrist frame. Both poses
    // then turn about the same cuff, even when the fingers change grip.
    const gripTurn=Math.atan2(.139,.108)-Math.atan2(-.15,-.034);
    const co=Math.cos(gripTurn),si=Math.sin(gripTurn);
    const palmX=.108*co+.139*si,palmY=.139*co-.108*si;
    const knuckleX=-.02*co-.05*si,knuckleY=.02*si-.05*co;
    // Wrist to middle finger base in the overhand grip, scaled to the forearm.
    // The arm solver uses .012 for half the difference of squared lengths.
    const forearm=Math.sqrt(.57*.57-.024)/Math.hypot(.02,.05,.269);
    // In either overhand grip the forearm continues through the middle
    // knuckle. Solve the forearm, fist and tool as one link to contact.
    function align(ax,ay,az,x,y,z,palm,guide) {
      const stick=strokeArm.stick,p=stick.position,q=stick.quaternion;
      Q.rotateVec(offset,q,0,0,strokeArm.contact);
      const hx=p.x+offset[0],hy=p.y+offset[1],hz=p.z+forward+offset[2];
      if(strokeArm.side>0)Q.rotateVec(offset,palm,knuckleX,knuckleY,.269);
      else Q.rotateVec(offset,palm,.02,-.05,.269);
      const bx=hx-x+forearm*offset[0],by=hy-y+forearm*offset[1],bz=hz-z+forearm*offset[2];
      const len2=bx*bx+by*by+bz*bz;
      // The elbow lies on a circle around the shoulder-to-contact line.
      // Swing around that line to clear the shell or cross to the hats.
      const dx=hx-ax,dy=hy-ay,dz=hz-az,flat=Math.hypot(dx,dz),d=Math.hypot(flat,dy);
      const along=(d*d+.57*.57-len2)/(2*d),radius=Math.sqrt(Math.max(0,.57*.57-along*along));
      const side=-strokeArm.side*radius*Math.cos(strokeArm.angle),drop=radius*Math.sin(strokeArm.angle);
      const reach=(along*flat+drop*dy)/d;
      const ex=ax+(reach*dx-side*dz)/flat,ey=ay+(along*dy-drop*flat)/d,ez=az+(reach*dz+side*dx)/flat;
      strokeArm.x=ex;strokeArm.y=ey;strokeArm.z=ez;
      // Rotate the entire grip about contact. Preserve finger motion and
      // blend out before the hand lowers the pair into the bag.
      const u=hx-ex,v=hy-ey,w=hz-ez;
      correction[0]=by*w-bz*v;correction[1]=bz*u-bx*w;correction[2]=bx*v-by*u;
      correction[3]=len2+bx*u+by*v+bz*w;
      Q.normalize(correction);
      if(guide<1)Q.slerpTo(correction,neutral,1-guide);
      Q.multiply(palm,correction,palm);
      Q.multiply(q,correction,q);
      Q.rotateVec(offset,correction,p.x-hx,p.y-hy,p.z+forward-hz);
      p.x=hx+offset[0];p.y=hy+offset[1];p.z=hz-forward+offset[2];
      Q.rotateVec(offset,correction,x-hx,y-hy,z-hz);
      strokeArm.wx=hx+offset[0];strokeArm.wy=hy+offset[1];strokeArm.wz=hz+offset[2];
    }
    let swap=0,snareLead=0,rideLead=0,crossStick=0,rimAngle=0;
    function grip(hand,side) {
      const digits=[],palm=M.merge(...(side>0?cradle(digits):overhand(digits)));
      const heel=side>0?-.034:-.108;
      const back=putPart(hand.wrist,palm),click=side>0?rimGrip(hand.wrist):null;
      // Each phalanx turns about its own pad in the grip's local frame.
      const joints=digits.map(({base,bend,root,tip})=>{
        const knuckle=put(back,M.moved(root,-base[0],-base[1],-base[2]),...base);
        const end=put(knuckle,M.moved(tip,-bend[0],-bend[1],-bend[2]),
          bend[0]-base[0],bend[1]-base[1],bend[2]-base[2]);
        return {knuckle,end};
      });
      // The left hand also keeps the right's overhand grip, mirrored, for a
      // flipped brush. Its fingers hold the authored pose.
      let matchedPalm=null;
      if(side>0){
        const shape=[],parts=overhand(shape);
        for(const {base,bend,root,tip} of shape)parts.push(root,tip);
        const mirrored=M.merge(...parts),v=mirrored.verts;
        for(let i=0;i<v.length;i+=3)v[i]=-v[i];
        for(const f of mirrored.faces)f.i.reverse();
        matchedPalm=putPart(hand.wrist,mirrored);
        matchedPalm.rotation.z=-gripTurn;
        matchedPalm.visible=false;
      }
      const brushNode=putPart(seat,brush),woodNode=putPart(seat,maple),q=Q.create(),rest=Q.create();
      hand.wrist.quaternion=Q.create();
      brushNode.quaternion=Q.create();woodNode.quaternion=Q.create();
      if(side>0)Q.fromEuler(rest,.08,-.54,-1.13);
      else Q.fromEuler(rest,.08,.24,.22);
      const spread=putPart(brushNode,fan);
      const pass=Q.create(),parked=Q.create(),turn=Q.create();
      Q.fromEuler(parked,halfPi-bagTilt,bagAngle-halfPi,0);
      Q.fromEuler(pass,-.38,.55,-.06);
      function park(node,slot) {
        Q.copy(node.quaternion,parked);
        Q.rotateVec(offset,parked,0,side*.025,0);
        node.position.x=bag.position.x+(slot+handle)*Math.cos(bagAngle)+offset[0];
        node.position.y=bagY+offset[1];
        node.position.z=bag.position.z-(slot+handle)*Math.sin(bagAngle)+offset[2];
      }
      park(brushNode,-pocket);park(woodNode,pocket);
      let held=null;
      // A flipped brush is held just behind the fan, its handle forward.
      // The left wrist rolls under the shaft from the traditional cradle to
      // the overhand grip as the brush turns, changing hands halfway round.
      const gripAt=-.12,flipAt=.17,butt=-.239,flipTurn=Q.create(),thumbRoll=.94;
      return (x,y,z,yaw,dip,roll,take,carry,wood,bounce=0,guide=0,flip=0)=>{
        const stick=wood?woodNode:brushNode;
        if(held && held!==stick)park(held,held===woodNode?pocket:-pocket);
        held=stick;
        // The wires fold together inside the sleeve.
        spread.scale.x=wood?.42:.42+.58*ease((carry-.17)/.13);
        // Right hand draws the pair together. At chest height the left
        // takes its handle closer to the tip. Reverse on the way back.
        const fly=ease((carry-.67)/.33);
        if(side>0)take=ease((carry-.4)/.26);
        // Slide back toward the butt once the pair separates. Keep
        // the right thumb and index together at the rebound pivot.
        const slide=.055*guide,pivot=.085-slide;
        const heelY=side>0?-.15+(palmY+.15)*flip:.139,heelZ=side>0?-.145-.073*flip:-.218;
        Q.fromEuler(q,dip,yaw,roll);
        // Solve to the butt's final position before turning the brush.
        const contact=.548-(.548-gripAt-flipAt+butt)*flip;
        Q.rotateVec(offset,q,0,0,-contact);
        let u=x+offset[0],v=y+offset[1],w=z+offset[2];
        if(side>0 && crossStick){
          // Pivot at the butt on the head. At contact the shoulder
          // reaches the far hoop, .008 above the skin.
          // Angle across the head to keep the cuff clear of the hi-hat.
          Q.fromEuler(turn,-rimAngle,.26,halfPi);
          Q.rotateVec(offset,turn,0,0,.233);
          Q.slerpTo(q,turn,crossStick);
          u+=(snareX-.138+offset[0]-u)*crossStick;
          v+=(snareY+.225+offset[1]-v)*crossStick+.13*crossStick*(1-crossStick);
          w+=(snareZ-.19+offset[2]-w)*crossStick;
        }
        if(fly===1)Q.copy(stick.quaternion,q);
        else{
          const draw=ease(carry/.29),passage=ease((carry-.27)/.33);
          const slot=handle+(wood?pocket:-pocket);
          const bx=bag.position.x+slot*Math.cos(bagAngle),bz=bag.position.z-slot*Math.sin(bagAngle);
          Q.copy(stick.quaternion,parked);
          Q.slerpTo(stick.quaternion,pass,passage);
          Q.rotateVec(offset,stick.quaternion,0,side*.025,0);
          u+=(1-fly)*(bx+(.19-bx)*passage+offset[0]-u);
          v+=(1-fly)*(bagY+.482*draw-.129*passage+.49*passage*(1-passage)+offset[1]-v);
          w+=(1-fly)*(bz+(.22-bz)*passage-.52*passage*(1-passage)+offset[2]-w);
          Q.slerpTo(stick.quaternion,q,fly);
        }
        stick.position.x=u;stick.position.y=v;stick.position.z=w;
        // Pin the thumb/index contact to the shaft. On a fast rebound
        // the stick tips up inside the grip before the wrist follows it.
        // Tip the bead down on the rack so the shaft clears the near hoop.
        const yieldAngle=side<0?(bounce-.14*right[RACK])*fly:0;
        let px=0,py=0,pz=0;
        if(yieldAngle){
          Q.rotateVec(offset,stick.quaternion,0,0,pivot);
          px=offset[0];py=offset[1];pz=offset[2];
          Q.fromEuler(q,dip+yieldAngle,yaw,roll);
          Q.slerpTo(q,stick.quaternion,1-fly);
        }else Q.copy(q,stick.quaternion);
        // Let the handle roll in the left hand without canting the fan.
        if(side>0 && !wood){
          // Roll continuously into the same palm-down finish as the right.
          const rollOver=-.43*fly*(1-flip)+(gripTurn-1+thumbRoll)*flip;
          Q.fromAxisAngle(turn,0,0,1,rollOver);
          Q.multiply(q,q,turn);
        }
        if(click){
          // Exchange the grips at the crest of the turn, off the head.
          click.palm.visible=crossStick>=.5;
          matchedPalm.visible=flip>=.5;
          back.visible=!click.palm.visible && !matchedPalm.visible;
          back.rotation.z=0;
          if(crossStick){
            // Roll the cradle around the shaft and slide to the butt
            // before the three free fingers come down on the skin.
            const settle=ease(2*crossStick),roll=.99*settle;
            const co=Math.cos(roll),si=Math.sin(roll);
            const angle=rimAngle,y=.104*Math.cos(angle),z=.104*Math.sin(angle);
            const x=heel*co-heelY*si,h=heel*si+heelY*co;
            // Bring the wrist to the pinch before changing finger poses.
            const pinch=ease((settle-.68)/.32);
            Q.rotateVec(offset,q,x+(y-x)*pinch-heel,h-(.108+h)*pinch-heelY,(z-.233-heelZ-.21*(1-settle))*settle);
            px=offset[0];py=offset[1];pz=offset[2];
            back.rotation.z=roll;
            back.position.x=-x;back.position.y=-h;back.position.z=-heelZ;
            // Undo the wrist pitch at the cuff and on the resting fingers.
            // The hand rocks with the stick while the arm stays planted.
            click.palm.position.x=-y;
            click.palm.position.y=.108;
            click.palm.position.z=-z;
            click.pads.rotation.x=angle;
          }
        }
        // Grip across both handles while they are in the pocket. Bring
        // the cuff behind the knuckles, then roll into the playing grip
        // with the forearm only after both tips have cleared the pocket.
        const pair=1-fly,carryGrip=side<0?1-ease((carry-.29)/.34):0;
        const wristX=heel+(palmX-heel)*flip-.105*carryGrip,wristZ=heelZ+.111*carryGrip-slide;
        if(side<0){
          // Centre the palm between both shafts before rolling it.
          Q.rotateVec(offset,q,0,.025*pair,0);
          px+=offset[0];py+=offset[1];pz+=offset[2];
          // Release both handles together. Clear their ends before
          // moving across the divider, then close on the other pair.
          if(swap){
            const shift=(wood?-2:2)*pocket*ease((swap-.44)/1.12);
            px+=shift*Math.cos(bagAngle);
            py+=.386*ease((swap-.08)/.74);
            pz-=shift*Math.sin(bagAngle);
          }
          // Blend the thumb roll with the current stroke. Leading this turn
          // with the elbow would roll the palm twice on quick reversals.
          const thumbUp=wood?thumbRoll+guide*(-.14*right[RIDE]-.23*right[HAT]+.2*right[RACK]+.55*right[SNARE])
            :guide*(1.01*right[RIDE]+1.05*right[SNARE]+thumbRoll*right[HAT]);
          Q.fromAxisAngle(turn,0,0,1,.76*carryGrip+thumbUp*(1-carryGrip));
          Q.multiply(q,q,turn);
        }
        Q.rotateVec(offset,q,wristX,heelY,
          wristZ+(side>0?.132:-.035)*pair-(yieldAngle?pivot:0));
        const lap=1-take;
        // Let the fingers fall over the knees. Close around each
        // handle only as the thumb reaches it.
        const open=side<0 && swap?ease(swap/.38):ease(lap*4);
        // Let the last fingers yield as the shaft rebounds. Keep the
        // left ring finger under the stick and the right fulcrum closed.
        const give=wood?carry*(side>0?ease(bounce):ease((.021-dip)/.19)):0;
        for(let j=0;j<4;j++){
          const {knuckle,end}=joints[j];
          // The middle finger collects the stick. Ring and little finger
          // follow farther down the handle, where the butt travels more.
          const follow=yieldAngle*j;
          knuckle.rotation.z=side*open*(.52-.061*j)-.22*follow;
          const flex=side>0?(j===1?.095:j===3?-.062:0):-.029*j;
          end.rotation.z=side*open*(.83-.066*j)+give*flex-.54*follow;
        }
        if(!click || !crossStick){
          back.position.x=-wristX*take+.048*lap;
          back.position.y=side>0?-heelY:-heelY*take-.167*lap;
          back.position.z=side>0?-heelZ:-(wristZ+slide)*take;
          if(flip>=.5){
            matchedPalm.position.x=-wristX;
            matchedPalm.position.y=-heelY;
            matchedPalm.position.z=-heelZ;
          }
        }
        Q.copy(hand.wrist.quaternion,q);
        if(lap>0)Q.slerpTo(hand.wrist.quaternion,rest,lap);
        // Mirror the right arm once the palm rolls over. Ease into the
        // straight wrist during the flip and keep it through the rebound.
        const alignGrip=side<0?guide:flip;
        if(alignGrip){
          strokeArm.stick=stick;strokeArm.side=side;
          strokeArm.contact=side<0?.548-.16*right[CRASH]:contact;
          if(side>0)strokeArm.angle=.48;
        }
        hand((lapX+side*.42)*lap+(u+px+offset[0])*take,
          .937*lap+(v+py+offset[1])*take+.49*take*lap,
          lapZ*lap+(w+pz+offset[2]+forward)*take,carryGrip*take,null,(side>0?snareLead:rideLead)*fly,alignGrip*fly,strokeArm);
        // Turn the traditional grip about the actual elbow-to-wrist
        // line. The hand and shaft rebound together around the cuff.
        if(side>0 && bounce && fly && crossStick<.5){
          Q.rotateVec(offset,hand.forearm.quaternion,0,0,1);
          const lift=bounce*fly*(1-ease(2*crossStick));
          Q.fromAxisAngle(turn,offset[0],offset[1],offset[2],-.49*lift);
          // Mix a forward lift into the twist over the rack. A pure
          // twist carries the bead across the other stick on rebound.
          const flex=.56*left[RACK]+.84*left[HAT];
          if(flex){
            Q.fromAxisAngle(q,1,0,0,-.28*lift);
            Q.slerpTo(turn,q,flex);
          }
          Q.multiply(hand.wrist.quaternion,turn,hand.wrist.quaternion);
          Q.multiply(stick.quaternion,turn,stick.quaternion);
          const p=hand.wrist.position;
          Q.rotateVec(offset,turn,stick.position.x-p.x,stick.position.y-p.y,stick.position.z+forward-p.z);
          stick.position.x=p.x+offset[0];stick.position.y=p.y+offset[1];stick.position.z=p.z-forward+offset[2];
        }
        if(flip){
          // Bring the butt up and over the wrist as the grip slides
          // toward the fan. Unwind the same way back to the snare.
          const sp=stick.position,sq=stick.quaternion,held=gripAt+(flipAt-gripAt)*flip;
          Q.rotateVec(offset,sq,0,0,gripAt);
          const gx=sp.x+offset[0],gy=sp.y+offset[1],gz=sp.z+offset[2];
          Q.rotateVec(offset,sq,1,0,0);
          Q.fromAxisAngle(flipTurn,offset[0],offset[1],offset[2],Math.PI*flip);
          Q.multiply(sq,flipTurn,sq);
          Q.rotateVec(offset,sq,0,0,held);
          sp.x=gx-offset[0];sp.y=gy-offset[1];sp.z=gz-offset[2];
        }
      };
    }
    const snareHand=grip(player.left,1),rideHand=grip(player.right,-1);
    // All contact envelopes use song time, including the spaces between
    // taps. A seek midway through a sweep needs no previous frame.
    function pressure(samples,t) {
      if(t<0 || !samples.length)return 0;
      const i=Math.round(t/5),u=t/5-i+.5;
      // Quadratic interpolation smooths the wrist between 100 ms samples.
      const a=samples[i-1] || 0,b=samples[i] || 0,c=samples[i+1] || 0;
      return (b+.5*((a-b)*(1-u)*(1-u)+(c-b)*u*u))/15;
    }
    // Plan each stick's travel in score order. A fill now goes directly
    // between its two surfaces without resetting to the ride in between.
    const RIDE=0,SNARE=1,HAT=2,CRASH=3,RACK=4,FLOOR=5,LIFT=6,ELBOW=7,MACHO=8,HEMBRA=9;
    function route(score,right,home=SNARE) {
      const hits=[],twoBrushes=right && home===SNARE;
      const fireside=!!score.hatHold,back=twoBrushes?17:23;
      function add(lane,target,start=0,stride=1) {
        if(lane)for(let k=start;k<lane.length;k+=stride){
          if(right && target===HAT && score.hatLeft && distance(score.hatLeft,lane[k])===0)continue;
          hits.push([lane[k],target]);
        }
      }
      const leftToms=!!score.tomRight || score===BL.pokerJazzScore.shadows || score===BL.pokerJazzScore.joy;
      if(right){
        add(score.ride,RIDE);add(score.bell,RIDE);add(score.crash,CRASH);
        add(score.snareRight,SNARE);add(score.tomRight,RACK);add(score.floor,FLOOR);
        if(!leftToms)add(score.tom,FLOOR,1,2);
        if(score.hatRight)add(score.hatRight,HAT);
        else {add(score.hatClosed,HAT);add(score.hatOpen,HAT);}
      }else{
        add(score.snare,SNARE);add(score.tom,RACK,0,leftToms?1:2);add(score.hatLeft,HAT);
        add(score.macho,MACHO);add(score.hembra,HEMBRA);
      }
      hits.sort((a,b)=>a[0]-b[0]);
      const cues=[];
      for(const [tick,target] of hits){
        const last=cues.length-2;
        if(last>=0 && cues[last]===tick)continue;
        // Return to the snare for extended sweeps. On Fireside stay
        // poised between bongo phrases instead of adding a snare visit.
        if(!fireside && last>=0 && cues[last+1]!==home && tick-cues[last]>(twoBrushes?37:54) && !(right && target===HAT && cues[last+1]===HAT))cues.push(cues[last]+back,home);
        cues.push(tick,target);
      }
      if(!fireside && cues.length && cues[cues.length-1]!==home)cues.push(cues[cues.length-2]+back,home);
      return {cues,home,fireside};
    }
    const routes=new WeakMap(),left=new Float64Array(10),right=new Float64Array(10);
    // Prepare a whole phrase, including the pickup and the return
    // to time. Adjacent pickups share the same shoulder turn.
    function fillWeight(spans,t) {
      if(!spans)return 0;
      const i=prior(spans,2,t);
      const tail=i<0?0:ease((spans[i+1]+15-t)/15);
      const pickup=i+2<spans.length?ease((t+20-spans[i+2])/17):0;
      return tail+(1-tail)*pickup;
    }
    function travel({cues,home,fireside},t,out,run=0,soft=null){
      const i=prior(cues,2,t),prev=i<0?home:cues[i+1];
      // Let the last crash ring as the arm lowers, without reaching back to the hats.
      const next=i+2<cues.length?cues[i+3]:fireside && prev===CRASH?CRASH:home;
      const age=i<0?Infinity:t-cues[i],until=i+2<cues.length?cues[i+2]-t:Infinity;
      // Start the longer reaches on the preceding rebound. Give the
      // wrist a full beat to turn, leaving the last part for the strike.
      const gap=age+until;
      let span,u;
      if(fireside){
        const flip=(prev===MACHO || prev===HEMBRA)!==(next===MACHO || next===HEMBRA);
        span=Math.min(next===CRASH?50:flip?40:32,gap);
        // Clear the hats on the rebound so the other brush can return.
        // Use the entire gap between tightly spaced strokes.
        const leave=prev===HAT && home===SNARE || until===Infinity;
        u=ease((leave?age:span-until)/(span-5*ease((span-12)/24)));
      }else{
        span=Math.min(home===SNARE && (prev===RIDE || next===RIDE)?17:24,gap);
        u=ease((span-until)/((.96+.04*run)*span));
      }
      out.fill(0);out[prev]=1-u;out[next]+=u;
      // A short wrist tap alternates with a forearm-led downstroke.
      // Only consecutive hand hits count here, including open hats.
      if(prev===HAT && next===HAT && (i/2)%2 && gap<45){
        out[ELBOW]=ease(age/(.4*span))*ease(until/(.6*span))*(fireside?ease((gap-7)/11):1);
      }
      if(fireside){
        // A single arc per hand, including handoffs to the other brush.
        // Compress the rebound on doubles. Wind up before the next
        // downstroke after a rest, without adding a hit in the gap.
        const up=ease(age/Math.min(9,.42*gap)),down=ease(until/Math.min(11,.58*gap));
        const prep=ease((24-until)/14)*ease((gap-18)/15);
        out[LIFT]=up*down*(.51+.49*ease((gap-6)/12)+.28*prep);
      }
      // On a solo, time the rebound to this stick's next stroke, even
      // across heads. Cushion the taps on either side of a ghost note.
      if(run){
        const up=ease(age/Math.min(6,.42*gap)),down=ease(until/Math.min(7,.58*gap));
        out[LIFT]=up*down*(.44+.56*ease((gap-5)/10))*(soft?.5+.5*ease(distance(soft,t)/11):1);
      }
      // A fast change clears the hoop with a low continuous arc.
      return prev===next?0:4*u*(1-u)*(1-.38*run*(1-ease((span-7)/12)));
    }
    // Where the stick is going across the kit, in the player's frame.
    // Follow that line with the shoulder and elbow before the tip leaves.
    function acrossKit(hand) {
      return .55*hand[HAT]-.19*hand[SNARE]+.38*hand[RACK]-.92*hand[FLOOR]+.55*hand[CRASH];
    }
    function shoulderTurn() {
      return acrossKit(right)+.24*(left[HAT]+left[MACHO]+left[HEMBRA]);
    }
    function rideSkip(hits,i,feel) {
      if(!feel.swingRide || i<1)return false;
      const before=hits[i]-hits[i-1],after=hits[i+1]-hits[i];
      return feel.fourWay?after<7:before>=14 && before<=19 && after<12;
    }
    // Fix each impulse at its attack. A brush, a short pickup and a
    // stroke near the bell transfer less rocking motion than an edge hit.
    function rideForces(score,feel) {
      const hits=score.ride,forces=new Float32Array(hits.length);
      for(let i=0;i<hits.length;i++){
        const tick=hits[i],gap=i?tick-hits[i-1]:24;
        const skip=rideSkip(hits,i,feel);
        const edge=score.rideEdge && distance(score.rideEdge,tick)===0;
        const hard=score.rideAccent && distance(score.rideAccent,tick)===0;
        const normal=.24+.17*ease((gap-6)/13)+.18*phrase(feel.peaks,tick);
        forces[i]=(feel.sticks?1:.68)*(edge?1:hard?.89:skip?.16:normal);
      }
      return forces;
    }
    // Sum the last second of strikes in song time. A light tap can't
    // reset a ringing accent, even after a seek or a dropped frame.
    function rocking(hits,i,t,forces) {
      let swing=0;
      for(;i>=0 && t-hits[i]<50;i--){
        const age=t-hits[i],force=forces?forces[i]:.19;
        const decay=Math.exp(-age*(.204-.139*force))*ease((50-age)/10);
        swing-=force*(.034+.131*force)*decay*Math.sin(.48*age);
      }
      return swing;
    }
    return (score,t,feel)=>{
      const a0=score.snare,b0=score.ride,i=prior(a0,1,t),j=prior(b0,1,t);
      const bell=score.bell,b=prior(bell,1,t);
      const age=Math.min(j<0?Infinity:t-b0[j],b<0?Infinity:t-bell[b]);
      const until=Math.min(j+1<b0.length?b0[j+1]-t:Infinity,b+1<bell.length?bell[b+1]-t:Infinity);
      const closed=distance(score.hatClosed,t),open=distance(score.hatOpen,t),tap=Math.min(closed,open);
      const wash=pressure(score.sweep,t),contact=ease(wash*5);
      // The continuous pedal part alone must not lift the sticks.
      const pedal=prior(score.hat,1,t),kickIndex=prior(score.kick,1,t);
      const nearest=Math.min(age,until,tap,feel.pulse?Infinity:distance(score.hat,t),distance(score.splash,t),i<0?Infinity:t-a0[i],i+1<a0.length?a0[i+1]-t:Infinity);
      const seatedOut=!a0.length && !b0.length;
      const take=ease((feel.kitTime+33)/33),carry=clamp(feel.kitTime/81),wood=feel.sticks;
      // On Rain both brushes sweep the snare between bell accents.
      const rain=score===BL.pokerJazzScore.rain,joy=score===BL.pokerJazzScore.joy;
      const home=rain?SNARE:score.hatHold?HAT:RIDE;
      let paths=routes.get(score);
      if(!paths){
        paths={left:route(score,false),right:route(score,true,home),forces:rain?null:rideForces(score,feel)};
        routes.set(score,paths);
      }
      player.light(feel.music,Math.max(inPhrase(paths.left.cues,2,prior(paths.left.cues,2,t),t),
        inPhrase(paths.right.cues,2,prior(paths.right.cues,2,t),t),inPhrase(score.hat,1,pedal,t),
        inPhrase(score.kick,1,kickIndex,t),contact));
      const run=fillWeight(score.fills,t);
      // Turn out to the floor tom and back across for the crash.
      // Follow the centre of a fast run to keep the torso steady.
      travel(paths.left,t+3,left);
      travel(paths.right,t+3,right);
      const nextRight=acrossKit(right),nextRack=left[RACK];
      let turn=shoulderTurn(),rightAim=nextRight,rackLead=nextRack;
      // Let the shoulders anticipate the longer reaches. Carry the lean
      // through a quick return instead of chasing every tap in a fill.
      let floorLead=right[FLOOR];
      if(score.hatHold){
        travel(paths.left,t+10,left);
        travel(paths.right,t+10,right);
        turn=.5*turn+.3*shoulderTurn();
        floorLead=.5*floorLead+.3*right[FLOOR];
        travel(paths.left,t-4,left);
        travel(paths.right,t-4,right);
        turn+=.2*shoulderTurn();
        floorLead+=.2*right[FLOOR];
      }
      if(run){
        // Look one stroke ahead but carry some of the previous reach
        // through a fast reversal. Only the tip has to stop at the hit.
        travel(paths.left,t+7,left);
        travel(paths.right,t+10,right);
        rightAim=.55*nextRight+.45*acrossKit(right);
        rackLead=.48*nextRack+.25*left[RACK];
        travel(paths.left,t-4,left);
        rackLead+=.27*left[RACK];
        travel(paths.right,t-4,right);
        turn+=run*(.72*rightAim+.28*acrossKit(right)-turn-.12*rackLead);
      }
      const swing=travel(paths.left,t,left,run,score.soft);
      const transit=travel(paths.right,t,right,run,score.soft);
      const tom=left[RACK],rack=right[RACK],floor=right[FLOOR],cym=right[CRASH],duet=right[SNARE];
      const ci=prior(score.crash,1,t);
      const responses=score.snareRight,response=responses?prior(responses,1,t):-1;
      const sinceReply=response<0?Infinity:t-responses[response];
      const untilReply=responses && response+1<responses.length?responses[response+1]-t:Infinity;
      const join=Math.min(sinceReply,untilReply);
      const fill=Math.min(join,score.tomRight?distance(score.tomRight,t):Infinity,
        score.floor?distance(score.floor,t):Infinity);
      const bongoTap=score.macho?Math.min(distance(score.macho,t),distance(score.hembra,t)):Infinity;
      const active=Math.min(nearest,fill,distance(score.tom,t),distance(score.crash,t),bongoTap);
      const playing=feel.ready*ease((carry-.65)/.35)*Math.max(contact*feel.music,1-ease((active-54)/48));
      // Fireside holds the pedal down across many beats. Keep the shoulders
      // on the eighth-note part's quarter pulse between closures.
      let beat=score.hatHold?(t-score.hatClosed[0])/feel.period:t/feel.period;
      if(feel.pulse){
        const k=Math.max(0,Math.min(pedal,score.hat.length-2));
        beat=k+(t-score.hat[k])/(score.hat[k+1]-score.hat[k]);
      }
      const phase=(beat-.1)*Math.PI,arc=Math.cos(phase),across=Math.sin(phase);
      const clear=4*playing*(1-playing);
      const reach=left[HAT],cross=right[HAT];
      const rightTap=score.hatRight?distance(score.hatRight,t):tap;
      swap=feel.kitSwap;
      feel.stow=take*(1-ease((carry-.24)/.41));
      // A change of home surface mustn't turn the shoulders mid-swap.
      feel.sweep=phase;
      // Use the turn already leading the fill. Sit back slightly on the floor tom.
      feel.crossing=clear+playing*turn;
      feel.floorReach=playing*(score.hatHold?floorLead:floor);
      feel.fill=1-(1-run*(wood?1:.42))*(rain?1:ease(fill/26))*ease(distance(score.crash,t+6)/33);
      const line=phrase(feel.peaks,t);
      player.look(feel,.064+.043*playing+.29*feel.stow,
        .29+playing*(-.4+.18*duet)+.22*cross-.68*feel.stow,seatedOut?0:.29+.71*playing);

      // A chick closes the pair. A splash releases it immediately. Keep
      // pressure through a closed hand strike, off for an open one.
      const closeTime=feel.pulse?.29*feel.period:score.hatHold?9:4;
      const chick=stroke(score.hat,1,pedal,t,closeTime,feel.pulse?.44*feel.period:6);
      const si=prior(score.splash,1,t),splash=stroke(score.splash,1,si,t,4,2);
      const oi=prior(score.hatOpen,1,t);
      // In Shadows keep the foot down except for the charted splashes.
      // Lift one tick ahead and close over the second half of the tail.
      const opening=feel.shadows?prior(score.hatOpen,1,t+1):-1;
      let air=0;
      if(opening>=0 && t<score.hat[opening]){
        const hit=score.hatOpen[opening],end=score.hat[opening];
        air=ease(t-hit+1)*ease(2*(end-t)/(end-hit));
      }
      // A splash replaces the normal release. Brush taps between pulses
      // stay in the hand lane without adding an extra pedal stroke.
      const pressureAtHat=feel.pulse?(distance(score.splash,t)<.5*feel.period?splash:chick)
        :Math.max(chick,splash,1-ease((closed-2)/5));
      // Fireside closes the pair on the pedal attack, holds through
      // the dry taps and eases off just before the next open stroke.
      let pedalWeight=pressureAtHat;
      if(score.hatHold){
        const h=prior(score.hatHold,2,t);
        const held=h<0?0:ease((score.hatHold[h+1]-t)/11);
        pedalWeight=.3+.7*Math.max(held,chick);
      }
      const foot=feel.shadows?1-air:1-feel.ready*(1-pedalWeight);
      const nextKick=kickIndex+1;
      const kick=Math.max(
        kickIndex<0?0:kickPressure(t-score.kick[kickIndex],score.kickVelocity[kickIndex],score.hatHold?9:7),
        nextKick===score.kick.length?0:kickPressure(score.kick[nextKick]-t,score.kickVelocity[nextKick],score.hatHold?8:4));
      const angle=beater.rotation.x=-.36+.525*kick;
      kickPedal(1-feel.ready*(1-kick),-.068,pivot+crank*Math.cos(angle),hinge+crank*Math.sin(angle));
      vibrate(score,kickIndex,t,feel.calm);
      const hatGap=.047-.045*foot;
      hat.position.y=hatY+hatGap;
      pull.position.y=collar+hatGap;
      hatPedal(foot,hatX,pull.position.y,hatZ-.036);
      const ring=Math.min(oi<0?Infinity:t-score.hatOpen[oi],si<0?Infinity:t-score.splash[si]);
      const nextOpen=feel.shadows && oi+1<score.hatOpen.length?score.hatOpen[oi+1]-t:Infinity;
      hat.rotation.z=ring<35 && !feel.calm?.061*(1-foot)*Math.sin(ring*.68)*Math.exp(-ring*.115)*ease(nextOpen/3):0;

      // The brush can keep circling under the accents or lift in a gap
      // while the other hand continues. The left wrist can also turn out
      // to the near lip of the hats without crossing the ride arm.
      const press=score.hatHold?1-left[LIFT]:stroke(a0,1,i,t,5,7);
      const rackHit=1-ease(distance(score.tom,t)/6);
      // Roll only while travelling. A snare tap between two bongo hits
      // must get the fan even when both changes fit inside one beat.
      const bongo=left[MACHO]+left[HEMBRA],flip=wood?0:bongo;
      // Give the handle its own rebound even on repeated taps on one
      // skin. Snare pressure should never pin it to the bongo.
      const rebound=bongo*left[LIFT],hatRebound=reach*(score.hatHold?left[LIFT]:ease(tap/6));
      const tapLeft=press*left[SNARE]+tom*rackHit+reach-hatRebound+bongo-rebound;
      const strike=tapLeft+run*(1-left[LIFT]-tapLeft);
      // Stay across the drum between clicks. Lift the shaft just before
      // each backbeat, hit the hoop, rebound and settle close to the rim.
      const spans=score.crossStick,k=spans?prior(spans,2,t+31):-2;
      crossStick=k<0?0:ease((t-spans[k]+31)/25)*ease((spans[k+1]+31-t)/25);
      if(crossStick){
        const before=i+1<a0.length?a0[i+1]-t:Infinity,after=i<0?Infinity:t-a0[i];
        const wind=ease((15-before)/9)*ease(before/6),rebound=ease(after/4)*ease((14-after)/10);
        rimAngle=.015+.049*(1-press)+(.124+.034*line)*wind+.075*rebound;
      }
      const circle=feel.music*(.064*contact+.091*wash)*(1-.32*press);
      // Only a strong snare accent lifts the forearm. The extra travel
      // follows the recorded attack and shortens for closely spaced taps.
      const accents=score.snareAccent,priorAccent=accents?prior(accents,1,t):-1;
      const approach=accents && priorAccent+1<accents.length?ease((accents[priorAccent+1]-t-4)/11):1;
      const decay=priorAccent<0?1:ease((t-accents[priorAccent]-4)/11);
      const strong=1-approach*decay;
      const drive=strong*playing*left[SNARE]*(1-strike)*(1-.48*run*rackLead);
      const lead=.58*(1-run)*(nextRack-tom)+run*(rackLead-tom);
      snareLead=(.05*drive-.06*lead-.22*tom)*(1-crossStick);
      const here=acrossKit(right);
      rideLead=.26*(1-run)*(nextRight-here)+.42*run*(rightAim-here);
      const freeBrush=(1-contact)*(1-press)*(1-bongo)*(1-reach);
      const bounce=wood?.045*drive+.012*run*left[LIFT]:.04*freeBrush+.02*run*left[LIFT];
      // Keep the left bead just left of centre. The right can answer
      // on its side without making the left cross the head mid-fill.
      // The brushes still need separate lanes for the fans.
      // For a brush rim click, lay the metal sleeve on the near hoop
      // with the fan just above the skin. Keep the traditional grip.
      const rims=score.snareRim;
      const rimTap=rims?stroke(rims,1,prior(rims,1,t),t,16,9):0;
      const sy=snareY+.209;
      const snareSide=wood?.012+.023*duet:-.067+.125*duet+.097*rack+.059*rimTap;
      const sx=snareX+(rain?.114+.31*circle*arc:circle*arc+snareSide)+.023*drive;
      const sz=snareZ+(rain?.032+.59*circle*across:.019+.77*circle*across-(wood?.036:0)-.013*rimTap)-.023*drive;
      const rightX=snareX-(rain?.114+.31*circle*arc:.133);
      const rightZ=snareZ-(rain?.039+.31*circle*across:.059);
      const dipLeft=wood?.352:.255-.075*wash+.055*press-.217*rimTap;
      const rollLeft=wood?-.33+.025*across:-.05*(1-contact)+.027*across;
      // Aim for the open hat during the preceding rebound. The foot
      // still releases it on the last tick, even on successive splashes.
      const prepare=.045*(1-air)*ease((6-nextOpen)/5);
      const hx=hatX-.236,hz=hatZ-.093,hy=hat.position.y+.009+prepare-.268*hat.rotation.z;
      // Keep the palm up on the hi-hat side and aim diagonally into
      // the rack. Share the head by narrowing the angle at the wrist
      // as the right stick comes in, keeping the cuff clear of the hats.
      const rackYaw=-.72+.145*rack+.075*duet;
      const snareYaw=wood?-.76+.065*duet+.035*rack+.224*crossStick:-.74;
      // The bongo taps come from the wrist, the brush flat across the skin.
      const bx=macho[0]*left[MACHO]+hembra[0]*left[HEMBRA],by=macho[1]*left[MACHO]+hembra[1]*left[HEMBRA];
      const bz=macho[2]*left[MACHO]+hembra[2]*left[HEMBRA];
      // Give the downward fan clearance halfway through the turn.
      const clearance=.116*swing+.46*flip*(1-flip);
      snareHand(sx+(rackX-.048+.072*rack+.038*duet-sx)*tom+(hx-sx)*reach+bx-sx*bongo,
        sy+(rackY+.014-sy)*tom+(hy-sy)*reach+by-sy*bongo+clearance+bounce+.09*(rebound+hatRebound)+.051*(1-playing),
        sz+(rackZ-.069-sz)*tom+(hz-sz)*reach+bz-sz*bongo-.052*swing,
        -.12*reach+rackYaw*tom+snareYaw*left[SNARE]+bongoAim*bongo+circle*arc*(1-bongo)-.038*drive+.12*lead*(1-tom),
        dipLeft-.184*tom+(.085-dipLeft)*reach+(bongoDip-dipLeft)*bongo-.16*rebound,
        rollLeft*(1-reach)-.36*tom-.048*reach,take,carry,wood,wood?(1-strike)*(.91+.2*line)+.24*drive:.28*freeBrush,0,flip);
      // Start the move to the bell on the preceding rebound, keeping
      // enough clearance to miss the clutch. Only a ride hit rocks it.
      // A prompt rebound off the bow, then the fingers collect the
      // lighter skip note. Shorten the arc to fit the actual next attack.
      const gap=age+until,quick=1-ease((gap-7)/15);
      const lift=ease(age/Math.min(7,.42*gap))*ease(until/Math.min(8,.58*gap));
      // The brush lifts off two and four, then catches the very short
      // skip with the fingers. Soften the cymbal response on that tap.
      const swingRide=feel.swingRide && j>=0;
      const skip=rideSkip(b0,j,feel);
      const edge=score.rideEdge?1-ease(distance(score.rideEdge,t)/14):0;
      const hard=score.rideAccent?1-ease(distance(score.rideAccent,t)/12):0;
      const accent=(.5-.5*arc)*.027+.032*line+(joy?.127:.038)*edge+(joy?.078:.033)*hard;
      const height=lift*(.098+accent)*(1-.55*quick)*(skip?.8:1);
      const dome=rain?1:1-ease(distance(bell,t)/6);
      // The struck side dips first. Limit overlapping strokes at the
      // clutch and follow the tilted surface with the tip on the next hit.
      const wave=feel.calm?0:rocking(b0,j,t,paths.forces)+rocking(bell,b,t);
      ride.rotation.z=.17*Math.tanh(wave/.17);
      ride.rotation.x=-.148+.24*ride.rotation.z;
      // The near rim gives under the stick, then rocks freely around
      // the post. The off-axis stroke adds a smaller, faster side wobble.
      // The last Fireside brush stroke just grazes the rim. Scale
      // the stroke and the cymbal response together about contact.
      const crashForce=score===BL.pokerJazzScore.fireside?firesideCrash:1;
      let tilt=0,rock=0;
      if(!feel.calm)for(let k=ci;k>=0 && t-score.crash[k]<85;k--){
        const age=t-score.crash[k],decay=crashForce*Math.exp(-age*.036)*ease((85-age)/15);
        tilt-=.38*decay*Math.sin(age*.404);
        rock-=decay*(.038*Math.sin(age*.404)+.108*Math.sin(age*.53));
      }
      crash.rotation.x=tilt;crash.rotation.z=rock;
      const bow=.184-.044*arc+.05*hard;
      const dx=(bow+(joy?.451-bow:.19)*edge)*(1-dome)+.078*dome,dz=(-.034+.033*across)*(1-dome)-.045*dome;
      const surface=rideY+.012+.068*(.49-Math.hypot(dx,dz))+.03*dome
        -Math.tan(ride.rotation.x)*dz+dx*Math.tan(ride.rotation.z)/Math.cos(ride.rotation.x);
      // The shaft turns farther than the palm on a rebound. Keep the
      // wrist near one height and let the elbow lead changes of surface.
      // Pivot the short tap at the wrist. On the other stroke raise
      // the stick and wrist together so the elbow can carry the accent.
      const onRide=right[RIDE],flick=score.hatHold?right[LIFT]:ease(rightTap/9);
      // Draw the elbow in as the wrist travels across the snare.
      // Both ends of the ride-to-hat path keep their contact heights.
      const tuck=onRide*cross;
      const arm=right[ELBOW],hatLift=.113*flick+.114*arm;
      // Let the upper arm hang closer to the ribs through Fireside's
      // sustained hat part. Rotate about the reach to keep the tip planted.
      const hatAngle=score.hatHold?.68:.115;
      strokeArm.angle=.74*onRide+.74*cym+.8*floor+hatAngle*cross+1.75*tuck+(rain?.76:.69)*duet+.24*rack;
      // Blend both sides of a short pair. Switching to the nearest
      // note halfway through would reverse the brush in midair.
      const release=ease(sinceReply/5)*ease(untilReply/5);
      const tapRight=rain?release*(1-contact*ease((sinceReply-4)/5)*ease((untilReply-4)/5)):release;
      const snareLift=tapRight+run*((rain?.43:1)*right[LIFT]-tapRight);
      const brushDip=.22-.062*wash+.086*(1-release);
      const floorLift=score.hatHold?right[LIFT]
        :score.floor?ease(distance(score.floor,t)/6)*(1-run)+run*right[LIFT]:1-rackHit;
      const bellDip=(rain?.128:wood?.114:.058)-.022*dome+.013*Math.sin(phase+.46);
      const rideDip=bellDip-(wood?1.79:1.17)*height;
      // Glance across the middle of the near edge with the shoulder
      // of the stick .16 behind the bead. Fade out the elbow lead in
      // the shaft angle so it still meets the rim on the shortest fill.
      const past=ci<0?Infinity:t-score.crash[ci];
      const future=ci+1<score.crash.length?score.crash[ci+1]-t:Infinity;
      // Sweep through both contacts in the same direction. Bring the
      // wrist back across the cymbal during the rebound, without switching
      // to the nearer strike halfway through a double. Compress fast pairs.
      const scale=Math.min(1,(past+future)/16),after=past/scale,before=future/scale;
      const returning=future===Infinity?0:ease(.5+(after-before)/32);
      const force=crashForce*scale;
      const swipe=force*(ease((after+6)/12)-.5-returning+ease((6-before)/12));
      const rise=ease((after-3)/7),crashLift=force*rise*ease(before/6);
      // Follow the right shoulder as the torso rocks. Aim from the
      // forearm through the knuckles and keep the rim contact fixed.
      if(cym)Q.rotateVec(offset,player.sway,-1,1,0);
      const shoulderShift=cym?offset[0]+1:0;
      const edgeAngle=.06+.92*swipe,crashYaw=.29+.3*swipe-.67*shoulderShift;
      const crashDip=-.33-.33*crashLift+.06*swipe+.4*shoulderShift;
      const tip=.16*Math.cos(crashDip);
      // Follow the dipping edge for three ticks, then lift clear.
      // On the next downstroke the rim may still be rocking from the first.
      const rimX=crashRadius*Math.sin(edgeAngle),rimZ=-crashRadius*Math.cos(edgeAngle);
      const free=rise*(1-ease((6-before)/9)/ease(2/3));
      const rim=cym && !feel.calm?(rimX*Math.sin(rock)*Math.cos(tilt)-rimZ*Math.sin(tilt))*(1-free):0;
      const crashHeight=feel.calm?.176*force*ease(Math.min(after,before)/8):.35*force*ease(2/3)*free+rim;
      const cx=crashX+rimX+tip*Math.sin(crashYaw);
      const cy=crashY+.013-.16*Math.sin(crashDip)+crashHeight;
      const cz=crashZ+rimZ+tip*Math.cos(crashYaw);
      // Keep the right stick on its own side while passing the left
      // on the rack. The detour vanishes at either end of the stroke.
      const rx=(-.92+dx)*onRide+(hx-.032)*cross+cx*cym+rightX*duet+(rackX-.091-.34*duet)*rack+(tomX+.13*run)*floor;
      const ry=(surface+height)*onRide+(hy+hatLift)*cross+cy*cym
        +(sy+.103*snareLift)*duet+(rackY+.014+.118*snareLift)*rack+(.829+.11*floorLift)*floor;
      const rz=(rideZ+dz)*onRide+hz*cross+cz*cym+rightZ*duet+(rackZ+.025)*rack+.588*floor;
      // Lead from the elbow. The bead keeps its target while the cuff
      // starts across, and the palm unrolls gradually off the ride.
      const yaw=(rain?-.33:-.186-.055*arc)*onRide+(1.315+.032*arm)*cross+crashYaw*cym
        +(rain?.83-.53*circle*arc:.77)*duet+.64*rack+.06*floor-.58*rideLead*(1-cym);
      const pitch=rideDip*onRide+(.128-.169*flick-.069*arm)*cross+crashDip*cym
        +(rain?brushDip:.26-.18*snareLift)*duet+(.065-.20*snareLift)*rack+(.36-.17*floorLift)*floor;
      const roll=(rain?.101:wood?.22+.08*lift:-.08)*onRide-(.069+.064*arm)*cross-.17*cym-(rain?.027*across:.42)*duet-.31*floor;
      const give=wood?playing*(onRide*height*(.67+.55*quick)+.076*cym*crashLift+.058*cross*flick+.061*(duet+rack)*snareLift+.051*floor*floorLift)
        :swingRide?playing*height*(.31+.49*quick):0;
      // Pass around the ride on the floor tom arcs. A straight path
      // would fold the forearm into the shoulder midway to the crash.
      const sweep=floor && cym?.092:floor && onRide?-.137:cym?-.062-.11*ease(after/7)*(1-returning):rack && duet?-.054:.125;
      const around=floor*(1.04*cym-1.38*onRide);
      rideHand(-.736+(rx+.736+around)*playing+.23*clear,
        .89+(ry-.89)*playing+(.155+.32*floor*onRide)*transit-.16*tuck,
        .766+(rz-.766)*playing-.12*clear+sweep*transit-.16*tuck,
        -.165+(yaw+.165)*playing+.35*clear,.279+(pitch-.279)*playing,roll*playing,take,carry,wood,give,playing);
    };
  }

  function keys(player) {
    // Stage electric piano. The key bed sits below the travel of the
    // white keys. The rounded lid and cheek blocks cover the action.
    const seat=player.seat,walnut="#6d3020",trim="#bf8047",grille="#192c32";
    const block=(x,y,z,w,h,d,bevel,color)=>M.bevelBox({w,h,d,bevel,color,emissive:.41,offset:{x,y,z}});
    const p=[block(0,.858,1.029,2.51,.154,.769,.026,ebony),
      block(0,1.013,1.25,2.474,.212,.375,.047,"#223a41"),
      box(0,.947,1.245,2.493,.014,.401,trim),box(0,.954,.68,2.274,.042,.043,walnut),
      box(0,1.038,1.081,2.231,.031,.022,oxblood),box(0,1.079,1.068,2.253,.045,.038,steel)];
    // Chrome legs, adjustable collars, braces and the sustain pushrod.
    for(const side of [-1,1]){
      p.push(block(1.174*side,1.006,1.022,.127,.219,.748,.021,walnut),
        box(1.174*side,1.077,.649,.09,.013,.01,trim));
      for(const end of [-1,1]){
        const z=1.043+end*.298,x=side*1.202;
        p.push(M.along(lathe([[.026,.03],[.026,.055],[.026,.207],[.033,.207],[.033,.252],
          [.028,.252],[.028,.785],[.056,.785],[.056,.834]],steel,.46,10),x,0,z,side*-.175,.806,-end*.076),
          box(x,.025,z,.074,.049,.075,ebony));
      }
      p.push(line([side*1.138,.269,1.316],[side*.211,.799,1.223],.022,steel),
        box(side*1.164,.887,1.426,.069,.084,.019,trim));
    }
    p.push(block(-.204,.054,.883,.204,.106,.319,.022,ebony),
      block(-.204,.199,.842,.087,.211,.121,.013,grille),
      line([-.204,.109,.914],[-.204,.791,.968],.021,steel),
      M.moved(M.turnedX(block(0,0,0,.109,.038,.286,.015,brass),-.05),-.204,.319,.686));
    // A woven grille behind the back rail. Echo the kick's crescent on
    // the raised nameplate, with a volume and tremolo panel above the bass.
    p.push(box(0,1.02,1.439,2.196,.117,.014,grille),box(0,1.091,1.441,2.245,.012,.017,trim),
      box(0,.954,1.441,2.245,.012,.017,trim),block(0,1.02,1.459,.385,.141,.024,.01,brass),
      box(0,1.02,1.472,.355,.118,.008,ebony),disc(0,1.022,1.477,.049,.005,gold),
      disc(.016,1.034,1.483,.039,.004,ebony),box(.746,1.121,1.228,.62,.017,.212,ebony));
    for(let j=-2;j<=2;j++)p.push(box(0,1.021+.022*j,1.449,2.162,.006,.006,"#456066"));
    for(const side of [-1,1])for(let j=-1;j<=1;j++)p.push(
      box(side*.111,1.02+.021*j,1.48,.089-.027*Math.abs(j),.006,.006,brass));
    for(let j=0;j<3;j++){
      const x=.591+j*.134;
      p.push(M.moved(lathe([[.053,0],[.053,.007],[.04,.011],[.037,.046],[0,.046]],steel,.46,12),x,1.129,1.225),
        M.moved(lathe([[.033,0],[.033,.01],[0,.01]],ebony),x,1.175,1.225),
        M.moved(M.turnedY(box(0,0,-.019,.008,.006,.028,cream),j-.8),x,1.186,1.225));
    }
    p.push(box(.99,1.14,1.225,.053,.037,.08,oxblood),box(.509,1.14,1.225,.024,.022,.024,gold,1.33));
    putPart(seat,M.merge(...p));
    // Cut back each natural beside a sharp. The rear of every key is
    // pinned at the felt, leaving space underneath for a full keystroke.
    const ivories=[],naturals=[],black=block(0,0,-.121,.039,.063,.242,.005,ebony);
    const accidentals=[1,3,6,8,10],sharp=n=>accidentals.includes(n%12);
    const first=36,last=84; // C2 through C6, with middle C at the centre.
    let column=0;
    for(let midi=first;midi<=last;midi++){
      const raised=sharp(midi),x=(14-column+(raised?.5:0))*.076;
      let key=black;
      if(!raised){
        const l=sharp(midi-1)?.021:0,r=midi<last && sharp(midi+1)?.021:0,kind=(l?1:0)+(r?2:0);
        key=naturals[kind] ||= M.merge(box(0,0,-.324,.069,.049,.148,"#efdcb8",.59),
          box((r-l)/2,0,-.125,.069-l-r,.049,.25,"#efdcb8",.59));
        column++;
      }
      ivories.push(putPart(seat,key,x,raised?1.056:1.008,1.079));
    }
    // Same-tick pairs are two fingers of one hand. Choose the wrist and
    // finger spread around the actual keys, including the half steps.
    const active=[];
    function lane(hand,side,base) {
      const previous={},current={},next={},ahead={};
      function nextChord(notes,i){
        const k=i+2;
        return k+2<notes.length && notes[k]===notes[k+2]?k+2:k;
      }
      function pose(out,notes,i) {
        const pitch=i<0?base:notes[i+1];
        const chord=i>=2 && notes[i-2]===notes[i];
        const a=ivories[pitch-first],b=chord?ivories[notes[i-1]-first]:a;
        const x=(a.position.x+b.position.x)*.5;
        const width=Math.min(3,Math.round((b.position.x-a.position.x)/.072));
        // Plan a hand position for the run, then use the nearest fingers
        // that can cover this particular voicing. Count each chord once.
        const tick=out.tick=i<0?-Infinity:notes[i];
        let sum=0,weight=0,black=0;
        for(let k=i<0?0:prior(notes,2,tick-34)+2;k<notes.length && notes[k]<tick+34;k+=2){
          const key=ivories[notes[k+1]-first];
          const pair=k+2<notes.length && notes[k+2]===notes[k];
          const other=pair?ivories[notes[k+3]-first]:key;
          const w=(1-ease(Math.abs(notes[k]-tick)/34))*(notes[k]===tick?.45:1);
          sum+=.5*(key.position.x+other.position.x)*w;
          black+=.5*((key.position.y>1.04)+(other.position.y>1.04))*w;
          weight+=w;
          if(pair)k+=2;
        }
        // Keep the palm inside the cheeks. Let the little finger take
        // the end key instead of centring the wrist over it.
        const centre=side*Math.min(.934,Math.max(.19,side*(weight?sum/weight:x)));
        const inner=Math.round(Math.max(0,Math.min(3-width,(3-width)*.5+side*(x-centre)/.072)));
        out.a=a;out.b=b;
        out.high=side>0?inner:inner+width;
        out.low=side>0?inner+width:inner;
        // A wide chord already uses the outer fingers' lateral reach.
        const anchor=x-side*(inner+.5*width-1.5)*.072;
        const room=.054-.5*Math.abs(b.position.x-a.position.x-width*.072);
        out.x=anchor+Math.max(-room,Math.min(room,centre-anchor));
        const raised=((a.position.y>1.04)+(b.position.y>1.04))*.5;
        out.roll=.36*(out.x-x);
        out.fanA=a.position.x-out.x-side*(out.high-1.5)*.072;
        out.fanB=b.position.x-out.x-side*(out.low-1.5)*.072;
        const depth=weight?.51*raised+.49*black/weight:raised;
        out.y=1.113+.039*depth;
        out.z=.587+.087*depth;
      }
      // Give the idle fingers room beside a stretched finger. Between
      // two sounding notes distribute the remaining space evenly.
      function spread(p,j){
        const a=Math.abs(j-p.high),b=Math.abs(j-p.low);
        if(p.high!==p.low && a+b===Math.abs(p.high-p.low))return (b*p.fanA+a*p.fanB)/(a+b);
        return (a<=b?p.fanA:p.fanB)*(1-.21*Math.min(a,b));
      }
      // Join the attacks with a monotone cubic. Carry velocity through
      // a scale, braking at a reversal or rest without overshooting a key.
      function span(a,b){
        return Math.min(b.tick-a.tick,22+Math.min(24,48*Math.abs(b.x-a.x)+36*Math.abs(b.z-a.z)));
      }
      function speed(a,b,c){
        const before=b.tick-a.tick,after=c.tick-b.tick;
        if(!(before>0 && after>0) || before>span(a,b) || after>span(b,c))return 0;
        const v=(b.x-a.x)/before,w=(c.x-b.x)/after;
        return v*w>0?2*v*w/(v+w):0;
      }
      let lastNotes,lastIndex,k,duration,incoming,outgoing;
      return (notes,t,i,readyToPlay,guide)=>{
        if(notes!==lastNotes || i!==lastIndex){
          lastNotes=notes;lastIndex=i;
          const p=i>=2 && notes[i]===notes[i-2]?i-4:i-2;
          k=nextChord(notes,i);
          const h=nextChord(notes,k);
          pose(previous,notes,p);
          pose(current,notes,i);
          pose(next,notes,k<notes.length?k:i);
          pose(ahead,notes,h<notes.length?h:k<notes.length?k:i);
          duration=k<notes.length?span(current,next):1;
          incoming=speed(previous,current,next)*duration;
          outgoing=speed(current,next,ahead)*duration;
        }
        const age=t-current.tick,until=k<notes.length?next.tick-t:Infinity;
        const gap=age+until,dx=next.x-current.x,dz=next.z-current.z;
        // Land over the first voicing early. Finger travel and key
        // depression below still use the unshifted attack time.
        const phase=clamp(1-(i<0?until-14:until)/duration),u=ease(phase);
        const x=current.x+dx*u+phase*(1-phase)*((1-phase)*incoming-phase*outgoing);
        const reach=Math.hypot(dx,dz);
        // Release before the wrist pulls a finger off its key. The next
        // pad approaches from above, arriving at full travel on the attack.
        const end=Math.min(30,gap*(.51-.31*ease(reach/.46)));
        const release=Math.min(7,end*.9);
        const down=1-ease((age-end+release)/release);
        const ready=1-ease(until/Math.min(3.4,.29*gap));
        const swing=4*u*(1-u)*ease(reach/.19);
        const y=current.y+(next.y-current.y)*u+(.009+.043*reach)*swing;
        const z=current.z+dz*u;
        const rest=1-readyToPlay;
        // The elbow follows the phrase ahead of the wrist. Never reset
        // its target just because a new note has become the current one.
        const lead=.26*Math.tanh(2.7*(guide-x))*readyToPlay;
        hand(x+(.395*side-x)*rest,y+(.98-y)*rest+.33*rest*readyToPlay,z+(.383-z)*rest,0,null,lead);
        // Transfer the weight to the sounding side. The thumb tucks
        // under the palm on a shift and opens as the wrist settles.
        const land=(1-down)*ease((6-until)/6);
        const roll=current.roll+(next.roll-current.roll)*u+.05*dx*swing;
        const c=Math.cos(roll),s=Math.sin(roll);
        hand.wrist.rotation.z=roll*readyToPlay;
        hand.wrist.thumb.rotation.y=side*(.19*swing+.09*(down+land));
        hand.wrist.thumb.rotation.x=.07*(down+land)-.115*swing;
        for(let j=0;j<4;j++){
          const from=j===current.high?current.a:j===current.low?current.b:null;
          const to=j===next.high?next.a:j===next.low?next.b:null;
          const offset=side*(j-1.5)*.072;
          const press=from?down:0,hit=to?ready:0;
          const key=hit>0?to:from,amount=Math.max(press,hit);
          // Splay from each knuckle to the centre of its key. On a
          // mixed chord the black key is farther from the player.
          let across=spread(current,j)*(1-u)+spread(next,j)*u;
          // Lift the next finger first. Its neighbours follow a little
          // as it curls, with a shorter reach on the outside of the hand.
          const prepare=to?(1-down)*ease((until-2)/4)*ease((13-until)/7):0;
          const follow=down/(1+Math.min(Math.abs(j-current.high),Math.abs(j-current.low)))
            +land/(1+Math.min(Math.abs(j-next.high),Math.abs(j-next.low)));
          const arc=.018*prepare+.005*Math.sin(t*.085+j*1.32+side)-.012*follow;
          let reach=.225-.014*Math.abs(j-1)-.015*swing+.48*arc;
          // Float over the raised row when the wrist moves in.
          const clearance=ease((z+reach-.79)/.05);
          const relaxed=-.043+arc+.007*(j-1);
          const idle=relaxed+clearance*Math.max(0,1.115-y-relaxed);
          let height=idle;
          if(amount>0){
            const raised=key.position.y>1.04;
            const angle=(raised?.109:.083)*amount;
            if(!key.rotation.x)active.push(key);
            key.rotation.x=Math.min(key.rotation.x,-angle);
            // Slide along the playable face as the wrist moves in from
            // a black key. Keep natural-key contacts clear of the sharps.
            const depth=Math.max(raised?.153:.274,Math.min(raised?.222:.36,
              key.position.z-z-.193+.006*Math.abs(j-1)));
            const top=key.position.y+(raised?.0315:.0245)-depth*Math.tan(angle);
            // Undo the wrist roll at the pad, keeping contact as the
            // key pivots and allowing the other fingers to float.
            const px=key.position.x-x,py=top+.017-y;
            across+=(c*px+s*py-offset-across)*amount;
            height+=(c*py-s*px-idle)*amount;
            reach+=(key.position.z-depth-z-reach)*amount;
          }
          hand.fingers[j](height-.025*rest,reach-.048*rest,across*readyToPlay);
        }
      };
    }
    // A rolling target for the eyes and elbows, centred 160 ms ahead.
    function follow(notes,t,home) {
      let weight=.4,x=home*weight;
      for(let k=prior(notes,2,t-28)+2;k<notes.length && notes[k]<t+44;k+=2){
        const w=1-ease(Math.abs(t+8-notes[k])/36);
        weight+=w;x+=ivories[notes[k+1]-first].position.x*w;
      }
      return x/weight;
    }
    const left=lane(player.left,1,53),right=lane(player.right,-1,71);
    return (score,t,feel)=>{
      const i=prior(score.left,2,t),j=prior(score.right,2,t);
      player.light(feel.music,Math.max(inPhrase(score.left,2,i,t),inPhrase(score.right,2,j,t)));
      const low=follow(score.left,t,.36),high=follow(score.right,t,-.48);
      const gaze=feel.calm?0:.26*(low+high+.12);
      const spans=feel.pianoSpans,k=prior(spans,2,t+31);
      feel.pianoLead=0;
      if(k>=0 && t<spans[k+1]+25 && !feel.calm){
        // Sample the phrase over several notes, well outside the
        // finger attack. Chords count as a single gesture.
        let activity=0,position=0;
        for(let n=prior(score.right,2,t-70)+2;n<score.right.length && score.right[n]<t+80;n+=2){
          if(n && score.right[n]===score.right[n-2])continue;
          const w=1-ease(Math.abs(t+5-score.right[n])/75);
          activity+=w;position+=ivories[score.right[n+1]-first].position.x*w;
        }
        feel.pianoLead=ease((t+31-spans[k])/66)*ease((spans[k+1]+25-t)/63)*ease(activity/1.4);
        feel.pianoSide=Math.tanh(3*(position+.48*activity)/(.85+activity));
        feel.pianoPush=ease((activity-1)/5);
      }
      player.look(feel,.14,gaze,1);
      while(active.length)active.pop().rotation.x=0;
      left(score.left,t,i,feel.lowReady,low);right(score.right,t,j,feel.highReady,high);
    };
  }

  function placeHorn(n,lip,brassLead,u,px,py,pz,angle,yaw,roll) {
    // Lift the bell vertically off the peg before swinging it in.
    const clear=brassLead?.19*ease(u/.15)*(1-u):0;
    if(brassLead){
      u=clamp((u-.12)/.88);
      u=u*u*(2-u);
    }
    const arc=4*u*(1-u);
    n.position.x=px+(lip[0]-px)*u;
    n.position.y=py+(lip[1]-py)*u+.178*arc+clear;
    n.position.z=pz+(lip[2]-pz)*u+.09*arc;
    Q.fromEuler(n.quaternion,(brassLead?halfPi:0)*(1-u)+angle*u,yaw*u,roll*u);
  }

  function hornRest(f,i,since,until,up,brassLead) {
    const carry=i>=0 && (f.track.key==="fourway" || f.track.key==="rain");
    const pause=(f.track.key==="shadows" || carry) && until<Infinity && since+until>250;
    f.tail=i>=0 && until===Infinity?ease((since-23)/54):0;
    const cradle=Math.max(f.carryHorn,brassLead?f.tail:0);
    f.lowerHorn=Math.max(cradle,pause?up*ease((since-12)/49)*ease((until-18)/51):0);
    f.lowCarry=carry?f.lowerHorn:cradle;
  }

  function horns(player) {
    const lip=new Float64Array(3),point=new Float64Array(3),inverse=BL.math.mat4.create();
    const local=Q.create(),grasp=Q.create(),target=Q.create();
    player.left.wrist.quaternion=Q.create();
    player.right.wrist.quaternion=Q.create();
    // The supporting thumb folds back into the first-slide saddle.
    // Its heel sits inside the palm and the pad curls over the lip.
    const saddleThumb=put(player.left.wrist,BL.pokerConcert.curvedFinger([
      [-.048,0,.028,.033],[-.078,-.035,.037,.047],[-.102,-.067,.044,.039],
      [-.113,-.096,.049,.032],[-.119,-.118,.054,.027],[-.113,-.135,.062,.021],
      [-.106,-.14,.064,.011]],"#2b2929",(x,y,z)=>[x,y,z],[0,0,1]));
    // Draw the tenor from the mouthpiece down. Its long axis stays vertical
    // on the stand. The player rolls the whole instrument out over one hip.
    const lacquer="#995728",bright="#e5c079",bronze="#653418",sax=[];
    // Narrow highlights and a darker return on the polished brass. The
    // facets keep their normals so the room lights still follow the player.
    function polish(mesh,segments) {
      const light=BL.math.hexToRgb("#daa451"),shade=BL.math.hexToRgb("#643517");
      for(let j=0;j<mesh.faces.length;j++){
        const i=j%segments;
        if(i===1 || i===Math.floor(segments*.58))mesh.faces[j].color=light;
        else if(i===3 || i===Math.floor(segments*.78))mesh.faces[j].color=shade;
      }
      return mesh;
    }
    function pipe(path,radius,rings=16) {
      return M.turnedY(polish(M.tube({path,radius,rings,segments:16,colorFn:()=>lacquer,emissive:.31}),16),-halfPi);
    }
    const collar=(y,z,r)=>M.moved(M.torus(r,.004,bright,.46,16,5),0,y,z);
    const receiver=.335,join=-.129,heel=-1.102;
    // Flatten the bite end against the reed, leaving the cork visible
    // beyond the two bands and the screw barrels of the ligature.
    const beak=lathe([[0,-.025],[.011,-.025],[.021,.046],[.023,.094],
      [.021,.103],[.018,.109],[.018,.121]],ebony,.28,16);
    for(let i=0;i<beak.verts.length;i+=3){
      const z=i+2;
      beak.verts[z]=Math.min(.016,beak.verts[z]*(.56+.44*ease(beak.verts[i+1]/.06)));
    }
    const mouth=[beak,box(0,.049,.016,.023,.099,.004,"#d1aa74"),
      lathe([[.016,.11],[.016,.155]],"#975d33",.35),
      line([0,.048,-.024],[0,.087,-.024],.006,brass)];
    for(const y of [.054,.082])mouth.push(collar(y,0,.022),
      line([-.016,y,-.025],[.019,y,-.025],.009,bright),box(.02,y,-.025,.007,.014,.014,bronze));
    const crook=t=>({x:receiver-(.21+.096*t)*(1-t)**2,
      y:-.019-.074*t+.622*t*t-.658*t*t*t+.026*Math.sin(Math.PI*t)**2,z:0});
    const ventAt=crook(.53),pivot=crook(.78);
    sax.push(M.turnedX(M.merge(...mouth),halfPi+.15),pipe(crook,t=>.014+.007*t,28),
      M.moved(lathe([[.008,.011],[.009,.026],[.011,.027],[.011,.03]],bronze,.35),0,ventAt.y,ventAt.x),
      line([-.023,pivot.y+.02,pivot.x+.021],[.023,pivot.y+.02,pivot.x+.021],.012,bright),
      line([0,pivot.y,pivot.x],[0,pivot.y+.02,pivot.x+.021],.012,brass),
      collar(join,receiver,.025),collar(join-.026,receiver,.026),
      line([0,join-.012,receiver],[.046,join-.012,receiver],.012,brass),
      box(.044,join-.012,receiver,.01,.024,.026,bright));
    const radius=y=>.021+.031*(join-y)/(join-heel);
    sax.push(M.moved(polish(lathe([[radius(heel),heel],[radius(join),join]],lacquer,.31,20),20),0,0,receiver));
    // The bow turns a little short of a half circle. Continue on its
    // tangent into the bell, then turn that entire return out past the keys.
    const angle=.456,sweep=Math.PI-angle,bendRadius=.094,bowYaw=.145;
    const arc=(t,r)=>({x:bendRadius-r*Math.cos(sweep*t),y:heel-r*Math.sin(sweep*t),z:0});
    const end=arc(1,bendRadius);
    const bow=[pipe(t=>arc(t,bendRadius),t=>.052+.009*t,24),
      M.turnedY(M.tube({path:t=>arc(t,bendRadius+.052+.009*t),radius:()=>.005,
        rings:18,segments:6,colorFn:()=>bright,emissive:.43}),-halfPi),collar(heel,0,.053)];
    const bellParts=[polish(lathe([[.061,-.003],[.064,.096],[.069,.183],[.074,.235],
      [.08,.27],[.088,.296],[.099,.314],[.113,.326],[.129,.333]],lacquer,.29,28),28),
      lathe([[.128,.334],[.111,.327],[.095,.314],[.083,.295],[.075,.27],[.068,.235],
        [.063,.182],[.058,.094],[.055,0],[0,0]],t=>t<.22?"#a16532":t<.42?"#703813":t<.65?"#401b0f":"#1b1010",.18,28),
      M.moved(M.torus(.129,.0055,bright,.49,28,6),0,.333,0),collar(.012,0,.062)];
    // Trace the same pair of engraved fronds on each bell profile.
    function engrave(parts,leaf) {
      for(const side of [-1,1]){
        let stem=leaf(0,.135);
        for(let j=1;j<=6;j++){
          const a=side*.145*j,y=.135+.022*j,tip=leaf(a,y);
          parts.push(line(stem,tip,.0035,bright,.37));
          if(j<6)parts.push(line(stem,leaf(a+side*.15,y-.017),.004,bright,.4),
            line(stem,leaf(a-side*.19,y+.009),.0035,bright,.4));
          stem=tip;
        }
      }
    }
    engrave(bellParts,(a,y)=>{
      const r=.07+.094*(y-.183)+.37*Math.max(0,y-.25)**1.3;
      return [Math.sin(a)*r,y,-Math.cos(a)*r];
    });
    // Extend the throat below the flare without stretching the guard screws.
    for(const {verts} of bellParts){
      for(let i=1;i<verts.length;i+=3)verts[i]+=Math.min(.116,Math.max(0,verts[i])*.56);
    }
    // Bell brace, low B and B-flat cups and the raised guard over each pad.
    bow.push(line([0,-.942,.038],[0,-.968,.204],.015,brass),
      line([0,-1.02,.044],[0,-.968,.204],.01,bright),
      M.moved(M.turnedY(M.turnedX(M.torus(.029,.006,brass,.44,12,5),halfPi),halfPi),0,-.966,.124));
    function cup(r) {
      return M.turnedX(lathe([[0,0],[r*.84,0],[r*.84,.005],[r,.006],[r,.013],
        [r*.8,.017],[r*.43,.019],[r*.3,.022],[0,.022]],t=>t<.34?bronze:t<.48?bright:brass,.36,14),halfPi);
    }
    // A separate hinge on the outside of the bow links the bell keys to
    // the lower stack. The low C guard follows the curve under the bell.
    bow.push(line([.059,-.816,.018],[.076,-1.123,.018],.009,bright),
      line([.076,-1.123,.018],[.076,-1.071,.161],.009,brass),
      line([.035,-1.099,.01],[.088,-1.138,.002],.011,bright),
      line([.088,-1.138,.002],[.088,-1.19,.045],.011,bright),
      line([.088,-1.19,.045],[.033,-1.208,.071],.011,bright));
    bellParts.push(line([.076,.012,-.048],[.076,.26,-.048],.01,bright));
    for(const y of [.084,.222]){
      bellParts.push(line([.044,y,-.05],[.094,y,-.037],.01,bright),
        line([.094,y,-.037],[.094,y,.037],.01,bright),
        line([.094,y,.037],[.044,y,.05],.01,bright),
        line([.094,y,0],[.092,y+.044,-.019],.009,brass),
        M.moved(M.turnedY(disc(0,0,0,.012,.014,bronze,.4,10),halfPi),.086,y,0),
        M.moved(M.turnedY(disc(0,0,0,.007,.005,bright,.4,8),halfPi),.1,y,0),
        line([.092,y+.044,-.019],[.057,y+.046,-.033],.009,brass));
    }
    // The bell rises opposite the lower hand. Both guards face the
    // player's right so the return clears the curved fingers.
    const bell=M.merge(...bellParts);
    bow.push(M.moved(M.turnedX(M.turnedY(bell,Math.PI),angle),0,end.y,end.x));
    sax.push(M.moved(M.turnedY(M.merge(...bow),bowYaw),0,0,receiver));
    const tenor=put(player.seat,null);
    // Keep the guards fixed. Three normally open pads close in succession
    // as the right pinky takes C and the left rolls down the bell table.
    const bowFrame=put(tenor,null,0,0,receiver,bowYaw);
    const bellRise=put(bowFrame,null,0,end.y,end.x);
    bellRise.rotation.x=angle;
    const bellFrame=put(bellRise,null,0,0,0,Math.PI);
    const cCup=put(bowFrame,M.turnedY(cup(.038),halfPi),.051,-1.159,.025);
    const bellKey=M.merge(M.moved(M.turnedY(cup(.046),halfPi),-.012,0,.048),
      line([0,0,0],[0,0,.048],.014,brass));
    const bCup=put(bellFrame,bellKey,.076,.084,-.048),bbCup=put(bellFrame,bellKey,.076,.222,-.048);
    // The neck rocker hinges over the arch. Opening its pad pulls
    // the far end of the lever back towards the receiver.
    const pinY=pivot.y+.02,pinZ=pivot.x+.021;
    const lever=[M.moved(lathe([[0,.03],[.013,.03],[.014,.036],[.009,.041],[0,.041]],bright,.42),
      0,ventAt.y,ventAt.x)];
    let prev=[0,ventAt.y+.038,ventAt.x];
    for(let j=1;j<=12;j++){
      const t=j/12,q=crook(.53+.25*t),end=[0,q.y+.038-.018*t,q.x+.021*t];
      lever.push(line(prev,end,.007,bright));prev=end;
    }
    lever.push(line(prev,[0,-.088,receiver+.031],.008,bright),
      line([0,-.088,receiver+.031],[0,-.121,receiver+.023],.007,brass));
    const neckVent=put(tenor,M.moved(M.merge(...lever),0,-pinY,-pinZ),0,pinY,pinZ);
    // Low six bits are the two rows of pearls, index to ring. Additional
    // keys cover the octave vent, little fingers and palm register.
    const octave=64,gSharp=128,eFlat=256,palmD=512,palmEb=1024,frontF=2048,bis=4096;
    const lowC=8192,lowSharp=16384,lowB=32768,lowBb=65536;
    const touches=[];
    // Rods, pillars, palm levers and the two stacks of pearl keys.
    for(const side of [-1,1]){
      const x=y=>side*(radius(y)+.015);
      sax.push(line([x(-.181),-.181,receiver],[x(-1.022),-1.022,receiver],.009,bright));
      for(const y of [-.189,-.294,-.474,-.55,-.754,-.914,-1.018])sax.push(
        line([0,y,receiver],[x(y),y,receiver],.012,brass),disc(x(y),y,receiver-.01,.01,.019,bright,.49,8));
    }
    // Side rods end in a bank of spatulas beneath the left little finger.
    for(let j=1;j<3;j++){
      const x=.046+.012*j,y=-.45-.038*j;
      sax.push(line([x,y,receiver+.014],[x+.023,-1.052,receiver+.014],.008,j===1?brass:bright),
        line([x,y,receiver+.014],[x,y,receiver+.025],.009,brass));
    }
    sax.push(line([.047,-1.052,receiver],[.096,-1.052,receiver+.02],.012,brass),
      M.moved(M.turnedY(M.turnedX(M.torus(.017,.005,brass,.42,10,5),halfPi),halfPi),0,-.55,receiver-.045));
    // The cup, arm and touchpiece pivot together. With the key shut
    // the pad seats flat against the raised lip of its tone hole.
    function pad(y,side,size,parts=[]) {
      const r=radius(y),x=side*(r+.015),z=receiver+r+.004;
      sax.push(disc(0,y,receiver+r-.007,size*.88,.011,bronze),
        disc(0,y,z-.002,size*.75,.002,ebony));
      parts.push(cup(size),line([x,0,receiver-z],[0,0,.018],.009,brass));
      return put(tenor,M.moved(M.merge(...parts),-x,0,z-receiver),x,y,receiver);
    }
    for(const y of [-.305,-.362,-.419,-.79,-.854,-.92]){
      const side=y>-.5?1:-1,r=radius(y),x=side*.01;
      const arm=pad(y,side,Math.min(.026,r*.81),[
        disc(x,0,.019,.018,.009,bronze,.44,12),disc(x,0,.028,.015,.005,cream,.64,12)]);
      touches.push({arm,side,x:x-arm.position.x,z:r+.037});
    }
    const bisKey=pad(-.334,1,.011,[disc(-.01,0,.018,.012,.011,brass),
      disc(-.01,0,.029,.009,.004,cream)]);
    const bridge=pad(-.748,-1,.026),gs=pad(-.502,1,.022),eb=pad(-1.029,-1,.032);
    const highD=pad(-.232,1,.017),highEb=pad(-.186,1,.015),highF=pad(-.151,1,.013);
    const spatula=(x,y,z,dx,dy,dz)=>put(tenor,M.merge(
      line([0,0,0],[dx,dy,dz],.009,bright),box(dx,dy,dz,.036,.024,.011,brass)),x,y,z);
    const leftTab=spatula(.05,-.502,receiver,-.024,.026,.062);
    const rightTab=spatula(-.066,-1.029,receiver,.027,.046,.07);
    const cTab=spatula(-.067,-1.05,receiver,.029,.028,.075);
    const csTab=spatula(.058,-.488,receiver,-.023,0,.065);
    const bTab=spatula(.07,-.488,receiver,-.001,0,.065);
    const bbTab=spatula(.07,-.526,receiver,-.017,0,.066);
    const csCup=pad(-1.075,1,.029);
    const front=spatula(.042,-.235,receiver,-.033,-.028,.068);
    const dLever=spatula(.04,-.232,receiver,.077,-.053,.052);
    const ebLever=spatula(.039,-.186,receiver,.096,-.109,.06);
    const thumb=spatula(.044,-.324,receiver,-.024,.021,-.052);
    const bodyVent=put(tenor,disc(0,0,0,.011,.008,brass),0,-.268,receiver+.024);
    for(const y of [-.588,-.665])sax.push(M.moved(cup(radius(y)*.79),0,y,receiver+radius(y)));
    tenor.geometry=M.characterGeometry(M.merge(...sax));
    // Trumpet in mouthpiece coordinates. Follow the leadpipe out to
    // the main tuning slide, back into the third valve, then round the
    // rear bow to the bell. The two long runs lie on opposite sides.
    const silver="#abb7bd",nickel="#758284",bellX=.108,bellY=.013;
    const first=.32,spacing=.061,height=.133,last=first+2*spacing;
    const tube=(x,y,z,length,r=.015)=>M.moved(M.turnedX(polish(
      lathe([[r,0],[r,length]],lacquer,.31,12),12),halfPi),x,y,z);
    const bend=(x,y,z,r,width,sign)=>M.moved(pipe(t=>({
      x:-sign*r*Math.sin(Math.PI*t),y:r*Math.cos(Math.PI*t),z:0}),()=>width),x,y,z);
    const loop=(x,y,z,r)=>M.moved(M.turnedY(M.turnedX(
      M.torus(r,.0055,bright,.45,18,6),halfPi),halfPi),x,y,z);
    // A hollow silver cup and rounded lip, tapered shank and stepped receiver.
    const horn=[M.turnedX(lathe([[0,.04],[.012,.033],[.021,.014],[.024,-.012],
      [.026,-.017],[.032,-.017],[.035,-.013],[.035,-.004],[.032,.002],
      [.029,.006],[.026,.024],[.017,.042],[.014,.047],[.014,.052],
      [.012,.055],[.011,.114]],t=>t<.23?nickel:t<.56?"#dee1df":silver,.43,20),halfPi),
      disc(0,0,.099,.019,.077,silver),tube(0,0,.172,.52),
      tube(0,-.183,last,.692-last),bend(0,-.0915,.692,.0915,.015,-1),
      tube(bellX,-.139,.183,first-.183,.016),bend(bellX,-.063,.183,.076,.016,1),
      tube(bellX,bellY,.183,.319,.016),
      line([.034,-.139,first],[bellX,-.139,first],.031,brass),
      line([.034,-.183,last],[0,-.183,last],.029,brass)];
    function band(x,y,z,r) {
      horn.push(disc(x,y,z-.006,r,.012,brass),disc(x,y,z-.002,r+.001,.004,bright));
    }
    for(const z of [.105,.167])band(0,0,z,.021);
    for(const z of [.245,.574]){
      horn.push(line([0,0,z],[bellX,bellY,z],.012,bright));
      band(0,0,z,.018);band(bellX,bellY,z,.02);
    }
    horn.push(line([0,-.183,.607],[0,0,.607],.011,brass));
    for(const y of [0,-.183]){
      horn.push(disc(0,y,.54,.018,.114,silver));
      for(const z of [.54,.607,.654,.69])band(0,y,z,.021);
    }
    // Roll the wire rim back into the throat. Keep its lip on the peg
    // and carry the lacquer streaks uninterrupted from the bell tail.
    const flareProfile=[[.016,0],[.019,.129],[.025,.248],[.031,.313],[.038,.354],
      [.046,.387],[.056,.417],[.069,.444],[.085,.467],[.101,.484],
      [.119,.497],[.139,.506],[.143,.507]];
    const flare=[polish(lathe(flareProfile,lacquer,.31,32),32),
      lathe([[.143,.508],[.118,.5],[.099,.487],[.082,.47],[.065,.446],
        [.052,.418],[.042,.388],[.034,.355],[.027,.314],[.021,.25],[.014,.13],[0,.13]],
        t=>t<.16?"#b67030":t<.35?"#925222":t<.51?"#643015":t<.72?"#38190e":"#1b1010",.22,32),
      M.moved(M.torus(.142,.0045,bright,.49,32,6),0,.507,0)];
    engrave(flare,(a,y)=>{
      const h=y+.189;
      let i=1;
      while(flareProfile[i][1]<h)i++;
      const [r0,h0]=flareProfile[i-1],[r1,h1]=flareProfile[i];
      const r=r0+(r1-r0)*(h-h0)/(h1-h0)+.0006;
      return [Math.sin(a)*r,h,-Math.cos(a)*r];
    });
    horn.push(M.moved(M.turnedX(M.merge(...flare),halfPi),bellX,bellY,.5));
    // The first slide carries the thumb saddle. The longer third slide
    // has a ring, a stop rod and lock nuts on its lower leg.
    for(const [z,run,dir] of [[first,.094,1],[last,.216,-1]]){
      const end=z-dir*run;
      for(const y of [-.111,-.046]){
        horn.push(line([.034,y,z],[.068,y,z],.024,brass),tube(.068,y,Math.min(z,end),run,.012),
          disc(.068,y,z-(dir>0?.062:0),.015,.062,silver));
        band(.068,y,z-dir*.062,.017);
        band(.068,y,end,.014);
      }
      horn.push(bend(.068,-.0785,end,.0325,.012,dir));
    }
    horn.push(bend(.083,-.007,.274,.028,.006,1),
      line([.068,-.046,.274],[.083,-.035,.274],.012,brass),
      line([.068,-.046,.556],[.11,-.036,.556],.012,brass),loop(.11,-.007,.556,.031),
      disc(.068,-.144,.478,.004,.178,silver),line([.068,-.11,.496],[.068,-.144,.496],.009,brass),
      line([.068,-.11,.618],[.068,-.144,.618],.009,brass));
    for(const z of [.628,.641])horn.push(disc(.068,-.144,z,.009,.008,bright,.4,8));
    // Short second slide on the player's right, and the finger hook
    // above the leadpipe. Sweep both in the same plane as the long bows.
    horn.push(M.moved(M.turnedY(bend(0,0,0,.027,.012,1),halfPi),-.014,-.093,first+spacing),
      bend(0,.044,.512,.029,.006,-1),line([0,.015,.512],[0,.015,.483],.012,brass));
    for(const y of [-.066,-.12])horn.push(line([-.014,y,first+spacing],[.034,y,first+spacing],.024,brass));
    // Spring lever and cork over the drain in the main tuning bow.
    horn.push(line([0,-.195,.622],[0,-.214,.674],.009,silver),
      line([0,-.214,.674],[0,-.199,.735],.009,silver),
      line([0,-.183,.675],[0,-.214,.675],.011,brass),
      M.moved(M.turnedY(disc(0,0,0,.01,.037,silver),halfPi),-.0185,-.214,.675),
      line([0,-.201,.735],[0,-.181,.727],.021,bronze));
    const casing=()=>M.merge(polish(lathe([[.024,-.203],[.024,-.042]],lacquer,.31,16),16),
      lathe([[0,-.224],[.022,-.224],[.027,-.219],[.027,-.206],[.024,-.201]],brass,.4,16),
      lathe([[.024,-.045],[.027,-.041],[.027,-.032],[.025,-.029],[.025,.061],
        [.029,.064],[.029,.075],[.023,.08],[.013,.08],[.012,.085],[0,.085]],
        t=>t<.26?bright:t<.48?silver:t<.72?brass:ebony,.37,16),
      collar(-.211,0,.025),collar(.066,0,.026));
    const valve=lathe([[0,-.065],[.009,-.065],[.009,-.019],[.016,-.017],[.016,-.013],
      [.025,-.01],[.025,0],[.021,.002],[.019,.002],[.015,.004],[0,.004]],
      t=>t<.25?silver:t<.46?ebony:t<.69?bright:t<.78?bronze:pearl,.51,16);
    for(const y of [-.156,.038])horn.push(tube(.034,y,first,last-first,.009));
    const trumpet=put(player.seat,null),buttons=[];
    for(let j=0;j<3;j++){
      const z=first+j*spacing;
      horn.push(M.moved(casing(),.034,0,z));
      buttons.push(put(trumpet,valve,.034,height,z));
    }
    trumpet.geometry=M.characterGeometry(M.merge(...horn));
    // Concert pitch to B-flat fingerings, low bits first, index to ring.
    // On tenor the next three bits operate the lower stack.
    const lower=[7,5,6,3,1,2,0,7],valves=[5,6,3,1,2,0,6,3,1,2,0,3],upper=[1,2,0,1,2,0,6,3,1,2,0,3];
    // B-flat tenor sounds a major ninth below its written note.
    // D through C# share the same six touches across the register break.
    // Roll the left index onto bis for Bb. Use front E/F and alternate G/A.
    const stack=[63,63|eFlat,31,15,23,7,7|gSharp,3,1|bis,1,2,0];
    const bottom=[63|lowC|lowB|lowBb,63|lowC|lowB,63|lowC,63|lowC|lowSharp];
    // Written D6 through A6, including tenor fork fingerings for F# and G.
    const high=[palmD,palmD|palmEb,frontF|6,frontF|2,13|eFlat,37,5,6];
    function fingering(brass,n){
      if(brass)return n<60?lower[n-52]:(n<72?valves:upper)[n%12];
      const written=n+14;
      // Keep the bell closed through the bend rather than wrapping the stack.
      if(written<62)return bottom[Math.max(0,written-58)];
      if(written>=86)return octave|high[Math.min(written-86,high.length-1)];
      return stack[(written-62)%12] | (written>=74?octave:0);
    }
    // A bell peg on the right, a padded cradle taking the tenor's bow and bell
    // on the left. The instruments stay in the scene even while the piano solos.
    const rack=[];
    function tripod(parts,x,z,h) {
      parts.push(box(x,h*.5,z,.047,h,.047,ebony),box(x,.113,z,.071,.056,.071,brass));
      for(let k=0;k<3;k++){
        const a=k*Math.PI*2/3,dx=.259*Math.sin(a),dz=.259*Math.cos(a);
        parts.push(line([x,.118,z],[x+dx,.03,z+dz],.039,steel),
          box(x+dx,.025,z+dz,.077,.051,.077,ebony));
      }
    }
    // Set forward toward the audience, clear of the hi-hat's legs and cymbals.
    const pegX=-.968,pegZ=1.252;
    tripod(rack,pegX,pegZ,.338);
    rack.push(M.moved(lathe([[0,.193],[.139,.193],[.139,.208],[.074,.229],[.039,.273],[.023,.324],[0,.324]],ebony),pegX,0,pegZ),
      M.moved(lathe([[.14,.177],[.14,.197]],brass),pegX,0,pegZ));
    // Build the stand in the bow's frame. The feet and pads straddle the
    // bottom of the bend, while the upper fork clears the key rods.
    const saxX=.962,saxY=1.545,saxZ=.425,cradle=[];
    const padY=saxY+heel-bendRadius-.069;
    tripod(cradle,0,bendRadius,.13);
    cradle.push(line([0,.118,bendRadius],[0,.219,-.145],.047,ebony),
      line([0,.205,-.145],[0,.713,-.145],.047,ebony));
    for(const side of [-1,1]){
      const x=.048*side;
      cradle.push(line([0,.439,-.145],[x,padY,bendRadius-.085],.035,steel),
        line([x,padY,bendRadius-.085],[x,padY,bendRadius+.085],.04,ebony),
        line([x,padY,bendRadius+.085],[x,padY+.067,bendRadius+.127],.036,brass),
        line([0,.704,-.145],[side*.1,.704,-.051],.033,brass),
        line([side*.1,.704,-.051],[side*.1,.704,.059],.036,ebony));
    }
    rack.push(M.moved(M.turnedY(M.merge(...cradle),bowYaw),saxX,0,saxZ+receiver));
    putPart(player.seat,M.merge(...rack));
    // The lips, both wrist positions and the angle of the hands are in
    // one moving frame. The two resting frames stay fixed on the floor.
    tenor.quaternion=Q.create();trumpet.quaternion=Q.create();
    // A few half-time responses to the live beat on Joy. Lift the
    // fingers together off the knee and let the last two trail off.
    const lapTaps=[608,643,677,1917,1950,1983,3263,3296,5025,5057,5089,
      7010,7042,7075,7107,8197,8229,9486,9519,9551];
    let tap=0;
    function touch(hand,j,amount,dy,reach,across=0) {
      const relaxed=-.079-.009*j+(hand===player.right?tap*(.031-.008*j):0);
      hand.fingers[j](relaxed+(dy-relaxed)*amount,.17-.011*j+(reach-.17+.011*j)*amount,across*amount);
    }
    const knee=new Float64Array(3);
    const leftKnee=player.rig.drawn("shinL"),rightKnee=player.rig.drawn("shinR");
    function grip(hand,n,amount,dx,dy,dz,orientation) {
      Q.rotateVec(point,n.quaternion,dx,dy,dz);
      const side=hand===player.left?1:-1;
      // The free hand comes forward past the knee to receive the valves.
      const ready=side>0?receive:0;
      let restX=side*.58,restY=.703+.397*ready,restZ=.212+.408*ready;
      if(brassLead && amount<1 && !sitting){
        const body=player.rig.root.position;
        restX+=body.x;restY+=body.y;restZ+=body.z;
      }
      if(sitting && amount<1){
        const joint=side>0?leftKnee:rightKnee;
        if(joint){
          const m=joint.world;
          BL.math.mat4.transformPoint(knee,inverse,m[12],m[13],m[14]);
          restX+=(knee[0]+side*.058-restX)*sitting;
          restY+=(knee[1]+.312-restY)*sitting+(side<0?.018*tap:0);
          restZ+=(knee[2]+.097-restZ)*sitting;
        }
      }
      hand(restX+(n.position.x+point[0]-restX)*amount,restY+(n.position.y+point[1]-restY)*amount,
        restZ+(n.position.z+point[2]-restZ)*amount+.39*amount*(1-amount),n===tenor?amount*up:0,inverse);
      Q.multiply(grasp,n.quaternion,orientation);
      Q.fromEuler(target,1.18-.77*sitting-.79*ready-(side<0?.105*tap:0),-side*.38*sitting-.48*ready,-side*(.51-.36*sitting));
      Q.slerpTo(target,grasp,amount);
      Q.copy(hand.wrist.quaternion,target);
    }
    let up=0,reach=0,receive=0,brassLead=false,lift=0,yaw=0,roll=0,breath=0;
    let hold=0,closing=0,prepare=0,release=0,mask=0,next=0,intro=0,sitting=0,lowerHorn=0,lowCarry=0;
    // Interpolate per key. A finger shared across a slur stays down.
    function key(bits) {
      return (mask&bits?hold:0)+(next&bits?closing:0);
    }
    // The hand starts forming the next shape while the current pads
    // are still seated. Only key() drives the instrument itself.
    function shape(bits) {
      return (mask&bits?release*(1-prepare):0)+(next&bits?prepare:0);
    }
    // Each wrist approaches its stack from behind. Work back from the
    // middle pearl to the heel, then resolve each moving key into the
    // tilted palm frame. Let the little fingers fall toward the side tabs.
    function saxHand(hand,side,y,wrap,tilt) {
      const basis=Q.create(),undo=Q.create(),slant=Q.create();
      const turn=side*(wrap-halfPi),cant=-side*halfPi;
      Q.fromEuler(slant,0,tilt,0);
      let x0,y0,z0;
      function position(amount,palm){
        Q.fromEuler(basis,0,turn+side*(.18*lift-.058*breath),cant);
        Q.multiply(basis,basis,slant);
        Q.rotateVec(point,basis,-side*.0285,side>0?-.038:-.052,side>0?.219:.226);
        x0=side*.01-point[0]-.012*palm;
        y0=y-point[1];
        z0=receiver+radius(y)+.056-point[2]-.009*palm;
        grip(hand,tenor,amount,x0,y0,z0,basis);
        undo[0]=-basis[0];undo[1]=-basis[1];undo[2]=-basis[2];undo[3]=basis[3];
      }
      function land(j,amount,x,y,z){
        Q.rotateVec(point,undo,x-x0,y-y0,z-z0);
        touch(hand,j,amount,point[1],point[2],point[0]-side*(j-1.5)*.057);
      }
      return {position,land};
    }
    const upperHand=saxHand(player.left,1,touches[1].arm.position.y,.65,-.29);
    const lowerHand=saxHand(player.right,-1,touches[4].arm.position.y,.79,-.115);
    function playTenor(second){
      const top=key(frontF),rollBb=key(bis),gsDown=key(gSharp),ebDown=key(eFlat);
      for(let j=0;j<6;j++){
        const {arm,side,x,z}=touches[j];
        // The front F lever closes the B cup even though the index
        // finger has lifted off its pearl to press the auxiliary key.
        const bits=j===0?1|frontF:1<<j;
        const press=brassLead?0:key(bits);
        // Follow the pearl's arc about the shaft, leaving a little air
        // under the free fingers. The index can slide up onto front F.
        const angle=side*.265*(1-press),c=Math.cos(angle),s=Math.sin(angle);
        arm.rotation.y=angle;
        if(brassLead)continue;
        const frontKey=j===0?.8*top+.2*shape(frontF):0;
        const bb=j===0?.75*rollBb+.25*shape(bis):0;
        const gap=(1-press)*(.009+.003*(j%3))*(1-.78*shape(bits));
        const height=receiver+z*c-x*s+.018+gap-.009*frontKey;
        const across=arm.position.x+x*c+z*s+side*(.005+.36*gap)-.01*bb;
        const stack=side>0?upperHand:lowerHand;
        stack.land(j%3,side>0?reach:second,across,arm.position.y-.013*bb+.042*frontKey,height);
      }
      // Any right-hand key closes the linked F# pad. G# and Eb
      // work in reverse: a little finger opens a normally closed cup.
      bisKey.rotation.y=.205*(brassLead?1:1-key(bis|2|56));
      bridge.rotation.y=-.24*(1-key(56));
      gs.rotation.y=.245*gsDown;eb.rotation.y=-.24*ebDown;
      const c=key(lowC),cs=key(lowSharp),b=key(lowB),bb=key(lowBb);
      cCup.position.x=.051+.009*(1-c);
      bCup.rotation.y=.156*(1-b);bbCup.rotation.y=.156*(1-bb);
      csCup.rotation.y=.23*cs;
      cTab.rotation.y=.31*c;csTab.rotation.y=-.3*cs;
      bTab.rotation.y=-.3*b;bbTab.rotation.y=-.3*bb;
      leftTab.rotation.y=-.31*gsDown;rightTab.rotation.y=.31*ebDown;
      front.rotation.y=-.29*top;
      highD.rotation.y=.27*key(palmD);highEb.rotation.y=.27*key(palmEb);
      highF.rotation.y=.29*top;
      dLever.rotation.y=.17*key(palmD);ebLever.rotation.y=.17*key(palmEb);
      // The G key diverts the octave linkage from neck to body.
      const vent=key(octave),body=vent*key(4);
      thumb.rotation.y=.24*vent;
      player.left.wrist.thumb.rotation.x=reach*(.2-.052*vent);
      player.right.wrist.thumb.rotation.x=brassLead?.396*up:second*.32;
      bodyVent.position.z=receiver+.024+.011*body;
      neckVent.rotation.x=.168*(vent-body);
      if(!brassLead){
        upperHand.land(3,reach,.057-.024*gsDown-.003*cs+.03*b-.016*bb,
          -.476-.012*(cs+b)-.038*bb,receiver+.094-.018*gsDown-.011*(cs+b));
        lowerHand.land(3,second,-.071+.024*(ebDown+c),-.983-.039*c,receiver+.096-.013*ebDown-.009*c);
      }
    }
    // A dark sling takes the weight from the player's collar as the horn rises.
    const ribbon=box(0,0,.5,.033,.019,1,"#262022");
    const leftStrap=put(player.arms,ribbon),rightStrap=put(player.arms,ribbon);
    // The body precedes the sleeves in scene order. Sample the posed mouth
    // after its world transform, before either sleeve or horn is traversed.
    player.arms.beforeWorld=parent=>{
      BL.math.mat4.invert(inverse,parent);
      BL.math.mat4.transformPoint(point,player.head.world,0,.085,.596);
      BL.math.mat4.transformPoint(lip,inverse,point[0],point[1],point[2]);
      const collarY=lip[1]-.082,collarZ=lip[2]-.354;
      // Rest into the sling with bent elbows. Once the reed reaches
      // the lips it stays there through short gaps and fading notes.
      // The wrists follow the horn down to the chest on In Shadows.
      // On Four-Way and Rain let the bell hang low in both hands, free
      // of the head as the player turns to listen to the soloists.
      lip[0]*=1-.86*lowerHorn;
      lip[1]-=brassLead?.099*intro+.268*lowerHorn:.124*intro;
      lip[2]+=(.61-lip[2])*.91*lowerHorn;
      lip[2]+=brassLead?.076*intro:-.018-.074*intro;
      lip[1]+=(1.49-lip[1])*lowCarry;
      lip[2]+=(.49-lip[2])*lowCarry;
      const angle=.108+.36*intro+.1*breath-lift+.54*lowerHorn+.47*lowCarry;
      placeHorn(trumpet,lip,true,brassLead?up:0,pegX-bellX,1.22,pegZ-bellY,angle,yaw,roll);
      placeHorn(tenor,lip,false,brassLead?0:up,saxX,saxY,saxZ,.195+.051*breath-.64*lift-.105*sitting,.69*yaw-.091,.71*roll-.244-.043*breath-.17*sitting);
      const second=brassLead?ease((up-.32)/.53):ease((up-.23)/.59);
      const tension=ease((up-.55)/.45);
      leftStrap.visible=rightStrap.visible=!brassLead && tension>0;
      if(leftStrap.visible){
        Q.rotateVec(point,tenor.quaternion,0,-.55,receiver-.045);
        const x=tenor.position.x+point[0],y=tenor.position.y+point[1],z=tenor.position.z+point[2];
        aim(leftStrap,lip[0]+.206,collarY,collarZ,x,y,z);
        aim(rightStrap,lip[0]-.206,collarY,collarZ,x,y,z);
        leftStrap.scale.x=leftStrap.scale.y=rightStrap.scale.x=rightStrap.scale.y=tension;
      }
      // Roll into a palm key or settle the trumpet hand over the
      // coming valve combination without pulling the pads off the caps.
      const palm=.68*key(palmD)+.32*shape(palmD);
      const heel=.178-.003*shape(1)-.004*shape(2)-.003*shape(4);
      player.left.wrist.thumb.visible=!brassLead || second===0;
      saddleThumb.visible=brassLead && second>0;
      if(brassLead){
        saddleThumb.rotation.x=-.68*(1-second);
        // Turn the heel toward the first slide so the thumb rests in its
        // saddle while the fingers curl around the third valve.
        Q.fromEuler(local,0,.83-halfPi,-halfPi);
        grip(player.left,trumpet,second,.218,-.133,.321,local);
        touch(player.left,0,second,.017,.222,-.02);
        touch(player.left,1,second,.012,.231,-.019);
        touch(player.left,2,second,.031,.235,-.009);
        touch(player.left,3,second,-.026,.229,-.002);
        Q.fromEuler(local,0,halfPi,0);
        grip(player.right,trumpet,reach,-.193,heel-.29*(1-up),first+1.5*spacing,local);
        touch(player.right,3,up,-.104,.195,-.004);
      }else{
        upperHand.position(reach,palm);
        lowerHand.position(second,0);
      }
      playTenor(second);
      // Land each pad on the crown of its pearl throughout the stroke.
      for(let j=0;j<3;j++){
        buttons[j].position.y=height-(brassLead?.03*key(1<<j):0);
        if(brassLead)touch(player.right,j,up,buttons[j].position.y+.004-heel,.227,(1.5-j)*(spacing-.057));
      }
    };
    return (score,t,feel,trumpetPart)=>{
      const a=score.horn,i=prior(a,3,t);
      player.light(feel.music,inPhrase(a,3,i,t));
      const since=i<0?Infinity:t-a[i+1],until=i+3<a.length?a[i+3]-t:Infinity;
      // Only a song boundary can send a horn back to its stand. During
      // a solo keep the grip and let the bell settle with both wrists.
      brassLead=trumpetPart;
      // Lead with the right foot, load it as the hand closes, then
      // carry the horn back. The same path runs backwards at put-down.
      const time=feel.hornTime;
      feel.hornStep=brassLead?ease((time+19)/24)*ease((61-time)/24):0;
      feel.hornWeight=brassLead?ease((time+12)/29)*ease((54-time)/26):0;
      receive=brassLead?ease((time+6)/29)*ease((58-time)/14):0;
      reach=ease(time/18);
      up=ease((time-18)/42);
      // Remain standing through rests and between two horn numbers.
      // Use the stool only for a whole chart without a horn part.
      sitting=feel.sitting;
      tap=0;
      if(sitting && !feel.calm && score===BL.pokerJazzScore.joy){
        const k=prior(lapTaps,1,t+17);
        if(k>=0){
          const age=t-lapTaps[k];
          const lift=ease((age+17)/10)*ease(-age/7),returning=ease(age/5)*ease((14-age)/9);
          tap=feel.music*sitting*(.82+.16*Math.cos(k*2.4))*(lift+.36*returning);
        }
      }
      // Let the final tone decay before lowering the bell. Keep both
      // hands on the instrument through the recorded tail.
      hornRest(feel,i,since,until,up,brassLead);
      intro=up*(i<0?ease((until-22)/42)*(1-feel.carryHorn):brassLead?0:feel.tail);
      breath=up*(brassLead?ease((since-28)/38)*ease((until-25)/38):ease((since-15)/32)*ease((until-18)/36));
      // Ignore short breaths and let the last note ring. Finish raising
      // the horn 18 ticks before the next entrance, even after a seek.
      lowerHorn=feel.lowerHorn;lowCarry=feel.lowCarry;
      feel.hornFree=Math.max(sitting,lowerHorn,breath*.48);
      const duration=i<0?0:a[i+1]-a[i],age=i<0?0:t-a[i];
      const sustain=ease((duration-20)/38)*ease(age/26)*ease(-since/24);
      const line=phrase(feel.peaks,t),detail=feel.calm?0:feel.music*up*(1-.86*sitting)*(brassLead?1:1-.74*breath);
      const phase=clamp(age/Math.max(1,duration));
      const swell=sustain*(.65+.35*Math.sin(Math.PI*phase));
      // Let a long tenor tone unfold once. The chest opens first, the
      // bell traces a slow arc, then the shoulders settle before release.
      const long=brassLead || i<0?0:detail*ease((duration-48)/67);
      const linger=long*ease(phase/.34)*ease((1-phase)/.41);
      const arc=long*ease(phase/.53)*ease((1-phase)/.42)*(i>=0 && a[i+2]>=67?1:-1);
      // Average the register over a short phrase centered six ticks
      // ahead. A run leads the bell gently, a grace note barely moves it.
      let contour=0;
      let firstNote=Math.max(0,i);
      while(firstNote>=3 && a[firstNote-2]>t-10)firstNote-=3;
      for(let j=firstNote;j<a.length && a[j]<t+22;j+=3){
        const weight=ease((t+22-a[j])/32)-ease((t+22-a[j+1])/32);
        contour+=weight*(a[j+2]-65);
      }
      lift=detail*(.003*contour+.116*line+.103*swell+.037*Math.sin(.033*t)+.007*sustain*Math.sin(.61*t))+.076*linger+.032*arc;
      yaw=detail*(.144*Math.sin(t*.028)+.058*Math.sin(.013*t)-.046*line)+.112*arc;
      roll=detail*(.059*Math.sin(.037*t)+.074*swell)-.091*arc;
      // Ease the bell down through a sub-range slide without changing
      // the recorded pitch or letting the mouthpiece leave the lips.
      if(!brassLead && i>=0 && a[i+2]<44){
        const start=i>=3 && a[i-1]<44?a[i-3]:a[i];
        const stop=i+3<a.length && a[i+5]<44?a[i+4]:a[i+1];
        lift-=detail*.092*ease((t-start)/7)*ease((stop-t)/9);
      }
      lift*=1-.91*lowerHorn;
      yaw*=1-.8*lowerHorn;
      const collect=brassLead?.64*(reach-up)+.36*feel.hornWeight:reach-up;
      player.look(feel,.035+.09*breath+.16*collect,(brassLead?-.54:.54)*collect+.48*yaw+.26*(1-reach)-.21*sitting,
        (.32+.68*up)*(1-sitting)*(1-.73*lowCarry),swell,(brassLead?-1:.56)*collect,age,brassLead?0:breath,arc,linger);
      mask=i<0?0:fingering(brassLead,a[i+2]);
      next=i+3<a.length?fingering(brassLead,a[i+5]):0;
      // Keep the fingering through a short articulation. In a longer
      // rest, let the springs return before preparing the next entrance.
      const interval=i<0?Infinity:age+until;
      release=since+until<=14?1:1-ease((since-3)/7);
      prepare=ease(1-until/Math.min(10,.9*interval));
      // Complete each stroke at the attack, even in a fast turn.
      closing=ease(1-until/Math.min(brassLead?3.5:3,.48*interval));
      hold=release*(1-closing);
    };
  }

  // Cues for the break leading INTO each number, in 50 Hz score ticks.
  // The first three waits run from the old recording's end. Horn lift runs
  // backwards from the new downbeat. A zero wait can mean no change of gear.
  const breaks={
    swing:   {bass: 0,kit: 0,horn:29,lift:86},
    fourway: {bass:33,kit: 6,horn:18,lift:99},
    midnight:{bass: 9,kit:44,horn:26,lift:79},
    shadows: {bass:41,kit:23,horn: 5,lift:91},
    rain:    {bass:22,kit: 4,horn:39,lift:73},
    joy:     {bass: 0,kit:36,horn:11,lift: 0},
    fireside:{bass: 0,kit:16,horn: 0,lift:98},
    docks:   {bass: 0,kit:33,horn: 8,lift:82}
  };
  const percussion=["snare","snareRight","ride","kick","hat","hatClosed","hatOpen",
    "splash","tom","tomRight","floor","bell","crash","macho","hembra"];
  function chartEdges(f,score){
    f.score=score;
    f.bassIn=score.bass[0]??Infinity;
    f.bassOut=score.bass.at(-2)??-Infinity;
    f.keysIn=Math.min(score.left[0]??Infinity,score.right[0]??Infinity);
    f.keysOut=Math.max(score.left.at(-2)??-Infinity,score.right.at(-2)??-Infinity);
    f.hornIn=score.horn[0]??Infinity;
    f.hornOut=score.horn.at(-2)??-Infinity;
    f.drumsIn=Infinity;f.drumsOut=-Infinity;
    for(const lane of percussion){
      const notes=score[lane];
      if(!notes?.length)continue;
      f.drumsIn=Math.min(f.drumsIn,notes[0]);
      f.drumsOut=Math.max(f.drumsOut,notes.at(-1));
    }
    const sweep=score.sweep;
    let a=0,b=sweep.length-1;
    while(a<=b && !sweep[a])a++;
    while(b>=a && !sweep[b])b--;
    if(a<=b){
      f.drumsIn=Math.min(f.drumsIn,a*5);
      f.drumsOut=Math.max(f.drumsOut,b*5);
    }
    f.last=Math.max(f.bassOut,f.drumsOut,f.keysOut,f.hornOut);
  }

  // Both levels of detail take their cues from the same absolute playhead.
  // No timers to replay on a seek, on approach or at the loop seam.
  function changeover(f,time,calm){
    const music=BL.pokerMusicSpace,program=BL.pokerJazzProgram,now=time??0;
    const from=music.jazzSlot(now),to=(from+1)%music.jazz.length;
    const end=program.ends[from],next=program.starts[from+1]??program.duration;
    const outgoing=music.jazz[from],incoming=music.jazz[to],cue=breaks[incoming.key];
    const past=now>=(end+next)/2,i=past?to:from,track=music.jazz[i];
    const t=time==null?-200:(now-(past?next:program.starts[i]))*50;
    const elapsed=(now-end)*50,remaining=(program.ends[i]-program.starts[i])*50-t;
    const score=BL.pokerJazzScore[track.key];
    if(f.score!==score)chartEdges(f,score);
    f.track=track;f.clock=now;f.t=t;f.calm=calm || time==null;
    f.music=ease(t/24)*ease((f.last+34-t)/34);
    f.bassReady=ease((t-f.bassIn+77)/52)*ease((f.bassOut+85-t)/42);
    f.drumReady=ease((t-f.drumsIn+94)/59)*ease((f.drumsOut+104-t)/46);
    f.hornReady=ease((t-f.hornIn+89)/54)*ease((f.hornOut+67-t)/49);
    // Bring the hands up independently. A late left-hand entrance on
    // Docks shouldn't leave an arm hanging above the keys for 13 seconds.
    f.lowReady=score.left.length?ease((t-score.left[0]+91)/55)*ease((score.left.at(-2)+111-t)/49):0;
    f.highReady=score.right.length?ease((t-score.right[0]+71)/46)*ease((score.right.at(-2)+78-t)/39):0;

    // The bass player walks between stands only after parking the old
    // instrument. Finish the lift before reaching for the opening stop.
    const a=outgoing.bass==="electric",b=incoming.bass==="electric";
    const move=elapsed-cue.bass,pass=ease((move-65)/46);
    f.electric=a===b?+a:a?1-pass:pass;
    f.bassLift=a===b?1:1-ease(move/65)*ease((177-move)/66);

    // Carry both sticks in one reach. Change pockets with the hand open
    // at the bag, independently of when the next score becomes current.
    f.sticks=track.kit==="sticks";f.kitSwap=0;
    f.kitTime=track.kit?Math.min(81,t+133,remaining+81+cue.kit):-Infinity;
    // Finish releasing the brushes even if the duet becomes current
    // while the right hand is still on its way back to the knee.
    if(past && !incoming.kit)f.kitTime=81+cue.kit-elapsed;
    if(elapsed>=0 && outgoing.kit && incoming.kit && outgoing.kit!==incoming.kit){
      const turn=elapsed-cue.kit-89,side=Math.abs(turn);
      f.kitTime=81*clamp((side-14)/75);
      f.kitSwap=clamp(1-side/14);
      f.sticks=(turn<0?outgoing:incoming).kit==="sticks";
    }

    // Keep the trumpet in both hands between open trumpet numbers. For
    // a change of horn, leave time to step back before the next reach.
    const same=outgoing.horn==="trumpet" && incoming.horn==="trumpet";
    f.hornTime=track.horn?Math.min(t+breaks[track.key].lift,remaining+61+cue.horn):-Infinity;
    f.carryHorn=0;
    if(same && elapsed>=0){
      f.hornTime=81;
      f.carryHorn=ease(((next-now)*50-24)/62);
    }
    f.sitting=track.horn?0:ease((t+103)/76)*ease((remaining+119)/83);
  }

  // Share the face, headwear, cuffs and stools with the close players.
  // One tapered jacket replaces the fitted layers. Keep the sleeves jointed
  // so wrists can still follow the instruments without posing any fingers.
  function distant(parent,parts) {
    const root=put(parent,stage(true),stand.x,0,stand.z);
    const cloth=BL.clankerDress.jacketColor("jazz"),scale=BL.clankerBody.K;
    const ref=BL.clankerDress.ref("ape"),headY=(ref.head.world[13]-ref.abdomen.world[13])*scale;
    const headZ=(ref.head.world[14]-ref.abdomen.world[14])*scale;
    const coat=lathe([[0,-.36],[.44,-.36],[.407,.09],[.55,.48],[.529,.626],[.285,.8],[0,.8]],cloth,0);
    for(let j=2;j<coat.verts.length;j+=3)coat.verts[j]*=.682;
    const chest=M.merge(coat,M.moved(M.prism([[0,.215],[.213,.735],[-.213,.735]],.08,shirt,.12),0,0,.337),
      line([-.21,.715,.365],[0,.21,.375],.055,"#383e42",0),line([.21,.715,.365],[0,.21,.375],.055,"#383e42",0),
      box(.292,.428,.313,.133,.038,.042,shirt,.12));
    const palm=M.bevelBox({w:.226,h:.202,d:.251,color:"#292424",bevel:.066,emissive:.43});
    const shoe=M.bevelBox({w:.345,h:.187,d:.524,color:"#1a1512",bevel:.064});
    const leg=M.turnedX(lathe([[0,-.12],[.16,-.05],[.194,.15],[.166,.87],[.141,1.08],[0,1.13]],cloth,0,8),halfPi);
    const point=new Float64Array(3),M4=BL.math.mat4;
    function player(role){
      const [x,z,yaw]=chairPositions[role];
      const lead=role==="lead",keys=role==="keys",seated=keys || role==="drums";
      const seat=put(root,null,x,.458,z,yaw),body=put(seat,chest),head=put(body,ref.head.geometry,0,headY,headZ);
      head.scale.x=head.scale.y=head.scale.z=scale;
      accessories(head,lead,keys,parts);
      if(keys || role==="bass")put(body,box(0,.496,.39,.075,.426,.021,keys?"#263745":"#532b33",.12));
      if(seated || lead)put(seat,lead?parts.soloStool:parts.stool,0,0,lead?-.68:0);
      function side(s){
        const upper=put(seat,parts.upper),lower=put(seat,parts.lower),hand=put(seat,palm);
        upper.quaternion=Q.create();lower.quaternion=Q.create();
        const thigh=put(seat,leg),shin=put(seat,leg),foot=put(seat,shoe);
        function stance(down){
          const x=s*.24,z=lead?-.68*down:0,knee=z+.49*down,ankle=z+.558*down;
          aim(thigh,x,.86-.12*down,z,x,.491+.253*down,knee);
          aim(shin,x,.491+.253*down,knee,x,.128+.292*down,ankle);
          foot.position.x=x;foot.position.y=.098+.292*down;foot.position.z=ankle+.074;
        }
        stance(+seated);
        function reach(x,y,z){
          M4.transformPoint(point,body.local,s*.466,.568,.14);
          const ax=point[0],ay=point[1],az=point[2];
          const bend=Math.sqrt(Math.max(0,.57*.57-.25*((ax-x)**2+(ay-y)**2+(az-z)**2)));
          const ex=(ax+x)*.5+s*.55*bend,ey=(ay+y)*.5-.77*bend,ez=(az+z)*.5-.32*bend;
          aimSleeve(upper,ax,ay,az,ex,ey,ez,true);
          aimSleeve(lower,ex,ey,ez,x,y,z,false);
          hand.position.x=x;hand.position.y=y;hand.position.z=z;
        }
        return {reach,stance,hand};
      }
      const left=side(1),right=side(-1);
      function pose(rock,lean,down=+seated){
        body.position.y=1.06-.07*down;
        body.position.z=lead?-.68*down:0;
        body.rotation.z=-rock;body.rotation.x=lean;
        head.rotation.x=lean*.37;head.rotation.z=rock*.52;
        S.updateLocal(body);
        if(lead){left.stance(down);right.stance(down);}
      }
      return {seat,body,head,pose,left,right};
    }
    const bass=player("bass"),drummer=player("drums");
    const horn=player("lead"),piano=player("keys");
    const trumpet=put(horn.seat,M.merge(line([0,0,0],[0,0,.72],.057,brass),box(0,-.005,.42,.163,.234,.167,brass),
      line([0,-.094,.31],[.108,-.094,.73],.046,brass),
      M.moved(M.turnedX(lathe([[.039,.18],[.052,.79],[.084,.93],[.155,1.023],[.146,1.031],[.046,.91]],gold,.55,10),halfPi),.108,.013,0)));
    const sax=put(horn.seat,M.merge(line([0,0,0],[0,-.129,.335],.066,brass),
      line([0,-.129,.335],[0,-1.103,.335],.134,brass),line([0,-1.103,.335],[-.07,-1.205,.526],.164,brass),
      line([-.07,-1.205,.526],[-.111,-.727,.683],.169,brass),
      M.moved(M.turnedX(lathe([[.079,0],[.103,.124],[.165,.213],[.136,.209],[.071,.087]],gold,.56,10),.34),-.111,-.783,.676)));
    const wood="#943b19",upright=put(bass.seat,M.merge(disc(0,.566,-.124,.436,.256,"#a7461e",.43,12),
      disc(0,1.174,-.124,.34,.255,wood,.43,10),box(0,.892,0,.475,.395,.254,wood),
      box(0,1.709,.167,.142,1.37,.083,ebony),box(0,2.494,.103,.152,.263,.128,wood),
      box(0,.41,.179,.104,.28,.057,ebony),box(0,.795,.216,.24,.046,.064,cream),box(0,.1,0,.035,.2,.035,steel)));
    const electric=put(bass.seat,M.merge(disc(0,.813,.09,.331,.115,"#cf7332",.48,10),
      disc(0,1.124,.09,.246,.112,wood),box(0,1.788,.174,.144,1.213,.08,ebony),
      box(0,2.435,.149,.172,.242,.085,wood),box(0,.844,.221,.215,.067,.027,steel)));
    put(bass.seat,box(-1.62,.37,-.74,1,.74,.63,ebony));
    const keyboard=[box(0,.858,1.029,2.51,.154,.769,ebony),box(0,1.013,1.25,2.474,.212,.375,"#223a41"),
      box(0,.999,.88,2.219,.07,.394,cream),box(0,1.02,1.448,.385,.141,.024,brass)];
    for(const side of [-1,1]){
      keyboard.push(box(side*1.174,1.006,1.022,.127,.219,.748,"#6d3020"));
      for(const end of [-1,1])keyboard.push(line([side*1.2,0,1.043+end*.298],[side*1.025,.806,1.043+end*.222],.056,steel));
    }
    put(piano.seat,M.merge(...keyboard));
    const stick=box(0,0,.15,.033,.033,.608,"#dca676");
    const snare=put(drummer.left.hand,stick),ride=put(drummer.right.hand,stick);
    const kit=[disc(0,.524,.87,.485,.548,"#155457",.43,16),disc(0,.524,1.419,.467,.02,cream,.48,16),
      disc(0,.524,1.44,.39,.01,ebony,.44,16),disc(0,.524,1.451,.172,.01,gold,.76,12),
      disc(.055,.571,1.462,.139,.01,ebony,.48,12)];
    for(const [x,y,z,r,h] of [[.554,.816,.83,.303,.195],[-.86,.325,.59,.328,.49],[.259,1.024,1.234,.236,.236]]){
      kit.push(M.moved(lathe([[0,0],[r,0],[r,h],[0,h]],"#155457",.43,10),x,y,z),
        M.moved(lathe([[r,h-.024],[r,h+.012],[0,h+.012]],steel,.51,10),x,y,z));
    }
    for(const [x,y,z,r] of [[-.92,1.261,1.06,.49],[.946,1.328,.767,.312],[-.382,1.62,1.415,.352]]){
      if(r===.352)kit.push(box(boom.x,boom.y/2,boom.z,.035,boom.y,.035,steel),
        line([boom.x,boom.y,boom.z],[x,y,z],.03,steel));
      else kit.push(box(x,y/2,z,.035,y,.035,steel));
      kit.push(M.moved(lathe([[0,0],[r,0],[.13,.058],[0,.08]],brass,.61,12),x,y,z));
    }
    // The bongo pair, level, on a single post.
    const bongoTurn=Math.atan2(bongos.x,bongos.z+.21);
    for(const [d,r] of [[-bongos.gap,.15],[bongos.gap+.03,.185]]){
      kit.push(M.moved(lathe([[.78*r,-.24],[r,0],[0,0]],"#8a5529",.42,10),
        bongos.x+d*Math.cos(bongoTurn),bongos.y,bongos.z-d*Math.sin(bongoTurn)));
    }
    kit.push(box(bongos.x,(bongos.y-.2)/2,bongos.z,.035,bongos.y-.2,.035,steel));
    put(drummer.seat,M.merge(...kit),0,0,.21);
    S.traverseVisible(root,node=>{if(node.geometry && !node.geometry.characterPart)M.characterGeometry(node.geometry);});

    // Work in each chair's frame. The bell starts at the moving mouth,
    // and the hands take their targets from the instrument in that pose.
    const lip=new Float64Array(3);
    trumpet.quaternion=Q.create();sax.quaternion=Q.create();
    function grip(arm,instrument,x,y,z,amount,side,down){
      M4.transformPoint(point,instrument.local,x,y,z);
      const rest=1-amount;
      arm.reach(side*(.58-.26*down)*rest+point[0]*amount,(.703+.352*down)*rest+point[1]*amount,
        (.212-.29*down)*rest+point[2]*amount);
    }
    function playKeys(arm,notes,t,ready,side,music){
      const i=prior(notes,2,t),pitch=i<0?notes[1]:notes[i+1];
      const next=i+2<notes.length?notes[i+3]:pitch;
      const shift=ready?shiftAt(notes,i,t,14):0;
      const x=ready?.044*(60-pitch-(next-pitch)*shift):0;
      const press=music*stroke(notes,2,i,t);
      arm.reach(.395*side*(1-ready)+x*ready,.98+(.166-.038*press)*ready,.383+.305*ready);
    }
    function play(f){
      const {track,score,t}=f,beat=t*Math.PI/(track.bpm?3000/track.bpm:49);
      const music=f.calm?0:f.music,sway=music*(.073*Math.sin(t*.0314)+.028*Math.sin(beat));
      const mix=f.electric,lift=f.bassLift;
      bass.pose(f.bassReady*sway,.05*f.bassReady);
      const rock=f.bassReady*music*(.026*Math.sin(t*.031)+.032*phrase(peaks[track.key],t));
      placeUpright(upright,lift*(1-mix),rock);
      placeElectric(electric,lift*mix,.7*rock*mix);
      const neck=mix<.5?upright:electric;
      S.updateLocal(neck);
      const pluck=music*stroke(score.bass,2,prior(score.bass,2,t),t);
      grip(bass.left,neck,0,1.81+.083*sway,.198,lift,1,0);
      grip(bass.right,neck,0,.987+.053*pluck,.284,lift,-1,0);

      const ready=f.drumReady;
      drummer.pose(-ready*sway,.038+.07*ready+.13*f.kitSwap);
      let hit=music*stroke(score.snare,1,prior(score.snare,1,t),t);
      let tap=music*stroke(score.ride,1,prior(score.ride,1,t),t);
      // Keep the silhouette playing when the close rig drops away.
      let across=0,out=0,low=0,cover=0,high=0;
      if(score.hatHold){
        const floor=distance(score.floor,t),hat=Math.min(distance(score.hatClosed,t),distance(score.hatOpen,t));
        const bongo=Math.min(distance(score.macho,t),distance(score.hembra,t)),assist=distance(score.hatLeft,t);
        low=ready*(1-ease(floor/17));
        const crash=score.crash[0]-t;
        high=ready*ease((50-crash)/45);
        across=ready-low-high;
        out=ready*(1-ease(bongo/17));
        cover=ready*(1-ease(assist/17));
        hit=Math.max(hit,music*(1-ease(Math.min(bongo,assist)/6)));
        tap=music*(1-ease(Math.min(hat,floor)/6)+firesideCrash*(1-ease(Math.abs(crash)/8)));
      }
      snare.visible=ride.visible=f.kitTime>0;
      snare.rotation.y=.89*out;ride.rotation.y=-.655+1.88*across+.91*high;
      snare.rotation.x=.11+.28*hit+.33*out-.28*cover;ride.rotation.x=-.26+.42*tap+.48*low-.09*high;
      drummer.left.reach(.51+.65*out+.24*cover,.91+ready*(.338-.055*hit)+.21*cover,.394+.27*ready-.12*out);
      drummer.right.reach(-.49+.85*across,.91+ready*(.491-.055*tap)+.06*across-.22*low+.15*high,.394+.49*ready-.32*low);
      piano.pose(-sway,.055*(f.lowReady+f.highReady));
      playKeys(piano.left,score.left,t,f.lowReady,1,music);
      playKeys(piano.right,score.right,t,f.highReady,-1,music);

      const down=f.sitting,brassLead=track.horn!=="sax",up=ease((f.hornTime-18)/42);
      const a=score.horn,i=prior(a,3,t),since=i<0?Infinity:t-a[i+1],until=i+3<a.length?a[i+3]-t:Infinity;
      hornRest(f,i,since,until,up,brassLead);
      const lower=f.lowerHorn;
      horn.pose(f.hornReady*sway,.035+.58*down*(1-down),down);
      S.updateLocal(horn.head);
      M4.transformPoint(point,horn.head.local,0,.085,.596);
      M4.transformPoint(lip,horn.body.local,point[0],point[1],point[2]);
      lip[1]-=.268*lower;lip[2]+=(.61-lip[2])*.91*lower;
      lip[1]+=(1.49-lip[1])*f.lowCarry;lip[2]+=(.49-lip[2])*f.lowCarry;
      placeHorn(trumpet,lip,true,brassLead?up:0,-1.222,1.22,.921,.108+.54*lower+.47*f.lowCarry,0,0);
      placeHorn(sax,lip,false,brassLead?0:up,.962,1.545,.425,.195,-.091,-.244);
      const hornBody=brassLead?trumpet:sax;
      S.updateLocal(hornBody);
      grip(horn.left,hornBody,.106,brassLead?-.079:-.412,.335,up,1,down);
      grip(horn.right,hornBody,-.103,brassLead?.072:-.706,.379,ease(f.hornTime/18),-1,down);
    }
    return {root,play};
  }

  // Include the virtual stage below the marble when looking down at the
  // reflection. Choose detail from the distance to the actual players.
  function distanceToStand(camera,aspect){
    const p=camera.position,a=camera.target;
    const x=stand.x-p.x,y=-p.y,z=stand.z-p.z;
    const dx=a.x-p.x,dy=a.y-p.y,dz=a.z-p.z;
    const length=Math.hypot(dx,dy,dz)||1,depth=(x*dx+y*dy+z*dz)/length;
    const extent=(7*Math.abs(dx)+5.2*Math.abs(dy)+2.6*Math.abs(dz))/length;
    if(depth < -extent || depth>camera.far+extent)return Infinity;
    const radius=9.2,tan=Math.tan(camera.fov/2);
    if(!camera.orthoMix){
      const slope=tan*Math.hypot(1,aspect);
      const limit=depth*slope+radius*Math.hypot(1,slope);
      if(x*x+y*y+z*z-depth*depth>limit*limit)return Infinity;
    }
    return Math.hypot(Math.max(0,Math.abs(x)-stand.hx),y+2.5,Math.max(0,Math.abs(z)-stand.hz))*Math.min(1,tan/.49);
  }

  function build(parent,lite) {
    const parts=stageParts(),far=distant(parent,parts),rigs=[],feel={};
    let pending=null,near=null,close=false,lastNear=0,due=0,lastTime=null;
    function release(){
      if(near)S.removeChild(parent,near.root);
      for(const rig of rigs)rig.dispose();
      rigs.length=0;
      pending=near=null;
      close=false;
    }
    function play(time,calm,camera,compact,elapsed,aspect){
      const distance=parent.visible && !document.hidden?distanceToStand(camera,aspect):Infinity;
      const threshold=lite || compact?18:27;
      if(distance<threshold+6){
        lastNear=elapsed;
        // Assemble off the scene graph, one step per frame on approach.
        // A partial build owns its rigs too, even if the visitor leaves.
        if(!near){
          if(!pending)pending=ensemble(lite,rigs,parts);
          const step=pending.next();
          if(step.done){
            near=step.value;
            S.addChild(parent,near.root);
            pending=null;
          }
        }
      }else if((near || pending) && elapsed-lastNear>30)release();
      const detailed=!!near && distance<threshold+(close?3:0);
      const visible=distance!==Infinity;
      if(detailed!==close || (!detailed && visible!==far.root.visible))due=0;
      close=detailed;
      far.root.visible=visible && !close;
      if(near)near.root.visible=close;
      if(!visible)return;
      if(time==null && due)return;
      if(time!=null)lastTime=time;
      if(elapsed<due && !(close && distance<10))return;
      changeover(feel,lastTime,calm);
      (close?near:far).play(feel);
      const interval=close?(compact || lite?1/24:1/30):(compact || lite?1/15:1/20);
      due=elapsed+interval-.0001;
    }
    return {play,dispose:release};
  }

  function* ensemble(lite,rigs,shared) {
    const root=put(null,stage(),stand.x,0,stand.z);
    yield;
    // The first jacket fits the whole shared wardrobe. Spread that work
    // across frames too, before the first musician requests the outfit.
    yield* BL.clankerDress.outfitSteps("jazz",{until:0,budget:3,work:0});
    const parts=playerParts(shared),group=put(root,null);
    const bass=musician(group,parts,"bass");
    rigs.push(bass.rig);
    yield;
    const pluck=basses(bass);
    yield;
    const drummer=musician(group,parts,"drums");
    rigs.push(drummer.rig);
    yield;
    const brush=drums(drummer);
    yield;
    const horn=musician(group,parts,"lead");
    rigs.push(horn.rig);
    yield;
    const blow=horns(horn);
    yield;
    const pianist=musician(group,parts,"keys");
    rigs.push(pianist.rig);
    yield;
    const playKeys=keys(pianist);
    let carrier=root;
    if(lite){
      carrier=put(null,box(0,2.6,0,stand.hx*2,5.2,stand.hz*2,blue),stand.x,0,stand.z);
      carrier.canvasLayer={root,draw:BL.pokerConcertCanvas.layer([group])};
    }
    const chairs=[bass.seat,drummer.seat,horn.seat,pianist.seat];
    function play(feel) {
      const {track,score,t}=feel;
      feel.bassist=bass.seat;
      feel.fourWay=track.key==="fourway";
      feel.pulse=feel.fourWay || track.key==="joy";
      feel.shadows=track.key==="shadows";
      feel.swingRide=feel.fourWay || track.key==="swing";
      feel.horn=score.horn;feel.peaks=peaks[track.key];
      feel.taps=bassTaps[track.key];feel.pianoSpans=pianoLeads[track.key];
      const cues=exchanges[track.key],cue=prior(cues,2,t+14);
      feel.feature=cue<0?null:chairs[cues[cue+1]];
      feel.cueAge=cue<0?Infinity:t-cues[cue];
      feel.cue=cue/2;
      if(cue>=0)feel.partner=chairs[(cues[cue+1]+1+feel.cue%3)%4];
      feel.period=track.bpm?3000/track.bpm:49;
      feel.ready=feel.bassReady;pluck(score,t,feel);
      feel.ready=feel.drumReady;brush(score,t,feel);
      feel.ready=Math.max(feel.lowReady,feel.highReady);playKeys(score,t,feel);
      feel.ready=feel.hornReady;blow(score,t,feel,track.horn!=="sax");
    }
    return {root:carrier,play};
  }
  BL.pokerJazz={stand,build};
})();
