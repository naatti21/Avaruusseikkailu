// Avaruusseikkailu 0.3: scenery. Builds every system once (sky, star, planets, stations,
// belts, points of interest) and the ship models. All art is generated in code.
// No imports: three.js comes in as T so the bundle script can inline this file.

export function rng(seed){seed=seed%2147483647||1;return()=>(seed=(seed*16807)%2147483647)/2147483647;}

export const LAYOUT = {
  kestrel:{sun:[-.35,.4,.85],star:0xfff1d6,neb:['rgba(70,150,170,','rgba(210,130,70,'],nebA:.05,
    jumps:{vela:[.7,.15,-.7],nyx:[-.8,-.1,.55]},arrive:[9000,3000,27000],
    planet:{pos:[-30000,9000,-115000],r:15000,kind:'ocean',seed:11,atm:0x6fb4ff,moon:{pos:[-8000,16000,-92000],r:2400}},
    stations:{kestrel:{pos:[0,0,0],face:[0,0,1]},cinder:{pos:[62000,-4000,-48000],face:[-.95,0,.3]}},
    rocks:{around:'cinder',n:90,min:1300,max:6000,color:0x6b6458,mine:10},
    pois:{probe:[-42000,14000,36000]}},
  vela:{sun:[-.45,.5,.75],star:0xbfd6ff,neb:['rgba(90,110,240,','rgba(180,80,210,'],nebA:.09,
    jumps:{kestrel:[-.6,.2,.75],aurora:[.55,.3,.78]},arrive:[-7000,2500,26000],
    planet:{pos:[26000,-6000,-78000],r:22000,kind:'blue',seed:29,atm:0x7fa8ff},
    stations:{vela:{pos:[0,0,0],face:[0,.15,1]}},
    rocks:{around:'vela',n:40,min:1600,max:4500,color:0x5d6470,mine:0},
    pois:{pulsar:[60000,25000,-30000]}},
  nyx:{sun:[.45,.35,.8],star:0xffb08a,neb:['rgba(210,60,50,','rgba(120,40,110,'],nebA:.07,
    jumps:{kestrel:[.6,.1,.75],aurora:[-.7,.2,-.6]},arrive:[6000,2000,24000],
    planet:{pos:[-60000,-10000,-150000],r:42000,kind:'gas',seed:41,atm:0xffa060,rings:true},
    stations:{nyx:{pos:[0,0,0],face:[.2,0,1]}},
    rocks:{around:'nyx',n:420,min:2200,max:11000,color:0x5a4c44,mine:26,belt:true},
    pois:{hulk:[38000,6000,30000]}},
  aurora:{sun:[-.3,.45,.85],star:0xe8fbff,neb:['rgba(60,230,170,','rgba(80,140,255,'],nebA:.09,
    jumps:{vela:[.8,-.1,.55],nyx:[-.6,-.2,.75]},arrive:[-8000,3000,25000],
    planet:{pos:[40000,12000,-100000],r:18000,kind:'ice',seed:53,atm:0x9fffe8,aurora:true},
    stations:{aurora:{pos:[0,0,0],face:[0,.1,1]}},
    rocks:{around:'aurora',n:50,min:1500,max:5000,color:0xc8dcec,mine:6},
    pois:{comet:[-55000,18000,-15000]}}
};

export function buildWorld(T,G,opts={}){
  const low=!!opts.low,V=a=>new T.Vector3(a[0],a[1],a[2]);
  const scene=new T.Scene(),Z=new T.Vector3(0,0,1);
  const tex=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.anisotropy=4;return t;};
  const glowTex=(c1,c2)=>tex(128,128,(g)=>{const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,c1);r.addColorStop(.25,c2);r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,128,128);});
  const GLOW={white:glowTex('#ffffff','rgba(160,200,255,.5)'),warm:glowTex('#fffbe8','rgba(255,200,120,.5)'),red:glowTex('#fff0f0','rgba(255,60,40,.6)'),
    green:glowTex('#f0fff4','rgba(60,255,140,.6)'),blue:glowTex('#f0f8ff','rgba(80,160,255,.7)'),orange:glowTex('#fff4e0','rgba(255,150,40,.7)')};
  const sprite=(map,s,color=0xffffff)=>{const m=new T.Sprite(new T.SpriteMaterial({map,color,depthWrite:false,blending:T.AdditiveBlending,transparent:true}));m.scale.set(s,s,1);return m;};

  // ---------- Sky: nebula sphere per system + shared star points ----------
  const sky=new T.Group();scene.add(sky);
  {const n=low?1600:2800,p=new Float32Array(n*3),c=new Float32Array(n*3),r=rng(3);
   for(let i=0;i<n;i++){const u=r()*2-1,a=r()*6.283,s=Math.sqrt(1-u*u);p[i*3]=Math.cos(a)*s*1.3e6;p[i*3+1]=u*1.3e6;p[i*3+2]=Math.sin(a)*s*1.3e6;
     const b=.45+r()*.55,t=r();c[i*3]=b*(t<.15?.8:1);c[i*3+1]=b*.93;c[i*3+2]=b*(t>.85?.8:1);}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('color',new T.BufferAttribute(c,3));
   sky.add(new T.Points(g,new T.PointsMaterial({size:2,sizeAttenuation:false,vertexColors:true,depthWrite:false})));}
  const nebMat=new T.MeshBasicMaterial({side:T.BackSide,depthWrite:false,transparent:true,blending:T.AdditiveBlending});
  const nebula=new T.Mesh(new T.SphereGeometry(1.4e6,32,16),nebMat);nebula.renderOrder=-1;sky.add(nebula);
  const nebCache={};
  function nebulaTex(id){
    if(nebCache[id])return nebCache[id];const L=LAYOUT[id],r=rng(id.length*131+7);
    return nebCache[id]=tex(1024,512,(g,w,h)=>{g.fillStyle='#000';g.fillRect(0,0,w,h);
      const ph=r()*6.28,amp=60+r()*60,tilt=r()*.6-.3;
      for(let i=0;i<260;i++){const x=r()*w,y=h/2+Math.sin(x/w*6.283+ph)*amp+tilt*(x-w/2)+(r()-.5)*(r()*140),rad=20+r()*110,col=L.neb[i%2];
        for(const ox of [-w,0,w]){const gr=g.createRadialGradient(x+ox,y,0,x+ox,y,rad);gr.addColorStop(0,col+(L.nebA*(.6+r()))+')');gr.addColorStop(1,col+'0)');g.fillStyle=gr;g.fillRect(x+ox-rad,y-rad,rad*2,rad*2);}}
    });
  }
  const sunL=new T.DirectionalLight(0xfff1d6,1.05);scene.add(sunL);
  const amb=new T.AmbientLight(0x31405e,.42);scene.add(amb);
  const sunSprite=sprite(GLOW.warm,2.4e5);sky.add(sunSprite);
  const sunCore=sprite(GLOW.white,6e4);sky.add(sunCore);
  const jumpStars={};

  // ---------- Planets ----------
  function planetTex(kind,seed){
    const r=rng(seed);
    return tex(1024,512,(g,w,h)=>{
      if(kind==='gas'){const cols=['#c98a5a','#e3b98a','#9c5f3c','#f0d2a8','#b27347','#d9a06c'];
        for(let y=0;y<h;y+=2){const k=Math.floor((y/h*14+Math.sin(y*.05)*1.2+r()*.3))%cols.length;g.fillStyle=cols[(k+cols.length)%cols.length];g.fillRect(0,y,w,2);}
        for(let i=0;i<500;i++){g.fillStyle='rgba(255,240,220,'+(.03+r()*.07)+')';g.beginPath();g.ellipse(r()*w,r()*h,30+r()*200,2+r()*6,0,0,7);g.fill();}
        g.fillStyle='rgba(170,70,40,.75)';g.beginPath();g.ellipse(w*.62,h*.62,48,22,0,0,7);g.fill();g.fillStyle='rgba(240,190,150,.5)';g.beginPath();g.ellipse(w*.62,h*.62,30,12,0,0,7);g.fill();return;}
      if(kind==='ice'){const grd=g.createLinearGradient(0,0,0,h);grd.addColorStop(0,'#ffffff');grd.addColorStop(.5,'#bfe6ee');grd.addColorStop(1,'#f4fbff');g.fillStyle=grd;g.fillRect(0,0,w,h);
        g.strokeStyle='rgba(60,140,170,.35)';g.lineWidth=1.5;for(let i=0;i<120;i++){let x=r()*w,y=r()*h;g.beginPath();g.moveTo(x,y);for(let k=0;k<6;k++){x+=(r()-.5)*90;y+=(r()-.5)*40;g.lineTo(x,y);}g.stroke();}
        for(let i=0;i<120;i++){g.fillStyle='rgba(130,200,220,'+(.08+r()*.15)+')';g.beginPath();g.ellipse(r()*w,r()*h,10+r()*70,4+r()*20,r()*3,0,7);g.fill();}return;}
      if(kind==='ocean'){g.fillStyle='#1f4f7a';g.fillRect(0,0,w,h);
        for(let i=0;i<90;i++){const x=r()*w,y=80+r()*352,s=20+r()*90;g.fillStyle=r()<.5?'#3f7a45':'#7a7046';
          for(let k=0;k<9;k++){g.beginPath();g.ellipse(x+(r()-.5)*s*1.6,y+(r()-.5)*s*.7,s*(.3+r()*.5),s*(.2+r()*.3),r()*3,0,7);g.fill();}}
        g.fillStyle='#e9f2f7';g.fillRect(0,0,w,26);g.fillRect(0,h-30,w,30);return;}
      const grd=g.createLinearGradient(0,0,0,h);grd.addColorStop(0,'#dfe8f0');grd.addColorStop(.12,'#3f5fa8');grd.addColorStop(.5,'#1f3b7a');grd.addColorStop(.88,'#3f5fa8');grd.addColorStop(1,'#e6eef5');g.fillStyle=grd;g.fillRect(0,0,w,h);
      for(let i=0;i<240;i++){g.fillStyle='rgba(90,140,220,'+(.25+r()*.4)+')';g.beginPath();g.ellipse(r()*w,60+r()*392,20+r()*140,8+r()*40,r()*3,0,7);g.fill();}
      for(let i=0;i<140;i++){g.fillStyle='rgba(255,255,255,'+(.04+r()*.1)+')';g.beginPath();g.ellipse(r()*w,r()*h,30+r()*160,3+r()*10,0,0,7);g.fill();}
    });
  }
  const cloudTex=()=>{const r=rng(77);return tex(1024,512,(g,w,h)=>{for(let i=0;i<420;i++){g.fillStyle='rgba(255,255,255,'+(.05+r()*.18)+')';g.beginPath();g.ellipse(r()*w,40+r()*432,20+r()*120,4+r()*16,r()*.4-.2,0,7);g.fill();}});};
  function ringMesh(P){
    const inner=P.r*1.35,outer=P.r*2.3,geo=new T.RingGeometry(inner,outer,low?96:160,1),uv=geo.attributes.uv,pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){const d=Math.hypot(pos.getX(i),pos.getY(i));uv.setXY(i,(d-inner)/(outer-inner),.5);}
    const r=rng(5),t=tex(512,4,(g,w,h)=>{for(let x=0;x<w;x++){const a=(.15+.6*r())*(Math.sin(x*.09)*.3+.7)*(x<30||x>w-20?.3:1)*(x>250&&x<275?.1:1);g.fillStyle='rgba('+(200+r()*40|0)+','+(170+r()*40|0)+','+(130+r()*40|0)+','+a.toFixed(2)+')';g.fillRect(x,0,1,h);}});
    const m=new T.Mesh(geo,new T.MeshLambertMaterial({map:t,transparent:true,side:T.DoubleSide,depthWrite:false}));
    m.rotation.x=-Math.PI/2+.32;m.rotation.y=.18;return m;
  }

  // ---------- Stations ----------
  const panelTex=(tint,seed)=>{const r=rng(seed);return tex(256,256,(g,w,h)=>{g.fillStyle='#'+tint.toString(16).padStart(6,'0');g.fillRect(0,0,w,h);
    for(let i=0;i<70;i++){const v=r()*40-20;g.fillStyle='rgba('+(v>0?'255,255,255,':'0,0,0,')+Math.abs(v)/200+')';g.fillRect((r()*8|0)*32,(r()*8|0)*32,32*(1+(r()*2|0)),32);}
    g.strokeStyle='rgba(0,0,0,.25)';for(let x=0;x<=w;x+=32){g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();g.beginPath();g.moveTo(0,x);g.lineTo(w,x);g.stroke();}});};
  const winTex=(seed,col)=>{const r=rng(seed);return tex(256,256,(g,w,h)=>{g.fillStyle='#000';g.fillRect(0,0,w,h);for(let i=0;i<140;i++){if(r()<.55){g.fillStyle=col;g.fillRect((r()*32|0)*8+2,(r()*32|0)*8+3,4+(r()*2|0)*8,2);}}});};
  const darkM=new T.MeshStandardMaterial({color:0x1a2233,metalness:.3,roughness:.7});
  const lightG=new T.MeshBasicMaterial({color:0x58ff9a}),lightW=new T.MeshBasicMaterial({color:0xffffff});
  const blinkers=[];
  function hullMat(tint,seed,winCol='#ffd58a'){
    const m=new T.MeshStandardMaterial({color:0xffffff,map:panelTex(tint,seed),metalness:.5,roughness:.5,emissive:0xffffff,emissiveMap:winTex(seed+1,winCol),emissiveIntensity:.9});
    m.map.wrapS=m.map.wrapT=m.emissiveMap.wrapS=m.emissiveMap.wrapT=T.RepeatWrapping;m.map.repeat.set(6,2);m.emissiveMap.repeat.set(6,2);return m;
  }
  // The docking hub is shared by every style: radius 70, length 400, bay at local +z.
  function hub(g,m){
    const h=new T.Mesh(new T.CylinderGeometry(70,70,400,40,1,true),m);h.rotation.x=Math.PI/2;g.add(h);
    const back=new T.Mesh(new T.CircleGeometry(70,40),m);back.position.z=-200;back.rotation.y=Math.PI;g.add(back);
    const face=new T.Mesh(new T.RingGeometry(46,70,40),m);face.position.z=200;g.add(face);
    const tunnel=new T.Mesh(new T.CylinderGeometry(46,46,90,40,1,true),new T.MeshStandardMaterial({color:0x2a3550,side:T.BackSide,roughness:.8}));tunnel.rotation.x=Math.PI/2;tunnel.position.z=155;g.add(tunnel);
    const end=new T.Mesh(new T.CircleGeometry(46,40),darkM);end.position.z=110;g.add(end);
    const dot=new T.SphereGeometry(4,8,6);
    for(let i=0;i<16;i++){const a=i/16*Math.PI*2,l=new T.Mesh(dot,i%2?lightG:lightW);l.position.set(Math.cos(a)*52,Math.sin(a)*52,203);g.add(l);}
    const tor=new T.TorusGeometry(46,1.5,6,40);for(let k=0;k<6;k++){const l=new T.Mesh(tor,lightG);l.position.z=120+k*15;g.add(l);}
    // Approach lights: two rows of blinking green beacons in front of the bay.
    for(let k=0;k<6;k++)for(const sx of [-1,1]){const b=sprite(GLOW.green,34);b.position.set(sx*95,0,260+k*90);g.add(b);blinkers.push({s:b,phase:k*.18,base:34});}
  }
  function makeStation(style,seed){
    const g=new T.Group(),coll=[];let spin=null;
    const tint={ring:0xb9c3d3,industrial:0xc9a27a,rock:0x8a7d88,spire:0xd8eef4}[style];
    const m=hullMat(tint,seed,style==='rock'?'#ff6ad5':style==='spire'?'#9ffcff':'#ffd58a');hub(g,m);
    if(style==='ring'){
      spin=new T.Group();g.add(spin);
      spin.add(new T.Mesh(new T.TorusGeometry(420,48,20,low?60:90),m));
      for(let i=0;i<4;i++){const sp=new T.Mesh(new T.BoxGeometry(350,18,18),darkM);sp.position.set(Math.cos(i*Math.PI/2)*210,Math.sin(i*Math.PI/2)*210,0);sp.rotation.z=i*Math.PI/2;spin.add(sp);}
      const ant=new T.Mesh(new T.CylinderGeometry(3,3,220,8),m);ant.rotation.x=Math.PI/2;ant.position.z=-310;g.add(ant);
      const tip=sprite(GLOW.red,40);tip.position.z=-420;g.add(tip);blinkers.push({s:tip,phase:0,base:40,slow:true});
      coll.push({t:'torus',R:420,r:48,z:0});
    }else if(style==='industrial'){
      const truss=new T.Mesh(new T.BoxGeometry(40,40,900),darkM);truss.position.z=-600;g.add(truss);
      const tankM=new T.MeshStandardMaterial({color:0xd08a3a,metalness:.4,roughness:.5});
      for(let i=0;i<4;i++){const a=i*Math.PI/2+.4,t=new T.Mesh(new T.SphereGeometry(110,24,16),tankM);t.position.set(Math.cos(a)*170,Math.sin(a)*170,-520);g.add(t);coll.push({t:'sphere',c:t.position.clone(),r:110});}
      for(let i=0;i<3;i++){const box=new T.Mesh(new T.BoxGeometry(160,90,120),m);box.position.set(0,0,-820-i*130);box.rotation.z=i*.7;g.add(box);coll.push({t:'sphere',c:box.position.clone(),r:110});}
      spin=new T.Group();spin.position.set(0,140,-950);g.add(spin);
      const dish=new T.Mesh(new T.SphereGeometry(70,20,10,0,Math.PI*2,0,1.1),new T.MeshStandardMaterial({color:0xdddddd,side:T.DoubleSide,metalness:.3}));dish.rotation.x=-Math.PI/2.4;spin.add(dish);
      for(let i=0;i<5;i++){const l=sprite(GLOW.orange,46);l.position.set(i%2?60:-60,i%2?-60:60,-300-i*150);g.add(l);blinkers.push({s:l,phase:i*.3,base:46,slow:true});}
      coll.push({t:'sphere',c:new T.Vector3(0,0,-600),r:60},{t:'sphere',c:new T.Vector3(0,0,-950),r:120});
    }else if(style==='rock'){
      const geo=new T.DodecahedronGeometry(1,2),pos=geo.attributes.position,r=rng(seed);
      const key=(x,y,z)=>Math.round(x*100)+','+Math.round(y*100)+','+Math.round(z*100),cache={};
      for(let i=0;i<pos.count;i++){const k=key(pos.getX(i),pos.getY(i),pos.getZ(i));const f=cache[k]??(cache[k]=.82+r()*.3);pos.setXYZ(i,pos.getX(i)*f,pos.getY(i)*f,pos.getZ(i)*f);}
      geo.computeVertexNormals();
      const rock=new T.Mesh(geo,new T.MeshStandardMaterial({color:0x5a4c44,roughness:1,flatShading:true}));rock.scale.set(300,260,300);rock.position.z=-420;g.add(rock);
      coll.push({t:'sphere',c:new T.Vector3(0,0,-420),r:300});
      const neon=[0xff3ea5,0x9c6bff,0x3ee8ff];
      for(let i=0;i<12;i++){const a=r()*6.28,b=r()*1.2-.6,p=new T.Vector3(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b)).multiplyScalar(330);p.z-=420;
        const box=new T.Mesh(new T.BoxGeometry(40+r()*50,20+r()*20,30+r()*40),new T.MeshBasicMaterial({color:neon[i%3]}));box.position.copy(p);box.lookAt(0,0,-420);g.add(box);}
      for(let i=0;i<6;i++){const l=sprite(GLOW.red,60);l.position.set(Math.cos(i)*200,Math.sin(i)*200,-200);g.add(l);blinkers.push({s:l,phase:i*.4,base:60});}
    }else{
      const needle=new T.Mesh(new T.CylinderGeometry(18,34,1400,16),m);needle.rotation.x=Math.PI/2;needle.position.z=-900;g.add(needle);
      for(let k=0;k<12;k++)coll.push({t:'sphere',c:new T.Vector3(0,0,-260-k*110),r:42});
      const ringM=new T.MeshStandardMaterial({color:0xeaf6ff,metalness:.6,roughness:.3,emissive:0x2ad8ff,emissiveIntensity:.25});
      spin=new T.Group();g.add(spin);
      [[-420,240],[-720,300],[-1020,200]].forEach(([z,R])=>{const t=new T.Mesh(new T.TorusGeometry(R,16,10,64),ringM);t.position.z=z;spin.add(t);coll.push({t:'torus',R,r:16,z});
        for(let i=0;i<3;i++){const sp=new T.Mesh(new T.BoxGeometry(R,8,8),darkM);sp.position.set(Math.cos(i*2.09)*R/2,Math.sin(i*2.09)*R/2,z);sp.rotation.z=i*2.09;spin.add(sp);}});
      const tip=sprite(GLOW.blue,120);tip.position.z=-1620;g.add(tip);blinkers.push({s:tip,phase:0,base:120,slow:true});
    }
    return {group:g,coll,spin};
  }

  // ---------- Rocks ----------
  function rockGeo(seed,detail=1){
    const geo=new T.DodecahedronGeometry(1,detail),pos=geo.attributes.position,r=rng(seed),cache={};
    for(let i=0;i<pos.count;i++){const k=Math.round(pos.getX(i)*50)+','+Math.round(pos.getY(i)*50)+','+Math.round(pos.getZ(i)*50);const f=cache[k]??(cache[k]=.75+r()*.45);pos.setXYZ(i,pos.getX(i)*f,pos.getY(i)*f,pos.getZ(i)*f);}
    geo.computeVertexNormals();return geo;
  }
  const veinTex=tex(128,128,(g,w,h)=>{g.fillStyle='#4a3f38';g.fillRect(0,0,w,h);const r=rng(9);g.strokeStyle='#ffae3a';g.lineWidth=3;for(let i=0;i<10;i++){let x=r()*w,y=r()*h;g.beginPath();g.moveTo(x,y);for(let k=0;k<5;k++){x+=(r()-.5)*40;y+=(r()-.5)*40;g.lineTo(x,y);}g.stroke();}});
  const veinEm=tex(128,128,(g,w,h)=>{g.fillStyle='#000';g.fillRect(0,0,w,h);const r=rng(9);g.strokeStyle='#ff9a2a';g.lineWidth=3;for(let i=0;i<10;i++){let x=r()*w,y=r()*h;g.beginPath();g.moveTo(x,y);for(let k=0;k<5;k++){x+=(r()-.5)*40;y+=(r()-.5)*40;g.lineTo(x,y);}g.stroke();}});
  const mineMat=new T.MeshStandardMaterial({map:veinTex,emissive:0xffffff,emissiveMap:veinEm,emissiveIntensity:1,roughness:.9,flatShading:true});

  // ---------- Points of interest ----------
  function makePoi(id){
    const g=new T.Group(),anim=[];const coll=[];
    if(id==='probe'){
      const body=new T.Mesh(new T.CylinderGeometry(12,12,40,12),new T.MeshStandardMaterial({color:0xb8a27a,metalness:.7,roughness:.4}));body.rotation.x=Math.PI/2;g.add(body);
      const dish=new T.Mesh(new T.SphereGeometry(26,16,8,0,Math.PI*2,0,1),new T.MeshStandardMaterial({color:0xdddddd,side:T.DoubleSide}));dish.position.z=30;dish.rotation.x=Math.PI/2;g.add(dish);
      const pm=new T.MeshStandardMaterial({color:0x2a3d8a,metalness:.6,roughness:.3,emissive:0x101a40});
      for(const s of [-1,1]){const p=new T.Mesh(new T.BoxGeometry(70,1,22),pm);p.position.x=s*50;g.add(p);}
      const l=sprite(GLOW.red,30);l.position.y=16;g.add(l);blinkers.push({s:l,phase:0,base:30,slow:true});
      anim.push(dt=>{g.rotation.z+=dt*.15;g.rotation.y+=dt*.05;});coll.push({c:new T.Vector3(),r:60});
    }else if(id==='pulsar'){
      const core=new T.Mesh(new T.SphereGeometry(120,24,16),new T.MeshBasicMaterial({color:0xe8f3ff}));g.add(core);g.add(sprite(GLOW.blue,2400));
      const beams=new T.Group();g.add(beams);
      const bm=new T.MeshBasicMaterial({color:0x9cc8ff,transparent:true,opacity:.22,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
      for(const s of [1,-1]){const c=new T.Mesh(new T.ConeGeometry(600,9000,24,1,true),bm);c.position.y=s*4500;c.rotation.x=s>0?Math.PI:0;beams.add(c);}
      beams.rotation.z=.5;anim.push(dt=>{beams.rotation.y+=dt*1.6;});coll.push({c:new T.Vector3(),r:180});
    }else if(id==='hulk'){
      const hm=new T.MeshStandardMaterial({color:0x5a5f66,metalness:.6,roughness:.6,map:panelTex(0x5a5f66,77)});hm.map.repeat.set(8,2);hm.map.wrapS=hm.map.wrapT=T.RepeatWrapping;
      const parts=[[0,0,0,220,160,700,0],[40,-30,-780,200,140,620,.25],[-60,20,760,180,180,520,-.3]];
      for(const [x,y,z,w,h,l,rz] of parts){const b=new T.Mesh(new T.BoxGeometry(w,h,l),hm);b.position.set(x,y,z);b.rotation.set(rz*.4,rz,rz);g.add(b);for(let k=-1;k<=1;k++)coll.push({c:new T.Vector3(x,y,z+k*l/3),r:Math.max(w,h)*.7});}
      const fin=new T.Mesh(new T.BoxGeometry(20,420,260),hm);fin.position.set(0,260,-200);fin.rotation.z=.4;g.add(fin);
      for(let i=0;i<8;i++){const s=sprite(i%2?GLOW.orange:GLOW.blue,50);s.position.set((i%3-1)*90,(i%2?1:-1)*70,-900+i*230);g.add(s);blinkers.push({s,phase:i*.37,base:50});}
    }else{
      const nuc=new T.Mesh(rockGeo(31,1),new T.MeshStandardMaterial({color:0xe6f4ff,roughness:.7,flatShading:true,emissive:0x1a3040}));nuc.scale.set(380,300,340);g.add(nuc);
      const tail=new T.Group();g.add(tail);g.userData.tail=tail;
      for(let i=0;i<10;i++){const s=sprite(GLOW.blue,1800+i*900);s.material.opacity=.5-i*.04;s.position.set(0,0,i*1400);tail.add(s);}
      anim.push(dt=>{nuc.rotation.y+=dt*.04;});coll.push({c:new T.Vector3(),r:400});
    }
    return {group:g,anim,coll};
  }

  // ---------- Build each system ----------
  const WORLD={},stationObj={},rocks={},mines={},poiObj={};
  for(const [sid,L] of Object.entries(LAYOUT)){
    const grp=new T.Group();grp.visible=false;scene.add(grp);
    const w={id:sid,group:grp,sun:V(L.sun).normalize(),star:L.star,jumps:{},arrive:V(L.arrive),
      planet:{pos:V(L.planet.pos),r:L.planet.r},stations:{},pois:{},anim:[]};
    for(const [k,d] of Object.entries(L.jumps))w.jumps[k]=V(d).normalize();
    const P=L.planet,seg=low?40:64;
    const pl=new T.Mesh(new T.SphereGeometry(P.r,seg,seg*.75|0),new T.MeshStandardMaterial({map:planetTex(P.kind,P.seed),roughness:.9}));pl.position.copy(w.planet.pos);pl.rotation.z=.2;grp.add(pl);
    const at=new T.Mesh(new T.SphereGeometry(P.r*1.045,seg,seg*.75|0),new T.MeshBasicMaterial({color:P.atm,transparent:true,opacity:.18,side:T.BackSide,blending:T.AdditiveBlending,depthWrite:false}));at.position.copy(pl.position);grp.add(at);
    if(P.kind==='ocean'){const cl=new T.Mesh(new T.SphereGeometry(P.r*1.012,seg,seg*.75|0),new T.MeshLambertMaterial({map:cloudTex(),transparent:true,depthWrite:false}));cl.position.copy(pl.position);grp.add(cl);w.anim.push(dt=>{cl.rotation.y+=dt*.004;});}
    if(P.moon){const mo=new T.Mesh(new T.SphereGeometry(P.moon.r,32,24),new T.MeshStandardMaterial({color:0x9a958c,roughness:1,map:planetTex('ice',P.seed+3)}));mo.material.color.setHex(0x8a8680);mo.position.copy(V(P.moon.pos));grp.add(mo);}
    if(P.rings){const rg=ringMesh(P);rg.position.copy(pl.position);grp.add(rg);}
    if(P.aurora){const am=new T.MeshBasicMaterial({color:0x5dffb0,transparent:true,opacity:.18,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
      for(const s of [1,-1]){const t=new T.Mesh(new T.TorusGeometry(P.r*.42,P.r*.05,8,64),am);t.position.copy(pl.position);t.position.y+=s*P.r*.92;t.rotation.x=Math.PI/2;grp.add(t);w.anim.push((dt,tt)=>{am.opacity=.13+.07*Math.sin(tt*.8);});}}
    // Stations
    let si=0;
    for(const [id,S] of Object.entries(L.stations)){
      const st=G.station(id),built=makeStation(st.style,sid.length*31+si++),g=built.group,pos=V(S.pos),face=V(S.face).normalize();
      g.position.copy(pos);g.quaternion.setFromUnitVectors(Z,face);grp.add(g);g.updateMatrixWorld(true);
      w.stations[id]={pos,face};
      stationObj[id]={group:g,sys:sid,spin:built.spin,coll:built.coll,bay:pos.clone().addScaledVector(face,240),inv:new T.Matrix4().copy(g.matrixWorld).invert(),q:g.quaternion.clone(),pos,face};
    }
    // Rocks: instanced for scenery, separate meshes for mineable veins.
    const R=L.rocks,center=V(L.stations[R.around].pos),r=rng(sid.length*97+5),n=low?Math.round(R.n*.55):R.n;
    const det=R.n>200?0:1,geos=[rockGeo(1,det),rockGeo(2,det),rockGeo(3,1)],mat=new T.MeshStandardMaterial({color:R.color,roughness:1,flatShading:true});
    const counts=[0,0,0],items=[],dummy=new T.Object3D();
    const place=()=>{if(R.belt){const a=r()*6.283,d=R.min+r()*(R.max-R.min);return new T.Vector3(center.x+Math.cos(a)*d,center.y-1500+(r()-.5)*1600,center.z-5000+Math.sin(a)*d*.8);}
      const d=R.min+r()*(R.max-R.min),a=r()*6.283,b=(r()-.5)*1.4;return new T.Vector3(center.x+Math.cos(a)*d,center.y+Math.sin(b)*d*.5,center.z+Math.sin(a)*d);};
    const bays=Object.values(stationObj).filter(o=>o.sys===sid);
    const clear=p=>bays.every(o=>p.distanceTo(o.pos)>1400&&p.distanceTo(o.bay.clone().addScaledVector(o.face,800))>900);
    for(let i=0;i<n;i++){let p=place();while(!clear(p))p=place();const big=R.belt&&r()<.08,sc=big?120+r()*200:10+r()*50;items.push({p,sc,k:i%3,sy:.6+r()*.6,sz:.7+r()*.5,rx:r()*6,ry:r()*6});counts[i%3]++;}
    const inst=geos.map((g,k)=>new T.InstancedMesh(g,mat,counts[k]));const idx=[0,0,0];
    rocks[sid]=[];
    for(const it of items){dummy.position.copy(it.p);dummy.rotation.set(it.rx,it.ry,0);dummy.scale.set(it.sc,it.sc*it.sy,it.sc*it.sz);dummy.updateMatrix();inst[it.k].setMatrixAt(idx[it.k]++,dummy.matrix);rocks[sid].push({x:it.p.x,y:it.p.y,z:it.p.z,r:it.sc*1.05});}
    for(const m of inst){m.instanceMatrix.needsUpdate=true;grp.add(m);}
    mines[sid]=[];
    for(let i=0;i<R.mine;i++){let p=place();while(!clear(p))p=place();const sc=24+r()*30,m=new T.Mesh(geos[i%3],mineMat);m.position.copy(p);m.scale.set(sc,sc*.8,sc*.9);m.rotation.set(r()*6,r()*6,0);
      m.userData={hp:100,r:sc,seed:(sid.length*1000+i*7919)>>>0,alive:true,spin:(r()-.5)*.3};grp.add(m);mines[sid].push(m);}
    // Points of interest
    for(const [id,p] of Object.entries(L.pois)){const o=makePoi(id);o.group.position.copy(V(p));grp.add(o.group);w.pois[id]=o.group.position;poiObj[id]=o;for(const a of o.anim)w.anim.push(a);
      if(o.group.userData.tail){o.group.userData.tail.lookAt(o.group.position.clone().addScaledVector(w.sun,-1e5));o.group.userData.tail.rotateY(Math.PI);}}
    // Jump beacons in the sky
    jumpStars[sid]={};
    for(const [to,d] of Object.entries(w.jumps)){const s=sprite(GLOW.white,5e4,LAYOUT[to].star);s.position.copy(d).multiplyScalar(1.2e6);s.visible=false;sky.add(s);jumpStars[sid][to]=s;}
    WORLD[sid]=w;
  }

  // ---------- Ship models (forward is -z) ----------
  const SHIP_STYLE={
    kiuru:{hull:0xe9edf2,trim:0xff9a2a,len:22,wid:16},muuli:{hull:0x9aa0a8,trim:0xffcf3a,len:30,wid:20},
    haukka:{hull:0x2c3340,trim:0xff4b3a,len:20,wid:22},kotka:{hull:0xf4f7fb,trim:0x3aa0ff,len:28,wid:14},
    pirate:{hull:0x3a2422,trim:0xff3a2a,len:20,wid:20},police:{hull:0xf0f4ff,trim:0x2a7bff,len:22,wid:18}};
  function shipModel(kind){
    const S=SHIP_STYLE[kind]||SHIP_STYLE.kiuru,g=new T.Group();
    const hm=new T.MeshStandardMaterial({color:S.hull,metalness:.55,roughness:.4}),tm=new T.MeshStandardMaterial({color:S.trim,metalness:.3,roughness:.5,emissive:S.trim,emissiveIntensity:.25});
    const L=S.len,Wd=S.wid,dk=new T.MeshStandardMaterial({color:0x22262e,metalness:.7,roughness:.4});
    const body=new T.Mesh(new T.BoxGeometry(Wd*.42,Wd*.24,L*.62),hm);body.position.z=L*.06;g.add(body);
    const nose=new T.Mesh(new T.ConeGeometry(Wd*.21,L*.36,4),hm);nose.rotation.x=-Math.PI/2;nose.rotation.y=Math.PI/4;nose.scale.set(1,1,.58);nose.position.z=-L*.43;g.add(nose);
    const block=new T.Mesh(new T.BoxGeometry(Wd*.56,Wd*.3,L*.16),dk);block.position.z=L*.4;g.add(block);
    if(kind==='muuli'){const box=new T.Mesh(new T.BoxGeometry(Wd*.8,Wd*.5,L*.5),hm);box.position.z=L*.08;g.add(box);
      for(const s of [-1,1]){const pod=new T.Mesh(new T.BoxGeometry(Wd*.26,Wd*.3,L*.42),tm);pod.position.set(s*Wd*.54,0,L*.1);g.add(pod);}}
    for(const s of [-1,1]){const wing=new T.Mesh(new T.BoxGeometry(Wd*.5,1.2,L*.34),hm);wing.position.set(s*Wd*.34,-Wd*.04,L*.2);wing.rotation.y=s*.42;g.add(wing);
      const tip=new T.Mesh(new T.BoxGeometry(1.6,kind==='haukka'||kind==='pirate'?Wd*.3:Wd*.12,L*.26),tm);tip.position.set(s*Wd*.56,0,L*.28);if(kind==='haukka'||kind==='pirate')tip.rotation.z=s*.5;g.add(tip);
      const stripe=new T.Mesh(new T.BoxGeometry(Wd*.06,Wd*.25,L*.5),tm);stripe.position.set(s*Wd*.2,0,L*.02);g.add(stripe);}
    const cock=new T.Mesh(new T.SphereGeometry(Wd*.15,12,8),new T.MeshStandardMaterial({color:0x0b1a2e,metalness:.9,roughness:.1,emissive:0x0a2a4a}));cock.scale.set(1,.7,2);cock.position.set(0,Wd*.13,-L*.12);g.add(cock);
    if(kind==='kotka'){const dish=new T.Mesh(new T.CylinderGeometry(Wd*.3,Wd*.3,1,16),tm);dish.position.set(0,Wd*.22,L*.12);g.add(dish);}
    if(kind==='police'){const bar=new T.Mesh(new T.BoxGeometry(Wd*.5,1.2,2),new T.MeshBasicMaterial({color:0x4aa3ff}));bar.position.set(0,Wd*.2,0);g.add(bar);}
    const nozM=new T.MeshBasicMaterial({color:kind==='pirate'?0xff5a3a:0xffb070});
    const engines=[];
    for(const s of (kind==='muuli'?[-1,0,1]:[-1,1])){const n=new T.Mesh(new T.CircleGeometry(Wd*.08,12),nozM);n.position.set(s*Wd*.17,0,L*.485);g.add(n);const e=sprite(kind==='pirate'?GLOW.red:GLOW.orange,Wd*.6);e.position.set(s*Wd*.17,0,L*.5);g.add(e);engines.push(e);}
    g.userData.engines=engines;g.userData.radius=Math.max(L,Wd)*.6;
    return g;
  }

  // ---------- System switch and per-frame scenery animation ----------
  let current=null;
  function setSystem(id){
    current=id;const w=WORLD[id];
    for(const k in WORLD){WORLD[k].group.visible=k===id;for(const to in jumpStars[k])jumpStars[k][to].visible=k===id;}
    sunL.position.copy(w.sun);sunL.color.setHex(w.star);sunSprite.material.color.setHex(w.star);sunSprite.position.copy(w.sun).multiplyScalar(9e5);sunCore.position.copy(sunSprite.position);
    nebMat.map=nebulaTex(id);nebMat.needsUpdate=true;
    for(const m of mines[id]){m.visible=true;m.userData.alive=true;m.userData.hp=100;}
  }
  let tt=0;
  function animate(dt){
    tt+=dt;const w=WORLD[current];if(!w)return;
    for(const id in stationObj){const o=stationObj[id];if(o.sys===current&&o.spin)o.spin.rotation.z+=dt*.1;}
    for(const m of mines[current])if(m.userData.alive)m.rotation.y+=m.userData.spin*dt;
    for(const f of w.anim)f(dt,tt);
    for(const b of blinkers){const k=b.slow?(Math.sin(tt*2+b.phase*6)>.6?1:.15):(((tt*1.2-b.phase)%1+1)%1<.25?1:.25);b.s.scale.set(b.base*k,b.base*k,1);}
  }
  return {scene,sky,WORLD,stationObj,rocks,mines,poiObj,GLOW,sprite,shipModel,setSystem,animate,sunL,amb};
}
