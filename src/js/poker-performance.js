// The four performed movements, four parts each, in seating order. The offline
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
  const size=[.91,.91,.87,.84];
  const pad=[.798,.798,.798,.745], stride=[.086,.086,.086,.069];
  const first=chair=>.634+(pad[chair]-.634)*size[chair];
  const step=chair=>stride[chair]*size[chair];
  const board={nut,bridge,spacing,size,pad,stride,first,step};
  // Each octave halves the vibrating length. Cache the stops once.
  const stops=Array.from({length:37},(_,n)=>bridge+(nut-bridge)*2**(-n/12));
  const treble=[0,1,1,2,2,3,3,4], bass=[0,1,2,3,4,4,4,4];

  // The original alignment followed sustained pitch. Mean positive
  // spectral flux at non-slurred attacks peaks this many seconds earlier
  // in the four recordings. Compensate only when reading the stage clock.
  const attackLead=[.05,.02,.04,.04];

  // First-violin phrases, in concert order. Peaks in the smoothed
  // recording level with a preceding rise and an active first part.
  // Keep the gesture continuous across changing notes and short breaths.
  const peaks = [
    [920,2915,5680,7675,8675,14285,15320,19045,20770,22540,25140,29455],
    [9965,12620,19705,24385,41635,42855,44810,49690,51605],
    [1525,4035,5460,9365,11050,13285,14850,18710,21290,22495,23990],
    [1835,3525,7660,10585,12390,14420,17090,18130,20100,21335,22370,24760,29100,31030,33440]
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
    [937,7660,14420,20524,30157,33440]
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
    out.center=(index+last)*.5;
    out.reach=spread ? gap/spread-stride : 0;
    out.half=spread*.5;
    out.pair=pair;
  }
  const stretch=(h,f)=>Math.max(-h.half,Math.min(h.half,f-h.center))*h.reach;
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
    const lift=ease(rest/24);
    // Round the reversal, preserving continuous travel through a slur.
    const ramp=Math.min(.26,5.5/duration);
    const start=note[4]&1 ? 0 : ramp, end=next && next[4]&1 ? 0 : ramp;
    const travel=u<start ? .5*u*u/start : u>1-end ?
      1-(start+end)*.5-.5*(1-u)*(1-u)/end : u-start*.5;
    const stroke=travel/(1-(start+end)*.5);
    const silence=before ? note[0] : next ? next[0]-note[1] : 0;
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
    // Meet at the centre during the silence between recordings.
    if (before) pose.bow*=1-ease(before/36);
    else if (!next) pose.bow*=1-ease((t-note[1]-18)/56);
    pose.lift=lift;
    pose.lower=silence>=450 ? ease((room-20)/76) : 0;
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
    pose.pizz=pluck ? (next && !(next[4]&2) ? ease(gap/18) : 1) :
      next && next[4]&2 ? 1-ease(gap/18) : 0;
    // Load the fingertip before the attack, pull across, then curl clear
    // and return. Even on repeated notes the string is free between attacks.
    pose.pull=pluck ? ease(age/4)*(1-ease((age-4)/7)) : 0;
    pose.recoil=pluck ? ease((age-3)/7)*ease((26-age)/15)*ease(gap/9) : 0;
    pose.release=pluck ? ease((age-3)/6)*ease(gap/10) : 0;

    hand(note,chair,pose.a);
    hand(next || note,chair,pose.b);
    pose.string=mix(mix(pose.a.string,pose.b.string,change),1.5,lift);
    const vibrato=ease((duration-30)/40)*ease(age/18)*ease(left/14);
    pose.vibrato=pose.a.mask && !pluck && vibrato ?
      vibrato*Math.sin(time*(33+chair)+chair)*(.7+.3*pose.energy+.3*pose.swell) : 0;
    pose.shift=mix(pose.a.shift,pose.b.shift,change)*(1-lift)+.003*pose.vibrato;
    for (let f=0;f<4;f++) {
      const bit=2<<f;
      const press=mix(pose.a.mask&bit ? 1 : 0,pose.b.mask&bit ? 1 : 0,change);
      pose.press[f]=press*(1-ease(rest/11));
      pose.along[f]=mix(stretch(pose.a,f+1),stretch(pose.b,f+1),change);
      pose.across[f]=mix(side(pose.a,f+1),side(pose.b,f+1),change)*spacing;
    }
  }
  BL.pokerPerformance={settle,sample,board,attackLead,cue,phrase};
})();
