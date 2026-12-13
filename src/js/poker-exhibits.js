// The night ledger. The dial, its display case and the ticket all use the same
// discrete settings. Nothing here changes the live chain or a visitor's balance.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,R=BL.pokerRailway,pi=Math.PI;
  const {mesh,box,beam,ring,drum,add,panel,board,gold,copper,iron,cream,glass,red,wood}=R;
  const ink="#10161e",walnut="#412127",brass="#c99049",porcelain="#f5e7c8",jade="#18796b",amber="#ffae47";
  // The centre detent is the starting position unless it solves the exhibit.
  const cases=[null,
    ["The balance","Borrow exactly enough to fund 14 coins of spending with 10 in the vault.","Borrow",["2 coins","4 coins","6 coins"],["2 SHORT","FUNDED","2 LEFT"],1,"Borrowing covers the gap, but the treasury now owes four coins."],
    ["The escapement","Refinance 100 coins at 6% for one year. Set aside only the interest.","Reserve",["2 coins","4 coins","6 coins"],["SHORT 4","SHORT 2","PAID"],2,"The next turn costs six coins. The principal still rolls over."],
    ["The pension office","Three pensions pay 4 coins each. Workers contribute 7. Cover only the shortfall.","Top up",["5 coins","7 coins","9 coins"],["12 PAID","2 LEFT","4 LEFT"],0,"The three envelopes are full. Five coins came from outside the fund."],
    ["The night ward","Each nurse can tend three beds. Staff all eight beds with the smallest team.","Staff",["2 nurses","3 nurses","4 nurses"],["6 BEDS","9 BEDS","12 BEDS"],1,"Nine places cover eight patients, with room for one emergency."],
    ["The dry dock","Two rescue boats need four plates each. Three are in stock. How many should the yard order?","Order",["3 plates","4 plates","5 plates"],["6 TOTAL","7 TOTAL","8 TOTAL"],2,"Both ships can sail. The order was committed before the next budget vote."],
    ["The press","A bank has 6 units in reserve. The central bank buys a bond from it for 4 more. What is the new balance?","Reserves",["4 units","6 units","10 units"],["4 UNITS","6 UNITS","10 UNITS"],2,"The bank now holds 10 units. Bitcoin miners cannot add to their subsidy this way."],
    ["The auction","The bond pays 100 at maturity. Find the bid yielding the greatest return if it pays in full.","Bid",["80 coins","90 coins","95 coins"],["25%","11.1%","5.3%"],0,"A gain of 20 on 80 is 25%. Lower prices imply higher yields."],
    ["The till","The first 10 coins are exempt. Collect 20% on the rest of a 30 coin wage.","Collect",["2 coins","4 coins","6 coins"],["2 TAKEN","4 TAKEN","6 TAKEN"],1,"The taxable wage is 20. The worker keeps 26."],
    ["The division bell","Nine members vote. Three support the bill. Win a majority with the fewest additional votes.","Persuade",["1 member","2 members","3 members"],["4 TO 5","5 TO 4","6 TO 3"],1,"Five votes carry the motion. The new promises go into the next ledger."],
    ["The supper service","Your purse holds 6 tokens. Supper rose from 2 to 3 tokens per plate. Serve as many guests as you can afford.","Serve",["1 plate","2 plates","3 plates"],["3 LEFT","PAID","3 SHORT"],1,"First class fed three. At the new price the same purse feeds two."],
    ["The observatory","The outer clocks count seconds. Find the clock that waits for a new Bitcoin block.","Select",["Left","Centre","Right"],["SOLAR","BLOCK","RAILWAY"],1,"The centre hand counts blocks. Bitcoin’s subsidy changes every 210,000 ticks."]
  ];
  const hints=[null,
    ["Spending still exceeds the vault plus your loan.","Borrow only the gap between 14 and 10."],
    ["Six percent means six for every hundred.","Set aside only one year’s interest."],
    ["Add all three pensions first.","Subtract the seven coins workers already paid."],
    ["Two nurses can cover only six beds.","Can a smaller team cover eight beds?"],
    ["The ships need eight plates in total. Include the three on hand.","Deduct the plates in stock."],
    ["Add the new reserves to the six already in the bank.","Only four units were added."],
    ["Compare what you pay with the same 100 at maturity.","The smallest bid leaves the largest gain."],
    ["Apply 20% to the 20 taxable coins.","Leave the first ten coins untaxed."],
    ["Four votes fall short of a majority.","You only need five votes in all."],
    ["You still have three tokens for another plate.","Three meals cost nine tokens."],
    ["That hand follows the sun. Look for the block counter.","That hand keeps railway time. Look for the block counter."]
  ];
  const palette=["#153345","#185047","#512634","#293e65","#10525b","#173454","#513259",
    "#1f4749","#692f2f","#332456","#70283b","#112e4a","#2d223b"];
  const sealMask=(1<<11)-1;
  const start=i=>cases[i][5]===1?0:1;
  const turn=(g,x,y,z,a)=>M.moved(M.turnedZ(g,a),x,y,z);
  const plate=(x,y,z,r,d,c)=>M.moved(M.turnedX(drum(0,0,0,r,d,c,.57,20),pi/2),x,y,z);
  const cog=(r,count)=>{
    const p=[ring(0,0,0,r,.047,gold),ring(0,0,0,r*.78,.022,copper),plate(0,0,-.05,.095,.12,gold)];
    for(let j=0;j<count;j++)p.push(M.turnedZ(box(0,r+.026,0,r*.24,.087,.07,brass),j*2*pi/count));
    for(let j=0;j<4;j++)p.push(M.turnedZ(box(0,0,0,r*1.93,.039,.044,copper),j*pi/4));
    return mesh(...p);
  };
  // Deep enamel, engine-turned guilloché and a fine stamped maker's border.
  const enamel=color=>panel(3.28,2.03,512,320,(c,W,H)=>{
    c.translate(W/2,H/2);
    const wash=c.createRadialGradient(0,0,22,0,0,258);
    wash.addColorStop(0,color);wash.addColorStop(1,"#0b1019");c.fillStyle=wash;c.fillRect(-256,-160,512,320);
    c.strokeStyle="#f9c78235";c.lineWidth=.9;
    for(let j=0;j<48;j++){
      c.rotate(pi/24);c.beginPath();c.ellipse(0,0,62,187,0,0,2*pi);c.stroke();
    }
    for(const r of [121,126,129]){c.beginPath();c.arc(0,0,r,0,pi*2);c.stroke();}
    for(let j=0;j<72;j++){c.rotate(pi/36);c.fillStyle="#e7b47188";c.fillRect(-1,131,2,j%3?5:11);}
    for(const d of [5,11,14]){c.strokeStyle="#b78048";c.strokeRect(d-256,d-160,512-2*d,320-2*d);}
  });
  const casework=()=>{
    const p=[box(0,.43,0,3.68,.86,.91,walnut),box(0,.9,0,3.83,.13,1.05,gold),
      box(0,.98,0,3.88,.09,1.07,ink),box(0,2,-.438,3.55,2.05,.11,wood),
      box(0,3.03,-.03,3.91,.127,1.02,brass),box(0,3.15,-.05,4.02,.16,1,walnut)];
    for(const y of [.1,.79,3.23])p.push(box(0,y,.43,3.83,.052,.094,gold));
    for(const s of [-1,1]){
      const x=s*1.72;
      p.push(box(s*1.31,.46,.461,.81,.51,.034,brass),box(s*1.31,.46,.488,.76,.46,.04,iron),
        turn(box(0,0,0,.237,.237,.04,gold),s*1.31,.46,.528,pi/4),plate(s*1.31,.46,.55,.078,.05,copper));
      p.push(drum(x,1,.29,.094,1.98,brass),drum(x,1,.29,.117,.17,copper),drum(x,2.83,.29,.127,.17,copper));
      for(const y of [1.06,1.21,2.79,2.96])p.push(drum(x,y,.29,.146,.048,gold));
      for(let j=0;j<5;j++){
        const u=x+s*(.034-j*.108);
        p.push(beam(u,2.89,.31,x,2.42+j*.108,.31,.031,gold));
      }
    }
    return mesh(...p);
  };
  // Each case faces the aisle. Local +z points at the glass, local y=1 is the shelf.
  const fit=(car,i,kit)=>{
    const data=cases[i],stage=add(car,null,-2.32,0,0,pi/2),p=[],parts=[];
    add(stage,kit.frame);add(stage,enamel(palette[i]),0,2,-.371);
    const read=board(stage,0,.46,.482,0,1.72,.58,data[0].toUpperCase());
    const seal=add(stage,kit.seal,0,2.76,-.25);
    const piece=(g,x,y,z)=>{const n=add(stage,g,x,y,z);parts.push(n);return n;};
    const mint=(x,y,z)=>drum(x,y,z,.136,.051,gold,.82);
    const turntable=(x,y,z)=>piece(kit.gear,x,y,z);
    let animate;
    if(i===1){
      p.push(drum(0,1,0,.43,.11,copper),drum(0,1.11,0,.29,.09,gold),drum(0,1.2,0,.074,1.19,brass),
        plate(0,2.36,.02,.145,.17,gold),plate(0,2.36,.2,.083,.04,jade));
      const arm=piece(mesh(box(0,0,0,2.29,.086,.096,gold),box(0,.13,0,.039,.33,.057,cream)),0,2.36,.055);
      const pans=[];
      for(const s of [-1,1]){
        const q=[drum(0,-.77,0,.41,.061,gold)];
        for(const x of [-.36,.36])q.push(beam(0,0,0,x,-.72,0,.019,cream));
        for(let j=0;j<(s>0?8:4);j++)q.push(mint((j%2-.5)*.28,-.705+Math.floor(j/2)*.051,0));
        pans.push(piece(mesh(...q),s,2.36,.055));
      }
      animate=v=>{
        const a=(v-1)*.25;arm.rotation.z=a;
        for(let j=0;j<2;j++){pans[j].position.x=(j*2-1)*Math.cos(a);pans[j].position.y=2.36+(j*2-1)*Math.sin(a);}
      };
    }else if(i===2){
      const a=turntable(-.53,2.07,.08),b=turntable(.52,2.07,.08);
      const pendulum=piece(mesh(box(0,-.6,0,.035,1.2,.047,cream),plate(0,-1.17,0,.165,.093,gold)),0,2.6,.29);
      for(const s of [-1,1])p.push(drum(s*1.27,1,0,.12,1.32,copper),drum(s*1.27,2.29,0,.15,.16,gold));
      animate=(v,t)=>{a.rotation.z=t*.44+v;b.rotation.z=-a.rotation.z+pi/16;pendulum.rotation.z=.34*Math.sin(t*3);};
    }else if(i===3){
      for(let j=0;j<3;j++){
        const x=j-1;
        p.push(box(x,1.46,0,.77,.9,.44,wood),box(x,1.5,.22,.68,.64,.038,brass),box(x,1.6,.25,.55,.068,.044,ink),
          box(x,1.17,.28,.63,.071,.13,gold),plate(x,1.35,.26,.073,.05,iron));
        piece(mesh(box(0,0,0,.64,.43,.06,porcelain),beam(-.3,.2,.04,0,-.023,.04,.016,copper),
          beam(.3,.2,.04,0,-.023,.04,.016,copper),plate(0,-.03,.06,.056,.034,red)),x,2.22,.1);
      }
      animate=(v,t)=>{for(let j=0;j<3;j++)parts[j].position.y=2.19+.12*v+.047*Math.sin(t*2+j);};
    }else if(i===4){
      for(let j=0;j<3;j++){
        const x=j-1,q=[box(0,0,0,.72,1.12,.24,jade),box(0,.13,.132,.57,.065,.06,cream),box(0,.13,.13,.068,.6,.06,cream)];
        for(let k=0;k<3;k++)q.push(box((k-1)*.19,-.33,.151,.12,.12,.09,glass,1));
        p.push(box(x,1.14,0,.8,.21,.5,brass));piece(mesh(...q),x,1.87,.05);
      }
      animate=v=>{for(let j=0;j<3;j++){parts[j].glow=j<v+2?1.26:.14;parts[j].position.y=1.88+v*.092;}};
    }else if(i===5){
      for(let j=0;j<2;j++){
        const q=[box(0,0,0,1.14,.16,.47,iron),box(0,.13,0,1.35,.13,.54,red),box(0,.228,0,1.32,.061,.57,gold),
          box(.14,.42,0,.66,.35,.41,cream),box(.14,.64,0,.77,.087,.45,copper),drum(.28,.67,0,.11,.24,red),
          box(-.32,.6,0,.033,.73,.035,cream),box(-.2,.9,0,.22,.133,.047,amber)];
        for(let k=-1;k<=1;k++)q.push(box(.14+k*.2,.46,.22,.124,.14,.034,iron));
        piece(mesh(...q),j*1.48-.74,1.55,.04);
      }
      for(let k=0;k<5;k++)p.push(box(0,1.09+k*.067,-.24+k*.14,3.21,.16,.13,k%2?jade:"#227895"));
      animate=(v,t)=>{for(let j=0;j<2;j++){parts[j].position.y=1.47+v*.14+.051*Math.sin(t*1.4+j);parts[j].rotation.z=.05*Math.sin(t+j);}};
    }else if(i===6){
      for(const s of [-1,1])p.push(drum(s*.82,1,0,.125,1.62,brass),drum(s*.82,1,0,.2,.15,copper));
      p.push(box(0,2.55,0,2.27,.19,.68,copper),box(0,1.18,0,2.32,.33,.74,iron),box(0,1.38,0,2.26,.07,.78,gold));
      piece(mesh(drum(0,0,0,.154,.57,gold),box(0,0,0,1.35,.21,.61,jade),box(0,-.13,0,1.41,.046,.64,gold)),0,2,0);
      for(let j=0;j<5;j++)piece(mesh(box(0,0,0,1.02,.063,.54,porcelain),box(0,0,.276,.26,.07,.02,jade)),0,1.46+j*.066,0);
      animate=(v,t)=>{parts[0].position.y=1.79+.203*v+.15*Math.cos(t*2);for(let j=1;j<=5;j++)parts[j].visible=j<=2+v*1.5;};
    }else if(i===7){
      for(let j=0;j<3;j++){
        const x=j-1;
        p.push(box(x,1.8,0,.66,1.58,.16,ink),box(x,1.81,.096,.52,1.49,.046,copper));
        for(let k=0;k<9;k++)p.push(box(x-.16,1.21+k*.155,.131,.14,.017,.033,cream));
        piece(mesh(box(0,0,0,.62,.097,.23,gold),plate(.01,0,.117,.079,.037,glass)),x,2,.16);
      }
      animate=v=>{for(let j=0;j<3;j++)parts[j].position.y=2.41-.44*j-.17*Math.abs(j-v);};
    }else if(i===8){
      p.push(box(0,1.22,0,2.47,.42,.73,wood),box(0,1.47,0,2.64,.12,.8,gold),
        box(0,1.92,-.18,2.26,.85,.37,iron),box(0,2.39,-.18,2.4,.14,.44,copper));
      for(let k=-3;k<=3;k++)for(let j=0;j<2;j++)p.push(drum(k*.29,1.47,.12+j*.19,.093,.14+j*.061,cream));
      for(let k=-1;k<=1;k++)piece(mesh(ring(0,0,0,.255,.04,gold),box(0,.14,0,.046,.22,.073,porcelain)),k*.69,1.99,.123);
      animate=v=>{for(let j=0;j<3;j++)parts[j].rotation.z=-v*(j+1)*.85;};
    }else if(i===9){
      for(let j=0;j<9;j++){
        const x=(j%3-1)*.78,y=1.31+Math.floor(j/3)*.53;
        p.push(plate(x,y,-.13,.234,.18,brass));piece(mesh(plate(0,0,0,.184,.11,jade),box(0,0,.118,.176,.047,.06,cream)),x,y,.078);
      }
      animate=v=>{for(let j=0;j<9;j++){parts[j].rotation.z=j<v+4?pi/2:0;parts[j].glow=j<v+4?1.45:.21;}};
    }else if(i===10){
      for(let j=0;j<3;j++){
        const x=j-1;
        p.push(drum(x,1,.03,.13,.5,brass),drum(x,1.44,.03,.46,.08,porcelain),drum(x,1.52,.03,.412,.032,gold),
          drum(x,1.58,.03,.28,.15,red),drum(x,1.73,.03,.22,.06,cream),drum(x,1.79,.03,.12,.067,amber));
        piece(mesh(M.lathe({profile:[[.43,0],[.4,.11],[.31,.26],[.15,.34],[0,.34]],segments:16,color:brass,emissive:.54}),
          drum(0,.35,0,.084,.087,gold)),x,1.58,.03);
      }
      animate=v=>{for(let j=0;j<3;j++)parts[j].position.y=1.55+.67*BL.math.clamp(v+1-j,0,1);};
    }else{
      for(let j=0;j<3;j++){
        const x=j-1;
        add(stage,kit.face,x,1.94,0);
        piece(kit.hand,x,1.94,.056);
        p.push(box(x,1.29,0,.64,.065,.24,brass));
      }
      animate=(v,t,h)=>{for(let j=0;j<3;j++){
        parts[j].rotation.z=j===1?-h*pi/30:-t*(j===0?1:.53);
        parts[j].glow=1+Math.max(0,1-Math.abs(v-j));
      }};
    }
    if(p.length)add(stage,mesh(...p));
    let index=start(i),value=index,stamped=false;
    const update=(dt,t,h,calm)=>{
      value=calm?index:value+(index-value)*(1-Math.exp(-8*dt));
      animate(value,t,h);
    };
    const set=(k,punched)=>{
      index=k;stamped=punched;seal.visible=stamped;
      read(data[0].toUpperCase(),data[4][k]);
    };
    const reset=punched=>{
      index=punched?data[5]:start(i);stamped=punched;seal.visible=stamped;
      read(data[0].toUpperCase(),punched?"TICKET PUNCHED":"");
    };
    return {set,reset,update,get index(){return index;},get stamped(){return stamped;}};
  };
  BL.pokerExhibits={cases,hints,palette,sealMask,start,fit,casework,cog};
})();
