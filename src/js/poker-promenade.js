// Veined white marble rails with gold diamonds and post lamps along the chapel crossing.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, K = BL.pokerMarble, railY = 1.05;
  const railLamp = () => {
    const lantern=BL.pokerTerrace.terraceLamp(0,0,0);
    for(let k=0;k<lantern.verts.length;k+=3){lantern.verts[k]*=.5;lantern.verts[k+2]*=.5;}
    return lantern;
  };
  const railParts = (parts,x,y,from,to,lantern) => {
    // Two panels per span keep the rails short enough for Canvas to sort by face centre.
    const bay=BL.pokerCrossing.SPAN/2, count=Math.round((from-to)/bay);
    for(let i=1;i<=count;i++){
      const z=from-i*bay, centre=z+bay/2;
      // Copy the cached stone before positioning it. Both ends bed into the posts.
      const hand=M.merge(K.slab({w:.14,h:.10,d:bay,seed:41+(i%4),veins:2,on:"top",square:true}));
      for(const f of hand.faces)f.emissive=.36;
      parts.push(M.moved(hand,x,y+railY-.06,centre),M.beam(x,y+.16,z+bay,x,y+.16,z,.10,K.WHITE,.31));
      const vertex=(angle,r)=>[x,y+.575+.37*Math.sin(angle),centre-bay*r*Math.cos(angle)];
      for(const sides of [8,4]){
        const r=sides===8?.18:.14;
        for(let k=0;k<sides;k++){
          parts.push(M.beam(...vertex(k*2*Math.PI/sides,r),...vertex((k+1)*2*Math.PI/sides,r),
            sides===8?.057:.035,sides===8?K.WHITE:"#ebb864",.31));
        }
      }
      // Each bay owns its last post except at the island, where the parapet carries the lamp.
      if(i===count && to===BL.pokerCrossing.LAND_Z)continue;
      parts.push(M.beam(x,y,z,x,y+railY,z,.18,K.WHITE,.34));
      parts.push(M.box({w:.20,h:.19,d:.20,color:K.SHADE,offset:{x,y:y+.095,z},emissive:.27}));
      parts.push(M.box({w:.20,h:.04,d:.20,color:K.WHITE,offset:{x,y:y+.21,z},emissive:.36}));
      if(i%2===0){
        parts.push(M.moved(M.merge(lantern),x,y+railY,z));
      }
    }
  };
  BL.pokerPromenade=Object.freeze({railLamp,railParts});
})();
