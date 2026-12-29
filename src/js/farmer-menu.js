// The Worker owns the Shopify connection. A cart is created only on explicit review and confirmation.
(() => {
  "use strict";
  const BL=window.BL,D=BL.farmerBills,{money,packCode}=D;
  const stockText={out:"Sold out",low:"Low stock",backorder:"Backorder",available:"In stock"};
  const size=item=>[item.format,item.oz&&item.oz+" oz"].filter(Boolean).join(" · ");
  const photo=item=>{
    const n=el("img");n.alt=item.name;n.src=item.image;n.referrerPolicy="no-referrer";
    n.onerror=()=>n.remove();return n;
  };
  const el=(tag,text,cls)=>{
    const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;
  };
  const link=(title,url)=>{
    const a=el("a",title+" ↗");a.href=url;a.rel="noopener noreferrer";a.target="_blank";a.referrerPolicy="no-referrer";return a;
  };
  const button=(text,click,cls)=>{
    const b=el("button",text,cls);b.type="button";b.onclick=click;return b;
  };
  const details=item=>link("Product & ingredients",D.origin+"/products/"+encodeURIComponent(item.handle));
  const create=({camera,avatar,onOpen,cue})=>{
    let room=null,root=null,body,foot,route,order=null,kind=0,angle=0,inspect=null,saved=null;
    let catalog=D.catalog(),status="loading",notice="",ticket=0,quote=null,express=false;
    const merchant=BL.merchants.create("farmer-bills",(state,data)=>{
      if(state===status&&state!=="live")return;
      status=state;
      if(state==="live"||state==="demo"){
        catalog=state==="demo"?D.demo():D.catalog(data);
        room.stock(catalog);
        if(order){
          const next=catalog.order(order.code);
          if(!next)notice="A product left the collection. Your crate was cleared. Please repack.";
          else if(next.blocked)notice="An item sold out. Remove it before continuing.";
          else if(order.total!==next.total||order.pack?.id!==next.pack?.id)notice="The price or pack changed. Check your packing slip.";
          order=next;
        }
      }
      if(root?.open){
        if(route==="checkout"||route==="pending")quote=null;
        render(route==="checkout"||route==="pending"?"review":route,true);
      }else room.pack(order,null,0);
    });
    if(merchant.demo){status="demo";catalog=D.demo();}
    const ready=()=>status==="demo"||status==="live";
    const close=()=>{
      ticket++;quote=null;
      if(!root?.open)return;
      root.close();BL.dsbMenuShell.present(root,false);onOpen(false);
      if(saved){
        Object.assign(camera.position,saved.eye);Object.assign(camera.target,saved.target);
        BL.scene.hideFromCamera(avatar.root,root,false);saved=null;
        room.pack(order,null,0);
      }
    };
    const leave=()=>{merchant.stop();close();room=null;};
    const stop=e=>{e.stopPropagation();if(e.key==="Escape"){e.preventDefault();close();}};
    const ensure=()=>{
      if(root)return;
      root=el("dialog",null,"farmer-menu");root.id="farmer-panel";root.setAttribute("aria-label","Farmer Bill’s Provisions");
      const header=el("header"),title=el("div");
      title.append(el("small","CHORA   /   VAC "+String(BL.dsbVacancies.provisions.number).padStart(2,"0")),el("h2","Farmer Bill’s"));
      header.append(title,button("Back to world",close));
      body=el("section");foot=el("footer");foot.setAttribute("aria-live","polite");
      root.append(header,body,foot);document.body.append(root);
      root.onkeydown=root.onkeyup=stop;root.oncancel=e=>{e.preventDefault();close();};
    };
    const nav=(text,r,cls)=>button(text,()=>render(r),cls);
    const set=(code,r="pack")=>{notice="";express=false;order=catalog.order(code);cue("pack");render(r,r===route);};
    const add=item=>{
      const b=button(item.stock==="out"?"Sold out":"+ "+money(item.price),()=>set(packCode([...(order?.bags||[]),item])),"fb-add");
      b.disabled=!ready()||item.stock==="out"||!!order?.pack||order?.bags.length===4;
      b.setAttribute("aria-label",(item.stock==="out"?"Sold out · ":"Add ")+item.name+" "+size(item)+" for "+money(item.price));return b;
    };
    const title=(heading,copy)=>{body.append(el("h3",heading));if(copy)body.append(el("p",copy));};
    const line=(...nodes)=>{const n=el("div",null,"fb-line");n.append(...nodes);body.append(n);return n;};
    const boxButton=p=>{
      const b=button(p.stock==="out"?"Sold out":(order?"Replace crate":"Pack box")+" · "+money(p.price),
        ()=>set(p===catalog.haul?"HAUL":"BOX","review"),"fb-add");
      b.disabled=!ready()||p.stock==="out";return b;
    };
    const priceTag=(item,n)=>{
      if(item.compare)n.append(el("s",money(item.compare)));
      if(item.stock&&!(item.stock==="out"&&n.tagName==="BUTTON"))n.append(el("small",stockText[item.stock],"fb-stock fb-"+item.stock));
    };
    const shop=()=>{
      title("Pack your crate",catalog.message||"Mix up to four bags. Select a flavor to inspect it.");
      const hero=catalog.live&&catalog.all.find(v=>v.stock!=="out");
      if(hero){
        const b=nav("","item-"+hero.code,"fb-special");
        if(hero.image)b.append(photo(hero));
        const info=el("span");info.append(el("small","KEEPER’S PICK"),el("strong",hero.name),el("small",[hero.format,money(hero.price)].filter(Boolean).join(" · ")));
        b.append(info);body.append(b);
      }
      const tabs=el("nav"),groups=[[],[],[],[],[]];
      for(const item of catalog.items.values())groups[item.kind===3?4:item.kind].push(item);
      groups[3]=[catalog.variety,catalog.haul].filter(Boolean);
      if(!groups[kind]?.length)kind=Math.max(0,groups.findIndex(g=>g.length));
      ["Sticks","Slices","Slabs","Boxes","More"].forEach((name,i)=>{
        if(!groups[i].length)return;
        const b=button(name,()=>{kind=i;render("pack");});
        b.setAttribute("aria-pressed",String(kind===i));tabs.append(b);
      });
      body.append(tabs);
      if(!catalog.all.length)body.append(el("p","No products on the shelf today. The ranch is open."));
      for(const item of groups[kind]){
        const b=nav(item.name,"item-"+item.code,"fb-item fb-tone"+(item.tone||0));
        b.append(el("span",catalog.live?size(item):[item.oz+" oz",item.note||item.format].join(" · ")));
        priceTag(item,b);line(b,kind===3?boxButton(item):add(item));
      }
      line(nav("Ask the keeper","keeper"),nav("Crate codes","codes"));
      body.append(el("small","Ranch tour through the red doors beyond the counter."));
    };
    const product=item=>{
      const boxed=item===catalog.variety||item===catalog.haul;
      inspect=boxed&&!catalog.live?null:item;kind=boxed?3:item.kind===3?4:item.kind;
      title(item.name,[size(item),money(item.price)].filter(Boolean).join(" · "));
      priceTag(item,body);
      if(item.image){const img=photo(item);img.className="fb-photo";body.append(img);}
      if(item.note)body.append(el("p",item.note));
      if(inspect)line(button("Turn left",()=>{angle-=Math.PI/4;room.pack(order,item,angle);}),button("Turn right",()=>{angle+=Math.PI/4;room.pack(order,item,angle);}));
      const pack=boxed?boxButton(item):add(item);
      if(status==="demo")line(el("small","Sample product"),pack);
      else{
        body.append(el("p","Illustrative pouch. Check the current label, ingredients and storage guidance with Farmer Bill’s."));
        line(details(item),pack);
      }
    };
    const remove=i=>set(packCode(order.bags.filter((_,j)=>i!==j)),"review");
    const review=()=>{
      title("Packing slip",order?(status==="demo"?"Sample crate · ":"One-time purchase · ")+(order.pack?"Box":order.bags.length+" of 4 items"):"Your crate is empty.");
      if(!order)return;
      cue("stamp");
      if(order.pack)body.append(el("p",[order.pack.name,size(order.pack)].filter(Boolean).join(" · ")));
      if(!order.pack||order.bags.length>1)order.bags.forEach((b,i)=>{
        const n=el("div",b.name);n.append(el("small",[size(b),!order.pack&&money(b.price),!order.pack&&stockText[b.stock]].filter(Boolean).join(" · ")));
        if(order.pack)line(n);else line(n,button("Remove",()=>remove(i)));
      });
      if(order.pack){
        if(status==="live")body.append(details(order.pack));
        if(order.pack===catalog.variety&&order.bags.length===4)body.append(nav("Remove a flavor","split","fb-choice"));
      }
      line(el("strong","Estimated subtotal"),el("strong",money(order.total)+" USD"));
      line(button("Clear crate",()=>set("")),nav("Share code","codes"));
    };
    const confirm=async()=>{
      if(status==="demo"&&order&&!order.blocked){render("delivery");return;}
      if(status!=="live"||!catalog.live||!order||order.blocked)return;
      notice="";render("pending");
      const id=ticket;
      try{
        const result=await merchant.cart(order.lines.map(l=>({id:l.item.id,quantity:l.quantity,price:Math.round(l.item.price*100)})));
        if(id!==ticket)return;
        if(!result.changed){quote=result;render("checkout");return;}
        notice="Shopify could not confirm these items. Check availability and quantities before retrying.";
      }catch{
        if(id!==ticket)return;
        notice="Shopify is unavailable. Your crate is saved here. Try again shortly.";
      }
      render("review");
    };
    // Demo checkout never posts a cart. Delivery and payment are illustrative and local.
    const deliveryFee=()=>express?8:0;
    const demoCheckout=()=>{
      const done=route==="receipt";
      title(done?"Demo receipt":"Demo checkout",done?"No order was sent. Nothing will ship and you were not charged.":"Try a delivery option. No personal or payment details needed.");
      if(done)body.append(el("b","CRATE "+order.code,"fb-code"));
      else{
        const choices=el("nav");
        choices.setAttribute("aria-label","Sample shipping");
        for(const fast of [false,true]){
          const b=button(fast?"Express · $8":"Standard · Free",()=>{express=fast;render("delivery",true);});
          b.setAttribute("aria-pressed",String(fast===express));choices.append(b);
        }
        body.append(choices);
      }
      line(el("span","Ship to"),el("strong","Chora Harbor Guesthouse"));
      line(el("span","Payment"),el("strong","OBL test card · 4242"));
      for(const l of order.lines)line(el("span",l.quantity+" × "+l.item.name),el("span",money(l.quantity*l.item.price)));
      line(el("span",express?"Express shipping":"Standard shipping"),el("span",money(deliveryFee())));
      line(el("strong","Demo total"),el("strong",money(order.total+deliveryFee())+" USD"));
      if(done)line(nav("Share code","codes"),button("Pack another",()=>set(""),"fb-add"));
    };
    const checkout=()=>{
      if(status==="live"&&quote){
        title("Shopify checkout","Shopify subtotal · "+money(quote.subtotal/100)+" USD");
        if(quote.total!==quote.subtotal||quote.total!==Math.round(order.total*100))
          line(el("strong","Shopify estimate"),el("strong",money(quote.total/100)+" USD"));
        body.append(el("p","Check the final discounts, shipping and taxes with Farmer Bill’s before payment. Inventory is not reserved."));
        const go=link("Continue to Shopify",quote.url);go.className="fb-go";body.append(go);
        return;
      }
    };
    const codes=()=>{
      title("The captain’s table",order?"Tell a friend your crate code. Each of you checks out separately.":"Enter a friend’s code to recreate a mix.");
      if(order)body.append(el("h3",order.code,"fb-code"));
      const field=el("input"),preview=el("p"),use=button("Use this mix",()=>set(field.value.trim().toUpperCase(),"review"),"fb-go");
      field.placeholder="Crate code";field.maxLength=87;field.autocomplete="off";field.setAttribute("aria-label","Crate code");use.disabled=true;
      field.oninput=()=>{
        const q=catalog.order(field.value.trim().toUpperCase());use.disabled=!q||q.blocked||!ready();
        preview.textContent=q?q.lines.map(l=>l.quantity+" × "+l.item.name).join(", ")+" · "+money(q.total)+(q.blocked?" · Sold out":""):"Code unavailable.";
      };
      body.append(field,preview,use,el("p","Using a code replaces your selection. Only the contents travel with the code."));
    };
    const guide=()=>{
      if(route==="range"){
        title("Florida grasslands","Farmer Bill’s sources beef from Florida ranchers. When cattle move to fresh pasture, the plants in the previous field have time to grow back.");
        if(status==="live")body.append(link("Meet the producers",D.origin+"/pages/about-us"));
      }else if(route==="pump"){
        title("Wind pump",room.filled?"The trough is full. Walk left to the pasture gate.":"The cattle need water in the next pasture. Open the valve and watch the trough fill.");
        if(!room.filled)body.append(button("Fill the trough",()=>{room.pump();close();},"fb-go"));
      }else if(route==="gate"){
        title("Rotate the herd",room.complete?"The herd has fresh grass. The west pasture can rest. Return through the blue barn doors when ready.":room.opened?"The herd is crossing. Watch them settle into the east pasture.":room.filled?"The east trough is full. Open the gate to let the herd cross.":"Fill the trough beneath the windmill first, to the right as you face the gate.");
        if(!room.opened&&room.filled)body.append(button("Open the pasture gate",()=>{room.release();close();},"fb-go"));
      }else{
        title("A turn in the pasture","Follow the path to the fence. Facing the cattle, visit the Florida Beef sign on the left, open the wind pump on the right, then release the herd at the middle gate.");
        body.append(el("p",room.complete?"Both tasks complete.":room.opened?"The herd is moving.":room.filled?"Next, open the pasture gate.":"Next, fill the trough."));
      }
      body.append(el("p","This is an illustrated ranch simulation. The blue barn doors lead back to the shop. Your crate stays packed."));
    };
    const render=(target,keep=false)=>{
      const scroll=keep?root.scrollTop:0;
      ticket++;route=target;angle=0;inspect=null;body.replaceChildren();foot.replaceChildren();
      if(room.id==="farmer-ranch"){guide();root.scrollTop=0;return;}
      if(route.startsWith("bay")){kind=Number(route[3]);route="pack";}
      const item=route.startsWith("item-")&&catalog.all.find(v=>v.code===route.slice(5));
      if(notice)body.append(el("p",notice,"fb-warning"));
      if(!ready()){
        if(status==="loading")title("Checking the shelves…","Loading the shop.");
        else{
          title("Store temporarily unavailable","Live prices could not be verified. Your crate stays here while you explore.");
          line(button("Try again",merchant.refresh));
        }
      }else if(route==="keeper"){
        title("What sounds good?","A favorite flavor, or a bit of everything?");
        for(const [c,t] of [["D","I like a little Florida heat"],["G","Something savory"],["F","Smoky, already sliced"],["J","I want to slice my own"]])if(catalog.items.has(c)&&catalog.items.get(c).stock!=="out")body.append(nav(t,"item-"+c,"fb-choice"));
        if(catalog.variety||catalog.haul)body.append(button("Show me the boxes",()=>{kind=3;render("pack");},"fb-choice"));
      }else if(route==="dry"){
        title("Inside the drying rack","Biltong comes from South Africa. Air moves around seasoned cuts of beef as they dry. A slab lets you choose the thickness. Slices come ready to serve.");
        if(catalog.items.has("J"))body.append(nav("Inspect a slab","item-J","fb-choice"));
        if(catalog.items.has("A"))body.append(nav("Try sliced biltong","item-A","fb-choice"));
        if(status==="live")body.append(link("Storage & handling",D.origin+"/pages/faq"));
      }else if(route==="split"&&catalog.variety&&order?.pack===catalog.variety){
        title("Edit the variety pack","The remaining bags will be priced individually.");
        order.bags.forEach((b,i)=>line(el("strong",b.name),button("Remove",()=>remove(i))));
      }else if(route==="codes")codes();
      else if(route==="review")review();
      else if(route==="pending")title("Checking your crate…","Confirming quantities and current prices with Shopify.");
      else if((route==="delivery"||route==="receipt")&&status==="demo"&&order&&!order.blocked)demoCheckout();
      else if(route==="checkout"&&order&&status==="live"&&quote)checkout();
      else if(item)product(item);
      else{route="pack";shop();}
      const row=el("div",null,"fb-line");
      if(!ready()){room.pack(order,null,0);return;}
      if(route==="delivery"||route==="receipt"){
        if(route==="delivery"){
          row.append(nav("Edit crate","review"),button("Place demo order · "+money(order.total+deliveryFee()),()=>{cue("stamp");render("receipt");},"fb-add"));
          foot.append(row);
        }
        foot.append(el("small","Demo only · No payment or delivery"));
        room.pack(order,null,0,true);root.scrollTop=scroll;
        if(root.open)body.focus({preventScroll:true});
        return;
      }
      const total=route==="checkout"&&quote?quote.total/100:order?.total;
      row.append(el("strong",order?(order.pack?"Box":order.bags.length+" / 4")+" · "+money(total)+" USD":"Empty crate"));
      if(route!=="pending"){
        if(route!=="pack")row.append(nav("Pack","pack"));
        if(route==="review"&&order){
          const go=button(order.blocked?"Sold out":status==="demo"?"Demo checkout":"Check with Shopify",confirm,"fb-add");
          go.disabled=order.blocked;row.append(go);
        }else if(order)row.append(nav("Review","review","fb-add"));
      }
      foot.append(row);
      if(order?.savings&&route!=="checkout")foot.append(el("b","Variety Pack applied · Save "+money(order.savings)));
      else if((order?.pack||order?.bags.length===4)&&route==="pack")foot.append(el("b","Crate full · Review to clear or edit"));
      foot.append(el("small",status==="demo"?"Demo · Sample pricing and stock":status==="live"?"Shopify · USD · Confirm at checkout":"Waiting for Shopify"));
      room.pack(order,inspect,angle,route==="review"||route==="checkout");root.scrollTop=scroll;
      if(root.open)body.focus({preventScroll:true});
    };
    // Offset the camera to leave the actual 3D table clear of the receipt on either layout.
    const update=()=>{
      if(!saved)return;
      const w=innerWidth,h=innerHeight,tall=w<760&&h>w,aspect=w/h,half=Math.tan(camera.fov/2);
      const side=tall?0:Math.min(432,w*.49)/w;
      const size=inspect?1.42:tall?3.4:4.31,dist=Math.max(size/(2*half*aspect*(1-side)),(inspect?1.31:1.93)/(2*half*(tall?.36:1)));
      const a=inspect?.16:.48,s=Math.sin(a),c=Math.cos(a),off=tall?dist*half*.63:0;
      const p=camera.position,t=camera.target;
      t.x=dist*half*aspect*side;t.y=(inspect?2.06:1.38)-off*c;t.z=1.45+off*s;
      p.x=t.x;p.y=t.y+dist*s;p.z=t.z+dist*c;
    };
    return {enter:r=>{
        merchant.stop();room=r;
        if(room.id==="farmer-bills"){
          room.stock(catalog);room.pack(order,null,0);merchant.start();
        }
      },leave,close,update,
      open:(target="pack")=>{
        if(!room||root?.open)return false;
        ensure();body.tabIndex=-1;
        const shop=room.id==="farmer-bills";
        root.classList.toggle("fb-table",shop);
        if(shop){
          saved={eye:{...camera.position},target:{...camera.target}};
          BL.scene.hideFromCamera(avatar.root,root,true);
        }
        render(target);root.showModal();BL.dsbMenuShell.present(root,true);onOpen(true);update();return true;
      },
      get isOpen(){return !!root?.open;},get code(){return order?.code||"";},
      dispose:()=>{leave();root?.remove();root=body=foot=order=null;}
    };
  };
  BL.farmerMenu={create};
})();
