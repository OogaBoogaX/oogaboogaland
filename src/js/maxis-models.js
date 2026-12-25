// Maxis additions to the shared dressing kit. Every repeated prop shares one immutable mesh.
(() => {
  "use strict";
  const BL=window.BL,cache=BL.models.scopedMap();
  BL.dressing.maxis=kind=>{
    if(cache.has(kind))return cache.get(kind);
    const bits=[],b=(c,x,y,z,w,h,d,e=0)=>bits.push(BL.models.box({w,h,d,color:c,emissive:e,offset:{x,y,z}}));
    if(kind==="seat"||kind==="lounge"){
      const w=kind==="lounge"?1.3:1.1,c=kind==="lounge"?"#324b39":"#652a30";
      b("#211d1b",0,.21,0,w-.12,.42,.75);
      bits.push(BL.models.bevelBox({w,h:.18,d:.84,color:c,bevel:.055,offset:{x:0,y:.48,z:0}}));
      bits.push(BL.models.bevelBox({w,h:.76,d:.24,color:c,bevel:.07,offset:{x:0,y:.86,z:.36}}));
      b(kind==="lounge"?"#577352":"#8a4841",0,1.22,.36,w-.14,.035,.14);
      for(const x of [-w*.26,0,w*.26])b("#251d1b",x,.9,.224,.025,.025,.018);
      for(const x of [-w/2,w/2]){b("#37241a",x,.61,0,.13,.22,.92);b("#bf8846",x,.745,-.26,.12,.035,.22);}
      for(const x of [-w*.32,w*.32])b("#302624",x,.08,0,.12,.16,.7);
    }else if(kind==="popper"){
      // One enamel cabinet with a suspended copper kettle and a warm bed of corn.
      const M=BL.models,red="#a22e28",wine="#561c1d",gold="#dfa451",oak="#563225",cream="#ffdf98";
      b(oak,0,.4,0,1.48,.8,.78);
      b(red,0,.42,.39,1.36,.62,.045);
      b(wine,0,.44,.42,1.19,.47,.025);
      for(const x of [-.67,.67])for(const z of [-.35,.35]){
        b(gold,x,1.29,z,.05,1.1,.05);
        for(const y of [.83,1.71])b("#fee09b",x,y,z,.085,.11,.085,.12);
      }
      b(wine,0,1.27,-.37,1.38,.96,.055);
      for(const y of [.09,.74,.81,1.77,2.075])b(gold,0,y,0,1.58,.045,.88,.08);
      b(red,0,1.93,0,1.55,.28,.85);
      b(wine,0,2.14,0,1.32,.09,.7);
      b("#ffbc4c",0,1.743,0,1.21,.027,.52,.95);
      b(oak,0,.74,.5,1.43,.065,.22);
      b(gold,0,.74,.62,1.45,.036,.035);
      for(let i=-5;i<=5;i++)b(cream,i*.13,2.125,.371,.044,.044,.04,.93);
      for(const side of [-1,1]){
        b(gold,side*.235,1.6,0,.032,.37,.032);
        b(cream,side*.679,1.93,.435,.065,.065,.04,.9);
        for(let i=0;i<3;i++)b(gold,side*(.36+i*.071),.43,.444,.042,.11+i*.055,.02);
      }
      bits.push(M.lathe({profile:[[0,1.28],[.17,1.28],[.26,1.35],[.26,1.51],[.29,1.52],[.29,1.55],[0,1.55]],segments:16,color:t=>t<.4?"#a24e28":"#f49948",emissive:.18}));
      // Gold crank, pivot, and a dark wooden grip on the aisle side.
      for(const side of [-1,1]){
        const pivot=M.lathe({profile:[[0,0],[.105,0],[.105,.035],[.071,.048],[0,.048]],segments:12,color:gold});
        bits.push(M.moved(M.turnedZ(pivot,-side*Math.PI/2),.74*side,.51,0));
        b(gold,.793*side,.415,0,.038,.218,.043);
        b("#361f15",.856*side,.313,0,.148,.066,.068);
        for(let i=0;i<4;i++)b(gold,.744*side,.245+i*.058,-.201,.013,.019,.19);
      }
      for(let i=0;i<115;i++){
        const x=((i*37)%113)/94-.596,z=((i*53)%107)/191-.274;
        const y=.95-.12*Math.abs(x)+.042*Math.sin(i*3.8);
        b(i%3?cream:"#ffbc4c",x,y,z,.112,.131,.11,.39);
        if(i%2)b("#ffedbc",x+.022,y+.074,z+.014,.069,.052,.058,.38);
      }
      b("#e89f40",0,.861,0,1.29,.108,.65,.4);
      const word=(s,y,z,k)=>{
        const g=M.merge(BL.dsbModels.text(s,cream));
        for(let i=0;i<g.verts.length;i++)g.verts[i]*=k;
        bits.push(M.moved(g,0,y,z));
      };
      word("POPCORN",1.843,.43,.254);word("MAXIS",.367,.445,.179);
    }else if(kind==="remote"){
      // +Z points at the screen. The brass end cap sits clear of the fist.
      const M=BL.models;
      bits.push(M.bevelBox({w:.124,h:.066,d:.31,bevel:.014,color:"#39251e"}));
      b("#ce9042",0,.011,0,.126,.019,.295,.13);
      b("#1c352f",0,.034,.005,.112,.016,.278);
      b("#efa94c",0,.003,.15,.115,.051,.017,.21);
      b("#6effac",0,.046,.104,.078,.009,.027,.8);
      for(const x of [-.029,.029])for(const z of [-.079,-.036,.007,.05])
        b(z===.05&&x<0?"#ea4935":"#ffe0a5",x,.047,z,.032,.012,.024,.15);
      b("#eda748",0,.045,-.113,.062,.009,.009,.22);
    }else if(kind==="signal"){
      b("#61ffb4",0,0,0,.05,.024,.024,1);
    }else if(kind==="kernel"){
      b("#fff0bd",0,0,0,.048,.042,.045,.24);
      b("#ffc54f",.018,.01,.006,.025,.022,.022,.22);
      b("#fff6d2",-.011,.019,.01,.027,.021,.026,.2);
    }else if(kind==="bucket"){
      const M=BL.models;
      const band=(r,y,w,h,c)=>bits.push(M.lathe({profile:[[r-w,y],[r,y],[r,y+h],[r-w,y+h]],segments:16,color:c}));
      const tub=M.lathe({profile:[[0,-.14],[.113,-.14],[.158,.129],[.148,.129],[.104,-.13],[0,-.13]],segments:16,color:"#c0332d"});
      for(let i=0;i<16;i+=2)tub.faces[16+i].color=BL.math.hexToRgb("#fff0c0");
      bits.push(tub);
      band(.118,-.14,.009,.017,"#ecb357");band(.165,.117,.016,.024,"#fff0c0");
      b("#29543e",0,-.005,.143,.155,.093,.024);
      b("#ffd069",0,-.024,.16,.109,.016,.012,.25);
      for(let i=-1;i<=1;i++)bits.push(M.moved(M.turnedZ(M.box({w:.021,h:i?.041:.056,d:.012,color:"#ffd069",emissive:.25}),i*-.37),i*.044,.002,.16));
    }else if(kind==="serving"){
      // The loose top sinks into the tapered bucket as it empties.
      bits.push(BL.models.lathe({profile:[[.135,-.029],[.137,-.012],[0,0]],segments:16,color:"#f2b94f",emissive:.12}));
      for(let i=0;i<37;i++){
        const a=i*2.4,r=.02*Math.sqrt(i);
        b(i%4?"#ffedb0":"#ffc04f",r*Math.cos(a),.044-r*.32+.008*Math.sin(i*7),r*Math.sin(a),.048,.047,.045,.18);
      }
    }else if(kind==="tomato"||kind==="pulp"){
      const M=BL.models,whole=kind==="tomato";
      if(whole){
        const g=M.lathe({profile:[[0,-.109],[.075,-.1],[.128,-.057],[.14,.009],[.119,.079],[.075,.108],[0,.09]],segments:15,color:t=>t<.35?"#b52418":t<.7?"#ef4223":"#ff6035",emissive:.14});
        bits.push(g);b("#49602c",0,.12,0,.034,.07,.03);
        for(let i=0;i<5;i++)bits.push(M.turnedY(M.box({w:.036,h:.015,d:.098,color:"#639434",offset:{x:0,y:.111,z:.042}}),i*1.257));
      }else{
        // Cut face toward the viewer. The local +z axis is the struck surface's normal.
        // Skin, torn flesh and three pockets of seeds on a slightly uneven cut.
        const patch=(x,y,z,rx,ry,depth,color,turn=0)=>{
          const g=M.lathe({profile:[[0,0],[1,0],[.89,depth*.79],[.67,depth],[0,depth]],segments:10,color,emissive:.22});
          M.turnedX(g,Math.PI/2);
          for(let j=0;j<g.verts.length;j+=3){g.verts[j]*=rx;g.verts[j+1]*=ry;}
          bits.push(M.moved(M.turnedZ(g,turn),x,y,z));
        };
        patch(0,0,0,.178,.154,.067,"#c82316",.29);
        patch(.003,.004,.054,.141,.123,.02,"#ff7141",.22);
        for(let i=0;i<3;i++){
          const a=i*2.094+.4,x=.074*Math.sin(a),y=.063*Math.cos(a);
          patch(x,y,.07,.064,.037,.011,"#d1301a",-a);
          for(let j=-1;j<=1;j++)patch(x+j*.027*Math.cos(a),y-j*.027*Math.sin(a),.08,.007,.014,.006,"#ffbc60",-a+j*.42);
        }
        for(let i=0;i<9;i++){
          const a=i*2.4,r=.13+.02*Math.sin(8*i);
          patch(Math.sin(a)*r,Math.cos(a)*r,.004,.023+i%3*.009,.056+i%4*.019,.014,"#e93a1e",-a);
          if(i%2)patch(.27*Math.sin(a),.24*Math.cos(a),.002,.017,.023,.014,"#e93a1e",-a);
        }
      }
    }else if(kind==="droplet"){
      bits.push(BL.models.lathe({profile:[[0,-.028],[.021,-.016],[.023,.004],[.012,.02],[0,.037]],segments:6,color:"#fa452b",emissive:.28}));
    }else if(kind==="juice"){
      bits.push(BL.models.lathe({profile:[[0,-1],[.018,-.966],[.022,-.918],[.013,-.844],[.009,-.61],[.018,-.11],[.027,0],[0,0]],segments:6,color:"#eb381c",emissive:.19}));
    }else if(kind==="table"){
      bits.push(BL.models.lathe({profile:[[0,.03],[.38,.03],[.38,.1],[.09,.12],[.09,.56],[.49,.58],[.49,.66],[0,.66]],segments:12,color:"#815130"}));
      b("#241c15",0,.69,0,.31,.055,.22);b("#bd9156",0,.725,0,.25,.018,.16);
    }else if(kind==="lamp"){
      b("#a57536",0,.035,0,.25,.07,.25);b("#a57536",0,.18,0,.055,.3,.055);
      bits.push(BL.models.lathe({profile:[[.19,.28],[.12,.58],[0,.58]],segments:8,color:"#ffc078",emissive:.7}));
      b("#835523",0,.605,0,.06,.06,.06);
    }else if(kind==="plant"){
      bits.push(BL.models.lathe({profile:[[.2,0],[.32,.42],[.32,.49],[.25,.49]],segments:8,color:"#69503a"}));
      b("#253827",0,.87,0,.08,.9,.08);
      for(let i=0;i<9;i++){
        const a=i*2.4,g=BL.models.box({w:.18,h:.8,d:.08,color:i%2?"#4a7040":"#274f32"});
        BL.models.turnedZ(g,.48+(i%3)*.13);BL.models.turnedY(g,a);BL.models.moved(g,Math.cos(a)*.24,.87+(i%3)*.15,Math.sin(a)*.24);bits.push(g);
      }
    }else if(kind==="bottle"||kind==="amber-bottle"){
      b(kind==="bottle"?"#416248":"#996334",0,.16,0,.14,.32,.14);b("#385538",0,.37,0,.07,.13,.07);b("#d19e4f",0,.45,0,.08,.04,.08);b("#e8cb8b",0,.17,.076,.1,.12,.015);
    }else if(kind==="glass"){
      b("#9b865d",0,.1,0,.11,.18,.11);b("#e8c482",0,.195,0,.13,.025,.13);b("#533921",0,.211,0,.07,.012,.07);
    }else if(kind==="stool"){
      b("#3a4d35",0,.66,0,.62,.14,.62);for(const x of [-.23,.23])for(const z of [-.23,.23])b("#412c1e",x,.3,z,.075,.6,.075);
      b("#af8244",0,.22,-.24,.5,.05,.05);
    }else if(kind==="frog"||kind==="crown-frog"||kind==="screen-frog"){
      // Original pixel frog art: hooded eyes, broad cheek and a peach grin; no remote image assets.
      const rows=[
        "       kkkkkkkkk       ","     kkgggggggggkk     ","    kggglllllllgggk    ","   kgglllllllgggggk   ",
        "  kkllllllggggggggkk  "," kggggggggggggggggggk "," kggkwwwwkkwwwwkggggk "," kggkwwwkkkwwwkkggggk ",
        " kggkwwkkwkwwkkwggggk "," kggkkkkkkkkkkkkggggk ","kggggggggggggggggggggk","kgggggglllllgggggggggk",
        "kgggglllllllllgggggggk","kggggkkppppppppkkggggk","kgggkppppppppppppkgggk"," kggkppkkkkkkkkppkggk ",
        " kgggkppppppppppkgggk ","  kgggkkkkkkkkkkgggk  ","   kggggggggggggggk   ","    kggggggggggggk    ",
        "     kkggggggggkk     ","    kkkkkkkkkkkkkk    "
      ],colors={k:"#183829",g:"#41954e",l:"#7fc674",w:"#e7e1b5",p:"#d79773"},cell=.062,e=kind==="screen-frog"?.75:.08;
      for(let y=0;y<rows.length;y++)for(let x=0;x<rows[y].length;x++){const c=colors[rows[y][x]];if(c)b(c,(x-10.5)*cell,(10.5-y)*cell,.06,cell,cell,.04,e);}
      if(kind==="crown-frog"){b("#e7b83e",0,.76,.1,.9,.15,.07);for(const x of [-.38,0,.38])b("#e7b83e",x,.91,.1,.15,.22,.07);}
    }else if(kind==="bitcoin"){
      bits.push(BL.models.box({w:.62,h:1,d:.04,color:"#ed9a38"}));
      for(const y of [-.28,.24])b("#19291d",.03,y,.035,.3,.16,.035);
      for(const x of [-.15,.09])b("#ed9a38",x,0,.015,.07,1.28,.055);
    }
    const geometry=BL.models.merge(...bits);cache.set(kind,geometry);return geometry;
  };
})();
