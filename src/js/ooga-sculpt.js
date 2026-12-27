// Ooga character study. Right-handed coordinates in rig units, +Y up and +Z forward.
// Author in standing space. Each part records its absolute pivot and parent.
(function (scope) {
  "use strict";
  const {sin,cos,sqrt,PI,abs,max,min,hypot} = Math, TAU = 2*PI;
  // Written out, for vectors of three: a sculpt runs these hundreds of thousands of times, and a closure, an iterator or
  // a spread in each is that much more for a phone to clear away.
  const sum = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]], sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const mul = (a,k) => [a[0]*k,a[1]*k,a[2]*k], unit = a => mul(a,1/(hypot(a[0],a[1],a[2])||1));
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const add = (n,x,y,z) => { n[0]+=x; n[1]+=y; n[2]+=z; };
  const mix = (a,b,t) => a+(b-a)*t;
  function curve(path,n) {
    const points=[];
    for(let i=0;i<path.length-1;i++){
      const a=path[max(i-1,0)], b=path[i], c=path[i+1], d=path[min(i+2,path.length-1)];
      for(let j=0;j<n;j++){
        const t=j/n;
        const point=[];
        for(let k=0;k<b.length;k++){
          const v=b[k];
          point.push(v+.5*t*(c[k]-a[k]+t*(2*a[k]-5*v+4*c[k]-d[k]+t*(3*(v-c[k])+d[k]-a[k]))));
        }
        points.push(point);
      }
    }
    return [...points,path.at(-1)];
  }
  // One skin surface per hand. Separate the pads around the shaft while
  // easing their roots into the metacarpals on the back of the hand.
  const handleRadius=.54, handCache=new Map();
  // Distance in rig units from the combat grip centre to the trigger face.
  const triggerReach=(.184-.106)*.8*16,triggerRoll=-.32,indexPitch=.936;
  function handSurface(held,detail,slim,trigger=false){
    const n=detail<.5?(held?30:24):held?(detail<.65?44:detail<1?56:64):detail<.65?32:detail<1?44:52;
    const key=n*6+3*Number(slim)+(trigger?2:Number(held));
    if(handCache.has(key))return handCache.get(key);
    // Offset the relaxed hand's sampling box for the longer fingertips
    // without changing the resolution of the palm or club grip.
    const step=5.4/n,start=held?-2.7:-3.12,N=n+1,row=N*N;
    const field=new Float32Array(N*row).fill(5),ids=new Int32Array(field.length);
    const index=x=>max(0,min(n,Math.floor((x-start)/step)));
    // First take the union along the whole digit. Blend it into the palm
    // just once, otherwise each joint gets an extra swollen ring.
    const stroke=new Float32Array(field.length).fill(5),cells=[];
    function blend(path,k){
      path=curve(path,3);
      // Evaluate only the small box surrounding each tapered length.
      for(let j=1;j<path.length;j++){
        const [x,y,z,r]=path[j-1],[X,Y,Z,R]=path[j],dx=X-x,dy=Y-y,dz=Z-z;
        const inv=1/(dx*dx+dy*dy+dz*dz),pad=max(r,R)+k+step;
        const taper=(R-r)*inv/sqrt(max(1e-8,1-(R-r)**2*inv));
        const hi=index(max(x,X)+pad),hj=index(max(y,Y)+pad),hk=index(max(z,Z)+pad);
        const lo=index(min(x,X)-pad),lj=index(min(y,Y)-pad),lk=index(min(z,Z)-pad);
        for(let c=lk;c<=hk;c++)for(let b=lj;b<=hj;b++)for(let a=lo;a<=hi;a++){
          const u=a*step+start-x,v=b*step+start-y,w=c*step+start-z;
          const along=(u*dx+v*dy+w*dz)*inv;
          const radial=sqrt((u-along*dx)**2+(v-along*dy)**2+(w-along*dz)**2);
          const t=max(0,min(1,along+radial*taper));
          const d=sqrt((u-t*dx)**2+(v-t*dy)**2+(w-t*dz)**2)-mix(r,R,t),i=a+b*N+c*row;
          if(stroke[i]===5)cells.push(i);
          stroke[i]=min(d,stroke[i]);
        }
      }
      for(const i of cells){
        const d=stroke[i],prior=field[i],overlap=max(0,k-abs(d-prior));
        field[i]=min(d,prior)-.25*overlap*overlap/k;
        stroke[i]=5;
      }
      cells.length=0;
    }
    // One hand scale and one finger profile for every pose. The bore is in
    // handle units, so account for the hand scale before shaping the curl.
    const contact=(handleRadius-.02)/(slim?1:1.14),pitch=indexPitch;
    const widths=[.418,.433,.397],lengths=[2.01,2.16,1.81];
    // Project a relaxed span onto the handle cross section, then solve
    // for the turn between the two pads with the law of cosines.
    function turnSpan(digit,k,prior,radius,across=0){
      const [x,y,z]=digit[k],p=digit[k-1];
      const chord2=(x-p[0])**2+(y-p[1])**2+(z-p[2])**2-across*across;
      return Math.acos((prior*prior+radius*radius-chord2)/(2*prior*radius));
    }
    if(held){
      blend([[-.72,.18,-1.07,.69],[0,.17,-1.18,.81],[.74,.18,-1.08,.67]],.3);
      blend([[-.78,.69,-.59,.51],[0,.78,-.59,.57],[.76,.66,-.59,.50]],.36);
    }else{
      blend([[0,.86,0,.55],[0,.16,0,.76],[.04,-.45,0,.65]],.26);
      blend([[.04,-.22,-.69,.59],[0,-.22,0,.66],[.03,-.15,.69,.61]],.35);
      blend([[0,.42,-.41,.5],[-.07,.42,.49,.53]],.34);
    }
    for(let j=0;j<3;j++){
      const d=(j-1)*pitch,r=widths[j],len=lengths[j],curl=.42+.14*j,u=j===1?.32:.22;
      const digit=[[u,-.68,-d*.98,r*1.09],[u-.054,-.49*len,-d,r*.97],
        [u-.058,-.64*len,-d*1.032,r*1.02],[.035,-.79*len,-d*1.04,r*.94],
        [-curl*.41,-.91*len,-d*1.03-.03,r*.97],[-curl,-len,-d-.075,r*.95]];
      if(!held){
        blend([[.02,.22,-d*.64,.55],[u*.76,-.36,-d*.85,r*1.22],[u,-.72,-d*.98,r*1.11]],.21);
        blend(digit,.06);
        continue;
      }
      // Bend each span around the handle without changing its length.
      // The last pad stops wherever the relaxed finger actually ends.
      const path=[[d*.71,.25,-1.12,.55],[d*.9,.66,-.82,.50]];
      if(trigger&&j===0){
        // Work back from the front of the trigger through the guard.
        // Keep each span of the relaxed index and bend the last joint inward.
        const scale=slim?.87:1.14,c=cos(triggerRoll),s=sin(triggerRoll);
        const bends=slim?[0,.2,.47,.83,1.14]:[0,.16,.47,.98,1.23];
        let lateral=slim?.19:.075,forward=triggerReach/scale+(slim?.345:.325);
        for(let k=digit.length-1;k>=0;k--){
          const p=digit[k];
          digit[k]=[d,lateral*c-forward*s,lateral*s+forward*c,p[3]];
          if(k){
            const q=digit[k-1],span=hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
            lateral+=span*sin(bends[k-1]);
            forward-=span*cos(bends[k-1]);
          }
        }
        blend(path.concat(digit),.092);
        continue;
      }
      let angle=-.69,prior;
      for(let k=0;k<digit.length;k++){
        const pad=digit[k][3],radius=contact+r+(k===2?.018:k===5?-.022:0);
        if(k)angle+=turnSpan(digit,k,prior,radius);
        path.push([d,radius*cos(angle),radius*sin(angle),pad]);
        prior=radius;
      }
      blend(path,.092);
    }
    // The gap between pads can fall entirely between two samples. Keep
    // one outside sample across each gap, starting just past the palm.
    // Do this before adding the thumb, which crosses those planes.
    for(const side of [-1,1]){
      const cut=Math.round((side*pitch*.5-start)/step);
      for(let a=0;a<N;a++){
        const reach=held?start+a*step+.51:-start-a*step-.77;
        if(reach<=0)continue;
        for(let b=0;b<N;b++){
          const i=held?cut+b*N+a*row:b+a*N+cut*row;
          field[i]=max(field[i],min(.085,reach));
        }
      }
    }
    const thumb=slim?[[-.12,.58,.49,.55],[-.39,.24,.97,.465],[-.63,-.37,1.32,.39],[-.8,-.99,1.29,.36]]:
      [[-.12,.58,.49,.55],[-.39,.24,.97,.465],[-.6,-.32,1.27,.38],[-.76,-.94,1.235,.35]];
    if(held){
      // Oppose the fingers with the same thumb, bending from the pad.
      blend([[-.28,.02,-1.19,.68],[-.66,-.49,-1.02,.63],[-.82,-.82,-.50,.545]],.39);
      const path=[[-.82,-.82,-.50,thumb[1][3]]];
      let angle=Math.atan2(-.50,-.82),prior=hypot(.82,.50);
      for(let k=2;k<thumb.length;k++){
        const pad=thumb[k][3],radius=contact+pad+.01,across=k===2?-.89:-.73;
        angle-=turnSpan(thumb,k,prior,radius,across-path.at(-1)[0]);
        path.push([across,radius*cos(angle),radius*sin(angle),pad]);
        prior=radius;
      }
      blend(path,.12);
    }else blend(thumb,.28);
    // Leave daylight between the thumb and index in both poses, including
    // on the coarsest grid. The thumb turns under the shaft when gripping.
    const halfGap=max(.065,step*.54);
    for(let i=0;i<field.length;i++){
      if(field[i]>(held?contact:halfGap))continue;
      const x=start+step*(i%N),y=start+step*(Math.floor(i/N)%N),z=start+step*Math.floor(i/row);
      const gap=held?min(-.31-x,z-.28,halfGap-abs(y+.17)):min(-.56-y,y+1.4,z-.6,halfGap-abs(x+.29));
      field[i]=max(field[i],gap);
      if(held)field[i]=max(field[i],contact-sqrt(y*y+z*z));
    }
    // Surface nets. One vertex per cut cell, one quad per crossing grid edge.
    const v=[],faces=[],stride=[1,N,row];
    for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=x+y*N+z*row,inside=field[i]<0;
      let mask=0;
      for(let j=0;j<8;j++)if(field[i+(j&1)+((j>>1)&1)*N+(j>>2)*row]<0)mask|=1<<j;
      if(!mask||mask===255)continue;
      const mid=[0,0,0];let hits=0;
      for(let a=0;a<3;a++){
        const b=(a+1)%3,c=(a+2)%3,da=stride[a],db=stride[b],dc=stride[c];
        for(let h=0;h<4;h++){
          const ib=h&1,ic=h>>1,k=i+ib*db+ic*dc;
          if((field[k]<0)===(field[k+da]<0))continue;
          mid[a]+=field[k]/(field[k]-field[k+da]);mid[b]+=ib;mid[c]+=ic;hits++;
          if(!h){
            const p=v.length,q=ids[i-db],r=ids[i-db-dc],s=ids[i-dc];
            if(inside)faces.push([p,q,r],[p,r,s]);else faces.push([p,r,q],[p,s,r]);
          }
        }
      }
      ids[i]=v.length;
      v.push([start+step*(x+mid[0]/hits),start+step*(y+mid[1]/hits),start+step*(z+mid[2]/hits)]);
    }
    // Fair the grid ripples once per cached mesh, keeping the shaft clear.
    const sum=v.map(()=>[0,0,0,0]);
    for(let pass=0;pass<(n<40?2:4);pass++){
      for(const a of sum)a.fill(0);
      for(let i=0;i<faces.length;i++)for(let j=0,tri=faces[i];j<3;j++){
        const a=sum[tri[j]],p=v[tri[(j+1)%3]];
        a[0]+=p[0];a[1]+=p[1];a[2]+=p[2];a[3]++;
      }
      for(let i=0;i<v.length;i++){
        const a=sum[i],p=v[i];
        for(let j=0;j<3;j++)p[j]=mix(p[j],a[j]/a[3],.54);
        if(held){
          const q=max(1,contact/hypot(p[1],p[2]));
          p[1]*=q;p[2]*=q;
        }
      }
    }
    // Shape the back of each knuckle after fairing. A low, broad ridge
    // falls away just past the bend. Leave the contact pads untouched.
    function ridge(t){
      return .031/(1+t*t*t*t)-.011*Math.exp(-4*(t-1.48)**2);
    }
    for(const p of v){
      const [x,y,z]=p,across=held?x:-z;
      const j=max(0,min(2,Math.round(across/pitch)+1));
      const side=(across-(j-1)*pitch)/.42;
      if(abs(side)>=1)continue;
      const weight=(1-side*side)**2;
      if(held){
        const r=hypot(y,z),a=Math.atan2(z,y);
        if(r<1||a<-.95||a>2)continue;
        const shift=j===1?.05:j===2?-.055:0;
        const h=ridge((a+.54-shift)/.29)+ridge((a-.09-shift)/.26);
        const k=1+weight*min(1,(r-1)*4)*h/r;
        p[1]*=k;p[2]*=k;
      }else if(x>.18&&y<0){
        const t=-y/lengths[j];
        p[0]+=weight*min(1,(x-.18)*4)*(ridge((t-.34)/.125)+ridge((t-.64)/.086));
      }
    }
    if(trigger&&!slim){
      // The broad male pad flattens inside the narrow guard. Limit the
      // contact patch only, leaving the knuckle and finger spans intact.
      const c=cos(triggerRoll),s=sin(triggerRoll),face=triggerReach/1.14;
      for(const p of v){
        const lateral=p[1]*c+p[2]*s,forward=p[2]*c-p[1]*s;
        if(p[0]>-.48||forward<.48||lateral<-.42)continue;
        const t=min(1,max(0,(1-lateral)/.64))*min(1,(forward-.48)/.32);
        const w=t*t*(3-2*t);
        const excess=max(0,forward-face-.24);
        const shift=(.36*Math.tanh(excess/.36)-excess)*w;
        p[0]-=(p[0]+pitch)*.21*w;
        p[1]-=shift*s;p[2]+=shift*c;
      }
    }
    const result={v,faces};
    handCache.set(key,result);
    return result;
  }
  // Fraction of a forearm turn carried by each ring, from the fixed
  // upper edge to the moving shaft of the forearm.
  function bendWeight(y){
    const t=max(0,min(1,(1.4-y)/2.8));
    return t*t*(3-2*t);
  }
  // Bake the same gradual bend into the rigid display poses. Preserve the
  // shared edge and update the skin normals where the bend changes curvature.
  function bendElbow(p,rx,rz){
    const {end,cols,weights}=p.elbow;
    for(let i=0;i<p.v.length;i++){
      const t=weights[i],cx=cos(rx*t),sx=sin(rx*t),cz=cos(rz*t),sz=sin(rz*t);
      const rotate=([x,y,z])=>{
        const h=y*cx-z*sx;
        return [x*cz-h*sz,x*sz+h*cz,y*sx+z*cx];
      };
      p.v[i]=sum(p.pivot,rotate(sub(p.v[i],p.pivot)));
      p.n[i]=i<end-cols?[0,0,0]:rotate(p.n[i]);
    }
    for(const [i,j,k] of p.faces){
      if(i>=end)break;
      const n=cross(sub(p.v[j],p.v[i]),sub(p.v[k],p.v[i]));
      for(const id of [i,j,k])if(id<end-cols)p.n[id]=sum(p.n[id],n);
    }
    for(let i=0;i<end-cols;i++)p.n[i]=unit(p.n[i]);
  }
  // f selects the slim study. Build the neutral limbs and posed hands separately.
  function make(f=false,detail=1,blink=false,carry=true) {
    const parts=[], hip=f?7:7.9, shoulder=hip+(f?6.82:7.16);
    const palette = {
      ink:"15111b", hair:"201926", sheen:"423141", beard:"241923", skin:f?"d88b5d":"d28755",
      warm:f?"df845c":"dc8053", crease:"873f31", lip:"9b4937", eye:"fff7de", iris:"64351f", ivory:"ffedc2",
      hide:"e5a049", spot:"4c291f", rim:"763e24", leather:"9e4c28", thread:"f8c580", metal:"463e42",
      steel:"706265", gun:"242331", gold:"ffc45a", stone:"4fc4ae", wood:"9c4b27", grain:"64351f", bark:"c16b34",
      wrap:"542c23", wrapEdge:"ae7042", wrapSeam:"311b19"
    };
    let part;
    function start(name,pivot,parent="root"){
      parts.push(part={name,pivot,parent,v:[],n:[],faces:[]});
    }
    const res=(n,low=5)=>max(low,Math.round(n*detail));
    // Each closed row shares its seam. The normals are averaged only within a surface.
    function grid(mat,w,h,fn,loop=true,flip=false) {
      const base=part.v.length, cols=loop?w:w+1;
      for(let j=0;j<=h;j++)for(let i=0;i<cols;i++){
        part.v.push(fn(i/w,j/h,i,j)); part.n.push([0,0,0]);
      }
      function tri(a,b,c){
        const p=part.v[a],q=part.v[b],r=part.v[c];
        const x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2],X=r[0]-p[0],Y=r[1]-p[1],Z=r[2]-p[2];
        const nx=y*Z-z*Y,ny=z*X-x*Z,nz=x*Y-y*X;
        if(hypot(nx,ny,nz)<1e-9)return;
        add(part.n[a],nx,ny,nz);add(part.n[b],nx,ny,nz);add(part.n[c],nx,ny,nz);
        part.faces.push([a,b,c,mat]);
      }
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const a=base+j*cols+i,b=base+j*cols+(i+1)%cols;
        if(flip){tri(a,a+cols,b);tri(b,a+cols,b+cols);}
        else {tri(a,b,a+cols);tri(b,b+cols,a+cols);}
      }
      for(let i=base;i<part.n.length;i++)part.n[i]=unit(part.n[i]);
    }
    function oval(mat,x,y,z,rx,ry,rz,rot=0,n=14,turn=0){
      grid(mat,res(n),res(n*.57,4),(u,v)=>{
        let t=(v-.5)*PI,X=rx*sin(u*TAU)*cos(t),Y=ry*sin(t),Z=rz*cos(u*TAU)*cos(t);
        const A=X*cos(rot)-Y*sin(rot);
        return [x+A*cos(turn)+Z*sin(turn),y+X*sin(rot)+Y*cos(rot),z+Z*cos(turn)-A*sin(turn)];
      });
    }
    // Close a garment against its exact edge, including on the lighter meshes.
    // A separate ring keeps the seam crisp without bending the side normals.
    function capRing(mat,first,count,top=false){
      const center=[0,0,0];
      for(let i=0;i<count;i++)for(let j=0;j<3;j++)center[j]+=part.v[first+i][j]/count;
      grid(mat,count,1,(u,v,i)=>v?part.v[first+i].slice():center.slice(),true,top);
    }
    // [y, radius x, radius z, center x, center z]
    function loft(mat,path,n=20,steps=2,warp=null){
      const rows=curve(path.map(([y,a,b,x=0,z=0])=>[y,a,b,x,z]),detail<.65?1:steps);
      const first=part.v.length,cols=res(n);
      grid(mat,cols,rows.length-1,(u,v,i,j)=>{
        const row=rows[j],y=row[0],a=row[1],b=row[2],x=row[3],z=row[4],t=u*TAU;
        const p=[x+sin(t)*max(0,a),y,z+cos(t)*max(0,b)];
        return warp?warp(p,t,v):p;
      });
      if(mat!=="skin"||f&&part.name!=="torso")return;
      // Sample the same triangle diagonal as grid so even very fine hair
      // stays against the skin when switching between mesh resolutions.
      const {v,n:normals}=part;
      return (angle,y)=>{
        const x=((angle/TAU%1+1)%1)*cols,i=Math.floor(x),u=x-i;
        let j=1;
        while(j<rows.length-1&&rows[j][0]<y)j++;
        const t=max(0,min(1,(y-rows[j-1][0])/(rows[j][0]-rows[j-1][0])));
        const a=first+(j-1)*cols+i,b=a-i+(i+1)%cols;
        const sample=list=>sum(mul(list[u+t<=1?a:b+cols],abs(1-u-t)),
          sum(mul(list[b],min(u,1-t)),mul(list[a+cols],min(t,1-u))));
        return {p:sample(v),n:unit(sample(normals))};
      };
    }
    // Parallel-transport the cross sections of a tapered stroke or lock of hair.
    function sweep(mat,path,n=9,steps=3,flat=1,axis=[0,0,1],closedEnds=false){
      const rows=curve(path,detail<.65?max(1,steps-2):steps), sections=[];
      let b=axis;
      rows.forEach((p,i)=>{
        const t=unit(sub(rows[min(i+1,rows.length-1)],rows[max(0,i-1)]));
        let a=cross(t,b);
        if(hypot(a[0],a[1],a[2])<.001)a=cross(t,[0,1,0]);
        a=unit(a);b=unit(cross(a,t));
        sections.push([p.slice(0,3),mul(a,max(0,p[3])),mul(b,max(0,p[3])*flat)]);
      });
      const start=part.v.length;
      grid(mat,res(n),rows.length-1,(u,v,i,j)=>{
        const at=sections[j],p=at[0],a=at[1],b=at[2],s=sin(TAU*u),c=cos(TAU*u);
        return [p[0]+(a[0]*s+b[0]*c),p[1]+(a[1]*s+b[1]*c),p[2]+(a[2]*s+b[2]*c)];
      });
      // Seal the broad roots of locks, brows and lashes. A tapered tip
      // already converges to a single point and needs no extra triangles.
      if(closedEnds||mat==="hair"||mat==="beard"||mat==="ink"||mat==="sheen"){
        const count=res(n);
        if(path[0][3]>0)capRing(mat,start,count);
        if(path.at(-1)[3]>0)capRing(mat,start+(rows.length-1)*count,count,true);
      }
    }
    const line=(path,mat="ink")=>sweep(mat,path,6,3);
    function hoop(mat,x,y,z,w,h,r,turn=0){
      const p=[];
      for(let i=-1;i<=25;i++){
        const t=i*TAU/24;
        p.push([x+sin(t)*w*cos(turn),y+cos(t)*h,z-sin(t)*w*sin(turn),r]);
      }
      sweep(mat,p,9,1);
    }
    // Project attachments onto the actual skin triangles, including the pecs
    // and the lower-resolution rings. All fitting happens at sculpt time.
    function skinAt(center,first=0){
      const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
      const {v,n,faces}=part,planes=[];
      for(let k=first;k<faces.length;k++){
        const [i,j,l]=faces[k],a=sub(v[i],center),b=sub(v[j],center),c=sub(v[l],center);
        const A=cross(b,c),B=cross(c,a),C=cross(a,b),det=dot(a,A);
        if(det>1e-8)planes.push({i,j,l,A,B,C,det});
      }
      return ray=>{
        for(const {i,j,l,A,B,C,det} of planes){
          const a=dot(ray,A);
          if(a< -1e-8)continue;
          const b=dot(ray,B);
          if(b< -1e-8)continue;
          const c=dot(ray,C);
          if(c< -1e-8)continue;
          return {p:sum(center,mul(ray,det/(a+b+c))),n:unit(sum(mul(n[i],a),sum(mul(n[j],b),mul(n[l],c))))};
        }
        throw Error("Outside "+part.name+" skin: "+ray);
      };
    }
    // Short mirrored strokes. Limb positions use angles, while chest and
    // back positions use horizontal distance from the spine.
    function brush(at,side,height,strokes,bow=0){
      for(const [a,y,turn,drop] of strokes){
        const base=part.v.length,rows=detail<.65?3:5;
        const start=at(side*a,height+y),end=at(side*(a+turn),height+y-drop);
        const across=unit(cross(sub(end.p,start.p),start.n));
        for(let j=0;j<=rows;j++){
          const t=j/rows,arc=t*(1-t);
          const {p,n}=at(side*(a+turn*(t-.62*arc)+bow*arc),height+y-drop*t);
          const center=sum(p,mul(n,.018)),w=mul(across,(.033+.029*drop)*4*arc*(1.24-.6*t));
          if(j===0||j===rows){
            part.v.push(center);part.n.push(n);
          }else{
            part.v.push(sub(center,w),sum(center,w));part.n.push(n,n);
          }
        }
        const last=part.v.length-1,first=part.faces.length;
        part.faces.push([base,base+2,base+1,"bodyHair"]);
        for(let j=base+1;j<last-2;j+=2)
          part.faces.push([j,j+1,j+2,"bodyHair"],[j+1,j+3,j+2,"bodyHair"]);
        part.faces.push([last-2,last-1,last,"bodyHair"]);
        // Keep the underside just inside each stroke. Distinct vertices
        // prevent the limb weld from averaging opposite normals to zero.
        const count=last-base+1,stop=part.faces.length;
        for(let i=base;i<=last;i++){
          part.v.push(sub(part.v[i],mul(part.n[i],.002)));
          part.n.push(mul(part.n[i],-1));
        }
        for(let i=first;i<stop;i++){
          const [a,b,c]=part.faces[i];
          part.faces.push([a+count,c+count,b+count,"bodyHair"]);
        }
      }
    }
    const S=[-1,1];
    const H=hip+9;
    start("head",[0,H,.32]);
    // Taper both jaws below the cheekbones. Surface details follow these rings.
    const F=f?.88:1, E=H+(f?3.22:3.14);
    const profile=[
      [-.83,.05,.08,0,1.07],[-.7,1.06,1.16,0,1.15],[-.38,1.99,1.96,0,.84],
      [.13,2.69,2.52,0,.6],[.66,2.97,2.64,0,.46],[1.16,3,2.57,0,.36],
      [1.92,3.13,2.54,0,.27],[2.5,3.03,2.52,0,.21],[3.1,2.91,2.56,0,.1],
      [3.95,2.94,2.58,0,.04],[4.78,2.82,2.46,0,.01],[5.56,2.39,2.18],
      [6.08,1.61,1.68],[6.42,.08,.09]
    ].map(([y,w,d,x=0,z=0])=>{
      const t=max(0,min(1,(2.08-y)/2.12));
      return [H+y,w*F*(1-(f?.155:.062)*t*t*(3-2*t)),d*F,x,z*F];
    });
    const N=H+(f?2.23:1.98),R=f?.72:1;
    const mouthY=f?x=>H+.73+.064*x+.026*x*x+.086*max(0,x/1.78)**5:
      x=>H+.37-.042*(x/2.36)**4;
    // Concentrate the rings over the face. Carve the socket, cheek and
    // bridge in one surface so the planes flow into the temple and jaw.
    const cheeks=curve(profile,max(3,Math.round(detail*5))),faceCols=res(60,36);
    const falloff=t=>Math.exp(-t*t);
    grid("skin",faceCols,cheeks.length-1,(u,v,i,j)=>{
      const [y,w,d,,z]=cheeks[j],a=u*TAU-.47*sin(u*TAU),x=w*sin(a);
      const q=abs(x)/F,c=cos(a),h=y-E,m=y-mouthY(x);
      const socket=falloff((q-1.26)/.87)*falloff((h+.03)/.47);
      const cheek=falloff((q-1.84)/.76)*falloff((h+.87)/.62);
      const bridge=falloff(x/(.59*R))*falloff((y-N-.61*R)/(.97*R));
      const lip=falloff(x/(1.45*F))*(.071*falloff((m-.11)/.16)+.12*falloff((m+.16)/.19));
      const groove=falloff(x/.115)*falloff((m-.38)/.27);
      const corners=falloff((abs(x)-(f?1.72:2.2))/.23)*falloff(m/.21);
      const relief=.21*cheek-.122*socket+.56*bridge+lip-.04*groove-.068*corners;
      return [x,y,z+d*c+max(0,c)*relief*F];
    });
    // Fit the small features to the sculpted rings at every detail level.
    const face=part.v;
    function front(x,y){
      const j=cheeks.findIndex(a=>a[0]>=y),t=(y-cheeks[j-1][0])/(cheeks[j][0]-cheeks[j-1][0]);
      const row=(j-1)*faceCols,step=x<0?-1:1;
      let a=row,b=row+(step<0?faceCols-1:1);
      while(abs(mix(face[b][0],face[b+faceCols][0],t))<abs(x)&&abs(face[b][0])<abs(face[b+step][0])){
        a=b;b+=step;
      }
      const xa=mix(face[a][0],face[a+faceCols][0],t),xb=mix(face[b][0],face[b+faceCols][0],t);
      return mix(mix(face[a][2],face[a+faceCols][2],t),mix(face[b][2],face[b+faceCols][2],t),(x-xa)/(xb-xa));
    }
    function onFace(x,y,r,d=.03){return [x,y,front(x,y)+d,r];}
    for(const s of S){
      // The rim and the shallow bowl are one continuous skin-coloured surface.
      grid("skin",res(24,16),res(16,10),(u,v)=>{
        const a=TAU*u,t=PI*(v-.5),dx=.84*F*sin(a)*cos(t),dy=1.02*sin(t);
        const d=cos(a)*cos(t),bowl=max(0,d-.63)/.37;
        return [s*3.16*F+dx*cos(.34)+s*dy*sin(.34),H+2.34+dy*cos(.34)-s*dx*sin(.34),
          .32+.55*d-.153*bowl*bowl];
      });
      sweep("skin",[[s*3.62*F,H+2.39,.71,0],[s*3.49*F,H+2.72,.758,.067],
        [s*3.22*F,H+2.64,.751,.075],[s*3.19*F,H+2.34,.727,.053],[s*3.36*F,H+2.29,.685,0]],8,3,.72);
      if(f){
        // The ear lies in XY. Thread a vertical hoop through it in YZ.
        hoop("gold",s*3.01,H+1.16,.55,.51,.67,.113,s*PI/2);
        oval("gold",s*3.01,H+1.72,.76,.145,.154,.13);
      }
      const X=s*1.22*F,W=(f?.8:.79)*F;
      const upper=t=>E+(f?.06:-.04)+(f?.09:-.098)*t+.044*(1-t*t);
      const lower=t=>upper(t)-(f?.48:.36)*(1-t*t);
      const eyeZ=(x,y,t)=>front(x,y)+.05+.135*(1-t*t);
      // Roll a narrow rim of skin back from each lash line into the socket.
      for(const top of [true,false]){
        if(blink&&!top)continue;
        grid("skin",res(20),5,(u,v)=>{
          const t=s*(2*u-1),x=X+s*W*t,k=1-t*t,b=top?v:1-v;
          const edge=top&&!blink?upper(t):lower(t);
          const y=edge+(top?(blink?.71:.31):-.195)*b*(.38+.62*k);
          const lift=(.062+.15*k)*(1-b)+(.07+.023*k)*sin(PI*b)-.028*b;
          return [x,y,front(x,y)+lift];
        },false);
      }
      if(!blink){
        grid("eye",res(18),4,(u,v)=>{
          const t=s*(2*u-1),x=X+s*W*t,y=mix(lower(t),upper(t),v);
          return [x,y,eyeZ(x,y,t)];
        },false);
        // The iris sits just below the lid, with a single catchlight.
        const gaze=f?s*.095:-.052;
        function iris(mat,width,height,d){
          grid(mat,res(16),3,(u,v)=>{
            const q=2*u-1,t=s*q*width+gaze,x=X+s*W*t;
            const y=upper(t)-.006-(1-v)*height*sqrt(max(0,1-q*q));
            return [x,y,eyeZ(x,y,t)+d];
          },false);
        }
        iris("iris",.404,f?.365:.294,.018);
        iris("ink",.298,f?.282:.223,.032);
        const t=gaze+s*.083,x=X+s*W*t,y=upper(t)-(f?.143:.119);
        oval("eye",x,y,eyeZ(x,y,t)+.049,.042,.042,.024,0,9);
      }
      for(let edge=0;edge<3;edge++){
        if(blink&&edge===1)continue;
        const p=[];
        for(let i=0;i<=8;i++){
          const t=i/4-1,x=X+s*W*t,y=edge===2?lower(t)-.2+.1*t*t:edge||blink?lower(t):upper(t);
          p.push([x,y,edge===2?front(x,y)+.035:eyeZ(x,y,t)+.044,edge===2?.021*(1-t*t):edge?.041-.018*t*t:(f?.08:.061)-.024*t*t]);
        }
        line(p,edge===2?"crease":"ink");
      }
      if(f)for(let j=0;j<3;j++){
        const x=X+s*W,y=upper(1);
        line([[x-s*.19,y-.03,.16+front(x,y),.067],[x+s*.12,y+.04*j,.16+front(x,y),.057],[x+s*(.45-.09*j),y+.15+.15*j,front(x,y)+.07,0]]);
      }
      const brow=f?[[.13,.59,.025],[.21,.63,.154],[.46,.73,.23],[1.4,1.05,.29],[1.96,1,.21],[2.39,.72,0]]:
        [[.145,.61,.075],[.48,.86,.49],[1.16,.93,.61],[1.98,.79,.66],[2.54,.57,.46],[2.69,.48,.05]];
      const base=part.v.length;
      sweep("hair",brow.map(([x,y,r])=>onFace(s*x*F,E+y,r,.17)),13,4,.72);
      // A few tapered hairs follow the brow rather than changing its outline.
      if(detail>=.65){
        const cols=res(13);
        for(const row of (f?[5,10,13]:[3,6,10,14])){
          const path=[];
          for(let j=0;j<4;j++){
            const i=base+(row+j)*cols;
            const a=part.v[i],b=part.v[i+(s>0?cols-1:1)],t=.22*j;
            path.push([mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)+.009,j===1||j===2?(f?.016:.024):0]);
          }
          sweep("hair",path,6,2,.58);
        }
      }
      if(!f)for(let j=0;j<5;j++){
        const x=.46+j*.43;
        sweep("hair",[onFace(s*x,E+.78,.24,.25),onFace(s*(x+.14),E+1.24-.05*j,.2,.27),onFace(s*(x+.38),E+1.57-.04*j,0,.3)],7,2);
      }
      for(const [x,y,r] of [[2.04,2.31,.056],[2.33,2.12,.053],[2.18,2.02,.04],[2.41,2.35,.038],[1.98,2.12,.031]]){
        const X=x*F*s,Y=H+y+s*.044*sin(x*24);
        oval("crease",X,Y,front(X,Y)+.014,r,r,.018,0,9,s*.86);
      }
    }
    // One continuous nose, from the tip through both wings. The underside
    // tucks inward around the nostrils without a seam across the bridge.
    const half=[[0,0,1.01,0,1.04],[.4,.008,.966,-.01,.998],
      [.73,.015,.84,-.06,.892],[.98,-.018,.68,-.14,.723],
      [1.19,-.081,.652,-.242,.703],[1.43,-.094,.57,-.292,.619],
      [1.62,-.085,.362,-.305,.422],[1.695,-.088,.18,-.305,.21],[1.717,-.09,0,-.304,0]];
    const nose=curve([...half.slice(1).reverse().map(([x,...row])=>[-x,...row]),...half],detail<.65?2:3);
    function nosePoint(x,a,offset=0){
      const j=max(1,nose.findIndex(row=>row[0]>=x)),p=nose[j-1],q=nose[j];
      const t=(x-p[0])/(q[0]-p[0]),side=abs(x)-1.01;
      const hollow=.122*falloff(side/.286)*falloff((a-2.45+.4*side)/.28);
      const y=mix(p[1],q[1],t)+cos(a)*(mix(p[2],q[2],t)-hollow+offset);
      const z=mix(p[3],q[3],t)+sin(a)*(mix(p[4],q[4],t)-hollow+offset);
      return [x*R,N+y*R,3.25*F+z*R];
    }
    grid("warm",res(40,28),nose.length-1,(u,v,i,j)=>nosePoint(nose[j][0],u*TAU));
    for(const s of S){
      grid("ink",res(10,8),res(14,10),(u,v)=>{
        const t=2*v-1,x=s*1.01+.29*t;
        return nosePoint(x,2.45-.12*t*s+.227*(2*u-1)*sqrt(max(0,1-t*t)),.019);
      },false);
      for(const [x,a,r] of [[.57,1.21,.055],[.72,1.37,.038],[.51,1.45,.033]]){
        const [px,py,pz]=nosePoint(s*x,a);
        oval("crease",px,py,pz,r,r,.021,0,9,s*.31);
      }
    }
    // Only her mouth lifts at one corner. His tusks sit level, with a
    // short, symmetric taper into each cheek.
    const mouth=[];
    for(let i=-10;i<=10;i++){
      const x=f?.055+.172*i:i*.227;
      const thickness=f?.049-.015*(i/10)**2+.006*sin(i*.27):.06-.019*(i/10)**2;
      mouth.push(onFace(x,mouthY(x),thickness,.035));
    }
    if(f){
      mouth.unshift(onFace(-1.75,mouthY(-1.665)+.024,0));
      mouth.push(onFace(1.827,mouthY(1.775)+.012,.024),onFace(1.896,mouthY(1.775)-.012,0));
    }else{
      mouth.unshift(onFace(-2.36,mouthY(-2.36),0));
      mouth.push(onFace(2.36,mouthY(2.36),0));
    }
    line(mouth);
    for(const s of S){
      const x=f?s*1.284+.047:s*1.73,y=mouthY(x),z=front(x,y);
      // A flat, closed root sits in the mouth line. Angle the shallow base
      // to follow the cheek, then taper the ivory up and slightly inward.
      const base=part.v.length;
      const tooth=curve([[0,1,0,0],[.23,.92,.026,.16],[.67,.64,.072,.34],[.9,.37,.128,.35],[1,0,.22,.31]],3);
      grid("ivory",res(16),tooth.length-1,(u,v,i,j)=>{
        const [h,r,bend,out]=tooth[j],w=f?.196:.25;
        const dx=sin(TAU*u)*r*w;
        return [x+dx-s*bend*w,y+.008+h*(f?.41:.514),z+w*(out+.73*r*cos(TAU*u))-.54*s*dx];
      });
      capRing("ivory",base,res(16));
    }
    // Hairline, layered mane and swept crown. Each strand tapers to a curved point.
    function lock(p,m="hair",shine=false){
      sweep(m,p,10,4,.79);
      if(shine&&detail>.65)line(p.map(([x,y,z,r],i)=>[x,y,z+r*.79,i===1?.047:i===2?.028:0]),"sheen");
    }
    oval("hair",0,H+3.46,-1.11,3.45*F,3.45,2.65,0,28);
    oval("hair",0,H+5.48,-.32,2.91*F,1.54,2.54,0,28);
    for(const s of S){
      for(let j=0;j<7;j++){
        const a=j*.44,c=cos(a),b=sin(a),w=F*(3.1+.21*cos(j*3)),y=H+1.42+.78*cos(j*4);
        const point=(r,h,k)=>[s*r*c,h,-.38-r*b,k];
        lock([point(2.42,H+5.54,.56),point(w,H+3.9,1.05),point(w+.2,H+2.49,.77),point(w+.83,y+.69,.36),point(w+1.34,y,0)],"hair",j===0);
        lock([point(2.51,H+3.2,.92),point(w,H+1.27,.9),point(w+.31,y-1.44,.49),point(w+.88,y-2.47,0)]);
      }
      for(let j=0;j<5;j++){
        const a=j*.56,X=s*cos(a),Z=sin(a);
        lock([[0,H+5.92,.25,.58],[X*1.6,H+6.53+.27*sin(j*5),.54-Z, .81],
          [X*3,H+6.21+.39*sin(j*4),.64-2.6*Z,.44],[X*(4.24-.27*cos(j*5)),H+5.42+.66*sin(j*4),.52-3.96*Z,0]],"hair",j===0);
      }
      lock([[.1,H+6.14,.77,.42],[s*.56,H+6.98,1,.48],[s*1.35,H+7.59,1.02,.21],[s*(2.09+s*.29),H+7.73-s*.23,.81,0]]);
      lock([[.14,H+6.59,1,.22],[s*.51,H+7.5,1.11,.113],[s*1.3,H+8-s*.15,.9,0]]);
      if(f){
        lock([[s*.07,H+6.5,1.29,.31],[s*1.16,H+6.09,1.85,.64],[s*2.19,H+5.17,1.71,.56],[s*2.71,H+3.99,1.22,.24],[s*3.25,H+3.89,.66,0]],"hair",true);
        // A continuous layer under the temple locks joins the fringe to the mane.
        lock([[s*1.48,H+6.02,.21,.62],[s*2.22,H+5.23,.43,.86],
          [s*2.52,H+4.34,.54,.87],[s*2.63,H+3.68,.69,.63],[s*2.64,H+2.87,.92,0]]);
        lock([[s*2.08,H+5.51,.97,.47],[s*2.48,H+4.61,1.01,.57],
          [s*2.57,H+3.22,1.13,.4],[s*2.24,H+1.77,1.62,.21],[s*2.44,H+.96,1.35,0]],"hair",true);
      }else{
        // Back the seam above the ear where the side lock meets the crown.
        oval("hair",s*2.65,H+4.52,.34,.54,1.09,.61,s*.23,14);
        lock([[s*2.1,H+5.79,1.06,.62],[s*2.83,H+4.72,.83,.72],[s*2.94,H+3.35,.71,.58],[s*2.64,H+1.49,1.43,.47],[s*2.93,H+.81,1.24,0]]);
      }
    }
    if(f){
      oval("hair",1.54,H+6.87,-2.15,2.41,2.26,2.16,-.31,24);
      for(let i=0;i<13;i++){
        const a=i*TAU/13,dx=cos(a),dy=sin(a),z=-1.95+sin(3*a)*1.28;
        lock([[.92,H+6,-1.75,.72],[1.56+dx*1.44,H+6.98+dy*1.54,z,.96],
          [2.07+dx*2.73,H+6.4+dy*2.68,z-.56,.58],[2.34+dx*3.34,H+5.29+dy*3.31,z-1,.21],
          [2.2+dx*3.47,H+4.59+dy*3.62,z-1.56,0]],"hair",i%3===1);
      }
      // Tuck the pin into the gathered hair at the ponytail root.
      lock([[.9,H+6.19,.46,.54],[1.36,H+7.18,.4,.96],[1.59,H+7.94,-.73,.67],[1.34,H+8.56,-1.46,0]]);
      lock([[.53,H+6.5,1,.29],[1.02,H+7.04,1.15,.38],[1.47,H+7.59,1.14,.34],
        [1.73,H+7.94,.65,.28],[1.87,H+8.23,-.24,0]]);
      const pin=t=>[1.53+t*1.59,H+7.55-t*.48,.985-t*.21+.075*t*t];
      sweep("ivory",[-1,-.78,0,.78,1].map(t=>[...pin(t),.153+.062*t**6]),14,3,1,[0,0,1],true);
      for(const s of S){
        const [x,y,z]=pin(s);
        for(const t of S)oval("ivory",x+t*.079,y+t*.19,z,.29,.282,.26);
        sweep("leather",S.map(t=>[...pin(s*.51+t*.038),.203]),12,1,1,[0,0,1],true);
      }
    }else{
      oval("beard",0,H-1.07,.74,3.52,1.62,2.08,0,32);
      for(const s of S){
        oval("beard",s*2.93,H+1.04,1.05,.71,1.88,1.07,s*.1,18);
        for(let j=0;j<6;j++){
          const y=H+2.4-j*.52;
          lock([[s*2.86,y,1.28,.39],[s*3.22,y-.57,1.58,.41],[s*(3.67+.19*sin(j)),y-.97,1.49,.27],[s*(4.32-.39*cos(j)),y-1.11,1.11,0]],"beard",j===3);
        }
      }
      for(let i=-7;i<=7;i++){
        const t=i/7,x=t*3.23,y=H-1.09+1.44*t*t+.092*cos(4*i),z=3.07-1.14*t*t;
        const tip=H-3.18+1.43*t*t+.42*sin(7*i)+.26*cos(3*i);
        lock([[x*.95,y+.69,z+.022,0],[x,y-.03,z-.25,.44],[x+.18*sin(i),y-.68,z-.42,.56],
          [x*1.04+.12,tip+.58,z-.41,.29],[x*1.15+.22*sin(i*2),tip,z-.16,0]],"beard",i%3===0);
      }
    }
    start("torso",[0,hip,0]);
    // Carry the shoulders into the neck on the same rings, under the jaw.
    const T=hip, B=T+1.55, W=f?2.68:3.54;
    // The ribcage sits just forward of the waist. Leave room above the
    // waist tie for a soft abdomen, then sweep out into the shoulder girdle.
    const chest=f?[
      [T,2.96,1.94],[B,2.58,1.79],[B+.78,2.51,1.84,0,.055],
      [B+1.56,2.74,2.04,0,.08],[B+2.45,3.16,2.32,0,.15],
      [B+3.51,3.53,2.54,0,.17],[B+4.67,3.61,2.33,0,.05],
      [B+5.75,3.56,1.96],[B+6.25,3.24,1.74],[B+6.58,2.57,1.59],
      [B+6.96,1.92,1.53,0,.02],[B+7.44,1.68,1.55,0,.07],
      [B+8.24,1.72,1.59,0,.13],[B+8.94,1.72,1.46,0,.15],[B+9.26,.04,.04]
    ]:[
      [T,3.44,2.26],[B,3.45,2.34],[B+.82,3.63,2.55,0,.19],
      [B+1.59,3.68,2.67,0,.25],[B+2.61,3.62,2.60,0,.19],
      [B+3.5,3.87,2.56,0,.055],[B+4.76,4.4,2.62],
      [B+5.95,4.73,2.38],[B+6.51,4.46,2.16],[B+6.96,3.61,1.94],
      [B+7.31,2.74,1.79,0,.025],[B+7.76,2.22,1.72,0,.08],
      [B+8.46,2.13,1.77,0,.13],[B+9,2.15,1.64,0,.16],[B+9.4,.04,.04]
    ];
    const soft=t=>Math.exp(-t*t);
    // Follow the same rib and shoulder planes with the lining and spots.
    function trunkShape([x,y,z],a){
      const h=y-B,across=abs(x),c=cos(a),front=max(0,c),back=max(0,-c);
      const ribs=soft((h-3.3)/1.4),blade=soft((h-5.22)/1.42);
      const spine=.105*soft(x/.54)*soft((h-4.15)/2.72);
      const scapula=.16*blade*soft((across-2.15)/1.04);
      const collar=.075*soft((h-5.98-.12*across)/.31)*soft((across-2.04)/1.56);
      const flank=.11*ribs*soft((across-2.54)/.86);
      let relief=collar+flank;
      if(f){
        // Carry the two rounded sides through the hide and its print.
        const round=soft((h-3.5)/1.28);
        relief+=.36*round*(soft((x-1.48)/1.16)+soft((x+1.48)/1.16));
      }else{
        const pec=Math.exp(-(((h-5.15+.06*across)/1.23)**4));
        relief+=pec*(.29+.44*(x/3.6)**2-.145*soft(x/.35));
        relief+=.084*soft((h-1.92)/1.05)*soft((across-.88)/1.24);
      }
      return [x,y,z+front*relief+back*(spine-scapula)];
    }
    const hipEdge=part.v.length,chestFirst=part.faces.length;
    const trunk=loft("skin",chest,f?32:48,3,trunkShape);
    const core=[0,B+3.5,0],skin=f?null:skinAt(core,chestFirst);
    // The hip lining stays fixed even when the lap panel swings clear.
    capRing("hide",hipEdge,res(f?32:48));
    if(!f){
      palette.areola="af5d41";
      palette.bodyHair="80442e";
      // Hold each root and tip at the same X as the torso narrows.
      const bearing=(x,y)=>Math.asin(x/trunk(PI/2,y).p[0]);
      const chestAt=(x,y)=>trunk(bearing(x,y),y);
      const backAt=(x,y)=>trunk(PI-bearing(x,y),y);
      for(const s of S){
        brush(chestAt,s,B,[
          [1.26,5.61,0,.27],[1.5,5.76,0,.36],[1.76,5.74,0,.31],[2.01,5.65,0,.23],
          [1.12,5.05,0,.27],[1.38,5.16,0,.39],[1.66,5.12,0,.32],[1.92,4.98,0,.24],
          [1.23,4.54,0,.22],[1.51,4.55,0,.28],[1.79,4.43,0,.19],
          [2.48,5.55,0,.24],[2.73,5.62,0,.32],[2.96,5.56,0,.25],
          [3.42,5.93,0,.21],[3.63,5.98,0,.29],[3.83,5.92,0,.22]
        ],.115);
        brush(backAt,s,B,[
          [1.38,5.78,0,.25],[1.63,5.84,0,.34],[1.89,5.78,0,.28],
          [1.56,5.28,0,.22],[1.83,5.24,0,.31],[2.08,5.15,0,.23],
          [2.72,5.94,0,.26],[2.96,6.02,0,.35],[3.21,5.93,0,.29],[3.45,5.79,0,.21],
          [2.99,5.45,0,.22],[3.24,5.41,0,.26],[3.46,5.31,0,.19]
        ],.105);
      }
      for(const s of S){
        // Follow the chest slope just outside the sling, keeping the relief shallow.
        const at=(x,h,lift)=>{
          const {p,n}=chestAt(s*x,B+h);
          return sum(p,mul(n,lift));
        };
        grid("areola",res(16,10),3,(u,v)=>{
          const dx=.223*v*sin(TAU*u),dy=.154*v*cos(TAU*u);
          return at(3.05+s*dx,4.53+dy,.018+.032*(1-v*v));
        });
        oval("crease",...at(3.05,4.53,.055),.085,.067,.056,0,12,s*.55);
        line([[...at(.72,3.69,.012),0],[...at(1.6,3.71,.012),.026],
          [...at(2.48,3.82,.012),.029],[...at(3.19,4.18,.012),0]],"crease");
      }
      oval("crease",...chestAt(0,B+1.24).p,.133,.089,.055);
    }
    // The hide print follows the cloth parametrically, including the slant of the neckline.
    function cloth(map,top){
      const hem=part.v.length,rows=top?24:10,edgeStart=hem+rows*64;
      grid("hide",64,rows,(u,v)=>map(u*TAU,v,0));
      if(top){
        capRing("hide",hem,64);
        // Turn the neckline in under the trim until it meets the chest.
        grid("hide",64,1,(u,v,i)=>{
          const edge=part.v[edgeStart+i];
          return v?[edge[0]*.76,edge[1]-.37,edge[2]*.76]:edge.slice();
        });
      }
      // Keep each spot anchored to its panel when the skirt folds under
      // the seated thighs. The rig reuses the grid and its diagonal.
      const spots=part.v.length,uv=[];
      for(let j=0;j<3;j++)for(let i=0;i<12;i++){
        const a=(i+j*.41+.11*sin(i*7+j))*TAU/12;
        // Keep the top row of spots below the turn over the shoulder.
        const b=.18+j*.302+.041*sin(31*i+j*7)-(top&&j===2?.09*max(0,sin(a))**8:0);
        if((i+7*j)%9===6)continue;
        grid("spot",res(13),3,(u,v)=>{
          const t=u*TAU,k=v*(1+.108*sin(3*t+i)+.125*cos(5*t-j)),dv=.128*k*cos(t);
          const angle=a+.137*k*sin(t)+.075*k*cos(t);
          if(!top)uv.push((angle/TAU+1)%1*64,(b+dv)*rows);
          return map(angle,b+dv,top?.047:.066);
        },true);
      }
      // Run the trim through the same edge the lining folds over.
      // Keep all three in one range for the rig's neckline adjustments.
      const p=[];
      for(let i=0;i<=64;i++){
        const edge=top?part.v[edgeStart+i%64]:map(i*TAU/64,0,.012);
        p.push([...edge,.048]);
      }
      const trim=part.v.length;
      sweep("rim",p,6,1);
      if(top)part.top={start:hem,end:part.v.length};
      else part.wrap={panels:[{hem,rows,spots,uv,trim,side:0}],cols:res(6),lining:part.v.length};
    }
    if(f)cloth((a,v,d)=>{
      // Roll the high side of the garment over the shoulder and down the back.
      const sa=sin(a),ca=cos(a),rise=v*(5.55+1.66*sa-.65*max(0,sa)*ca*ca),y=B+rise;
      const i=chest.findIndex(q=>q[0]>=min(y,B+7)),l=chest[i-1],h=chest[i],t=min(1,(y-l[0])/(h[0]-l[0]));
      const roll=max(0,(rise-5.76)/1.45),cap=roll**3;
      const width=rise<5.76?mix(l[1],h[1],t)+.17:3.75-.39*roll-1.54*cap;
      // Ease the front over the fullest ring of the bust. Straight
      // interpolation on either side leaves a ridge through the print.
      const crest=ca>0?ca*ca*t*(1-t):0;
      const along=i===5?t+crest:i===6?t-crest:t;
      const depth=rise<5.76?mix(l[2],h[2],along)+.18:2.14-.43*roll;
      const cloth=trunkShape([sa*(width+d*(1-cap)),y+d*cap,ca*(depth+d)+mix(l[4]||0,h[4]||0,along)],a);
      // Turn the last rows of the covered shoulder in to the actual
      // neck so the lining disappears behind the stitched edge.
      if(sa>0&&v>.88){
        const t=min(1,(v-.88)/.12)*min(1,sa*1.8);
        const {p,n}=trunk(a,y);
        return sum(mul(cloth,1-t*t),mul(sum(p,mul(n,.055+d)),t*t));
      }
      return cloth;
    },true);
    part.skirt=part.faces.length;
    const fit=hip/7;
    function skirt(a,v,d,cut=0){
      const rag=.46*cos(16*a)+.26*sin(9*a)+.21*cos(5*a);
      const fall=3.14+1.67*max(0,cos(a+.26))**8+.65*cos(2*a)+rag;
      // Round the hips and turn in below the thighs. Scale the drop below
      // the hip only, keeping the waist aligned with the leather tie.
      const side=sin(a),front=cos(a),length=fall+.6*side*side-.2*rag;
      const drop=f?length:cut||3.26+.51*front*front;
      const y=B+.02-(1-v)*drop,tuck=max(0,T-y-1.3*fit);
      const w=mix(3.77*fit,W,v*v)-.07*tuck,z=mix(2.24*fit,f?1.91:2.46,v*v)-.128*tuck;
      return [(w+d)*side,y,(z+d+.44*fit*side*side*(1-v*v))*front];
    }
    if(f)cloth(skirt,false);
    else{
      // Two hides hang from the tie, one over each thigh. They overlap
      // at the waist and separate into torn points near the bottom.
      const hems=[
        [4.35,4.94,4.76,4.32,4.48,5.06,4.54,4.11,3.7,3.98,4.29,3.65,3.33,3.07,3.54,3.79,3.27,
         3.05,3.43,3.78,3.2,3.4,3.96,3.6,3.94,4.38,4.12,3.93,4.42,4.9,4.53,4.37,4.04],
        [4.02,4.55,5.05,4.56,4.28,3.88,4.16,4.52,4.11,3.52,3.71,3.4,3.08,3.63,3.35,2.98,3.46,
         3.8,3.28,3.11,3.57,3.28,3.89,4.14,3.85,3.55,4.18,4.71,4.39,4.1,4.44,4.62,4.17]
      ];
      const panels=[];
      for(const s of S){
        const hem=hems[s<0?0:1];
        function panel(u,v,d){
          const i=min(31,Math.floor(u*32)),drop=mix(hem[i],hem[i+1],u*32-i);
          const overlap=.36*v-.059+.034*sin(v*PI);
          // Swing the outer front point into the centre gap. Fade the
          // shift out at the tie and around the hip, including the print.
          const front=cos(PI*u);
          const shift=s<0?.185*(1-v)*max(0,front)**10:0;
          const a=s*(PI*u-overlap*front)+shift;
          const fold=s<0?.155*abs(cos(a))**6:0;
          return skirt(a,v,d+fold-.045*v,drop);
        }
        const start=part.v.length,uv=[];
        grid("hide",32,12,(u,v)=>panel(u,v,0),false,s<0);
        const trim=[],rim=part.v.length;
        for(let i=12;i>0;i--)trim.push([...panel(0,i/12,.012),.043]);
        for(let i=0;i<=32;i++)trim.push([...panel(i/32,0,.012),.046]);
        for(let i=1;i<=12;i++)trim.push([...panel(1,i/12,.012),.043]);
        sweep("rim",trim,6,1);
        panels.push({hem:start,rows:12,spots:part.v.length,uv,trim:rim,side:s});
        for(let j=0;j<3;j++)for(let i=0;i<6;i++){
          const seed=i+6*(s>0)+7*j;
          if(seed===11||seed===16||seed===22)continue;
          const offset=i===0?(s<0?.51:.65):.5+.12*sin(seed*7)+(j===1?.15:-.07)*s;
          const x=(i+offset)/6;
          const y=.18+j*.302+.026*sin(31*seed+j);
          grid("spot",res(13),3,(u,v)=>{
            const a=u*TAU,k=v*(1+.108*sin(3*a+seed)+.125*cos(5*a-j));
            const px=x+(.123*sin(a)+s*.047*cos(a))*k/PI,py=y+.12*k*cos(a);
            uv.push(px*32,py*12);
            return panel(px,py,.066);
          },true,s<0);
        }
      }
      part.wrap={panels,cols:res(6),lining:part.v.length};
      // Keep the opaque lining behind the overlap, even on a long step.
      grid("hide",64,6,(u,v)=>skirt(u*TAU,.2+.8*v,-.105));
    }
    {
      // Sew an opaque return to the second ring up from the hem. Both edges
      // use identical coordinates, so walking and rolling cannot part the seam.
      grid("hide",64,6,(u,v)=>{
        const [x,y,z]=skirt(u*TAU,.2,f?0:-.105);
        return [x*v,mix(T-1.86*fit,y,v*v),z*v];
      });
    }
    part.belt=part.faces.length;
    // A narrow piece of hide cinches the two edges together. Keep the
    // closed rings under it so the lining stays sealed through the stride.
    const D=f?2.04:2.57,edge=part.v.length,cols=res(48);
    const sag=a=>-.095*sin(a)-.055*cos(2*a-.5);
    loft("rim",[[B-.245,W+.12,D-.02],[B-.2,W+.195,D+.052],
      [B+.19,W+.158,D+.052],[B+.243,W+.085,D-.016]],48,2,
      ([x,y,z],a)=>[x,y+sag(a),z]);
    capRing("rim",part.v.length-cols,cols,true);
    capRing("rim",edge,cols);
    // Two short flat ends emerge from a crossed tie on the free-hand side.
    const knot=.184,dx=(W+.16)*sin(knot),dy=B+sag(knot),dz=(D+.05)*cos(knot);
    const tie=(mat,path)=>sweep(mat,path.map(([x,y,z,r])=>
      [dx+x,dy+y,dz+z-.24*x,r]),10,3,.44,[.24,0,1],true);
    tie("rim",[[-.27,.16,-.02,.19],[.04,.03,.1,.155],
      [.34,-.24,.18,.163],[.54,-.55,.13,.146],[.7,-.79,.07,.095],[.72,-.87,.04,.028]]);
    tie("rim",[[.25,.12,-.01,.195],[0,-.04,.14,.16],
      [-.09,-.39,.2,.185],[-.21,-.89,.155,.15],[-.19,-1.21,.17,.114],[-.25,-1.34,.2,.03]]);
    tie("leather",[[-.23,-.16,.025,.146],[-.14,-.19,.225,.19],
      [.075,.04,.325,.205],[.165,.233,.19,.17],[.18,.185,-.04,.15]]);
    if(!f){
      // A continuous strip, from the low side over the shoulder and back.
      // Project each edge independently so it lies flat as the normal turns.
      const frontPath=[[-3.78,.93,0],[-3.36,1.03,1.28],[-2.53,1.29,2.18],
        [-1.18,1.91,2.81],[.18,2.73,2.88],[1.48,3.84,2.73],[2.55,5.06,2.54],
        [3.23,6.23,1.96],[3.45,7.03,1.18],[3.48,7.36,0]];
      const loop=frontPath.concat(frontPath.slice(1,-1).reverse().map(([x,y,z])=>[x,y,-z]));
      const steps=res(5,3),path=curve([loop.at(-1),...loop,loop[0],loop[1]],steps);
      const spine=path.slice(steps,-steps-1).map(([x,y,z])=>skin([x,y-3.5,z]));
      const count=spine.length;
      const rows=spine.map(({p,n},i)=>{
        const tangent=sub(spine[(i+1)%count].p,spine[(i+count-1)%count].p);
        const across=unit(cross(n,tangent));
        return [-.46,-.38,0,.38,.46].map(w=>skin(sum(sub(p,core),mul(across,w))));
      });
      const lift=(i,j,h)=>{
        const {p,n}=rows[i][j];
        return sum(p,mul(n,h));
      };
      grid("leather",count,2,(u,v,i,j)=>lift(i,j+1,j===1?.102:.092));
      for(const s of S){
        const edge=s<0?0:4;
        grid("rim",count,2,(u,v,i,j)=>j===0?lift(i,edge-s,.092):
          lift(i,edge,j===1?.075:-.025),true,s<0);
      }
      grid("leather",count,4,(u,v,i,j)=>lift(i,j,-.025),true,true);
    }
    const P=f?B+4.53:B+3.69;
    // Fit the necklace once in torso space, including the hide and cross-body strap.
    const torso=part, surface=torso.faces.filter(([i,j,k])=>{
      const a=torso.v[i],b=torso.v[j],c=torso.v[k];
      return max(a[1],b[1],c[1])>=P-1.12&&max(a[2],b[2],c[2])>0;
    });
    function chestZ(x,y){
      let depth=0;
      for(let n=0;n<surface.length;n++){
        const f=surface[n],a=torso.v[f[0]],b=torso.v[f[1]],c=torso.v[f[2]];
        const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1];
        const det=bx*cy-cx*by;
        if(abs(det)<1e-9)continue;
        const u=((x-a[0])*cy-(y-a[1])*cx)/det,v=(bx*(y-a[1])-by*(x-a[0]))/det;
        if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)depth=max(depth,a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]));
      }
      return depth;
    }
    const slope=(chestZ(0,P+.82)-chestZ(0,P-.82))/1.64;
    let base=0;
    for(let j=-6;j<=6;j++)for(let i=-6;i<=6;i++){
      if(i*i+j*j>41)continue;
      base=max(base,chestZ(i/6,P+j/6)-j*slope/6);
    }
    const seat={base:base+.035,slope};
    const bail=max(seat.base+slope+.11,chestZ(0,P+.98)+.125);
    for(const s of S){
      const reach=f?1.91:2.41,cord=[];
      for(let j=0;j<=6;j++){
        const angle=j*PI/12;
        cord.push([s*reach*sin(angle),H+.56,-1.87*cos(angle),.078]);
      }
      for(let j=0;j<=26;j++){
        const t=j/26,x=s*reach*(1-.19*t-.81*t*t),y=mix(H+.32,P+.98,t);
        // Sample across the cord's width, including raised trim and animal spots.
        const z=max(chestZ(x,y),chestZ(x-.083,y),chestZ(x+.083,y),chestZ(x,y-.08))+.113;
        cord.push([x,y,max(z,bail-max(0,1-t)*3),.078]);
      }
      // Smooth the approach to raised seams without losing surface clearance.
      for(let j=cord.length-2;j>=7;j--)cord[j][2]=max(cord[j][2],cord[j+1][2]-.21);
      for(let j=8;j<cord.length;j++)cord[j][2]=max(cord[j][2],cord[j-1][2]-.21);
      sweep("rim",cord,9,2);
    }
    hoop("gold",0,P+.93,bail,.17,.231,.075);
    const A=f?4.02:5.02, L=f?1.64:1.91, K=f?.87:1, handY=shoulder-9.18*K;
    for(const s of S){
      const side=s<0?"R":"L",x=s*L,leg=f?.89:1;
      start("leg"+side,[x,T,0]);
      // Keep a continuous kneecap across the V2 cut at 4.18. The
      // inner quad ends lower than the outer one. The calf tapers into
      // the Achilles behind a much straighter shin.
      const legSkin=loft("skin",[
        [.48,.87,.91,.22,-.03],[1.08,1.04,1.01,.22,-.07],
        [1.56,1.00,1.02,.21,-.08],[2.11,1.16,1.19,.205,-.15],
        [2.75,1.37,1.33,.19,-.195],[3.04,1.41,1.375,.185,-.19],[3.39,1.41,1.34,.18,-.13],
        [3.82,1.33,1.29,.18,.015],[4.18,1.35,1.31,.18,.10],
        [4.57,1.42,1.39,.16,.12],[5.17,1.63,1.53,.125,.1],
        [5.98,1.79,1.68,.07,.045],[6.71,1.87,1.78,0,0],
        [7.9,1.81,1.79,0,0],[8.58,.01,.01,0,0]
      ].map(([y,w,r,dx,z])=>[y*T/7.9,w*leg,r*leg,x+s*dx,z]),24,2,([vx,vy,vz],a)=>{
        const h=vy*7.9/T,out=s*sin(a),front=max(0,cos(a)),rear=max(0,-cos(a));
        const quad=soft((h-5.27-.41*out)/.78);
        const calf=soft((h-2.97-.21*out)/.68);
        const ankle=soft((h-1.24+.12*out)/.27);
        const knee=soft((h-4.18)/.54);
        const width=.11*quad*front+.12*calf*rear+.083*ankle*out*out;
        const shin=.105*soft((h-2.68)/1.06)*front**7;
        const cap=.32*knee*front**4;
        return [vx+s*out*width*leg,vy,vz+leg*(cap+shin+.11*quad*front-.11*calf*rear)];
      });
      if(!f)brush(legSkin,s,3.4,[
        [.49,-.14,.078,.26],[.64,-.05,.094,.37],[.81,-.09,.085,.28],
        [.23,-.72,.043,.24],[.39,-.62,.06,.32],[.57,-.71,.051,.22],
        [1.23,-.32,.04,.22],[1.4,-.36,.065,.3],[1.57,-.5,.037,.2],
        [2.28,-.36,.045,.26],[2.46,-.28,.062,.33],[2.64,-.4,.04,.24],
        [2.59,-.89,.053,.24],[2.76,-.94,.05,.2]
      ]);
      part.foot=part.faces.length;
      // A rounded heel, a raised inner arch and a broad ball. The top
      // of the instep runs back into the ankle as the foot rises.
      const sole=x+s*.24*leg;
      loft("skin",[[0,0,0,.56],[.008,.82,1.31,.56],[.055,1.265,1.86,.55],[.29,1.45,2.045,.57],
        [.57,1.43,1.94,.52],[.81,1.29,1.67,.34],[1.13,1.13,1.35,.18],
        [1.43,.975,1.085,.06],[1.72,.76,.82,-.04],[1.93,.31,.41,-.07]]
        .map(([y,w,d,z])=>[y*leg,w*leg,d*leg,sole,z*leg]),32,2,([vx,vy,vz],a)=>{
          const c=cos(a),out=s*sin(a),front=max(0,c),low=max(0,1-vy/(1.55*leg));
          // Lift only the medial edge, returning to one common point
          // at the sole centre and keeping heel and ball on the floor.
          const inner=max(0,-s*(vx-sole)/(1.45*leg));
          const arch=inner*soft((vz/leg-.34)/.83);
          const width=1+low*(.26*c+.53*front*front)-.245*arch;
          const instep=soft((vy/leg-1.01)/.43)*front**3;
          return [sole+(vx-sole)*width,vy+leg*(.255*arch*low+.062*instep),
            vz+leg*(.5*low*front*out*out+.115*instep)];
        });
      part.toes=part.faces.length;
      // Offset from the sole, depth, width and length. The outside toes step
      // back along the ball and all four roll together on the V2 joint.
      const round=t=>Math.sign(t)*abs(t)**.8;
      for(const [dx,z,r,len] of [[-1.025,2.535,.535,.81],[-.102,2.55,.439,.735],[.641,2.435,.373,.644],[1.219,2.235,.312,.545]]){
        grid("skin",res(16),res(10),(u,v)=>{
          const a=TAU*u,b=PI*(v-.5),t=round(cos(a)*cos(b));
          const rise=1+round(sin(b)),pad=1-.09*t*t;
          return [sole+leg*(s*(dx-.045*t)+r*pad*round(sin(a)*cos(b))),
            leg*(r*.82*rise*(1-.14*t)+.052*max(0,t)**3),leg*(z+len*t)];
        });
      }
      const X=s*A,Y=shoulder,el=Y-4.38*K,ex=X+s*1.16*K,hx=ex+s*.21*K;
      start("arm"+side,[X,Y,0]);
      // Each cross section has a front and a back depth. The biceps
      // peaks above mid-arm and the triceps carries farther down the back.
      const upper=part,segments=28;
      // Shoulder, upper arm and elbow share a continuous silhouette.
      // Keep the biceps below the shoulder line even at its fullest point.
      const profile=f?[
        [-2.98,1.28,.87,1.19,1.55],[-2.52,1.34,.73,1.33,1.54],
        [-1.96,1.39,.55,1.41,1.50],[-1.42,1.43,.38,1.43,1.49],
        [-.91,1.53,.21,1.52,1.56],[-.26,1.67,.01,1.66,1.61],
        [.42,1.54,-.2,1.54,1.48],[.97,1.13,-.44,1.13,1.12],
        [1.25,.64,-.63,.67,.65],[1.34,.05,-.72,.06,.06]
      ]:[
        [-2.98,1.47,.87,1.39,1.78],[-2.55,1.54,.74,1.585,1.81],
        [-2.03,1.58,.58,1.69,1.79],[-1.62,1.60,.46,1.66,1.75],
        [-1.28,1.64,.34,1.645,1.73],[-.86,1.72,.18,1.76,1.75],
        [-.26,1.83,.01,1.845,1.79],[.42,1.66,-.2,1.67,1.59],
        [.98,1.2,-.44,1.19,1.16],[1.29,.66,-.63,.69,.66],[1.38,.05,-.72,.06,.06]
      ];
      const armSkin=loft("skin",profile.map(([y,w,dx,front,back])=>
        [Y+K*y,w*K,(front+back)*.5*K,X+s*dx*K,(front-back)*.5*K]),segments,3,([x,y,z],a)=>{
        const down=(Y-y)/K,out=s*sin(a),front=cos(a);
        const muscle=Math.exp(-(((down-1.93)/.74)**2));
        // Carry the deltoid lower on the outside and round the outer head
        // of the triceps behind it. Keep the separation shallow.
        const cap=Math.exp(-(((down-.61)/.84)**2))*max(0,out)**3;
        const fullness=K*(f?.42:.88);
        return [x+s*fullness*(.15*cap+muscle*(.044*max(0,-front)*out-.05*front)),
          y,z-fullness*.13*muscle*out*front*front];
      });
      // Raising the rifle exposes the small end ring behind the shoulder.
      capRing("skin",part.v.length-res(segments),res(segments),true);
      if(!f)brush(armSkin,s,Y,[
        [.48,-.13,.134,.22],[.63,-.07,.15,.35],[.82,-.12,.114,.28],
        [.77,-.68,.098,.24],[.94,-.6,.109,.33],[1.12,-.68,.082,.24],
        [.32,-1.53,.077,.25],[.49,-1.46,.097,.34],[.67,-1.61,.071,.21],
        [1.43,-1.96,.062,.27],[1.63,-2.04,.044,.21],
        [1.99,-.38,-.089,.23],[2.16,-.31,-.112,.29],[2.32,-.4,-.106,.23],
        [2.27,-1.31,-.065,.29],[2.45,-1.39,-.061,.21]
      ]);
      start("forearm"+side,[ex,el,-.39*K],"arm"+side);
      const grip=f?s>0:s<0;
      // Narrow both wrists before the heel of the hand. Leave the
      // grip and wrist joint centres fixed for the weapon sockets.
      const wrist=carry&&!grip?[[-5.16,.37,.46,.21,1.31],[-4.75,.60,.69,.21,1.28]]:
        [[-5,.62,.7,.2,1.32],[-4.75,.65,.73,.21,1.28]];
      wrist.push([-4.34,.74,.825,.21,1.11],[-3.82,.91,.96,.21,.89]);
      // Meet the first upper-arm ring exactly. The elbow stays broad
      // across the joint with a softer inner crease and a longer rear point.
      const forearm=[
        [-3.16,f?1.055:1.09,f?1.075:1.11,.21,.62],
        [-2.05,f?1.20:1.30,f?1.19:1.27,.18,.2],
        [-1.42,f?1.22:1.33,f?1.2:1.29,.14,-.018],
        [-.84,f?1.21:1.32,f?1.19:1.28,.10,-.20],[-.36,f?1.19:1.30,f?1.18:1.27,.05,-.325],
        [0,f?1.18:1.28,f?1.18:1.275,0,-.38],[.43,f?1.19:1.31,f?1.19:1.30,-.08,-.35],
        [.91,f?1.23:1.39,f?1.26:1.44,-.18,-.265],
        [1.4,profile[0][1],(profile[0][3]+profile[0][4])*.5,-.29,(profile[0][3]-profile[0][4])*.5]
      ];
      const foreSkin=loft("skin",[...wrist,...forearm]
        .map(([y,w,d,dx,z])=>[el+K*y,w*K,d*K,ex+s*dx*K,z*K]),segments,3);
      const end=part.v.length,cols=res(segments);
      part.elbow={end,cols};
      for(let i=0;i<cols;i++){
        const j=end-cols+i;
        part.v[j]=upper.v[i].slice();
        part.n[j]=upper.n[i].slice();
      }
      if(!f)brush(foreSkin,s,el,[
        [.27,-1.31,.138,.26],[.44,-1.16,.18,.39],[.66,-1.15,.156,.32],
        [.83,-1.32,.135,.23],[.76,-1.82,.14,.28],[.96,-1.77,.112,.22],
        [.23,-2.32,.106,.22],[.43,-2.24,.137,.32],[.62,-2.38,.089,.21],
        [1.26,-1.58,.086,.27],[1.45,-1.71,.072,.23],[1.36,-2.09,.065,.22],
        [1.95,-1.24,-.094,.24],[2.14,-1.2,-.112,.35],[2.34,-1.32,-.114,.24],
        [2.32,-1.9,-.087,.23],[2.53,-1.81,-.119,.31],[2.71,-1.93,-.087,.21],
        [1.91,-2.63,-.059,.22],[2.11,-2.71,-.067,.18]
      ]);
      part.elbow.weights=part.v.map(v=>bendWeight((v[1]-el)/K));
      if(!carry)continue; // Neutral arms for the studio. Hands come from the posed mesh.
      const y=handY,z=1.31*K;
      start("fingers"+side,[hx,y,z],"forearm"+side);
      const axis=unit([-s*.81,-1,-1.31]),front=unit([0,-1.31,1]),right=cross(front,axis);
      const center=sum([hx,y,z],mul(front,1.29*K));
      const place=(t,u,v)=>sum(center,sum(mul(axis,t),sum(mul(right,u),mul(front,v))));
      const spread=.42,ct=cos(spread),st=sin(spread),size=f?1:1.14;
      const hand=handSurface(grip,detail,f);
      for(const [a,b,d] of hand.v){
        part.v.push(grip?place(a*K*size,s*b*K*size,d*K*size):
          [hx+s*K*size*(a*ct-d*st),y+b*K*size,z+K*size*(a*st+d*ct)]);
        part.n.push([0,0,0]);
      }
      for(const [i,j,k] of hand.faces){
        const [a,b,c]=s<0?[i,k,j]:[i,j,k];
        const v=part.v,n=cross(sub(v[b],v[a]),sub(v[c],v[a]));
        for(const ix of [a,b,c])part.n[ix]=sum(part.n[ix],n);
        part.faces.push([a,b,c,"skin"]);
      }
      part.n=part.n.map(unit);
      if(!grip)continue;
      start("club",center,"fingers"+side);
      // Keep the same axis along the whole log. Only the cross section changes.
      const length=f?8.04:8.74,handle=K*size;
      const low=-1.66*handle,high=2.7*K;
      const rows=[[-1.92*handle,0],[-1.86*handle,.59*K],[low-.06*K,.63*K],[low,.47*K],
        [high,.49*K],[high+.04*K,.60*K],[.42*length,.72],[.53*length,.87],
        [.68*length,1.06],[.82*length,1.21],[.884*length,1.23],
        [.932*length,1.15],[.969*length,.91],[.992*length,.51],[length,0]];
      function logPoint(t,a,r){
        const q=max(0,(t/length-.31)/.69);
        const v=r*(1+q*(.047*sin(4*a)+.039*cos(6*a)));
        // The head exits on the thumb side. Reverse the ring winding with the axis.
        return place(-t,-v*sin(a),v*cos(a));
      }
      function wood(t){
        const i=rows.findIndex(k=>k[0]>=t),a=rows[i-1],b=rows[i];
        return mix(a[1],b[1],(t-a[0])/(b[0]-a[0]));
      }
      function band(mat,t,r,t1,r1){
        grid(mat,16,1,(u,v)=>logPoint(v?t:t1,u*TAU,v?r:r1));
      }
      for(let j=0;j<rows.length-1;j++)band("wood",...rows[j],...rows[j+1]);
      // Recess the wood under one continuous leather strip. The worn lip
      // rides just above the next turn, keeping the existing grip radius.
      const turns=8;
      function strip(mat,edge,r,next,r1){
        grid(mat,(turns+1)*16,1,(u,v)=>{
          const a=u*(turns+1),turn=a+(v?edge:next)-1;
          if(turn<=0)return logPoint(low,a*TAU,.52*K);
          if(turn>=turns)return logPoint(high,a*TAU,.57*K);
          const t=mix(low,high,turn/turns),flare=max(0,(t/K-1.5)/1.2);
          return logPoint(t,a*TAU,K*((v?r:r1)+.054*flare));
        },false);
      }
      strip("wrapSeam",0,.523,.08,.534);
      strip("wrap",.08,.534,.88,handleRadius);
      strip("wrapEdge",.88,handleRadius,.96,.55);
      strip("wrapSeam",.96,.55,1,.523);
      // Tuck the cut ends under narrow leather bindings.
      for(const [t,dir,r] of [[low,1,.59],[high,-1,.64]]){
        function lip(mat,x,r0,y,r1){
          const a=t+dir*x*K,b=t+dir*y*K;
          if(dir>0)band(mat,a,r0*K,b,r1*K);
          else band(mat,b,r1*K,a,r0*K);
        }
        lip("wrapEdge",-.035,r-.056,.015,r);
        lip("wrap",.015,r,.16,r);
        lip("wrapSeam",.16,r,.20,r-.08);
      }
      for(let i=0;i<16;i++){
        const path=[];
        for(let j=0;j<=7;j++){
          const t=(.334+.08*j+.02*sin(i*6.9))*length,a=i*TAU/16+.039*sin(1.5*j+i);
          path.push([...logPoint(t,a,wood(t)*.994),j&&j<7?(t<.35*length?.018:.034):0]);
        }
        line(path,i%3?"grain":"bark");
      }
      for(const [a,q,r] of [[s*1.28,.68,.26],[-s*1.19,.84,.23],[.28,.76,.22],[2.86,.61,.22]]){
        const t=q*length,end=wood(t)+.34;
        const nub=(d,h,w)=>[...logPoint(t+h,a,d),w];
        sweep("grain",[nub(.48,0,r*1.5),nub(end-.14,-.28,r),nub(end,-.36,r*.94)],8,1);
        sweep("wood",[nub(end,-.36,r*.94),nub(end+.018,-.37,0)],8,1);
      }
      // Lift the forearm as a unit. The wrist and club travel with it.
      const elbow=[ex,el,-.39*K],c=cos(.52),b=sin(.52);
      const lift=([x,y,z])=>[x,y*c+z*b,z*c-y*b];
      // The studio attaches the log at the grip, with its head along local +Y.
      part.gripAxes=[lift(right),lift(mul(axis,-1)),lift(front)];
      const point=p=>sum(elbow,lift(sub(p,elbow)));
      for(const p of parts.slice(-3)){
        if(p.elbow){bendElbow(p,-.52,0);continue;}
        p.v=p.v.map(point);p.n=p.n.map(lift);p.pivot=point(p.pivot);
      }
    }
    return {parts,palette,hip,shoulder,armX:A,legX:L,scale:K,female:f,seat};
  }
  // The right hand in the pistol grip frame. Only the index opens.
  make.triggerHand=(slim,detail)=>{
    const {v,faces}=handSurface(true,detail,slim,true);
    return {v,faces,roll:triggerRoll,pitch:indexPitch,reach:triggerReach};
  };
  // Map every LifeHash cell onto the cut itself. Front and back share the
  // same outer edge so the pattern continues over the bevel without a seam.
  make.stone=(identity,f,seat)=>{
    if(typeof identity!=="string"||!/^(?:(?:gh|x|sample):[1-9][0-9]{0,19}|(?:obl|character):[^\s]+)$/.test(identity))throw Error("Expected a namespaced Ooga identity");
    return make.cutStone(scope.BL.lifehash.make("obl/stone/v1/"+identity),f,seat);
  };
  // The same full-resolution stone on a wooden door sign. Its girdle
  // passes through the wood with the two bevels proud of opposite faces.
  make.cutStone=({colors:rgb,hash},f,seat)=>{
    const through=seat.through||0;
    const P=f?13.08:13.14,{base:Z,slope,vertical=1}=seat;
    const verts=[],faces=[];
    const cut=Array.from({length:8},(_,i)=>.94+parseInt(hash.slice(2*i,2*i+2),16)/2050);
    function point(x,y,side){
      const u=x-16,v=16-y,h=abs(u),k=abs(v),r=max(h,k);
      const sx=Math.sign(u),sy=Math.sign(v);
      const corner=min(h,k)*.754*cut[sy>0?(sx>0?1:3):(sx>0?7:5)];
      const X=sx*(corner+(r-k)*cut[sx>0?0:4])/16;
      const height=sy*(corner+(r-h)*cut[sy>0?2:6])/16;
      const Y=height*vertical+.93*(1-vertical); // Pivot at the hoop.
      const bevel=r<11?1-.012*r:.176*(16-r);
      return [X,P+Y,Z+slope*Y+(side>0?.27:f?-.145:-.43)*bevel];
    }
    // Two indexed grids share corners between adjacent cells. Colour is
    // per face, preserving the full LifeHash resolution at the bevels.
    for(const side of [1,-1])for(let y=0;y<=32;y++)for(let x=0;x<=32;x++){
      const [px,py,pz]=point(x,y,side);
      if(through)verts.push(px,py-P,side*(through+abs(pz)));
      else verts.push(px,py-(f?7:7.9),pz);
    }
    for(let y=0;y<32;y++)for(let x=0;x<32;x++){
      const p=(32*y+x)*3,color=[rgb[p],rgb[p+1],rgb[p+2]];
      for(let side=0;side<2;side++){
        const d=side*1089+33*y+x,a=d+33,b=a+1,c=d+1;
        const [i,j,k,l]=x===y?[b,c,d,a]:[a,b,c,d];
        faces.push({i:side?[i,k,j]:[i,j,k],color,emissive:.72},
          {i:side?[i,l,k]:[i,k,l],color,emissive:.72});
      }
    }
    if(through){
      const join=(a,b)=>faces.push({i:[a,b,b+1089,a+1089],color:faces[0].color,emissive:.3});
      for(let i=0;i<32;i++){
        join(i,i+1);join(32+i*33,65+i*33);
        join(1088-i,1087-i);join(1056-i*33,1023-i*33);
      }
    }
    return {verts,faces,lines:[],glassOpacity:.82,glassGrazing:.45,castShadow:false};
  };
  scope.BL.oogaSculpt=make;
})(window);
