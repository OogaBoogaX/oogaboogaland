// Coin showers for a winning table or a newly observed halving.
(() => {
  "use strict";
  const BL=window.BL, M=BL.models, S=BL.scene;
  const x=BL.pokerGlazing.columnX(-1)+.72, z=BL.pokerGlazing.COLUMN_Z[5];
  const gold="#deae65";
  const part=(parent,geometry)=>{
    const n=S.createNode({geometry}); S.addChild(parent,n); return n;
  };
  const build=(root,lite)=>{
    const coin=M.lathe({profile:[[0,0],[.088,0],[.094,.009],[.094,.024],[.085,.032],[0,.032]],segments:lite?8:14,color:gold,emissive:.77});
    const shower=part(root,null), coins=Array.from({length:lite?7:17},()=>part(shower,coin));
    let age=3, shownHeight=-1, highWater=0, party=0;
    shower.visible=false;
    const award = (table, places = BL.pokerModels.TABLES) => {
      const t=places[table];shower.position.x=t.x;shower.position.z=t.z;age=0;
    };
    const update=(dt,time,calm,snap,now)=>{
      const height=snap.heightAt>0 && now-snap.heightAt<150000 ? snap.height : 0;
      if(height!==shownHeight){
        if(shownHeight>0 && highWater>0 && Math.floor(height/210000)>Math.floor(highWater/210000))party=12;
        highWater=Math.max(highWater,height);shownHeight=height;
      }
      party=Math.max(0,party-dt);
      age+=dt;
      if(party>0 && age>=2.1){
        shower.position.x=x;shower.position.z=z;age=0;
      }
      shower.visible=!calm && age<2.1;
      if(shower.visible) for(let i=0;i<coins.length;i++){
        const u=Math.max(0,Math.min(1,(age-(i%5)*.09)/1.68)), a=i*2.39996;
        const n=coins[i]; n.visible=u>0 && u<1;
        n.position.x=Math.cos(a)*u*1.32;n.position.z=Math.sin(a)*u*.84;
        n.position.y=1.23+3.8*u*(1-u)+u*.06;n.rotation.x=a+u*8;n.rotation.z=u*2.8;
      }
      return party/12;
    };
    return {update,award};
  };
  BL.pokerHalving=Object.freeze({x,z,build});
})();
