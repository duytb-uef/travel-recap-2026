'use strict';
(()=>{
 const rad=Math.PI/180,tau=2*Math.PI,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
 const wrap=x=>((x+180)%360+360)%360-180;
 const merc=lat=>Math.asinh(Math.tan(clamp(lat,-85.05,85.05)*rad));
 const inv=y=>Math.atan(Math.sinh(y))/rad;
 const unit=([lat,lon])=>[Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad),Math.cos(lat*rad)*Math.cos(lon*rad)];
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const world=new Image();world.src='./earth.jpg';
 let nasa;
 const ready=world.decode().then(()=>{
  const surface=document.createElement('canvas');surface.width=world.width;surface.height=world.height;
  const g=surface.getContext('2d');g.drawImage(world,0,0);
  nasa=new Uint32Array(g.getImageData(0,0,world.width,world.height).data.buffer);
 }).catch(()=>{});
 function look(center,level){
  const [lat,lon]=center,v=unit(center),right=unit([0,lon+90]),north=unit([lat+90,lon]);
  const k=2**level,span=Math.PI/2/k;
  const forward=p=>{
   let x,y,a;
   {
    const u=unit(p);x=dot(right,u);y=dot(north,u);a=Math.acos(clamp(dot(u,v),-1,1));
   }
   if(a>span)return null;
   const f=Math.sin(a*k)/(Math.hypot(x,y)||1);
   return [x*f,-y*f];
  };
  function inverse(x,y){
   const r=Math.hypot(x,y),a=Math.asin(Math.min(1,r))/k,m=Math.sin(a)/(r||1);
   const q=v.map((n,i)=>n*Math.cos(a)+m*(x*right[i]-y*north[i]));
   return [Math.asin(clamp(q[1],-1,1))/rad,Math.atan2(q[0],q[2])/rad];
  }
  return {center,level,forward,inverse,span};
 }
 function extent(points){
  if(!points.length)return [[14,106],0];
  const first=points[0][1],xs=points.map(p=>wrap(p[1]-first)),ys=points.map(p=>merc(p[0]));
  const c=[inv((Math.min(...ys)+Math.max(...ys))/2),wrap(first+(Math.min(...xs)+Math.max(...xs))/2)];
  const range=Math.hypot((Math.max(...xs)-Math.min(...xs))*rad,Math.max(...ys)-Math.min(...ys))/2;
  return [c,range<1e-9?0:clamp(Math.log2(.78/range),0,14)];
 }
 // Assign slots across an undirected pair. A reverse leg has the opposite normal.
 function lanes(points){
  const pairs=new Map(),result=[];
  for(let i=1;i<points.length;i++){
   if(!points[i-1]||!points[i])continue;
   const a=points[i-1].join(','),b=points[i].join(',');
   const key=a<b?a+'|'+b:b+'|'+a;
   if(!pairs.has(key))pairs.set(key,[]);
   const group=pairs.get(key);
   const item={direction:a<b?1:-1,index:i-1};
   group.push(item);result.push(item);
  }
  for(const group of pairs.values()){
   const order=[...group.filter(p=>p.direction===1),...group.filter(p=>p.direction===-1).reverse()];
   order.forEach((item,i)=>{
    item.count=order.length;
    item.slot=(i-(order.length-1)/2)*item.direction;
   });
  }
  return result;
 }
 function bend(xy,a,b,progress,lane,style){
  if(!a||!b||progress<=0||progress>=1)return xy;
  const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
  if(d<.001)return xy;
  const road=style==='road',map=style==='map';
  const span=lane.count>8?Math.min(d*.14,road?42:map?44:68):(road?110:map?155:230);
  const gap=Math.min(road?17:map?34:60,d*(road ? .055 : .24),span/Math.max(1,lane.count-1));
  const lift=lane.count===1?(road||map?0:Math.min(69,d*.17)):lane.slot*gap;
  const offset=lift*Math.sin(Math.PI*progress)/d;
  xy[0]+=dy*offset;xy[1]-=dx*offset;
  return xy;
 }
 function trace(points,minSteps=1){
  if(points.length<2)return points;
  const output=[points[0]];
  for(let i=1;i<points.length;i++){
   const a=unit(points[i-1]),b=unit(points[i]);
   const angle=Math.acos(clamp(dot(a,b),-1,1));
   const steps=angle<1e-9?1:Math.max(minSteps,Math.ceil(angle/rad));
   for(let j=1;j<steps;j++){
    const s=Math.sin(angle*(1-j/steps)),t=Math.sin(angle*j/steps);
    const [x,y,z]=a.map((v,k)=>v*s+b[k]*t);
    output.push([Math.atan2(y,Math.hypot(x,z))/rad,Math.atan2(x,z)/rad]);
   }
   output.push(points[i]);
  }
  return output;
 }
 function sphere(cam,size=640){
  const out=document.createElement('canvas');out.width=out.height=size;
  const ctx=out.getContext('2d'),im=ctx.createImageData(size,size),data=new Uint32Array(im.data.buffer);
  const half=size/2;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
   const x=(i+.5)/half-1,y=(j+.5)/half-1,r2=x*x+y*y;
   if(r2>1)continue;
   let pixel;
   if(nasa){
    const [lat,lon]=cam.inverse(x,y);
    pixel=nasa[clamp(Math.floor((90-lat)/180*world.height),0,world.height-1)*world.width+Math.floor((lon+180)/360*world.width)%world.width];
   }
   data[j*size+i]=pixel||0xff584528;
  }
  ctx.putImageData(im,0,0);out.zoom=cam.level;return out;
 }
 function sky(ctx,w,h){
  ctx.fillStyle='#061823';ctx.fillRect(0,0,w,h);
  for(let i=1;i<180;i++){ctx.fillStyle=i%4?'#98cfe154':'#fff9';ctx.fillRect((i*129.31*i)%w,(i*71.632)%h,i%3?1:2,1.5);}
 }
 function globe(ctx,base,cx,cy,r,style='day'){
  ctx.save();ctx.translate(cx,cy);
  const halo=ctx.createRadialGradient(0,0,r*.99,0,0,r*1.14);
  halo.addColorStop(0,'#51bdedaa');halo.addColorStop(1,'#338aff00');
  ctx.fillStyle=halo;ctx.fillRect(-r*1.15,-r*1.15,2.3*r,2.3*r);
  ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.clip();
  if(base){
   ctx.filter=base.zoom>5?'blur(10px)':style==='night'?'grayscale(1) invert(1) contrast(1.22) brightness(.9)':style==='print'?'sepia(.8)':'none';
   ctx.drawImage(base,-r,-r,2*r,2*r);ctx.filter='none';
  }
  const shadow=ctx.createRadialGradient(-r*.28,-r*.38,0,0,0,r);
  for(const [p,color] of [[0,'#ffffff0c'],[.62,'#04293d17'],[.94,'#021328b0'],[1,'#70dafaac']])shadow.addColorStop(p,color);
  ctx.fillStyle=shadow;ctx.fillRect(-r,-r,2*r,2*r);ctx.restore();
 }
 function mount(host,onPlace,onSelect){
  const cvs=document.createElement('canvas'),ctx=cvs.getContext('2d');
  host.replaceChildren(cvs);
  const controls=document.createElement('div');controls.className='orb-controls';
  controls.innerHTML='<button title="Phóng to" aria-label="Phóng to">+</button><button title="Thu nhỏ" aria-label="Thu nhỏ">−</button><button title="Toàn cầu" aria-label="Toàn cầu">◎</button>';
  const credit=document.createElement('a');credit.className='orb-credit';credit.target='_blank';credit.rel='noopener';
  host.append(controls,credit);
  const coordinates=document.getElementById('coordinates');
  const bearing=(value,positive,negative)=>Math.abs(value).toFixed(2)+'° '+(value<0?negative:positive);
  let cam=look([14,106],0),base,points=[],line=[],selected=-1,drag,token=0,waiting;
  let cx,cy,r;
  function xy(p){
   const q=cam.forward(p);return q&&[cx+q[0]*r,cy+q[1]*r];
  }
  function paint(){
   const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
   const s=Math.min(2,devicePixelRatio||1);cvs.width=w*s;cvs.height=h*s;ctx.scale(s,s);
   cx=w/2;cy=h/2;r=Math.min(w*.397,(h-82)*.45);
   host.style.setProperty('--orbit-size',2.21*r+'px');
   const [lat,lon]=cam.center;
   if(coordinates)coordinates.textContent=bearing(lat,'N','S')+'  /  '+bearing(lon,'E','W');
   sky(ctx,w,h);
   const aura=ctx.createRadialGradient(cx,cy,r*.88,cx,cy,r*1.7);
   aura.addColorStop(0,'#2996b769');aura.addColorStop(.4,'#0b304d77');aura.addColorStop(1,'#020918b0');
   ctx.fillStyle=aura;ctx.fillRect(0,0,w,h);
   globe(ctx,base,cx,cy,r);
   ctx.beginPath();ctx.arc(cx,cy,r*1.07,0,tau);
   ctx.strokeStyle='#a7e9ff55';ctx.setLineDash([1,6]);ctx.stroke();ctx.setLineDash([]);
   ctx.save();ctx.beginPath();ctx.arc(cx,cy,r,0,tau);ctx.clip();
   ctx.lineJoin='round';ctx.lineCap='round';
   for(const {path,lane} of line){
    const a=xy(path[0]),b=xy(path.at(-1));
    const start=a||path.map(xy).find(Boolean),end=b||path.slice().reverse().map(xy).find(Boolean);
    if(!start||!end)continue;
    let pen=false;ctx.beginPath();
    for(let i=0;i<path.length;i++){
     const q=xy(path[i]);if(!q){pen=false;continue;}
     bend(q,start,end,i/(path.length-1),lane,'map');
     if(pen)ctx.lineTo(...q);else ctx.moveTo(...q);pen=true;
    }
    const width=Math.max(1.2,Math.min(4,95/lane.count));
    if(lane.count>8){ctx.strokeStyle=lane.direction>0?'#ffca6377':'#46e1dd77';ctx.lineWidth=1.3;ctx.stroke();continue;}
    ctx.strokeStyle='#09212bc9';ctx.lineWidth=width+2;ctx.stroke();
    ctx.strokeStyle=['#ffac57','#46e1dd','#ff80ad','#f9e66b','#bda5ff'][lane.index%5];
    ctx.lineWidth=width;ctx.stroke();
   }
   ctx.restore();
   points.forEach((point,i)=>{
    const q=point?.p&&xy(point.p);if(!q)return;
    ctx.beginPath();ctx.arc(...q,13,0,tau);ctx.fillStyle=i===selected?'#c54a21':'#123e37';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle='white';ctx.font='12px JaapokkiEnchance, system-ui';ctx.textAlign='center';ctx.fillText(point.label,q[0],q[1]+4);
   });
   credit.textContent='NASA Blue Marble';
   credit.href='https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/';
  }
  function set(center,level,quick=false){
   cam=look([clamp(center[0],-85,85),wrap(center[1])],clamp(level,0,15));
   const id=++token;
   if(quick){base=sphere(cam,132);paint();return;}
   waiting=(async()=>{
    const view=cam;
    await ready;if(id!==token)return;
    const diameter=Math.min(host.clientWidth*.8,host.clientHeight*.9);
    base=sphere(view,clamp(Math.round(diameter*(devicePixelRatio||1)),560,960));paint();
   })();
  }
  const zoom=step=>set(cam.center,cam.level+step);
  const [plus,minus,reset]=controls.children;
  plus.onclick=()=>zoom(1);minus.onclick=()=>zoom(-1);reset.onclick=()=>set(cam.center,0);
  function pos(e){const b=cvs.getBoundingClientRect();return [(e.clientX-b.left-cx)/r,(e.clientY-b.top-cy)/r];}
  cvs.onwheel=e=>{
   if(e.ctrlKey)return;
   const [x,y]=pos(e);if(Math.hypot(x,y)>1)return;
   e.preventDefault();
   if(e.deltaY<0)set(cam.inverse(x*.5,y*.5),cam.level+1);else zoom(-1);
  };
  cvs.onpointerdown=e=>{
   if(drag)return;
   const q=pos(e);if(Math.hypot(...q)>1)return;
   const pin=points.findIndex(p=>{const a=p?.p&&cam.forward(p.p);return a&&Math.hypot(a[0]-q[0],a[1]-q[1])*r<15;});
   cvs.setPointerCapture(e.pointerId);drag={id:e.pointerId,q,pin,cam,moved:false};
  };
  cvs.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const [x,y]=pos(e),dx=x-drag.q[0],dy=y-drag.q[1];
   if(!drag.moved&&Math.hypot(dx,dy)*r<5)return;
   drag.moved=true;
   if(drag.pin>=0&&onPlace&&onSelect){points[drag.pin].p=cam.inverse(x,y);paint();return;}
   const old=drag.cam,delta=old.span*.73;
   set([old.center[0]+dy*delta/rad,old.center[1]-dx*delta/rad],old.level,true);
  };
  cvs.onpointerup=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const d=drag;drag=null;const q=pos(e);
   if(d.moved){if(d.pin>=0&&onPlace&&onSelect)onPlace(cam.inverse(...q),d.pin);else set(cam.center,cam.level);}
   else if(d.pin>=0&&onSelect)onSelect(d.pin);
   else if(Math.hypot(...q)<=1)onPlace?.(cam.inverse(...q));
  };
  cvs.onpointercancel=()=>{drag=null;set(cam.center,cam.level);};
  document.fonts?.load('12px JaapokkiEnchance').then(paint,()=>{});
  new ResizeObserver(paint).observe(host);set(cam.center,0);
  return {set,fit:pts=>set(...extent(pts)),update(p,l,i){points=p;line=lanes(l).map(lane=>({lane,path:trace([l[lane.index],l[lane.index+1]],lane.count>1?48:1)}));selected=i;paint();},async snapshot(){await waiting;return {cam,base};}};
 }
 window.Orb={lanes,bend,mount,look,sky,globe,sphere,ready,trace,distance:(a,b)=>6371000*Math.acos(clamp(dot(unit(a),unit(b)),-1,1))};
})();
