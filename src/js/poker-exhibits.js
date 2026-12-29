// The night ledger. Visitor-operated models share the carriage display and
// the local ticket. No model changes real money or the live chain.
(() => {
  "use strict";
  const BL=window.BL,M=BL.models,R=BL.pokerRailway,F=BL.pokerFixes.fixes,pi=Math.PI;
  const {mesh,box,beam,drum,add,panel,board,gold,copper,iron,cream,wood}=R;
  const ink="#10161e",walnut="#412127",brass="#c99049",porcelain="#f5e7c8",amber="#ffae47";
  const palette=["#153345","#185047","#512634","#293e65","#10525b","#173454","#513259",
    "#1f4749","#692f2f","#332456","#70283b","#112e4a","#2d223b"];
  const sealMask=(1<<11)-1;
  const turn=(g,x,y,z,a)=>M.moved(M.turnedZ(g,a),x,y,z);
  const plate=(x,y,z,r,d,c)=>M.moved(M.turnedX(drum(0,0,0,r,d,c,.57,20),pi/2),x,y,z);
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
    // Fluted jambs and a warm picture light recessed behind the brass
    // pelmet. Keep its bottom edge above the moving models.
    for(const s of [-1,1]){
      for(let j=-2;j<=2;j++){
        const a=j*.6;
        p.push(box(s*1.72+.094*Math.sin(a),2,.29+.094*Math.cos(a),.016,1.45,.014,cream,.52));
      }
      for(let j=0;j<3;j++){
        const x=s*(1.039+.27*j);
        p.push(box(x,.446,.515,.026,.399,.04,brass),box(x,.446,.551,.042,.029,.034,cream));
      }
      for(const y of [.25,.673])p.push(box(s*1.312,y,.526,.744,.019,.037,gold));
    }
    for(const y of [1.064,2.92])p.push(box(0,y,-.311,3.21,.027,.042,brass));
    for(let k=-10;k<=10;k++){
      p.push(box(k*.177,3.137,.471,.108,.087,.057,k%2?brass:copper));
      if(k%2)p.push(box(k*.177,3.139,.501,.042,.051,.021,cream,.92));
    }
    p.push(box(0,2.979,.071,2.93,.058,.249,porcelain,1),
      box(0,2.957,.219,3.19,.078,.051,brass),box(0,3.222,.477,4.02,.028,.051,gold));
    const cabinet=mesh(...p);cabinet.tintedMetal=.38;return cabinet;
  };
  // Each case faces the aisle. Local +z points at the glass, local y=1 is the shelf.
  const fit=(car,i,kit)=>{
    const stage=add(car,null,-4.09,0,0,pi/2),{plate:name,build}=F[i];
    add(stage,kit.frame);add(stage,enamel(palette[i]),0,2,-.371);
    add(stage,kit.relief,0,2,.502);
    const read=board(stage,0,.46,.482,0,1.78,.58,name);
    const seal=add(stage,kit.seal,1.45,3.36,.4),gauge=BL.pokerFixes.gauge(stage,kit.fix),machine=build(stage,kit.fix);
    let stamped=false;
    const label=words=>read(name,words);
    const reset=punched=>{
      stamped=punched;seal.visible=stamped;machine.clear();machine.snap();gauge.set(BL.pokerLedger.deficit);gauge.snap();
      label(punched?"TICKET PUNCHED":"TAKE A GUESS");
    };
    return {machine,gauge,label,reset,update(dt,t,calm){machine.animate(dt,t,calm);gauge.update(dt,t,calm);},
      stamp(){stamped=seal.visible=true;},get stamped(){return stamped;}};
  };
  BL.pokerExhibits={palette,sealMask,fit,casework};
})();
