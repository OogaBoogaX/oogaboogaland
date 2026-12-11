// Concert stage and compass for the High Rollers ice.
(() => {
 "use strict";
 const BL=window.BL;
 const build=(deck,z,posts,lite)=>{
 const M=BL.models,sc=BL.scene,pi=Math.PI,TAU=2*pi;
 const brass="#d49b48",ink="#20232b",gold="#ffda87",wood="#572823",green="#103d36",red="#79233b",opal="#ffdf9a";
 function put(parent,g,x=0,y=0,z=0,yaw=0){
  const n=sc.createNode({geometry:g,position:{x,y,z}});n.rotation.y=yaw;sc.addChild(parent,n);return n;
 }
 const box=(x,y,z,w,h,d,c,e=.28)=>M.box({w,h,d,color:c,offset:{x,y,z},emissive:e});
 const lat=(x,y,z,profile,color,emissive=.3,segments=12)=>M.moved(M.lathe({profile,color,emissive,segments}),x,y,z);
 const beam=(a,b,w,c,e=.35)=>M.beam(...a,...b,w,c,e);
 const rot=(g,a,x,y,z)=>M.moved(M.turnedZ(g,a),x,y,z);
 function oval(x,y,z,w,h,d,c,e=.3){const g=lat(0,0,0,[[0,-h/2],[w*.42,-h/2],[w/2,-h*.32],[w/2,h*.32],[w*.42,h/2],[0,h/2]],c,e,32);for(let i=2;i<g.verts.length;i+=3)g.verts[i]*=d/w;return M.moved(g,x,y,z)}
 function lantern(){
  const patina="#184241",bronze="#633921",honey="#eeaf4a",v=[];
  const course=(profile,c,e=.49)=>v.push(lat(0,0,0,profile,c,e,8));
  course([[0,0],[.249,0],[.246,.046],[.194,.089],[.145,.11],[.104,.172],[.125,.213],[.229,.289],[.251,.33],[0,.33]],bronze);
  course([[.202,.36],[.217,.42],[.246,.808],[.237,.894]],"#ffce77",1.08);
  course([[.218,.426],[.228,.49],[.243,.757],[.247,.822]],"#ffe6af",1.26);
  course([[0,.865],[.28,.882],[.309,.931],[.299,.976],[.245,.999],[.206,1.061],[.132,1.13],[.048,1.151],[0,1.151]],patina,.44);
  for(const [y,r,d] of [[.047,.237,.025],[.122,.149,.028],[.201,.143,.026],[.296,.255,.029],[.34,.267,.044],[.394,.226,.016],[.834,.263,.017],[.872,.284,.048],[.947,.313,.022],[1.132,.119,.028],[1.185,.07,.028]])
    course([[r*.70,y],[r,y],[r,y+d*.58],[r*.91,y+d],[0,y+d]],y===.34||y===.872?honey:brass,.62);
  for(let j=0;j<8;j++){
    const a=(j+.5)*pi/4;
    const at=(r,y,a0=a)=>[r*Math.sin(a0),y,r*Math.cos(a0)];
    v.push(beam(at(.218,.363),at(.26,.88),.027,bronze,.53),
      beam(at(.222,.375),at(.25,.489,a+pi/8),.015,brass,.52),
      beam(at(.222,.375),at(.25,.489,a-pi/8),.015,brass,.52),
      beam(at(.266,.861),at(.258,.749,a+pi/8),.017,brass),
      beam(at(.266,.861),at(.258,.749,a-pi/8),.017,brass),
      beam(at(.293,.955),at(.147,1.123),.022,honey,.68),
      beam(at(.147,1.123),at(.063,1.148),.021,honey,.65));
  }
  course([[0,1.145],[.05,1.155],[.045,1.198],[.074,1.25],[.04,1.283],[0,1.361]],honey,.64);
  return M.merge(...v)
 }
 const lamp=lantern();
 const railTop=BL.pokerTreasuryLayout.rail.top;
 const pierTrim=[box(0,1.125,0,.581,.084,.581,"#704120",.55),box(0,1.174,0,.53,.025,.53,gold,.73),
   box(0,.922,0,.54,.057,.54,brass,.5),box(0,.223,0,.535,.046,.535,brass,.49)];
 for(const s of [-1,1]){
   pierTrim.push(rot(box(0,0,0,.19,.19,.026,brass,.57),pi/4,0,.555,s*.214),
     box(s*.216,.555,0,.033,.328,.062,brass,.54));
   for(const t of [-1,1])pierTrim.push(box(.182*s,.554,.182*t,.036,.672,.036,brass,.51));
 }
 const standard=M.merge(...pierTrim,M.moved(lantern(),0,railTop+.073,0));
 for(const [x,pz] of posts)put(deck,standard,x,0,pz);
 // Engraving sits in the slab. Thin glacial edges catch the moon along the incisions.
 const rose=M.geometry(),pt=(a,r,h=.003)=>[Math.sin(a)*r,h,-Math.cos(a)*r];
 const cut=(pts,c,e)=>{
   const f=pts.map(p=>M.pushVert(rose,...p));M.face(rose,f,BL.math.hexToRgb(c),{emissive:e});
   M.face(rose,f.slice().reverse(),BL.math.hexToRgb(c),{emissive:e});
 };
 const stroke=(a,b,w,c,e)=>{
   const x=b[0]-a[0],z=b[2]-a[2],d=Math.hypot(x,z),i=z*w/d,j=-x*w/d;
   cut([[a[0]-i,a[1],a[2]-j],[b[0]-i,b[1],b[2]-j],[b[0]+i,b[1],b[2]+j],[a[0]+i,a[1],a[2]+j]],c,e);
 };
 for(let k=0;k<128;k++){
   const a=k*TAU/128;
   if(k%32===0||k%32===1||k%32===31)continue;
   stroke(pt(a,k%4===0?5.048:5.185),pt(a,5.309),k%4===0?.018:.011,k%4===0?"#ecffff":"#8bdaef",.91);
 }
 const glyphs=[[[0,4],[0,0],[3,4],[3,0]],[[3,0],[0,0],[0,2],[2.5,2],null,[0,2],[0,4],[3,4]],[[3,0],[0,0],[0,2],[3,2],[3,4],[0,4]],[[0,0],[.25,4],[1.5,2],[2.75,4],[3,0]]];
 for(let k=0;k<4;k++){
   const a=k*pi/2;
   let prev=null;
   for(const p of glyphs[k]){
     if(!p){prev=null;continue;}
     const p0=pt(a+(p[0]-1.5)*.016,5.329-p[1]*.073,.004);
     if(prev)stroke(prev,p0,.023,"#c0faff",1.08);prev=p0;
   }
 }
 put(deck,rose,0,0,z);
 // A scalloped walnut apron with brass edging, fluted pilasters and pleated velvet.
 const stageZ=BL.pokerTreasuryLayout.outline.stageZ,band=put(deck,null,0,0,stageZ),v=[];
 for(const [w,d,y,h,c] of [[12.3,5.42,.09,.16,wood],[12.25,5.36,.18,.055,brass],[11.97,5.18,.26,.14,"#371f24"],[11.94,5.14,.34,.045,gold],[11.85,5.04,.38,.043,red],[11.41,4.67,.408,.016,brass],[11.29,4.57,.425,.02,"#651934"]])v.push(oval(0,y,0,w,h,d,c,.46));
 for(let k=0;k<46;k++){let a=TAU*k/46;v.push(oval(5.97*Math.sin(a),.263,2.585*Math.cos(a),.047,.057,.047,opal,1.1))}
 for(const side of [-1,1]){
  const x=side*4.96;
  for(let j=0;j<10;j++){let dx=side*(3.26+j*.183);v.push(lat(dx,.35,-1.25+(Math.cos(j*.64)*.17),[[.16,0],[.102,1.3],[.152,3.55],[0,3.55]],j%2?"#81213b":"#ae3650",.41,8))}
  for(let x0 of [side*3.12,x+side*.1])v.push(lat(x0,0,-1.23,[[.22,.18],[.22,.55],[.135,.66],[.1,3.67],[.195,3.73],[.2,3.95],[.1,4.12],[0,4.25]],brass,.61,10));
  v.push(beam([side*3.05,3.92,-1.23],[side*5.15,3.92,-1.23],.115,gold,.6));
  for(let j=0;j<11;j++){let x0=side*(3.15+j*.19);v.push(beam([x0,3.85,-.99],[x0,3.66-.23*Math.sin(pi*j/10),-.99],.166,"#67192e"),box(x0,3.65-.23*Math.sin(pi*j/10),-.99,.204,.05,.19,brass))}
  for(let j=0;j<2;j++){let x0=side*(4.48+j*.77);v.push(lat(x0,0,.69-j*.75,[[0,.16],[.29,.18],[.27,.34],[.138,.52],[.095,1.42+j*.58],[.24,1.56+j*.58],[0,1.56+j*.58]],brass,.58));put(band,lamp,x0,1.55+j*.58,.69-j*.75)}
 }
 for(const side of [-1,1]){
   for(let j=0;j<=10;j++){
     const t=j/10,x=side*(3.14+t*1.95),y=3.585-.255*Math.sin(pi*t);
     v.push(beam([x,y,-.868],[x,y-(j%2?.058:.111),-.868],.018,gold,.62));
     if(j%2===0)v.push(oval(x,y-.105,-.867,.044,.067,.045,gold,.57));
   }
   for(let j=0;j<=8;j++){
     const t=j/8,x=side*(3.19+t*1.82),y=3.21-.446*Math.sin(pi*t);
     if(j!==0)v.push(beam([x,y,-.94],[side*(3.19+(t-.125)*1.82),3.21-.446*Math.sin(pi*(t-.125)),-.94],.031,brass,.7));
   }
 }
 for(let k=-12;k<=12;k++){let x=k*.247,h=3.23+1.16*Math.cos(k*pi/25);
 v.push(box(x,(h+.37)/2,-1.58,.255,h-.37,.24,green,.4),box(x,h,-1.58,.264,.105,.33,brass,.63),box(x,h-.15,-1.435,.25,.036,.06,gold,.7));
 if(k%2===0)v.push(beam([0,1.12,-1.427],[x,h-.18,-1.427],.029,brass,.63))}
 // Lyre crest, with a flared brass yoke and seven strings.
 for(const side of [-1,1]){
   const arch=[[0,2.83],[.30,2.89],[.44,3.12],[.40,3.4],[.29,3.61],[.35,3.78],[.46,3.82]];
   for(let i=1;i<arch.length;i++){
     let [x,y]=arch[i-1],[u,w]=arch[i];
     v.push(beam([x*side,y,-1.18],[u*side,w,-1.18],.075,gold,.72));
   }
 }
 v.push(box(0,3.60,-1.187,.66,.057,.07,brass,.66),box(0,2.79,-1.19,.53,.076,.124,gold,.69));
 for(let k=-3;k<=3;k++)v.push(box(k*.076,3.25,-1.19,.016,.697,.015,gold,.72));
 put(band,M.merge(...v));
 // The two wings of the music bay share a carpet, a brass rim and a low
 // silhouette. Leave the centre aisle open from the bear to the footlights.
 const {wings}=BL.pokerTreasuryLayout.outline,visitors=[];
 const floor=BL.pokerTreasuryLayout.bounds.deck;
 const [bar,booth]=wings;
 // Aim every sitter at the nearer table on their own row. The avatar,
 // camera and visible cushions use the same direction.
 const rowZ=z-BL.pokerTreasuryLayout.deck.rowGap/2;
 const seatYaw=(x,dz)=>Math.atan2(-x,rowZ-stageZ-dz);
 const counter=put(deck,null,bar.x,0,bar.z),salon=put(deck,null,booth.x,0,booth.z);
 const plush="#a03950",lacquer="#371f28",jade="#175447",cream="#ffebc2";
 const rug=M.merge(oval(0,.018,0,6.28,.028,4.96,brass),oval(0,.041,0,6.14,.025,4.82,red),
   oval(0,.058,0,5.81,.015,4.5,"#bd7845"),oval(0,.069,0,5.73,.014,4.43,"#552037"));
 put(counter,rug);put(salon,rug);
 const goblet=(x,y,z)=>lat(x,y,z,[[0,0],[.106,0],[.085,.024],[.019,.032],[.016,.16],[.14,.24],[.155,.31],[.125,.32],[.11,.29],[0,.29]],cream,.64,10);
 const bottle=(x,y,z,c,h)=>{
   const g=lat(x,y,z,[[0,0],[.108,0],[.112,.08],[.106,h*.61],[.047,h*.75],[.041,h*.98],[0,h]],c,.56,8);
   return M.merge(g,lat(x,y,z,[[.113,.1],[.113,.237]],"#eecb92",.56,8),lat(x,y,z,[[.055,h-.09],[.054,h],[0,h]],brass,.63,8));
 };
 const parts=[box(0,1.51,-1.56,4.77,2.94,.26,wood),box(0,1.67,-1.4,4.52,2.49,.12,green)];
 for(const h of [.89,1.64,2.39,2.98]){
   parts.push(box(0,h,-1.32,4.88,.112,.61,wood),box(0,h,-1,4.92,.043,.035,brass,.66),
     box(0,h-.064,-1.19,4.62,.025,.07,opal,.94));
 }
 for(let i=-2;i<=2;i++)parts.push(box(i*1.15,1.68,-1.28,.075,2.61,.19,brass));
 for(let row=0;row<2;row++)for(let j=0;j<12;j++){
   const i=j+row*3,c=[jade,"#913d44","#28778a","#cf7834","#33856f"][i%5];
   parts.push(bottle((j-5.5)*.38,.95+.75*row,-1.155,c,.43+.065*(i%3)));
 }
 for(const side of [-1,1]){
   parts.push(box(side*2.41,1.54,-1.34,.2,3.01,.45,green),box(side*2.41,2.92,-1.34,.27,.1,.51,gold,.54));
   put(counter,lamp,side*2.41,2.98,-1.34);
   for(let i=0;i<3;i++)parts.push(goblet(side*(1.37+i*.33),2.46,-1.15));
 }
 // A raised brass-framed nameplate clears the working bartender.
 parts.push(box(0,3.41,-1.25,2.87,.72,.2,brass),box(0,3.41,-1.13,2.73,.58,.08,green),
   box(-1.02,3.06,-1.25,.14,.23,.18,brass),box(1.02,3.06,-1.25,.14,.23,.18,brass));
 put(counter,BL.pokerIce.line("MINUET",.055,gold,lite).geometry,0,3.41,-1.07);
 // Short chords form a continuous bowed walnut counter. Pair each fluted
 // front panel with the foot rail at the same angle.
 const front=x=>.59-.085*x*x;
 for(let i=-7;i<=7;i++){
   const x=i*.35,z=front(x),yaw=Math.atan(.17*x),width=.35/Math.cos(yaw);
   const part=(y,d,w,h,depth,c,e)=>parts.push(M.moved(M.turnedY(box(0,0,d,w,h,depth,c,e),yaw),x,y,z));
   part(.66,0,width+.025,1.17,.66,jade);
   part(.66,.343,.036,1.08,.064,brass);
   part(.19,0,width+.064,.14,.81,wood);
   part(1.17,0,width+.064,.092,.88,brass,.63);
   part(1.27,0,width+.064,.136,.96,lacquer);
   part(1.337,0,width+.064,.026,.97,"#c98555",.44);
   part(.31,.53,width+.056,.054,.054,gold,.53);
 }
 for(const x of [-2.05,-1.65,1.35])parts.push(goblet(x,1.354,front(x)));
 for(const x of [-1.51,1.93])parts.push(bottle(x,1.354,front(x),jade,.58));
 put(counter,M.merge(...parts));
 // Raise the complete work station to the Minuet counter. Bottle lips,
 // liquid surfaces and the bartender's hands stay in one local frame.
 const work=put(counter,null,0,1.35-1.034,0),lip=.75;
 const keeper=BL.pokerTerrace.bartender(work,put,0,lip);
 for(let i=0;i<2;i++){
   const glass=BL.pokerTerrace.makeCocktail(i,{x:i?.12:-.30,y:1.034,z:lip});
   keeper.glasses.push(glass);sc.addChild(work,glass);
 }
 const server=BL.agent.create({groundAt:()=>0,x:0,z:0,managed:true,form:"ape",scale:1});
 const waiter={agent:server,parts:server.parts,type:"waiter"};
 BL.pokerCrowd.dressStaff(waiter);
 for(const glass of waiter.drinks)glass.visible=true;
 sc.addChild(counter,server.root);
 const stool=M.merge(lat(0,0,0,[[0,.07],[.42,.07],[.405,.14],[.14,.22],[.096,.58],[.33,.67],[0,.67]],brass,.48),
   lat(0,0,0,[[.23,.28],[.25,.305],[.25,.34],[.23,.36]],gold,.53),
   oval(0,.685,0,.85,.1,.85,wood),oval(0,.74,0,.88,.07,.88,gold,.54),oval(0,.815,0,.86,.14,.86,plush,.44));
 for(const x of [-1.96,-.66,.66,1.96]){
   const z=front(x)+1.17,node=put(counter,stool,x,0,z);
   visitors.push({node,label:"Minuet bar",x:bar.x+x,z:bar.z+z,floor,top:.885,yaw:seatYaw(x,z)});
 }
 // A woven lozenge border follows the oval rug. Each repeat has four
 // shaded leaves, drawn into one shallow mesh above the pile.
 const border=M.geometry(),weave=["#875056","#ad8362","#67424b","#8f6758"].map(BL.math.hexToRgb);
 const thread=(angle,radius)=>M.pushVert(border,2.86*radius*Math.cos(angle),.079,2.24*radius*Math.sin(angle));
 for(let i=0;i<48;i++){
   const a=i*TAU/48,b=(i+1)*TAU/48,mid=(a+b)/2;
   const ends=[thread(a,.97),thread(mid,.93),thread(b,.97),thread(mid,1)],center=thread(mid,.97);
   for(let j=0;j<4;j++)M.face(border,[ends[j],ends[(j+1)%4],center],weave[(i+j)%4],{emissive:.29});
 }
 put(salon,border);
 // Upholster each selectable cushion separately so its piped edges follow
 // the fitted arc. Use the same mesh for all four seats.
 const padded=(x,y,z,w,h,d,tone,bevel)=>M.bevelBox({w,h,d,color:tone,bevel,emissive:.37,offset:{x,y,z}});
 const cushionParts=[box(0,.32,0,1.33,.49,1.1,wood),box(0,.21,0,1.32,.052,1.12,brass),
   padded(0,.545,0,1.29,.10,1.1,"#a95f58",.04),padded(0,.68,0,1.28,.22,1.12,plush,.07),
   padded(0,1.28,-.53,1.37,1.65,.28,wood,.045),box(0,1.95,-.526,1.33,.26,.29,green),
   box(0,2.095,-.53,1.35,.042,.30,brass),box(0,1.803,-.515,1.31,.042,.32,brass)];
 for(const x of [-.44,0,.44]){
   cushionParts.push(padded(x,1.28,-.34,.432,.99,.205,x===0?"#8c3148":"#812a42",.075));
   for(const y of [1.06,1.48])cushionParts.push(box(x,y,-.232,.041,.04,.017,"#c88762",.4));
 }
 for(const side of [-1,1]){
   cushionParts.push(box(side*.656,1.27,-.373,.025,1.04,.044,brass));
   for(let k=1;k<=3;k++)cushionParts.push(beam([0,1.836,-.369],[side*(.135*k),2.041-.022*k,-.369],.016,"#c49960",.47));
 }
 const cushion=M.merge(...cushionParts),armrest=M.merge(
   padded(0,.82,.035,.16,.23,1.00,wood,.035),padded(0,.947,.035,.18,.095,1.02,plush,.042));
 for(const x of [-1.98,-.66,.66,1.98]){
   const z=-1.13+.045*x*x,yaw=seatYaw(x,z);
   const node=put(salon,cushion,x,0,z,yaw);
   if(Math.abs(x)>1)put(node,armrest,Math.sign(x)*.61,0,0);
   visitors.push({node,label:"Listening booth",x:booth.x+x,z:booth.z+z,floor,top:.79,yaw});
 }
 const {tableZ,tableW,tableD,lampX,lampZ}=booth;
 const table=[lat(0,.077,0,[[0,0],[.49,0],[.50,.055],[.47,.079],[.27,.12],[.14,.21],
   [.13,.46],[.18,.51],[.24,.54],[.32,.62],[.53,.69]],wood,.38),
   oval(0,.78,0,2*tableW-.04,.14,2*tableD-.04,wood),oval(0,.854,0,2*tableW,.035,2*tableD,brass,.48),
   oval(0,.884,0,2*tableW-.045,.049,2*tableD-.045,green),
   oval(0,.91,0,2*tableW-.17,.012,2*tableD-.17,"#a27d4e",.42),
   oval(0,.918,0,2*tableW-.202,.012,2*tableD-.202,"#204b42",.39)];
 for(let i=0;i<12;i++){
   const a=TAU*i/12,x=Math.cos(a),z=Math.sin(a);
   table.push(beam([.16*x,.265,.16*z],[.16*x,.55,.16*z],.031,brass,.43));
 }
 // A rolled silver rim and a dark inner wall leave the cubes visible
 // around the tilted neck of the bottle.
 const top=.924,bucketZ=-.21;
 const bucket=lat(0,top,bucketZ,[[0,0],[.147,0],[.153,.025],[.137,.044],[.154,.12],[.199,.31],
   [.206,.321],[.206,.34],[.191,.345],[.183,.33],[.173,.277],[0,.261]],"#9caeb0",.32,24);
 bucket.chrome=.32;
 put(salon,bucket,0,0,tableZ);
 table.push(lat(0,top,bucketZ,[[.195,.294],[.201,.30],[.20,.306]],"#d2d8d3",.44,24),
   lat(0,top,bucketZ,[[.153,.106],[.158,.115],[.159,.127]],brass,.47,24));
 for(const side of [-1,1]){
   const handle=M.ring({r:.054,thickness:.012,color:brass,emissive:.43,segments:12});
   table.push(M.moved(M.turnedZ(handle,pi/2),side*.202,top+.245,bucketZ));
 }
 const wine=M.merge(lat(0,0,0,[[0,0],[.078,0],[.08,.21],[.071,.24],[.033,.29],[.03,.43],[0,.43]],jade,.32),
   lat(0,0,0,[[.035,.299],[.033,.393],[.04,.399],[.04,.438],[0,.438]],brass,.49));
 table.push(M.moved(M.turnedZ(wine,-.24),-.048,top+.205,bucketZ));
 for(let i=0;i<7;i++){
   const a=TAU*i/7,d=.117,ice=padded(0,0,0,.082,.068,.085,i%2?"#b7e5e7":"#81b9c6",.012);
   table.push(M.moved(M.turnedY(M.turnedZ(ice,.19*(i%3)),a),d*Math.cos(a),top+.304+.012*(i%2),bucketZ+d*Math.sin(a)));
 }
 // The four recipes share their glass, garnish and liquid with the casino bar.
 const drinks=[[-.69,-.08,2],[-.40,.235,0],[.40,.21,1],[.71,-.085,3]];
 const coasterProfile=[[0,0],[.155,0],[.157,.013],[.15,.018],[0,.018]];
 for(const [x,z,kind] of drinks){
   table.push(lat(x,top,z,coasterProfile,brass,.4,16),
     lat(x,top+.018,z,[[0,0],[.138,0],[.138,.007],[0,.007]],lacquer,.33,16));
   const glass=BL.pokerTerrace.makeCocktail(kind,{x,y:top+.025,z:tableZ+z});
   glass.rotation.y=(kind-1)*.45;
   sc.addChild(salon,glass);
 }
 put(salon,M.merge(...table),0,0,tableZ);
 for(const side of [-1,1]){
   put(salon,lat(side*lampX,0,lampZ,[[0,.04],[.34,.04],[.27,.19],[.095,.29],[.09,1.61],[.29,1.68],[0,1.76]],brass,.5));
   put(salon,lamp,side*lampX,1.76,lampZ);
 }
 // Two regulars sit at the bar and two take the end cushions of the couch.
 // Each yields independently when a local or remote visitor takes that seat.
 const guestAt=(seat,cast)=>BL.pokerCrowd.barGuest(deck,visitors[seat],BL.pokerCrowdModels.LOUNGE[cast].traits);
 const patrons=[guestAt(1,0),guestAt(2,1),guestAt(4,3),guestAt(7,5)];
 const serve=(dt,clock,calm,local,taken)=>{
   const t=calm?0:clock;
   // One measured arc around the stools, with a pause to turn at each end.
   // Position comes from room time so returning to the deck never resets it.
   const phase=t%20,back=phase>=10,u=Math.min(1,(phase%10)/8);
   const a=pi*(back?1-u:u),turn=Math.max(0,(phase%10-8)/2);
   const yaw=a+(back?pi:0)+pi*turn;
   server.poseManaged(dt,-3.76*Math.cos(a),0,.32+3.76*Math.sin(a),yaw,calm || u===1?0:1.48,false,true);
   server.parts.armR.rotation.x=BL.pokerCrowdModels.TRAY_ARM-server.chest.rotation.x;
   const mix=t%24-1.6;
   for(const glass of keeper.glasses){
     glass.visible=calm || mix>=0;glass.position.y=1.034;glass.position.z=lip;
   }
   keeper.animate(calm?0:mix,calm,null,0,false);
   for(let i=0;i<patrons.length;i++){
     const r=patrons[i];
     r.root.visible=r.spot!==local && !taken(r.spot);
     if(!r.root.visible)continue;
     const cycle=(t+5.3*i)%12,k=calm?0:Math.max(0,Math.min(1,cycle/.87,(2.6-cycle)/.87));
     const sip=k*k*(3-2*k);
     r.parts.head.rotation.y=(i?-1:1)*(1-sip)*(.25+.36*Math.sin(t*.73+i*.4));
     BL.pokerCrowd.sipPose(r.parts,sip);
   }
 };
 const musicians=[],players=[],moving=[];
 function instrument(tone){
  const pieces=[],shape=[[0,-.56],[.19,-.535],[.304,-.44],[.338,-.32],[.307,-.19],[.242,-.116],[.186,-.108],[.161,-.022],[.184,.085],[.23,.119],[.251,.236],[.228,.346],[.17,.412],[.068,.438],[0,.442]];
  function belly(scale,depth,col,off){const g=M.geometry(),poly=shape.concat(shape.slice(1,-1).reverse().map(([x,y])=>[-x,y]));const f=poly.map(([x,y])=>M.pushVert(g,x*scale,y*scale,off+depth)),b=poly.map(([x,y])=>M.pushVert(g,x*scale,y*scale,off-depth));let middle=M.pushVert(g,0,0,off+depth+.028);for(let j=0;j<f.length;j++){let n=(j+1)%f.length;for(const idx of [[middle,f[j],f[n]],[f[j],b[j],b[n],f[n]]]){M.face(g,idx,BL.math.hexToRgb(col),{emissive:.54});M.face(g,idx.slice().reverse(),BL.math.hexToRgb(col),{emissive:.54})}}return g}
  pieces.push(belly(1,.085,"#5d2516",0),belly(1.017,.01,"#f0a74d",.082),belly(.978,.009,tone,.099),box(0,.64,.05,.091,.69,.112,wood),box(0,.458,.141,.106,.813,.038,"#261813"),box(0,-.356,.143,.094,.24,.038,ink),box(0,-.124,.157,.21,.047,.082,"#ffdc8b"),oval(0,1.019,.04,.158,.144,.144,"#bf6631"));
  for(let j=0;j<4;j++){let x=(j-1.5)*.018;pieces.push(beam([x,-.424,.17],[x,.946,.171],.005,"#ffe0b5",.9),box((j%2?1:-1)*.08,.84+j*.043,.05,.112,.031,.044,ink))}
  for(const dir of [-1,1]){let a=dir*.14;pieces.push(beam([a*.92,-.195,.151],[a*1.14,.017,.151],.03,"#401b13"),box(a*1.16,.025,.151,.046,.046,.028,ink),box(a*.88,-.19,.151,.046,.044,.028,ink))}
  for(const s of [-1,1]){
    pieces.push(beam([s*.151,.021,.154],[s*.103,.046,.155],.024,ink),beam([s*.126,-.194,.154],[s*.174,-.17,.154],.023,ink));
    pieces.push(box(s*.103,.936,.109,.073,.041,.041,brass,.52));
  }
  pieces.push(oval(0,1.014,.122,.108,.098,.039,"#6d2d1c",.49),oval(0,1.014,.145,.056,.053,.024,brass,.54));
  return M.merge(...pieces)
 }
 for(let i=0;i<4;i++){
 const cello=i===3, x=[-3.37,-1.19,1.15,3.36][i],dz=[.05,-.51,-.51,.05][i],turn=[.49,.16,-.18,-.5][i];
 const seat=put(band,null,x,.448,dz,turn),body=put(seat,null);
 const rig=BL.pokerCrowdModels.houseAgent(body,0,0,0);
 rig.poseManaged(1,0,.58,0,0,0,false,false,"sit",{stool:true});players.push(rig);
 const sync=rig.root.beforeWorld;
 rig.root.beforeWorld=parent=>{
   if(sync)sync(parent);
   rig.drawn("armL").visible=rig.drawn("armR").visible=false;
 };
 const stool=[oval(0,.56,0,1.03,.18,.92,red),oval(0,.475,0,1.06,.07,.94,brass),lat(0,0,0,[[0,0],[.44,0],[.42,.08],[.16,.16],[.11,.39],[.38,.47]],wood)];
 // Silk lapels, a folded pocket square, and a brass rail beneath the shoes.
 const silk="#333342";
 for(const s of [-1,1]){
   stool.push(beam([.27*s,1.73,.333],[.063*s,1.27,.418],.108,silk,.44),beam([.18*s,1.689,.404],[.049*s,1.395,.444],.06,"#ffedcc",.53));
   stool.push(beam([.39*s,.28,.29],[.39*s,.27,.63],.029,brass,.56));
 }
 stool.push(beam([-.44,.251,.623],[.44,.251,.623],.046,brass,.62),
   box(0,1.558,.405,.264,.084,.068,"#7c1b34",.59),box(0,1.56,.438,.067,.093,.042,"#e5ae63",.68),
   box(.435,1.507,.373,.137,.081,.061,"#b4193a",.71));
 // The reader looks down onto the lit pages. A brass lyre faces the tables.
 const sx=[-.68,-.66,-.68,.72][i],sz=cello?1.49:1.61;
 const stand=put(seat,null,sx,0,sz,Math.atan2(-sx,.44-sz));
 put(stand,M.merge(lat(0,0,0,[[0,0],[.245,0],[.224,.053],[.10,.103],[.05,.181],[.047,.78],[.085,.82],[.04,.94]],brass,.53),
   lat(0,0,0,[[.051,.12],[.072,.195],[.046,.25],[.046,.705],[.077,.74]],wood,.38)));
 const desk=put(stand,null,0,.965,0);desk.rotation.x=-Math.atan2(2.04-.965,Math.hypot(sx,sz-.44));
 const panel=[box(0,0,0,.854,.564,.054,"#35242c"),box(0,0,-.032,.795,.513,.027,"#103b32",.47),
   box(0,-.27,.036,.894,.042,.154,brass,.63),box(0,0,.048,.018,.491,.015,brass,.58),
   box(0,.29,.027,.558,.057,.124,"#13372e",.6),box(0,.264,.078,.509,.019,.031,"#ffd68a",1.03)];
 for(const s of [-1,1]){
   panel.push(box(0,s*.244,-.052,.781,.017,.021,brass,.72),box(s*.38,0,-.052,.018,.502,.021,brass,.72),
     box(s*.194,0,.037,.37,.46,.015,"#fae4b3",.68));
   const arch=[[0,-.132],[.097,-.082],[.123,.003],[.084,.119],[.127,.15]];
   for(let j=1;j<arch.length;j++)panel.push(beam([s*arch[j-1][0],arch[j-1][1],-.061],[s*arch[j][0],arch[j][1],-.061],.022,gold,.77));
   for(let j=0;j<4;j++){
     for(let l=0;l<5;l++)panel.push(box(.194*s,.174-j*.099-l*.012,.048,.323,.004,.003,"#634124"));
   }
 }
 panel.push(box(0,.096,-.061,.185,.018,.018,brass,.79),box(0,-.134,-.063,.136,.02,.019,brass,.8));
 for(let j=-2;j<=2;j++)panel.push(box(.03*j,0,-.056,.009,.187,.011,gold,.61));
 put(desk,M.merge(...panel));
 // A miniature part on each stand. Group the attacks into spreads of at
 // most forty, preferring a written rest near the end for a page turn.
 const notation=put(desk,null), leaf=put(desk,box(.194,0,0,.369,.46,.005,"#fae4b3",.68),0,0,.058);
 leaf.visible=false;
 moving.push(leaf);
 const books=new WeakMap();
 function book(part){
   const pages=[];
   let first=0;
   while(first<part.length){
     let end=Math.min(first+40,part.length),pause=0;
     if(end<part.length)for(let k=end;k>=first+30;k--){
       const gap=part[k][0]-part[k-1][1];
       if(gap>pause){pause=gap;end=k;}
     }
     pages.push({first,end,turn:Math.min(.5,pause*.01),ink:null});
     first=end;
   }
   books.set(part,pages);
   return pages;
 }
 // Flat ink shares a single mesh per spread. Only the face looking at the
 // musician carries notes, including two heads for a double stop.
 function printNotes(part,first,end){
   const g=M.geometry(),color=BL.math.hexToRgb(ink);
   function mark(x,y,w,h){
     const k=M.pushVert(g,x,y,.051);
     M.pushVert(g,x+w,y,.051);M.pushVert(g,x+w,y+h,.051);M.pushVert(g,x,y+h,.051);
     M.face(g,[k,k+1,k+2,k+3],color);
   }
   for(let n=first;n<end;n++){
     const k=n-first,x=(k<20?-.194:.194)-.126+.062*(k%5);
     const y=.147-Math.floor(k%20/5)*.099;
     const row=part && part[n];
     const center=[72,69,60,51][i];
     const top=row ? Math.max(-.026,Math.min(.026,(row[2]-center)*.0035)) : Math.sin(k*5+i)*.018;
     mark(x-.01,y+top-.006,.021,.012);
     mark(x+.007,y+top,.004,.032);
     if(row && row[3])mark(x-.01,y+top-.018,.021,.009);
   }
   return g;
 }
 const minuetInk=printNotes(null,0,40);
 notation.geometry=minuetInk;
 function read(part,index,t){
   leaf.visible=false;
   if(!part){notation.geometry=minuetInk;return;}
   const pages=books.get(part) || book(part);
   let j=0;
   while(j+1<pages.length && pages[j].end<=index)j++;
   const page=pages[j];
   if(!page.ink)page.ink=printNotes(part,page.first,page.end);
   notation.geometry=page.ink;
   if(page.turn>=.22 && page.end<part.length){
     const remaining=part[page.end][0]*.01-t;
     if(remaining>0 && remaining<page.turn){
       leaf.visible=true;
       const u=remaining/page.turn;
       leaf.rotation.y=-pi*(1-u*u*(3-2*u));
     }
   }
 }
 // One orthonormal frame per instrument. +Y runs from tailpiece to scroll,
 // +Z points out of the soundboard and X is perpendicular to all four strings.
 const unit=v=>{const n=Math.hypot(...v);return v.map(c=>c/n);};
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const scale=cello?1.178:i===2?.806:.741;
 const Y=unit(cello?[.219,.953,-.287]:[[.71,.078,.698],[.775,.105,.631],[.728,.081,.681]][i]);
 // Roll the treble instruments about their strings from a level top plate.
 const roll=(i===2?23:20)*pi/180,flat=unit(cross(Y,[0,1,0])),up=cross(flat,Y);
 const X=cello?unit(cross(Y,[.017,.28,1])):flat.map((v,k)=>v*Math.cos(roll)-up[k]*Math.sin(roll)),Z=cross(X,Y);
 const rest=cello?[-.112,.214,.93]:[.177,1.522,.412];
 const map=(x,y,z)=>rest.map((c,j)=>c+scale*(x*X[j]+(y+(cello?.56:.445))*Y[j]+z*Z[j]));
 const tone=["#a74721","#bf662e","#86341c","#9c391e"][i],vi=instrument(tone);
 const vv=vi.verts;
 for(let j=0;j<vv.length;j+=3){
   const p=map(vv[j],vv[j+1],vv[j+2]);vv[j]=p[0];vv[j+1]=p[1];vv[j+2]=p[2];
 }
 put(body,vi);
 if(cello){
   const foot=map(0,-.56,0);stool.push(beam([foot[0],.008,foot[2]],foot,.029,brass),oval(foot[0],.018,foot[2],.115,.035,.115,ink));
 }else{
   const pad=map(.06,-.417,.154);
   stool.push(oval(...pad,.239,.07,.16,"#261918",.4),beam([.228,1.47,.192],map(0,-.28,-.086),.136,ink));
 }
 // The two sleeves share an elbow. Aim the long axis of each cuff along
 // its forearm and round the ends where the jacket bends.
 const sleeve=(profile,color,e=.32)=>M.turnedX(lat(0,0,0,profile,color,e,10),pi/2);
 const jacket=sleeve([[0,-.15],[.096,-.12],[.152,-.039],[.171,.105],[.16,.41],[.139,.874],[.124,1.04],[.083,1.129],[0,1.15]],"#21222a");
 const cuff=M.merge(
   sleeve([[0,-.16],[.102,-.097],[.138,.02],[.149,.196],[.139,.46],[.113,.804],[.104,.818],[0,.818]],"#202129"),
   sleeve([[.112,.758],[.117,.763],[.117,.787],[.109,.79]],brass,.49),
   sleeve([[0,.798],[.103,.798],[.096,.913],[.083,.928],[0,.928]],"#e7d7b7",.51));
 const arm=(side)=>{
   const shoulder=put(body,jacket),wrist=put(body,cuff);
   moving.push(shoulder,wrist);
   const sx=.304*side,sy=1.49,sz=.152;
   const point=(n,x,y,z,u,v,w)=>{
     const dx=u-x,dy=v-y,dz=w-z;
     n.position.x=x;n.position.y=y;n.position.z=z;
     n.rotation.y=Math.atan2(dx,dz);n.rotation.x=-Math.atan2(dy,Math.hypot(dx,dz));
     n.scale.z=Math.hypot(dx,dy,dz);
   };
   // Solve the elbow along the shoulder-to-hand line, then bend it down
   // and out. The wrist follows the frog throughout the stroke.
   return (x,y,z)=>{
     const dx=x-sx,dy=y-sy,dz=z-sz,d=Math.hypot(dx,dy,dz);
     const ux=dx/d,uy=dy/d,uz=dz/d;
     const px=side>0?.39:-.91,py=side>0?-1:cello?-.47:-.67;
     const dot=px*ux+py*uy;
     const vx=px-ux*dot,vy=py-uy*dot,vz=-uz*dot;
     const reach=d*.5+.014/d;
     const bend=Math.sqrt(Math.max(.004,.654*.654-reach*reach))/Math.hypot(vx,vy,vz);
     const ex=sx+ux*reach+vx*bend,ey=sy+uy*reach+vy*bend,ez=sz+uz*reach+vz*bend;
     point(shoulder,sx,sy,sz,ex,ey,ez);point(wrist,ex,ey,ez,x,y,z);
   };
 };
 const skin="#35333b",finger="#4d4750";
 // Local pivots let each curved finger roll down onto the string without
 // detaching the knuckle from the hand. The thumb travels with the palm.
 const hand=put(body,null), palmMesh=[], fingers=[], knuckles=[], leftArm=arm(1);
 moving.push(hand);
 const wrist=cello ? map(.101,.638,.01) : map(.09,.54,-.19);
 const fingerAt=(g,pivot)=>{
   const n=put(hand,M.moved(g,-pivot[0],-pivot[1],-pivot[2]),...pivot);
   n.quaternion=BL.math.quat.create();
   fingers.push(n);knuckles.push(pivot);
 };
   // A continuous faceted glove leaves a rounded knuckle and a narrow fingertip
   // even in a close shot. Each ring lies across its local finger segment.
   const digit=(joints,color)=>{
     const g=M.geometry(),rgb=BL.math.hexToRgb(color),rings=[];
     for(let j=0;j<joints.length;j++){
       const joint=joints[j],a=joints[Math.max(0,j-1)],b=joints[Math.min(joints.length-1,j+1)];
       const tangent=unit([b[0]-a[0],b[1]-a[1],b[2]-a[2]]);
       const across=unit(cross(tangent,[0,1,0])),along=cross(tangent,across),ring=[];
       for(let k=0;k<8;k++){
         const c=Math.cos(k*pi/4)*joint[3],d=Math.sin(k*pi/4)*joint[3];
         ring.push(M.pushVert(g,...map(...[0,1,2].map(i=>joint[i]+c*across[i]+d*along[i]))));
       }
       if(j)for(let k=0;k<8;k++){
         const n=(k+1)%8,last=rings[j-1];
         M.face(g,[last[k],last[n],ring[n],ring[k]],rgb,{emissive:.50});
       }
       rings.push(ring);
     }
     M.face(g,rings[0].slice().reverse(),rgb,{emissive:.50});
     M.face(g,rings[rings.length-1],rgb,{emissive:.50});
     return g;
   };
 if(cello){
   palmMesh.push(oval(...wrist,.208,.188,.20,skin,.46),beam(wrist,map(.044,.588,-.027),.072,skin,.52));
   for(let f=0;f<4;f++){
     const along=.731-f*.062;
     fingerAt(digit([[.124,along,.037,.031],[.128,along,.119,.027],
       [.095,along,.179,.025],[.049,along,.205,.023],[.018,along,.198,.019],
       [.005,along,.181,.011]],finger),map(.124,along,.037));
   }
 }else{
   // Approach from below the neck, index nearest the scroll.
   const palm=map(.115,.62,-.078);
   palmMesh.push(beam(wrist,palm,.092,skin,.49),
     beam(map(.116,.515,-.062),map(.126,.732,-.031),.101,skin,.49),
     digit([[.098,.619,-.078,.058],[.013,.654,-.090,.048],[-.063,.684,-.059,.041],
       [-.079,.72,.01,.035],[-.069,.744,.074,.032],[-.064,.752,.086,.018]],finger));
   for(let f=0;f<4;f++){
     const along=.747-f*.076;
     fingerAt(digit([[.133,along,-.047,.043],[.153,along,.077,.037],
       [.126,along+.012,.177,.033],[.082,along+.024,.213,.031],
       [.036,along+.031,.209,.027],[.012,along+.033,.19,.023],
       [.007,along+.033,.18,.011]],finger),map(.133,along,-.047));
   }
 }
 put(hand,M.merge(...palmMesh));
 leftArm(...wrist);
 const bowArm=arm(-1);
 const axis=X.map(n=>cello?n:-n),contact=map(0,-.026,.181);
 const at=(d,lift=0,along=0)=>axis.map((n,k)=>d*n+Z[k]*lift+Y[k]*along);
 const L=cello?1.48:1.364;
 const frog=[beam(at(-.112,.053),at(L,.053),.026,"#73381e",.53),
   beam(at(0),at(L),.014,"#fff5da",1),beam(at(L),at(L,.065),.038,"#b47b47",.67),
   beam(at(-.095,.021),at(.076,.021),.059,"#271e24"),beam(at(-.118,.044),at(-.08,.044),.043,brass,.78),
   oval(...at(-.012,.07,-.038),.20,.178,.177,skin,.48)];
 for(let j=-1;j<3;j++){
   const d=j*.046-.012;
   if(cello && j===1)continue;
   frog.push(beam(at(d,.099,.005),at(d,.073,.069),.041,finger,.55),beam(at(d,.073,.069),at(d,.003,.051),.043,skin,.5));
 }
 frog.push(beam(at(-.08,.037,-.047),at(.001,-.023,-.016),.048,skin,.5));
 const bow=put(body,M.merge(...frog));
 bow.quaternion=BL.math.quat.create();
 moving.push(bow);
 // The cellist keeps the bow in the other fingers when the index reaches
 // across the string. Rotate away from the bridge around the held frog.
 let pluckingFinger;
 if(cello){
   pluckingFinger=put(bow,M.merge(
     beam(at(0,0),at(.018,-.046,.061),.04,finger,.55),
     beam(at(.018,-.046,.061),at(.022,-.112,.051),.035,skin,.5)),...at(.034,.099,.005));
   pluckingFinger.quaternion=BL.math.quat.create();
 }
 const swing=BL.math.quat.create();
 const pose={a:{},b:{},press:new Float32Array(4)};
 const rotated=new Float64Array(3);
 const quat=BL.math.quat;
 function perform(t,part,detail,calm){
   const scored=part && !calm;
   if(scored)BL.pokerPerformance.sample(part,i,t,pose);
   if(detail>0)read(scored ? part : null,pose.index,t);
   else leaf.visible=false;
   // Lantern Minuet retains its original 24-bar pattern on the portable page.
   const quick=i===0 && Math.floor(t/1.5)%8!==7;
   const stroke=scored ? pose.bow*.006 : calm ? 0 :
     Math.sin(t*pi*(quick?4:2)+i*.087)*(i===0?.207:.256);
   const lift=scored ? pose.lift : 0, pizz=scored ? pose.pizz : 0;
   const crossing=scored ? pose.string-1.5 : 0;
   const pressure=scored ? pose.energy : 0;
   const travel=((cello?.625:.742)+stroke)*(1-pizz);
   // Rotate around the selected string and translate the frog by the same
   // rotated axis. The right wrist and elbow follow it all the way to the tip.
   const tilt=crossing*.093+lift*.12;
   quat.fromAxisAngle(bow.quaternion,Y[0],Y[1],Y[2],tilt);
   if(cello){
     quat.fromAxisAngle(swing,Z[0],Z[1],Z[2],-pizz*1.03);
     quat.multiply(bow.quaternion,swing,bow.quaternion);
     quat.fromAxisAngle(pluckingFinger.quaternion,Y[0],Y[1],Y[2],pizz ? .22-.59*pose.release : 0);
   }
   quat.rotateVec(rotated,bow.quaternion,axis[0],axis[1],axis[2]);
   const reach=pizz ? pizz*(.235+pose.release*.018) : 0;
   const height=lift*.126-pressure*.003+pizz*.023;
   const offset=crossing*.018*scale-pizz*.072;
   const p=bow.position;
   p.x=contact[0]+X[0]*offset+Z[0]*height+Y[0]*reach-travel*rotated[0];
   p.y=contact[1]+X[1]*offset+Z[1]*height+Y[1]*reach-travel*rotated[1];
   p.z=contact[2]+X[2]*offset+Z[2]*height+Y[2]*reach-travel*rotated[2];
   bowArm(p.x,p.y,p.z);

   const shift=scored ? -pose.shift*scale : 0;
   const across=crossing*.012*scale;
   const h=hand.position;
   h.x=Y[0]*shift+X[0]*across;
   h.y=Y[1]*shift+X[1]*across;
   h.z=Y[2]*shift+X[2]*across;
   leftArm(wrist[0]+h.x,wrist[1]+h.y,wrist[2]+h.z);
   for(let f=0;f<4;f++){
     const down=scored ? pose.press[f] : f===0 ? 1 : 0;
     const released=1-down*detail;
     const angle=(.176+f*.041)*released;
     // Uncurl at the knuckle while lifting the fingertip clear of the string.
     const n=fingers[f],base=knuckles[f],rise=scale*(.021+f*.005)*released;
     n.position.x=base[0]+Z[0]*rise;
     n.position.y=base[1]+Z[1]*rise;
     n.position.z=base[2]+Z[2]*rise;
     quat.fromAxisAngle(n.quaternion,Y[0],Y[1],Y[2],angle);
   }
   // Leave the endpin planted. A small breath carries the violins and their
   // players together. Canvas keeps the static costumes in its depth cache.
   if(!lite){
     body.rotation.x=cello ? 0 : pressure*.017*Math.sin(t*1.57+i);
     body.rotation.z=cello ? 0 : .016*stroke;
     rig.parts.head.rotation.x=.055+pressure*.038*Math.sin(t*2.1+i)+lift*.05;
     const glance=lift*(.5+.5*Math.cos(t*.97+i));
     rig.parts.head.rotation.y=(cello?1:-1)*(.083+glance*.093);
   }
 }
 musicians.push(perform);
 put(seat,M.merge(...stool));
 }
 const play=(t,calm,eye,score)=>{
   const clock=BL.pokerMusicStream;
   const parts=score && score[clock.slot(t)];
   const time=parts ? clock.movementTime(t) : t;
   const distance=eye ? Math.hypot(eye.x,eye.z-stageZ) : 0;
   const detail=Math.max(0,Math.min(1,(11-distance)/4));
   for(let i=0;i<4;i++)musicians[i](time,parts && parts[i],detail,calm);
 };
 if(lite){
   // The three fixtures and their guests share one depth buffer in Canvas.
   // Their original local transforms still refer to the deck.
   const bay=sc.createNode({});
   for(const part of [band,counter,salon,...patrons.map(guest=>guest.root)]){
     sc.removeChild(deck,part);
     sc.addChild(bay,part);
   }
   moving.push(work,server.root,...patrons.map(guest=>guest.root));
   const carrier=put(deck,box(0,2.2,0,36,5,10,wood),0,0,stageZ);
   carrier.canvasLayer={root:bay,draw:BL.pokerConcertCanvas.layer(moving)};
 }
 play(0,false);
 return {stageZ,play,serve,posts,visitors,players:players.length,dispose(){keeper.agent.dispose();server.dispose();for(const rig of players)rig.dispose();}};
 };
 BL.pokerConcert={build};
})();
