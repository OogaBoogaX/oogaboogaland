// Faceted ice balusters and mitred rails for the roof of the Genesis Treasury.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,rgb=BL.math.hexToRgb;
  // The crest, the rail's walked-past top, is blue enough for the vault's frost (`frostSkin`), which skips near-white.
  const clear=rgb("#b6dce5"),blue=rgb("#6ba6be"),deep=rgb("#3e7893"),crest=rgb("#a4d2e4");
  const {path,liftTurn,pierOffset,south,top,topHalf,topY,onTop,lanternSpacing}=BL.pokerTreasuryLayout.rail;
  const finish=(g,lite,opacity)=>{
    BL.pokerIce.frosted(BL.pokerIce.material(g,lite));
    if(opacity){g.glassOpacity=opacity;g.glassGrazing=.045;}
    g.castShadow=false;
    return BL.pokerMarble.staticMesh(g);
  };
  const mount=(deck,geometry,x=0,z=0,yaw=0)=>{
    const n=BL.scene.createNode({geometry,position:{x,y:0,z},rotation:{x:0,y:yaw,z:0}});
    BL.scene.addChild(deck,n);
  };
  // The lateral axis bisects a turn. Its length places every course on the
  // same mitre, from the foot on the deck to the crown above it.
  const sections=path=>{
    const dirs=path.map(([x,z],i)=>{
      const [nextX,nextZ]=path[(i+1)%path.length],dx=nextX-x,dz=nextZ-z,len=Math.hypot(dx,dz);
      return [dx/len,dz/len,len];
    });
    const turns=path.map(([x,z],i)=>{
      const [ax,az]=dirs[(i+dirs.length-1)%dirs.length],[bx,bz]=dirs[i];
      const k=1+ax*bx+az*bz;
      return [x,z,-(az+bz)/k,(ax+bx)/k];
    });
    turns.push(turns[0]);
    return {turns,dirs};
  };
  const loft=(g,stations,section)=>{
    let prev;
    for(let i=0;i<stations.length;i++){
      const [x,z,nx,nz]=stations[i];
      const row=section.map(([d,y])=>M.pushVert(g,x+d*nx,y,z+d*nz));
      if(prev)for(let k=0;k<row.length;k++){
        const j=(k+1)%row.length;
        M.face(g,[prev[k],row[k],row[j],prev[j]],section[k][2],{emissive:section[k][3]});
      }
      prev=row;
    }
  };
  // A square-cut baluster: broad diagonal planes catch warm table light,
  // and the deep neck under its capital leaves an open view between piers.
  const shaft=(rings,lite,capital=false)=>{
    const g=M.geometry(),plan=[[1,.53],[.53,1],[-.53,1],[-1,.53],[-1,-.53],[-.53,-1],[.53,-1],[1,-.53]];
    let prev;
    for(const [y,w,d,tone] of rings){
      const row=plan.map(([x,z])=>M.pushVert(g,x*w,y,z*d));
      if(prev)for(let k=0;k<row.length;k++){
        const j=(k+1)%row.length;
        M.face(g,[prev[k],row[k],row[j],prev[j]],k%2?tone:clear,{emissive:k%2?.34:.38});
      }
      else M.face(g,row,deep,{emissive:.22});
      prev=row;
    }
    M.face(g,prev.slice().reverse(),clear,{emissive:.35});
    if(!capital)return finish(g,lite,.96);
    const cluster=M.moved(M.merge(BL.pokerIce.crystalCluster(3,473,.52)),0,.855,.273);
    return finish(M.merge(g,cluster),lite,.96);
  };
  const build=(deck,lite)=>{
    const {turns,dirs}=sections(path),g=M.geometry();
    const foot=[[-.21,.005,deep,.22],[.21,.005,deep,.22],[.222,.047,blue,.29],
      [.222,.12,blue,.32],[.183,.16,clear,.39],[-.183,.16,clear,.39],[-.222,.12,blue,.32],[-.222,.047,blue,.28]];
    const crown=[[-.153,.94,deep,.24],[.153,.94,deep,.24],[.182,.965,blue,.29],[.182,.995,blue,.32],
      [.221,1.017,blue,.36],[.226,1.071,clear,.39],[topHalf,top,crest,.45],
      [-topHalf,top,clear,.42],[-.226,1.071,blue,.36],[-.221,1.017,blue,.33],[-.182,.995,blue,.3],[-.182,.965,deep,.26]];
    loft(g,turns,foot);mount(deck,finish(g,lite,.985));
    // Render the solid crown into depth before the translucent column capitals.
    const cap=M.geometry(),stations=[],crestParts=[cap];
    for(let i=0;i<dirs.length;i++){
      const [dx,dz,len]=dirs[i],[x,z]=path[i];stations.push(turns[i]);
      // The Canvas painter sorts faces individually. Keep a face local to its baluster bay.
      if(lite)for(let j=1,n=Math.ceil(len/.66);j<n;j++)stations.push([x+dx*len*j/n,z+dz*len*j/n,-dz,dx]);
    }
    stations.push(turns[0]);loft(cap,stations,crown);
    const spindle=shaft([[.145,.132,.128,deep],[.194,.132,.128,clear],[.223,.10,.096,blue],
      [.277,.084,.081,blue],[.347,.133,.121,clear],[.43,.127,.111,blue],
      [.665,.068,.064,blue],[.773,.054,.055,deep],[.842,.075,.071,clear],
      [.893,.113,.106,blue],[.952,.113,.106,clear]],lite);
    // A structural pier at each lantern.
    // Divide each complete run first. Only the spaces between piers take spindles.
    const pier=shaft([[.125,.261,.261,blue],[.228,.261,.261,clear],[.29,.206,.206,blue],
      [.785,.206,.206,blue],[.867,.252,.252,clear],[.965,.252,.252,blue]],lite,true);
    // Measure whole runs, not the short facets that approximate each curve.
    // The short northwest return shares the casino corner's lantern.
    const posts=[],end=dirs.length,apex=path.findIndex((p,i)=>i>0 && p[1]<path[i-1][1] && p[1]<path[i+1][1]);
    let start=0;
    for(const stop of [2,apex,liftTurn-1,liftTurn,liftTurn+pierOffset,south,south+1,end-pierOffset,end]){
      let length=0;
      for(let i=start;i<stop;i++)length+=dirs[i][2];
      const bays=Math.max(1,Math.round(length/lanternSpacing)),divisions=Math.max(1,Math.round(length/bays/.66));
      let i=start,base=0;
      for(let j=0;j<bays*divisions;j++){
        const d=length*j/(bays*divisions);
        while(i+1<stop && d>=base+dirs[i][2])base+=dirs[i++][2];
        const [dx,dz]=dirs[i],x=path[i][0]+dx*(d-base),z=path[i][1]+dz*(d-base);
        const lamp=j%divisions===0 && (start!==0 || j!==0);
        // The pier, gilt base and lantern share the rail's local axis. At
        // a joint on a curve take the mitre normal, but keep square corners
        // on the lift and casino runs aligned with the outgoing rail.
        const joint=lamp && d===base && (j>0 || i===apex);
        const yaw=joint?Math.atan2(turns[i][2],turns[i][3]):Math.atan2(-dz,dx);
        if(lamp)posts.push([x,z,yaw]);
        // Space the pendants in the clear gaps. The path turns within a bay, so follow each spindle.
        if(!lite || j%4===0){
          const step=length/(bays*divisions),u=x+dx*step*.5,v=z+dz*step*.5;
          crestParts.push(M.moved(M.merge(BL.pokerIce.icicles([[-.018,0,0],[.018,0,0]],1,.237,711+j%9)),u,.963,v));
        }
        mount(deck,lamp?pier:spindle,x,z,yaw);
      }
      start=stop;
    }
    mount(deck,finish(M.merge(...crestParts),lite));
    return posts;
  };
  BL.highRollerIce=Object.freeze({build,finish,onTop,topY});
})();
