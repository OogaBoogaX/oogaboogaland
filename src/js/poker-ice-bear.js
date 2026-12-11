// The terrace's Ursus Glacialis. Build the crouching cast once in its local frame.
// Both renderers and the rotating walk surface share the same carved volume.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,rgb=BL.math.hexToRgb,radius=BL.pokerFloor.MEDALLIONS[0].r,scale=2.54;
  const model=M.variants(lite=>{
    const step=lite?.052:.026,ox=-.988,oy=.22,oz=-1.066;
    const nx=Math.ceil(1.976/step)+1,ny=Math.ceil(2.20/step)+1,nz=Math.ceil(2.44/step)+1;
    const field=new Float32Array(nx*ny*nz).fill(1);
    // Limit each cut or mass to the cells in its own bounding box.
    const stamp=(lo,hi,blend,cut,distance)=>{
      const pad=blend+step*2;
      const start=(v,origin)=>Math.max(0,Math.floor((v-pad-origin)/step));
      const end=(v,origin,n)=>Math.min(n-1,Math.ceil((v+pad-origin)/step));
      const x0=start(lo[0],ox),x1=end(hi[0],ox,nx),y0=start(lo[1],oy),y1=end(hi[1],oy,ny);
      const z0=start(lo[2],oz),z1=end(hi[2],oz,nz);
      for(let j=y0;j<=y1;j++){
        const y=oy+j*step;
        for(let k=z0;k<=z1;k++){
          const z=oz+k*step,base=nx*(j+ny*k);
          for(let i=x0;i<=x1;i++){
            const old=cut?-field[base+i]:field[base+i],d=distance(ox+i*step,y,z);
            const h=Math.max(0,blend-Math.abs(old-d)),v=Math.min(old,d)-h*h/(4*blend);
            field[base+i]=cut?-v:v;
          }
        }
      }
    };
    const ellipsoid=(x,y,z,a,b,c)=>{
      const u=x/a,v=y/b,w=z/c,k=Math.sqrt(u*u+v*v+w*w);
      return k>0?k*(k-1)/Math.sqrt(u*u/(a*a)+v*v/(b*b)+w*w/(c*c)):-Math.min(a,b,c);
    };
    const oval=(x,y,z,a,b,c,blend=.06,cut=false)=>{
      stamp([x-a,y-b,z-c],[x+a,y+b,z+c],blend,cut,(px,py,pz)=>ellipsoid(px-x,py-y,pz-z,a,b,c));
    };
    const limb=(a,b,r,s,blend)=>{
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy,dz);
      const ux=dx/len,uy=dy/len,uz=dz/len,slope=(r-s)/len,side=Math.sqrt(1-slope*slope);
      stamp(a.map((v,i)=>Math.min(v-r,b[i]-s)),a.map((v,i)=>Math.max(v+r,b[i]+s)),blend,false,(x,y,z)=>{
        x-=a[0];y-=a[1];z-=a[2];
        const along=x*ux+y*uy+z*uz,perp=Math.sqrt(Math.max(0,x*x+y*y+z*z-along*along));
        const tangent=along-perp*slope/side;
        if(tangent<0)return Math.sqrt(x*x+y*y+z*z)-r;
        if(tangent>len)return Math.hypot(perp,along-len)-s;
        return perp*side+along*slope-r;
      });
    };
    // The hind paws and folded haunches support the forward weight of the shoulders.
    const claws=M.geometry(),features=M.geometry();
    const sweep=(g,points,color,axis=[1,0,0])=>BL.pokerBull.detail(g,points,rgb(color),axis,lite?2:4,lite?6:10);
    for(const side of [-1,1]){
      const x=.35*side;
      oval(x,.48,-.17,.17,.09,.30);
      limb([x,.55,-.38],[side*.38,.79,-.12],.13,.20,.10);
      limb([side*.38,.79,-.12],[side*.31,1.06,-.50],.20,.34,.14);
      for(let i=-2;i<=2;i++){
        const u=x+i*.065,z=.09-Math.abs(i)*.026;
        oval(u,.465,z-.013,.041,.052,.068,.022);
        sweep(claws,[[u,.45,z,.029,.029],[u,.435,z+.082,.017,.017],[u,.407,z+.132,.002,.002]],"#c4e4ee");
      }
    }
    limb([0,1.05,-.45],[0,1.55,.2],.47,.5,.2);
    oval(0,1.15,-.12,.46,.4,.5,.15);
    oval(0,1.92,-.05,.46,.28,.42,.18);
    for(const side of [-1,1])oval(side*.24,1.65,.18,.30,.32,.34,.15);
    limb([0,1.7,.25],[0,1.88,.55],.42,.33,.12);

    // Short, wide skull, flared cheeks and dropped jaw. Cut the mouth and sockets
    // before fitting the crystal teeth so the gaps stay open at either resolution.
    oval(0,1.96,.68,.31,.27,.30,.08);
    for(const side of [-1,1])oval(side*.2,1.88,.68,.15,.17,.17,.08);
    limb([0,1.98,.85],[0,1.99,1.12],.155,.10,.07);
    limb([0,1.82,.78],[0,1.60,.98],.12,.075,.06);
    for(const side of [-1,1]){
      oval(side*.12,2.10,.86,.10,.045,.08,.05);
      oval(side*.24,2.20,.58,.085,.08,.045,.05);
      oval(side*.24,2.205,.618,.047,.049,.028,.013,true);
    }
    oval(0,2.03,1.17,.072,.05,.045,.03);
    oval(0,1.8,.93,.09,.10,.21,.03,true);
    for(const side of [-1,1]){
      oval(side*.135,2.06,.90,.032,.024,.030,.015,true);
      sweep(features,[[side*.127,2.056,.876,.013,.012],[side*.135,2.060,.897,.023,.015],[side*.14,2.064,.912,.01,.008]],"#6393aa");
      sweep(features,[[side*.033,2.043,1.196,.012,.009],[side*.041,2.045,1.208,.014,.01],[side*.048,2.047,1.211,.004,.004]],"#6999ac");
      sweep(claws,[[side*.066,1.92,1.08,.024,.024],[side*.065,1.86,1.089,.017,.016],[side*.063,1.79,1.09,.003,.003]],"#e3f4f7");
      sweep(claws,[[side*.055,1.62,.96,.021,.021],[side*.055,1.69,.98,.014,.014],[side*.055,1.76,.985,.003,.003]],"#d5ecf2");
      sweep(claws,[[side*.026,1.90,1.11,.013,.013],[side*.026,1.85,1.115,.003,.003]],"#d6edf2");
    }

    // Align each palm to the forearm. The five digits fan across its own plane,
    // with the claws hooking down from the reaching paw and back under the low one.
    const unit=v=>{const len=Math.hypot(...v);return v.map(x=>x/len);};
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const arm=(shoulder,elbow,wrist,face)=>{
      limb(shoulder,elbow,.27,.19,.13);
      limb(elbow,wrist,.19,.135,.08);
      const up=unit(wrist.map((v,i)=>v-elbow[i])),along=dot(face,up);
      const forward=unit(face.map((v,i)=>v-up[i]*along));
      const side=up.map((v,i)=>up[(i+1)%3]*forward[(i+2)%3]-up[(i+2)%3]*forward[(i+1)%3]);
      const at=(x,y,z)=>wrist.map((v,i)=>v+x*side[i]+y*up[i]+z*forward[i]);
      const center=at(0,.07,0);
      stamp(center.map(v=>v-.16),center.map(v=>v+.16),.06,false,(x,y,z)=>{
        x-=center[0];y-=center[1];z-=center[2];
        return ellipsoid(x*side[0]+y*side[1]+z*side[2],x*up[0]+y*up[1]+z*up[2],
          x*forward[0]+y*forward[1]+z*forward[2],.16,.13,.10);
      });
      for(let i=-2;i<=2;i++){
        const x=i*.062,y=.16-Math.abs(x)*.5;
        oval(...at(x,y,.02),.045,.045,.045,.03);
        sweep(claws,[[...at(x,y+.015,.02),.037,.039],[...at(x,y+.086,.024),.031,.032],
          [...at(x,y+.1425,.038),.024,.024],[...at(x,y+.184,.074),.014,.014],
          [...at(x,y+.21,.128),.002,.002]],"#d0eaf4",side);
      }
    };
    arm([-.44,1.62,.18],[-.58,1.22,.52],[-.48,1.42,.92],[0,-1,.2]);
    arm([.46,1.58,.14],[.64,1.08,.36],[.62,.78,.72],[0,-1,0]);
    // Plane both soles at the same height before extracting the skin. Read the
    // occupied spans of each vertical column so a walker can pass under a paw.
    const soleY=.405,columns=new Uint32Array(nx*nz+1),edges=[];
    for(let k=0;k<nz;k++)for(let i=0;i<nx;i++){
      const column=i+nx*k;
      columns[column]=edges.length;
      let prev=1;
      for(let j=0;j<ny;j++){
        const at=i+nx*(j+ny*k),y=oy+j*step;
        const d=field[at]=Math.max(field[at],soleY-y);
        if((prev<0)!==(d<0))edges.push(y-step+step*prev/(prev-d));
        prev=d;
      }
    }
    columns[nx*nz]=edges.length;
    const spans=Float32Array.from(edges);
    const skin=BL.pokerBull.surface(field,nx,ny,nz,ox,oy,oz,step,rgb("#89c0d2"));
    skin.smooth=true;
    // Keep the same signed distances for the camera and the optical atlas, one byte per cell.
    const distances=new Int8Array(field.length);
    for(let i=0;i<field.length;i++)distances[i]=Math.max(-127,Math.min(127,Math.round(field[i]*200)));
    // Trilinear sampling keeps the fade continuous across the cell boundaries as the bear turns.
    const depthAt=(x,y,z)=>{
      x=(x-ox)/step;y=(y-oy)/step;z=(z-oz)/step;
      if(x<0 || y<0 || z<0 || x>=nx-1 || y>=ny-1 || z>=nz-1)return 0;
      const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),a=i+nx*(j+ny*k),b=a+nx*ny;
      x-=i;y-=j;z-=k;
      const d0=(1-y)*((1-x)*distances[a]+x*distances[a+1])+y*((1-x)*distances[a+nx]+x*distances[a+nx+1]);
      const d1=(1-y)*((1-x)*distances[b]+x*distances[b+1])+y*((1-x)*distances[b+nx]+x*distances[b+nx+1]);
      return -((1-z)*d0+z*d1)*.005;
    };
    if(!lite && typeof CanvasRenderingContext2D!=="undefined"){
      const columns=Math.ceil(Math.sqrt(nz)),canvas=document.createElement("canvas");
      canvas.width=nx*columns;canvas.height=ny*Math.ceil(nz/columns);
      const ctx=canvas.getContext("2d"),image=ctx.createImageData(canvas.width,canvas.height);
      for(let k=0;k<nz;k++)for(let j=0;j<ny;j++){
        let pixel=4*((Math.floor(k/columns)*ny+j)*canvas.width+(k%columns)*nx);
        for(let i=0;i<nx;i++,pixel+=4){
          image.data[pixel]=128+distances[i+nx*(j+ny*k)];
          image.data[pixel+3]=255;
        }
      }
      ctx.putImageData(image,0,0);
      skin.imageSurface={canvas,rect:[0,0,1,1],smooth:true,curve:[-4,step,columns],
        atlasMin:[ox,oy,oz],atlasMax:[nx,ny,nz],version:1};
    }
    claws.smooth=features.smooth=true;
    for(const g of [skin,claws,features]){
      g.carvedIce=true;g.glassGrazing=.70;g.glassOpacity=g===skin?.74:.69;
    }
    return {meshes:[skin,claws,features].map(BL.pokerMarble.staticMesh),depthAt,soleY,ox,oz,nx,nz,step,columns,spans};
  });
  const build=(deck,add,lite,z)=>{
    const pedestal=add(deck,null,0,0,z),n=lite?24:56;
    const course=(profile,color,segments=n)=>{
      const g=M.lathe({profile,color,segments});
      g.carvedIce=true;g.glassOpacity=.80;g.glassGrazing=.54;
      add(pedestal,BL.pokerMarble.staticMesh(g));
    };
    course([[0,.012],[radius-.10,.012],[radius,.08],[radius,.16],[radius-.13,.22]],"#4c829a");
    course([[radius-.13,.22],[radius-.16,.27],[radius-.08,.33],[radius-.08,.47],[radius-.19,.54],[0,.54]],"#a4ccda",lite?16:32);
    const cast=model(lite),mount=add(pedestal,null,0,.54-cast.soleY*scale,-.16);
    mount.scale.x=mount.scale.y=mount.scale.z=scale;
    for(const mesh of cast.meshes)add(mount,mesh);
    const quote=BL.pokerHall.floatingQuote(deck,0,6.36,z);
    let cosine=1,sine=0;
    // World-space heights. A finite head asks whether the body intersects the
    // casting above stepping height. Ground queries consider only reachable tops.
    const surfaceAt=(x,worldZ,feet,head=-Infinity)=>{
      const dz=worldZ-z;
      if(Math.abs(x)>4 || Math.abs(dz)>4)return -Infinity;
      const lx=cosine*x-sine*dz,lz=sine*x+cosine*dz,base=deck.position.y;
      const r=Math.hypot(lx,lz),stepTop=feet+BL.pilot.WALK.step;
      const platform=r<=radius-.19?.54:r<=radius-.08?.47+.07*(radius-.08-r)/.11:
        r<=radius?.16+.06*(radius-r)/.13:-Infinity;
      let top=base+platform;
      if(top>stepTop){if(head>base)return Infinity;top=-Infinity;}
      const i=Math.round((lx/scale-cast.ox)/cast.step),k=Math.round(((lz-mount.position.z)/scale-cast.oz)/cast.step);
      if(i<0 || k<0 || i>=cast.nx || k>=cast.nz)return top;
      const column=i+k*cast.nx,origin=base+mount.position.y;
      for(let j=cast.columns[column];j<cast.columns[column+1];j+=2){
        const hi=origin+scale*cast.spans[j+1];
        if(hi<=stepTop)top=Math.max(top,hi);
        else if(origin+scale*cast.spans[j]<head)return Infinity;
      }
      return top;
    };
    // Find the nearest ice exit in each world direction for the vault's lens effect.
    // Stop at the first gap, even when another limb lies on the same sightline.
    const medium={min:[0,0,0],max:[0,0,0],strength:0,grain:null};
    const reach=(x,y,z,dx,dy,dz,depth)=>{
      let t=0;
      for(let i=0;i<32 && depth>0;i++){
        t+=Math.max(.004,depth*.85);
        depth=cast.depthAt(x+t*dx,y+t*dy,z+t*dz);
      }
      return t*scale;
    };
    const iceAt=(p,grain)=>{
      const dz=p.z-z,y=(p.y-deck.position.y-mount.position.y)/scale;
      if(!deck.visible || !pedestal.visible || y<cast.soleY || Math.abs(p.x)>4 || Math.abs(dz)>4)return null;
      const x=(cosine*p.x-sine*dz)/scale,lz=(sine*p.x+cosine*dz-mount.position.z)/scale;
      const depth=cast.depthAt(x,y,lz);
      if(depth<=0)return null;
      const t=Math.min(1,depth*scale/.13);
      medium.strength=t*t*(3-2*t);medium.grain=grain;
      medium.min[0]=p.x-reach(x,y,lz,-cosine,0,-sine,depth);
      medium.max[0]=p.x+reach(x,y,lz,cosine,0,sine,depth);
      medium.min[1]=p.y-reach(x,y,lz,0,-1,0,depth);
      medium.max[1]=p.y+reach(x,y,lz,0,1,0,depth);
      medium.min[2]=p.z-reach(x,y,lz,sine,0,-cosine,depth);
      medium.max[2]=p.z+reach(x,y,lz,-sine,0,cosine,depth);
      return medium;
    };
    const update=(yaw,snap,now,camera)=>{
      pedestal.rotation.y=yaw;cosine=Math.cos(yaw);sine=Math.sin(yaw);
      quote(snap,now,camera,yaw+Math.PI);
    };
    return {pedestal,surfaceAt,iceAt,update};
  };
  BL.pokerIceBear={radius,build};
})();
