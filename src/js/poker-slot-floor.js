// Shared B2 seating and pull clock. A newly arrived spectator can find
// every walker and the host can count starts without trusting a page.
(()=>{
  "use strict";
  const scope=typeof window==="undefined"?globalThis:window,BL=scope.BL=scope.BL||{};
  const host="slots:aquarium:v1",interval=BL.pokerService.period/2,beatMs=2500,seatZ=2.09;
  // Bank centres follow shallow arcs about the atrium axis at x=-6.
  // Each wall bows toward the aisle, with both cabinets in each pair fanning out.
  // Keep the bank order tied to the existing cabinet ids and jackpots.
  // The two cross aisles under the B1 doors run through the gaps at
  // z = ±12. Let the end pairs span those aisles and clear the cut glass.
  const sideBank=(side,row)=>({x:-6+side*(24+.25*row*row),z:12*row,
    yaw:side*(-Math.PI/2+.02*row),spread:row?3.2:2.8});
  const northBank=col=>({x:-6+13.4*col,z:-30-1.5*col*col,yaw:.22*col,spread:2.15});
  const banks=[northBank(-1),northBank(1),sideBank(1,-1),sideBank(1,1),
    sideBank(-1,1),sideBank(-1,-1),sideBank(1,0),sideBank(-1,0),northBank(0)];
  const seats=Array.from({length:18},(_,i)=>{
    const bank=banks[i>>1],side=i%2?1:-1,shift=side*bank.spread;
    const x=bank.x+shift*Math.cos(bank.yaw),z=bank.z-shift*Math.sin(bank.yaw);
    const yaw=bank.yaw+side*.16,sn=Math.sin(yaw),cs=Math.cos(yaw);
    const at=(u,v)=>({x:x+cs*u+sn*v,z:z-sn*u+cs*v});
    const chair=at(0,seatZ),out=at(-side*1.04,seatZ),back=at(-side*1.04,4.8);
    const aisle=cs>.9?{x:back.x,z:-22}:{x:sn>0?-23.4:11.4,z:back.z};
    return {x,z,yaw,sn,cs,chair,out,back,aisle};
  });
  // Shuffle the nine pairs once for everyone watching. In each pass,
  // a bank stays within its group of three departure times. It can
  // move at most two places earlier, leaving at least seven turns
  // between visits even at the wrap. Six guests need six turns.
  const count=6,cycle=count*banks.length,choices=[];
  let seed=0x82743a55;
  const random=n=>{
    seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
    return (seed>>>0)%n;
  };
  const order=banks.map((_,i)=>i);
  for(let i=order.length-1;i>0;i--){
    const j=random(i+1),tmp=order[i];
    order[i]=order[j];order[j]=tmp;
  }
  // After three stops each guest has visited one pair from each
  // group. Rotate the order within each group for the next three.
  const offsets=Array.from({length:6},()=>random(3));
  for(let i=0;i<cycle;i++){
    const group=Math.floor(i/3),shift=offsets[group%6]+Math.floor(i/18);
    const bank=order[3*(group%3)+(i+shift)%3];
    choices.push(2*bank+((Math.floor(i/9)+bank)&1));
  }
  const moves=choices.map((to,i)=>{
    const from=choices[(i+cycle-count)%cycle],a=seats[from],b=seats[to];
    const path=[a.chair,a.out,a.back,a.aisle,b.aisle,b.back,b.out,b.chair];
    let distance=0;
    for(let j=1;j<path.length;j++)distance+=Math.hypot(path[j].x-path[j-1].x,path[j].z-path[j-1].z);
    // Keep the longest crossing under 90 seconds at a slow stroll.
    const speed=Math.max(distance/86,[.71,.84,.77,.74,.69,.82][i%count]);
    return {from,to,path,seconds:3+distance/speed};
  });
  const moveOf=(turn,guest)=>turn-((turn-guest)%count+count)%count;
  const move=turn=>moves[(turn%cycle+cycle)%cycle];
  const pull=beat=>{
    const at=beat*beatMs,turn=moveOf(Math.floor(at/interval),beat%count);
    const age=at-turn*interval,walk=move(turn);
    return age<walk.seconds*1000 || age>interval*count-beatMs*count?-1:walk.to;
  };
  const downstairs=y=>y>=-29 && y< -15;
  BL.pokerSlotFloor=Object.freeze({host,seatZ,seats,count,cycle,interval,beatMs,move,moveOf,pull,downstairs});
})();
