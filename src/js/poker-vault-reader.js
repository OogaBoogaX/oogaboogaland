// Genesis Vault close-ups. The schedule matches the column plaque. Text,
// controls and hashes stay native at every viewport size.
(() => {
  "use strict";
  const BL=window.BL;
  const number=n=>n.toLocaleString("en-US");
  const date=t=>new Date(t*1000).toISOString().slice(0,19).replace("T"," ")+" UTC";
  const add=(parent,tag,cls,text)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!==undefined)el.textContent=text;
    if(parent)parent.append(el);
    return el;
  };
  const button=(parent,name,act,label)=>{
    const b=add(parent,"button","",name);b.type="button";
    if(label)b.setAttribute("aria-label",label);
    b.addEventListener("click",act);
    return b;
  };
  const metric=(parent,label,value)=>{
    const cell=add(parent,"div","vr-metric");
    add(cell,"span","vr-label",label);
    return add(cell,"strong","",value);
  };
  const hash=(parent,label,value)=>{
    const row=add(parent,"div","vr-hash");
    add(row,"span","vr-label",label);
    add(row,"code","",value);
  };
  const current=(b,on)=>b.setAttribute("aria-pressed",String(on));
  const heading=(p,tag,title)=>{
    add(p,"div","vr-label",tag);
    return add(p,"h3","",title);
  };
  const record=(parent,b)=>{
    const facts=add(parent,"div","vr-facts");
    metric(facts,"Mined",date(b.time));
    metric(facts,"Transactions",number(b.txCount));
    hash(parent,"Block hash",b.id);
  };
  const header=p=>{
    const g=BL.pokerIce.GENESIS;
    heading(p,"Bitcoin mainnet","Block 0 header");
    hash(p,"Block hash",g.hash);hash(p,"Merkle root",g.merkle);
    add(p,"p","vr-mono",g.fields);
  };
  const paper=p=>{
    const clipping=add(p,"div","vr-paper");
    add(clipping,"strong","","The Times");
    add(clipping,"span","","3 January 2009");
    add(clipping,"blockquote","","Chancellor on brink of second bailout for banks");
  };
  const notebook=(title,names,render)=>{
    const reader=add(null,"section","vault-reader");
    const menu=add(reader,"div","vr-tabs"),body=add(reader,"div","vr-body");
    const tabs=names.map((name,i)=>button(menu,name,()=>board.go(i)));
    const board={reader,title,version:1,count:names.length,index:0,
      go(i){
        this.index=i;
        for(let j=0;j<tabs.length;j++)current(tabs[j],j===i);
        body.replaceChildren();render(body,i);
        if(menu.contains(document.activeElement))tabs[i].focus({preventScroll:true});
      }};
    board.go(0);return board;
  };
  const story=chain=>{
    const headers=chain.headers.slice(0,4),snapshot=chain.historical;
    return notebook("Genesis Vault",["Origin","Header","Halvings","Recent"],(p,i)=>{
      if(i===0){
        heading(p,"3 January 2009","The first block");
        paper(p);
        add(p,"p","","Satoshi embedded this headline in the coinbase transaction. Block 0 has no parent, and its original 50 BTC reward cannot be spent.");
        add(p,"p","vr-muted","In 2009, you could mine bitcoin on a home computer. Today, most miners use machines built specifically to compute SHA-256 hashes.");
      }else if(i===1)header(p);
      else if(i===2){
        heading(p,"Block subsidy","The first four halvings");
        add(p,"p","","Every 210,000 blocks, the amount of new bitcoin a miner can claim is cut in half. Fees are separate.");
        for(let j=0;j<5;j++){
          const row=add(p,"div","vr-bar"),amount=50/2**j;
          add(row,"span","","#"+number(j*210000));
          const meter=add(row,"progress");meter.max=50;meter.value=amount;
          meter.setAttribute("aria-label","Subsidy in bitcoin");
          add(row,"b","",amount+" BTC");
        }
      }else{
        heading(p,snapshot?"Mainnet snapshot":"Bitcoin mainnet","Recent blocks");
        const list=add(p,"div","vr-tabs vr-recent"),detail=add(p,"div");
        const show=j=>{
          for(let k=0;k<list.children.length;k++)current(list.children[k],j===k);
          detail.replaceChildren();record(detail,headers[j]);
        };
        headers.forEach((b,j)=>button(list,"#"+number(b.height),()=>show(j)));show(0);
      }
    });
  };
  const clock=(door,chain)=>{
    let height,elapsed,label,shown=-1,seconds=-1;
    const board=notebook("Vault time lock",["Height","Time locks","Header","Headline"],(p,i)=>{
      if(i===0){
        label=add(p,"div","vr-label");
        height=add(p,"strong","vr-height");
        elapsed=add(p,"p","vr-mono");
        add(p,"p","vr-muted","The door counts block height. A newly mined block moves the counter forward.");
        shown=-1;
      }else if(i===1){
        heading(p,"Transaction rules","When can a payment confirm?");
        add(p,"p","","A transaction’s nLockTime can make it wait for a particular block height or time.");
        add(p,"p","","A coin can also require the spending transaction to set a minimum lock time. Bitcoin calls this rule CHECKLOCKTIMEVERIFY (CLTV).");
      }else if(i===2)header(p);
      else{
        paper(p);
        add(p,"p","","This line appeared in the first Bitcoin block. It ties the block to a particular day in the newspaper archives.");
      }
    });
    board.update=()=>{
      if(board.index!==0)return;
      const h=door.height,s=BL.chain.snapshot,row=chain.headers[0];
      const stamp=h===s.height?s.lastBlockAt:h===row.height?row.time*1000:0;
      const age=stamp?Math.max(0,Math.floor((Date.now()-stamp)/1000)):-1;
      if(h===shown && seconds===age)return;
      shown=h;seconds=age;
      label.textContent=chain.historical && h===row.height?"Snapshot · block height":"Mainnet · block height";
      height.textContent=number(h);
      elapsed.textContent=age<0?"Waiting for block time":age>=86400?date(stamp/1000):
        Math.floor(age/60)+" min "+age%60+" s since this block";
    };
    return board;
  };
  // The epoch is the primary selection. Open the block inspector only on
  // demand, keeping the selected package as the starting point inside it.
  const archive=(chain,rack,level,times,layout)=>{
    const {period,exposed,countAt,changeInk,changeText,columnTrack,departTime,gripTime}=layout;
    const epoch=()=>Math.floor(chain.heightAt(0)/period);
    const targetSeconds=period*BL.chain.TARGET_BLOCK;
    const firstChange=BL.pokerEpochs.periods.findIndex(row=>row[2]!==0);
    const day=new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
    const calendar=t=>day.format(t*1000);
    const duration=seconds=>{
      const mins=Math.round(seconds/60),hours=Math.floor(mins/60);
      return hours>=24?Math.floor(hours/24)+"d "+hours%24+"h":hours?hours+"h "+mins%60+"m":mins+" min";
    };
    let first=rack.start<0?epoch()*period:rack.start,latest=chain.heightAt(chain.archiveStart);
    let selected=Math.max(0,countAt(first,latest)-1-level),headers,phase=-1,revision=-1;
    const reader=add(null,"section","vault-reader vr-archive");
    const top=add(reader,"div","vr-row"),heading=add(top,"div","vr-identity");
    const title=add(heading,"h3"),badge=add(heading,"span","vr-badge");
    const nav=add(top,"div","vr-tabs");
    const back=button(nav,"‹ Previous",()=>board.go(board.index-1),"Previous epoch");
    const last=button(nav,"Latest",()=>board.go(epoch()),"Latest epoch");
    const next=button(nav,"Next ›",()=>board.go(board.index+1),"Next epoch");
    const dates=add(reader,"div","vr-dates vr-muted");
    const hero=add(reader,"div","vr-hero"),change=metric(hero,""),why=add(hero,"div");
    const outcome=add(why,"strong"),explain=add(why,"p");
    const metrics=add(reader,"div","vr-metrics");
    const stored=metric(metrics,"Blocks stored"),durationValue=metric(metrics,"Epoch time"),interval=metric(metrics,"Avg. block time");
    const track=add(reader,"canvas","vr-track");track.width=1120;track.height=14;
    track.setAttribute("aria-hidden","true");
    const schedule=add(reader,"div","vr-row vr-muted"),pace=add(schedule,"span"),boundary=add(schedule,"span");
    const comparison=add(reader,"div","vr-row vr-compare");
    add(comparison,"strong","","Difficulty changes");
    const legend=add(comparison,"span","vr-muted");
    const history=add(reader,"div","vr-history"),columns=[];
    let start=-1;
    for(let i=0;i<5;i++){
      const b=button(history,"",()=>board.go(start+i));
      const label=add(b,"span"),plot=add(b,"span","vr-plot"),bar=add(plot,"i"),value=add(b,"b");
      columns.push({b,label,bar,value});
    }
    const inspect=add(reader,"details","vr-inspect");
    inspect.addEventListener("toggle",()=>{
      if(inspect.open)inspect.scrollIntoView({block:"nearest"});
    });
    inspect.open=level>0;
    const summary=add(inspect,"summary"),detail=add(inspect,"div","vr-detail");
    const row=add(detail,"div","vr-row");
    const prevBlock=button(row,"‹",()=>move(selected-1),"Previous block");
    const height=add(row,"strong");height.setAttribute("aria-live","polite");
    const nextBlock=button(row,"›",()=>move(selected+1),"Next block");
    const slider=add(detail,"input");slider.type="range";slider.min="0";
    slider.setAttribute("aria-label","Block within this epoch");
    slider.addEventListener("input",()=>move(slider.valueAsNumber));
    slider.addEventListener("keydown",e=>{
      if(e.key.startsWith("Arrow") || e.key==="Home" || e.key==="End")e.stopPropagation();
    });
    const status=add(detail,"p","vr-state"),data=add(detail,"div");
    const move=slot=>{
      const tip=chain.heightAt(0),max=countAt(first,tip)-1,total=countAt(first,latest);
      selected=Math.max(0,Math.min(max,slot));
      const h=first+selected;
      const b=chain.headers[tip-h] || BL.pokerEpochs.headers.get(h) || (h===0?BL.pokerIceChain.genesis:null);
      summary.textContent="Inspect blocks · #"+number(first)+" – #"+number(first+max);
      height.textContent="Block "+number(h);
      slider.max=String(max);slider.value=String(selected);slider.disabled=!max;
      slider.setAttribute("aria-valuetext",height.textContent);
      prevBlock.disabled=!selected;nextBlock.disabled=selected===max;
      const state=!h?"Genesis":h<=latest?selected>=total-exposed?"On display":
        selected===total-exposed-1?"Below the rim":"In storage":
        chain.deliveryTime>=gripTime?"On the lift":chain.deliveryTime<departTime?"At intake":"On the track";
      status.textContent=state+" · Slot "+number(selected+1)+" of "+number(period);
      data.replaceChildren();
      if(b)record(data,b);
      else {
        const stamp=times.lookup(chain,h);
        if(stamp)metric(data,"Mined",date(stamp));
        add(data,"p","vr-muted","The archive includes the epoch totals, but has no full header for this block.");
      }
    };
    const board={reader,title:"Mining difficulty",version:1,index:0,count:0,
      go(i){
        first=Math.min(epoch(),Math.max(0,i))*period;
        selected=Math.max(0,countAt(first,latest)-1);paint();
      },
      key(key){
        if(key==="e" || key==="E")this.go(epoch());
        else if(inspect.open && (key==="ArrowUp" || key==="ArrowDown"))move(selected+(key==="ArrowUp"?1:-1));
        else return false;
        return true;
      },
      update(){
        const end=chain.heightAt(chain.archiveStart);
        const stage=chain.deliveryTime<departTime?0:chain.deliveryTime<gripTime?1:2;
        if(latest===end && headers===chain.headers && phase===stage && revision===times.revision)return;
        phase=stage;revision=times.revision;latest=end;headers=chain.headers;
        if(first>epoch()*period)this.go(epoch());else paint();
      }
    };
    const paint=()=>{
      const id=board.index=first/period,head=epoch(),total=countAt(first,latest);
      board.count=head+1;
      const estimate=id===head,adjustment=times.adjustment(chain,first),known=Number.isFinite(adjustment);
      const target=countAt(first,times.scheduled(chain,first,latest)),delta=total-target;
      const opened=times.lookup(chain,first),end=total?times.lookup(chain,first+total-1):null;
      const seconds=end && opened?end-opened:NaN,valid=seconds>=0 && total>1;
      const avg=valid?Math.round(seconds/(total-1)):0;
      const average=valid?Math.floor(avg/60)+"m "+String(avg%60).padStart(2,"0")+"s":"—";
      title.textContent="Epoch "+number(id);
      badge.textContent=estimate?chain.historical?"Snapshot":"Current":"Complete";
      back.disabled=!id;last.disabled=next.disabled=estimate;
      dates.textContent=opened?calendar(opened)+(end?" – "+calendar(end):"")+" UTC":"Opening time unavailable";
      change.previousElementSibling.textContent=estimate?"Estimated change":"Difficulty change";
      change.textContent=changeText(adjustment);change.style.color=changeInk(adjustment,total);
      const result=adjustment>0?"increase":adjustment<0?"decrease":"hold steady";
      const height="#"+number(first+period);
      if(estimate){
        outcome.textContent=known?"Difficulty is projected to "+result:"Waiting for a pace estimate";
        const off=Math.abs(avg-BL.chain.TARGET_BLOCK);
        const difference=off<60?off+"s":Math.floor(off/60)+"m "+off%60+"s";
        explain.textContent=(valid && off?"Blocks are arriving "+difference+(avg<BL.chain.TARGET_BLOCK?" faster":" slower")+" than the 10-minute target. ":
          "Bitcoin targets 10 minutes per block. ")+(total===period?"The next block confirms the change.":"Difficulty adjusts at block "+height+", after 2,016 blocks.");
      }else{
        const gap=seconds-targetSeconds;
        outcome.textContent=valid?Math.abs(gap)<60?"Finished on target":"Finished "+duration(Math.abs(gap))+(gap<0?" under":" over")+" the 14-day target":"Epoch complete";
        explain.textContent=!known?"The adjustment at block "+height+" is unavailable.":
          adjustment===0 && id<firstChange?"Difficulty was already at its minimum of 1, so it stayed there at block "+height+".":
          "Bitcoin "+(adjustment>0?"raised":adjustment<0?"lowered":"maintained")+" difficulty at block "+height+" to target 10 minutes per block.";
      }
      stored.textContent=number(total)+" / "+number(period);
      durationValue.textContent=times.elapsed(chain,first);
      interval.textContent=average;
      columnTrack(track.getContext("2d"),0,0,1120,14,total,target);
      pace.textContent=total===period?"All blocks stored":!total?"Awaiting first delivery":!valid?"Measuring pace":
        !delta?"On schedule":number(Math.abs(delta))+" block"+(Math.abs(delta)===1?"":"s")+(delta>0?" ahead of schedule":" behind schedule");
      pace.style.color=delta?changeInk(delta,total):"#8de6ef";
      boundary.textContent=estimate?number(period-total)+" left in column":"Next epoch at "+height;
      // Keep the comparison stationary while moving between its epochs.
      if(id<start || id>=start+5 || start<0 || start+4>head)start=Math.max(0,Math.min(id-2,head-4));
      let scale=0;
      for(let i=0;i<columns.length;i++){
        const col=columns[i],n=start+i;
        col.adjustment=times.adjustment(chain,n*period);
        if(Number.isFinite(col.adjustment))scale=Math.max(scale,Math.abs(col.adjustment));
      }
      legend.textContent=start+4===head?"Epoch "+head+" is estimated":"Select an epoch to compare";
      for(let i=0;i<columns.length;i++){
        const {b,label,bar,value,adjustment:v}=columns[i],n=start+i;
        current(b,n===id);
        label.textContent="Epoch "+n;
        value.textContent=changeText(v);
        value.style.color=bar.style.backgroundColor=changeInk(v,1);
        bar.style.height=scale && Number.isFinite(v) && v?Math.abs(v)*48/scale+"%":"0";
        bar.className=v<0?"negative":"";
        b.title=label.textContent+" · "+(n===head?"Estimated":"Applied")+" change "+value.textContent;
        b.setAttribute("aria-label",label.textContent+(n===head?", estimated change ":", change ")+value.textContent);
      }
      move(selected);
    };
    board.update();return board;
  };
  BL.pokerVaultReader=Object.freeze({story,clock,archive});
})();
