// The four performed movements, four parts each, in seating order. The offline
// alignment uses centiseconds within the movement, including its opening silence.
// Each row is [on, off, top MIDI note, lower note or 0, articulation, intensity,
// bow start, bow end]. Bit 0 continues a slur, bit 1 marks pizzicato.
(() => {
  "use strict";
  const BL = window.BL;
  const ease = x => {
    x = Math.max(0, Math.min(1, x));
    return x*x*(3-2*x);
  };
  const mix = (a,b,t) => a+(b-a)*t;
  const violin = [0,1,1,2,2,3,3,4], cello = [0,1,1,2,3,4,4,4];
  const tuning = [55,55,48,36]; // G3, G3, C3, C2, then successive fifths.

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

  function hand(note, chair, out) {
    const pitch = note[2]-tuning[chair];
    let string = Math.min(3, Math.floor(pitch/7));
    // Use a stopped fourth finger for a sustained fifth where possible.
    if (string && pitch===string*7 && !note[3] && note[1]-note[0]>65) string--;
    const interval = pitch-7*string;
    // Keep a high run in one position for several notes before shifting.
    const shift = interval<=7 ? 0 : Math.floor((interval-3)/5)*5;
    const fingers = chair===3 ? cello : violin;
    const finger = fingers[interval-shift];
    let mask = finger ? 1<<finger : 0;
    if (note[3]) {
      const low = note[3]-tuning[chair];
      const second = fingers[Math.min(7,Math.max(0,low-7*Math.max(0,string-1)-shift))];
      if (second) mask |= 1<<second;
    }
    out.mask = mask;
    out.string = string-(note[3] ? .5 : 0);
    out.shift = 1-Math.pow(2,-shift/12);
  }

  // Absolute lookup also handles a clock correction, a hidden deck becoming
  // visible and the first frame of a late join. No animation history to replay.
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
    const slurIn=note[4]&1, slurOut=next && next[4]&1;
    // Round off the reversal at the frog and tip. Notes under one slur
    // keep moving through the change of pitch.
    const stroke=u+u*(1-u)*((slurIn?0:u-1)+(slurOut?0:u));
    const travel=mix(note[6],note[7],stroke);
    pose.bow=mix(travel,0,lift);
    pose.lift=lift;
    // A short break only clears the strings. Leave time either side of a
    // longer silence for the whole arm to settle and prepare the next entry.
    const silence=before ? note[0] : next ? next[0]-note[1] : 0;
    const room=before ? Math.min(t,before) : rest;
    pose.lower=silence>=450 ? ease((room-20)/76) : 0;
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
    pose.shift=mix(pose.a.shift,pose.b.shift,change)*.39*(1-lift) +
      (pose.a.mask && !pluck ? .006*vibrato*Math.sin(time*(33+chair)+chair) : 0);
    for (let f=0;f<4;f++) {
      const bit=2<<f;
      const press=mix(pose.a.mask&bit ? 1 : 0,pose.b.mask&bit ? 1 : 0,change);
      pose.press[f]=press*(1-ease(rest/11));
    }
  }
  BL.pokerPerformance={sample};
})();
