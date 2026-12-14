// The performed movements, four parts each, in seating order. The offline
// alignment uses centiseconds within the movement, including its opening silence.
// Each row is [on, off, top MIDI note, lower note or 0, articulation, intensity,
// bow start, bow end, optional tremolo stroke count]. Bit 0 continues a slur, bit 1 marks pizzicato.
(() => {
  "use strict";
  const BL = window.BL;
  const ease = x => {
    x = Math.max(0, Math.min(1, x));
    return x*x*(3-2*x);
  };
  const mix = (a,b,t) => a+(b-a)*t;
  // Positions in the instrument mesh, before scaling for each player.
  const nut=.838, bridge=-.116, spacing=.018;
  const tuning=[55,55,48,36]; // G3, G3, C3, C2, then successive fifths.
  const size=[.91,.91,.87,.84],scale=[.741,.741,.806,1.178];
  const widths=[.98,1.02,1,.89],tipRadius=.027*1.13;
  const pad=[.798,.798,.798,.745], stride=[.086,.086,.086,.069];
  const first=chair=>.634+(pad[chair]-.634)*size[chair];
  const step=chair=>stride[chair]*size[chair];
  const stringHeight=y=>.17+.001*(y+.278)/1.119;
  const board={nut,bridge,spacing,size,scale,widths,tipRadius,pad,stride,first,step,stringHeight};
  // Each octave halves the vibrating length. Cache the stops once.
  const stops=Array.from({length:37},(_,n)=>bridge+(nut-bridge)*2**(-n/12));
  const treble=[0,1,1,2,2,3,3,4], bass=[0,1,2,3,4,4,4,4];

  // The original alignment followed sustained pitch. Mean positive
  // spectral flux at non-slurred attacks peaks this many seconds earlier
  // in each recording. Compensate only when reading the stage clock.
  const attackLead=[.05,.02,.04,.04,.02,.02];

  // First-violin phrases, in concert order. Peaks in the smoothed
  // recording level with a preceding rise and an active first part.
  // Keep the gesture continuous across changing notes and short breaths.
  const peaks = [
    [920,2915,5680,7675,8675,14285,15320,19045,20770,22540,25140,29455],
    [9965,12620,19705,24385,41635,42855,44810,49690,51605],
    [1525,4035,5460,9365,11050,13285,14850,18710,21290,22495,23990],
    [1835,3525,7660,10585,12390,14420,17090,18130,20100,21335,22370,24760,29100,31030,33440],
    [3305,5445,6605,7780,12315,14440,15615,16800,18590,22125,23150,24590,27505,29835,32590,34250],
    [2660,4265,5615,6670,10020,11805,20770,23090,24220,28945,31140,33655,38180]
  ];
  function phrase(movement,t) {
    const times=peaks[movement];
    for (let i=0;i<times.length;i++) {
      const dt=t-times[i];
      if (dt< -162) break;
      if (dt<116) return ease((dt+162)/145)*ease((116-dt)/106);
    }
    return 0;
  }

  // First violin signals the next entrance. The other desks answer just
  // after the upbeat. Times are in the same centiseconds as the parts.
  const entries=[
    [1019,3649,8420,18847,25140,29455],
    [7977,16690,24042,32559,47601,48857,49527,51998,52978],
    [163,4035,9365,14850,21290,23990],
    [937,7660,14420,20524,30157,33440],
    [178,1139,6605,9052,10149,15615,18307,23150,28207,30992,34250],
    [6828,9181,9776,11598,17646,22895,24369,33107,36599,39684,40610,41683,41884]
  ];
  function cue(movement,t) {
    const times=entries[movement];
    for(let i=0;i<times.length;i++){
      const dt=t-times[i];
      if(dt< -135)break;
      if(dt<50)return ease((dt+135)/63)*ease((50-dt)/63);
    }
    return 0;
  }

  function hand(note,chair,out) {
    const pitch=note[2]-tuning[chair], pair=!!note[3];
    const low=pair ? note[3]-tuning[chair] : 0;
    // Both notes must lie on the chosen adjacent strings. For a sustained
    // single open fifth, stop the lower string to allow a little vibrato.
    let string=Math.min(3,Math.floor(pitch/7));
    if (pair) string=Math.min(string,1+Math.floor(low/7));
    else if (string && pitch===string*7 && note[1]-note[0]>65) string--;
    const a=pitch-7*string, b=pair ? low-7*(string-1) : 0;
    const near=a && b ? Math.min(a,b) : a || b, far=Math.max(a,b);
    const gap=stops[near]-stops[far], stride=step(chair);
    const spread=far===near ? 0 : Math.max(1,Math.min(3,Math.round(gap/stride)));
    const fingers=chair===3 ? bass : treble;
    const index=Math.min(4-spread,fingers[Math.min(7,near)]);
    const last=index+spread;
    // A perfect fifth shares one finger across two strings. Other pairs
    // spread the two contacts about the centre of the hand.
    out.string=string-(pair?.5:0);
    out.upper=a ? (a===near ? index : last) : 0;
    out.lower=b ? (b===near ? index : last) : 0;
    out.mask=(a ? 1<<out.upper : 0) | (b ? 1<<out.lower : 0);
    out.shift=near ? first(chair)-(index-1)*stride-stops[near]+(gap-spread*stride)*.5 : 0;
    // Small changes of stop fit within one hand position. Take up that
    // distance with the finger, leaving the wrist quiet in scalar passages.
    out.extension=Math.max(-.042,Math.min(.042,out.shift));
    out.shift-=out.extension;
    out.center=(index+last)*.5;
    out.reach=spread ? gap/spread-stride : 0;
    out.half=spread*.5;
    out.pair=pair;
  }
  // Cache the hand positions per player so a seek lands on the same grip.
  const restThreshold=450;
  const handParts=tuning.map(()=>new WeakMap());
  function fingerings(part,chair){
    const cache=handParts[chair];
    if(cache.has(part))return cache.get(part);
    // One fingering for a run of the same pitch, including any shared
    // lower stops. A longer repeat need not switch an open string to a
    // stopped fifth. Bow attacks still use their individual score rows.
    const hands=[];
    let lastStop=null;
    for(let i=0;i<part.length;i++){
      const note=part[i],prev=part[i-1];
      if(!prev || note[0]-prev[1]>=restThreshold)lastStop=null;
      else if(note[2]===prev[2] && note[3]===prev[3]){
        hands.push(hands[i-1]);
        continue;
      }
      const h={};
      hand(note,chair,h);
      if(h.mask)lastStop=h;
      else if(lastStop){
        // The bow crosses to the open string. Leave the loose fingers
        // where they were until the next stop needs them.
        h.shift=lastStop.shift;
        h.hover=lastStop.string;
      }
      hands.push(h);
    }
    // A lower finger can stay on a string sounding a higher note. Carry
    // the previous stop through a step up, or prepare the next one on a
    // descent, only while both notes fit the same hand position.
    const support=(h,near)=>{
      if(!near || near.pair || !near.upper || near.upper>=h.upper ||
        near.string!==h.string || Math.abs(h.shift-near.shift)>.055)return;
      const stop=near.shift+near.extension;
      const finger=near.upper-1,offset=stop-h.shift;
      // Release a support finger if the stops are closer than the two
      // rounded fingertips can sit side by side on this instrument.
      const separation=(h.upper-near.upper)*step(chair)+h.extension-offset;
      if(separation*scale[chair]<tipRadius*(widths[h.upper-1]+widths[finger]))return;
      if(!h.guides)h.guides=[];
      h.guides[finger]=offset;
      h.mask|=2<<finger;
    };
    for(let i=0;i<hands.length;i++){
      const h=hands[i];
      if(h.pair || !h.upper)continue;
      if(i+1<hands.length && part[i+1][0]-part[i][1]<=7 && part[i+1][2]<part[i][2])
        support(h,hands[i+1]);
      if(i && part[i][0]-part[i-1][1]<=7 && part[i-1][2]<part[i][2])
        support(h,hands[i-1]);
    }
    cache.set(part,hands);
    return hands;
  }
  // Only a stopped finger needs the pitch correction within a position.
  const stretch=(h,f)=>h.mask & (1<<f) ?
    h.guides?.[f-1] ?? (h.extension+Math.max(-h.half,Math.min(h.half,f-h.center))*h.reach) : 0;
  const side=(h,f)=>h.pair ? ((h.upper===f?1:0)-(h.lower===f?1:0))*.5 : 0;

  // Absolute lookup also handles a clock correction, a hidden deck becoming
  // visible and the first frame of a late join. No animation history to replay.
  // A fixed share, 0 to 1, for one player's way through one movement's ending.
  const settle=(movement,chair,k)=>{
    let h=(movement*131+chair*37+k*11+7)>>>0;
    h=Math.imul(h^h>>>15,2246822519)>>>0;h=Math.imul(h^h>>>13,3266489917)>>>0;
    return ((h^h>>>16)>>>0)/4294967296;
  };
  function sample(part, chair, time, pose, movement) {
    const t = time*100;
    let lo=0, hi=part.length;
    while (lo<hi) {
      const mid=(lo+hi)>>1;
      if (part[mid][0]<=t) lo=mid+1;
      else hi=mid;
    }
    const note=part[Math.max(0,lo-1)], next=part[lo];
    const duration=note[1]-note[0], age=t-note[0], left=note[1]-t;
    const u=Math.max(0,Math.min(1,age/duration));
    const gap=next ? next[0]-t : Infinity;
    const change=1-ease(gap/Math.min(10,duration*.58));
    const before=lo===0 ? note[0]-t : 0;
    const rest=before || Math.max(0,Math.min(-left,gap));
    const silence=before ? note[0] : next ? next[0]-note[1] : 0;
    // A gap short enough to keep playing holds the bow where the stroke ended, the hair just off the string,
    // then lifts it in a small arc that sets down on the next string as the attack arrives. Only longer rests
    // carry the bow up clear of the strings.
    const close=!before && next && silence<restThreshold && left<0;
    const prep=close ? Math.max(0,Math.min(1,1-gap/Math.min(36,silence*.6))) : 0;
    const space=ease((silence-20)/100);
    const lift=close ? (.05+.03*space)*ease(-left/8)*(1-prep)+(.12+.2*space)*Math.sin(Math.PI*prep) : ease(rest/24);
    // Round the reversal, preserving continuous travel through a slur.
    const ramp=Math.min(.26,5.5/duration);
    const start=note[4]&1 ? 0 : ramp, end=next && next[4]&1 ? 0 : ramp;
    const travel=u<start ? .5*u*u/start : u>1-end ?
      1-(start+end)*.5-.5*(1-u)*(1-u)/end : u-start*.5;
    const stroke=travel/(1-(start+end)*.5);
    const room=before ? Math.min(t,before) : rest;
    // Brief rests lift the hair in place. Returning to centre in every
    // gap used to add a visible reverse stroke without a sounding note.
    // Each notated subdivision reverses the bow. The baked endpoints
    // coincide with the neighbouring strokes, also after a seek.
    pose.bow=note[8] ? note[6]*Math.cos(Math.PI*note[8]*u) : mix(note[6],note[7],stroke);
    // Flex follows the stroke velocity, including every tremolo reversal.
    const speed=note[8] ? -Math.sign(note[6])*Math.sin(Math.PI*note[8]*u) :
      Math.sign(note[7]-note[6])*(start && u<start ? ease(u/start) : end && u>1-end ? ease((1-u)/end) : 1);
    pose.flex=before || left<0 ? 0 : speed;
    // Through the arc the fingers cock against the coming stroke and straighten as the hair meets the string.
    if(prep)pose.flex=-.6*Math.sin(Math.PI*prep)*(next[8] ? -Math.sign(next[6]) : Math.sign(next[7]-next[6]));
    // Meet at the centre during the silence between recordings.
    if (before) pose.bow*=1-ease(before/36);
    else if (!next) pose.bow*=1-ease((t-note[1]-18)/56);
    pose.lift=lift;
    pose.lower=silence>=restThreshold ? ease((room-20)/76) : 0;
    // Pick the same hold on both sides of a rest, even after a late join.
    pose.waist=chair<2 && silence>=1000;
    // Hold the last chord, lower together and leave time to prepare the
    // next attack. A short recording tail only permits a partial release.
    // Each player lets go on a beat of their own, the same on every page and every pass, and comes back up in their own
    // time through the pause to be ready together for the next attack.
    pose.finish=0;
    if(!next && left<0 && movement!==undefined){
      const remaining=BL.pokerMusicStream.movementDuration(movement)-time+attackLead[movement];
      const wait=18+44*settle(movement,chair,1),span=72+58*settle(movement,chair,2),ready=1.25+.7*settle(movement,chair,3);
      pose.finish=ease((-left-wait)/span);
      pose.lift=ease((-left-wait*.7)/(23+span*.2));
      pose.lower=pose.finish*ease(remaining/ready);
    }
    const held=ease((duration-48)/74)*ease(age/32)*ease(left/28);
    pose.swell=held*Math.sin(Math.PI*u);
    // Lean into a long line with eyes closed for part of the swell.
    // Ease back open before the next entry, even on a very long sustain.
    const expressive=duration>140 && ((lo+chair)%3===0 || note[5]>=78);
    const center=Math.min(duration*.53,142);
    pose.close=expressive ? held*ease((74-Math.abs(age-center))/28) : 0;
    pose.phrase=chair===0 && peaks[movement] ? phrase(movement,t) : 0;
    pose.close=Math.max(pose.close,ease(pose.phrase*2.55));
    pose.index=Math.max(0,lo-1);
    pose.energy=mix(note[5],next ? next[5] : note[5],change)*.01*(1-lift);
    const pluck=!before && note[4]&2;
    // Beethoven ends pizzicato. Return to the bowed grip as the arm lowers.
    pose.pizz=pluck ? (!next ? 1-pose.finish : next[4]&2 ? 1 : ease(gap/18)) :
      next && next[4]&2 ? 1-ease(gap/18) : 0;
    // Load the fingertip before the attack, pull across, then curl clear
    // and return. Even on repeated notes the string is free between attacks.
    pose.pull=pluck ? ease(age/4)*(1-ease((age-4)/7)) : 0;
    pose.recoil=pluck ? ease((age-3)/7)*ease((26-age)/15)*ease(gap/9) : 0;
    pose.release=pluck ? ease((age-3)/6)*ease(gap/10) : 0;

    const hands=fingerings(part,chair);
    pose.a=hands[pose.index];
    pose.b=next ? hands[lo] : pose.a;
    // A rest short enough to keep the bow up also keeps the fingering.
    // On a long rest change targets while the hand is fully relaxed,
    // so it never returns to the old note before preparing the new one.
    const parked=silence>=restThreshold;
    if(parked && gap<silence*.5)pose.a=pose.b;
    // Start the wrist toward its next position while the sounding pad
    // stays on its string. Loose fingers travel with the hand. Each pad
    // lands against the score clock, including on the first frame of a seek.
    const a=pose.a,b=pose.b,available=next && next!==note ? next[0]-note[0] : duration;
    const travelTime=Math.min(11+Math.min(9,Math.abs(b.shift-a.shift)*40),available*.72);
    const prepare=1-ease(gap/travelTime);
    const cross=Math.max(1-ease(gap/Math.min(11,available*.62)),ease(prep*1.25));
    const centerBow=ease((rest-12)/31),relax=parked || !next ? centerBow : 0;
    const centerString=close ? 0 : centerBow;
    const release=1-ease(gap/Math.min(8,available*.49));
    const land=1-ease(gap/Math.min(9,available*.52));
    const contact=before || parked || !next ? 1-ease(rest/16) : 1;
    pose.string=mix(mix(a.string,b.string,cross),1.5,centerString);
    const vibrato=ease((duration-30)/40)*ease(age/18)*ease(left/14);
    pose.vibrato=a.mask && !pluck && vibrato ?
      vibrato*Math.sin(time*(33+chair)+chair)*(.7+.3*pose.energy+.3*pose.swell) : 0;
    const wrist=mix(a.shift,b.shift,prepare)*(1-relax);
    pose.shift=wrist+.003*pose.vibrato;
    for (let f=0;f<4;f++) {
      const bit=2<<f,from=!!(a.mask&bit),to=!!(b.mask&bit);
      const y0=a.shift+stretch(a,f+1),y1=b.shift+stretch(b,f+1);
      const x0=(a.hover ?? a.string)+side(a,f+1),x1=(b.hover ?? b.string)+side(b,f+1);
      // A finger already holding a common tone stays down. When the same
      // pad must change stops, unweight it in a low arc over the string.
      const distance=Math.hypot(y1-y0,(x1-x0)*spacing);
      // Rolling onto or off a fifth moves the centre of the fingertip
      // half a string spacing without releasing the common note.
      const transfer=from && to && (Math.abs(y1-y0)>.0001 || Math.abs(x1-x0)>.5);
      const moving=from ? 1-ease(gap/Math.min(7+Math.min(6,distance*22),available*.55)) : prepare;
      let pressure=from ? (to ? 1 : 1-release) : to ? land : 0;
      if(transfer)pressure-=Math.min(.78,distance*10)*4*moving*(1-moving);
      pose.press[f]=pressure*contact;
      // Cancel the wrist and bow crossing at a planted fingertip. During
      // rests the whole hand can relax back toward the middle of the neck.
      pose.along[f]=mix(y0,y1,moving)*(1-relax)-wrist;
      pose.across[f]=(mix(mix(x0,x1,moving),1.5,relax)-pose.string)*spacing;
    }
  }
  // Both house ensembles blink in seating order, on the music clock in
  // seconds. A held expression can outlast the blink without reopening.
  function eyeClosure(t,chair,held,calm) {
    if(calm)return 0;
    const blink=Math.max(0,1-Math.abs((t+chair*1.37)%(4.6+chair*.33)-2.25)/.107);
    return Math.max(blink,held);
  }
  BL.pokerPerformance={settle,sample,board,attackLead,cue,phrase,eyeClosure};
})();
