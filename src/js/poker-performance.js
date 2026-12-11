// The two performed movements, four parts each, in seating order. The offline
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
  function sample(part, chair, time, pose) {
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
    pose.index=Math.max(0,lo-1);
    pose.energy=mix(note[5],next ? next[5] : note[5],change)*.01*(1-lift);
    const pluck=note[4]&2;
    pose.pizz=pluck ? (next && !(next[4]&2) ? ease(gap/18) : 1) :
      next && next[4]&2 ? 1-ease(gap/18) : 0;
    pose.release=pluck ? Math.sin(Math.PI*ease(age/Math.min(17,duration))) : 0;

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
