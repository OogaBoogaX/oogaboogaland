// VAC 3 • Published one-time variants, checked against the merchant's Shopify catalog.
// A code contains only the contents, never a customer, a price, or a checkout token.
(() => {
  "use strict";
  const origin="https://farmerbillsprovisions.com";
  const flavors=[
    ["Original","Cracked pepper and sea salt","#962c21","original"],
    ["Garlic & Herb","Garlic and rosemary","#236343","garlic-herb"],
    ["Datil Pepper","Fruity Florida heat","#ce541a","datil-pepper"],
    ["Smokehouse","Hardwood-smoked paprika","#224476","smokehouse"]
  ];
  const formats=[
    ["Beef sticks","beef-sticks","OGDS",4,18,["48604542042337","48604547416289","48604547317985","48604547514593"]],
    ["Sliced biltong","sliced-biltong","ABCF",8,36,["48604548169953","48604548464865","48604548301025","48604548628705"]],
    ["Beef slab","beef-slabs","JKLM",6,28,["48604547612897","48604547809505","48604547711201","48604547973345"]]
  ];
  const items=new Map();
  for(const [i,[format,slug,letters,oz,price,ids]] of formats.entries())for(const [j,[name,note,color,handle]] of flavors.entries()){
    const code=letters[j];
    items.set(code,{code,name,note,color,format,kind:i,tone:j,oz,price,id:ids[j],handle:handle+"-"+slug});
  }
  const variety={code:"BOX",name:"Sticks Variety Pack",format:"All four flavors",price:69,oz:16,id:"48604892233953",handle:"new-4oz-beef-stick-sampler-4-pack"};
  const haul={code:"HAUL",name:"The Farmer’s Haul",format:"Original and Datil slices, Original slab, Smokehouse sticks",price:118,oz:26,id:"51499756716257",handle:"the-farmers-haul"};
  const packCode=bags=>bags.map(b=>b.code).join(bags.some(b=>b.code.length>1)?".":"");
  const money=value=>"$"+(Number.isInteger(value)?value:value.toFixed(2));
  // The illustrations and original crate letters stay stable. Shopify controls the assortment.
  const catalog=data=>{
    const live=!!data,available=new Map(),all=[],originals=new Map();
    for(const item of items.values())originals.set(item.id,item);
    let sampler=live?null:variety,box=live?null:haul;
    if(live)for(const v of data.items){
      const known=originals.get(v.id);
      const kind=known?.kind??(/stick/i.test(v.name)?0:/slic/i.test(v.name)?1:/slab/i.test(v.name)?2:3);
      const item={...v,kind,tone:known?.tone??Number(v.id.slice(-1))%4,code:known?.code||"#"+v.id,
        price:v.price/100,compare:v.compare/100,format:v.option||"",name:v.name};
      if(v.id===variety.id){sampler=item;item.code="BOX";}
      else if(v.id===haul.id){box=item;item.code="HAUL";}
      else available.set(item.code,item);
      all.push(item);
    }else{
      for(const item of items.values())available.set(item.code,item);
      all.push(...items.values(),variety,haul);
    }
    const order=code=>{
      if(typeof code!=="string"||!code.length||code.length>87)return null;
      let pack=code==="HAUL"?box:code==="BOX"?sampler:null;
      const letters=pack?(pack===box?"ACJS":"OGDS"):code;
      const keys=letters.includes("#")?letters.split("."):Array.from(letters);
      if(keys.length>4)return null;
      let bags=keys.map(c=>available.get(c));
      if(bags.some(b=>!b)){
        if(!pack)return null;
        bags=[pack];
      }
      const sum=bags.reduce((n,b)=>n+Math.round(b.price*100),0);
      if(!pack&&sampler&&sampler.stock!=="out"&&keys.length===4&&keys.slice().sort().join("")==="DGOS"&&
        Math.round(sampler.price*100)<=sum)pack=sampler;
      const lines=[];
      for(const item of pack?[pack]:bags){
        const line=lines.find(l=>l.item===item);
        if(line)line.quantity++;else lines.push({item,quantity:1});
      }
      const total=pack?pack.price:sum/100;
      const savings=pack===sampler&&pack&&bags.length===4&&bags.every(b=>b.stock!=="out")?Math.max(0,sum-Math.round(total*100))/100:0;
      return {code,bags,lines,pack,total,url:null,savings,blocked:lines.some(l=>l.item.stock==="out")};
    };
    return {items:available,all,variety:sampler,haul:box,order,live,message:data?.message};
  };
  // The walkthrough uses an illustrative stock mix, never a merchant cart.
  const demo=()=>catalog({message:"Practice packing a crate. No orders or payments.",items:[...items.values(),variety,haul].map(b=>({
    id:b.id,name:b.name,handle:b.handle,option:b.format+" · "+b.oz+" oz",note:b.note,price:b.price*100,
    stock:b.code==="B"?"low":b.code==="M"?"out":"available"
  }))});
  window.BL.farmerBills={demo,origin,items,formats,order:catalog().order,variety,haul,catalog,packCode,money};
})();
