// Sample identities for the local --studies picker only.
(() => {
  "use strict";
  // These examples exist only on the opt-in local server. Keep a real
  // character with a matching handle and leave the generated bundle alone.
  const BL=window.BL;
  for(const slim of [false,true]){
    const sex=slim?"Female":"Male",handle="ooga-study-"+sex.toLowerCase();
    if(BL.characters.get(handle))continue;
    const identity=slim?"sample:2":"sample:1";
    BL.characters.add({
      handle,display:"Ooga Study "+sex,temporary:true,study:true,joined:1,lastCommit:1,
      look:{build:slim?"slim":"normal",height:1,skin:slim?"#d88b5d":"#d28755",hair:"#201926"},
      dress:{model:(k,wear)=>BL.oogaRig.model(k,wear,identity),club:BL.oogaRig.club}
    });
  }
})();
