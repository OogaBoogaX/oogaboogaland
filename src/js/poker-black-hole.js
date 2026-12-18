// Ember Den sky, in shadow radii. The far side of the disk folds above and below its shadow.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, S = BL.scene;
  const bounds = [-3.5,-1.65,6.8,3.3], donor = [-3.08,0.78], donorRadius = 1/100;
  // Lift the disk as it recedes, keeping it above the southern ridge and inside the 320 m star field.
  const height = 194, depth = 242, tilt = Math.atan2(height,depth);
  const slope = -.087, cs = Math.cos(slope), sn = Math.sin(slope);
  // Continental shields, in longitude and latitude, shared by both renderers.
  // The narrow southern ends, broken isthmus, islands and ice caps survive a close look.
  const landforms=[
    [.15,.10,.48,.52], [.30,-.31,.27,.34], [-.09,.25,.31,.22], [.30,.79,.52,.20],
    [.82,.91,.76,.32],[1.35,.67,.80,.26],[1.18,.38,.23,.29],[2.30,-.45,.38,.27],
    [.85,-.35,.047,.119],[-1.51,.77,.64,.34],[-1.74,.52,.32,.26],[-1.37,.33,.20,.15],
    [-1.09,-.10,.35,.37],[-1.15,-.45,.18,.36],[-.76,1.20,.20,.21],[-.05,.99,.065,.091]
  ];
  const continents=landforms.map(([x,y,w,h])=>
    `delta=(uv-vec2(${x.toFixed(3)},${y.toFixed(3)}))/vec2(${w.toFixed(3)},${h.toFixed(3)}); coast2=min(coast2,dot(delta,delta));`).join("\n");
  // Rasterize the far surface of a closed shell. Project its vertices along the same rays to
  // the sky depth so nearby scenery still occludes it, even in the scaled Bifrost preview.
  const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=3) in vec4 aM0;
layout(location=4) in vec4 aM1;
layout(location=5) in vec4 aM2;
layout(location=6) in vec4 aM3;
uniform mat4 uViewProj;
uniform vec3 uEye;
uniform float uRadius;
flat out vec3 vEye;
out vec3 vRay;
void main() {
  mat3 basis=mat3(aM0.xyz,aM1.xyz,aM2.xyz);
  vec3 eye=uEye-aM3.xyz;
  mat3 inverseBasis=transpose(basis)/dot(aM0.xyz,aM0.xyz);
  vEye=inverseBasis*eye/uRadius;
  vec3 ray=normalize(eye-basis*aPos);
  vRay=inverseBasis*ray;
  gl_Position=uViewProj*vec4(uEye-ray*length(eye),1.);
}`;
  const fragment = `#version 300 es
precision highp float;
flat in vec3 vEye;
in vec3 vRay;
uniform float uTime, uFlare;
uniform bool uDetail;
layout(location=0) out vec4 oColor;
layout(location=1) out vec4 oBright;

float hash(vec2 p) {
  vec3 v = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  v += dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
// Shear the clouds periodically so a long visit never winds the filaments down to subpixel noise.
vec3 plasma(float r,float angle,float side) {
  float phase=angle-.17*uTime-.41*sin(.23*uTime+r*2.1)-.19*sin(.16*uTime+r*4.3);
  vec2 arc=vec2(cos(phase),sin(phase));
  float curl=noise(arc*4.+r*3.7);
  float warp=r+.054*curl+.025*sin(3.*phase+6.*r)+.01*noise(arc*13.+r*12.);
  vec2 uv=vec2(1.7*arc.x+3.6*arc.y,10.*warp);
  float cloud=noise(uv)+.52*noise(uv*2.25)+.32*noise(uv*5.3);
  cloud+=uDetail ? .18*noise(uv*11.6)+.12*noise(uv*23.) : .15;
  float fade=smoothstep(1.16,1.59,r)*(1.-smoothstep(1.95,3.54,r));
  float heat=pow(max(.07,cloud-.46+.36*curl),1.68)*fade*2.12/(.14+r*r)*(1.-.62*side);
  heat*=1.+uFlare*.8*(1.-smoothstep(1.5,2.6,r));
  return vec3(2.95,.85,.21)*heat+vec3(.84,.65,.40)*heat*heat;
}
// A small field of distant pinpoints behind the disk. The rest of the sky stays transparent to the room's stars.
float stars(vec2 p,float aa) {
  vec2 grid=p*8.,cell=floor(grid),f=fract(grid)-.5;
  float bright=smoothstep(.87,1.,hash(cell));
  vec2 d=f+.63*(vec2(hash(cell+13.),hash(cell-17.))-.5);
  float width=max(.004,aa*aa*38.);
  return bright*bright*exp(-dot(d,d)/width)*(.004/width);
}
void over(inout vec4 base,vec3 color,float a) {
  a=clamp(a,0.,1.);base=vec4(color*a+base.rgb*(1.-a),a+base.a*(1.-a));
}
void main() {
  mat2 roll=mat2(${cs},${-sn},${sn},${cs});
  vec3 eye=vec3(roll*vEye.xy,vEye.z);
  vec3 view=normalize(vec3(roll*vRay.xy,vRay.z));
  // Closest approach of the viewing ray in shadow radii. Unlike coordinates on a flat
  // picture this stays finite when the visitor looks across the sky from the chapel.
  float alongRay=dot(eye,view);
  vec3 foot=eye-view*alongRay;
  float b=max(.00001,length(foot)),aa=max(.00015,fwidth(b));
  // Only Earth and its stream live in the original plane. Preserve the telescope bearing.
  vec2 source=vec2(${donor[0]},${donor[1]});
  vec2 p=eye.xy-view.xy*(eye.z/max(.00001,view.z));
  vec2 d=(p-source)/${donorRadius.toFixed(3)};
  float dr=length(d), edge=max(.001,fwidth(dr));
  if(alongRay<=0. || b>=4.)discard;
  float t=uTime,x=p.x,y=p.y;
  vec3 radial=foot/b;
  // Cross one inclined disk along a bent path. The far intersection rises over the shadow,
  // while the near intersection can obscure the rim. Distances are in shadow radii.
  // Nine degrees above the disk as seen from the centre of the hall.
  const vec3 axis=vec3(0.,.98768834,.15643447);
  vec2 sc=vec2(dot(view,axis),-dot(radial,axis));
  if(dot(eye,axis)<0.)sc=-sc;
  sc/=max(.00001,length(sc));
  vec3 hit=sc.x*radial+sc.y*view;
  float r=b*b/max(.0001,b*sc.x+.205*(1.-sc.y)*(1.-sc.y));
  float angle=atan(dot(hit,vec3(0.,-axis.z,axis.y)),hit.x+.000001);
  float side=hit.x*axis.y,dist=abs(b-1.);
  float outside=smoothstep(1.-aa,1.+aa,b);
  float visible=mix(outside,1.,smoothstep(.05,.4,sc.y));
  vec3 gas=vec3(0.);
  if(r>1.06 && r<3.64 && visible>0.) {
    gas=plasma(r,angle,side);
    if(uDetail) {
      float width=.037+.053*abs(side);
      gas+=.34*plasma(r+width,angle+.017,side)+.23*plasma(r-width,angle-.014,side);
    } else gas*=1.57;
    // Three fragments shear into hot streaks as they spiral down to the inner edge.
    float orbit=fract(t/19.);
    float streak=cos(3.*(angle-.38*t-1.4*orbit));
    float gap=r-(2.85-1.57*orbit);
    gas+=vec3(1.,.65,.25)*exp(-gap*gap*1800.-(1.-streak)*mix(86.,6.,orbit))*sin(3.14159265*orbit);
    gas*=visible;
  }
  // A narrow secondary image of the opposite face, just outside the photon ring.
  vec3 ring=vec3(1.,.62,.24)*1.4*exp(-dist/max(.005,aa*.7))*(1.-.75*radial.x);
  float back=1.+(b-1.007)*mix(25.,12.,abs(radial.y));
  if(back>1.16 && back<3.54)ring+=.42*plasma(back,3.14159265-angle,radial.x);
  vec3 glow=vec3(1.,.398,.11)*(.16*exp(-dist*6.)+.042*exp(-dist*1.82))*(1.-.68*radial.x);
  glow*=smoothstep(.89,1.02,b);
  float haze=exp(-abs(foot.y+.055*b*b)*3.9-abs(b-1.6)*1.33);
  glow+=smoothstep(.95,1.12,b)*vec3(.52,.17,.046)*haze*(1.-.72*radial.x);
  vec3 light=gas+glow+ring*exp(-gas.r*4.);
  if(b>1. && b<2.65) {
    vec2 sky=foot.xy-view.xy*1.95-radial.xy*(1.06/b+.22*exp(-3.*(b-1.)));
    light+=vec3(.74,.85,1.)*stars(sky,aa)*outside*(1.-smoothstep(1.65,2.65,b))*exp(-gas.r);
  }
  // Only residual haze reaches the outer fade. No rectangular mask across the disk wings.
  vec3 emission=(1.-exp(-light))*(1.-smoothstep(3.8,4.,b));
  vec4 col=vec4(emission,max(1.-outside,max(emission.r,max(emission.g,emission.b))));
  // The donor loses a thin green atmosphere along a bent stream. A moving pattern
  // follows the tangent into the approaching flow, warming to gold at impact.
  float u=(x-source.x)/2.03;
  if(view.z>0. && u>=0. && u<=1.) {
    float arc=sin(3.14159265*u);
    float center=mix(source.y,-.19,u)+.22*arc-.16*sin(6.2831853*u);
    float w=.0035+.060*arc+.014*u;
    float along=29.*u-t*.62, offset=(y-center)/w;
    if(abs(offset)<4.) {
      float braid=.48*sin(u*12.-t*.19)+.23*sin(u*19.+t*.14)+.13*u*sin(43.*u-t);
      float strand=exp(-abs(offset-braid)*7.)+.57*exp(-abs(offset+.58*sin(11.*u+t*.065))*8.);
      float mist=exp(-offset*offset*.83)*(.40+.35*noise(vec2(along,offset*1.4)));
      float knots=.66+.34*sin(along+.9*sin(along*.57));
      vec3 hue=mix(vec3(.11,.90,.47),vec3(.98,.50,.10),smoothstep(.58,.98,u));
      over(col,mix(hue,vec3(.75,1.,.82),.28*min(1.,strand)),(mist+.55*strand)*knots*(1.-smoothstep(.91,1.,u)));
    }
  }
  // An analytic rotating globe stays spherical and detailed in the eyepiece, even at 1:100.
  if(view.z>0. && dr<1.+edge) {
    vec3 n=vec3(d,sqrt(max(0.,1.-dot(d,d))));
    float lon=atan(n.x,n.z)+t*.019,lat=asin(clamp(n.y,-1.,1.));
    lon=atan(sin(lon),cos(lon));
    vec2 sphere=vec2(sin(lon)*cos(lat)+.37*sin(lat),cos(lon)*cos(lat)-.85*sin(lat));
    vec2 uv=vec2(lon,lat);
    vec2 delta;float coast2=81.;
    ${continents}
    float coast=sqrt(coast2);
    float relief=noise(sphere*17.)+.38*noise(sphere*45.);
    coast+=(relief-.66)*.28;
    float land=1.-smoothstep(.96,1.04,coast);
    vec3 terrain=mix(vec3(.035,.34,.15),vec3(.32,.55,.19),clamp(relief,0.,1.));
    terrain=mix(terrain,vec3(.67,.56,.30),.64*exp(-70.*(lat-.40)*(lat-.40)));
    vec3 earth=mix(mix(vec3(.025,.17,.39),vec3(.035,.49,.65),exp(-5.*max(0.,coast-1.))),terrain,land);
    earth=mix(earth,vec3(.85,.95,1.),smoothstep(1.18,1.38,abs(lat)+relief*.08));
    float clouds=noise(sphere*vec2(9.,17.)+vec2(2.1*sin(lat*5.+sin(lon)),sin(3.*lon)));
    earth=mix(earth,vec3(.94,.97,1.),smoothstep(.59,.77,clouds));
    earth=earth*(.22+.83*max(0.,dot(n,vec3(.73,.40,.55))))+vec3(.10,.48,.69)*pow(1.-n.z,3.);
    over(col,earth,1.-smoothstep(1.-edge,1.+edge,dr));
  }
  if(col.a<.007) discard;
  vec3 rgb=col.rgb/max(.001,col.a);
  oColor=vec4(rgb,col.a);oBright=vec4(rgb*.23,col.a);
}`;
  // Canvas keeps its fixed, layered silhouette. Curves are painted only when that
  // renderer actually draws it; several visits never pay for a fallback bitmap.
  const streamOrbit = () => {
    const samples=new Float64Array(71*3);
    for(let j=0;j<=70;j++){
      const u=j/70,arc=Math.sin(Math.PI*u);
      samples[j*3]=donor[0]+2.03*u;
      samples[j*3+1]=donor[1]*(1-u)-.19*u+.22*arc-.16*Math.sin(2*Math.PI*u);
      samples[j*3+2]=.039*arc;
    }
    return samples;
  };
  const paint = (canvas, time, lanes, stream) => {
    const g=canvas.getContext("2d"), unit=canvas.width/bounds[2];
    g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,canvas.width,canvas.height);
    g.setTransform(unit,0,0,-unit,-bounds[0]*unit,(bounds[1]+bounds[3])*unit);g.rotate(slope);
    g.fillStyle="#010102";g.beginPath();g.arc(0,0,1,0,Math.PI*2);g.fill();
    const orbit=(path,r,kind)=>{
      const disk=kind===0,upper=kind===1;
      for(let i=0;i<=64;i++){
        const a=(disk ? -Math.PI : upper ? 0 : Math.PI)+i*Math.PI/64;
        const x=Math.cos(a)*(upper?1+(r-1)*3.75:kind===2?1+(r-1)*1.6:r);
        const y=Math.sin(a)*r*(disk ? .135 : 1)/(disk?1:1+(upper ? .24 : .10)*x*x);
        if(!i)path.moveTo(x,y);else path.lineTo(x,y);
      }
    };
    const bands=(count,spread,kind)=>{
      const strokeScale=kind===1?3.7:kind===2?1.6:.49;
      for(let k=count;k>=0;k--){
        const u=k/count,r=1+spread*u,hot=.5+.5*Math.sin(k*2.21+.65*Math.sin(time*.09+k*.12));
        const green=Math.round(122+103*hot),blue=Math.round(23+121*hot),redEdge=Math.round(58+89*hot);
        const tint=(green<<16)|(blue<<8)|redEdge;
        let lane=lanes[kind][k];
        if(!lane){
          const path=typeof Path2D==="function"?new Path2D():null;
          if(path)orbit(path,r,kind);
          lane=lanes[kind][k]={path,tint:-1,gradient:null};
        }
        // The endpoints and alphas are fixed. Reuse the native gradient until a quantized colour actually changes.
        if(tint!==lane.tint){
          const grad=g.createLinearGradient(-r,0,r,0);
          grad.addColorStop(0,`rgba(255,${green},${blue},${1-.84*u})`);
          grad.addColorStop(1,`rgba(244,${redEdge},18,${.92-.84*u})`);
          lane.gradient=grad;lane.tint=tint;
        }
        g.strokeStyle=lane.gradient;g.lineWidth=spread/count*strokeScale+.002;
        if(lane.path)g.stroke(lane.path);
        else{g.beginPath();orbit(g,r,kind);g.stroke();}
      }
    };
    bands(54,.48,1);bands(24,.17,2);
    for(let i=0;i<9;i++){
      g.beginPath();
      for(let j=0;j<=70;j++){
        const at=j*3,x=stream[at],y=stream[at+1]+stream[at+2]*Math.sin(14*(j/70)+i*.8-time*.08);
        if(!j)g.moveTo(x,y);else g.lineTo(x,y);
      }
      g.strokeStyle=`rgba(83,233,151,${.36+.17*Math.sin(time*.25+i)})`;g.lineWidth=.006;g.stroke();
    }
    bands(96,2.12,0);
    g.fillStyle="#53a9a6";g.beginPath();g.arc(...donor,donorRadius,0,2*Math.PI);g.fill();
  };
  // A second small plate on Canvas retains the planet's detail through a 64× eyepiece.
  const fallbackPlanet = radius => {
    const geo=M.geometry(),r=radius*donorRadius;
    M.face(geo,[[-r,-r],[r,-r],[r,r],[-r,r]].map(p=>M.pushVert(geo,...p,0)),"#ffffff",{emissive:1});
    geo.castShadow=false;
    const cloud=[224,237,245], land=[57,140,66], sea=[14,66,131], air=[20,84,122];
    const rowForms=[],rowDistance=new Float64Array(landforms.length);
    let canvas,image,last=-Infinity;
    geo.imageSurface={rect:[-r,-r,2*r,2*r],blend:"alpha",cutout:true,time:0,fallback(){
      if(!canvas){canvas=document.createElement("canvas");canvas.width=canvas.height=96;image=canvas.getContext("2d").createImageData(96,96);}
      if(Math.abs(this.time-last)<1.)return canvas;
      last=this.time;
      const turn=2*Math.PI,spin=(last*.019)%turn;
      for(let y=0;y<96;y++){
        const ny=(47.5-y)/48,lat=Math.asin(ny),latitudeWarp=8*Math.sin(lat*15),latitudeShade=Math.cos(21*lat);
        let count=0;
        for(const form of landforms){
          const dy2=((lat-form[1])/form[3])**2;
          // The highest possible perturbed shoreline is 1.2. A shield beyond this latitude cannot cover a pixel.
          if(dy2<1.2){rowDistance[count]=dy2;rowForms[count++]=form;}
        }
        for(let x=0;x<96;x++){
          const nx=(x-47.5)/48,d=nx*nx+ny*ny;
          if(d>=1)continue;
          const nz=Math.sqrt(1-d),a=Math.atan2(nx,nz)+spin,lon=a>Math.PI?a-turn:a< -Math.PI?a+turn:a;
          const clouds=Math.sin(21*lat+2.6*Math.sin(5*lon+3*lat))+.65*Math.cos(13*lon-8*lat);
          let color=cloud,terrain=0;
          if(clouds<=1.04 && Math.abs(lat)<=1.24){
            color=sea;
            terrain=Math.sin(29*lon+latitudeWarp)*latitudeShade;
            for(let k=0;k<count;k++){
              const form=rowForms[k];
              if(((lon-form[0])/form[2])**2+rowDistance[k]+.20*terrain<1){color=land;break;}
            }
          }
          const light=.26+.74*Math.max(0,nx*.73+ny*.40+nz*.55);
          const i=(96*y+x)*4;
          for(let c=0;c<3;c++)image.data[i+c]=(color[c]+(color===land?terrain*12:0))*light+(1-nz)**3*air[c];
          image.data[i+3]=255;
        }
      }
      canvas.getContext("2d").putImageData(image,0,0);
      return canvas;
    }};
    return geo;
  };
  // Top to bottom winds the faces inward. Even the flat facets contain the full 4-radius
  // effect in every direction (4.2 * cos(pi/16)^2 > 4). Canvas keeps its cached bitmap.
  const shell = radius => {
    const profile=[];
    for(let i=0;i<=8;i++){
      const a=i*Math.PI/8;
      profile.push([i===8?0:4.2*radius*Math.sin(a),4.2*radius*Math.cos(a)]);
    }
    return M.lathe({profile,segments:16,color:"#ffffff",emissive:1});
  };
  const create = (parent,moonRadius,canvas) => {
    const radius=1.6*moonRadius,geo=canvas?M.geometry():shell(radius),rect=bounds.map(n=>n*radius);
    if(canvas){
      const [x,y,w,h]=rect;
      M.face(geo,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(p=>M.pushVert(geo,...p,0)),"#ffffff",{emissive:1});
    }
    geo.castShadow=false;geo.fogPierce=1;
    let bitmap,lanes,stream,last=-Infinity;
    const surface={rect,blend:"alpha",cutout:true,vertex,radius,accretion:fragment,time:0,flare:0,
      fallback(){
        if(!bitmap){bitmap=document.createElement("canvas");bitmap.width=816;bitmap.height=396;lanes=[[],[],[]];stream=streamOrbit();}
        if(Math.abs(this.time-last)>=.25){paint(bitmap,this.time,lanes,stream);last=this.time;}
        return bitmap;
      }};
    geo.imageSurface=surface;
    const node=S.createNode({geometry:geo,position:{x:0,y:height,z:depth}});
    node.rotation.y=Math.PI;node.rotation.x=tilt;S.addChild(parent,node);
    const dx=radius*(cs*donor[0]-sn*donor[1]),dy=radius*(sn*donor[0]+cs*donor[1]);
    const planet={x:node.position.x-dx,y:node.position.y+dy*Math.cos(tilt),z:node.position.z-dy*Math.sin(tilt)};
    const detail=canvas ? fallbackPlanet(radius) : null;
    if(detail)S.addChild(node,S.createNode({geometry:detail,position:{x:dx,y:dy,z:.05}}));
    return {center:node.position,planet,radius,planetRadius:radius*donorRadius,
      calm:false,
      get flare(){return surface.flare;},
      update(dt){
        surface.time+=dt;
        const pulse=Math.max(0,1-Math.abs(surface.time%47-31)/3);
        surface.flare=canvas || this.calm ? 0 : pulse*pulse*(3-2*pulse);
        if(detail)detail.imageSurface.time=surface.time;
      }};
  };
  BL.pokerBlackHole=Object.freeze({create});
})();
