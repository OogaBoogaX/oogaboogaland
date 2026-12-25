// The quartet is opaque polygon work. Rasterize its original posed meshes into a depth
// buffer and composite small screen tiles in the ordinary Canvas painter's depth order.
// This keeps the varnish, printed scores and fingers at their actual 3D positions.
(() => {
  "use strict";
  const BL = window.BL, S = BL.scene, TILE = 16;
  const meshes = new WeakMap();
  function mesh(g) {
    if (meshes.has(g)) return meshes.get(g);
    const ids = [], surface = [], v = g.verts, vertices = [];
    // Weld identical positions and materials by value. Verify collisions
    // against the original numbers, without stringifying every coordinate.
    const slots = new Int32Array(1 << Math.ceil(Math.log2(2*Math.max(1,v.length/3,g.faces.length))));
    const mask=slots.length-1;
    const hash=(x,y,z)=>{
      const h=Math.imul(x*65536,73856093)^Math.imul(y*65536,19349663)^Math.imul(z*65536,83492791);
      return h^(h>>>16);
    };
    const welded = new Uint32Array(v.length / 3);
    for (let i = 0; i < v.length; i += 3) {
      const x=v[i],y=v[i+1],z=v[i+2];
      let slot=hash(x,y,z)&mask,at;
      while((at=slots[slot]-1)>=0 && (vertices[at]!==x || vertices[at+1]!==y || vertices[at+2]!==z))slot=(slot+1)&mask;
      if(at<0){at=vertices.length;slots[slot]=at+1;vertices.push(x,y,z)}
      welded[i/3]=at;
    }
    slots.fill(0);
    const cursor=BL.compactGeometry?.storageOf(g) ? BL.compactGeometry.createCursor(g) : null;
    for(let index=0;index<g.faces.length;index++){
      const f=cursor ? BL.compactGeometry.readFace(g,index,cursor) : g.faces[index];
      // A lathe closing at radius zero repeats the centre. Its first
      // triangle collapses, but the remaining triangle still caps the rim.
      const ix = f.i;
      const first = ix.length === 4 && welded[ix[1]] === welded[ix[2]] ? 3 : 2;
      const a = ix[0] * 3, b = ix[1] * 3, c = ix[first] * 3;
      const x = v[b]-v[a], y = v[b+1]-v[a+1], z = v[b+2]-v[a+2];
      const u = v[c]-v[a], w = v[c+1]-v[a+1], t = v[c+2]-v[a+2];
      const nx = y*t-z*w, ny = z*u-x*t, nz = x*w-y*u, len = Math.hypot(nx,ny,nz);
      if (!len) continue;
      const fx=Math.fround(nx/len),fy=Math.fround(ny/len),fz=Math.fround(nz/len);
      const r=f.color[0],green=f.color[1],blue=f.color[2],e=f.emissive||0;
      let slot=(hash(fx,fy,fz)^Math.imul(r,673)^Math.imul(green,127)^Math.imul(blue,53)^(e*1024))&mask,at;
      while((at=slots[slot]-1)>=0 && (surface[at]!==fx || surface[at+1]!==fy || surface[at+2]!==fz ||
        surface[at+3]!==r || surface[at+4]!==green || surface[at+5]!==blue || surface[at+6]!==e))slot=(slot+1)&mask;
      if(at<0){at=surface.length;slots[slot]=at+1;surface.push(fx,fy,fz,r,green,blue,e)}
      const k=at/7;
      for (let j=first;j<ix.length;j++) {
        // Keep live positions for the kick skins. The cap test above
        // still needs the welded indices to skip a collapsed triangle.
        if(g.dynamic)ids.push(a,ix[j-1]*3,ix[j]*3,k);
        else if (welded[ix[0]] !== welded[ix[j]]) ids.push(welded[ix[0]],welded[ix[j-1]],welded[ix[j]],k);
      }
    }
    const m = {v:g.dynamic?v:Float32Array.from(vertices), triangles:Uint32Array.from(ids), surface:Float32Array.from(surface)};
    meshes.set(g,m);return m;
  }
  function layer(moving, deck=false) {
    const dynamic=new Set(moving), staticView=new Float64Array(16);
    const stillBounds=new Int32Array(4);
    let stillPixels,stillDepth,haveStill=false,stillLens=0,stillOrtho=0,stillPerspective=0,stillNear=0,stillFar=0;
    const canvas=document.createElement("canvas"), ctx=canvas.getContext("2d");
    const worldView=BL.math.mat4.create(), colors=new WeakMap();
    let image,pixels,depth,W,H,projected=new Float32Array(0),viewDepth=new Float32Array(0);
    const clipped=new Float64Array(12);
    let samples=1,focal;
    let view,frame,light,lights,count,lightingChanged,previous=new Float32Array(64);
    let x0,y0,x1,y1;
    function differentMatrix(a,b){
      for(let i=0;i<16;i++)if(a[i]!==b[i])return true;
      return false;
    }
    let lightIndex=0;
    function track(v){
      if(Math.abs(v-previous[lightIndex])>.004){lightingChanged=true;previous[lightIndex]=v;}
      lightIndex++;
    }
    function triangle(ax,ay,az,bx,by,bz,cx,cy,cz,ink) {
      const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,area=dx*ey-dy*ex;
      if (area>=-1e-7) return;
      const lo=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)), hi=Math.min(H-1,Math.floor(Math.max(ay,by,cy)-.5));
      if(lo>hi || Math.ceil(Math.min(ax,bx,cx)-.5)>Math.floor(Math.max(ax,bx,cx)-.5))return;
      const dzdx=((bz-az)*ey-(cz-az)*dy)/area,dzdy=(dx*(cz-az)-ex*(bz-az))/area;
      for(let row=lo;row<=hi;row++) {
        const y=row+.5;
        let left=Infinity,right=-Infinity;
        if ((ay>y)!==(by>y)) left=right=ax+(y-ay)*dx/dy;
        if ((by>y)!==(cy>y)) {const x=bx+(y-by)*(cx-bx)/(cy-by);left=Math.min(left,x);right=Math.max(right,x);}
        if ((cy>y)!==(ay>y)) {const x=ax+(y-ay)*ex/ey;left=Math.min(left,x);right=Math.max(right,x);}
        const start=Math.max(0,Math.ceil(left-.5)), end=Math.min(W-1,Math.floor(right-.5));
        if(start>end)continue;
        let i=row*W+start, d=az+dzdx*(start+.5-ax)+dzdy*(y-ay);
        for(let x=start;x<=end;x++,i++,d+=dzdx) if(d>=depth[i]){depth[i]=d;pixels[i]=ink;}
        x0=Math.min(start,x0);x1=Math.max(end,x1);y0=Math.min(row,y0);y1=Math.max(row,y1);
      }
    }
    // Projected x/y are kept unscaled for points behind the near plane. Clip the
    // edge in camera space before dividing, including when a vertex is behind the eye.
    function clippedTriangle(a,b,c,ink) {
      let n=0;
      const p=projected, near=frame.near, nearScale=focal/(frame.perspective*near+frame.ortho);
      for(let i=0,prev=c;i<3;i++){
        const next=i===0?a:i===1?b:c, dp=viewDepth[prev/3],dn=viewDepth[next/3];
        if((dp>near)!==(dn>near)){
          const fraction=(near-dp)/(dn-dp);
          const scp=dp>near?(dp*frame.perspective+frame.ortho)/focal:1;
          const scn=dn>near?(dn*frame.perspective+frame.ortho)/focal:1;
          const xp=(p[prev]-W*.5)*scp, yp=(p[prev+1]-H*.5)*scp;
          clipped[n++]=W*.5+(xp+fraction*((p[next]-W*.5)*scn-xp))*nearScale;
          clipped[n++]=H*.5+(yp+fraction*((p[next+1]-H*.5)*scn-yp))*nearScale;
          clipped[n++]=(frame.far-near)/(near*frame.perspective+frame.ortho);
        }
        if(dn>near){clipped[n++]=p[next];clipped[n++]=p[next+1];clipped[n++]=p[next+2];}
        prev=next;
      }
      for(let k=6;k<n;k+=3)triangle(clipped[0],clipped[1],clipped[2],clipped[k-3],clipped[k-2],clipped[k-1],clipped[k],clipped[k+1],clipped[k+2],ink);
    }
    const visit=node=>{
      const g=node.geometry;
      if(!g || g.glassOpacity || g.glass)return;
      const m=mesh(g),w=node.world,v=m.v,f=m.surface,indices=m.triangles;
      let rec=colors.get(node);
      if(!rec || rec.mesh!==m){
        rec={mesh:m,w:new Float32Array(16),ink:new Uint32Array(f.length/7)};
        colors.set(node,rec);
      }
      const highlight=node.scorch>0?-node.scorch:node.highlight;
      if(lightingChanged || rec.glow!==node.glow || rec.highlight!==highlight || differentMatrix(w,rec.w)){
        rec.highlight=highlight;
        const warm=.4*Math.max(0,highlight),shade=1+.88*Math.min(0,highlight);
        rec.glow=node.glow;
        rec.w.set(w);
        // All points on one small part see the same nearby lamps. Its local normals retain the carved facets.
        const bounds=S.boundsOf(g),mx=(bounds.min[0]+bounds.max[0])*.5,my=(bounds.min[1]+bounds.max[1])*.5,mz=(bounds.min[2]+bounds.max[2])*.5;
        const px=w[0]*mx+w[4]*my+w[8]*mz+w[12],py=w[1]*mx+w[5]*my+w[9]*mz+w[13],pz=w[2]*mx+w[6]*my+w[10]*mz+w[14];
        for(let i=0,k=0;i<f.length;i+=7,k++){
          let nx=w[0]*f[i]+w[4]*f[i+1]+w[8]*f[i+2],ny=w[1]*f[i]+w[5]*f[i+1]+w[9]*f[i+2],nz=w[2]*f[i]+w[6]*f[i+1]+w[10]*f[i+2];
          const len=Math.hypot(nx,ny,nz)||1;nx/=len;ny/=len;nz/=len;
          const e=Math.min(1,f[i+6]*node.glow), hemi=Math.max(frame.ambient,frame.ground+(frame.sky-frame.ground)*(.5+.5*ny));
          const lit=Math.min(1,hemi+.7*frame.direct*Math.max(frame.diffuse,nx*light[0]+ny*light[1]+nz*light[2]));
          const key=(node.oogaBody?frame.bodyFill(lit):lit)*(1-e)+1.1*e;
          let r=key,b=key,h=key;
          for(let j=0;j<count*8;j+=8){
            const x=lights[j]-px,y=lights[j+1]-py,z=lights[j+2]-pz,d2=x*x+y*y+z*z,radius=lights[j+3];
            if(d2>=radius*radius || d2<1e-8)continue;
            const d=Math.sqrt(d2), fall=1-d/radius, add=fall*fall*Math.max(0,(nx*x+ny*y+nz*z)/d)*(1-e);
            r+=add*lights[j+4];h+=add*lights[j+5];b+=add*lights[j+6];
          }
          // Match the mesh shader's warm highlight on the live band.
          r*=f[i+3]*shade;h*=f[i+4]*shade;b*=f[i+5]*shade;
          if(warm){r+=(255-r)*warm;h+=(219-h)*warm;b+=(115-b)*warm;}
          rec.ink[k]=(255<<24)|(Math.min(255,Math.round(b))<<16)|(Math.min(255,Math.round(h))<<8)|Math.min(255,Math.round(r));
        }
      }
      BL.math.mat4.multiply(worldView,view,w);
      const a=worldView;
      if(projected.length<v.length){projected=new Float32Array(v.length);viewDepth=new Float32Array(v.length/3);}
      const p=projected;
      for(let i=0;i<v.length;i+=3){
        const x=v[i],y=v[i+1],z=v[i+2],d=-(a[2]*x+a[6]*y+a[10]*z+a[14]);
        const q=1/(frame.perspective*d+frame.ortho),scale=d>frame.near?focal*q:1;
        viewDepth[i/3]=d;
        p[i]=W*.5+(a[0]*x+a[4]*y+a[8]*z+a[12])*scale;
        p[i+1]=H*.5-(a[1]*x+a[5]*y+a[9]*z+a[13])*scale;
        p[i+2]=d>frame.near?(frame.far-d)*q:-Infinity;
      }
      for(let i=0;i<indices.length;i+=4){
        const a=indices[i],b=indices[i+1],c=indices[i+2],da=p[a+2],db=p[b+2],dc=p[c+2];
        if(da===-Infinity || db===-Infinity || dc===-Infinity){
          if(Math.max(da,db,dc)>0)clippedTriangle(a,b,c,rec.ink[indices[i+3]]);
          continue;
        }
        triangle(p[a],p[a+1],da,p[b],p[b+1],db,p[c],p[c+1],dc,rec.ink[indices[i+3]]);
      }
    };
    // A costume can finish loading after the stage first appears. Also invalidate a
    // held view if a static node changes mesh, transform, glow or visibility.
    const staticState=new WeakMap();
    function staticChanged(node) {
      if(dynamic.has(node))return false;
      const last=staticState.get(node);
      let changed=!last || last.geometry!==node.geometry || last.visible!==node.visible ||
        last.glow!==node.glow || last.children!==node.children.length;
      if(!changed && node.geometry && node.visible) {
        for(let i=0;i<16;i++)if(last.world[i]!==node.world[i]){changed=true;break;}
      }
      if(changed){
        const state=last || {world:new Float32Array(16)};
        state.geometry=node.geometry;state.visible=node.visible;state.glow=node.glow;state.children=node.children.length;
        state.world.set(node.world);staticState.set(node,state);
      }
      if(node.visible)for(const child of node.children)if(staticChanged(child))changed=true;
      return changed;
    }
    function drawStatic(node) {
      if(!node.visible || dynamic.has(node))return;
      visit(node);
      for(const child of node.children)drawStatic(child);
    }
    function begin(f){
      frame=f;view=f.view;light=f.light;lights=f.lights;count=f.count;
      // Supersample small deck views so thin rails, cuffs and chips contribute
      // coverage even between display pixels. Keep large buffers at native size.
      samples=deck && f.width*f.height<=540000 ? 2 : 1;
      W=f.width*samples;H=f.height*samples;focal=f.focal*samples;
      if(!image || image.width!==W || image.height!==H){
        canvas.width=W;canvas.height=H;image=ctx.createImageData(W,H);pixels=new Uint32Array(image.data.buffer);depth=new Float32Array(W*H);
        stillPixels=new Uint32Array(W*H);stillDepth=new Float32Array(W*H);haveStill=false;
      }
      lightIndex=0;lightingChanged=false;
      track(f.ambient);track(f.diffuse);track(f.sky);track(f.ground);track(f.direct);for(const n of light)track(n);
      track(count);for(let i=0;i<count*8;i++)track(lights[i]);
    }
    function clear(){
      depth.fill(0);pixels.fill(0);x0=W;y0=H;x1=y1=-1;
    }
    if(deck){
      // Keep a stationary colour/depth pass. Once a node moves it joins the
      // live pass. A changed, hidden or removed solid invalidates its old pixels.
      const fixed=[],live=[],animated=new WeakSet();
      let changed,n,m,stable;
      return {
        start(f){begin(f);stable=haveStill && !differentMatrix(f.view,staticView);changed=false;n=m=0},
        visit(node){
          const last=colors.get(node);
          if(last ? last.mesh!==meshes.get(node.geometry) || last.glow!==node.glow || differentMatrix(node.world,last.w) : stable) {
            animated.add(node);
          }
          if(animated.has(node))live[m++]=node;
          else {
            if(fixed[n]!==node)changed=true;
            fixed[n++]=node;
          }
        },
        finish(emit){
          changed=changed || n!==fixed.length;
          fixed.length=n;live.length=m;
          restore(frame,changed,null,fixed);
          for(const node of live)visit(node);
          finish(frame,emit);
        }
      };
    }
    return (root,f,emit)=>{
      begin(f);
      // The bandstand and furnishings can stay fixed while the bows, arms and lounge staff move.
      // Reuse the exact colour and depth for that same view. Moving the camera rebuilds the static layer.
      const changed=staticChanged(root);
      restore(f,changed,root);
      for(const part of moving)S.traverseVisible(part,visit);
      finish(f,emit);
    };
    function restore(f,changed,root,fixed){
      if(changed || !haveStill || lightingChanged || stillNear!==f.near || stillFar!==f.far || stillLens!==f.focal || stillOrtho!==f.ortho || stillPerspective!==f.perspective || differentMatrix(view,staticView)){
        clear();
        if(root)drawStatic(root);else for(const node of fixed)visit(node);
        stillBounds[0]=x0;stillBounds[1]=y0;stillBounds[2]=x1;stillBounds[3]=y1;haveStill=true;stillDepth.set(depth);stillPixels.set(pixels);staticView.set(view);
        stillNear=f.near;stillFar=f.far;stillLens=f.focal;stillOrtho=f.ortho;stillPerspective=f.perspective;
      }else{
        depth.set(stillDepth);pixels.set(stillPixels);x0=stillBounds[0];y0=stillBounds[1];x1=stillBounds[2];y1=stillBounds[3];
      }
    }
    function finish(f,emit){
      if(x1<x0)return;

      // Depth sorting by small tiles keeps nearer guards, the bear and visitors in front of the stage.
      for(let ty=y0>>4;ty<=y1>>4;ty++)for(let tx=x0>>4;tx<=x1>>4;tx++){
        const x=tx*TILE,y=ty*TILE,w=Math.min(TILE,W-x),h=Math.min(TILE,H-y);
        let sum=0,n=0;for(let j=0;j<h;j++)for(let i=0,off=(y+j)*W+x;i<w;i++){const d=depth[off+i];if(d){sum+=d;n++;}}
        if(!n)continue;
        const q=sum/n,d=(f.far-f.ortho*q)/(1+f.perspective*q);
        if(d>f.fogNear){
          const fog=Math.min(1,(d-f.fogNear)/(f.fogFar-f.fogNear)),keep=1-fog;
          for(let j=0;j<h;j++)for(let i=0,off=(y+j)*W+x;i<w;i++){
            const at=off+i,col=pixels[at];if(!col)continue;
            const r=Math.round((col&255)*keep+f.fogRgb[0]*fog),g=Math.round(((col>>8)&255)*keep+f.fogRgb[1]*fog);
            pixels[at]=(255<<24)|(Math.round(((col>>16)&255)*keep+f.fogRgb[2]*fog)<<16)|(g<<8)|r;
          }
        }
        emit(canvas,x/samples,y/samples,w/samples,h/samples,-d,true,samples);
      }
      // Edge tiles also composite their transparent margins when the bay moves.
      const left=(x0>>4)*TILE,top=(y0>>4)*TILE;
      ctx.putImageData(image,0,0,left,top,Math.min(W,((x1>>4)+1)*TILE)-left,Math.min(H,((y1>>4)+1)*TILE)-top);
    };
  }
  function deck(){
    // Keep the hall visible behind the ice and the games above it. Mixing
    // both depths within one tile would put chairs behind the frozen lid.
    const {deck:floor,x0,x1,z0,z1}=BL.pokerTreasuryLayout.bounds;
    const front=layer([],true),back=layer([],true);
    let view, tile;
    const behind=(canvas,x,y,w,h,d,above,scale)=>tile(canvas,x,y,w,h,d,false,scale);
    return {
      floor,
      begin(frame,eye){
        if(eye.y<floor || eye.z>z1 || eye.z<z0-40 || eye.x<x0-20 || eye.x>x1+20 || frame.fogNear<1e8)return false;
        // Looking out to sea from the stage, the ordinary painter has
        // almost nothing beyond the quartet to do.
        if(eye.z<z0+6 && frame.view[10]>.8 && frame.focal>frame.width*.6)return false;
        view=frame.view;
        front.start(frame);back.start(frame);return true;
      },
      submit(node){
        const g=node.geometry;
        // Near-field art, alpha, projected images and clipped surfaces stay
        // on the painter. Distant cards have real geometry for each print layer.
        if(node.canvasSign || node.canvasDecal || !g.faces?.length || g.dynamic || g.glassOpacity || g.glass || g.twoSided || g.lines?.length || g.imageSurface ||
           g.clipPlane || g.clipSlab || g.clipSlab2 || g.clipMinY!==undefined || g.clipMaxY!==undefined ||
           g.projective || g.reflector || g.lightBeam || g.portalSurface || g.lakeBody || g.lakeWaves ||
           node.mirror || node.mirrorPortal || node.mirrorShard || node.mirrorRippleOnly || node.depthBias ||
           node.ember || node.scorch || node.highlight || node.tip || node.smokeOpacity<1)return false;
        const b=S.boundsOf(g),w=node.world,c=b.center;
        const x=w[0]*c[0]+w[4]*c[1]+w[8]*c[2]+w[12];
        const y=w[1]*c[0]+w[5]*c[1]+w[9]*c[2]+w[13];
        const z=w[2]*c[0]+w[6]*c[1]+w[10]*c[2]+w[14];
        const radius=b.radius*Math.sqrt(Math.max(w[0]**2+w[1]**2+w[2]**2,w[4]**2+w[5]**2+w[6]**2,w[8]**2+w[9]**2+w[10]**2));
        const distance=-(view[2]*x+view[6]*y+view[10]*z+view[14])-radius;
        if(distance<(node.layerAnchor ? 10 : 6))return false;
        (y>=floor-.1 ? front : back).visit(node);
        return true;
      },
      finish(emit){
        tile=emit;
        back.finish(behind);front.finish(emit);
        tile=null;
      }
    };
  }
  BL.pokerConcertCanvas={layer,deck};
})();
