'use strict';
(() => {
 const byId=id=>document.getElementById(id);
 const canvas=byId('video-canvas'),ctx=canvas.getContext('2d');
 const result=byId('video-result'), download=byId('video-download'), status=byId('video-status'),progress=byId('video-progress');
 const preview=byId('video-preview'),exp=byId('video-export'),cancel=byId('video-cancel');
 const settings=['film-speed','sound-file','sound-clear','road-detail','mid-vehicle','long-vehicle','sat-detail','flight-color','flight-km','video-title','video-subtitle','video-speed','video-res','video-photos'].map(byId);
 const mode={busy:false,cancel:false};
 let data=[], landRings=[], objectURL=null, landReady;
 let satellite=null;
 const ready=Promise.resolve(window.earthLayer).then(layer=>{satellite=layer;if(!mode.busy)drawCover();});
 const palette=['#ffdc46','#fc6792','#55ffcb','#ad91ff','#73deff'];
 const filmFont='JaapokkiEnchance';
 const fontReady=document.fonts?document.fonts.load('400 30px '+filmFont).catch(()=>[]):Promise.resolve([]);
 const C={ink:'#183e38',deep:'#112d2b',paper:'#f8f5ed',land:'#cfdbbe',sea:'#204a50',warm:'#f18a5a',muted:'#b9c8be',white:'#fffdf5'};
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const ease=x=>x*x*(3-2*x);
 const entries=()=>[...data];
 const validCoord=t=>t.lat!==null&&t.lng!==null&&Number.isFinite(t.lat)&&Number.isFinite(t.lng);
 // Natural Earth 1:10m Admin 0, VNM. Share the geometry with the opening shot.
 let vietnamBorders,vietnamRings;
 function insideRing({lng:x,lat:y},ring){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
   const [a,b]=ring[i],[c,d]=ring[j];
   if((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))inside=!inside;
  }
  return inside;
 }
 async function vietnamStops(rows){
  const needsBorder=p=>!p.country&&validCoord(p)&&p.lat>=8&&p.lat<=24&&p.lng>=102&&p.lng<=110;
  if(!vietnamBorders){
   try{
    const response=await fetch('./vietnam.json');
    if(response.ok){
     vietnamBorders=await response.json();
     vietnamRings=vietnamBorders.flat().map(ring=>ring.map(([lng,lat])=>unit(lng,lat)));
    }
   }catch{/* A missing boundary file must not block the film. */}
  }
  const known=new Map();
  return rows.map(p=>{
   if(PlaceSearch.vietnamIsland(p))return true;
   if(p.country)return p.country.toUpperCase()==='VN';
   if(!needsBorder(p)||!vietnamBorders)return false;
   const key=p.lat+','+p.lng;
   if(!known.has(key))known.set(key,vietnamBorders.some(([outer,...holes])=>
    insideRing(p,outer)&&!holes.some(hole=>insideRing(p,hole))));
   return known.get(key);
  });
 }
 const demo=[
  ['Bến Thành',10.7725,106.6981],['Nhà thờ Đức Bà',10.7798,106.699],['Thảo Cầm Viên',10.787,106.7059],['Đà Nẵng',16.06778,108.22083],['Tokyo',35.68,139.69]
 ].map(([place,lat,lng],i)=>({place,province:['TP.HCM','TP.HCM','TP.HCM','Đà Nẵng','Tokyo'][i],lat,lng,date:'2026-0'+(i+1)+'-15',photos:[],sample:true}));
 function decodeLand(t){
  const arcs=t.arcs.map(arc=>{let x=0,y=0;return arc.map(([dx,dy])=>{x+=dx;y+=dy;return [x*t.transform.scale[0]+t.transform.translate[0],y*t.transform.scale[1]+t.transform.translate[1]];});});
  function ring(ids){let out=[];for(const i of ids){let a=i<0?[...arcs[~i]].reverse():arcs[i];out.push(...(out.length?a.slice(1):a));}return out;}
  const polys=[];function geom(g){if(g.type==='GeometryCollection')g.geometries.forEach(geom);else if(g.type==='Polygon')polys.push(g.arcs.map(ring));else if(g.type==='MultiPolygon')g.arcs.forEach(p=>polys.push(p.map(ring)));}
  geom(t.objects.land);return polys;
 }
 landReady=fetch('./land-110m.json').then(r=>{if(!r.ok)throw Error('Map unavailable');return r.json();}).then(t=>{landRings=decodeLand(t).map(poly=>poly.map(ring=>ring.map(([x,y])=>unit(x,y))));if(!mode.busy)drawCover();}).catch(()=>{});
 function roundRect(x,y,w,h,r=18){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
 function font(px){ctx.font='400 '+px+'px '+filmFont+', RecapSans, sans-serif';}
 const filmText=value=>String(value??'').toLocaleUpperCase('vi');
 function txt(str,x,y,px,color=C.white,max=660){
  font(px);ctx.fillStyle=color;ctx.textAlign='left';ctx.textBaseline='alphabetic';
  let s=filmText(str);
  if(ctx.measureText(s).width>max){
   while(s.length>1&&ctx.measureText(s+'…').width>max)s=s.slice(0,-1);
   s+='…';
  }
  ctx.fillText(s,x,y);
 }
 function bg(){const g=ctx.createLinearGradient(0,0,720,1280);g.addColorStop(0,C.ink);g.addColorStop(1,C.deep);ctx.fillStyle=g;ctx.fillRect(0,0,720,1280);}

 const rad=Math.PI/180, tau=2*Math.PI;
 function unit(lon,lat){
  const c=Math.cos(lat*rad);
  return [c*Math.sin(lon*rad),Math.sin(lat*rad),c*Math.cos(lon*rad)];
 }
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 function leg(a,b){
  const angle=Math.acos(clamp(dot(a,b),-1,1));
  let tangent=b.map((v,i)=>v-a[i]*Math.cos(angle));
  if(Math.hypot(...tangent)<1e-8)tangent=Math.abs(a[1])<.9?[a[2],0,-a[0]]:[0,a[2],-a[1]];
  const d=Math.hypot(...tangent);
  return t=>a.map((v,i)=>v*Math.cos(angle*t)+tangent[i]/d*Math.sin(angle*t));
 }
 const grid=[];
 for(let lon=0;lon<360;lon+=15)grid.push(Array.from({length:91},(_,i)=>unit(lon,i*2-90)));
 for(let lat=-75;lat<=75;lat+=15)grid.push(Array.from({length:181},(_,i)=>unit(i*2,lat)));
 function pointFrame(rows){
  const mid=byId('mid-vehicle').value,long=byId('long-vehicle').value;
  const stops=[];
  rows.forEach((p,i)=>{
   if(!validCoord(p))return;
   const v=unit(p.lng,p.lat),prev=i&&validCoord(rows[i-1])?stops.at(-1):null;
   const angle=prev?Math.acos(clamp(dot(prev.v,v),-1,1)):0;
   // Classify before routing so a detour cannot change the vehicle.
   const km=6371*angle;
   const meters=Math.round(km*1000);
   const car=!!prev&&(meters<20000||(meters<=90000?mid:long)==='car');
   stops.push({v,i,p,prev,km,car,color:byId('flight-color').value||palette[(stops.length+4)%5],path:prev?leg(prev.v,v):null});
  });
  const slots=Orb.lanes(rows.map(p=>validCoord(p)?[p.lat,p.lng]:null));
  const indexed=new Map(stops.map(s=>[s.i,s]));
  slots.forEach(lane=>{indexed.get(lane.index+1).lane=lane;});
  return stops;
 }
 function disk(x,y,r,color){
  ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=color;ctx.fill();
 }
 function globeSurface(right,north,front,R,cy){
  const halo=ctx.createRadialGradient(0,0,R-1,0,0,R+38);
  halo.addColorStop(0,'#86f5e653');halo.addColorStop(1,'#86f5e600');
  disk(0,0,R+38,halo);
  const textured=satellite?.(ctx,right,north,front,R,cy);
  if(!textured){
  disk(0,0,R,'#17626c');
  ctx.save();ctx.clip();
  ctx.fillStyle='#c9ddb3';
  for(const poly of landRings){
   ctx.beginPath();
   for(const ring of poly){
    if(!ring.some(v=>dot(v,front)>0))continue;
    // Clamp the far side of coastlines to the globe's rim.
    let winding=0,px=0,py=0;
    for(const v of ring){
     const x=dot(v,right),y=-dot(v,north);
     const back=dot(v,front)<0;
     if(py<=0 && y>0 && px*y>py*x)winding++;
     if(py>0 && y<=0 && px*y<py*x)winding--;
     px=x;py=y;
     const k=back?R/Math.max(1e-9,Math.hypot(x,y)):R;
     ctx.lineTo(x*k,y*k);
    }
    ctx.closePath();
    // A ring containing the antipode wraps the entire limb once.
    if(winding<0){ctx.moveTo(R,0);ctx.arc(0,0,R,0,tau);ctx.closePath();}
   }
   ctx.fill('evenodd');
  }
  ctx.beginPath();
  for(const line of grid){
   let pen=false;
   for(const v of line){
    if(dot(v,front)<0){pen=false;continue;}
    const x=R*dot(v,right),y=-R*dot(v,north);
    if(pen)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    pen=true;
   }
  }
  ctx.lineWidth=1;ctx.strokeStyle='#ffffff30';ctx.stroke();
  const shade=ctx.createRadialGradient(-90,-100,14,0,0,R);
  shade.addColorStop(0,'#fffbe82b');shade.addColorStop(.58,'#0628320a');
  shade.addColorStop(.95,'#031f31a8');shade.addColorStop(1,'#5ac6bd66');
  disk(0,0,R,shade);ctx.restore();
  ctx.lineWidth=2;ctx.strokeStyle='#c1fff7a0';ctx.stroke();
  }
 }
 function coverImage(img,x,y,w,h){if(!img)return;const s=Math.max(w/img.naturalWidth,h/img.naturalHeight);const sw=w/s,sh=h/s;
  ctx.save();roundRect(x,y,w,h,22);ctx.clip();ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,x,y,w,h);ctx.restore();
 }
 function vietnamFlag(x,y){
  ctx.save();ctx.translate(x,y);
  ctx.shadowColor='#0009';ctx.shadowBlur=8;
  ctx.fillStyle='#da251d';ctx.fillRect(0,0,60,40);
  ctx.shadowBlur=0;ctx.strokeStyle='#ffffff66';ctx.lineWidth=1;ctx.strokeRect(0,0,60,40);
  ctx.beginPath();
  for(let i=0;i<10;i++){
   const angle=i*Math.PI/5-Math.PI/2,r=i%2?12*.381966:12;
   ctx.lineTo(30+r*Math.cos(angle),20+r*Math.sin(angle));
  }
  ctx.closePath();ctx.fillStyle='#ffff00';ctx.fill();ctx.restore();
 }
 function drawCredit(seconds=0){
  const label='BY BẢO DUY';
  const travel=smooth((seconds-2.05)/1.2);
  ctx.save();
  font(24);
  const startX=682-ctx.measureText(label).width/2;
  ctx.textAlign='center';ctx.textBaseline='alphabetic';
  if(travel>0){
   // Stay near the right edge until the credit clears the distance counter.
   const grow=smooth((travel-.32)/.68);
   const x=blend(startX,360,travel*travel),y=blend(49,640,travel);
   const pulse=Math.sin(Math.PI*smooth((seconds-3.03)/.55));
   const shade=ctx.createRadialGradient(360,640,75,360,640,360);
   shade.addColorStop(0,'rgba(1,9,23,'+(.73*grow)+')');shade.addColorStop(1,'#01091700');
   ctx.fillStyle=shade;ctx.fillRect(0,0,720,1280);
   ctx.translate(x,y);
   ctx.scale(1+grow*(2.14+.11*pulse),1+grow*(2.14+.11*pulse));
   const metrics=ctx.measureText(label);
   ctx.translate(0,grow*(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2);
  }else ctx.translate(startX,49);
  ctx.shadowColor='#031123';ctx.shadowBlur=6+travel*12;
  ctx.fillStyle='#ffe6aa';
  if(travel>0){
   const shine=300*smooth((seconds-3.12)/.84)-150;
   const gold=ctx.createLinearGradient(shine-48,0,shine+48,0);
   gold.addColorStop(0,'#ffe6aa');gold.addColorStop(.5,'#ffffff');gold.addColorStop(1,'#ffc463');
   ctx.fillStyle=gold;
  }
  ctx.fillText(label,0,0);
  ctx.restore();
  if(seconds<=3.15)return;
  const spread=smooth((seconds-3.15)/.56);
  ctx.save();ctx.translate(360,714);ctx.globalAlpha=spread;
  ctx.shadowColor='#ffc15e';ctx.shadowBlur=14;
  for(const side of [-1,1]){
   const line=ctx.createLinearGradient(0,0,side*184,0);
   line.addColorStop(0,'#ffe4a4');line.addColorStop(1,'#ffcb7200');
   ctx.strokeStyle=line;ctx.lineWidth=2;ctx.beginPath();
   ctx.moveTo(side*20,0);ctx.lineTo(side*(20+164*spread),0);ctx.stroke();
  }
  ctx.rotate(Math.PI/4);ctx.fillStyle='#ffdf94';ctx.fillRect(-6,-6,12,12);
  ctx.restore();
 }
 function drawCover(){
  if(mode.busy)return;
  ctx.setTransform(canvas.width/720,0,0,canvas.height/1280,0,0);
  Orb.sky(ctx,720,1280);centerText('DUY.  /  2026',640,36);
  drawCredit();
 }
 async function loadImages(rows){
  if(!byId('video-photos').checked)return rows.map(()=>null);
  return Promise.all(rows.map(t=>new Promise(resolve=>{if(!t.photos?.[0])return resolve(null);const img=new Image();let ended=false;const done=v=>{if(ended)return;ended=true;clearTimeout(timer);resolve(v);};const timer=setTimeout(()=>done(null),6000);img.onload=()=>done(img);img.onerror=()=>done(null);img.src=t.photos[0];})));
 }
 function smooth(t){return ease(clamp(t,0,1));}
 const blend=(a,b,t)=>a+(b-a)*t;
 const zoomTo=(a,b,t)=>Math.exp(blend(Math.log(a),Math.log(b),t));
 const kmFormat=new Intl.NumberFormat('vi-VN',{minimumFractionDigits:1,maximumFractionDigits:1});
 const shortFormat=new Intl.NumberFormat('vi-VN',{minimumFractionDigits:2,maximumFractionDigits:3});
 const amount=km=>(km>0&&km<1?shortFormat:kmFormat).format(km)+' km';
 function distanceAt(stop,progress){
  if(!stop)return 0;
  return stop.before+stop.km*clamp(progress,0,1);
 }
 const sphereRadius=324;
 function plan(stops,assets,rows){
  let total=0;
  for(const s of stops){
   s.before=total;
   total+=s.km;
   if(!s.prev)continue;
   if(!s.trail){
    const segments=clamp(Math.ceil(s.km/80),24,100);
    s.steps=Array.from({length:segments+1},(_,i)=>i/segments);
    s.trail=s.steps.map(u=>s.path(u));
   }
   const distance=Math.max(2,s.km);
   const near=assets.patches.some(a=>a.half<.1&&Math.abs(a.cx-s.p.lng*rad)<a.half&&Math.abs(a.cy-Math.asinh(Math.tan(s.p.lat*rad)))<a.half);
   s.radius=clamp(6371*(s.car?510:475)/distance,380,near||s.car?1600000:12500);
  }
  const avg=[0,1,2].map(k=>stops.reduce((v,s)=>v+s.v[k],0));
  const center=Math.hypot(...avg)>.01?avg.map(x=>x/Math.hypot(...avg)):stops[0]?.v||unit(106,15);
  let spread=.0005;
  for(const s of stops)for(const v of s.trail||[s.v]){
   spread=Math.max(spread,Math.acos(clamp(dot(center,v),-1,1)));
  }
  const radius=clamp(263/spread,325,assets.patches.length?950000:12000);
  const jump=stops[1]?.radius||1100;
  const initial=assets.patches.length?Math.max(jump,Math.min(155000,stops.length>1?jump*3:85000)):jump;
  const located=stops.filter(s=>s.km>.001).length;
  const legs=rows.length-1,home=rows[0];
  const returns=rows.slice(1).filter(p=>(validCoord(home)?p.lat===home.lat&&p.lng===home.lng:!validCoord(p)&&p.place===home.place)).length;
  const partial=stops.length<rows.length;
  return {center,radius:located?radius:sphereRadius,total,initial:located?initial:sphereRadius,legs,returns,located,partial,...assets};
 }
 function centerText(str,y,px,color='#fff',max=640){
  str=filmText(str);
  ctx.save();font(px);ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  ctx.lineWidth=Math.max(3,px*.105);ctx.strokeStyle='#041326d9';ctx.strokeText(str,360,y,max);ctx.fillStyle=color;ctx.fillText(str,360,y,max);ctx.restore();
 }
 function tag(name,x,y,active=false){
  ctx.save();font(26);const width=Math.min(346,ctx.measureText(filmText(name)).width+42);
  x=clamp(x-width/2,16,704-width);y=clamp(y,204,982);
  ctx.fillStyle='#061624e6';roundRect(x,y,width,51,14);ctx.fill();
  ctx.strokeStyle=active?'#ffdb77':'#ffffff47';ctx.lineWidth=2;ctx.stroke();
  txt(name,x+20,y+35,26,'white',width-40);ctx.restore();
  return [x,y,width];
 }
 // Work in scene time so scrubbing, playback and offline encoding agree.
 const vnCenter=unit(106.7,16),hanoi=unit(105.8542,21.0285),departAt=2.05;
 function glint(x,y,size,intensity){
  if(intensity<=0)return;
  ctx.save();ctx.translate(x,y);ctx.globalAlpha*=intensity;
  ctx.globalCompositeOperation='lighter';
  const halo=ctx.createRadialGradient(0,0,0,0,0,size);
  halo.addColorStop(0,'#fffde8');halo.addColorStop(.12,'#ffbe5eb0');
  halo.addColorStop(.4,'#ff701c40');halo.addColorStop(1,'#ff7d2000');
  disk(0,0,size,halo);
  ctx.scale(2.7,.065);disk(0,0,size,halo);
  ctx.restore();
 }
 // Sample the actual coastline. Derive every spark from its vertex and the
 // film clock so that seeking and exporting produce the same frame.
 function borderSparks(pos,time){
  const opacity=ctx.globalAlpha;
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(const ring of vietnamRings){
   for(let i=0;i<ring.length;i+=9){
    const v=ring[i],a=i*2.39996;
    const age=(time-.38-(23.4-Math.asin(v[1])/rad)*.057)/.74;
    if(age<0||age>1)continue;
    const [x,y]=pos(v),r=(25+i%83)*age;
    const dx=r*Math.cos(a),dy=r*Math.sin(a)-46*age*age;
    ctx.globalAlpha=opacity*(1-age)**1.4;
    ctx.strokeStyle=i%4?'#ffc257':'#fffce5';ctx.lineWidth=1.4+i%3;
    ctx.beginPath();ctx.moveTo(x+dx*.88,y+dy*.88);ctx.lineTo(x+dx,y+dy);ctx.stroke();
   }
  }
  ctx.restore();
  const [x,y]=pos(hanoi),pulse=smooth((time-.22)/1.04);
  if(pulse>0&&pulse<1){
   ctx.save();ctx.globalAlpha*=Math.sin(Math.PI*pulse)*(1-pulse);
   ctx.strokeStyle='#ffdd91';ctx.lineWidth=2;
   ctx.beginPath();ctx.arc(x,y,24+166*pulse,0,tau);ctx.stroke();ctx.restore();
  }
  glint(x,y,92,Math.sin(Math.PI*smooth((time-.17)/.78))**2);
 }
 function capitalMarker(pos,time){
  const [x,y]=pos(hanoi);
  ctx.save();ctx.translate(x,y);
  ctx.strokeStyle='#ffe299';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(18,0);ctx.lineTo(98,-38);ctx.lineTo(130,-38);ctx.stroke();
  ctx.textAlign='left';ctx.textBaseline='middle';
  for(const [label,size,dy,color] of [['Thủ đô',21,-57,'#ffe299'],['Hà Nội',34,-25,'#fff9ed']]){
   font(size);ctx.lineWidth=5;ctx.strokeStyle='#091627';ctx.fillStyle=color;
   ctx.strokeText(filmText(label),140,dy);ctx.fillText(filmText(label),140,dy);
  }
  disk(0,0,30+6*Math.sin(time*6),'#ffdc553c');
  disk(0,0,23,'#a81518');
  ctx.beginPath();
  for(let i=0;i<10;i++){
   const a=i*Math.PI/5-Math.PI/2,r=i%2?8:20;
   ctx.lineTo(r*Math.cos(a),r*Math.sin(a));
  }
  ctx.closePath();ctx.fillStyle='#ffe23e';ctx.fill();
  ctx.restore();
 }
 function highlightVietnam(pos,time){
  const alpha=1-smooth((time-1.9)/.55);
  if(!alpha||!vietnamRings)return;
  ctx.save();ctx.globalAlpha=alpha;
  ctx.fillStyle='#02102286';ctx.fillRect(0,0,720,1280);
  const outline=new Path2D();
  for(const ring of vietnamRings){
   for(let i=0;i<ring.length;i++){
    const [x,y]=pos(ring[i]);
    if(i===0)outline.moveTo(x,y);
    else outline.lineTo(x,y);
   }
   outline.closePath();
  }
  // Sweep from north to south, then hold the illuminated silhouette.
  const y=170+980*smooth(time/1.62);
  const light=ctx.createLinearGradient(0,y-330,0,y+85);
  for(const [stop,color] of [[0,'#e42721cb'],[.57,'#ff6026dc'],[.76,'#ffdf83'],[.81,'#fff6c6'],[1,'#dc392075']])
   light.addColorStop(stop,color);
  ctx.fillStyle=light;ctx.fill(outline,'evenodd');
  ctx.lineJoin='round';
  for(const [width,color] of [[15,'#ff782028'],[7,'#ffab3355'],[2.4,'#ffea9c']]){
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke(outline);
  }
  borderSparks(pos,time);
  for(const {name,lng,lat} of PlaceSearch.archipelagos){
   const [x,y]=pos(unit(lng,lat));
   disk(x,y,10,'#ffbb414a');disk(x,y,4,'#ffdf81');
   font(20);ctx.textAlign='center';ctx.fillStyle='#ffe4a1';
   ctx.fillText(filmText(name),x,y-16,138);
  }
  capitalMarker(pos,time);
  ctx.save();ctx.letterSpacing=(3+6*smooth(time/2))+'px';
  centerText('VIỆT NAM',1040,42,'#ffdf87');ctx.restore();
  ctx.restore();
 }
 function slipstream(angle,phase,color){
  const power=Math.sin(Math.PI*phase)**2;
  ctx.save();ctx.translate(360,636);ctx.rotate(angle);
  ctx.lineCap='round';
  for(let i=0;i<38;i++){
   const u=(i*.618034+phase*(1+i%3*.26))%1;
   const x=720-1440*u,y=(i%2?1:-1)*(130+(i*97)%335);
   ctx.globalAlpha=power*.38*Math.sin(Math.PI*u);
   ctx.strokeStyle=i%4?'#e1faff':color;
   ctx.lineWidth=1+i%3*.65;
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-power*(42+i%7*14),y);ctx.stroke();
  }
  ctx.restore();
 }
 function zoomLight(phase,direction){
  if(phase<=0||phase>=1)return;
  const strength=Math.sin(Math.PI*phase)**2;
  ctx.save();ctx.translate(360,636);
  ctx.lineWidth=1.6;
  for(let i=0;i<52;i++){
   const a=i*2.39996,d=(i*.618+phase*direction+1)%1;
   const r=235+d*485,x=Math.cos(a),y=Math.sin(a);
   const tip=r+(24+i%7*9)*strength;
   ctx.strokeStyle=i%5?'#b2eaff':'#ffda88';
   ctx.globalAlpha=.36*strength*Math.sin(d*Math.PI);
   ctx.beginPath();ctx.moveTo(x*r,y*r);ctx.lineTo(x*tip,y*tip);ctx.stroke();
  }
  ctx.restore();
 }
 function sceneryFor(row){
  if(row.scenery)return row.scenery;
  const name=normalize(row.place).replace(/[^a-z0-9]+/g,' ').trim();
  // Airport names take precedence over coastal cities and mountain ranges.
  if(/\b(san bay|cang hang khong|phi truong|airport|airfield|aeropuerto|aeroport|sb|tan son nhat|noi bai|lien khuong|phu bai|cat bi|chu lai|tho xuan|suvarnabhumi|changi|narita|haneda|incheon)\b/.test(name)
   || /^(sgn|han|dad|cxr|pqc|dli|hui|hph|vca|vdo|uih|tbb|vcs|vii|bmv|pxu|vdh|vcl|thd|din|vkg|cah|sin|bkk|icn|nrt|hnd|lhr|jfk|lax|cdg|hkg|kul)( t[1-4])?$/.test(name)
   || /\b(SGN|HAN|DAD|CXR|PQC|DLI|HUI|HPH|VCA|VDO)\b/.test(row.place))return 'airport';
  if(/^(nha|minh ve nha|nha minh|nha toi|home)$/.test(name))return 'home';
  if(/\b(nui|dinh ta xua|doi che|doi thong|deo|cao nguyen|mountain|mount|peak|fansipan|phan xi pang|ba na hills|langbiang|lang biang)\b/.test(name))return 'mountain';
  if(/^dao (?!tao\b)/.test(name)||/\b(bai bien|bai tam|bien|quan dao|dao ngoc|beach|island|ocean|vung tau|phu quoc|nha trang|mui ne|phan thiet|quy nhon|ha long|cat ba|con dao|ly son|my khe|ho tram|sam son|cua lo|cam ranh|cu lao cham|bali|phuket|maldives)\b/.test(name.replace(/\b(dien bien|bien hoa|long bien|bien phong)\b/g,'')))return 'beach';
  if(/\b(sa pa|sapa|da lat|moc chau|ha giang|tam dao|ba vi|ta xua|mang den|mu cang chai|himalaya|alps)\b/.test(name))return 'mountain';
  return 'city';
 }
 // Sample only the visible tail of the projected arc, even during deep zooms.
 function contrails(point,t,scale,color){
  const head=point(t),tail=[head];
  let length=0;
  for(let i=1;i<=34&&length<210;i++){
   const u=Math.max(0,t-i*.012),p=point(u),last=tail.at(-1);
   if(p[2]<=0)break;
   const step=Math.hypot(p[0]-last[0],p[1]-last[1]);
   if(step>.01){length+=step;tail.push(p);}
   if(!u)break;
  }
  if(length<12)return;
  ctx.save();
  const end=tail.at(-1),ink=ctx.createLinearGradient(...head.slice(0,2),...end.slice(0,2));
  ink.addColorStop(0,'#ffffff');ink.addColorStop(.38,color+'d0');ink.addColorStop(1,color+'00');
  ctx.strokeStyle=ink;ctx.lineWidth=2.7;
  for(const side of [-1,1]){
   ctx.beginPath();
   tail.forEach(([x,y],i)=>{
    const a=tail[Math.max(0,i-1)],b=tail[Math.min(i+1,tail.length-1)];
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
    const gap=scale*(13+13*i/tail.length)*side;
    ctx.lineTo(x-Math.sin(angle)*gap,y+Math.cos(angle)*gap);
   });
   ctx.stroke();
  }
  ctx.restore();
 }
 function vehicle(x,y,angle,car,color,scale=1){
  if(scale<=0)return;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.shadowColor='#000c';ctx.shadowBlur=12;ctx.shadowOffsetY=5;
  ctx.scale(scale,scale);
  if(car){
   ctx.fillStyle='#07152a';roundRect(-28,-17,56,34,12);ctx.fill();
   ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.fillStyle='#fff';roundRect(-25,-14,50,28,9);ctx.fill();
   ctx.fillStyle='#16445a';roundRect(-17,-12,29,24,6);ctx.fill();
   ctx.fillStyle=color;roundRect(-12,-11,15,22,4);ctx.fill();
   for(const dy of [-9,9]){disk(-24,dy,3,'#ff4b38');disk(23,dy,3,'#fffbb2');}
  }else{
   const hull=ctx.createLinearGradient(0,-37,0,37);
   for(const [u,c] of [[0,color],[.12,'#deefff'],[.48,'white'],[.6,'#bed7e7'],[.92,'#f5fbff'],[1,color]])hull.addColorStop(u,c);
   ctx.fillStyle=hull;ctx.fill(new Path2D('M42 0 Q42 -6 30 -6 L10 -7 -11 -37 -18 -37 -9 -6 -30 -4 -39 -15 -43 -15 -39 0 -43 15 -39 15 -30 4 -9 6 -18 37 -11 37 10 7 30 6 Q42 6 42 0'));
   ctx.shadowColor='transparent';
   ctx.fillStyle='#163550';ctx.fill(new Path2D('M30 -4 Q36 0 30 4 L34 4 Q40 0 34 -4Z'));
   for(const side of [-1,1]){
    ctx.fillStyle='#eff8ff';roundRect(-6,side*14-2.6,15,5.2,2.5);ctx.fill();
    disk(-14,side*36,2.4,side<0?'#ff6f68':'#50ffc6');
   }
   ctx.fillStyle=color;ctx.fillRect(-30,-3,20,6);
  }
  ctx.restore();
 }
 // Give the final shot the same reading time at every travel speed.
 const outro=4.2;
 const filmLength=(length,speed)=>(length-outro)/speed+outro;
 const sceneTime=(time,length,speed)=>Math.min(length,time*speed,length-filmLength(length,speed)+time);
 // Two inclined orbits converge on the compass north mark. The globe hides
 // the far half of each trail wherever its projection crosses the disk.
 function finaleOrbits(seconds,radius){
  if(seconds<1.32||radius>410)return;
  const q=clamp((seconds-1.32)/1.72,0,1);
  const settle=smooth((q-.5)/.5);
  const power=smooth(q/.22)*(1-smooth((seconds-3.03)/.48));
  ctx.save();ctx.translate(360,636);ctx.globalCompositeOperation='lighter';
  if(power>0)for(const side of [-1,1]){
   const tint=side>0?'#ffc368':'#7ae6ff';
   const angle=side*(.46+.16*q)*(1-settle),c=Math.cos(angle),s=Math.sin(angle);
   const tilt=blend(.32,Math.PI/2,settle),r=blend(349,301,settle);
   const head=-Math.PI/2-side*tau*(1-q)**1.35;
   let last;
   for(let i=72;i>=0;i--){
    const a=head-side*i*.051,u=r*Math.cos(a),v=r*Math.sin(a)*Math.sin(tilt);
    const x=c*u-s*v,y=s*u+c*v;
    if(Math.sin(a)<0&&Math.hypot(x,y)<radius){last=null;continue;}
    if(last){
     const weight=(1-i/73)**2;
     ctx.beginPath();ctx.moveTo(...last);ctx.lineTo(x,y);
     ctx.lineCap='round';ctx.strokeStyle=tint;
     ctx.globalAlpha=power*weight*.16;ctx.lineWidth=15*weight+2;ctx.stroke();
     ctx.globalAlpha=power*weight*.9;ctx.lineWidth=1+2.4*weight;ctx.stroke();
    }
    if(!i){
     ctx.globalAlpha=power;disk(x,y,5,'#fffefa');glint(x,y,48,.72);
    }
    last=[x,y];
   }
  }
  const burst=(seconds-3.01)/1.17;
  if(burst>0&&burst<1){
   ctx.translate(0,-301);ctx.globalAlpha=1;
   glint(0,0,135,Math.sin(Math.PI*smooth(burst/.54))**2);
   for(let i=0;i<86;i++){
    const a=i*2.39996,t=clamp((burst-i%5*.016)/.93,0,1);
    const r=(50+i*37%169)*(1-(1-t)**2);
    const x=r*Math.cos(a),y=.76*r*Math.sin(a)+94*t*t;
    ctx.globalAlpha=Math.sin(Math.PI*Math.sqrt(t))**2;
    ctx.strokeStyle=i%5?'#ffd77e':'#baf7ff';ctx.lineWidth=1.3+i%3;
    ctx.beginPath();ctx.moveTo(x*.92,y*.92-5*t);ctx.lineTo(x,y);ctx.stroke();
   }
  }
  ctx.restore();
 }
 function finishScene(info,subtitle,seconds,showKm,radius){
  const reveal=smooth(seconds/.95),orbit=smooth((seconds-1.55)/1.48);
  const gold='#ffe099',ivory='#fffaf0';
  ctx.save();
  ctx.textAlign='center';ctx.textBaseline='middle';
  function title(str,y,size,color,width=630){
   font(size);ctx.fillStyle=color;ctx.fillText(filmText(str),360,y,width);
  }
  ctx.fillStyle='rgba(1,10,25,'+(.22*reveal)+')';ctx.fillRect(0,0,720,1280);
  finaleOrbits(seconds,radius);
  // A thin compass dial traces the circumference as the camera settles.
  if(orbit>0){
   ctx.save();ctx.translate(360,636);ctx.globalAlpha=Math.min(1,orbit*6);
   const start=-Math.PI/2,angle=start+tau*orbit;
   ctx.lineWidth=2;ctx.strokeStyle='#ffdf9877';
   ctx.beginPath();ctx.arc(0,0,301,start,angle);ctx.stroke();
   for(let i=0;i<96*orbit;i++){
    const a=start+tau*i/96,x=Math.cos(a),y=Math.sin(a);
    ctx.strokeStyle=i%8?'#c6eeff65':gold;
    const r=i%8?314:324;
    ctx.beginPath();ctx.moveTo(x*309,y*309);ctx.lineTo(x*r,y*r);ctx.stroke();
   }
   ctx.translate(301*Math.cos(angle),301*Math.sin(angle));
   const flash=Math.sin(Math.PI*smooth((seconds-2.7)/.75));
   ctx.shadowColor='#ffb740';ctx.shadowBlur=18;
   disk(0,0,5+flash*5,ivory);
   ctx.scale(1+flash,1+flash);ctx.fillStyle=gold;
   ctx.beginPath();ctx.moveTo(0,-15);ctx.lineTo(3,-3);ctx.lineTo(21,0);ctx.lineTo(3,3);
   ctx.lineTo(0,15);ctx.lineTo(-3,3);ctx.lineTo(-21,0);ctx.lineTo(-3,-3);ctx.fill();
   ctx.restore();
  }
  ctx.globalAlpha=reveal;
  ctx.save();
  const compact=smooth((seconds-1.94)/.68);
  ctx.translate(360,170);ctx.scale(1-.25*compact,1-.25*compact);ctx.translate(-360,-170);
  title(showKm?(info.partial?'QUÃNG ĐƯỜNG ĐÃ XÁC ĐỊNH':'TỔNG QUÃNG ĐƯỜNG'):'TỔNG HÀNH TRÌNH',98,25,ivory);
  const value=showKm?amount(info.total):info.legs+' chặng';
  const shine=smooth((seconds-.45)/1.85)*980-130;
  const metal=ctx.createLinearGradient(shine-135,0,shine+135,36);
  metal.addColorStop(0,'#ffd177');metal.addColorStop(.5,'#fffdf3');metal.addColorStop(1,gold);
  ctx.globalAlpha=showKm?1:reveal;
  ctx.shadowBlur=15;ctx.shadowColor='#031123';
  title(value,174+29*reveal,49+56*reveal,metal);
  ctx.restore();
  const rise=smooth((seconds-1.18)/.78);
  ctx.globalAlpha=rise;
  const summary=info.returns&&info.legs===2*info.returns
   ?info.returns+' chuyến khứ hồi'+(showKm?'  ·  '+info.legs+' chặng':'')
   :showKm?info.legs+' chặng':'';
  if(summary)title(summary,1044+32*(1-rise),39,ivory);
  ctx.globalAlpha=smooth((seconds-1.68)/.75);
  if(subtitle)title(subtitle,summary?1118:1075,34,gold,614);
  ctx.restore();
 }
 // A map-aligned grid keeps short drives legible without detailed imagery.
 function localGrid(lon,my,scale,alpha){
  ctx.save();ctx.globalAlpha=alpha;
  const shade=ctx.createRadialGradient(360,636,0,360,636,720);
  shade.addColorStop(0,'#174452');shade.addColorStop(1,'#041425');
  ctx.fillStyle=shade;ctx.fillRect(0,0,720,1280);
  const level=Math.log2(scale/64),step=scale/2**Math.floor(level),mix=level-Math.floor(level);
  for(const [gap,weight] of [[step,1-mix],[step/2,mix]]){
   ctx.globalAlpha=alpha*weight;ctx.strokeStyle='#a5e9f539';ctx.lineWidth=1;
   ctx.beginPath();
   for(let x=(360-lon*scale)%gap;x<720;x+=gap){ctx.moveTo(x,0);ctx.lineTo(x,1280);}
   for(let y=(636+my*scale)%gap;y<1280;y+=gap){ctx.moveTo(0,y);ctx.lineTo(720,y);}
   ctx.stroke();
  }
  ctx.restore();
 }
 function frameAt(rows,images,stops,elapsed,duration,opt){
  const info=opt.scene,first=stops[0],intro=3.7;
  const end=intro+rows.length*duration,final=elapsed>=end;
  const index=clamp(Math.floor((elapsed-intro)/duration),0,rows.length-1);
  const local=clamp((elapsed-intro)/duration-index,0,1);
  const current=stops.find(s=>s.i===index),last=stops.filter(s=>s.i<=index).at(-1);
  const showKm=info.located>0&&byId('flight-km').checked;
  const schematic=!current||(index>0&&!current.prev);
  const moving=current?.prev&&current.km>.001;
  const climbs=moving&&(current.prev.radius||info.initial)>current.radius*8;
  // Keep the camera on the pin for the last part of each leg.
  const scenery=sceneryFor(rows[index]);
  const travelShare=scenery==='airport' ? .46 : .61;
  const travel=clamp(local/travelShare,0,1);
  const arrival=moving?(local-travelShare)/(1-travelShare):local;
  const presenting=!final&&arrival>0&&arrival<1;
  // On a large zoom-out, move slowly until the long route fits in view.
  const t=climbs?travel**3*(4-3*travel):smooth(travel);
  const lift=Math.sin(Math.PI*t);
  const enter=smooth(local/.15),leave=smooth((1-local)/.15);
  const arrived=last?.v||first?.v||info.center;
  const exit=smooth((elapsed-end)/1.92),collapse=smooth((elapsed-end-.48)/.89);
  const symbolic=schematic&&!final&&elapsed>=intro;
  const fading=final&&schematic?1-exit:symbolic?1:0;
  let focus=moving?current.path(t):arrived;
  let R=last?.radius||info.initial;
  if(elapsed<intro){
   const q=clamp((elapsed-departAt)/(intro-departAt),0,1);
   const start=2240+450*smooth(elapsed/departAt),target=schematic?sphereRadius:info.initial;
   const distant=dot(vnCenter,arrived)<.94;
   // Pull back before rotating to distant starts. Finish panning before street-level zoom.
   focus=leg(vnCenter,arrived)(smooth((q-.09)/.61));
   R=distant
    ?zoomTo(zoomTo(start,sphereRadius,smooth(q/.39)),target,smooth((q-.59)/.41))
    :zoomTo(start,target,smooth((q-.25)/.75));
  }else if(final){
   R=zoomTo(schematic?sphereRadius:R,273,exit);focus=leg(arrived,info.center)(exit);
  }else if(schematic){
   R=sphereRadius;
  }else if(moving){
   const start=current.prev.i>0&&!current.prev.prev?sphereRadius:current.prev.radius||info.initial;
   R=zoomTo(start,current.radius,smooth(local/.44));
   R*=1-.16*lift;
   const lead=current.path(clamp(t+Math.min(.18,150/(R*current.km/6371)),0,1));
   focus=leg(focus,lead)(.78*lift);
  }
  const spin=!stops.length?Math.max(0,elapsed-intro)*.095:0;
  const lon=Math.atan2(focus[0],focus[2])+spin,lat=Math.asin(clamp(focus[1],-1,1));
  const right=[Math.cos(lon),0,-Math.sin(lon)],north=[-Math.sin(lon)*Math.sin(lat),Math.cos(lat),-Math.cos(lon)*Math.sin(lat)],front=unit(lon/rad,lat/rad);
  const cy=636;
  ctx.setTransform(canvas.width/720,0,0,canvas.height/1280,0,0);
  const scale=Math.max(1,R*Math.cos(lat)),my=Math.asinh(Math.tan(lat));
  const layers=[];
  for(const p of info.patches){
   const side=2*p.half*scale,x=360+(p.cx-lon)*scale-side/2,y=cy+(my-p.cy)*scale-side/2;
   const coverage=Math.min(-x,-y,x+side-720,y+side-1280);
   if(coverage<=0||R<3800)continue;
   const alpha=smooth(coverage/235)*smooth((R-3800)/4300);
   if(alpha===1)layers.length=0;
   layers.push({img:p.img,x,y,side,alpha});
  }
  if(layers[0]?.alpha!==1){
   const gridAlpha=smooth((R-12500)/12500);
   if(gridAlpha<1){
    Orb.sky(ctx,720,1280);ctx.save();ctx.translate(360,cy);
    globeSurface(right,north,front,R,cy);ctx.restore();
   }
   if(gridAlpha>0)localGrid(lon,my,scale,gridAlpha);
  }
  for(const layer of layers){
   ctx.globalAlpha=layer.alpha;ctx.drawImage(layer.img,layer.x,layer.y,layer.side,layer.side);ctx.globalAlpha=1;
  }
  const gradient=ctx.createLinearGradient(0,0,0,1280);
  for(const [n,col] of [[0,'#031020da'],[.23,'#05162a12'],[.66,'#05162a09'],[1,'#030e1bea']])gradient.addColorStop(n,col);
  ctx.fillStyle=gradient;ctx.fillRect(0,0,720,1280);
  const pos=v=>[360+R*dot(v,right),cy-R*dot(v,north),dot(v,front)];
  if(elapsed<intro){
   highlightVietnam(pos,elapsed);
   zoomLight((elapsed-departAt)/(intro-departAt),R>info.initial?-1:1);
  }
  else if(final)zoomLight(exit,-1);
  else if(climbs)zoomLight(local/.44,-1);
  else if(moving&&!current.car&&travel<1){
   const a=pos(current.prev.v),b=pos(current.v);
   slipstream(Math.atan2(b[1]-a[1],b[0]-a[0]),travel,current.color);
  }
  function along(s,v,q){
   return Orb.bend(pos(v),pos(s.prev.v),pos(s.v),q,s.lane,s.car?'road':'flight');
  }
  if(elapsed<2.65){
   ctx.globalAlpha=1-smooth((elapsed-1.5)/1.15);
   const shine=900*smooth((elapsed-.08)/1.48)-90;
   const gold=ctx.createLinearGradient(shine-130,0,shine+130,46);
   gold.addColorStop(0,'#fff9ea');gold.addColorStop(.42,'#ffd075');
   gold.addColorStop(.54,'#ffffff');gold.addColorStop(1,'#fff9ea');
   centerText(opt.title,170+28*(1-smooth(elapsed/.65)),63,gold);
   centerText(opt.subtitle,1110,27,'#e5f6ff');
   ctx.globalAlpha=1;
  }
  const pinFade=smooth((elapsed-3.04)/.66);
  if(pinFade>0&&!symbolic&&collapse<1){
   ctx.save();ctx.globalAlpha=pinFade*(1-fading)*(1-collapse);ctx.lineCap=ctx.lineJoin='round';
   const seen=stops.filter(s=>s.i<=index);
   const pins=new Map();
   for(const s of seen){
    pins.set(s.p.lat+','+s.p.lng,s);
    if(!s.prev||s.km<.001)continue;
    const limit=s===current?t:1;
    const past=s!==current&&!final;
    ctx.save();
    if(past)ctx.globalAlpha*=s===current?.prev?0.42:0.24;
    let pen=false;ctx.beginPath();
    function vertex(v,u){
     const [x,y,z]=along(s,v,u);
     if(z<=0){pen=false;return;}
     if(pen)ctx.lineTo(x,y);else ctx.moveTo(x,y);pen=true;
    }
    for(let k=0;k<s.steps.length&&s.steps[k]<limit;k++)vertex(s.trail[k],s.steps[k]);
    vertex(s.path(limit),limit);
    if(s!==current&&s.lane.count>8){
     ctx.globalAlpha=Math.min(.42,5/s.lane.count)*(final||current?.lane?.count>8?1:.45)*pinFade*(1-fading)*(1-collapse);
     ctx.strokeStyle=byId('flight-color').value||(s.lane.direction>0?'#ffda72':'#62e6e0');
     ctx.lineWidth=1.8;ctx.stroke();ctx.restore();
     continue;
    }
    const width=s===current?6:clamp((s.car?68:145)/s.lane.count,1,4.5);
    if(s===current&&!final){
     ctx.save();ctx.strokeStyle=s.color;
     ctx.globalAlpha*=.13;ctx.lineWidth=22;ctx.stroke();
     ctx.globalAlpha*=2;ctx.lineWidth=12;ctx.stroke();
     ctx.restore();
    }
    ctx.strokeStyle='#07102390';ctx.lineWidth=width+3;ctx.stroke();
    ctx.strokeStyle=s.color;ctx.lineWidth=width;ctx.stroke();
    if(s===current&&!final){
     ctx.strokeStyle='#ffffffe0';ctx.lineWidth=1.7;ctx.stroke();
     if(!s.car&&R*s.km/6371<2800){
      pen=false;ctx.beginPath();vertex(s.path(t),t);
      for(let k=0;k<s.steps.length;k++)if(s.steps[k]>t)vertex(s.trail[k],s.steps[k]);
      ctx.globalAlpha*=.68*enter;ctx.setLineDash([5,12]);ctx.lineDashOffset=-elapsed*28;
      ctx.strokeStyle='#ffffff';ctx.lineWidth=2.5;ctx.stroke();
     }
    }
    ctx.restore();
   }
   for(const s of pins.values()){
    const [x,y,z]=pos(s.v);if(z<=0||x<0||x>720||y<0||y>1280)continue;
    if(presenting&&s===current)continue;
    disk(x,y,9,'white');disk(x,y,6,s.color);
    if(s===current||s===first){ctx.strokeStyle='#ffffffaa';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,15+5*Math.sin(elapsed*5),0,tau);ctx.stroke();}
   }
   // Fade the route behind the captions while preserving the central map.
   if(!final){
    const shade=ctx.createLinearGradient(0,0,0,1280);
    shade.addColorStop(0,'#031020ba');shade.addColorStop(.20,'#03102000');
    shade.addColorStop(.72,'#03102000');shade.addColorStop(.86,'#031020b8');
    shade.addColorStop(1,'#031020de');
    ctx.fillStyle=shade;ctx.fillRect(0,0,720,1280);
   }
   const labels=[],labeled=new Set();
   const aircraft=moving&&!final&&travel<1?along(current,current.path(t),t):null;
   if(current&&presenting){
    const [x,y]=pos(current.v);
    drawArrival(ctx,x,y,arrival,scenery);
   }
   if(final)ctx.globalAlpha*=1-smooth((elapsed-end)/.46);
   for(const s of new Set([last,last?.prev,first,...(final?seen:[])])){
    if(!s||labels.length>=5||(presenting&&s!==current))continue;
    const key=s.p.lat+','+s.p.lng;
    if(labeled.has(key))continue;
    const [x,y,z]=pos(s.v);
    if(z<=0||x<0||x>720||y<210||y>1020)continue;
    const nearby=seen.some(o=>o!==s&&Math.hypot(pos(o.v)[0]-x,pos(o.v)[1]-y)<26);
    if(nearby&&s!==first&&s!==last&&!final)continue;
    // Place the destination label beyond the approach, not over the aircraft.
    const above=s===last&&moving&&!final
     ?along(current,current.path(.91),.91)[1]>=y
     :s===last||seen.some(o=>o!==s&&pos(o.v)[1]>y+12&&Math.abs(pos(o.v)[0]-x)<220);
    const top=s===current&&!final?y-300:y-118;
    const below=s===current&&!final?y+(scenery==='airport'?144:100):y+64;
    const py=(above?[top,top-57,below]:[below,below+57,top]).find(v=>v>=210&&v<970&&!labels.some(([lx,ly])=>Math.abs(lx-x)<260&&Math.abs(ly-v)<63));
    if(py===undefined)continue;
    labeled.add(key);
    ctx.save();
    if(aircraft){
     const dx=Math.max(0,Math.abs(aircraft[0]-x)-174);
     const dy=Math.max(0,Math.abs(aircraft[1]-py-25)-26);
     ctx.globalAlpha*=smooth((Math.hypot(dx,dy)-22)/35);
    }
    tag(s.p.place,x,py,s===last);labels.push([x,py]);ctx.restore();
   }
   if(aircraft){
    const [x,y,z]=aircraft,lo=clamp(t-.009,0,1),hi=clamp(t+.009,0,1);
    const a=along(current,current.path(lo),lo),b=along(current,current.path(hi),hi);
    if(z>0){
     const scale=enter*smooth((1-travel)/.13)*(current.car?1:.8+.39*lift);
     if(!current.car&&scale>0)contrails(u=>along(current,current.path(u),u),t,scale,current.color);
     vehicle(x,y,Math.atan2(b[1]-a[1],b[0]-a[0]),current.car,current.color,scale);
    }
   }
   ctx.restore();
  }
  if(elapsed>=intro&&!final){
   const row=rows[index];
   ctx.save();ctx.globalAlpha=enter*leave;
   centerText(index?rows[index-1].place+'  →  '+row.place:row.place,110+16*(leave-enter),36);
   ctx.restore();
   if(schematic){
    // Use a standalone illustration without placing a pin on the globe.
    drawArrival(ctx,360,cy,local,scenery);
    // A name alone is not a position. Never invent a trajectory or distance.
    const missing=rows.slice(Math.max(0,index-1),index+1).filter(p=>!validCoord(p));
    ctx.save();ctx.globalAlpha=enter*leave;
    centerText('Thiếu vị trí: '+missing.map(p=>p.place).join(', '),166,25,'#ffdc6b');
    ctx.restore();
   }
   if(showKm&&!schematic)centerText(amount(distanceAt(last,moving?t:1)),174,49,'#ffdc6b');
   ctx.save();ctx.globalAlpha=enter*leave;ctx.translate(0,32*(leave-enter));
   if(images[index])coverImage(images[index],46,978,180,180);
   const left=images[index]?250:44;
   const accent=current?.color||'#ffdc6b';
   ctx.fillStyle='#ffffff52';ctx.fillRect(left,1011,674-left,3);
   ctx.fillStyle=accent;ctx.fillRect(left,1011,(674-left)*t,3);
   disk(left+(674-left)*t,1012,5,accent);
   txt(String(index+1).padStart(2,'0')+'  /  '+rows.length,left,1060,23,'#fff');
   const nameX=left+(opt.vn[index]?74:0);
   if(opt.vn[index])vietnamFlag(left,1088);
   txt((row.visit?'Lần '+row.visit+'/'+row.visits+' · ':'')+row.place,nameX,1124,43,'#fff',675-nameX);
   txt(schematic?'Chưa xác định vị trí · Không tính km':moving?(current.road?'Tuyến ô tô  ·  OSRM':current.car?'Ô tô  ·  Tuyến minh họa':'Máy bay  ·  Đường chim bay'):row.province,left,1168,22,'#d6e5ec',675-left);
   ctx.restore();
  }
  if(final){
   if(last&&collapse>0){
    const [x,y,z]=pos(last.v);
    if(z>0){
     ctx.save();ctx.globalAlpha=collapse;
     const pulse=(elapsed-end)%1.55/1.55;
     const glow=ctx.createRadialGradient(x,y,0,x,y,44);
     glow.addColorStop(0,'#ffbf3aee');glow.addColorStop(1,'#ffb13200');
     disk(x,y,44,glow);disk(x,y,8,'#fff3bb');
     ctx.globalAlpha*=1-pulse;ctx.strokeStyle='#ffe692';ctx.lineWidth=3;
     ctx.beginPath();ctx.arc(x,y,11+47*pulse,0,tau);ctx.stroke();ctx.restore();
    }
   }
   finishScene(info,opt.subtitle,elapsed-end,showKm,R);
  }
  if(rows[0].sample)txt('MẪU',30,45,18,'#ffe289');
  drawCredit(final?elapsed-end:0);
  centerText(info.patches.length?'NASA  ·  EOxCloudless / EOX  ·  Copernicus 2016  ·  CC BY 4.0':'NASA Blue Marble / Natural Earth',1211,15,'#e3edf4');
  if(stops.some(s=>s.road))centerText('© OpenStreetMap contributors  ·  OSRM',1233,15,'#e3edf4');
  ctx.fillStyle='#ffffff40';ctx.fillRect(38,1252,644,4);ctx.fillStyle='#ffda6a';ctx.fillRect(38,1252,644*clamp(elapsed/(end+outro),0,1),4);
 }
 function lock(busy){mode.busy=busy;preview.disabled=busy;exp.disabled=busy||!data.length;settings.forEach(x=>x.disabled=busy);cancel.hidden=!busy;cancel.disabled=false;}
 const soundFile=byId('sound-file'),soundInfo=byId('sound-info'),removeSound=byId('sound-clear');
 const soundCheck=byId('sound-check'),soundState=byId('sound-state'),resumeSound=byId('resume-sound');
 const previewAudio=byId('preview-audio');
 let soundAttempt=0;
 let audioContext,audioBuffer,audioFile,sourceNode,volume,loopFrames=0,preparedBlock;
 // Ignore a silent tail only at a repeat boundary. Preserve internal pauses.
 function audibleFrames(buffer){
  const threshold=10**(-55/20);
  let end=0,hasSignal=false;
  for(let c=0;c<buffer.numberOfChannels;c++){
   const samples=buffer.getChannelData(c);
   let i=buffer.length;
   while(i>end&&Math.abs(samples[i-1])<threshold){
    if(samples[i-1]!==0)hasSignal=true;
    i--;
   }
   if(i>end)hasSignal=true;
   end=i;
  }
  if(!hasSignal)throw Error('Tệp chỉ chứa âm thanh im lặng. Hãy chọn tệp khác');
  return end&&buffer.length-end>=buffer.sampleRate*.25
   ?Math.min(buffer.length,end+Math.round(buffer.sampleRate*.01)):buffer.length;
 }
 function musicLength(){
  return Math.min(audioBuffer.length,loopFrames||audioBuffer.length)/audioBuffer.sampleRate;
 }
 // Build whole repeats in memory for short films. Cap the extra allocation
 // for long journeys and reuse that block on the Web Audio timeline.
 function musicBlock(total){
  const frames=loopFrames||audioBuffer.length,seconds=musicLength();
  if(total<=seconds)return audioBuffer;
  const copies=Math.max(1,Math.min(Math.ceil((total+1)/seconds),Math.floor(60/seconds)));
  if(copies===1&&frames===audioBuffer.length)return audioBuffer;
  if(preparedBlock?.length===frames*copies)return preparedBlock;
  const block=audioContext.createBuffer(audioBuffer.numberOfChannels,frames*copies,audioBuffer.sampleRate);
  for(let c=0;c<block.numberOfChannels;c++){
   const out=block.getChannelData(c);
   out.set(audioBuffer.getChannelData(c).subarray(0,frames));
   for(let n=frames;n<out.length;n*=2)out.copyWithin(n,0,Math.min(n,out.length-n));
  }
  preparedBlock=block;return block;
 }
 function stopSound(){
  soundAttempt++;
  previewAudio.pause();
  resumeSound.hidden=true;
  if(sourceNode){sourceNode.stop();sourceNode.disconnect();sourceNode=null;}
  volume=null;
 }
 // The animation owns the clock, including the last return and the outro.
 // A stalled frame must not jump over an entire stop on slower devices.
 function advance(time,delta,total,multiplier){
  return Math.min(total,time+clamp(delta,0,.24/multiplier));
 }
 function followSound(remaining){
  if(!volume)return;
  const now=audioContext.currentTime;
  volume.cancelScheduledValues(now);
  volume.setValueAtTime(clamp(remaining/.55,0,1),now);
  if(remaining<=.55)volume.linearRampToValueAtTime(0,now+Math.max(0,remaining));
 }
 function soundNote(total,at=0){
  if(!audioBuffer)return ' · Không có tiếng (chưa chọn tệp)';
  const length=musicLength(),loops=Math.ceil(total/length);
  return loops>1?' · Nhạc vòng '+Math.min(loops,1+Math.floor(at/length))+'/'+loops:' · Có âm thanh';
 }
 function startSound(at,total,destination){
  stopSound();
  if(!audioBuffer||at>=total)return;
  const src=audioContext.createBufferSource();
  src.buffer=musicBlock(total);src.loop=true;src.loopStart=0;src.loopEnd=src.buffer.duration;
  const gain=audioContext.createGain();
  src.connect(gain);gain.connect(destination||audioContext.destination);
  volume=gain.gain;followSound(total-at);
  src.onended=()=>gain.disconnect();
  src.start(0,at%musicLength());sourceNode=src;
  if(!destination)showSoundOption();
 }
 function showSoundOption(){
  if(!sourceNode||transport.hidden)return;
  resumeSound.hidden=false;
  resumeSound.textContent=audioContext.state==='running'?'Không nghe tiếng? Phát trực tiếp':'Bật âm thanh';
 }
 // Request playback during the click, before any map or location requests.
 function activateSound(){
  if(!audioContext||audioContext.state==='closed'){
   audioContext=new AudioContext();
   audioContext.onstatechange=showSoundOption;
  }
  if(audioContext.state!=='running')audioContext.resume().catch(()=>{});
 }
 soundFile.onchange=()=>{
  preparedBlock=audioBuffer=audioFile=null;
  soundCheck.pause();
  previewAudio.pause();previewAudio.removeAttribute('src');previewAudio.load();
  if(soundCheck.src)URL.revokeObjectURL(soundCheck.src);
  soundCheck.removeAttribute('src');
  const file=soundFile.files[0];
  if(file)soundCheck.src=URL.createObjectURL(file);
  soundCheck.hidden=removeSound.hidden=!file;
  soundState.textContent=file?'Đã chọn tệp':'Chưa chọn tệp';
  soundInfo.textContent=file?'Bấm ▶ bên dưới để nghe thử tệp. Nhạc tự lặp đến hết phim.':'Video sẽ không có tiếng. Chọn tệp để thêm âm thanh.';
  clearResult();
 };
 removeSound.onclick=()=>{soundFile.value='';soundFile.onchange();};
 async function readSound(file){
  if(!file){preparedBlock=audioBuffer=audioFile=null;return;}
  activateSound();
  if(audioFile!==file){
   try{audioBuffer=await audioContext.decodeAudioData(await file.arrayBuffer());}
   catch{throw Error('Không đọc được âm thanh. Hãy chọn MP3, M4A hoặc video có tiếng');}
   preparedBlock=null;loopFrames=audibleFrames(audioBuffer);
   audioFile=file;
  }
  soundInfo.textContent='Nhạc tự lặp đến hết phim'+
   (loopFrames<audioBuffer.length?' · Tự bỏ khoảng lặng cuối khi lặp.':' · Chỉ dùng trên máy này.');
 }
 const videoBitrate=width=>width>=1080?14_000_000:6_000_000;
 function chooseMime(sound){
  const avc=canvas.width>=1080?'avc1.420028':'avc1.42001f';
  if(sound){
   if(!globalThis.MediaRecorder||!canvas.captureStream)return null;
   return ['video/mp4;codecs='+avc+',mp4a.40.2','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))??'';
  }if(!globalThis.MediaRecorder||!canvas.captureStream)return null;return ['video/mp4;codecs='+avc,'video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))??'';}
 function clearResult(){if(objectURL){result.pause();result.removeAttribute('src');result.load();URL.revokeObjectURL(objectURL);objectURL=null;}result.hidden=true;download.hidden=true;canvas.hidden=false;}
 function stopTracks(stream){stream?.getTracks().forEach(t=>t.stop());}
 const transport=byId('transport'),scrub=byId('scrub'),pause=byId('pause-film'),clock=byId('film-clock');
 const speed=byId('film-speed'),previewSpeed=byId('preview-speed');
 for(const option of speed.options)previewSpeed.add(option.cloneNode(true));
 const rate=()=>Number(speed.value)||1;
 let previewRaf,liveRecorder;
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
   if(!transport.hidden&&previewRaf&&(sourceNode||!previewAudio.paused))pause.click();
   if(liveRecorder?.state==='recording'){
    liveRecorder.pause();
    if(sourceNode)audioContext.suspend();
   }
  }else if(liveRecorder?.state==='paused'){
   if(sourceNode)audioContext.resume();
   liveRecorder.resume();
  }
 });
 function stopPreview(){
  stopSound();
  cancelAnimationFrame(previewRaf);
  transport.hidden=true;progress.hidden=false;
  pause.onclick=scrub.oninput=previewSpeed.onchange=resumeSound.onclick=null;
 }
 function playback(draw,length,description){
  let total=filmLength(length,rate());previewSpeed.value=speed.value;
  let time=0,stamp=performance.now(),playing=true;
  transport.hidden=false;cancel.hidden=true;progress.hidden=true;
  // Use the browser's media player for preview, including on phones where
  // Web Audio can be silent even though its context reports "running".
  function playPreviewSound(){
   stopSound();
   if(!audioBuffer||!playing||time>=total)return;
   const attempt=soundAttempt;
   activateSound();
   if(previewAudio.src!==soundCheck.src)previewAudio.src=soundCheck.src;
   previewAudio.currentTime=time%musicLength();
   previewAudio.volume=clamp((total-time)/.55,0,1);
   function fallback(){
    if(attempt!==soundAttempt||!playing)return;
    startSound(time,total);
   }
   previewAudio.play().catch(fallback);
   // Some mobile browsers leave play() pending while waiting for a tap.
   setTimeout(()=>{if(previewAudio.paused||previewAudio.readyState<2)fallback();},1200);
  }
  resumeSound.onclick=playPreviewSound;
  function render(){
   draw(sceneTime(time,length,rate()));scrub.value=Math.round(time/total*1000);
   const label=description+soundNote(total,time);
   if(status.textContent!==label)status.textContent=label;
   if(sourceNode){
    if(total-time<=.55)followSound(total-time);
   }else if(playing&&audioBuffer&&!previewAudio.paused){
    const expected=time%musicLength();
    if(!previewAudio.seeking&&previewAudio.readyState>=2&&
       (previewAudio.currentTime>=musicLength()||Math.abs(previewAudio.currentTime-expected)>.3)){
     previewAudio.currentTime=expected;
    }
    if(total-time<=.55)previewAudio.volume=clamp((total-time)/.55,0,1);
   }
   clock.textContent=Math.round(time)+' / '+Math.ceil(total)+'s';
   pause.textContent=playing?'Tạm dừng':time>=total?'Phát lại':'Tiếp tục';
  }
  function tick(now){
   if(!playing)return;
   time=advance(time,(now-stamp)/1000,total,rate());stamp=now;
   if(time>=total){playing=false;stopSound();}
   try{render();}catch(e){stopPreview();status.textContent=e.message;return;}
   if(playing)previewRaf=requestAnimationFrame(tick);
  }
  previewSpeed.onchange=()=>{
   const position=sceneTime(time,length,rate());
   speed.value=previewSpeed.value;
   total=filmLength(length,rate());time=position<length-outro?position/rate():total-(length-position);
   stamp=performance.now();
   if(playing)playPreviewSound();
   render();
  };
  pause.onclick=()=>{
   if(time>=total)time=0;
   playing=!playing;cancelAnimationFrame(previewRaf);
   if(playing)playPreviewSound();else stopSound();
   stamp=performance.now();render();if(playing)previewRaf=requestAnimationFrame(tick);
  };
  scrub.oninput=()=>{stopSound();playing=false;cancelAnimationFrame(previewRaf);time=+scrub.value/1000*total;render();};
  render();playPreviewSound();stamp=performance.now();
  previewRaf=requestAnimationFrame(tick);
 }
 // The encoder receives one timestamped frame at a time. Device load only
 // affects export time, never the number of frames or the soundtrack clock.
 async function encodeFilm(lib,total,draw){
  const fps=30,frames=Math.ceil(total*fps),{width,height}=canvas;
  const bitrate=videoBitrate(width);
  const sampleRate=48000;
  if(!await lib.canEncodeVideo('avc',{width,height,bitrate}))return null;
  if(audioBuffer&&!await lib.canEncodeAudio('aac',{numberOfChannels:2,sampleRate,bitrate:128000}))return null;
  const target=new lib.BufferTarget();
  const output=new lib.Output({format:new lib.Mp4OutputFormat({fastStart:'in-memory'}),target});
  const video=new lib.CanvasSource(canvas,{codec:'avc',bitrate,keyFrameInterval:1});
  output.addVideoTrack(video,{frameRate:fps});
  const audio=audioBuffer?new lib.AudioBufferSource({codec:'aac',bitrate:128000}):null;
  if(audio)output.addAudioTrack(audio);
  const channels=audio?[0,1].map(c=>audioBuffer.getChannelData(c%audioBuffer.numberOfChannels)):null;
  const samples=Math.round(total*sampleRate);
  await output.start();
  try{
   for(let i=0;i<frames;i++){
    if(mode.cancel)return null;
    if(i%fps===0){
     status.textContent='Đang xuất MP4 · '+Math.floor(i/frames*100)+'%'+soundNote(total,i/fps);
     if(audio){
      const begin=i/fps*sampleRate,n=Math.min(sampleRate,samples-begin);
      if(n>0){
       const part=audioContext.createBuffer(2,n,sampleRate);
       for(let c=0;c<2;c++){
        const dst=part.getChannelData(c),src=channels[c];
        for(let k=0;k<n;k++){
         const p=(begin+k)*audioBuffer.sampleRate/sampleRate%loopFrames;
         const j=Math.floor(p);
         dst[k]=blend(src[j],src[(j+1)%loopFrames],p-j)*Math.min(1,(samples-begin-k)/(.55*sampleRate));
        }
       }
       await audio.add(part);
      }
     }
    }
    draw(i===frames-1?total:i/fps);
    await video.add(i/fps,1/fps);
    progress.value=(i+1)/frames;
    if(i%6===0)await sleep(0);
   }
   await output.finalize();
   return new Blob([target.buffer],{type:'video/mp4'});
  }finally{
   if(output.state==='started')await output.cancel();
  }
 }
 async function checkFilm(lib,blob,total,remux){
  const input=new lib.Input({source:new lib.BlobSource(blob),formats:[lib.MP4,lib.WEBM]});
  try{
   const track=await input.getPrimaryVideoTrack();
   if(!track)throw Error('Tệp thiếu hình ảnh');
   if(audioBuffer&&!await input.getPrimaryAudioTrack())throw Error('Tệp thiếu âm thanh');
   const pts=[];
   for await(const packet of new lib.EncodedPacketSink(track).packets(undefined,undefined,{metadataOnly:true})){
    pts.push(packet.timestamp);
   }
   pts.sort((a,b)=>a-b);
   if(!pts.length||pts.at(-1)<total-.5||pts.some((t,i)=>t-(pts[i-1]||0)>1))
    throw Error('Hình bị gián đoạn khi xuất. Hãy giữ màn hình sáng và thử lại ở 720p');
   if(remux&&blob.type==='video/mp4'){
    const target=new lib.BufferTarget();
    const output=new lib.Output({format:new lib.Mp4OutputFormat({fastStart:'in-memory'}),target});
    const job=await lib.Conversion.init({input,output});
    if(job.isValid&&!job.discardedTracks.length){
     await job.execute();
     return new Blob([target.buffer],{type:blob.type});
    }
   }
   return blob;
  }finally{input.dispose();}
 }
 function showFilm(blob,sample){
  const mp4=blob.type.includes('mp4');
  objectURL=URL.createObjectURL(blob);result.src=objectURL;result.hidden=false;canvas.hidden=true;
  download.href=objectURL;download.download=(sample?'duy-demo-2026.':'duy-travel-2026.')+(mp4?'mp4':'webm');download.hidden=false;
  status.textContent='Video đã tạo xong ('+(mp4?'MP4':'WebM')+'). Xem lại và bấm Lưu video. '+(audioBuffer?'Đã ghép âm thanh.':'Video không có âm thanh.');
 }
 async function run(record,sample=false){
  if(mode.busy)return;
  soundCheck.pause();
  if(soundFile.files.length)activateSound();
  if(!sample&&window.pendingLocations){
   status.textContent='Đang tìm các vị trí còn thiếu…';
   await window.pendingLocations;
  }
  if(mode.busy)return;const rows=Array.isArray(sample)?sample:(sample||(!record&&!data.length)?demo:entries());if(!rows.length){status.textContent='Chưa có địa điểm. Thêm địa điểm rồi thử lại.';return;}
  const file=soundFile.files[0];
  let stream=null,rec=null,chunks=[],recDone=null;
  byId('render-film').hidden=true;stopPreview();const dialog=byId('screen');
  if(!dialog.open)dialog.showModal();
  byId('play-actions').append(cancel,progress,status,download);
  const res=Number(byId('video-res').value)||1080;
  canvas.width=res;canvas.height=Math.round(res*16/9);
  ctx.imageSmoothingQuality='high';
  const mime=record?chooseMime(file):null;
  const duration=Number(byId('video-speed').value)||2.6;
  const opt=Array.isArray(sample)?{title:rows[0].place+' ↔ '+rows[1].place,subtitle:rows[0].province+' ↔ '+rows[1].province}:{title:byId('video-title').value||'2026 đi đâu rồi?',subtitle:byId('video-subtitle').value};

  mode.cancel=false;lock(true);clearResult();progress.value=0;status.textContent='Đang chuẩn bị bản đồ và ảnh…';
  try{
   await readSound(file);
   if(mode.cancel)return;
   // Buffer local media while preparing the map, before the first heavy frame.
   if(!record&&audioBuffer&&previewAudio.src!==soundCheck.src)previewAudio.src=soundCheck.src;
   const length=3.7+rows.length*duration+outro, multiplier=rate(),total=filmLength(length,multiplier);
   const [images,vn]=await Promise.all([loadImages(rows),vietnamStops(rows),Promise.race([ready,sleep(4500)]),Promise.race([landReady,sleep(4000)]),fontReady]);if(mode.cancel)return;
   opt.vn=vn;
   const f=pointFrame(rows);
   mode.controller=new AbortController();
   const timeout=setTimeout(()=>mode.controller.abort(),15000);
   try{
    opt.scene=plan(f,await window.prepareJourney(f,rows[0].sample||byId('road-detail').checked,rows[0].sample||byId('sat-detail').checked,mode.controller.signal,s=>status.textContent=s,res),rows);
   }finally{clearTimeout(timeout);}
   if(mode.cancel)return;
   frameAt(rows,images,f,0,duration,opt);
   if(!record){
    status.textContent=(rows[0].sample?'Phim mẫu · ':'')+rows.length+' lượt dừng · '+(opt.scene.located?amount(opt.scene.total)+(opt.scene.partial?' đã xác định':''):'Hành trình minh họa')+'  '+opt.scene.warning;
    const renderFilm=byId('render-film');
    renderFilm.hidden=false;renderFilm.textContent=rows[0].sample?'Xuất phim mẫu ↓':'Xuất video ↓';
    renderFilm.onclick=()=>run(true,sample||!!rows[0].sample);
    playback(time=>frameAt(rows,images,f,time,duration,opt),length,status.textContent);
    return;
   }
   const lib=await import('./vendor/mediabunny.js');
   let encoded;
   try{
    encoded=await encodeFilm(lib,total,at=>frameAt(rows,images,f,sceneTime(at,length,multiplier),duration,opt));
   }catch(err){
    console.warn('MP4 encoder unavailable',err);
    if(mime===null)throw err;
   }
   if(mode.cancel)return;
   if(encoded){
    const checked=await checkFilm(lib,encoded,total,false);
    if(!mode.cancel)showFilm(checked,rows[0].sample);
    return;
   }
   if(mime===null)throw Error('Trình duyệt chưa hỗ trợ xuất video');
   if(audioBuffer){
    musicBlock(total);
    await Promise.race([audioContext.resume(),sleep(2000)]);
    if(audioContext.state!=='running')throw Error('Trình duyệt đang chặn âm thanh. Hãy phát thử tệp rồi xuất lại');
   }
   frameAt(rows,images,f,0,duration,opt);
   if(record){
    // Prime the canvas and encoder before the film and soundtrack clocks start.
    const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    await nextPaint();
    stream=canvas.captureStream(30);
    const track=stream.getVideoTracks()[0];
    const mix=audioBuffer?audioContext.createMediaStreamDestination():null;
    if(mix)stream.addTrack(mix.stream.getAudioTracks()[0]);
    const options={...(mime?{mimeType:mime}:{}),videoBitsPerSecond:videoBitrate(res)};
    // Discard the startup recording. Some encoders stall the first frame
    // for over a second while audio keeps recording normally.
    status.textContent='Đang khởi động bộ ghi hình…';
    const warm=new MediaRecorder(stream,options);
    const readyToRecord=new Promise(resolve=>{warm.onstop=resolve;warm.onerror=resolve;});
    warm.start();
    try{
     for(let i=0;i<12&&!mode.cancel;i++){
      await nextPaint();
      frameAt(rows,images,f,0,duration,opt);
      track.requestFrame?.();
     }
    }finally{
     if(warm.state!=='inactive')warm.stop();
     await Promise.race([readyToRecord,sleep(2000)]);
    }
    if(mode.cancel)return;
    rec=new MediaRecorder(stream,options);
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    recDone=new Promise(resolve=>{rec.onstop=()=>resolve(null);rec.onerror=e=>resolve(e.error||Error('Không ghi được video'));});
    rec.start();liveRecorder=rec;
    track.requestFrame?.();
    if(mix)startSound(0,total,mix);
   }
   status.textContent=record?'Đang tạo video. Giữ trang mở và màn hình sáng.':'Đang xem thử…';
   if(opt.scene.warning)status.textContent+=' '+opt.scene.warning;
   let stamp=performance.now(),elapsed=0;
   const videoTrack=stream.getVideoTracks()[0];
   await new Promise((resolve,reject)=>{
    let shown=-1,oldNote='';
    function animate(now){
     if(mode.cancel){resolve();return;}
     if(rec.state==='paused'){stamp=now;requestAnimationFrame(animate);return;}
     if(rec.state==='inactive'||videoTrack.readyState==='ended'){
      reject(Error('Trình duyệt đã ngừng ghi hình'));return;
     }
     if(now-stamp<30){requestAnimationFrame(animate);return;}
     elapsed=advance(elapsed,(now-stamp)/1000,total,multiplier);stamp=now;
     const time=sceneTime(elapsed,length,multiplier);
     try{
      frameAt(rows,images,f,time,duration,opt);
      videoTrack.requestFrame?.();
      if(total-elapsed<=.55)followSound(total-elapsed);
      const stage=Math.min(rows.length,Math.floor((time-3.7)/duration));
      const note=soundNote(total,elapsed);
      if(stage>=0&&(stage!==shown||note!==oldNote)){
       shown=stage;oldNote=note;
       status.textContent=(stage===rows.length?'Đang tạo cảnh kết':'Đang vẽ điểm '+(stage+1)+' / '+rows.length)+note+'. Giữ trang mở. '+opt.scene.warning;
      }
     }catch(e){reject(e);return;}
     progress.value=elapsed/total;
     if(elapsed<total)requestAnimationFrame(animate);else resolve();
    }
    requestAnimationFrame(animate);
   });
   if(record&&rec){
    stopSound();if(!mode.cancel)await sleep(120);
    if(rec.state!=='inactive')rec.stop();
    const failure=await recDone;if(failure)throw failure;
   }
   if(mode.cancel){status.textContent='Đã dừng.';progress.value=0;return;}
   if(record){
    if(!chunks.length)throw Error('Trình duyệt không trả về dữ liệu video.');
    const type=(rec.mimeType||mime||'video/webm').split(';')[0];
    const blob=new Blob(chunks,{type});
    const checked=await checkFilm(lib,blob,total,true);
    if(!mode.cancel)showFilm(checked,rows[0].sample);
   }
   if(opt.scene.warning)status.textContent+=' '+opt.scene.warning;
  }catch(e){status.textContent='Chưa tạo được video: '+(e.message||'Lỗi ghi hình')+'. Thử độ phân giải 720p hoặc trình duyệt khác.';}
  finally{if(record){stopSound();liveRecorder=null;}if(rec&&rec.state!=='inactive')rec.stop();stopTracks(stream);lock(false);if(mode.cancel)drawCover();}
 }
 const screenDialog=byId('screen');
 byId('close-screen').onclick=()=>screenDialog.close();
 screenDialog.onclose=()=>{
  stopPreview();if(mode.busy)cancel.click();
  if(!objectURL&&!mode.busy)status.textContent=data.length?'Sẵn sàng tạo video từ '+data.length+' lượt dừng.':'Thêm điểm để tạo video của bạn.';
  result.pause();
  document.querySelector('.video-buttons').append(cancel);
  byId('video-section').append(progress,status,download);
 };
 // A shared example stays in the URL fragment, separate from saved trips.
 function showLinkedDemo(){
  const panel=byId('linked-demo'),play=byId('preview-link');
  panel.hidden=true;play.onclick=null;
  if(!location.hash.startsWith('#demo=')||location.hash.length>1200)return;
  const stops=new URLSearchParams(location.hash.slice(1)).getAll('demo');
  if(stops.length!==2)return;
  const points=[];
  for(const value of stops){
   const parts=value.split(',').map(s=>s.trim());
   if(parts.length!==4||parts.some(s=>!s||s.length>55))return;
   const [a,b,place,province]=parts,lat=Number(a),lng=Number(b);
   if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return;
   points.push({place,province,lat,lng,photos:[],sample:true});
  }
  const rows=buildRoute(points,true);
  if(rows.length!==3)return;
  byId('demo-route').textContent=rows.map(p=>p.place+' · '+p.province).join(' → ');
  play.onclick=()=>run(false,rows);
  panel.hidden=false;
 }
 showLinkedDemo();
 window.addEventListener('hashchange',showLinkedDemo);
 byId('play-sample').onclick=()=>run(false,true);
 preview.onclick=()=>run(false);exp.onclick=()=>run(true);cancel.onclick=()=>{mode.cancel=true;mode.controller?.abort();cancel.disabled=true;status.textContent='Đang dừng…';};
 for(const input of settings)input.addEventListener('input',()=>{if(!mode.busy){clearResult();drawCover();}});
 window.addEventListener('travel:changed',e=>{data=Array.isArray(e.detail)?e.detail:[];if(!mode.busy){clearResult();drawCover();progress.value=0;byId('play-sample').hidden=!data.length;preview.textContent=data.length?'Xem thử ▶':'Xem thử mẫu ▶';exp.disabled=!data.length;status.textContent=!data.length?'Xem thử hành trình mẫu hoặc thêm địa điểm để tạo video riêng.':data.some(t=>!validCoord(t))?'Đã sẵn sàng. Chặng chỉ có tên sẽ được minh họa và không tính km.':'Sẵn sàng tạo clip từ '+data.length+' lượt dừng.';}});
 data=window.getTravelEntries?.()||[];drawCover();fontReady.then(()=>{if(!mode.busy)drawCover();});
})();
