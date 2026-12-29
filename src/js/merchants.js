// One subscription per visible venue. A hidden tab, a trip away or scene teardown stops work.
(() => {
  "use strict";
  const create=(slug,onCatalog)=>{
    const params=new URLSearchParams(location.search);
    const demo=params.get("demo")==="1"||params.has("nosim")||params.get("net")==="0"||!/^https?:$/.test(location.protocol);
    const path="/api/merchants/"+slug+"/";
    let active=false,timer=null,reading=null,posting=null,connected=false,signature="";
    const cancel=()=>{
      clearTimeout(timer);timer=null;
      reading?.abort();reading=null;posting?.abort();posting=null;
    };
    const refresh=async()=>{
      if(!active||document.hidden||demo||reading)return;
      clearTimeout(timer);
      const controller=new AbortController();reading=controller;
      const timeout=setTimeout(()=>controller.abort(),12000);
      try{
        const response=await fetch(path+"catalog",{signal:controller.signal,credentials:"omit",cache:"no-store"});
        const data=await response.json();
        if(reading!==controller)return;
        if(!response.ok||(!data.connected&&connected))throw Error();
        if(data.connected===false&&data.demo===true){onCatalog("demo");return;}
        if(data.connected!==true||!Array.isArray(data.items))throw Error();
        const next=JSON.stringify([data.message,data.items]);
        connected=true;
        if(next!==signature){onCatalog("live",data);signature=next;}
      }catch{
        if(reading===controller){connected=false;signature="";posting?.abort();posting=null;onCatalog("unavailable");}
      }finally{
        clearTimeout(timeout);
        if(reading===controller){reading=null;timer=setTimeout(refresh,30000);}
      }
    };
    const visibility=()=>{if(document.hidden)cancel();else refresh();};
    const stop=()=>{active=false;cancel();document.removeEventListener("visibilitychange",visibility);};
    const start=()=>{
      if(active||demo)return;
      active=true;document.addEventListener("visibilitychange",visibility);refresh();
    };
    const cart=async lines=>{
      if(!active||!connected||document.hidden||posting)throw Error();
      const controller=new AbortController();posting=controller;
      const timeout=setTimeout(()=>controller.abort(),13000);
      try{
        const response=await fetch(path+"cart",{method:"POST",credentials:"omit",signal:controller.signal,
          headers:{"Content-Type":"application/json"},body:JSON.stringify({lines})});
        const data=await response.json();
        if(posting!==controller)throw Error();
        if(response.ok&&data.changed===true){refresh();return {changed:true};}
        if(!response.ok||new URL(data.url).protocol!=="https:"||!Number.isSafeInteger(data.total)||!Number.isSafeInteger(data.subtotal))throw Error();
        return data;
      }finally{
        clearTimeout(timeout);if(posting===controller)posting=null;
      }
    };
    return {start,stop,refresh,cart,demo};
  };
  window.BL.merchants={create};
})();
