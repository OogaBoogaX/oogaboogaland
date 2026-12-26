// HQ 21. Metres, +y up, +z toward the door. Static geometry is built once.
window.BL.hq21Model = (doorZ, shift) => {
  "use strict";
  const {models:M, math:{mulberry32, hexToRgb}}=BL;
  const rand=mulberry32(21), pi=Math.PI, sin=Math.sin, cos=Math.cos;
  const wood=1, brick=2, cloth=3, iron=4, brass=5, fur=6, iris=7, fire=8, glass=9, paper=10, sky=11, screen=12, trim=13, clay=14, leather=15, tile=16, aluminium=17;
  const oak="#96552d", walnut="#643622", honey="#b5743e", dark="#351f19", gold="#d7984a", metal="#362d2a", cream="#ffe7c1", moss="#606039";
  // Author moving parts in their original local frame. Move the whole group with its wall.
  const halfWidth=3+shift;
  const parts=[], hits=[], colors=new Map(), sections=[];
  // The terminal reads these same labels from the running builder. Both
  // chairs belong to one step even though they have separate culling bounds.
  const section=(name="",pad=0,side=0)=>{
    const prior=name && sections.find(g=>g.name===name);
    sections.push({start:parts.length,hit:hits.length,pad,name,dx:side*shift,area:name ? prior?.area ?? sections.length+1 : side ? sections.length+1 : 0});
  };
  const ink=c=>{if(!colors.has(c)) colors.set(c,hexToRgb(c)); return colors.get(c);};
  const put=(g,m)=>parts.push({g,m});
  const box=(x,y,z,w,h,d,c,m=wood,b=0)=>put((b?M.bevelBox:M.box)({w,h,d,color:c,bevel:b,offset:{x,y,z}}),m);
  const beam=(a,b,w,c,m=wood)=>put(M.beam(...a,...b,w,c),m);
  const lathe=(x,y,z,profile,c,m=wood,n=20)=>put(M.moved(M.lathe({profile,segments:n,color:c}),x,y,z),m);
  const obstacle=(x,z,w,d)=>hits.push([x-w/2,x+w/2,z-d/2,z+d/2]);
  
  function surface(nx,ny,point,c,m,smooth=true){
    const g=M.geometry(); g.smooth=smooth;
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const k=M.pushVert(g,...point(i/nx,j/ny));
      if(i&&j) M.face(g,[k-nx-2,k-nx-1,k,k-1],ink(c));
    }
    put(g,m);
  }
  function oval(x,y,z,a,b,d,c,m=cloth,angle=0,n=16,p=1){
    const power=v=>Math.sign(v)*Math.pow(Math.abs(v),p);
    surface(n,n/2,(u,v)=>{
      const t=u*2*pi,l=(v-.5)*pi,xx=a*power(sin(t)*cos(l)),yy=b*power(sin(l));
      return [x+xx*cos(angle)-yy*sin(angle),y+xx*sin(angle)+yy*cos(angle),z+d*power(cos(t)*cos(l))];
    },c,m);
  }
  function rope(path,r,c,m,steps=18){
    const point=t=>{const [x,y,z]=path(t);return {x,y,z};};
    const g=M.tube({path:point,radius:typeof r==="function"?r:()=>r,rings:steps,segments:8,colorFn:()=>c});
    g.smooth=true; // Share each ring around the piping and arched trim.
    put(g,m);
  }
  // One panel for all four walls. The shader stretches its centre, keeping
  // the bevel 8 mm wide and stopping the sides at the mortar.
  const masonry=[];
  section();
  {
    const g=M.geometry(),base=[230,230,230],edge=[253,253,253];
    for(let j=0;j<3;j++){
      const inset=j===0?.008:0,depth=[-.02,-.012,.006][j];
      for(let i=0;i<4;i++)
        M.pushVert(g,(i===0||i===3?-1:1)*(.5-inset),(i<2?-1:1)*(.062-inset),depth);
    }
    M.face(g,[0,1,2,3],base);
    for(let i=0;i<8;i++){
      const next=i%4===3?i-3:i+1;
      M.face(g,[i,next,next+4,i+4],i<4?edge:base);
    }
    put(g,0);
  }
  section();
  // Mortar goes behind the panels.
  for(const s of [-1,1]){
    if(s<0)box(0,2.12,s*4.535,2*halfWidth+.05,4.25,.06,"#906d56",brick);
    box(s*(halfWidth+.035),2.12,0,.06,4.25,9.1,"#87614a",brick);
  }
  section();
  // Reclaimed brick, mortar, timber framing and pegged plank floor.
  box(0,-.04,0,2*halfWidth,.05,9,dark);

  const boards=2*Math.round(halfWidth/.207)+1, pitch=2*halfWidth/boards;
  for(let i=0;i<boards;i++){
    const x=(i-(boards-1)/2)*pitch;
    const end=Math.abs(x)<1.5 ? doorZ : 4.5;
    for(let z=-4.5;z<end-.001;){
      let len=z>=4.499 ? end-z : Math.min(4.5-z,z===-4.5?.7+rand()*2.6:2.8+rand()*1.4);
      // A short B1 landing can end before the first projecting board.
      if(end>4.5 && z<4.499 && z+len>=4.499)len=Math.min(end-z,len+(4-len)*.45);
      box(x,-.027,z+len/2,pitch-.002,.054,len-.003,["#855032","#9e603a","#875035","#995838","#a26540"][i%5],wood,.003);
      for(const s of [-1,1])box(x+s*.063,.001,z+.04,.009,.002,.009,metal,iron);
      z+=len;
    }
  }
  for(const s of [-1,1]){
    // Retain the seeded pattern and group instances by wall.
    const walls=[[],[]];
    for(let j=0;j<32;j++) for(const side of [false,true]){
      const edge=side?4.5:halfWidth;
      for(let u=-edge;u<edge-.002;){
        const len=Math.min(edge-u,(u===-edge&&j%2?.17:.34)+rand()*.045);
        const c=["#9b5038","#a45338","#844130","#aa5a3f","#904930","#a25233","#753827","#98523a"][Math.floor(rand()*8)];
        const k=u+len/2,h=.066+j*.134;
        if(!(s===1&&!side&&Math.abs(k)-len*.5<1.29&&h<3.2)){
          const rgb=ink(c);
          walls[+side].push(k,h,Math.max(.017,len-.009)*.5,side?2*s:s,rgb[0],rgb[1],rgb[2]);
        }
        u+=len;
      }
    }
    for(let side=0;side<2;side++){
      masonry.push({x:side?halfWidth*s:0,y:2.13,z:side?0:4.5*s,w:side?.03:halfWidth+.02,h:2.16,d:side?4.52:.03,instances:walls[side]});
    }
    section();
    for(let i=-1;i<=1;i++) {
      const x=s*(halfWidth-.148),z=i*4.33;
      box(x,2.1,z,.24,4.25,.255,walnut,wood,.015);
      for(const y of [.33,3.43,3.68]){
        box(x,y,z,.258,.099,.275,metal,iron,.006);
        for(const d of [-1,1])oval(x-s*.131,y,z+d*.082,.015,.025,.025,gold,brass,0,8);
      }
      for(const d of [-1,1])if(Math.abs(i+d)<2)beam([x,3.05,z],[x,4.04,z+d*.94],.14,oak);
    }
    box(s*(halfWidth-.13),3.99,0,.27,.3,9,walnut,wood,.014);
    box(s*(halfWidth-.07),.09,0,.14,.18,9,walnut,wood,.01);
    if(s<0)box(0,.09,s*4.43,2*halfWidth,.18,.14,walnut,wood,.01);
  }
  section();
  box(0,4.31,0,2*halfWidth+.1,.14,9.1,"#563220");
  for(let n=-2;n<=2;n++)box(0,4.04,n*2.11,2*halfWidth,.34,.24,oak,wood,.015);
  const planks=Math.round(2*halfWidth/.3), step=2*halfWidth/planks;
  for(let i=0;i<planks;i++)box(-halfWidth+(i+.5)*step,4.23,0,step-.004,.06,9,i%2?walnut:"#6b412c");
  section();
  for(const side of [-1,1]){
    box(side*1.385,1.61,4.34,.175,3.22,.19,oak,wood,.012);
    box(side*(2.155+shift/2),1.58,4.515,1.7+shift,3.18,.06,"#906d56",brick);
    box(side*(2.155+shift/2),.09,4.43,1.7+shift,.18,.14,walnut,wood,.01);
  }
  box(0,3.22,4.33,2.96,.22,.24,oak,wood,.015);
  box(0,3.75,4.515,2*halfWidth,1.08,.06,"#906d56",brick);
  // The timber-lined walk to the door uses the same brick module as the room.
  // Keep its own seed so the cat, furniture and surrounding walls stay unchanged.
  section();
  const jamb=1.19, inset=1.32-jamb;
  const start=4.425, span=doorZ-start, mid=start+span*.5;
  const bond=mulberry32(22);
  box(0,-.04,mid,2.68,.05,span,dark);
  box(0,3.82,mid,2.81,.09,span,walnut);
  for(let i=-5;i<=5;i++)box(i*.245,3.752,mid,.242,.069,span,i%2?"#885032":"#915739",wood,.004);
  for(const side of [-1,1]){
    const wall=side*jamb;
    box(side*(1.358-inset),1.88,mid,.066,3.79,span,"#8a6046",brick);
    const instances=[];
    for(let row=0;row<19;row++){
      for(let z=start;z<doorZ-.008;){
        const len=Math.min(doorZ-z,z===start && row%2?.18:.36);
        const rgb=ink(["#9d5037","#ac603e","#8b442f","#a5593c","#93472e"][Math.floor(5*bond())]);
        instances.push(z+len/2,1.08+row*.134,(len-.009)/2,side*3,...rgb);
        z+=len;
      }
    }
    masonry.push({x:wall,y:2.28,z:mid,w:.03,h:1.3,d:span/2,instances});
    // Tongue-and-groove boards, a skirting board and a projecting cap rail.
    for(let j=0;j<16;j++)box(side*(1.314-inset),.534,start+span*(j+.5)/16,.038,1.085,span/16-.003,j%3?oak:"#834629",wood,.004);
    box(side*(1.307-inset),.091,mid,.064,.195,span,walnut,wood,.007);
    box(side*(1.301-inset),1.043,mid,.092,.088,span,walnut,wood,.007);
    box(side*(1.303-inset),1.092,mid,.103,.023,span,oak,wood,.004);
    box(side*(1.316-inset),3.615,mid,.116,.236,span,walnut,wood,.008);
    for(const z of [start+.092,mid,doorZ-.224]){
      box(side*(1.31-inset),1.83,z,.16,3.69,.163,walnut,wood,.009);
      box(side*(1.309-inset),.149,z,.179,.315,.195,oak,wood,.009);
      box(side*(1.31-inset),3.463,z,.195,.118,.216,oak,wood,.009);
    }
  }
  for(const z of [start+.092,mid,doorZ-.224])box(0,3.645,z,2.67,.25,.172,oak,wood,.009);
  // Close the back of the transom above the lower room-side header.
  box(0,3.655,4.535,2.69,.997,.09,walnut);
  box(0,3.196,4.573,2.69,.188,.095,oak,wood,.008);
  // Project only lit pixels onto the inside planks, behind the iron and
  // the seal. The door itself belongs to the hub and slides in world units.
  section("Sliding door");
  const door=sections[sections.length-1];
  surface(1,1,(u,v)=>[1.62-3.24*u,3.69*v,doorZ-.23],oak,wood,false);
  section("Arched window");
  // The glass is mapped only onto the curved transom.
  const top=t=>2.06+1.05*Math.sqrt(Math.max(0,1-t*t));
  const X=0;
  surface(96,1,(u,v)=>[X+2.08*(2*u-1),1.61+v*(top(2*u-1)-1.61),-4.325],cream,glass);
  for(let i=0;i<3;i++){
    const k=i*.05,x=2.11+k,y=1.58-k,z=-4.32-i*.013,c=[gold,walnut,oak][i];
    rope(t=>[X+x*cos(t*pi),2.06+(1.08+k)*sin(t*pi),z],i?.052:.027,c,i?wood:brass,72);
    box(X,y,z,2*x+.06,.064,.084,c,i?wood:brass,.009);
    for(const s of [-1,1])box(X+x*s,(2.06+y)/2,z,.068,2.06-y,.083,c,i?wood:brass,.009);
  }
  box(X,1.457,-4.295,4.59,.095,.25,oak,wood,.016);
  box(X,3.36,-4.32,4.68,.14,.2,walnut,wood,.012);
  section("Bed",0,-1);
  // Extend toward the window, keeping the left rail fixed.
  const half=1.45,bx=-2.35+half,bz=-2.625,throwWidth=2*half+.37;
  obstacle(bx,bz,2*half+.13,2.63);
  box(bx,.145,bz,2*half,.2,2.45,cream,cloth,.045);
  for(const s of [-1,1]){
    const post=bx+s*(half+.022);
    box(bx+s*(half+.019),.115,bz,.06,.19,2.54,oak,wood,.012);
    box(post,.635,-3.917,.115,1.27,.115,oak,wood,.018);
    box(post,1.27,-3.917,.136,.052,.136,honey,wood,.011);
    for(const y of [.15,1.092])oval(post,y,-3.853,.015,.015,.009,gold,brass);
  }
  box(bx,.127,-1.38,2*half+.08,.21,.085,walnut,wood,.013);
  for(let i=-9;i<=9;i++)box(bx+i*.15,.675,-3.93,.149,.93,.066,i%2?oak:"#874526",wood,.005);
  for(const y of [.42,1.13,1.205])box(bx,y,-3.89,2*half,.085,.113,y>1.2?honey:oak,wood,.012);
  // Stand the spare cushions against the headboard. Lay the working
  // pillow flat and leave room for headwear behind it.
  const pillow={z:-.535,w:.54,d:.23,top:.452,surface:.303};
  {
    const mid=bx+half/2, z=bz+pillow.z;
    oval(mid,.346,z,pillow.w,pillow.top-.346,pillow.d,"#f2dfbc",cloth,0,32,.42);
    for(const sign of [-1,1]){
      const x=mid+sign*.44;
      beam([x,.447,z-.165],[x,.447,z+.165],.008,"#77744c",cloth);
      for(let i=-2;i<=2;i++)for(let k=0;k<5;k++)
        oval(x+.014*cos(k*1.257),.451,z+i*.066+.014*sin(k*1.257),.012,.006,.011,i%2?"#cf8247":"#eab571",cloth,0,8);
    }
  }
  {
    const mid=bx-half/2;
    oval(mid,.558,-3.615,.623,.324,.175,"#f2dfbc",cloth,-.045,28,.42);
    oval(mid,.467,-3.358,.463,.209,.146,"#77744c",cloth,.05,24,.5);
    for(let i=0;i<8;i++){
      const x=mid-.53+.149*i,y=.74+sin(4*i)*.037;
      beam([x-.02,y-.055,-3.443],[x+.015,y+.057,-3.443],.007,"#837750",cloth);
      for(let k=0;k<5;k++)oval(x+.015*cos(k*1.257),y+.013*sin(k*1.257),-3.434,.013,.01,.005,i%2?"#cf8247":"#eab571",cloth,0,8);
    }
  }
  const blanket=(u,v)=>{
    const a=(u-.5)*throwWidth,b=1.816*v;
    const x=Math.max(-half-.015,Math.min(half+.015,a)),z=Math.min(1.65,b);
    const h=.303-.97*(Math.abs(a-x)+b-z)+.017*sin(a*30+b*1.9)+.011*sin(a*48-b*3)+.009*cos(b*20+a*4);
    return [bx+x,h,-3.024+z+.018*sin(a*9)];
  };
  surface(104,62,blanket,moss,cloth);
  for(const v of [.015,.035,.73,.748,.92,.94])
    rope(t=>blanket(t,v),.006,"#b19760",cloth,90);
  for(let i=0;i<72;i++){
    const [x,y,z]=blanket(.5+(i/71-.5)*2*half/throwWidth,1);
    beam([x,y,z],[x+rand()*.016,y-.06-rand()*.033,z+.01],.009,"#a59561",cloth);
  }
  section("Cat",.4,-1);
  const tail={first:21,joints:[]},catHead={x:-2.084,y:.239,z:-1.87,u:.0155,tilt:-.135,yaw:.23};
  // Resting cat on the throw.
  {
    const {makeVox,voxelGeometry,bevelBox,moved,turnedZ}=M, GREEN="#1bcd6e";
    const {x:x0,y:y0,z:z0,u,tilt,yaw}=catHead;
    const palette = ["#11121a", "#1b1d29", "#292b39", "#080810", "#444050", "#844852", "#c67970", "#ffd252", "#ff7a13",
      "#ffffba", "#fff3d6", "#501a26", "#c3444e", GREEN, "#075a42", "#dea444", "#c5bba9"];
    const [coat, undercoat, sheen, black, muzzle, ear, nose, gold, ember, glint, tooth, mouth, tongue, jade, shade, brass, claw] = palette.map((_, i) => i);
    const emissive = { [gold]: 0.93, [ember]: 0.84, [glint]: 1, [jade]: 0.36, [tooth]: 0.14 };
    const mesh = (v) => voxelGeometry(v, { unit: u, palette, emissive, origin: { x: -0.5 * u, y: 0, z: -0.5 * u } });
    const face = makeVox();
    const both = (x, X, y, Y, z, Z, c, grid=face) => {
      grid.fill(x, X, y, Y, z, Z, c);
      grid.fill(-X, -x, y, Y, z, Z, c);
    };
    // Collar and block tag.
    face.fill(-7, 7, 8, 17, 9, 11, shade);
    face.fill(-7, 7, 8, 16, 10, 11, jade);
    face.fill(-6, 6, 5, 8, 10, 15, shade);
    face.fill(-5, 5, 5, 7, 14, 16, jade);
    face.fill(-1, 1, 3, 5, 16, 17, brass);
    face.set(0, 4, 18, jade);
    // Jaw, cheeks, forehead, ruff.
    for (let y = 8; y <= 22; y++) {
      const w = y < 10 ? 4 : y < 12 ? 6 : y < 15 ? 9 : y < 20 ? 8 : y < 22 ? 7 : 5;
      const z = y < 10 ? 20 : y < 21 ? 21 : 19;
      face.fill(-w, w, y, y, 11, z - 2, coat);
      face.fill(-w + 1, w - 1, y, y, 13, z - 1, undercoat);
      face.fill(-w + 2, w - 2, y, y, 15, z, y >= 20 ? undercoat : coat);
    }
    both(7, 9, 14, 16, 13, 17, undercoat);
    both(8, 10, 13, 14, 12, 15, sheen);
    both(8, 9, 11, 12, 14, 16, coat);
    both(6, 7, 10, 12, 16, 19, undercoat);
    const ears=makeVox();
    // Triangular ears swept out and back. A thin dark rim frames the inner ear.
    for (let i = 0; i < 10; i++) {
      const inside = 3 + Math.floor(i * 0.91),
        outside = 9 + Math.floor(i * 0.26);
      const z = 17 - Math.floor(i * 0.49);
      both(inside, outside, 19 + i, 19 + i, z - 3, z, coat, ears);
      if (inside + 1 < outside && i > 0) both(inside + 1, outside - 1, 19 + i, 19 + i, z, z, i < 4 ? ear : nose, ears);
      both(outside, outside, 19 + i, 19 + i, z - 2, z - 1, undercoat, ears);
    }
    put(mesh(ears),18);
    // A pair of retractable lids per eye, just in front of the amber voxels.
    for(const side of [-1,1])for(const upper of [false,true]){
      const lid=M.geometry(),y=upper?19:15;
      for(const k of [0,1])for(const x of [.5,7.5])
        M.pushVert(lid,side*x*u,(y+k*(upper?.01:-.01))*u,22.025*u);
      M.face(lid,[0,1,3,2],ink(palette[upper?undercoat:coat]));
      put(lid,upper?19:20);
    }
    // Slanted amber eyes with narrow pupils.
    for (let x = 1; x <= 7; x++) {
      const bottom = x > 5 ? 16 : 15,
        top = x < 3 ? 16 : x < 5 ? 17 : x < 7 ? 18 : 17;
      both(x, x, bottom - 1, top + 1, 20, 21, black);
      both(x, x, bottom, top, 21, 21, x === 4 ? black : x === 1 || x === 7 ? ember : gold);
      both(x, x, top + 1, top + 2, 21, 22, undercoat);
      both(x, x, top + 2, top + 2, 22, 22, sheen);
    }
    both(5, 5, 17, 17, 21, 21, glint);
    face.fill(-1, 1, 14, 16, 21, 22, undercoat);
    face.fill(-4, 4, 9, 13, 20, 22, black);
    face.fill(-3, 3, 9, 12, 22, 22, mouth);
    face.fill(-2, 2, 9, 10, 22, 22, tongue);
    face.fill(-3, 3, 8, 8, 19, 22, undercoat);
    both(1, 4, 13, 14, 21, 23, sheen);
    both(2, 4, 13, 13, 23, 23, muzzle);
    both(3, 4, 12, 12, 23, 23, tooth);
    both(3, 3, 10, 11, 23, 23, tooth);
    both(2, 2, 9, 9, 23, 23, tooth);
    face.fill(-1, 1, 14, 14, 23, 24, nose);
    face.set(0, 13, 24, ear);
    const whiskers = [];
    for (const side of [-1, 1])
      for (const row of [-1, 1]) {
        const w = bevelBox({ w: 7.8 * u, h: 0.24 * u, d: 0.28 * u, color: "#a7a4a4", bevel: 0.04 * u });
        whiskers.push(moved(turnedZ(w, side * row * 0.22), side * 8.25 * u, (13.1 + row * 1.56) * u, 22.8 * u));
      }

    // Turn the head toward the foot of the bed while the shoulders lie across it.
    const head=M.merge(mesh(face),...whiskers);
    M.moved(head,0,-14*u,-10*u);
    M.turnedY(M.turnedX(head,tilt),yaw);
    put(moved(head,x0,y0+16.5*u,z0),fur);

    const body=makeVox();
    for(let z=-16;z<=11;z++){
      const r=z < -13?5:z < -6?8:z < 2?7:6;
      const top=z < -14?13:z < -7?17:z < 0?16:z < 8?17:16;
      for(let y=4;y<=top;y++){
        const w=r-Math.max(0,3-Math.min(y-4,top-y));
        body.fill(-w,w,y,y,z,z,y===top?undercoat:coat);
      }
    }
    for(const z of [-10,-6,-2,2,6]){
      const y=z < -7||z>0?17:16;
      body.fill(-2,2,y,y+1,z-1,z+1,undercoat);
      body.fill(-1,1,y+2,y+2,z-2,z-1,sheen);
    }
    for(const s of [-1,1]){
      body.fill(s*6-3,s*6+3,4,11,-12,-5,undercoat);
      body.fill(s*7-2,s*7+2,4,7,-7,1,coat);
    }
    put(moved(M.turnedY(moved(mesh(body),0,0,-9*u),-.12),x0,y0,z0),fur);
    // A chain of overlapping blocks follows the resting curl and the folds of the throw.
    const links=24;
    let px,py,pz;
    for(let i=0;i<=links;i++){
      const t=i/links,a=-2.36+3.04*t,lx=u*(9+12*cos(a)),lz=u*(-15+13*sin(a));
      const x=x0+lx*cos(.12)-lz*sin(.12),z=z0+lx*sin(.12)+lz*cos(.12);
      const width=u*(t<.25?4:3),v=(z+3.024-.018*sin((x-bx)*9))/1.816;
      const y=Math.max(.412-.385*t,blanket(.5+(x-bx)/throwWidth,v)[1]+.48*width);
      if(i===0)tail.root=[x,y,z];
      else{
        const dx=x-px,dy=y-py,dz=z-pz,len=Math.hypot(dx,dy,dz);
        tail.joints.push({yaw:Math.atan2(dx,dz),pitch:Math.asin(dy/len),len,t});
        box(0,0,0,width,width,len+.014,palette[t>.83?undercoat:coat],tail.first+i-1);
      }
      px=x;py=y;pz=z;
    }
    const paws=makeVox();
    for(const s of [-1,1]){
      const x=s*6,z=s===1?13:16;
      paws.fill(x-2,x+2,4,10,-4,3,coat);
      paws.fill(x-2,x+2,4,7,2,z-2,undercoat);
      paws.fill(x-2,x+2,4,6,z-2,z+2,coat);
      paws.fill(x-1,x+1,7,7,z-2,z,undercoat);
      for(const toe of [x-2,x,x+2]){
        paws.fill(toe,toe,4,6,z+2,z+3,sheen);
        paws.set(toe,5,z+4,claw);
      }
    }
    put(moved(M.turnedY(mesh(paws),.23),x0,y0,z0),fur);
  }
  section("Nightstand",0,-1);
  // Lantern, stitched journal and miniature arched bridge.
  const nx=bx+half+.59,nz=-3.564;
  obstacle(nx,nz,.867,.73);
  box(nx,.335,nz,.797,.66,.625,walnut,wood,.02);
  box(nx,.69,nz,.893,.075,.714,honey,wood,.013);
  for(let j=0;j<2;j++){
    const y=.194+j*.291;
    box(nx,y,nz+.317,.702,.258,.064,oak,wood,.015);
    box(nx,y,nz+.351,.59,.187,.019,walnut,wood,.009);
    oval(nx,y,nz+.383,.038,.038,.033,gold,brass);
  }
  function lantern(x,y,z){
    lathe(x,y,z,[[0,0],[.155,0],[.156,.04],[.13,.055],[.12,.07],[0,.07]],metal,iron,8);
    lathe(x,y,z,[[0,.4],[.166,.4],[.162,.43],[.08,.49],[.06,.52],[0,.52]],gold,brass,8);
    for(const s of [-1,1])for(const t of [-1,1])box(x+.092*s,y+.236,z+.092*t,.018,.356,.018,gold,brass,.002);
    lathe(x,y,z,[[0,.07],[.064,.07],[.064,.213],[0,.213]],cream,cloth);
    oval(x,y+.27,z,.037,.072,.037,"#ffe08c",fire,-.13);
    put(M.moved(M.turnedX(M.torus(.063,.008,gold),pi/2),x,y+.58,z),brass);
  }
  lantern(nx-.225,.73,-3.65);
  box(nx+.18,.782,-3.462,.391,.09,.292,"#dbc18a",cloth,.009);
  for(const y of [.737,.832])box(nx+.18,y,-3.462,.42,.014,.316,"#513a22",wood,.005);
  for(let i=0;i<15;i++){
    const u=i/14,y=.852+.062*sin(pi*u),x=nx-.002+.36*u;
    box(x,y,-3.462,.025,.016,.124,honey);
    for(const s of [-1,1])if(!(i%2))box(x,y+.031,-3.462+s*.055,.01,.078,.011,oak);
  }
  for(const s of [-1,1])rope(t=>[nx-.002+.36*t,.917+.062*sin(pi*t),-3.462+s*.055],.0055,honey,wood);

  section("Bay window",0,1);
  // Bay window looking across the Stone Arch Bridge toward Minneapolis.
  box(2.938,2.08,-2.24,.098,2.62,3.63,"#6e8ba3",sky);
  for(const s of [-1,1]){
    box(2.82,2.085,-2.24+s*1.8,.205,2.73,.125,oak,wood,.01);
    box(2.79,2.08+s*1.29,-2.24,.285,.15,3.78,honey,wood,.013);
    box(2.86,2.08+s*.43,-2.24,.065,.042,3.6,metal,iron);
  }
  for(let i=-2;i<=2;i++)box(2.845,2.08,-2.24+i*.6,.067,2.6,.042,metal,iron);
  box(2.49,.285,-2.32,.748,.57,3,oak,wood,.023);
  box(2.439,.595,-2.32,.816,.16,3.02,"#c19668",cloth,.056);
  obstacle(2.49,-2.32,.87,3.04);
  for(let i=0;i<3;i++)oval(2.679,.838,-3.48+.535*i,.155,.256,.265,i===1?cream:moss,cloth,-.16,24,.54);
  section("Fireplace",.18,1);
  // Cream earthenware arch, limewashed hood and a hand-painted tile frieze.
  const hearth=2.34,ivory="#f7e6c9",buff="#e1bf97",sienna="#ae5837";
  // Recess the arch and grate against the brick face at x=2.98. Keep a deeper shelf for the mantel pieces.
  const fireFront=2.78,lip=fireFront-.165,fireX=fireFront+.07,lanternX=2.735;
  box(2.966,.92,hearth,.032,1.46,1.54,"#251914",brick);
  const surround=(front,y,z,h,d,c,m,b)=>box((front+3.035)/2,y,z,3.035-front,h,d,c,m,b);
  surround(lip+.037,.103,hearth,.172,2.48,buff,clay,.025);
  for(let i=-5;i<=5;i++)surround(lip,.207,hearth+.232*i,.065,.23,i%2?ivory:"#efd8b7",clay,.011);
  for(const s of [-1,1]){
    surround(fireFront+.057,1.004,hearth+s*.885,1.54,.47,ivory,clay,.022);
    for(let i=0;i<3;i++)box(2.865,.33+.18*i,hearth+s*.718,.18,.178,.15,i%2?ivory:"#eed4ae",clay,.005);
    box(2.845,.765,hearth+s*.724,.225,.055,.204,buff,clay,.009);
    box(2.855,.326,hearth+s*.962,.174,.167,.385,ivory,clay,.016);
  }
  surface(52,1,(u,v)=>[fireFront+.06,1.77*v+(1-v)*(.78+.65*sin(pi*u)),hearth+.674*cos(pi*u)],ivory,clay,false);
  function archPiece(t,end,r,R,x,c){
    const at=(a,b)=>[b*cos(a),.78+b*sin(a)];
    const g=M.prism([at(t,r),at(t,R),at(end,R),at(end,r)],2.96-x,c);
    put(M.moved(M.turnedY(g,-pi/2),(x+2.96)/2,0,hearth),clay);
  }
  for(let i=0;i<15;i++){
    const t=i*pi/15,end=(i+1)*pi/15;
    archPiece(t,end,.645,.797,fireFront+.01,buff);
    archPiece(t+.004,end-.004,i===7?.618:.644,.79,fireFront-(i===7?.05:.006),[ivory,"#edd1a8","#f7e0bd"][i%3]);
  }
  surround(fireFront-.005,1.602,hearth,.052,2.302,sienna,clay,.012);
  for(let i=-6;i<=6;i++)surround(fireFront-.01,1.712,hearth+i*.174,.17,.17,ivory,tile,.006);
  surround(2.625,1.837,hearth,.089,2.472,buff,clay,.016);
  surround(2.54,1.912,hearth,.09,2.634,ivory,clay,.021);
  // Stop inside the wall beam (3.84–4.14), keeping the visible rings in place.
  surface(52,22,(u,v)=>{
    v*=22/26;
    const w=(1-v)**3,k=cos(pi*u);
    return [2.99-(.075+.05*w)*sin(pi*u)**.48,1.95+2.29*v,hearth+(.51+.564*w)*Math.sign(k)*Math.abs(k)**.48];
  },ivory,clay);
  // Oak logs on a wrought iron grate.
  for(let i=-3;i<=3;i++)beam([fireFront+.015,.436,hearth+.146*i],[2.925,.287,hearth+.146*i],.029,metal,iron);
  box(fireFront+.026,.347,hearth,.045,.044,1.06,metal,iron,.006);
  for(const s of [-1,1]){
    box(fireFront+.034,.356,hearth+s*.491,.043,.24,.043,metal,iron,.006);
    beam([fireX-.015,.38+s*.042,1.852],[fireX+.026,.41-s*.044,2.84],.098,"#402521");
  }
  for(let i=0;i<25;i++){
    const z=hearth+(rand()-.5)*.9,x=fireX+(rand()-.5)*.056,h=.107+rand()*.308;
    surface(10,10,(u,t)=>{
      const r=.073*(1-t)*(.98+.32*sin(pi*2*t));
      return [x+.72*r*cos(2*pi*u),.391+h*t,z+r*sin(2*pi*u)+.032*t*sin(7*t+i)];
    },"#ff86"+(32+i).toString(16),fire);
  }
  // The tiled lip is a low step. Only the firebox and jambs block a walker.
  hits.push([fireFront,3,hearth-1.12,hearth+1.12]);
  hits.push([lip,fireFront,hearth-1.275,hearth+1.275,.24]);
  // A model lighthouse with a lantern room on the mantel.
  lathe(2.71,1.957,2.33,[[.135,0],[.139,.045],[.112,.047],[.078,.487],[.127,.51],[.127,.54],[0,.54]],cream,brick);
  for(let j=0;j<2;j++)lathe(2.71,2.09+.192*j,2.33,[[.11-.014*j,0],[.105-.014*j,.085]],"#9e3824",brick);
  lathe(2.71,2.499,2.33,[[.078,0],[.078,.135]],"#ffda71",fire);
  lathe(2.71,2.631,2.33,[[.118,0],[.119,.026],[.018,.101],[0,.168]],metal,iron);
  for(let i=0;i<9;i++)oval(2.69,2.0,1.336+i*.091,.067,.044,.045,i%2?"#776c59":"#b7ab91",brick,i,12);
  lantern(lanternX,1.957,3.25);
  // Build each chair in its own frame. Derive the walk block from the rotated woodwork.
  const chairs=[];
  function chair(x,z,a,adult){
    const angle=Math.atan2(z-hearth,fireX-x);
    const base=adult ? 1.02 : a;
    const seatY=.028+.539*base;
    let top=0;
    section("Chairs",0,1);
    const first=parts.length,camel="#d59659";
    for(const s of [-1,1]){
      const side=s*.421;
      beam([-.402,.01,side],[-.287,.306,side],.072,walnut);
      beam([-.287,.306,side],[-.433,1.124,side],.071,oak);
      beam([.401,.01,side],[.324,.64,side],.072,oak);
      box(.012,.304,side,.756,.105,.082,walnut,wood,.011);
      // Carved walnut arm with a bowed top and rounded nose.
      surface(20,24,(u,t)=>{
        const k=2*pi*u,r=.059*(.91+.09*sin(pi*t));
        return [-.369+.798*t,.673+.041*sin(pi*t)-.05*t+.038*cos(k),side+r*sin(k)];
      },oak,wood);
      oval(.429,.623,side,.043,.038,.054,oak,wood);
      for(const i of [-.308,.366])oval(i,.31,side+s*.042,.015,.015,.008,gold,brass,0,10);
    }
    box(-.42,1.092,0,.076,.089,.892,oak,wood,.014);
    for(const h of [.48,.75,.94])box(-.286-h*.163,h,0,.049,.103,.843,walnut,wood,.009);
    box(.027,.309,0,.77,.085,.822,oak,wood,.012);
    oval(.065,.427,0,.396,.112,.388,camel,leather,0,40,.34);
    oval(-.269,.792,0,.126,.364,.391,camel,leather,.166,40,.38);
    for(const s of [-1,1]){
      oval(-.159,.84,s*.188,.013,.021,.021,"#996039",leather,0,12);
      rope(t=>[-.232-.103*t,.512+.555*t,s*.38],.006,"#aa673a",leather);
    }
    let left=Infinity,right=-Infinity,near=Infinity,far=-Infinity;
    for(let j=first;j<parts.length;j++){
      const v=M.turnedY(parts[j].g,angle).verts;
      for(let k=0;k<v.length;k+=3){
        v[k]=x+a*v[k];
        const h=v[k+1];
        v[k+1]=adult && h>.539 ? seatY+1.48*(h-.539) : .028+base*h;
        top=Math.max(top,v[k+1]);
        v[k+2]=z+a*v[k+2];
        left=Math.min(left,v[k]);right=Math.max(right,v[k]);
        near=Math.min(near,v[k+2]);far=Math.max(far,v[k+2]);
      }
    }
    chairs.push({x,z,a,adult,angle,seatY,aisle:left-.44});
    hits.push([left,right,near,far,top]);
  }
  // Keep the walking gap in front of each chair and pull the rug out of the aisle.
  chair(fireFront-1.51,hearth-1.05,1.16,true);
  chair(fireFront-1.45,hearth+.94,.578,false);
  section("Rug",0,1);
  const rugHalf=1.87,rugX=1.636,rugWidth=2.36;
  box(rugX,.018,hearth,rugWidth,.023,2*rugHalf,"#803731",cloth,.006);
  for(const s of [-1,1])for(const v of [.045,.1,.21]){
    box(rugX,.031,hearth+s*(rugHalf-v),rugWidth-v*2,.003,.026,"#cea16c",cloth);
    box(rugX+s*(rugWidth/2-v),.031,hearth,.025,.003,2*(rugHalf-v),"#cea16c",cloth);
  }
  for(let i=0;i<5;i++)for(const s of [-1,1])for(const t of [-1,1])
    beam([rugX+s*(.23+i*.16),.034,hearth],[rugX,.034,hearth+t*(.21+i*.15)],.009,"#cca16b",cloth);
  section("Desk",0,-1);
  // Writing desk. A framed sunset hangs on the right post.
  box(-2.445,.783,1.857,.881,.092,2.426,honey,wood,.016);
  obstacle(-2.445,1.857,.91,2.445);
  for(const s of [-1,1]){
    box(-2.47,.366,1.857+.894*s,.73,.748,.517,walnut,wood,.02);
    for(let j=0;j<3;j++){
      box(-2.086,.169+.22*j,1.857+.894*s,.078,.195,.469,oak,wood,.012);
      oval(-2.02,.169+.22*j,1.857+.894*s,.043,.028,.028,gold,brass,0,12);
    }
    box(-2.87,1.98,s*1.24+1.857,.19,3.88,.22,oak,wood,.01);
    box(-2.87,2.85,s*1.24+1.857,.199,.126,.23,metal,iron);
  }
  // Aluminium desktop. The glass surrounds a 16:9 panel above the silver chin.
  const silver="#c5c7c7",bezel="#121216",mz=1.826;
  surface(28,1,(u,v)=>[-2.379-.192*sin(1.61*u),.837+.247*u**3,mz+(v-.5)*(.196-.062*u)],silver,aluminium);
  box(-2.463,.835,mz,.181,.012,.197,silver,aluminium,.005);
  oval(-2.513,1.129,mz,.071,.204,.311,silver,aluminium,0,36,.65);
  box(-2.463,1.124,mz,.044,.445,.65,silver,aluminium,.014);
  box(-2.438,1.162,mz,.01,.367,.648,bezel,iron,.004);
  box(-2.431,1.161,mz,.005,.336,.597,"#152722",screen);
  oval(-2.431,1.337,mz,.002,.003,.003,"#494950",iron,0,10);
  for(const s of [-1,1])oval(-2.44,.944,mz+s*.0054,.0018,.012,.0093,bezel,iron,s*.14,18);
  oval(-2.438,.948,mz-.014,.002,.005,.004,silver,aluminium,0,12);
  oval(-2.44,.959,mz-.004,.0017,.0046,.0026,bezel,iron,0,10);
  box(-2.183,.836,mz,.125,.014,.41,silver,aluminium,.006);
  for(let j=0;j<6;j++)for(let i=0;i<20;i++){
    if(j===5&&i>3&&i<11)continue;
    const wide=j===5&&i===3;
    box(-2.233+j*.019,.847,mz+.181-(i+(wide?3.5:0))*.019,.017,.008,wide?.15:.017,"#edece7",aluminium,.002);
  }
  oval(-2.192,.846,1.506,.057,.018,.032,"#f2f3ef",aluminium,0,24,.71);
  lantern(-2.465,.83,2.674);
  section("",0,-1);
  sections[sections.length-1].shelf=true;
  box(-2.569,2.217,1.868,.706,.094,2.455,walnut,wood,.01);
  for(let i=0;i<19;i++){
    const h=.241+rand()*.218;
    box(-2.548,2.264+h/2,1.315+.086*i,.311,h,.083,[moss,oak,"#772924","#374547",walnut][i%5],cloth,.006);
    for(const y of [.068,.117])box(-2.391,2.264+y,1.315+.086*i,.005,.012,.081,gold,brass);
  }
  section("",0,-1);
  // Stitch this door’s LifeHash onto a cloth-bound journal.
  const patch=BL.lifehash.make("room:HQ-21:sheet");
  box(-2.31,.858,1.216,.426,.054,.327,"#303e32",cloth,.007);
  box(-2.31375,.886,1.21225,.24,.002,.24,"#ffffff",trim);
  box(-2.758,1.627,.617,.042,.472,.712,walnut,wood,.009);
  box(-2.735,1.627,.617,.009,.42,.66,gold,brass,.003);
  box(-2.728,1.627,.617,.006,.40,.64,cream,paper);
  section("Bookcase",0,-1);
  // A low bookcase, keepsakes, and a pot of wildflowers.
  box(-2.79,.482,-.724,.38,.947,1.23,walnut,wood,.014);
  box(-2.728,.937,-.724,.513,.036,1.31,oak,wood,.007);
  for(let i=0;i<12;i++){
    const h=.227+.124*rand();
    box(-2.70,.955+h/2,-1.21+i*.062,.218,h,.06,[moss,walnut,"#ab6346"][i%3],cloth,.003);
  }
  lathe(-2.634,.957,-.317,[[.078,0],[.116,.112],[.059,.19],[.066,.23]],"#659184",brass);
  for(let j=0;j<16;j++){
    const x=-2.63+.16*sin(j*5),y=1.27+.243*rand(),z=-.323+.127*cos(2*j);
    beam([-2.634,1.127,-.317],[x,y,z],.005,moss,cloth);
    for(let k=0;k<5;k++)oval(x+.022*sin(k*1.257),y+.021*cos(k*1.257),z,.019,.017,.016,cream,cloth,k,8);
  }
  obstacle(-2.715,-.724,.53,1.244);
  // The walk blocks and seats share the translation of their mesh groups.
  for(let i=0;i<sections.length;i++){
    const group=sections[i], end=sections[i+1]?.hit ?? hits.length;
    for(let j=group.hit;j<end;j++){
      hits[j][0]+=group.dx;
      hits[j][1]+=group.dx;
    }
  }
  for(const seat of chairs){seat.x+=shift;seat.aisle+=shift;}
  // Match the solid sides to the two posts either side of the clear aisle.
  for(const sign of [-1,1])hits.push([sign*(jamb+.04)-.12,sign*(jamb+.04)+.12,start,doorZ,4.2]);
  return {parts,hits,door,hearth,halfWidth,shift,fireX:fireX+shift,lanternX:lanternX+shift,chairs,tail,catHead,sections,patch,masonry,jamb,pillow};
};
window.BL.hq21Pass = (gl,model,image,patio,fromEye,applyView,modelToWorld,cutaway) => {
  "use strict";
const {parts,door,hearth,chairs,tail,catHead,sections,patch,masonry}=model, {clamp}=BL.math;
const {shift,halfWidth}=model;
// The cat joints, duvet and moving fire are evaluated before translating the section.
const wallParts=side=>[...new Set(sections.filter(s=>s.dx*side>0).map(s=>"part=="+s.area))].join("||")||"false";
const vs=`#version 300 es
layout(location=0)in vec3 pos;
layout(location=1)in vec3 color;
layout(location=2)in float mat;
layout(location=3)in vec3 normal;
layout(location=4)in vec4 brick;
layout(location=5)in vec3 clay;
layout(location=6)in float area;
uniform mat4 room;
uniform vec3 uEye;
${fromEye}
uniform vec3 faceMotion,build;
uniform mat4 joints[${tail.joints.length}];
uniform vec4 tip;
uniform float time;
out vec3 p,c,n;
flat out int m,part;
void main(){
 p=pos;c=color;n=normal;m=int(mat);part=int(area);
 if(part==${door.area}){
   gl_Position = uViewProj * vec4(fromEye(room, p+vec3(build.z,0.,0.)), 1.0);
   return;
 }
 if(m==0){
   bool side=abs(brick.w)>1.;
   float direction=sign(brick.w);
   p.x+=brick.x+sign(p.x)*(brick.z-.5);
   p.y+=brick.y;
   p.z=direction*(p.z+(abs(brick.w)>2.?${model.jamb}:side?${halfWidth}:4.5));
   n.z*=direction;
   if(side){p=p.zyx;n=n.zyx;}
   c=clay*(color.r/230.);m=2;
   gl_Position = uViewProj * vec4(fromEye(room, p), 1.0);
   return;
 }
 if(m==8 && p.z>1. && p.x>2.3 && p.y<1.08){
   float t=max(0.,p.y-.39),phase=c.b*537.;
   p.y+=t*.235*sin(time*5.+phase);
   p.z+=t*.143*sin(time*3.+p.y*11.+phase);
 }
 if(m>=18&&m<${tail.first}){
   // Hinges and eyelids are in the companion's own voxel coordinates.
   vec3 q=p/${catHead.u};
   if(m==18){
     float side=sign(q.x),t=side<0.?faceMotion.y:faceMotion.z;
     vec3 pivot=vec3(side*6.,19.,15.);
     float angle=-side*t*smoothstep(19.,23.,q.y);
     float a=cos(angle),b=sin(angle);
     mat2 turn=mat2(a,b,-b,a);
     q.xy=pivot.xy+turn*(q.xy-pivot.xy);
     n.xy=turn*n.xy;
     q.z-=abs(angle)*.72*(q.y-19.);
   }else{
     float seam=16.1+.17*(abs(q.x)-4.);
     if(abs(q.y-(m==19?19.:15.))<.005)q.y=mix(q.y,seam,faceMotion.x);
   }
   float a=${catHead.tilt},b=${catHead.yaw};
   mat3 frame=mat3(cos(b),0,-sin(b),0,1,0,sin(b),0,cos(b))*mat3(1,0,0,0,cos(a),sin(a),0,-sin(a),cos(a));
   p=vec3(${catHead.x},${catHead.y+16.5*catHead.u},${catHead.z})+frame*((q-vec3(0.,14.,10.))*${catHead.u});
   n=frame*n;m=6;
 }
 if(m==6||m==7)p.y+=.004*sin(time*1.65)*smoothstep(.35,.48,p.y);
 if(m>=${tail.first}){
   mat4 joint=joints[m-${tail.first}];
   p=(joint*vec4(pos,1.)).xyz;n=mat3(joint)*normal;m=6;
 }else if(m==3&&tip.w>0.&&p.y<.35&&p.y>.24){
   vec2 d=p.xz-tip.xz;
   p.y-=.011*tip.w*exp(-dot(d,d)*172.);
 }
 if(${wallParts(1)})p.x+=${shift};
 if(${wallParts(-1)})p.x-=${shift};
 gl_Position = uViewProj * vec4(fromEye(room, p), 1.0);
}`;
const fs=`#version 300 es
precision highp float;
in vec3 p,c,n;
flat in int m,part;
uniform vec3 build;
layout(location=0) out vec4 frag;
layout(location=1) out vec4 bright;
uniform sampler2D art,grain,note,display,stitch;
uniform vec4 cursor;
uniform vec3 eye;
uniform vec4 tip;
uniform float time,day;
uniform float flick;
float noise(vec2 q){return texture(grain,q/256.).r;}
float sq(vec2 v){return dot(v,v);}
float lamp(vec3 q,vec3 N,float r){
 vec3 L=q-p;return (.34+.74*max(dot(normalize(L),N),0.))/(1.+dot(L,L)*r);
}
// Downtown behind the low brick mills. Keep the skyline on a separate
// sight line from the nearer bridge as the viewer walks along the window.
vec3 skyline(vec2 q,vec3 sky,float dusk,float reflection){
 float x=q.x,y=q.y;
 if(y>.36)return sky;
 float cell=floor(x*22.),height=.067+.114*noise(vec2(cell+.5,1.5));
 height*=1.-.65*smoothstep(.37,.71,abs(x-.12));
 float u=fract(x*22.),side=step(.68,u);
 vec3 wall=vec3(.34,.31,.34);
 float light=0.;

 // Capella's cylindrical crown, IDS glass setbacks and the stepped gold roof.
 float c=(x+.062)/.038,i=(x-.063)/.046,w=(x-.188)/.044;
 if(abs(c)<1.){
   float cap=.265+.009*sqrt(max(0.,1.-c*c));
   height=cap;
   side=.5+.48*cos(3.5*c+1.);
   wall=vec3(.26,.31,.39);
   if(y>cap-.029){
     if(c<-.71&&y<cap-.007)return sky;
     light=y>cap-.006||y<cap-.026?1.:.13;
   }
 }else if(abs(i)<1.){
   height=.304-.013*step(.77,abs(i));
   side=.19+.44*step(.13,i)+.24*step(.73,abs(i));
   wall=vec3(.19,.26,.34);
   if(y>.285)wall*=.71;
   else wall+=vec3(.074,.092,.11)*step(.75,fract(i*9.));
   // Prince's purple lights wrap the IDS crown and both setbacks.
   // Measure from the roof in skyline space so the river catches the same lights.
   if(y>.263){
     float edge=(abs(i)-.77)*.046;
     float rim=min(length(vec2(max(edge,0.),y-.300)),length(vec2(min(edge,0.),y-.287)));
     rim=min(rim,length(vec2(edge,max(0.,abs(y-.2935)-.0065))));
     float bulbs=.5+.5*cos(44.*i);
     float band=1.-smoothstep(.0007,.0035,rim);
     vec3 purple=vec3(.53,.065,1.)*(band*(.72+.51*bulbs)+.44*exp(-146.*rim));
     purple*=.13+.87*smoothstep(.05,.74,dusk)+.35*reflection;
     if(y>height){
       // Keep both antennae visible against the glow.
       float mast=min(abs(i-.28),abs(i+.37));
       if(y<.345)sky=mix(vec3(.15,.17,.21),sky,smoothstep(.008,.052,mast));
       return sky+purple;
     }
     if(y>height-.009)return vec3(.064,.086,.135)+purple;
     wall+=purple*1.8;
   }
 }else if(abs(w)<1.){
   float top=.29-.011*floor(abs(w)*4.);
   height=top;
   side=.28+.51*step(.17,w);
   wall=vec3(.46,.34,.27)*(.73+.31*step(.29,fract(w*7.)));
   if(y>top-.048)light=.36+.61*step(top-.01,y);
 }else if(abs(x-.323)<.031){
   float t=abs(x-.323);
   height=.213-.026*step(.009,t)-.034*step(.021,t);
   light=.38*step(.171,y);
 }else if(abs(x+.174)<.032)height=.184;
 else if(abs(x-.45)<.05)height=.158-.018*step(.46,x);
 // Set shorter rooftops in front of the towers to break up their bases.
 float nearRoof=.068+.064*noise(vec2(floor(32.*x)+.5,4.5));
 if(y<nearRoof&&abs(x-.103)<.39){
   wall=vec3(.23,.195,.21);
   side=step(.74,fract(32.*x));
   height=nearRoof;
 }
 // Mill District warehouses and a row of grain silos along the bank.
 float roof=.046+.034*noise(vec2(floor(15.*x),3.));
 if(y<roof&&abs(x-.23)<.61){
   wall=vec3(.41,.224,.16);
   side=step(.8,fract(15.*x));
   height=roof;
 }else if(x>.248&&x<.348&&y<.097){
   wall=vec3(.57,.49,.43);
   side=.48+.41*sin(440.*x);
   height=.097;
 }
 if(y>height)return sky;
 vec2 grid=q*vec2(267.,206.);
 float office=noise(floor(grid)+.5);
 float pane=step(.19,fract(grid.x))*step(.42,fract(grid.y));
 vec3 col=wall*(.68+.5*side)*mix(1.,.31,dusk);
 col+=mix(vec3(.07,.18,.3),vec3(.24,.095,.032),dusk)*max(0.,.38-side);
 col*=.87+.13*pane+.09*office;
 // Reflections spread along the broken water below lit windows.
 float lit=smoothstep(.69,.96,office);
 col+=vec3(1.,.67,.32)*(light+pane*lit)*(.08+.96*dusk);
 if(reflection>0.){
   float streak=smoothstep(.58,.97,noise(vec2(floor(x*73.)+.5,4.5)));
   col+=vec3(1.,.63,.29)*reflection*(light+.79*lit+.63*streak);
 }
 return mix(col,sky,.075+.13*smoothstep(.12,.15,abs(y-.18)));
}
// Look along the south face from the east bank. In arch pitches, the
// waterline and parapet share a vanishing point. The far run turns away
// from that line at the west end of the steel span.
vec3 crossing(vec3 bg,vec2 q,float dusk,float wave){
 float x=q.x-.032;
 if(x<.009||x>2.8)return bg;
 float offset=.88-.028*(eye.z+2.24),depth=7.6-.028*eye.x;
 float turn=offset/(depth+2.);
 float bend=max(0.,turn-x);
 float span=(x+.38*bend*smoothstep(0.,.05,bend))/offset;
 float rise=q.y+.143*span;
 bool wet=rise<0.;
 float ripple=wet?wave*min(.025+.16*abs(rise),abs(rise)):0.;
 float h=abs(rise+ripple)/span;
 if(h>.837)return bg;
 float run=depth-1./span+ripple*.28/span;
 float a=fract(run)-.5,b=abs(a);
 vec3 lamp=vec3(1.,.61,.22),col=bg;
 float glow=length(vec2((a-.042)*max(.32,x),h-.77+.627*(a-.042)*span));
 float arch=length(vec2(a,max(0.,h-.068)));
 float channel=abs(run+1.);
 // Lock guide walls with light concrete ends below the truss seats.
 if(channel>.82&&channel<1.16&&h<.085)
   return mix(bg,vec3(.319,.291,.265)*(.7+.45*step(.066,h)+.74*step(channel,.89)),wet?.48:1.);
 // The last piers disappear into the wooded bank beyond the lock.
 if(run< -5.){
   float bank=.12+.14*noise(q*86.)+.48*smoothstep(5.,7.,-run);
   if(h<bank)return mix(bg,vec3(.075,.103,.097)*(.53+noise(q*310.)),smoothstep(.02,.05,x)*(wet?.5:1.));
   if(run< -7.)return bg;
 }
 if(h>.622){
   // Thin iron pickets and curved lamp arms above the parapet.
   if(h<.661&&(h>.652||fract(run*9.)<.089||fract(run*62.)<.19))
     col=vec3(.21,.126,.089);
   if((abs(a)<.005&&h<.778)||(h>=.778&&abs(length(vec2(a-.021,h-.778))-.021)<.004))
     col=vec3(.15,.116,.113);
   if(glow<.015)col=vec3(1.4,1.19,.73);
 }else if(channel<.93){
   // Five Warren panels. The far web shows through the near one in shadow.
   float panel=(run+1.93)*(5./1.86);
   float t=abs(fract(panel)-.5)*2.;
   float brace=abs(.287+.31*t-h);
   if(h>.265){
     float rear=abs(.287+.31*abs(fract(panel+.24)-.5)*2.-h);
     if(h>.55||rear<.022)col=vec3(.085,.058,.062);
     if(h>.586||brace<.028||t<.066||t>.934||(h<.302&&panel>.48&&panel<4.52))
       col=vec3(.46,.236,.158)*(.68+.46*step(brace,.02)+.24*step(.603,h));
   }
 }else if(channel<1.129||arch>.429){
   // Rough, narrow courses and a single ring of radial wedge stones.
   vec2 block=vec2(run*13.,h*35.);
   block.x+=.5*mod(floor(block.y),2.)+.29*noise(vec2(floor(block.y),.5));
   if(arch<.471&&h>.068&&channel>1.129)
     block=vec2(atan(h-.068,a)*13.7,(arch-.429)/.042);
   float grain=noise(floor(block)+.5);
   float rough=noise(q*913.);
   vec2 edge=abs(fract(block)-.5);
   float seam=smoothstep(.395,.502,max(edge.x,edge.y)+.125*(rough-.5));
   col=mix(vec3(.493,.352,.249),vec3(1.,.842,.646),.2+.65*grain);
   col*=1.-.26*seam+.31*(rough-.5)+.1*step(.68,fract(block.y));
   if(h>.57)col*=.72+.39*step(.64,fract(h*57.));
   if(h<.083&&channel>1.129){
     col=vec3(.38,.33,.29)*(.67+.32*grain+.27*step(.067,h));
   }
   if(channel<1.129&&h>.455)col*=h<.492?.49:.79;
   col*=.63+.37*smoothstep(.0,.34,h);
   col=mix(col,col*vec3(.31,.37,.52)+lamp*(.45*exp(-28.*abs(arch-.44))+.43*exp(-10.*(.5-b))),dusk);
 }else{
   // Looking along the deck exposes more of each arch's shaded barrel.
   float reveal=min(.52,.107/x);
   float inset=length(vec2(a-reveal,max(0.,h-.068+.092*reveal)));
   if(inset>.432||(h<.083&&b>.386)){
     float stone=noise(floor(vec2(run*24.,h*35.))+.5);
     col=vec3(.24,.157,.105)*(.48+.33*stone+.28*noise(q*913.));
     col+=lamp*(.06+.14*dusk)*smoothstep(.32,.43,arch);
   }else if(run>0.){
     // The falls sit beyond the arches, level with the distant bank.
     float falls=abs(q.y+.022+.004*wave);
     float spray=noise(vec2(q.x*170.,q.y*64.+time*.72));
     col+=vec3(.51,.46,.39)*(.22+.51*spray)*(1.-smoothstep(.0,.019,falls))*(1.-dusk);
   }
 }
 col+=lamp*exp(-glow*29.)*(.07+1.21*dusk)*(1.-smoothstep(.8,.837,h));
 return mix(bg,col,wet?.48:.99);
}
vec3 bay(vec3 ray){
 vec2 q=ray.zy/max(.05,ray.x);
 q.y+=.095;
 float dusk=clamp((1.-day)*3.125,0.,1.);
 float depth=max(0.,-q.y),wave=0.;
 vec2 v=q;
 if(depth>0.){
   float z=1./(.19+depth);
   float swell=noise(vec2(q.x*14.+time*.21,18.*z+time*.57))-.5;
   float ripple=noise(vec2(q.x*53.-time*.32,63.*z-q.x*7.-time*.83))-.5;
   wave=swell+ripple*.62;
   v.x+=(swell-ripple)*(.012+.16*depth);
   v.y=max(0.,depth+wave*(.035+.41*depth));
 }
 // The room keeps some firelight even at night. Use the full daylight
 // range recovered above for the sky, with gold only around twilight.
 float twilight=smoothstep(.04,.39,dusk);
 float night=smoothstep(.76,1.,dusk);
 vec3 horizon=mix(vec3(.88,.954,1.),vec3(1.,.55,.29),twilight);
 horizon=mix(horizon,vec3(.15,.216,.373),night);
 vec3 high=mix(vec3(.095,.474,.875),vec3(.09,.126,.28),dusk);
 high=mix(high,vec3(.009,.023,.09),night);
 vec3 s=mix(horizon,high,smoothstep(.014,.56,v.y));
 float cloud=noise(v*vec2(5.,51.))+.37*noise(v*vec2(18.,123.));
 float veil=smoothstep(.72,1.27,cloud);
 s=mix(s,horizon,mix(.56,.16,dusk)*veil);
 if(night>0.&&depth==0.){
   // Anchor stars to the view direction and reuse the room's seeded grain.
   vec2 cell=v*34.;
   float seed=textureLod(grain,(floor(cell)+.5)/256.,0.).r;
   vec2 offset=.72*(fract(seed*vec2(73.,131.))-.5);
   float r=length(fract(cell)-.5-offset);
   float star=smoothstep(.54,.98,seed)*(1.-smoothstep(.009,.065,r));
   s+=vec3(.83,.92,1.)*star*night*(1.-veil)*smoothstep(.12,.31,v.y);
 }
 float altitude=.47-.32*twilight-.13*smoothstep(.59,.95,dusk);
 float sun=length(v-vec2(-.326,altitude));
 vec3 sunlight=mix(vec3(.84,.94,1.),vec3(1.,.66,.26),twilight)*(1.-night);
 s+=sunlight*(.047/(.048+sun)+.91*(1.-smoothstep(.042,.045,sun)));
 s=skyline(v+vec2(.217,0.),s,dusk,depth>0.?night*(.71+smoothstep(.02,.5,wave)):0.);
 float trees=.017+.019*noise(vec2(v.x*25.,.5))+.011*noise(vec2(v.x*314.,0.));
 trees+=.024*smoothstep(.45,.68,v.x);
 if(v.y<trees)s=vec3(.094,.137,.144)*(.73+noise(v*282.)*.57);
 if(depth>0.){
   vec3 river=mix(vec3(.034,.15,.24),vec3(.008,.022,.066),night);
   s=mix(river,s,clamp(.77-.83*depth+wave*.39,.22,.86));
   s+=sunlight*smoothstep(.13,.57,wave)*day*1.35*exp(-11.*abs(v.x+.326));
 }
 return crossing(s,q,dusk,wave);
}
void main(){
 bright=vec4(0.,0.,0.,1.);
 ${cutaway ? `// Keep the threshold and a short landing under the detached camera.
 if(p.z>5.4 || p.y>3.84 || (p.y>.012 && p.z>4.19 && (eye.z>0. || p.z>4.55)))discard;
 if(part==0 && p.y>.18 && p.x*sign(eye.x)>${halfWidth-.32})discard;` : ""}
 if(part==${door.area} && abs(p.x+build.z)>${model.jamb})discard;
 // Allow an orbiting camera to look in through the near wall.
 if((eye.y>4.21&&p.y>3.84)||(abs(eye.x)>${halfWidth-.07}&&p.x*sign(eye.x)>${halfWidth-.27})||
    (eye.z< -4.38&&p.z< -4.2)||(eye.z>4.4&&p.z>4.23&&p.y>.01&&abs(eye.x)>1.3&&p.x*sign(eye.x)>1.2))discard;
 if(m>=7&&m<=12){
   vec3 col=c*1.13;
   if(m==8){
     col=c*vec3(1.6,1.29,1.12)*flick;
     if(p.z>1.&&p.x>2.3&&p.y<1.08) col=mix(vec3(1.,.85,.23),vec3(.95,.17,.025),smoothstep(.4,.78,p.y+.11*sin(44.*p.z+time*3.)));
   }
   if(m==9){
     vec2 st=vec2(.484+(p.x/4.16)*.841,.482-(p.y-1.61)*.251);
     col=texture(art,(st*vec2(1536.,1024.)-vec2(96.,106.))/vec2(1296.,390.)).rgb*(.59+.51*day);
   }
   if(m==10){
     vec2 st=vec2((.617-p.z)/.64+.5,.5-(p.y-1.627)/.40);
     col=texture(note,st).rgb*(.84+day*.18);
   }
   if(m==11)col=bay(normalize(p-eye));
   if(m==12 && (build.x>0.||cursor.y>0.||cursor.x>0.)){
    vec2 px=vec2((1.826-p.z)/.597+.5,.5-(p.y-1.161)/.336)*vec2(460.,260.);
    vec2 cell=(px-vec2(12.,48.))/vec2(10.,20.)+vec2(0.,cursor.z);
    vec2 at=floor(cell);
    bool fixedPanel=px.y<40. || px.x>=320.;
    vec2 uv=fixedPanel?px:cell*vec2(10.,20.)+vec2(0.,40.);
    vec3 ink=texture(display,uv/vec2(textureSize(display,0))).rgb;
    bool typed=at.y<cursor.y || (at.y==cursor.y && at.x<cursor.x);
    col=fixedPanel || (cell.x>=0. && cell.y>=cursor.z && typed)?ink:vec3(.027,.082,.071);
    if(!fixedPanel && cursor.w>0. && all(equal(at,cursor.xy)) && abs(fract(cell.y)-.5)<.41)col=vec3(.52,1.,.69);
    if(px.y>37. && px.y<40. && px.x<460.*build.y)col=vec3(.36,1.,.72);
   }
   if(m==8) bright=vec4(.19*col,1.);
   frag=vec4(col,1.);
   return;
 }
 vec3 V=normalize(eye-p),N=normalize(n);
 if(dot(N,V)<0.)N=-N;
 vec3 a=abs(N);
 vec2 uv=a.y>.65?p.xz:a.z>.65?p.xy:p.zy;

 float g=noise(uv*295.);
 vec3 base=c;
 if(m==1){
  vec2 v=uv;
  if(a.y>.65||p.y<3.8&&abs(p.x)>2.72&&a.y<.6||p.z>4.43&&a.y<.6&&((p.y<1.02&&p.y>.19)||abs(p.x)<1.24&&p.y<3.45)) v=v.yx;
  float bend=noise(v*vec2(2.,6.));
  v.y+=.027*bend;
  base*=.69+.34*noise(v*vec2(2.,78.))+.24*noise(v*vec2(7.,286.))+.14*g;
 }else if(m==2)base*=.57+.27*g+.35*noise(uv*38.)+.16*noise(uv*8.);
 else if(m==3||m==6)base*=.82+.34*g;
 vec3 warm=vec3(1.,.58,.27);
 float fires=lamp(vec3(${model.fireX-.13},.68,${hearth}),N,1.6)*2.14+lamp(vec3(${-2.46-shift},1.12,2.67),N,5.)*1.63
   +lamp(vec3(${.915-shift},1.02,-3.65),N,4.5)*2.14+lamp(vec3(${model.lanternX},2.26,3.25),N,6.)*1.6;
 float sun=lamp(vec3(0.,2.41,-3.95),N,.26);
 float lake=lamp(vec3(${2.52+shift},2.31,-2.18),N,.28);
 vec3 light=vec3(.36,.307,.278)+vec3(.23,.214,.179)*day+max(N.y,0.)*.16
    +warm*(fires*flick+sun*(.38+.85*day))+vec3(.7,.76,.78)*lake*(.23+.48*day);
 float wallGap=min(${halfWidth}-abs(p.x),4.5-abs(p.z));
 if(p.z>4. && p.y<.07)wallGap=max(wallGap,1.3-abs(p.x));
 float occ=.69+.31*smoothstep(0.,.47,wallGap);
 if(a.y<.7)occ*=.68+.32*smoothstep(0.,.38,p.y);
 if(p.y<.07){
   occ*=.4+.6*smoothstep(0.,.47,length(max(abs(p.xz-vec2(${-.9-shift},-2.625))-vec2(1.415,1.17),0.)));
   float seat=length(p.xz-vec2(${chairs[0].x},${chairs[0].z}))*.74;
   float smallSeat=length(p.xz-vec2(${chairs[1].x},${chairs[1].z}))*1.48;
   occ*=.43+.57*smoothstep(.21,.63,min(seat,smallSeat));
   occ*=.55+.45*smoothstep(0.,.5,wallGap);
 }
 if(p.y<.353&&p.y>.235)occ*=1.-.87*exp(-sq((p.xz-vec2(${-2.065-shift},-1.99))/vec2(.215,.39)));
 if(m==3&&p.y<.35&&p.y>.24)occ*=1.-.55*exp(-sq((p.xz-tip.xz+vec2(${shift},0.))/.075)-12.*max(0.,tip.y-p.y-.025));
 if(p.z< -4.43)occ*=.43+.57*smoothstep(0.,.21,min(.21,abs(p.y-1.48)));
 if(p.y<.065){
   occ*=.51+.49*smoothstep(0.,.33,length(max(abs(p.xz-vec2(${1.14-shift},-3.564))-vec2(.398,.3),0.)));
   occ*=.51+.49*smoothstep(0.,.43,length(max(abs(p.xz-vec2(${2.49+shift},-2.32))-vec2(.4,1.49),0.)));
 }
 if(p.y>.71&&p.y<.732)occ*=1.-.63*exp(-sq((p.xz-vec2(${.915-shift},-3.65))/.17));
 vec3 col=base*light*occ;
 if(m==14||m==16){
   vec3 finish=base;
   if(m==16&&a.x>.9){
     vec2 q=vec2(fract((p.z-2.34)/.174+.5)-.5,(p.y-1.712)/.174);
     float r=length(q),theta=atan(q.y,q.x);
     if(max(abs(q.x),abs(q.y))>.418) finish=vec3(.29,.42,.4);
     if(r<.27+.095*cos(4.*theta))finish=vec3(.23,.4,.39);
     if(r<.18+.072*cos(4.*theta))finish=base;
     if(r<.104||length(abs(q)-.32)<.05)finish=vec3(.74,.34,.16);
   }
   float speckle=.923+.092*g+.052*noise(uv*25.);
   col=finish*speckle*(vec3(.46,.413,.39)+.287*day+max(N.y,0.)*.156
       +min(fires,.95)*flick*vec3(.238,.183,.098)+vec3(.055,.07,.075)*lake)*mix(occ,1.,.46);
 }
 if(m==15){
   float sheen=pow(max(0.,dot(reflect(-V,N),normalize(vec3(.68,.63,-.36)))),12.);
   float grainTint=.88+.132*g+.10*noise(uv*47.)+.051*noise(uv*6.);
   col=base*grainTint*(.34+.64*light)*occ+vec3(1.,.81,.62)*(.138*sheen+.082*pow(1.-abs(dot(N,V)),3.));
 }
 if(m==17){
   float sheen=pow(max(0.,dot(reflect(-V,N),normalize(vec3(.8,.54,-.25)))),6.);
   col=c*(.48+.216*day+.13*N.y+.153*sheen+.041*g)+.103*light;
 }
 if(m==4||m==5) col+=warm*pow(max(0.,dot(reflect(-V,N),normalize(vec3(.35,.8,-.4)))),14.)*.58;
 if(m==6){
   float edge=pow(1.-abs(dot(N,V)),4.);
   col=base*(.57+.36*light+.28*N.y)+vec3(.045,.038,.033)*edge;
 }
 if(m==3&&p.y<.34&&p.z< -1.35&&p.z> -3.03&&p.x<-.87){
   float line=sin(273.*p.x+3.*sin(p.z*3.))*sin(300.*p.z);
   col*=1.+line*.084;
 }
 if(m==13){
   vec2 st=clamp((p.zx-vec2(1.09225,${-2.43375-shift}))/.24,.001,.999);
   col*=texture(stitch,st).rgb*(.8+.19*g);
 }
 // The island's 4 by 6 Matrix masks, projected on the material itself.
 // A train runs down upright faces and across horizontal ones.
 if(part!=0 && part==int(build.x)){
   const int masks[8]=int[8](630678,497559,988959,495513,1009263,288049,456438,616809);
   vec2 grid=uv*vec2(1./.12,-1./.13);
   float stream=floor(grid.x),seed=fract(stream*.618034);
   grid.y-=seed*13.+build.y*(33.+seed*21.);
   int row=int(floor(grid.y));
   float trail=smoothstep(3.,12.,mod(float(row),13.));
   vec2 dotGrid=fract(grid)*6.;
   ivec2 pixel=ivec2(dotGrid);
   int glyph=(abs(int(stream)*73+row*151)+int(build.y*40.))&7;
   float bit=float((masks[glyph]>>(pixel.y*4+max(0,pixel.x-1)))&1);
   vec2 edge=abs(fract(dotGrid)-.5);
   float mark=pixel.x>0 && pixel.x<5?bit*(1.-smoothstep(.34,.49,max(edge.x,edge.y))):0.;
   float rim=pow(1.-clamp(dot(N,V),0.,1.),2.);
   vec3 mint=vec3(.18,1.,.61);
   vec3 lit=col*vec3(.83,.96,.9)+mint*(.07+.24*rim+.055*trail);
   lit+=mix(mint,vec3(.8,1.,.92),trail*trail)*mark*trail*.78;
   float fade=build.y<0.?1.:smoothstep(0.,.04,min(build.y,1.-build.y));
   if(part==${door.area}){
     if(mark*trail*fade<.14)discard;
     col=mix(mint*.5,vec3(.78,1.,.84),mark*trail*fade);
   }else col=mix(col,lit,fade);
 }
 frag=vec4(col,1.);
}`;
const prog=gl.createProgram();
function shader(type,src){
 const s=gl.createShader(type);
 gl.shaderSource(s,src);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(s);gl.deleteShader(s);gl.deleteProgram(prog);throw Error(message);}
 gl.attachShader(prog,s); gl.deleteShader(s);
}
shader(gl.VERTEX_SHADER,vs);shader(gl.FRAGMENT_SHADER,fs);gl.linkProgram(prog);
if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){const message=gl.getProgramInfoLog(prog);gl.deleteProgram(prog);throw Error(message);}
gl.useProgram(prog);
const uniform=name=>gl.getUniformLocation(prog,name);
const program={u:{uViewProj:uniform("uViewProj"),uEye:uniform("uEye")}};
gl.uniformMatrix4fv(uniform("room"),false,modelToWorld);
const cam=uniform("eye"),clock=uniform("time"),day=uniform("day"),flick=uniform("flick");
// Keep the furniture ahead of the walls for early depth rejection. Adjacent
// visible sections share a draw, even when several are in the camera frustum.
const ranges=new Uint32Array(2*sections.length);
let rangeCount=0;
function bake(){
 let vertices=0,indices=0,longest=0;
 for(const {g} of parts){
   if(g.smooth){vertices+=g.verts.length/3;longest=Math.max(longest,g.verts.length);}
   for(const f of g.faces){
     if(!g.smooth)vertices+=f.i.length;
     indices+=(f.i.length-2)*3;
   }
 }
 // Float positions, RGB and material, signed unit normal and section ID.
 const data=new ArrayBuffer(20*vertices),pos=new Float32Array(data),rgba=new Uint8Array(data);
 const normal=new Int8Array(data),index=new Uint32Array(indices),scratch=new Float32Array(longest);
 let id=0,offset=0,area=0;
 function vertex(v,j,c,m,x,y,z){
   const k=id*5,b=id*20+12,n=b+4,scale=127/(Math.sqrt(x*x+y*y+z*z)||1);
   pos[k]=v[j];pos[k+1]=v[j+1];pos[k+2]=v[j+2];
   rgba[b]=c[0];rgba[b+1]=c[1];rgba[b+2]=c[2];rgba[b+3]=m;
   rgba[b+7]=area;
   normal[n]=Math.round(x*scale);normal[n+1]=Math.round(y*scale);normal[n+2]=Math.round(z*scale);
   id++;
 }
 let end=parts.length;
 for(let s=sections.length-1;s>=0;s--){
   const group=sections[s];
   area=group.area;
   group.first=offset;
   let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
   for(let r=group.start;r<end;r++){
     const {g,m}=parts[r],v=g.verts,base=id;
     // Animated local parts are inside the padded bounds of the cat's body.
     if(m<18)for(let j=0;j<v.length;j+=3){
       x0=Math.min(x0,v[j]);x1=Math.max(x1,v[j]);
       y0=Math.min(y0,v[j+1]);y1=Math.max(y1,v[j+1]);
       z0=Math.min(z0,v[j+2]);z1=Math.max(z1,v[j+2]);
     }
     const norm=g.smooth?scratch.fill(0,0,v.length):null;
     for(const f of g.faces){
       const ids=f.i,a=ids[0]*3,b=ids[1]*3,d=ids[2]*3;
       const x=v[b]-v[a],y=v[b+1]-v[a+1],z=v[b+2]-v[a+2],X=v[d]-v[a],Y=v[d+1]-v[a+1],Z=v[d+2]-v[a+2];
       const nx=y*Z-z*Y,ny=z*X-x*Z,nz=x*Y-y*X,first=id;
       for(let i=0;i<ids.length;i++){
         const j=ids[i]*3;
         if(norm){norm[j]+=nx;norm[j+1]+=ny;norm[j+2]+=nz;}
         else vertex(v,j,f.color,m===6&&f.emissive>.8?7:m,nx,ny,nz);
         if(i>=2){
           index[offset++]=norm?base+ids[0]:first;
           index[offset++]=norm?base+ids[i-1]:first+i-1;
           index[offset++]=norm?base+ids[i]:first+i;
         }
       }
     }
     // Smooth surfaces have one material and colour across their shared grid.
     if(norm)for(let j=0;j<v.length;j+=3)vertex(v,j,g.faces[0].color,m,norm[j],norm[j+1],norm[j+2]);
   }
   group.x=(x0+x1)*.5+group.dx;group.y=(y0+y1)*.5;group.z=(z0+z1)*.5;
   group.w=(x1-x0)*.5+group.pad;group.h=(y1-y0)*.5+group.pad;group.d=(z1-z0)*.5+group.pad;
   group.end=offset;end=group.start;
 }
 parts.length=0;
 const verts=buffer(),elements=buffer();
 function bindMesh(){
   gl.bindBuffer(gl.ARRAY_BUFFER,verts);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);
   for(let i=0;i<4;i++)gl.enableVertexAttribArray(i);
   gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);
   gl.vertexAttribPointer(1,3,gl.UNSIGNED_BYTE,true,20,12);
   gl.vertexAttribPointer(2,1,gl.UNSIGNED_BYTE,false,20,15);
   gl.vertexAttribPointer(3,3,gl.BYTE,true,20,16);
   gl.enableVertexAttribArray(6);
   gl.vertexAttribPointer(6,1,gl.UNSIGNED_BYTE,false,20,19);
 }
 bindMesh();
 gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW);
 for(const wall of masonry){
   wall.vao=gl.createVertexArray();
   gl.bindVertexArray(wall.vao);bindMesh();
   const stream=new Float32Array(wall.instances);
   wall.count=stream.length/7;wall.instances=null;
   gl.bindBuffer(gl.ARRAY_BUFFER,buffer());
   gl.bufferData(gl.ARRAY_BUFFER,stream,gl.STATIC_DRAW);
   for(let i=4;i<=5;i++){
     gl.enableVertexAttribArray(i);
     gl.vertexAttribPointer(i,i===4?4:3,gl.FLOAT,false,28,i===4?0:16);
     gl.vertexAttribDivisor(i,1);
   }
 }
 gl.bindVertexArray(null);
}
function visible(g,m){
 for(let i=0;i<3;i++)for(let s=-1;s<=1;s+=2){
   const x=m[3]+s*m[i],y=m[7]+s*m[i+4],z=m[11]+s*m[i+8];
   if(x*g.x+y*g.y+z*g.z+m[15]+s*m[i+12]+Math.abs(x)*g.w+Math.abs(y)*g.h+Math.abs(z)*g.d<0)return false;
 }
 return true;
}
function collectRanges(matrix,eye,terminal,slide){
 let showDesk=false;
 rangeCount=0;
 for(let w=0;w<masonry.length;w++)masonry[w].visible=visible(masonry[w],matrix);
 for(let i=sections.length-1;i>=2;i--){
   const g=sections[i];
   if(g===door && (terminal?.area!==door.area || -slide>g.w+model.jamb))continue;
   if(!visible(g,matrix))continue;
   if(g.shelf && eye.x< -2.06-shift && eye.y>1.86 && eye.z>0 && eye.z<3.7)continue;
   if(g.name==="Desk")showDesk=true;
   if(rangeCount&&ranges[rangeCount-1]===g.first)rangeCount--;
   else ranges[rangeCount++]=g.first;
   ranges[rangeCount++]=g.end;
 }
 return showDesk;
}
const buffers=[],textures=[],vao=gl.createVertexArray();
function buffer(){const b=gl.createBuffer();buffers.push(b);return b;}
function bindTexture(i){
  const t=textures[i]=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);
}
gl.bindVertexArray(vao);
bake();
function texture(name,i,source){
 const target=gl.TEXTURE_2D;
 bindTexture(i);
 gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
 gl.generateMipmap(target);gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.uniform1i(uniform(name),i);
}
// LifeHash rows run along x on the cloth-bound journal.
bindTexture(4);
gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,32,32,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array(patch.colors));
gl.generateMipmap(gl.TEXTURE_2D);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST_MIPMAP_LINEAR);
gl.uniform1i(uniform("stitch"),4);
// Both material noise and stars sample only red.
{
 const r=BL.math.mulberry32(23),data=new Uint8Array(256*256);
 for(let i=0;i<data.length;i++)data[i]=Math.round(r()*255);
 bindTexture(1);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,data);
 gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.uniform1i(uniform("grain"),1);
}
texture("note",2,patio);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
// Approaching the door loads the room, but only crossing it prepares code.
const cursor=uniform("cursor"),build=uniform("build");
let desktop=null,displayRevision=0;
function enter(){
 if(!desktop)desktop=BL.hq21Terminal(reduced,modelToWorld,sections,shift);
 desktop.resume();
 return desktop;
}
texture("art",0,image);
const joints=uniform("joints[0]"),tip=uniform("tip"),pose=new Float32Array(16*tail.joints.length);
const faceMotion=uniform("faceMotion"),randomFace=BL.math.mulberry32(2117);
let blinkAt=1.03,blinkLength=.49,earAt=2.92,side=1,angle=.39,faceStill=true;
function animateFace(now){
 const b=(now-blinkAt)/blinkLength,t=now-earAt;
 if(b>=1){blinkAt=now+2.8+randomFace()*5.2;blinkLength=.34+randomFace()*.36;}
 if(t>=.54){earAt=now+3.4+randomFace()*6;side=randomFace()<.5?-1:1;angle=.28+.19*randomFace();}
 const still=reduced.matches||((b<0||b>=1)&&(t<0||t>=.54));
 if(still&&faceStill)return;
 faceStill=still;
 // Close quickly, pause, then slowly open. Each ear springs back independently.
 const k=still?0:clamp(Math.min(b/.31,(1-b)/.51),0,1);
 let twitch=0;
 if(!still&&t>=0&&t<.54){
   if(t<.12)twitch=angle*(.5-.5*Math.cos(Math.PI*t/.12));
   else twitch=angle*Math.cos(15*(t-.12))*Math.exp(-8*(t-.12))*(1-(t-.12)/.42);
 }
 gl.uniform3f(faceMotion,k*k*(3-2*k),side<0?twitch:0,side>0?twitch:0);
}
const tailRandom=BL.math.mulberry32(217);
let flickAt=1.6,strength=1,resting=false;
function animateTail(now){
 const t=now-flickAt,still=reduced.matches||t<0||t>=1.04;
 if(t>=1.04){
   flickAt=now+4.5+tailRandom()*5;
   strength=.77+.33*tailRandom();
 }
 if(still&&resting)return;
 resting=still;
 const hit=t-.64,press=!still&&hit>=0&&hit<.08?Math.sin(Math.PI*hit/.08):0;
 let x=tail.root[0],y=tail.root[1],z=tail.root[2];
 for(let i=0;i<tail.joints.length;i++){
   const link=tail.joints[i],s=clamp((link.t-.22)/.78,0,1);
   let bend=0;
   if(!still&&s>0){
     // A travelling lift, a fast downswing and a much smaller bounce on contact.
     const phase=t-.19*s;
     if(hit>=0){
       const bounce=clamp((hit-.08)/.32,0,1);
       bend=.108*Math.sin(Math.PI*bounce)*(1-bounce)-.036*press;
     }else if(phase>0){
       const rise=clamp(phase/.275,0,1);
       const fall=clamp((phase-.275)/(.365-.19*s),0,1);
       bend=.97*rise*rise*(3-2*rise)*(1-fall*fall);
     }
     bend*=strength*s*(2-s);
   }
   // Preserve link lengths and rotate normals with each link. No mesh rebuilds.
   const yaw=link.yaw+.32*bend,pitch=link.pitch+bend;
   const a=Math.sin(yaw),b=Math.cos(yaw),c=Math.cos(pitch),d=Math.sin(pitch);
   const dx=a*c*link.len,dy=d*link.len,dz=b*c*link.len,k=16*i;
   pose[k]=b;pose[k+2]=-a;
   pose[k+4]=-a*d;pose[k+5]=c;pose[k+6]=-b*d;
   pose[k+8]=a*c;pose[k+9]=d;pose[k+10]=b*c;
   pose[k+12]=x+dx*.5;pose[k+13]=y+dy*.5;pose[k+14]=z+dz*.5;pose[k+15]=1;
   x+=dx;y+=dy;z+=dz;
 }
 gl.uniformMatrix4fv(joints,false,pose);
 gl.uniform4f(tip,x,y,z,press*strength);
}

function render(roomMatrix,eye,brightness,eyeViewProj,worldEye,terminal,slide){
 gl.useProgram(prog);
 gl.bindVertexArray(vao);
 // Skip unseen pages. Through an open door show the last paused frame.
 const display=collectRanges(roomMatrix,eye,terminal,slide)&&desktop;
 if(display && !textures[3]){
   texture("display",3,display.atlas);
   displayRevision=display.revision;
 }
 for(let i=4;i>=0;i--){
   if(!textures[i])continue;
   gl.activeTexture(gl.TEXTURE0+i);
   gl.bindTexture(gl.TEXTURE_2D,textures[i]);
   if(i===3 && display && displayRevision!==display.revision){
     gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,display.atlas);
     gl.generateMipmap(gl.TEXTURE_2D);
     displayRevision=display.revision;
   }
 }
 applyView(program,eyeViewProj,worldEye);
 gl.uniform3f(cam,eye.x,eye.y,eye.z);
 const ms=performance.now();
 const now=ms*.001,time=reduced.matches?0:now;
 if(display)gl.uniform4fv(cursor,display.cursor);
 gl.uniform3f(build,terminal?terminal.area:0,terminal&&!reduced.matches?terminal.progress:-1,slide);
 gl.uniform1f(day,brightness);gl.uniform1f(clock,time);
 gl.uniform1f(flick,1+.043*Math.sin(time*3.7)+.028*Math.cos(time*7.03));
 animateFace(now);animateTail(now);
 for(let i=0;i<rangeCount;i+=2)gl.drawElements(gl.TRIANGLES,ranges[i+1]-ranges[i],gl.UNSIGNED_INT,4*ranges[i]);
 const panel=sections[0],mortar=sections[1];
 for(let i=0;i<masonry.length;i++){
   const wall=masonry[i];
   if(!wall.visible)continue;
   gl.bindVertexArray(wall.vao);
   gl.drawElementsInstanced(gl.TRIANGLES,panel.end-panel.first,gl.UNSIGNED_INT,4*panel.first,wall.count);
 }
 gl.bindVertexArray(vao);
 gl.drawElements(gl.TRIANGLES,mortar.end-mortar.first,gl.UNSIGNED_INT,4*mortar.first);
 gl.bindVertexArray(null);
}
return {render,enter,dispose(){
  for(const wall of masonry)gl.deleteVertexArray(wall.vao);
  gl.deleteVertexArray(vao);
  for(const b of buffers)gl.deleteBuffer(b);
  for(const t of textures)if(t)gl.deleteTexture(t);
  gl.deleteProgram(prog);
}};
};
