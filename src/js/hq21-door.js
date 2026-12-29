// A single timber panel slides into a pocket behind the stone jamb.
// HQ 21 keeps its flame. The common doors share the wood and fittings, with
// a separate stone spanning both faces, so changing tenants replaces only the inlay.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models;
  // Scale the ordinary pendant from the timber surface. The stone still spans the full panel.
  const pendantScale=.45, timberDepth=.085+.043;
  const customMount={x:0,y:1.85,z:-.085,radius:.43,halfDepth:.19,relief:.17};
  const timberMount={...customMount,radius:customMount.radius*pendantScale,
    halfDepth:timberDepth+(customMount.halfDepth-timberDepth)*pendantScale,relief:customMount.relief*pendantScale};
  const doorFace = flame => {
    const parts = [], iron = "#34302d", brass = "#e1a654", bronze = "#91532a", jade = "#4ce492";
    const board = (x,y,z,w,h,d,color,emissive=.18,bevel=.01) =>
      parts.push(M.bevelBox({w,h,d,offset:{x,y,z},color,emissive,bevel}));
    const timber = ["#8a4827","#994c2a","#743b23","#8d4528","#a8552d"];
    for (let i=0;i<14;i++) {
      const x=(i-6.5)*.22;
      board(x,1.99,0,.218,4.06,.086,timber[(i*3)%5],.21,.009);
      for (const sign of [-1,1]) board(x+.064*sign,1.99,.044,.004,4,.003,"#60331e",.14,.001);
    }
    for (const side of [-1,1]) {
      board(1.155*side,1.87,.068,.155,3.8,.106,"#63331d");
      board(1.078*side,1.87,.116,.025,3.8,.026,brass,.32);
    }
    // The lintel starts at 3.70 m. Mirror the straps around the centre of the exposed timber.
    const cy=3.70/2;
    for (const y of [cy-1.6,cy-.88,cy+.88,cy+1.6]) {
      board(0,y,.125,2.62,.16,.066,iron);
      for (const sign of [-1,1]) board(0,y+sign*.06,.159,2.62,.014,.014,bronze,.27,.003);
      for (let j=-3;j<=3;j++) board(j*.36,y,.173,.056,.056,.038,brass,.35,.012);
    }
    const sealStart=parts.length;
    const round = g => parts.push(M.moved(M.turnedX(g,Math.PI/2),0,cy,.11));
    round(M.lathe({profile:[[0,0],[.854,0],[.854,.054],[.794,.107],[0,.107]],segments:56,color:bronze,emissive:.26}));
    round(M.lathe({profile:[[.75,.108],[.75,.126],[0,.126]],segments:56,color:"#102b25",emissive:.28}));
    for (const [r,t,z,c] of [[.808,.031,.206,brass],[.677,.015,.242,brass],[.643,.007,.244,jade]]) {
      parts.push(M.moved(M.turnedX(M.torus(r,t,c,.43,56,6),Math.PI/2),0,cy,z));
    }
    for (let i=0;i<16;i++) {
      const a=i*Math.PI/8;
      board(.738*Math.cos(a),cy+.738*Math.sin(a),.244,.045,.045,.029,brass,.39,.009);
    }
    // Inlay the flame one run of pixels at a time.
    const flameStart=parts.length, rows=flame ? BL.hq21Flame : [], unit=.0208;
    let left=Infinity,right=0,top=Infinity,bottom=0;
    for (let j=0;j<rows.length;j++) {
      const start=rows[j].indexOf("#");
      if (start<0) continue;
      left=Math.min(left,start);right=Math.max(right,rows[j].lastIndexOf("#")+1);
      top=Math.min(top,j);bottom=j+1;
    }
    for (let j=0;j<rows.length;j++) {
      const row=rows[j];
      for (let i=0;i<row.length;) {
        if (row[i]!== "#") { i++;continue; }
        const first=i;
        while (row[i]==="#") i++;
        parts.push(M.box({w:(i-first)*unit,h:unit,d:.024,color:jade,emissive:.96,
          offset:{x:(first+i-left-right)*unit/2,y:cy+((top+bottom-1)/2-j)*unit,z:.259}}));
      }
    }
    // HQ 21 keeps its full surround and flame.
    const frameScale=1.24/(2*.854)*(flame?1:pendantScale), flameScale=.75*frameScale;
    for (let i=sealStart;i<parts.length;i++) {
      const v=parts[i].verts, scale=i<flameStart ? frameScale : flameScale;
      for (let j=0;j<v.length;j+=3) {
        v[j]*=scale;
        v[j+1]=cy+(v[j+1]-cy)*scale;
        v[j+2]=.043+(v[j+2]-.11)*frameScale*.5;
      }
    }
    return M.noShadow(M.merge(...parts));
  };
  const timber=M.cached(()=>doorFace(false)), hearth=M.cached(()=>doorFace(true));
  const core=M.cached(()=>M.noShadow(M.box({
    w:3.2,h:4.18,d:.15,offset:{x:0,y:2,z:-.085},color:"#3e241b",emissive:.18
  })));
  const blocker=M.cached(()=>M.box({w:3.18,h:4.25,d:.46,offset:{x:0,y:2.125,z:-.085},color:"#432815"}));
  const {createNode,addChild,removeChild} = BL.scene;
  BL.hq21Door = (root,room,solids,personal=false,custom=null) => {
    const yaw=-room.angle, s=Math.sin(yaw), c=Math.cos(yaw);
    const z=room.radius-Math.hypot(room.entrance.x,room.entrance.z)-.37;
    const group=createNode({position:{x:room.x+s*z,y:room.floor,z:room.z+c*z},rotation:{x:0,y:yaw,z:0}});
    // Both sides share one mesh. Turn the inside face so the flame reads
    // the same way from the bedroom, and slide both with the timber core.
    const face=custom ? custom(3.08,4.06) : personal ? timber() : hearth();
    const panel=createNode({sightHidden:true,geometry:core()});
    addChild(panel,createNode({geometry:face,sightHidden:true}),
      createNode({geometry:face,sightHidden:true,position:{x:0,y:0,z:-.17},rotation:{x:0,y:Math.PI,z:0}}));
    addChild(group,panel);addChild(root,group);
    const block=createNode({position:group.position,rotation:group.rotation,
      geometry:blocker()});
    solids.add(block);
    let progress=0,blocked=true;
    return {
      z, panel, stoneMount:custom?customMount:timberMount,
      move(dt,open,deny=false) {
        const next=BL.math.clamp(progress+dt*(open?2.7:-1.9),0,1);
        if (progress===next) {block.visible=deny || blocked;return;}
        progress=next;
        const distance=3.2*progress*progress*(3-2*progress);
        panel.position.x=-distance;
        panel.visible=progress<1;
        blocked=distance<2.91;
        block.visible=deny || blocked;
      },
      get blocked(){return blocked;},
      get slide(){return panel.position.x;},
      get open(){return progress>0;},
      dispose(){solids.remove(block);removeChild(root,group);}
    };
  };
})();
