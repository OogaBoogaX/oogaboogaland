// The terrace's Ursus Glacialis. Build the rearing cast once in its local frame.
// Both renderers and the rotating walk surface share the same carved volume.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,rgb=BL.math.hexToRgb,radius=BL.pokerFloor.MEDALLIONS[0].r,scale=2.54;
  const topY=.54,mountZ=-.16,ice="#86d8e7";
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
    // Stagger the flat hind feet under the hips. Each heel rises into a narrow
    // hock, then a forward knee and the much heavier sweep of the thigh.
    const claws=M.geometry();
    const sweep=(g,points,color,axis=[1,0,0])=>BL.pokerBull.detail(g,points,rgb(color),axis,lite?2:4,lite?6:10);
    for(const side of [-1,1]){
      const x=.315*side,lead=.065*side;
      oval(x,.476,-.215+lead,.13,.095,.25);
      oval(x,.474,-.034+lead,.166,.091,.139,.045);
      const knee=[side*.338,.926,-.093+lead];
      limb([x,.552,-.345+lead],knee,.128,.178,.083);
      limb(knee,[side*.27,1.16,-.41],.184,.285,.125);
      for(let i=-2;i<=2;i++){
        const u=x+i*.061,z=.106+lead-i*i*.01;
        oval(u,.464,z-.026,.036,.053,.071,.014);
        sweep(claws,[[u,.475,z,.018,.021],[u,.462,z+.061,.013,.014],[u,.418,z+.098,.002,.002]],"#c4e4ee");
      }
    }
    // A tucked rump, waist and deep rib cage. The hump sits behind the
    // shoulder blades, leaving a dip in the profile before the crown.
    limb([0,1.13,-.405],[0,1.62,.105],.402,.438,.18);
    oval(0,1.29,-.065,.382,.421,.435,.14);
    oval(0,1.935,-.048,.375,.248,.39,.16);
    oval(0,1.594,.307,.355,.354,.305,.115);
    for(const side of [-1,1])oval(side*.264,1.755,.133,.25,.32,.301,.13);
    limb([0,1.795,.205],[0,2.005,.544],.358,.252,.13);

    // A sloping forehead above a long nasal bridge. Separate the two lip
    // pads from the chin with a cut wide enough to open through both cheeks.
    oval(0,2.055,.665,.263,.235,.287,.085);
    oval(0,2.052,.939,.139,.114,.207,.058);
    limb([0,1.925,.748],[0,1.766,1.018],.122,.068,.056);
    oval(0,1.771,1.008,.105,.069,.087,.036);
    for(const side of [-1,1]){
      oval(side*.16,1.981,.695,.122,.137,.154,.067);
      oval(side*.059,2.007,1.061,.084,.081,.108,.034);
      oval(side*.139,2.167,.856,.092,.047,.073,.039);
      oval(side*.209,2.252,.593,.078,.088,.057,.038);
      oval(side*.212,2.261,.639,.048,.057,.041,.014,true);
    }
    oval(0,2.075,1.157,.098,.063,.066,.025);
    oval(0,1.885,1.038,.177,.073,.217,.019,true);
    // Carve the eyes and nostrils directly into the ice.
    for(const side of [-1,1]){
      oval(side*.146,2.115,.903,.052,.037,.051,.014,true);
      oval(side*.146,2.113,.875,.033,.024,.033,.012);
      oval(side*.044,2.084,1.216,.023,.016,.021,.008,true);
      sweep(claws,[[side*.083,1.979,1.092,.023,.024],[side*.084,1.906,1.101,.016,.016],
        [side*.079,1.849,1.083,.003,.003]],"#e3f4f7");
      sweep(claws,[[side*.062,1.8,1.027,.019,.019],[side*.06,1.85,1.036,.013,.013],
        [side*.057,1.89,1.03,.003,.003]],"#d5ecf2");
      for(const x of [.016,.046])sweep(claws,[[side*x,1.98,1.128,.015,.014],[side*x,1.92,1.132,.009,.008]],"#d6edf2");
    }

    // Align each palm to the forearm. The digits fan out from the wrist,
    // with shorter outer toes and a hooked claw following each knuckle.
    const unit=v=>{const len=Math.hypot(...v);return v.map(x=>x/len);};
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const arm=(shoulder,elbow,wrist,face)=>{
      limb(shoulder,elbow,.236,.162,.12);
      limb(elbow,wrist,.17,.112,.073);
      const up=unit(wrist.map((v,i)=>v-elbow[i])),along=dot(face,up);
      const forward=unit(face.map((v,i)=>v-up[i]*along));
      const side=up.map((v,i)=>up[(i+1)%3]*forward[(i+2)%3]-up[(i+2)%3]*forward[(i+1)%3]);
      const at=(x,y,z)=>wrist.map((v,i)=>v+x*side[i]+y*up[i]+z*forward[i]);
      const pad=(center,a,b,c,blend)=>{
        const r=Math.max(a,b,c);
        stamp(center.map(v=>v-r),center.map(v=>v+r),blend,false,(x,y,z)=>{
          x-=center[0];y-=center[1];z-=center[2];
          return ellipsoid(x*side[0]+y*side[1]+z*side[2],x*up[0]+y*up[1]+z*up[2],
            x*forward[0]+y*forward[1]+z*forward[2],a,b,c);
        });
      };
      pad(at(0,.074,0),.157,.129,.092,.046);
      for(let i=-2;i<=2;i++){
        const x=i*.063,y=.18-i*i*.011;
        pad(at(x,y,.012),.037,.072,.049,.016);
        sweep(claws,[[...at(x,y+.032,.008),.022,.025],[...at(x*1.04,y+.087,.018),.018,.018],
          [...at(x*1.07,y+.131,.044),.011,.011],[...at(x*1.08,y+.152,.085),.002,.002]],"#d0eaf4",side);
      }
    };
    arm([-.408,1.711,.195],[-.596,1.293,.454],[-.48,1.42,.92],[.34,-1,.15]);
    arm([.402,1.675,.155],[.603,1.224,.334],[.564,.964,.78],[-.52,-1,0]);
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
    const skin=BL.pokerBull.surface(field,nx,ny,nz,ox,oy,oz,step,rgb(ice));
    // Turn the whole plinth in the bear's own coordinates so the frost and
    // carving planes continue through the feet. Flat rings keep the cap level.
    const bottomY=.012,wall=[[radius-.10,bottomY],[radius,.08],[radius,.16],[radius-.13,.22],
      [radius-.16,.27],[radius-.08,.33],[radius-.08,.47],[radius-.19,topY]];
    const segments=lite?32:64,profile=[[0,bottomY],[radius-.16,bottomY],...wall,
      [radius-.24,topY],[radius-.27,topY-.026],[radius-.30,topY],[radius-.58,topY],[0,topY]];
    const plinth=M.lathe({profile:profile.map(([r,y])=>[r/scale,soleY+(y-topY)/scale]),segments,color:ice});
    // Cut opposing facets into the ice belt itself. Each lozenge touches
    // its neighbours at the middle of the belt, leaving both bevels intact.
    const band=profile.findIndex(p=>p[1]===.33)*segments;
    plinth.faces.splice(band,segments);
    const facet=(a,b,c,color)=>M.face(plinth,[a,b,c],rgb(color));
    for(let k=0;k<segments;k+=2){
      const a=band+k,b=band+(k+1)%segments,c=band+(k+2)%segments;
      const l=M.pushVert(plinth,plinth.verts[a*3],soleY+(.40-topY)/scale,plinth.verts[a*3+2]);
      const r=M.pushVert(plinth,plinth.verts[c*3],soleY+(.40-topY)/scale,plinth.verts[c*3+2]);
      const d=1-.069/(radius-.08);
      const pit=M.pushVert(plinth,plinth.verts[b*3]*d,soleY+(.40-topY)/scale,plinth.verts[b*3+2]*d);
      facet(a,l,b,ice);facet(l,a+segments,b+segments,ice);
      facet(b,r,c,ice);facet(b+segments,c+segments,r,ice);
      facet(b,l,pit,"#7cc5d8");facet(l,b+segments,pit,"#b4efff");
      facet(b+segments,r,pit,"#97d6e4");facet(r,b,pit,"#6196bd");
    }
    // Shallow radial flutes run up to the scored line on the flat rim.
    const groove=(profile.length-3)*segments;
    for(let k=0;k<segments;k+=2)plinth.verts[(groove+k)*3+1]-=.032/scale;
    M.moved(plinth,0,0,-mountZ/scale);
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
      // Extend only the optical atlas below the soles and out to the rim. Painted when the bear is first drawn.
      // The walking columns and the camera still use the original bear grid.
      const pad=5,w=nx+2*pad,h=ny+pad,x0=ox-pad*step,y0=oy-pad*step;
      const columns=Math.ceil(Math.sqrt(nz));
      let canvas=null;
      const draw=()=>{
        canvas=document.createElement("canvas");
        canvas.width=w*columns;canvas.height=h*Math.ceil(nz/columns);
        const ctx=canvas.getContext("2d"),image=ctx.createImageData(canvas.width,canvas.height);
        for(let j=0;j<h;j++){
          const y=topY+(y0+j*step-soleY)*scale,cap=Math.max(bottomY-y,y-topY);
          let edge=1;
          while(edge<wall.length-1 && y>wall[edge][1])edge++;
          const [r0,bottom]=wall[edge-1],[r1,top]=wall[edge];
          const rim=r0+(r1-r0)*Math.max(0,Math.min(1,(y-bottom)/(top-bottom)));
          for(let k=0;k<nz;k++){
            const z=mountZ+(oz+k*step)*scale;
            let pixel=4*((Math.floor(k/columns)*h+j)*canvas.width+(k%columns)*w);
            for(let i=0;i<w;i++,pixel+=4){
              let d=j>=pad && i>=pad && i<nx+pad?distances[i-pad+nx*(j-pad+ny*k)]:127;
              if(cap<.1*scale){
                const x=(x0+i*step)*scale;
                d=Math.min(d,Math.round(Math.max(cap,Math.sqrt(x*x+z*z)-rim)*200/scale));
              }
              image.data[pixel]=128+d;
              image.data[pixel+3]=255;
            }
          }
        }
        ctx.putImageData(image,0,0);
        return canvas;
      };
      skin.imageSurface=plinth.imageSurface={get canvas(){return canvas || draw();},owner:skin,rect:[0,0,1,1],smooth:true,curve:[-4,step,columns],
        atlasMin:[x0,y0,oz],atlasMax:[w,h,nz],version:1};
    }
    skin.smooth=claws.smooth=true;
    for(const g of [skin,plinth,claws]){
      g.carvedIce=true;g.glassGrazing=.70;g.glassOpacity=g===claws?.69:.74;
    }
    return {plinth:BL.pokerMarble.staticMesh(plinth),meshes:[skin,claws].map(BL.pokerMarble.staticMesh),depthAt,soleY,ox,oz,nx,nz,step,columns,spans};
  });
  const build=(deck,add,lite,z)=>{
    const pedestal=add(deck,null,0,0,z);
    // The glass pass follows scene order. Draw the plinth before the paws resting on it.
    const cast=model(lite),mount=add(pedestal,cast.plinth,0,topY-cast.soleY*scale,mountZ);
    mount.scale.x=mount.scale.y=mount.scale.z=scale;
    const carving=add(mount,cast.meshes[0]);
    add(mount,cast.meshes[1]);
    const quote=BL.pokerHall.floatingQuote(deck,0,6.36,z);
    let cosine=1,sine=0;
    // World-space heights. A finite head asks whether the body intersects the
    // casting above stepping height. Ground queries consider only reachable tops.
    const surfaceAt=(x,worldZ,feet,head=-Infinity)=>{
      const dz=worldZ-z;
      if(Math.abs(x)>4 || Math.abs(dz)>4)return -Infinity;
      const lx=cosine*x-sine*dz,lz=sine*x+cosine*dz,base=deck.position.y;
      const r=Math.hypot(lx,lz),stepTop=feet+BL.pilot.WALK.step;
      const platform=r<=radius-.19?topY:r<=radius-.08?.47+.07*(radius-.08-r)/.11:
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
    const update=(yaw,snap,now,camera,blockAge=Infinity)=>{
      // A single wash of blue light, driven by the same clock as the vault.
      const pulse=blockAge<3200?Math.sin(Math.PI*blockAge/3200):0;
      carving.glow=mount.glow=1+1.6*pulse;
      pedestal.rotation.y=yaw;cosine=Math.cos(yaw);sine=Math.sin(yaw);
      // The bear faces local +z. Put BTC / USD on its right-facing profile.
      quote(snap,now,camera,yaw+Math.PI/2);
    };
    return {pedestal,surfaceAt,iceAt,update};
  };
  BL.pokerIceBear={radius,build};
})();
