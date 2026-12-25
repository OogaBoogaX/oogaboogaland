// A rehearsal schedule belongs to one DSB visit. Leaving the building keeps the listings,
// but never keeps a film, a microphone, or a claim on a real seat.
(() => {
  "use strict";
  const minute=60000;
  const schedule=()=>{
    const shows=[];
    const prune=now=>{while(shows.length&&shows[0].end<=now)shows.shift();};
    const book=(title,description,start,minutes,now)=>{
      prune(now);
      if(!title.trim()||title.length>48||description.length>120)return "Enter a short title and description.";
      if(!Number.isFinite(start)||start<now)return "Choose a future start time.";
      if(!Number.isInteger(minutes)||minutes<1||minutes>240)return "Choose 1 to 240 minutes.";
      const end=start+minutes*minute;
      if(shows.some(s=>start<s.end&&end>s.start))return "That time overlaps another show.";
      if(shows.length>=12)return "All twelve slots are filled.";
      shows.push({title:title.trim(),description:description.trim(),start,end,interval:false});
      shows.sort((a,b)=>a.start-b.start);
      return "";
    };
    return {shows,book,prune,cancel:s=>{const i=shows.indexOf(s);if(i>=0)shows.splice(i,1);}};
  };
  const phase=(s,now)=>!s?"Open rehearsal":now<s.start-5*minute?"Up next":now<s.start?"Doors open":
    now>=s.end?"Closed":s.interval?"Intermission":"Showtime";
  const countdown=(s,now)=>{
    const t=Math.max(0,Math.ceil(((s.interval?s.resume:s.start>now?s.start:s.end)-now)/1000));
    return (s.interval?"Returns in ":s.start>now?"Starts in ":"Ends in ")+Math.floor(t/60)+":"+String(t%60).padStart(2,"0");
  };
  const local=t=>new Date(t-new Date(t).getTimezoneOffset()*minute).toISOString().slice(0,16);
  const stamp=t=>new Date(t).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
  const create=()=>{
    const plan=schedule(),sign=document.createElement("aside");
    sign.className="mx-marquee";sign.hidden=true;
    sign.innerHTML="<b>MAXIS CLUB</b><strong></strong><span></span>";
    document.body.appendChild(sign);
    let last=-1;
    const outside=visible=>{
      if(!visible||!plan.shows.length){if(!sign.hidden)sign.hidden=true;return;}
      const now=Date.now(),second=Math.floor(now/1000);
      if(!sign.hidden&&second===last)return;
      last=second;plan.prune(now);
      const s=plan.shows[0];sign.hidden=!s;if(!s)return;
      sign.firstChild.textContent="MAXIS CLUB  ·  "+phase(s,now).toUpperCase();
      sign.children[1].textContent=s.title;
      sign.lastChild.textContent=stamp(s.start)+" · "+countdown(s,now);
    };
    return {plan,outside,get visible(){return !sign.hidden;},dispose:()=>sign.remove()};
  };

  const desk=({capacity,panel,plan,onOpen,pause,finish,react,stress,policy,crowd})=>{
    const dialog=document.createElement("dialog");
    dialog.className="mx-desk";dialog.setAttribute("aria-label","Maxis host desk");
    dialog.innerHTML=`<div class="mx-line"><strong>HOST DESK</strong><span>Local rehearsal</span><button data-done>Done</button></div>
      <article><b data-phase></b><h2></h2><div data-description></div><div data-when></div>
        <div class="mx-line"><span data-count></span><button data-break>Intermission</button><button data-end>End show</button></div>
        <label data-timing hidden>Break length<select data-length><option value="60">1 minute</option><option value="300">5 minutes</option><option value="600">10 minutes</option></select></label>
      </article>
      <div class="mx-line mx-wrap"><button data-quiet>Mute crowd</button><button data-allow>Disable tomatoes</button></div>
      <details><summary>Book a show</summary>
        <form>
          <label>Show title<input name="film" required maxlength="48" placeholder="Name your screening"></label>
          <label>Description<input name="note" maxlength="120" placeholder="Optional"></label>
          <div class="mx-date"><label>Start · local time<input name="start" type="datetime-local" required></label>
            <label>Minutes<input name="minutes" type="number" min="1" max="240" required value="30"></label></div>
          <div class="mx-line"><button type="submit">Book show</button><button type="button" data-now>Start in 10s</button></div>
          <output role="status"></output>
        </form>
      </details>
      <div data-list></div>
      <details open><summary>Simulated audience</summary>
        <div class="mx-line mx-wrap"><button data-react="cheer">Cheer</button><button data-react="clap">Clap</button>
          <button data-react="laugh">Laugh</button><button data-react="boo">Boo</button><button data-react="ovation">Ovation</button></div>
        <div class="mx-line mx-wrap"><button data-arrive>Walk in</button><button data-leave>Walk out</button><button data-lite aria-pressed="false">Low detail</button></div>
        <div class="mx-line mx-wrap"><button data-stress>Tomato test</button><span data-result></span></div>
      </details>`;
    panel.appendChild(dialog);
    const q=s=>dialog.querySelector(s),form=q("form"),fields=form.elements,launch=panel.querySelector("[data-desk]");
    const end=q("[data-end]"),interval=q("[data-break]"),test=q("[data-stress]"),nowButton=q("[data-now]");
    const hide=()=>{if(dialog.open){dialog.close();onOpen(false);launch.focus({preventScroll:true});}};
    let last=-1,previous=null,priorPhase="",seats=0,closed=false,dirty=true;
    const list=now=>{
      const target=q("[data-list]");target.replaceChildren();
      for(const s of plan.shows){
        if(s.start<=now)continue;
        const row=document.createElement("div"),label=document.createElement("span"),button=document.createElement("button");
        row.className="mx-line";label.textContent=stamp(s.start)+" · "+s.title+" · "+(s.end-s.start)/minute+" min";
        label.title=s.description;button.textContent="Cancel";
        button.onclick=()=>{plan.cancel(s);refresh();};
        row.append(label,button);target.appendChild(row);
      }
    };
    const refresh=()=>{
      last=-1;dirty=true;update(seats);
    };
    const update=count=>{
      const now=Date.now(),second=Math.floor(now/1000);
      if(second===last&&count===seats)return;
      seats=count;last=second;
      plan.prune(now);
      const s=plan.shows[0],live=s&&s.start<=now;
      if(live&&s.interval&&now>=s.resume){s.interval=false;pause(false);}
      const state=phase(s,now);
      const ended=previous&&previous!==s&&previous.end<=now;
      if(ended){finish();closed=true;}
      if(live)closed=false;
      if(dirty||s!==previous||state!==priorPhase){
        dirty=false;
        if(state==="Doors open"&&(s!==previous||priorPhase!==state))pause(true);
        if(live&&state==="Showtime"&&(ended||s===previous&&(priorPhase==="Doors open"||priorPhase==="Up next")))pause(false);
        previous=s;priorPhase=state;list(now);
        q("h2").textContent=s?s.title:closed?"Show closed":"Maxis Club";
        q("[data-description]").textContent=s?s.description:"Book a time or try the controls with a local film.";
        interval.hidden=end.hidden=!live;
        q("[data-timing]").hidden=!live||s.interval;
        interval.textContent=s?.interval?"Resume show":"Intermission";
      }
      const timer=s?countdown(s,now):"";
      q("[data-phase]").textContent=closed&&!s?"Box office":state;
      q("[data-when]").textContent=s?stamp(s.start)+" · "+timer:"";
      q("[data-count]").textContent=count+" / "+capacity+" seats";
      launch.textContent=s&&(live||state==="Doors open")?state+" · "+timer.split(" ").pop():"Host desk";
      const busy=stress.running;
      test.disabled=!busy&&(!policy.tomatoes||!stress.available||crowd.busy);
      q("[data-arrive]").disabled=q("[data-leave]").disabled=busy||crowd.busy;
      test.textContent=busy?"Stop test":"Tomato test";
      q("[data-result]").textContent=stress.report||"3 throws per seat per second";
    };
    launch.onclick=()=>{
      if(!fields.start.value||new Date(fields.start.value).getTime()<=Date.now())fields.start.value=local(Date.now()+5*minute);
      refresh();onOpen(true);dialog.showModal();dialog.scrollTop=0;
    };
    q("[data-done]").onclick=hide;
    dialog.oncancel=e=>{e.preventDefault();hide();};
    const book=instant=>{
      if(instant)fields.start.disabled=true;
      const valid=form.reportValidity();fields.start.disabled=false;
      if(!valid)return;
      const now=Date.now(),start=instant?now+10000:new Date(fields.start.value).getTime();
      const error=plan.book(fields.film.value,fields.note.value,start,+fields.minutes.value,now);
      q("output").textContent=error;
      if(error)return;
      fields.film.value=fields.note.value="";
      fields.start.value=local(Math.ceil(start/minute)*minute+Number(fields.minutes.value)*minute);
      form.closest("details").open=false;closed=false;refresh();dialog.scrollTop=0;
    };
    form.onsubmit=e=>{e.preventDefault();book(false);};
    nowButton.onclick=()=>book(true);
    interval.onclick=()=>{
      const s=plan.shows[0];s.interval=!s.interval;
      if(s.interval)s.resume=Math.min(s.end,Date.now()+Number(q("[data-length]").value)*1000);
      pause(s.interval);refresh();
    };
    end.onclick=()=>{plan.cancel(plan.shows[0]);closed=true;finish();refresh();};
    const quiet=q("[data-quiet]"),allow=q("[data-allow]");
    quiet.onclick=()=>{
      policy.muted=!policy.muted;quiet.textContent=policy.muted?"Unmute crowd":"Mute crowd";
      quiet.setAttribute("aria-pressed",String(policy.muted));
    };
    allow.onclick=()=>{
      policy.tomatoes=!policy.tomatoes;allow.textContent=policy.tomatoes?"Disable tomatoes":"Enable tomatoes";
      allow.setAttribute("aria-pressed",String(!policy.tomatoes));
      if(!policy.tomatoes)stress.stop();
      refresh();
    };
    for(const button of dialog.querySelectorAll("[data-react]"))button.onclick=()=>{hide();react(button.dataset.react);};
    q("[data-lite]").onclick=e=>{
      policy.lite=!policy.lite;e.currentTarget.setAttribute("aria-pressed",String(policy.lite));
    };
    q("[data-arrive]").onclick=()=>{crowd.moving(1);hide();};
    q("[data-leave]").onclick=()=>{crowd.moving(-1);hide();};
    test.onclick=()=>{if(stress.running)stress.stop();else {stress.start();hide();}refresh();};
    return {update,hide,get open(){return dialog.open;}};
  };
  window.BL.maxisEvents={schedule,phase,create,desk};
})();
