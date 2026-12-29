// Shared reptile models. Each wearer owns the joint nodes and shares the immutable meshes.
(() => {
  "use strict";
  const BL = window.BL, { geometry, pushVert, face } = BL.models, { hexToRgb } = BL.math;
  const { createNode, addChild } = BL.scene;
  const crocodileHead = jaw => {
    const g = geometry(), palette = ["#404a33", "#4c5639", "#566042", "#626747", "#727655",
      "#414632", "#2a2e23", "#777860", "#96957c", "#afa98a"].map(hexToRgb);
    // From the neck to the premaxillary bulb: z, half-width, crown, closed lip line and underside.
    const rows = [
      [0.94, 0.19, 0.535, 0.381, 0.296], [1.04, 0.278, 0.570, 0.373, 0.273],
      [1.16, 0.326, 0.605, 0.366, 0.254], [1.28, 0.333, 0.600, 0.358, 0.248],
      [1.39, 0.299, 0.550, 0.350, 0.254], [1.49, 0.259, 0.510, 0.347, 0.263],
      [1.62, 0.232, 0.477, 0.359, 0.277], [1.72, 0.222, 0.468, 0.345, 0.274],
      [1.81, 0.207, 0.460, 0.347, 0.278], [1.92, 0.167, 0.458, 0.375, 0.291],
      [2.02, 0.153, 0.475, 0.361, 0.291], [2.12, 0.164, 0.498, 0.362, 0.298],
      [2.185, 0.145, 0.495, 0.373, 0.315], [2.226, 0.100, 0.474, 0.386, 0.340],
      [2.245, 0.038, 0.452, 0.398, 0.366], [2.248, 0.013, 0.432, 0.407, 0.392]
    ];
    // Clockwise looking down the muzzle: both lips share a narrow strip of dark mesh.
    const ivory = hexToRgb("#c8c2a2");
    const section = [[1,.045],[.94,.47],[.81,.82],[.58,1],[.30,.98],[0,.94],
      [-.30,.98],[-.58,1],[-.81,.82],[-.94,.47],[-1,.045],
      [-.989,-.085],[-.96,-.42],[-.78,-.81],[-.40,-.98],[0,-1],
      [.40,-.98],[.78,-.81],[.96,-.42],[.989,-.085]];
    const bands = [1,2,3,2,2,2,2,3,2,1,6,7,8,8,9,9,8,8,7,6];
    // Split at the lip from the cheek forward. Both halves close on the
    // same contour and have an inner surface that shows when the jaw drops.
    const hinge = 3, palate = hexToRgb("#603a36"), tongue = hexToRgb("#925851");
    const ring = (mesh, row, from, to) => {
      const [z,w,top,lip,base] = row, ids = [];
      for (let i=from; i<=to; i++) {
        const [u,v] = section[i % section.length];
        ids.push(pushVert(mesh,w*u,lip + v*(v<0 ? lip-base : top-lip),z));
      }
      return ids;
    };
    const rings = rows.map((row,j) => ring(g,row,0,j <= hinge ? 19 : 10));
    const lower = rows.slice(hinge).map(row => ring(jaw,row,10,20));
    for (let j=1; j<rings.length; j++) {
      const a=rings[j-1], b=rings[j];
      for (let i=0; i<(j <= hinge ? 20 : 10); i++) {
        // The dorsal skin between the lip shoulders is tessellated below.
        if (j <= 12 && i >= 1 && i < 9) continue;
        const next=(i+1)%section.length;
        face(g,[a[i],a[next],b[next],b[i]],palette[bands[i]]);
      }
      if (j <= hinge) continue;
      const c=lower[j-hinge-1], d=lower[j-hinge];
      for (let i=0; i<10; i++) face(jaw,[c[i],c[i+1],d[i+1],d[i]],palette[bands[i+10]]);
      face(g,[a[10],a[0],b[0],b[10]],palate);
      face(jaw,[c[10],c[0],d[0],d[10]],tongue);
    }
    face(g,rings[0].slice().reverse(),palette[0]); face(g,rings.at(-1),palette[3]);
    face(g,[...rings[hinge].slice(10),rings[hinge][0]],palate);
    face(jaw,lower[0].slice().reverse(),tongue); face(jaw,lower.at(-1),palette[8]);

    const rowAt = (z) => {
      let j=1;
      while (j<rows.length-1 && rows[j][0]<z) j++;
      const a=rows[j-1], b=rows[j], t=(z-a[0])/(b[0]-a[0]);
      return a.map((v,i)=>v+(b[i]-v)*t);
    };
    const crown = (u,z) => {
      const [,w,top,lip]=rowAt(z), x=Math.abs(u);
      let i=0;
      while (i<4 && x<section[i+1][0]) i++;
      const [ax,ay]=section[i], [bx,by]=section[i+1], v=ay+(by-ay)*(x-ax)/(bx-ax);
      return [w*u,lip+(top-lip)*v,z];
    };
    // Tessellate the skin itself. Each irregular plate shares its edges with its neighbours;
    // a narrow bevel around the plate catches the light without a second skin above the skull.
    const grain = (i,j) => { const n=Math.sin(39.73*i+71.27*j)*43758.5453; return n-Math.floor(n); };
    const sites=[], field=.94*.27, start=rows[0][0], end=rows[12][0];
    const skinTones=["#535e40","#566043","#596345","#556041","#515b3e"].map(hexToRgb);
    for(let r=0;r<18;r++) for(let c=0;c<8;c++) {
      sites.push([(c+.5+(grain(r+2,c)-.5)*.84)/8*2*field-field,
        start+(r+.5+(grain(c+3,r+1)-.5)*.84)/18*(end-start)]);
    }
    // Clip a tile to the perpendicular bisector between two seed points.
    const clip = (poly, nx, nz, limit) => {
      const out=[];
      for(let i=0;i<poly.length;i++) {
        const a=poly[i], b=poly[(i+1)%poly.length], da=a[0]*nx+a[1]*nz-limit, db=b[0]*nx+b[1]*nz-limit;
        if(da<=0) out.push(a);
        if((da<0)!==(db<0)) { const t=da/(da-db);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]); }
      }
      return out;
    };
    const skinVertex=(x,z,rise)=>{const p=crown(x/.27,z);return pushVert(g,p[0],p[1]+rise,p[2]);};
    for (const [id,site] of sites.entries()) {
      let poly=[[-field,start],[-field,end],[field,end],[field,start]];
      for(const other of sites) {
        const nx=other[0]-site[0], nz=other[1]-site[1];
        if((!nx && !nz) || Math.abs(nx)>.19 || Math.abs(nz)>.19) continue;
        poly=clip(poly,nx,nz,nx*(other[0]+site[0])/2+nz*(other[1]+site[1])/2);
      }
      const rim=[],top=[];
      const tone=skinTones[Math.floor(grain(id,3)*skinTones.length)];
      for(let i=0;i<poly.length;i++) {
        const a=poly[i], b=poly[(i+1)%poly.length], cuts=[0];
        // Split where the underlying profile turns, including along the join to the sides and nose.
        for(const [z] of rows) if((a[1]-z)*(b[1]-z)<0) cuts.push((z-a[1])/(b[1]-a[1]));
        for(const [u] of section.slice(2,9)) if((a[0]-u*.27)*(b[0]-u*.27)<0) cuts.push((u*.27-a[0])/(b[0]-a[0]));
        cuts.sort((v,w)=>v-w);
        for(const t of cuts) {
          const x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
          rim.push(skinVertex(x,z,0));
          top.push(skinVertex(x+(site[0]-x)*.065,z+(site[1]-z)*.065,.0016));
        }
      }
      const center=skinVertex(site[0],site[1],.0028+grain(id,11)*.0015);
      for(let i=0;i<rim.length;i++) {
        const j=(i+1)%rim.length;
        face(g,[rim[i],rim[j],top[j],top[i]],palette[1]);
        face(g,[top[i],top[j],center],tone);
      }
    }

    // A stack of oval contours in a tangent plane: skin, raised rim, aperture, then the surface inside it.
    const inset = (side, x, y, z, normal, contours, almond=false) => {
      const [nx,ny,nz]=normal, len=Math.hypot(nx,ny,nz), a=nx/len,b=ny/len,d=nz/len;
      const flat=Math.hypot(a,b), vx=-side*b/flat, vy=side*a/flat;
      const ux=vy*d, uy=-vx*d, uz=vx*b-vy*a;
      const count=16;
      let outer;
      for (const [width,height,depth,color,blend=0,upper=0] of contours) {
        const loop=[];
        for(let i=0;i<count;i++) {
          const angle=i*Math.PI*2/count, cs=Math.cos(angle), sn=Math.sin(angle);
          const u=width*cs, v=height*sn*(almond?1-.32*Math.abs(cs):1), w=depth+upper*Math.max(0,sn);
          const zz=z+uz*u+d*w, widthAt=rowAt(zz)[1];
          let xx=x+ux*u+vx*v+a*w, yy=y+uy*u+vy*v+b*w;
          if(blend) {
            xx+= (Math.max(-widthAt*.98,Math.min(widthAt*.98,xx))-xx)*blend;
            const surface=crown(Math.min(1,Math.abs(xx/widthAt)),zz)[1];
            yy+=(surface+w-yy)*blend;
          }
          loop.push(pushVert(g,xx,yy,zz));
        }
        const ink=hexToRgb(color);
        if(outer) for(let i=0;i<count;i++) {
          const j=(i+1)%count; face(g,[outer[i],outer[j],loop[j],loop[i]],ink);
        }
        outer=loop;
      }
      face(g,outer,hexToRgb(contours.at(-1)[3]));
    };
    for (const side of [-1,1]) {
      const eye=crown(side*.71,1.250);
      inset(side,...eye,[side*.80,.59,.12],[
        [.185,.090,-.005,"#465037",1],[.146,.068,.017,"#535d40",.72,.004],
        [.104,.051,.030,"#606a47",.22,.005],[.078,.037,.030,"#4c5637",.06],
        [.068,.027,.031,"#333b2a"],[.039,.026,.034,"#706642"],
        [.023,.024,.037,"#9f8543"],[.006,.022,.0385,"#ac9050"],
        [.003,.016,.039,"#1c2016"]
      ],true);
      const nose=crown(side*.48,2.128);
      inset(side,...nose,[side*.23,.94,.24],[
        [.078,.044,-.004,"#515b3c",1],[.055,.030,.008,"#626c47",1],
        [.042,.022,.013,"#68724e",1],[.035,.015,.012,"#4c5539",1],
        [.030,.011,.007,"#343b29",1],[.021,.007,.006,"#20261b",1]
      ]);
      // The lower fourth tooth rises into the constriction before the expanded tip.
      for (const [z,h,rad] of [[1.405,-.022,.010],[1.50,-.031,.012],[1.59,-.042,.015],
        [1.685,-.058,.017],[1.77,-.031,.012],[1.84,-.024,.011],[1.928,.060,.017],
        [2.01,-.031,.011],[2.084,-.022,.009],[2.154,.020,.008]]) {
        const [,width,,lip]=rowAt(z), rootY=lip+(h>0?-.024:.013), tooth=h>0?jaw:g;
        let prev;
        for(const [t,radius] of [[0,rad],[.34,rad*.89],[.76,rad*.44],[1,rad*.06]]) {
          const loop=[];
          for(let i=0;i<7;i++) {
            const ang=(h<0?1:-1)*2*Math.PI*i/7;
            loop.push(pushVert(tooth,side*(width-.005+.010*Math.sin(t*2.2))+radius*Math.cos(ang),
              rootY+t*h,z-.009*t*t+radius*Math.sin(ang)));
          }
          if(prev) for(let i=0;i<7;i++) face(tooth,[prev[i],prev[(i+1)%7],loop[(i+1)%7],loop[i]],t<.5?palette[8]:ivory);
          prev=loop;
        }
      }
      // Pinprick pigment along the lower lip breaks up the pale jaw at close range.
      for(let i=0;i<33;i++) {
        const z=1.37+i*.024+grain(i,4)*.008, [,w,,lip,base]=rowAt(z);
        const v=.18+.23*grain(i,7), u=.989+(.96-.989)*(v-.085)/(.42-.085);
        const x=side*(w*u+.0014), y=lip-v*(lip-base), r=.0024+grain(9,i)*.0024;
        const ids=[];
        for(let j=0;j<6;j++) {
          const t=-side*j*Math.PI/3; ids.push(pushVert(jaw,x,y+Math.sin(t)*r,z+Math.cos(t)*r*1.15));
        }
        face(jaw,ids,palette[5]);
      }
    }
    return g;
  };
  const build = (dragon) => {
    const M = BL.models, waist = [], pelvis = [], chest = [], skull = [];
    const inks = dragon ? ["#624837","#80583b","#a77447","#b68854","#dfbb83","#ddb889"] : ["#252c20", "#303a27", "#4a533a", "#586144", "#6b7352", "#a69d6b"];
    const hide = inks.map(hexToRgb);
    const dorsal = (dragon ? ["#b77c42","#cc9555","#b8824b","#ae773f","#d09b62"] : ["#505b3e", "#596345", "#556041", "#515b3e", "#586344"]).map(hexToRgb);
    const flank = (dragon ? ["#d5a364","#c5975b","#ad8151","#c08850","#dbb276"] : ["#5a6344", "#606948", "#646b49", "#596345", "#656c4b"]).map(hexToRgb);
    const belly = (dragon ? ["#ecd3aa","#e8cda3","#e1c798","#ddc59b","#ddbf94"] : ["#939078", "#96947a", "#a19d81", "#a6a188", "#9b987d"]).map(hexToRgb);
    const crease = (dragon ? ["#8c623c","#aa7847","#c3ab84"] : ["#475139", "#535d40", "#898873"]).map(hexToRgb);
    const grain = (a, b) => { const n = Math.sin(a * 57.13 + b * 31.71) * 43758.55; return n - Math.floor(n); };
    // Shared tile edges wrap the whole surface. Alternate rows offset by half a scale.
    // The small bevel is part of the hide, so the flanks catch light as the trunk bends.
    const scaledHide = (count, columns, surface, relief, seed, limbSkin = false, scaleColor = null) => {
      const g = geometry(), period = 2 * columns, edges = [], coords = [];
      const vertex = (u, t, rise) => pushVert(g, ...surface(u * Math.PI * 2, t, rise));
      for (let row = 0; row <= count; row++) {
        edges[row] = []; coords[row] = [];
        for (let i = 0; i < period; i++) {
          const u = (i + (grain(seed + row, i) - .5) * .64) / period;
          const t = (row + (row && row < count ? (grain(i, seed + row) - .5) * .44 + (i % 2 ? .12 : -.12) : 0)) / count;
          coords[row].push([u, t]); edges[row].push(vertex(u, t, 0));
        }
      }
      for (let row = 0; row < count; row++) for (let c = 0; c < columns; c++) {
        const i = 2 * c + row % 2, uc = (i + 1) / period, tc = (row + .5) / count;
        const sun = Math.sin(uc * 2 * Math.PI);
        const band = sun < -.38 && !limbSkin ? 2 : sun < .46 ? 1 : 0;
        const tones = band === 2 ? belly : band === 1 ? flank : dorsal;
        const tone = scaleColor ? scaleColor(uc, tc, grain(row + seed, c + 3)) :
          tones[Math.floor(grain(row + seed, c + 3) * tones.length)];
        const seam = scaleColor ? tone.map(v => Math.round(v * .94)) : crease[band];
        const rim = [], inset = [];
        for (const [r, k] of [[row,i],[row,i+1],[row,i+2],[row+1,i+2],[row+1,i+1],[row+1,i]]) {
          const n = k % period, uv = coords[r][n], u = uv[0] + Math.floor(k / period);
          rim.push(edges[r][n]);
          inset.push(vertex(u + (uc-u)*.09, uv[1]+(tc-uv[1])*.09, relief * .46));
        }
        const peak = vertex(uc, tc - .09 / count, relief * (.78 + grain(c, row + seed) * .38));
        for (let j = 0; j < 6; j++) {
          const n = (j + 1) % 6;
          face(g, [rim[j], rim[n], inset[n], inset[j]], seam);
          face(g, [inset[j], inset[n], peak], tone);
        }
      }
      face(g, edges[0].slice().reverse(), flank[0]); face(g, edges[count], flank[0]);
      return g;
    };
    const profile = (rows, bands, columns, seed, relief, color = null) => scaledHide(bands, columns, (angle, t, rise) => {
      const z = rows[0][0] + (rows.at(-1)[0] - rows[0][0]) * t;
      let i = 1;
      while (i < rows.length - 1 && rows[i][0] < z) i++;
      const a = rows[i-1], b = rows[i], f = (z-a[0])/(b[0]-a[0]);
      const w = a[1]+(b[1]-a[1])*f, y = a[2]+(b[2]-a[2])*f, h = a[3]+(b[3]-a[3])*f;
      return [(w+rise)*Math.cos(angle), y+(h+rise)*Math.sin(angle), z];
    }, relief, seed, false, color);
    // A low keeled plate with a sloping base so the outer rows sit flush on the flanks.
    const ridge = (x, y, z, w, h, d, slope = 0) => {
      const g = M.geometry(), v = (dx, dy, dz) => M.pushVert(g, x + dx, y + dy + slope * dx, z + dz);
      v(-w * 0.64, 0, -d); v(w * 0.64, 0, -d); v(w, 0, -d * 0.25);
      v(w * 0.81, 0, d); v(-w * 0.81, 0, d); v(-w, 0, -d * 0.25);
      v(0, h, -d * 0.42); v(0, h * 0.52, d * 0.72);
      M.face(g, [0, 6, 1], hide[2]); M.face(g, [1, 6, 2], hide[3]);
      M.face(g, [2, 6, 7, 3], hide[3]); M.face(g, [3, 7, 4], hide[2]);
      M.face(g, [4, 7, 6, 5], hide[4]); M.face(g, [5, 6, 0], hide[3]);
      return g;
    };
    // Overlapping, rounded ends keep the hide closed when the pelvic and pectoral girdles turn.
    // A bearded dragon has a broad, low ribcage between its girdles. Keep the nape and tail junction narrow.
    const spread = z => 1 + .56 * Math.sin(Math.PI * Math.max(0, Math.min(1,(z+.91)/1.98))) ** 1.4;
    const torso = rows => dragon ? rows.map(([z,w,y,h]) => {
      const breadth = spread(z), fullness = breadth - 1;
      return [z, w*breadth, y+.06*fullness, h*(1+.43*fullness)];
    }) : rows;
    // Sample markings in body coordinates so the saddles meet across the moving girdles.
    const dragonPigment = (u,z,noise,tail=0) => {
      const a=u*2*Math.PI, h=Math.sin(a), x=Math.abs(Math.cos(a));
      const phase=19*z+.55*Math.sin(6*z)+3.6*x*(1-tail)+.2*Math.sin(4*a)-7*tail**2;
      const dorsal=Math.max(0,h);
      const saddle=Math.max(0,Math.cos(phase))**1.7*
        (dorsal*Math.min(1,2.3*x)*(1-tail)+tail*(.55+.45*h));
      const buff=Math.max(0,Math.cos(phase-1.15))**3*dorsal;
      const belly=Math.min(1,Math.max(0,(.12-h)*2.2));
      const fleck=13*(noise-.5)+2*Math.sin(25*z+3*a);
      return [181-48*saddle+24*buff+32*belly,137-42*saddle+27*buff+44*belly,
        91-25*saddle+23*buff+51*belly].map(v=>Math.round(v+fleck));
    };
    const trunkSkin = (rings,bands,seed) => {
      if (!dragon) return profile(rings,bands,26,seed,.0047);
      const first=rings[0][0], span=rings.at(-1)[0]-first;
      return profile(rings,bands+3,32,seed,.0018,(u,t,noise)=>dragonPigment(u,first+t*span,noise));
    };
    const pelvisRings = torso([[-0.91, 0.22, 0.37, 0.16], [-0.65, 0.34, 0.39, 0.21], [-0.37, 0.397, 0.40, 0.224], [-0.24, 0.375, 0.40, 0.21], [-0.16, 0.31, 0.40, 0.18]]);
    pelvis.push(trunkSkin(pelvisRings,10,9));
    const waistRings = torso([[-0.47, 0.33, 0.40, 0.192], [-0.33, 0.398, 0.40, 0.224], [-0.08, 0.413, 0.40, 0.23], [0.20, 0.40, 0.40, 0.22], [0.34, 0.32, 0.40, 0.176]]);
    waist.push(trunkSkin(waistRings,11,17));
    const chestRings = torso([[0.08, 0.325, 0.40, 0.18], [0.23, 0.397, 0.40, 0.219], [0.62, 0.31, 0.39, 0.19], [0.93, 0.267, 0.40, 0.16], [1.08, 0.25, 0.416, 0.145], [1.16, 0.22, 0.423, 0.125]]);
    chest.push(trunkSkin(chestRings,14,31));
    const dragonHead = () => {
      const g = geometry();
      // Each section gives z, half-width, lip height, crown and underside. The eyes sit behind the short muzzle.
      const skull = [[.91,.176,.459,.592,.376],[1.01,.306,.471,.646,.350],
        [1.11,.391,.479,.679,.339],[1.20,.385,.479,.703,.345],[1.30,.338,.477,.709,.357],
        [1.40,.277,.477,.666,.371],[1.50,.213,.481,.614,.393],[1.60,.152,.487,.578,.416],
        [1.665,.109,.491,.562,.438],[1.685,.080,.496,.546,.451],
        [1.700,.050,.497,.531,.468],[1.708,.023,.498,.516,.482],[1.710,.009,.498,.505,.492]];
      const section = (rows,z) => {
        let i=1;
        while (i<rows.length-1 && rows[i][0]<z) i++;
        const a=rows[i-1],b=rows[i],t=Math.max(0,Math.min(1,(z-a[0])/(b[0]-a[0])));
        return a.map((v,k)=>v+(b[k]-v)*t);
      };
      const surface = (z,angle,rise=0) => {
        const [,w,lip,top,bottom]=section(skull,z),s=Math.sin(angle),c=Math.cos(angle);
        // Flat cheeks, a shallow saddle between the brows, and a fleshy pad along each jaw.
        const brow = Math.exp(-(((z-1.29)/.118)**2 + ((s-.79)/.18)**2));
        const y=s<0 ? lip+(lip-bottom)*s : lip+(top-lip)*s**.88 + .027*brow;
        return [Math.sign(c)*(w+rise)*Math.abs(c)**.73,y+rise*s,z];
      };
      // Pigment follows the anatomy across tile boundaries, with a buff lip, an ochre streak
      // behind each eye and a broken pale stripe running from the eye towards the ear.
      const skinColor=(u,t,noise)=>{
        const h=Math.sin(u*2*Math.PI),z=.91+t*.775;
        const temporal=Math.exp(-(((z-1.17)/.17)**4));
        const band=temporal*Math.exp(-(((h-.44-.60*(z-1.18))/.16)**2));
        const stripe=temporal*Math.exp(-(((h-.24-.60*(z-1.18))/.088)**2));
        const cream=Math.max(0,1-Math.abs(h+.065)/.43);
        const freckle=(noise-.5)*13+3*Math.sin(z*37+h*14);
        return [178+24*cream-32*band+18*stripe,137+32*cream-37*band+26*stripe,
          91+33*cream-22*band+24*stripe].map(v=>Math.round(v+freckle));
      };
      const skin=scaledHide(27,34,(a,t,r)=>surface(.91+t*.800,a,r),.00135,146,false,skinColor);
      const vert=p=>pushVert(g,...p);
      const strip=(a,b,ink)=>{
        for(let i=0;i<a.length;i++){const j=(i+1)%a.length;face(g,[a[i],a[j],b[j],b[i]],ink);}
      };
      // A low oval rim follows the skull even where the muzzle narrows. The upper eyelid hangs over the iris.
      const socket=(side,z,angle,contours)=>{
        let prev;
        for(const [w,h,rise,color] of contours){
          const ring=[];
          for(let i=0;i<20;i++){
            const t=-side*i*Math.PI/10, a=angle+h*Math.sin(t)*(1-.25*Math.abs(Math.cos(t))),zz=z+w*Math.cos(t);
            const p=surface(zz,side===1?a:Math.PI-a,rise);
            ring.push(vert(p));
          }
          if(prev) strip(prev,ring,hexToRgb(color));
          prev=ring;
        }
        face(g,prev,hexToRgb(contours.at(-1)[3]));
      };
      for(const side of [-1,1]){
        // The lip closes into a shallow dark crease, widest near the hinge.
        let last;
        for(let i=0;i<=32;i++){
          const t=i/32,z=1.09+.620*t,a=.010+.041*Math.sin(t*Math.PI*2), gap=.012+.014*(1-t);
          const q=side>0?a:Math.PI-a,lo=q-side*gap;
          const ids=[vert(surface(z,q,.005)),vert(surface(z,lo,.0055)),vert(surface(z,lo-side*.067,.005))];
          if(last) for(let k=0;k<2;k++) {
            const quad=[last[k],ids[k],ids[k+1],last[k+1]];
            face(g,side>0?quad:quad.reverse(),hexToRgb(k?"#c4996c":"#684b36"));
          }
          last=ids;
        }
        // Use a tangent plane for the exposed eyeball. The pupil stays circular across
        // the angular cheek, while the overhanging upper lid narrows the opening.
        const eyeZ=1.31, eyeAngle=side>0?.50:Math.PI-.50;
        const eye=surface(eyeZ,eyeAngle,.009);
        const back=surface(eyeZ-.003,eyeAngle),front=surface(eyeZ+.003,eyeAngle);
        const slope=(front[0]-back[0])/.006, norm=Math.hypot(slope,1);
        const eyeVertex=(along,up,depth)=>vert([eye[0]+(slope*along+side*depth)/norm,
          eye[1]+up,eye[2]+(along-side*slope*depth)/norm]);
        const irisInks=["#a1834e","#b39759","#b99d60","#ad9050","#b39358"].map(hexToRgb);
        let outer;
        for(const [layer,[w,h,depth,shade]] of [
          [.059,.032,-.003,"#ac8961"],[.052,.025,.006,"#bc9e70"],
          [.048,.021,.008,"#6a5640"],[.044,.019,.009,"#92784e"],
          [.024,.019,.011,"#b29455"],[.013,.013,.012,"#a0834e"],[.011,.011,.0125,"#332f26"]
        ].entries()){
          const ring=[];
          for(let i=0;i<32;i++){
            const t=-side*i*Math.PI/16, c=Math.cos(t),v=Math.sin(t);
            const lid=layer<5 ? 1-.33*c*c : 1;
            ring.push(eyeVertex(w*c,h*v*lid-(layer<5&&v>0?.003*v*v:0),depth));
          }
          if(outer)for(let i=0;i<32;i++){
            const j=(i+1)%32;
            face(g,[outer[i],outer[j],ring[j],ring[i]],layer===4||layer===5?
              irisInks[Math.floor(grain(i,32)*5)]:hexToRgb(shade));
          }
          outer=ring;
        }
        face(g,outer,hexToRgb("#302d26"));
        const glint=[];
        for(let i=0;i<8;i++)glint.push(eyeVertex(.004+.0023*Math.cos(i*Math.PI/4),
          .005+.0023*Math.sin(i*Math.PI/4),.0132));
        face(g,glint,hexToRgb("#e1d6be"));
        socket(side,1.092,.34,[[.047,.249,-.001,"#a48056"],[.040,.209,.009,"#c39f70"],
          [.033,.164,.008,"#745f49"],[.025,.131,.006,"#826e55"]]);
        socket(side,1.599,.46,[[.024,.141,-.002,"#ac855a"],[.020,.116,.005,"#c39d72"],
          [.014,.081,.006,"#6f5942"],[.009,.048,.006,"#514635"]]);

        // Imbricated triangular scales form a broken ridge over the eye and behind the ear.
        // Their bases conform to the cheek and their free points lean towards the nape.
        const scute=(z,a,w,h,rise,sweep,ink)=>{
          const vertex=(zz,aa,r)=>vert(surface(zz,side>0?aa:Math.PI-aa,r));
          const root=[vertex(z+w,a,.001),vertex(z,a+h,.002),
            vertex(z-w,a,.001),vertex(z,a-h,.002)];
          const keel=vertex(z-w*.22,a,rise*.54),tip=vertex(z-w-sweep,a+.019,rise);
          for(let k=0;k<4;k++){
            const triangle=[root[k],root[(k+1)%4],k===1||k===2?tip:keel];
            face(g,side>0?triangle:triangle.reverse(),ink);
          }
          for(const j of [1,3]){
            const tri=j===1?[root[j],tip,keel]:[root[j],keel,tip];
            face(g,side>0?tri:tri.reverse(),ink);
          }
        };
        const lipInks=["#cfaf85","#d8ba8f","#c7a480","#d4b38b"].map(hexToRgb);
        for(let i=0;i<17;i++){
          const t=i/16,z=1.204+.465*t,w=.0126,lower=.039+.038*Math.sin((z-1.09)/.620*Math.PI*2);
          const height=.065+.043*grain(i,17);
          const shield=[[w,lower+.016],[w*.80,lower+height],[-w*.55,lower+height+.014],
            [-w,lower+.034],[-w*.74,lower]].map(([dz,a])=>vert(surface(z+dz,side>0?a:Math.PI-a,.0037)));
          face(g,side>0?shield.reverse():shield,lipInks[i%4]);
        }
        const browInks=["#b99a6f","#c3a57c","#bc9869","#c4a477"].map(hexToRgb);
        for(let i=0;i<11;i++){
          const t=i/10, arch=Math.sin(Math.PI*t);
          scute(1.236+.148*t,.59+.13*arch,.009,.048,.007+.004*arch,.002,browInks[i%4]);
        }
        for(let row=0;row<2;row++)for(let i=0;i<9;i++){
          const t=i/8,z=.989+.218*t+.009*row;
          const a=.50+row*.30+.064*t+.033*grain(i,row);
          const height=(.018+.045*Math.sin(Math.PI*(.18+.79*t)))*(1-row*.37)*(.75+.40*grain(i,12+row));
          scute(z,a,.016,.075,height,height*.62,browInks[(i+row)%4]);
        }
      }

      // A continuous throat pouch supports the beard. Around each transverse fold, the scales turn
      // from swept cheek spines at the sides to shorter downward-facing points under the chin.
      const throat=[[.908,.145,.455,.095],[.987,.30,.465,.183],[1.09,.379,.471,.220],
        [1.20,.382,.469,.224],[1.31,.339,.462,.201],[1.42,.263,.461,.153],
        [1.51,.170,.456,.093],[1.567,.076,.459,.048]];
      const beardPoint=(z,a,lift=0)=>{
        const [,w,y,d]=section(throat,z);
        return [(w+lift)*Math.sin(a),y-(d+lift)*Math.cos(a),z];
      };
      const rootInks=["#694e3d","#73533e","#785a45","#644b3c"].map(hexToRgb);
      const faceInks=["#927054","#987354","#88664c","#a27e59"].map(hexToRgb);
      const tips=["#cdaa7b","#ceaa7c","#dfc197","#bd996f"].map(hexToRgb);
      const rows=12,cols=24;let prev;
      for(let j=0;j<=rows;j++){
        const z=.908+.659*j/rows,ring=[];
        for(let i=0;i<=cols;i++)ring.push(vert(beardPoint(z,-1.65+3.30*i/cols)));
        if(prev)for(let i=0;i<cols;i++)face(g,[prev[i],prev[i+1],ring[i+1],ring[i]],rootInks[(i+2*j)%4]);
        prev=ring;
      }
      // Broad overlapping bases, a keeled shoulder and a lighter, swept tip. Vary length and angle
      // across rows so the edge breaks into individual points at pet scale.
      for(let j=0;j<10;j++)for(let i=0;i<19;i++){
        const t=(j+.5)/10, z=.974+.545*t+(grain(i,j)-.5)*.009;
        const a=(i-9+((j%2)-.5)*.43+(grain(j,i+8)-.5)*.23)*.171;
        const sn=Math.sin(a),cs=Math.cos(a),edge=Math.abs(sn);
        const flare=Math.sin(Math.PI*(.12+.84*t));
        const length=(.031+.153*edge**2.1)*(.48+.52*flare)*(.78+.38*grain(j+4,i));
        const p=beardPoint(z,a), dx=sn*length,dy=-(.48+.52*cs)*length,dz=-length*(.22+.47*t+.28*grain(i,j+25));
        const root=[vert(beardPoint(z+.031,a,.002)),vert(beardPoint(z+.003,a-.115,.002)),
          vert(beardPoint(z-.026,a,.002)),vert(beardPoint(z+.003,a+.115,.002))];
        const mid=root.map((id,k)=>{
          const o=id*3;
          return vert([g.verts[o]*.48+p[0]*.52+dx*.46,
            g.verts[o+1]*.48+p[1]*.52+dy*.42,g.verts[o+2]*.48+p[2]*.52+dz*.31+(k===0?.009:0)]);
        });
        const tip=vert([p[0]+dx,p[1]+dy,p[2]+dz]), shade=Math.floor(grain(i+5,j+6)*4);
        for(let k=0;k<4;k++){
          const n=(k+1)%4;
          face(g,[root[k],root[n],mid[n],mid[k]],k===0?faceInks[shade]:rootInks[shade]);
          face(g,[mid[k],mid[n],tip],k<2?tips[shade]:faceInks[shade]);
        }
      }
      return M.merge(skin,g);
    };
    const jaw = dragon ? null : geometry();
    skull.push(dragon ? dragonHead() : crocodileHead(jaw));
    const hideAt = (z) => z < -0.33 ? pelvis : z < 0.22 ? waist : chest;
    // Seat the larger dorsal scutes against the same elliptical cross section as the finer hide.
    const topAt = (rings, x, z) => {
      const i = Math.max(1, rings.findIndex((row) => row[0] >= z)), a = rings[i - 1], b = rings[i];
      const t = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0])));
      const width = a[1] + (b[1] - a[1]) * t, h = a[3] + (b[3] - a[3]) * t;
      const u = Math.abs(x) / width;
      const top = Math.sqrt(Math.max(0,1-u*u));
      return a[2] + (b[2] - a[2]) * t + h * top;
    };
    for (let row = 0; row < 15; row++) {
      const z = -0.76 + row * 0.119, skin = hideAt(z);
      const rings = skin === pelvis ? pelvisRings : skin === waist ? waistRings : chestRings;
      const taper = 1 - 0.33 * Math.min(1, Math.abs(z) ** 2);
      if (dragon) {
        // A double fringe grows out of the widest part of each flank. Embed each root
        // in its own girdle so the points follow the animal through a lateral bend.
        const fringe=geometry();
        const i=rings.findIndex(r=>r[0]>=z),a=rings[i-1],b=rings[i],t=(z-a[0])/(b[0]-a[0]);
        const width=a[1]+(b[1]-a[1])*t, height=a[3]+(b[3]-a[3])*t, y=a[2]+(b[2]-a[2])*t;
        for(const side of [-1,1]) for(let k=0;k<5;k++){
          const outer=k<3, angle=outer ? .09 : .40, zz=z+(k-(outer?1:3.5))*.039;
          const x=side*width*Math.cos(angle), yy=y+height*Math.sin(angle);
          const v=(dx,dy,dz)=>pushVert(fringe,x+side*dx,yy+dy,zz+dz);
          const size=(outer?.057:.028)*(.70+.52*grain(row,k))*(.75+.25*taper);
          const root=[v(-.010,.018,.019),v(-.003,.010,-.022),v(-.003,-.016,-.013),v(-.007,-.012,.019)];
          const point=v(size,.008+size*.18,-size*.63);
          for(let j=0;j<4;j++){
            const tri=[root[j],root[(j+1)%4],point];
            face(fringe,side>0?tri:tri.reverse(),j===0?belly[1]:j===3?flank[0]:hide[3]);
          }
        }
        skin.push(fringe);
        continue;
      }
      for (const col of [-1.5, -0.5, 0.5, 1.5]) {
        const x = col * 0.122 * taper, zz = z + (Math.abs(col) === 1.5 ? 0.014 : 0);
        const w = 0.054 * taper, y = topAt(rings, x, zz);
        const slope = (topAt(rings, x + w, zz) - topAt(rings, x - w, zz)) / (2 * w);
        skin.push(ridge(x, y - 0.002, zz, w, Math.abs(col) < 1 ? 0.052 : 0.036, 0.055, slope));
      }
    }
    const node = createNode({ position: { x: 0, y: 0, z: 0 }, geometry: M.merge(...waist) });
    // The local origins sit inside the overlapping body rings. Both hip pairs and the tail follow their own girdle.
    const joint = (pieces, z, parent, parentZ) => {
      const part = createNode({ position: { x: 0, y: 0, z: z - parentZ }, geometry: M.moved(M.merge(...pieces), 0, 0, -z) });
      addChild(parent, part); return part;
    };
    const hips = joint(pelvis, -0.33, node, 0), shoulders = joint(chest, 0.22, node, 0);
    const head = joint(skull, 1.02, shoulders, 0.22);
    if (jaw) addChild(head, createNode({ crocJaw: true, position: { x: 0, y: .368, z: .26 },
      geometry: M.moved(jaw, 0, -.368, -1.28) }));
    node.spine = [hips, shoulders, head];
    const segment = (a, b, r0, r1, color) => {
      const g = geometry(), ink = typeof color === "string" ? hexToRgb(color) : color;
      const x = b[0]-a[0], y = b[1]-a[1], z = b[2]-a[2];
      const flat = Math.hypot(x,z), len = Math.hypot(flat,y), ax = z/flat, az = -x/flat;
      const rings = [a,b].map((p,j) => Array.from({length: 7}, (_,i) => {
        const angle = i*Math.PI*2/7, r = j ? r1 : r0, u = Math.cos(angle)*r, v = Math.sin(angle)*r;
        return pushVert(g, p[0]+ax*u+y*az/len*v,p[1]+flat/len*v,p[2]+az*u-y*ax/len*v);
      }));
      for (let i=0; i<7; i++) {
        const n = (i+1)%7;
        face(g,[rings[0][i],rings[0][n],rings[1][n],rings[1][i]],ink);
      }
      face(g,rings[0].slice().reverse(),ink); face(g,rings[1],ink);
      return g;
    };
    // Muscle and skin follow each existing joint. The broad side of each ellipse lies across the limb.
    const limb = (end, hind, upper, seed) => {
      const [x,y,z] = end, flat = Math.hypot(x,z), len = Math.hypot(flat,y);
      const ax = z/flat, az = -x/flat, bx = y*az/len, by = flat/len, bz = -y*ax/len;
      const shape = upper ? [.40,.94,1.03,.97,.83,.62,.22] : [.38,.93,.97,.82,.64,.49,.22];
      const pigment = (u,t,noise) => {
        const sun=Math.sin(u*2*Math.PI), belly=Math.max(0,-sun);
        const ripple=Math.cos(2*Math.PI*(t*(upper?2.3:2.9)+.19*sun));
        const band=Math.max(0,ripple)**2.2*(.42+.58*Math.max(0,sun));
        const f=(noise-.5)*16;
        return [181-39*band+24*belly,138-37*band+30*belly,93-27*band+38*belly].map(v=>Math.round(v+f));
      };
      return scaledHide((upper?8:7)+(dragon?3:0), (upper?12:10)+(dragon?3:0), (angle,t,rise) => {
        const step = t*(shape.length-1), i = Math.min(shape.length-2, Math.floor(step));
        const width = (shape[i]+(shape[i+1]-shape[i])*(step-i)) *
          (upper ? (hind ? .146 : .114) : (hind ? .083 : .069));
        // A fuller thigh tapers into the hock. Folds are strongest behind the bending joint.
        const flex=dragon ? Math.max(0,-Math.sin(angle))*
          Math.exp(-(((t-(upper?.82:.18))/.14)**2))*.085*Math.cos(t*84) : 0;
        const muscle=dragon ? 1+(hind&&upper?.13:.06)*Math.sin(Math.PI*t*1.5)+flex : 1;
        const u = Math.cos(angle)*(width*muscle+rise), v = Math.sin(angle)*(width*(upper ? .82 : .80)*muscle+rise);
        const along = -.13 + t*1.27, arch = Math.sin(t*Math.PI)*(upper ? .028 : .013);
        return [x*along+ax*u+bx*v, y*along+by*v+arch, z*along+az*u+bz*v];
      }, dragon ? .0013 : upper ? .0032 : .0024, seed, true, dragon ? pigment : null);
    };
    // The dorsal shields cross each toe like shingles. The pale underside keeps the pads distinct.
    const dragonDigit = (start,mid,joint,tip) => {
      const g=geometry(), stations=[start,mid,joint,tip], widths=[.019,.014,.011,.006];
      let last;
      for(let i=0;i<=12;i++){
        const j=Math.min(2,Math.floor(i/4)), t=(i-4*j)/4, a=stations[j],b=stations[j+1];
        const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz);
        const r=widths[j]+(widths[j+1]-widths[j])*t, pad=1+.16*Math.sin(t*Math.PI);
        const ring=[];
        for(let k=0;k<8;k++){
          const angle=k*Math.PI/4, cross=Math.cos(angle)*r*pad;
          ring.push(pushVert(g,a[0]+dx*t+dz/len*cross,a[1]+(b[1]-a[1])*t+
            Math.sin(angle)*r*(k<4&&i%2?.97:.73),a[2]+dz*t-dx/len*cross));
        }
        if(last)for(let k=0;k<8;k++){
          const next=(k+1)%8, ink=k<4?(i%2?flank[0]:hide[3]):belly[3];
          face(g,[last[k],last[next],ring[next],ring[k]],ink);
        }
        if(!i)face(g,ring.slice().reverse(),hide[3]);
        last=ring;
      }
      face(g,last,flank[0]);
      return g;
    };
    // Low arched palm, separate knuckles and curved claws.
    const makeFoot = (side, hind) => {
      const pieces = [], count = hind && !dragon ? 4 : 5, digits = [];
      const palm = hind ? .084 : .075;
      pieces.push(profile([[-.050,.032,.018,.031],[-.011,palm*.74,.018,.034],
        [.038,palm,.014,.032],[.080,palm*.88,.010,.026],[.105,palm*.58,.006,.019]],
        dragon?7:4,dragon?13:10,hind ? 38 : 21,dragon?.0012:.0026));
      for (let j = 0; j < count; j++) {
        const fan = j/(count-1)*2-1, length = dragon ? (hind?[.103,.158,.207,.275,.153]:[.083,.122,.165,.184,.119])[j] : (hind ? [.109,.149,.184,.145] : [.084,.117,.145,.132,.095])[j];
        const start = [side*fan*palm*.77,.013,.064-.018*Math.abs(fan)];
        const mid = [start[0]+side*fan*.041,.015,start[2]+length*.46];
        const tip = [start[0]+side*fan*(hind ? .098 : .077),-.002,start[2]+length];
        const joint = [mid[0]+(tip[0]-mid[0])*.51,.009,mid[2]+(tip[2]-mid[2])*.51];
        if(dragon)pieces.push(dragonDigit(start,mid,joint,tip));
        else pieces.push(segment(start,mid,.020,.016,flank[2]),segment(mid,joint,.017,.012,dorsal[1]),
          segment(joint,tip,.013,.007,flank[3]));
        if (dragon || j<3) {
          const hook = [tip[0]+side*fan*.007,dragon?.004:-.002,tip[2]+.014];
          const end = [hook[0]+side*fan*.006,-.010,hook[2]+.014];
          pieces.push(segment(tip,hook,.008,.005,"#867e63"),segment(hook,end,.005,.0009,"#aa9f7f"));
        }
        digits.push([start,mid]);
      }
      if (hind && !dragon) {
        const web = geometry();
        for (let i=1; i<count; i++) {
          const [a,b] = digits[i-1], [d,c] = digits[i];
          const notch = [(b[0]+c[0])*.5,.005,(b[2]+c[2])*.5-.019];
          for (const tri of [[a,b,notch],[a,notch,d],[d,notch,c]]) {
            const ids = tri.map(p => pushVert(web,...p));
            face(web,side>0 ? ids : ids.reverse(),flank[0]);
          }
        }
        pieces.push(web);
      }
      return M.merge(...pieces);
    };
    node.reptile = true;
    node.legs = [];
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1, hind = i > 1;
      const elbow = [side * 0.29, -0.14, hind ? 0.18 : -0.17], ankle = [side * 0.08, -0.18, hind ? -0.22 : 0.24];
      const leg = createNode({ position: { x: side * 0.29 * (dragon ? spread(hind ? -.60 : .69) : 1), y: 0.37, z: hind ? -0.60 + 0.33 : 0.69 - 0.22 }, geometry: limb(elbow,hind,true,hind ? 53 : 45) });
      const shin = createNode({ position: { x: elbow[0], y: elbow[1], z: elbow[2] }, geometry: limb(ankle,hind,false,hind ? 61 : 72) });
      const foot = createNode({ position: { x: ankle[0], y: ankle[1], z: ankle[2] }, geometry: makeFoot(side,hind) });
      addChild(shin, foot); addChild(leg, shin); addChild(hind ? hips : shoulders, leg); node.legs.push(leg);
    }
    if (dragon) {
      // One continuous profile in distance from the hips. The upper surface narrows into
      // a round whip tip while the flatter underside gradually approaches the ground.
      const length=2.56, ends=[0,.47,.92,1.34,1.72,2.05,2.33,length];
      const remaining=d=>Math.max(0,1-d/length);
      const width=d=>.002+.244*remaining(d)**1.30;
      const depth=d=>.002+.167*remaining(d)**1.21;
      const height=d=>.049+.321*remaining(d)**1.60;
      let parent=hips;
      for(let j=0;j<ends.length-1;j++){
        const start=ends[j], end=ends[j+1], span=end-start;
        const overlap=j?Math.min(.073,width(start)*.46):.20;
        const distance=t=>end-t*(span+overlap);
        const surface=(a,d,rise)=>{
          // Extend under the parent. Sink the collar inside it as the two joints turn.
          const collar=j?Math.max(0,(start-d)/overlap):0;
          const w=width(d)*(1-.23*collar), h=depth(d)*(1-.19*collar);
          return [(w+rise)*Math.cos(a),height(d)-height(start)+(h+rise)*Math.sin(a),start-d];
        };
        const skin=scaledHide(11-j,26-3*j,(a,t,r)=>surface(a,distance(t),r),
          .0018*(1-start/length),94+j,false,(u,t,noise)=>{
            const d=distance(t);
            return dragonPigment(u,-.88-d,noise,Math.max(0,d/length));
          });
        // Low, swept, keeled scales continue the broken fringe around the hips.
        // The paired rows become finer and lie flatter towards the tip.
        const ink=[flank[0],hide[3],flank[2],belly[3]],count=7-j;
        for(let k=0;k<count;k++)for(const side of [-1,1]){
          const d=start+(k+.53)*span/count, size=width(d), a=.25+.10*(k%2);
          const at=(aa,dd,r)=>pushVert(skin,...surface(side>0?aa:Math.PI-aa,dd,r));
          const dz=Math.min(.035,size*.29), h=size*(.094+.045*grain(k,j));
          const base=[at(a,d-dz,.0005),at(a+.14,d,.0005),at(a,d+dz,.0005),at(a-.14,d,.0005)];
          const point=at(a+.025,d+1.28*dz,h), keel=at(a,d-dz*.12,h*.52);
          for(const [ids,color] of [[[base[0],base[1],keel],0],[[base[1],point,keel],3],
            [[base[1],base[2],point],1],[[base[2],base[3],point],2],
            [[base[3],keel,point],1],[[base[3],base[0],keel],2]]){
            face(skin,side>0?ids:ids.reverse(),ink[color]);
          }
        }
        const tail=createNode({position:{x:0,y:j?height(start)-height(ends[j-1]):height(0),
          z:j?ends[j-1]-start:-.88+.33},geometry:skin});
        addChild(parent,tail);
        if(!j)node.tail=tail;
        parent=tail;
      }
    } else {
      let parent = hips;
      const lengths = [0.53, 0.52, 0.49, 0.44, 0.37];
      const widths = [0.304, 0.238, 0.162, 0.094, 0.041, 0.004];
      const depths = [0.202, 0.173, 0.134, 0.090, 0.047, 0.006];
      const heights = [0.37, 0.285, 0.205, 0.14, 0.085, 0.055];
      for (let j = 0; j < lengths.length; j++) {
        const length = lengths[j], w = widths[j], next = widths[j + 1], depth = depths[j];
        const fall = heights[j + 1] - heights[j], last = j === lengths.length - 1;
        // The root extends under the hips. Recessed collars cover the seams on the outside of a bend.
        const overlap = j ? Math.min(.08, w * .5) : .22;
        const rows = [[-length, next, fall, depths[j+1]],
          [-length*.5, (w+next)*.5, fall*.5, (depth+depths[j+1])*.5], [0,w,0,depth],
          [overlap*.55,w*(j ? .98 : 1.03),-fall*.05,depth*.98],
          [overlap,w*(j ? .78 : .94),-fall*.10,depth*.88]];
        const tailPieces = [profile(rows, j < 2 ? 7 : 5, 18 - 2*j, 81+j, .004*(1-j*.19))];
        // The paired crests draw inward before continuing as a single low ridge along the narrow end.
        for (let a = 0; a < 4; a++) {
          const f = (a+.5)/4, width = w+(next-w)*f, h = depth+(depths[j+1]-depth)*f;
          const offset = j < 2 ? .50 : j === 2 ? .48*(1-f) : 0;
          for (const side of offset > .14 ? [-1,1] : [0]) {
            const u = side*offset, top = Math.sqrt(1-u*u);
            tailPieces.push(ridge(u*width, f*fall+h*top-.003, -length*f,
              Math.min(.046,width*.31), Math.min(.066,h*.48), Math.min(length*.115,last ? width*.77 : .056),
              -u*h/(top*width)));
          }
        }
        const tail = createNode({ position: { x: 0, y: j ? heights[j] - heights[j - 1] : heights[0], z: j ? -lengths[j - 1] : -0.88 + 0.33 }, geometry: M.merge(...tailPieces) });
        addChild(parent, tail); if (!j) node.tail = tail; parent = tail;
      }
    }
    node.petSize = dragon ? "small" : "large";
    node.packAt = { y: 0.64, z: -0.1, scale: 0.67 };
    return node;
  };
  const templates = BL.models.scopedMap();
  const create = (species, cave) => {
    const dragon = species === "bearded-dragon";
    let template = templates.get(species);
    if (!template) {
      template = build(dragon);
      const finish = node => {
        node.geometry = BL.models.characterGeometry(node.geometry);
        for (const child of node.children) finish(child);
      };
      finish(template);
      templates.set(species, template);
    }
    const node = BL.models.cloneArticulated(template);
    node.position.x = dragon ? .72 : 1.75;
    node.position.y = -cave.hip;
    node.position.z = -.35*cave.traits.height;
    node.scale.x = node.scale.y = node.scale.z = dragon ? .18 : 1;
    return node;
  };
  // A tight strap follows the convex outline across its whole width. Keep the
  // outermost point in each direction, including where edges cross the band.
  const SEGMENTS = 24, normals = Array.from({ length: SEGMENTS }, (_, i) => {
    const a = i * 2 * Math.PI / SEGMENTS;
    return { x: Math.cos(a), y: Math.sin(a) };
  });
  const BAND = .026, CLEAR_SPAN = .288; // Half the strap width and room for the tank with leg swing.
  const waistOf = (g, z, span) => {
    const v = g.verts, support = new Float64Array(SEGMENTS).fill(-Infinity);
    const include = (x, y) => {
      for (let i = 0; i < SEGMENTS; i++) support[i] = Math.max(support[i], normals[i].x * x + normals[i].y * y);
    };
    // The widest belt that could clear the legs bounds the slice before we know its scale.
    const half = BAND * span / CLEAR_SPAN, lo = z - half, hi = z + half;
    for (let i = 0; i < v.length; i += 3) if (v[i+2] >= lo && v[i+2] <= hi) include(v[i], v[i+1]);
    const cursor = g.compactGeometry ? BL.compactGeometry.createCursor(g) : null;
    for (let f = 0; f < g.faces.length; f++) {
      const ids = (cursor ? BL.compactGeometry.readFace(g, f, cursor) : g.faces[f]).i;
      for (let i = 0, j = ids.length - 1; i < ids.length; j = i++) {
        const a = ids[j] * 3, b = ids[i] * 3;
        for (let side = 0; side < 2; side++) {
          const cut = side ? hi : lo;
          if ((v[a+2] < cut) === (v[b+2] < cut)) continue;
          const t = (cut - v[a+2]) / (v[b+2] - v[a+2]);
          include(BL.math.lerp(v[a], v[b], t), BL.math.lerp(v[a+1], v[b+1], t));
        }
      }
    }
    const high = support[SEGMENTS / 4], low = -support[3 * SEGMENTS / 4];
    const size = Math.max(support[0], support[SEGMENTS / 2]) / .244, depth = (high - low) / .34;
    if (!(size > 0 && depth > 0) || span < CLEAR_SPAN * size) return null;
    return { size, depth, high, support };
  };
  // Intersect adjacent tangent lines just outside the fur for each ring.
  const wrapStrap = (strap, { size, depth, high, support }) => {
    const v = strap.verts, det = normals[1].y;
    for (let i = 0; i < v.length; i += 3) {
      const a = i / 3 % SEGMENTS, b = (a + 1) % SEGMENTS;
      const pad = Math.min(size, depth) * (Math.hypot(v[i], v[i+2]) < .28 ? .003 : .029);
      const da = support[a] + pad, db = support[b] + pad;
      v[i] = (da * normals[b].y - db * normals[a].y) / det / size;
      v[i+2] = ((db * normals[a].x - da * normals[b].x) / det - high) / depth + .16;
    }
  };
  // One or two pairs of jets inside the fore and hind legs. Build upright from
  // the nozzle plane, then seat the harness in the same frame as the pet's usual pack.
  const harness = (along, waist) => {
    const { bevelBox, box, characterGeometry, lathe, merge, moved, turnedX } = BL.models;
    const side = 0.316, drop = 0.205, centre = along ? 0.247 : 0;
    const steel = "#aab4ba", dark = "#303944", red = "#cc5029";
    const parts = [], flames = [];
    for (const z of along ? [-along, along] : [0]) {
      // One continuous strap through the collars, higher over the scutes than under the belly.
      const strap = lathe({ segments: SEGMENTS, color: dark,
        profile: [[0.269, -BAND], [0.296, -BAND], [0.296, BAND], [0.269, BAND], [0.269, -BAND]] });
      if (waist) wrapStrap(strap, waist);
      else for (let i = 2; i < strap.verts.length; i += 3) strap.verts[i] *= strap.verts[i] > 0 ? 0.66 : 0.58;
      parts.push(moved(turnedX(strap, -Math.PI / 2), 0, 0.045, z));
      for (const sign of [-1, 1]) {
        const x = sign * side;
        const tank = (w, h, y, color) => parts.push(bevelBox({ w, d: w, h, bevel: 0.009, color, offset: { x, y, z } }));
        tank(0.134, 0.142, 0.126, red);
        tank(0.144, 0.042, 0.193, steel);
        tank(0.144, 0.039, 0.058, dark);
        tank(0.104, 0.025, 0.218, dark);
        for (const dz of [-0.022, 0, 0.022]) parts.push(box({ w: 0.062, h: 0.006, d: 0.01, color: steel, offset: { x, y: 0.231, z: z + dz } }));
        parts.push(box({ w: 0.008, h: 0.077, d: 0.042, color: dark, offset: { x: x + sign * 0.068, y: 0.125, z } }),
          box({ w: 0.006, h: 0.052, d: 0.019, color: "#ffbd39", emissive: 0.42, offset: { x: x + sign * 0.074, y: 0.125, z } }),
          moved(lathe({ profile: [[0.032, 0.044], [0.05, 0], [0.064, 0], [0.054, 0.044]], color: t => t === 0 ? dark : steel }), x, 0, z));
        flames.push(moved(lathe({ profile: [[0.002, -0.215], [0.035, -0.105], [0.048, -0.042], [0.039, 0.012]],
          color: t => t === 0 ? "#ff7726" : t < 0.5 ? "#ffb336" : "#fff0b3", emissive: 1 }), x, 0, z));
      }
    }
    const pack = characterGeometry(moved(turnedX(merge(...parts), -Math.PI / 2), 0, centre, drop));
    const flame = characterGeometry(merge(...flames));
    flame.castShadow = false;
    return { pack, flame, side, along, centre, drop };
  };
  const crocJets = BL.models.cached(() => harness(.16));
  // Clones and wardrobe resizes share the same local mesh and leg spacing.
  const waists = new WeakMap();
  const waistJets = (g, z, span) => {
    const entry = waists.get(g);
    if (entry && entry.z === z && entry.span === span) return entry.jets;
    const waist = waistOf(g, z, span);
    const jets = waist && { ...harness(0, waist), size: waist.size, depth: waist.depth, high: waist.high };
    waists.set(g, { z, span, jets });
    return jets;
  };
  BL.reptilePets = { create, crocJets, waistJets };
})();
