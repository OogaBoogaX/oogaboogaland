// Movable objects in the private marble lounge. Layout is in room-local coordinates.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,S=BL.scene;
  const walnut="#55382f",brass="#be965c",paper="#d8bf91",ink="#222127";
  const box=(x,y,z,w,h,d,color)=>M.box({w,h,d,color,emissive:.34,offset:{x,y,z}});
  const disc=(x,y,z,r,h,color)=>M.moved(M.lathe({profile:[[0,0],[r,0],[r,h],[0,h]],segments:24,color,emissive:.32}),x,y,z);
  const add=(parent,geometry,x=0,y=0,z=0)=>{
    const n=S.createNode({geometry,position:{x,y,z}});S.addChild(parent,n);return n;
  };
  // A bound folio and an oil cup share the cabinet opposite the record. Both stay
  // within its existing top, clear of the chaise, the pass and the approach.
  const folio=M.cached(()=>{
    const pieces=[box(0,.016,0,.73,.032,.51,"#482337"),box(0,.038,0,.72,.014,.50,brass),
      box(0,.081,.234,.019,.009,.15,"#a83238")];
    for(const side of [-1,1]){
      const x=side*.174;
      pieces.push(box(x,.061,0,.339,.041,.456,"#ccab6d"),box(x,.085,0,.339,.008,.455,"#ffe5ad"),
        box(x,.091,-.153,.226,.004,.021,"#a04926"));
      for(let i=0;i<7;i++)pieces.push(box(x,.091,-.092+i*.038,i%3?.243:.19,.004,.009,"#6a4933"));
    }
    pieces.push(disc(0,0,-.352,.087,.02,brass),disc(0,.02,-.352,.036,.087,brass),
      disc(0,.107,-.352,.087,.017,brass),disc(0,.124,-.352,.074,.028,ink));
    return M.merge(...pieces);
  });
  const wick=M.cached(()=>{
    const g=M.lathe({segments:8,profile:[[0,0],[.036,.035],[.033,.071],[.019,.11],[0,.17]],color:"#ffb443",emissive:1});
    g.castShadow=false;return g;
  });
  // Only an observed successor qualifies for a halving. Opening an old snapshot,
  // reconnecting after a gap or changing rooms must never manufacture a ceremony.
  const observance=(snapshot,now)=>{
    const head=snapshot.headers[0],age=now-snapshot.headerSeenAt;
    if(snapshot.headerArrival && head && head.height>0 && head.height%210000===0 && age>=0 && age<60000)return "Halving";
    const date=new Date(now);
    return date.getUTCMonth()===0 && date.getUTCDate()===3?"Genesis Day":"";
  };
  const readBook=(ui,shrines,remember)=>{
    const snapshot=BL.chain.snapshot,headers=snapshot.headers.slice(),feast=observance(snapshot,Date.now());
    const nav=ui.element("div"),page=ui.element("section");
    nav.className="folio-nav";page.className="folio-page";page.setAttribute("aria-live","polite");
    let index=0;
    const line=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;page.append(n);return n;};
    const button=(parent,label,act)=>{
      const n=document.createElement("button");n.type="button";n.textContent=label;n.onclick=act;parent.append(n);return n;
    };
    const pages=()=>{
      page.replaceChildren();
      if(!headers.length){
        line("small","THE ETERNAL FLAME");
        line("h3","Waiting for a block");
        line("p","No recent headers are available. Reopen the book after the chain feed connects, or explore the garden and the sky.");
      }else{
        const h=headers[index];
        line("small","LEAF "+(index+1)+" / "+headers.length+"   ·   "+new Date(h.time*1000).toISOString().slice(0,16).replace("T"," ")+" UTC");
        line("h3","Block "+h.height.toLocaleString("en-US"));
        line("p",h.txCount.toLocaleString("en-US")+(h.txCount===1?" transaction":" transactions"));
        line("code",h.id);
        const score=BL.pokerBlockLight,mark=score.milestone(h.height);
        if(mark)line("p",mark===2?"Subsidy halving":"Difficulty adjustment boundary");
        let lights="";
        for(let i=0;i<8;i++)lights+="▁▂▃▄▅▆▇█"[Math.round(7*score.cadence(h.id,i))];
        const motif=line("code",lights);
        motif.setAttribute("aria-label","Lantern pattern for hash ending "+h.id.slice(-8).split("").join(" "));
        line("p","The last eight digits of the block hash set the brightness of the eight pairs of bridge lanterns, starting at the terrace.");
        line("p","The latest hash shapes the flame above this book. Each block carries the hash of the one before it.");
        const turn=line("div","");
        button(turn,"Newer",()=>{index--;pages();}).disabled=index===0;
        button(turn,"Older",()=>{index++;pages();}).disabled=index===headers.length-1;
      }
      if(feast)line("p",feast==="Halving"?"Halving · The block subsidy has halved. Eight lights carry the news around the grove.":"Genesis Day · On 3 January 2009 the first block was mined. The trees glow in remembrance.");
    };
    const garden=()=>{
      page.replaceChildren();line("small","GARDEN OF REMEMBRANCE");line("h3","Light a shrine");
      line("p","Light one tree or several. Your lights stay with you until you leave the chapel.");
      const select=line("select","");select.setAttribute("aria-label","Memorial tree");
      for(const prop of shrines)select.add(new Option(prop.title));
      const story=line("div",""),show=()=>{
        story.replaceChildren();
        shrines[select.selectedIndex].open({element:(tag,text)=>{
          const n=document.createElement(tag);n.textContent=text;story.append(n);return n;
        }});
      };
      select.onchange=show;show();
      button(page,"Light this tree",()=>{remember(1<<select.selectedIndex);ui.close();});
      button(page,"Light the grove",()=>{remember((1<<shrines.length)-1);ui.close();});
      button(page,"Extinguish my lights",()=>{remember(0);ui.close();});
    };
    const hearth=()=>{
      page.replaceChildren();line("small","FIRESIDE GATHERINGS");line("h3","A seat beneath the stars");
      line("p","Meet at the seven seats around the hearth. Use Act at a seat to sit, or rest on either end. The room’s usual voice settings still apply.");
      line("p","Look out from above the chapel with the live telescope. Leaving the telescope returns you to your place.");
      button(page,"Open observatory",ui.observe).className="folio-observe";
    };
    for(const [label,show] of [["Blocks",pages],["Garden",garden],["Hearth",hearth]]){
      const tab=button(nav,label,()=>{
        for(const n of nav.children)n.setAttribute("aria-pressed",String(n===tab));
        show();
      });
      tab.setAttribute("aria-pressed",String(show===pages));
    }
    pages();
  };
  const createSteps=function* (room,r,lite,solids,blanket,slice,windowLight){
    const items=[],record=BL.pokerFiresideRecord.create();
    const item=(title,geometry,x,y,z,open,footprint=null)=>{
      const node=add(room,geometry,x,y,z);
      items.push({title,node,open,footprint});return node;
    };
    const deck=item("Fireside record",M.merge(box(0,.065,0,.79,.13,.57,walnut),
      box(0,.14,0,.76,.02,.54,brass),box(0,.157,0,.735,.022,.524,walnut),
      box(.24,.30,-.20,.24,.27,.023,paper),box(.24,.24,-.185,.24,.029,.009,"#965e44"),
      box(.24,.365,-.185,.11,.009,.008,ink)), -BL.pokerLoungeStone.sideTableX,BL.pokerLoungeStone.sideTableTop,BL.pokerLoungeStone.sideTableZ(r),record.open);
    deck.scale.x=deck.scale.y=deck.scale.z=.70;
    const vinyl=add(deck,M.merge(disc(0,0,0,.218,.018,ink),disc(0,.019,0,.069,.005,"#af7454"),
      disc(0,.024,0,.009,.016,brass),box(.038,.026,0,.017,.003,.036,paper),
      ...[.11,.15,.19].map(rad=>M.moved(M.torus(rad,.0025,"#746f6c",.42,24,3),0,.018,0))),-.098,.169,0);
    const arm=add(deck,M.merge(disc(0,0,0,.029,.065,brass),M.beam(0,.065,0,-.03,.05,.25,.017,brass,.48),
      box(-.03,.043,.25,.034,.026,.04,ink)),.18,.168,-.16);
    const kit={item,add,box,disc,walnut,brass,paper,ink,windowLight};
    const updateBridge=BL.pokerLoungeFamily.install(room,r,kit,items,blanket);
    const updateCats=BL.pokerLoungeCats.create(room,r);
    const updateBird=BL.pokerLoungeHummingbird.create(room,r);
    const firstTree=items.length;
    let cathedral;
    try{cathedral=yield* BL.pokerCathedral.installSteps(room,r,kit,lite,items,solids,slice);}
    finally{if(!cathedral)record.dispose();}
    const trees=items.slice(firstTree,firstTree+BL.pokerCathedral.bayCount*2);
    let remembered=0,phase=0,second=-1,feast="",tip="",shape=1;
    const book=item("Book of Blocks",folio(),BL.pokerLoungeStone.sideTableX,BL.pokerLoungeStone.sideTableTop,
      BL.pokerLoungeStone.sideTableZ(r),ui=>readBook(ui,trees,bits=>{remembered=bits?remembered|bits:0;}));
    const flame=add(book,wick(),0,.152,-.352);
    items[items.length-1].extraTarget=flame;
    const vigil=(dt,calm)=>{
      const now=Date.now(),snapshot=BL.chain.snapshot,head=snapshot.headers[0];
      if(head?.id!==tip || Math.floor(now/1000)!==second){
        second=Math.floor(now/1000);feast=observance(snapshot,now);
        tip=head?.id;shape=tip ? .8+(BL.math.fnv1a(tip)>>>0)/4294967296*.5 : 1;
      }
      if(!calm)phase=(phase+dt)%120;
      flame.rotation.z=calm?0:.09*Math.sin(phase*4*shape);
      flame.scale.y=shape*(calm?1:1+.06*Math.sin(phase*9))*(feast?1.42:1);
      flame.glow=feast?1.85:1.24;
      if(!feast && !remembered)return;
      // The cathedral refreshes the hollow lamps first. Only this frame's copy is lifted.
      const lights=cathedral.hollowLights;
      for(let i=0;i<trees.length;i++){
        let gain=remembered&(1<<i) ? .95 : 0;
        if(feast)gain+=calm ? .42 : .47+.31*Math.cos(now*.0008-i*Math.PI/4);
        lights[8*i+4]+=gain;lights[8*i+5]+=gain*(feast==="Halving" ? .78 : .55);
      }
    };
    const dialog=document.createElement("dialog");dialog.className="modal lounge-heirloom";
    document.body.append(dialog);
    const element=(tag,text)=>{
      const el=document.createElement(tag);if(text!==undefined)el.textContent=text;dialog.append(el);return el;
    };
    const ui={element,button(label,action){const btn=element("button",label);btn.type="button";btn.onclick=action;return btn;},
      status(){const p=element("p");p.setAttribute("role","status");return p;}};
    let active=null,visitor=null;
    ui.close=()=>dialog.close();
    ui.observe=()=>{dialog.close();restore();ui.sky?.();};
    const open=(prop,pilot)=>{
      if(dialog.open)return;
      visitor=pilot;visitor.setActive(false);active=prop;dialog.replaceChildren();dialog.setAttribute("aria-label",prop.title);
      element("h2",prop.title);prop.open(ui);ui.button("Close",()=>dialog.close());
      if(document.pointerLockElement)document.exitPointerLock();dialog.showModal();
    };
    const restore=()=>{
      active=null;record.hide();
      if(visitor){visitor.setActive(true);visitor=null;}
    };
    dialog.addEventListener("close",()=>{if(!dialog.open)restore();});
    dialog.addEventListener("keydown",e=>e.stopPropagation());
    const distance=(p,prop)=>{
      const v=prop.anchor || prop.node.position,f=prop.footprint;
      const dx=Math.abs(r.x+v.x-p.x),dz=Math.abs(r.z+v.z-p.z);
      return f?Math.hypot(Math.max(0,dx-f.w),Math.max(0,dz-f.d)):Math.hypot(dx,dz);
    };
    const near=(p,max=1.75)=>{
      let best=null;
      for(const prop of items){
        const d=distance(p,prop);
        if(d<=max && d<=(prop.reach??max)){best=prop;max=d;}
      }
      return best;
    };
    const away=()=>{remembered=0;updateBridge(1,true,true);if(dialog.open)dialog.close();restore();record.stop();};
    return {items,open,near,distance,away,setObservatory:fn=>{ui.sky=fn;},hummingbird:updateBird,sway:cathedral.sway,hollowLights:cathedral.hollowLights,treeOccluders:cathedral.treeOccluders,view:cathedral.view,block:cathedral.block,get modal(){return dialog.open;},update(dt,calm,quality,visitorPosition,audio){
      updateBird(dt,calm);
      updateCats(dt,calm,visitorPosition,updateBird.position);
      updateBridge(dt,calm);
      cathedral.update(dt,calm,quality,audio);
      vigil(dt,calm);
      const on=record.playing,ease=calm?1:Math.min(1,dt*7);
      arm.rotation.y+=((on?-.75:.2)-arm.rotation.y)*ease;
      arm.rotation.x+=((on?.07:-.11)-arm.rotation.x)*ease;
      if(on && !calm)vinyl.rotation.y=(vinyl.rotation.y+dt*3.49)%(2*Math.PI);
    },dispose(){away();record.dispose();dialog.remove();}};
  };
  BL.pokerLoungeHeirlooms={createSteps,observance};
})();
