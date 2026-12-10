// The lantern walk's bronze rings, gold diamonds and post lamps now line the chapel crossing.
(() => {
  "use strict";
  const BL = window.BL, M = BL.models, railY = 1.05;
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
      for(const h of [.16,railY-.035]) parts.push(M.beam(x,y+h,z+bay,x,y+h,z,.07,"#98724a",.24));
      const vertex=(angle,r)=>[x,y+.61+.32*Math.sin(angle),centre-bay*r*Math.cos(angle)];
      for(const sides of [8,4]){
        const r=sides===8?.18:.14;
        for(let k=0;k<sides;k++){
          parts.push(M.beam(...vertex(k*2*Math.PI/sides,r),...vertex((k+1)*2*Math.PI/sides,r),
            sides===8?.047:.035,sides===8?"#815332":"#ebb864",.31));
        }
      }
      // Each bay owns its last post. The first starts at the terrace's existing newel.
      parts.push(M.beam(x,y,z,x,y+railY,z,.12,"#af8952",.25));
      parts.push(M.box({w:.19,h:.21,d:.19,color:"#64422f",offset:{x,y:y+.105,z},emissive:.24}));
      parts.push(M.box({w:.19,h:.06,d:.19,color:"#eabb66",offset:{x,y:y+.22,z},emissive:.33}));
      if(i%2===0){
        parts.push(M.moved(M.merge(lantern),x,y+railY,z));
      }
    }
  };
  BL.pokerPromenade=Object.freeze({railLamp,railParts});
})();
