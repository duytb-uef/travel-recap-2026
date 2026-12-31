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
  const k=2**level,local=level>=5,span=Math.PI/2/k;
  const forward=p=>{
   let x,y,a;
   if(local){
    x=wrap(p[1]-lon)*rad;y=merc(p[0])-merc(lat);a=Math.hypot(x,y);
   }else{
    const u=unit(p);x=dot(right,u);y=dot(north,u);a=Math.acos(clamp(dot(u,v),-1,1));
   }
   if(a>span)return null;
   const f=Math.sin(a*k)/(Math.hypot(x,y)||1);
   return [x*f,-y*f];
  };
  function inverse(x,y){
   const r=Math.hypot(x,y),a=Math.asin(Math.min(1,r))/k,m=Math.sin(a)/(r||1);
   if(local)return [inv(merc(lat)-y*a/(r||1)),wrap(lon+x*a/(r||1)/rad)];
   const q=v.map((n,i)=>n*Math.cos(a)+m*(x*right[i]-y*north[i]));
   return [Math.asin(clamp(q[1],-1,1))/rad,Math.atan2(q[0],q[2])/rad];
  }
  return {center,level,forward,inverse,local,span};
 }
 function extent(points){
  if(!points.length)return [[14,106],0];
  const first=points[0][1],xs=points.map(p=>wrap(p[1]-first)),ys=points.map(p=>merc(p[0]));
  const c=[inv((Math.min(...ys)+Math.max(...ys))/2),wrap(first+(Math.min(...xs)+Math.max(...xs))/2)];
  const range=Math.hypot((Math.max(...xs)-Math.min(...xs))*rad,Math.max(...ys)-Math.min(...ys))/2;
  return [c,range<1e-9?13:clamp(Math.floor(Math.log2(.94/range)),0,18)];
 }
 function trace(points){
  if(points.length<2)return points;
  const output=[points[0]];
  for(let i=1;i<points.length;i++){
   const a=unit(points[i-1]),b=unit(points[i]);
   const angle=Math.acos(clamp(dot(a,b),-1,1));
   const steps=Math.ceil(angle/rad);
   for(let j=1;j<steps;j++){
    const s=Math.sin(angle*(1-j/steps)),t=Math.sin(angle*j/steps);
    const [x,y,z]=a.map((v,k)=>v*s+b[k]*t);
    output.push([Math.atan2(y,Math.hypot(x,z))/rad,Math.atan2(x,z)/rad]);
   }
   output.push(points[i]);
  }
  return output;
 }
 const cache=new Map();
 function tile(z,x,y){
  const key=[z,x,y].join('/');
  if(cache.has(key))return cache.get(key);
  const img=new Image();img.crossOrigin='anonymous';img.src='https://tile.openstreetmap.org/'+key+'.png';
  const task=img.decode().then(()=>img).catch(()=>{cache.delete(key);return null;});
  cache.set(key,task);if(cache.size>90)cache.delete(cache.keys().next().value);
  return task;
 }
 async function texture(cam){
  const z=Math.min(19,cam.level+2),n=2**z;
  const x0=(cam.center[1]+180)/360*n,y0=(.5-merc(cam.center[0])/tau)*n;
  const r=cam.span*n/tau,ix=Math.floor(x0-r),iy=Math.floor(y0-r);
  const buf=document.createElement('canvas');buf.width=(Math.floor(x0+r)-ix+1)*256;buf.height=(Math.floor(y0+r)-iy+1)*256;
  const ctx=buf.getContext('2d'),tasks=[];
  for(let x=ix;x<=x0+r;x++)for(let y=iy;y<=y0+r;y++){
   if(y<0||y>=n)continue;
   tasks.push(tile(z,(x+n)%n,y).then(img=>{if(img)ctx.drawImage(img,(x-ix)*256,(y-iy)*256);}));
  }
  await Promise.all(tasks);
  const pixels=new Uint32Array(ctx.getImageData(0,0,buf.width,buf.height).data.buffer);
  return {pixels,width:buf.width,x:(x0-ix)*256,y:(y0-iy)*256,r:r*256};
 }
 // Invert the spherical projection per pixel. Street detail uses a magnified local Mercator patch.
 function sphere(cam,patch,size=640){
  const out=document.createElement('canvas');out.width=out.height=size;
  const ctx=out.getContext('2d'),im=ctx.createImageData(size,size),data=new Uint32Array(im.data.buffer);
  const half=size/2;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
   const x=(i+.5)/half-1,y=(j+.5)/half-1,r2=x*x+y*y;
   if(r2>1)continue;
   let pixel;
   if(patch){
    const r=Math.sqrt(r2),f=patch.r*Math.asin(r)/(r||1)*2/Math.PI;
    pixel=patch.pixels[Math.floor(patch.y+y*f)*patch.width+Math.floor(patch.x+x*f)];
   }else if(nasa){
    const [lat,lon]=cam.inverse(x,y);
    pixel=nasa[clamp(Math.floor((90-lat)/180*world.height),0,world.height-1)*world.width+Math.floor((lon+180)/360*world.width)%world.width];
   }
   data[j*size+i]=pixel||0xff584528;
  }
  ctx.putImageData(im,0,0);return out;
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
   ctx.filter=style==='night'?'grayscale(1) invert(1) contrast(1.22) brightness(.9)':style==='print'?'sepia(.8)':'none';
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
  const credit=document.createElement('a');credit.className='orb-credit';credit.href='https://www.openstreetmap.org/copyright';credit.target='_blank';credit.rel='noopener';
  host.append(controls,credit);
  let cam=look([14,106],0),base,points=[],line=[],selected=-1,drag,token=0,waiting;
  let cx,cy,r;
  function xy(p){
   const q=cam.forward(p);return q&&[cx+q[0]*r,cy+q[1]*r];
  }
  function paint(){
   const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
   const s=Math.min(2,devicePixelRatio||1);cvs.width=w*s;cvs.height=h*s;ctx.scale(s,s);
   cx=w/2;cy=h/2;r=Math.min(w*.435,(h-(host.id==='city-map'?128:45))*.48);
   sky(ctx,w,h);globe(ctx,base,cx,cy,r);
   ctx.save();ctx.beginPath();ctx.arc(cx,cy,r,0,tau);ctx.clip();
   ctx.beginPath();let pen=false;
   for(const p of line){const q=xy(p);if(!q){pen=false;continue;}if(pen)ctx.lineTo(...q);else ctx.moveTo(...q);pen=true;}
   ctx.lineJoin='round';ctx.strokeStyle='#09212bc9';ctx.lineWidth=7;ctx.stroke();ctx.strokeStyle='#ff9955';ctx.lineWidth=4;ctx.stroke();ctx.restore();
   points.forEach((point,i)=>{
    const q=point?.p&&xy(point.p);if(!q)return;
    ctx.beginPath();ctx.arc(...q,13,0,tau);ctx.fillStyle=i===selected?'#c54a21':'#123e37';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle='white';ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.fillText(point.label,q[0],q[1]+4);
   });
   credit.textContent=cam.local?'© OpenStreetMap':'NASA Blue Marble';
   credit.href=cam.local?'https://www.openstreetmap.org/copyright':'https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/';
  }
  function set(center,level,quick=false){
   cam=look([clamp(center[0],-85,85),wrap(center[1])],clamp(level,0,18));
   const id=++token;
   if(quick){base=sphere(cam,null,132);paint();return;}
   waiting=(async()=>{
    const view=cam;
    if(!view.local)await ready;
    else {base=sphere(view,null,132);paint();await new Promise(res=>setTimeout(res,190));}
    if(id!==token)return;
    const patch=view.local?await texture(view):null;
    if(id!==token)return;
    base=sphere(view,patch,view.local?700:560);paint();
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
   set([old.local?inv(merc(old.center[0])+dy*delta):old.center[0]+dy*delta/rad,old.center[1]-dx*delta/rad],old.level,true);
  };
  cvs.onpointerup=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const d=drag;drag=null;const q=pos(e);
   if(d.moved){if(d.pin>=0&&onPlace&&onSelect)onPlace(cam.inverse(...q),d.pin);else set(cam.center,cam.level);}
   else if(d.pin>=0&&onSelect)onSelect(d.pin);
   else if(Math.hypot(...q)<=1)onPlace?.(cam.inverse(...q));
  };
  cvs.onpointercancel=()=>{drag=null;set(cam.center,cam.level);};
  new ResizeObserver(paint).observe(host);set(cam.center,0);
  return {set,fit:pts=>set(...extent(pts)),update(p,l,i){points=p;line=trace(l);selected=i;paint();},async snapshot(){await waiting;return {cam,base};}};
 }
 window.Orb={mount,look,sky,globe,sphere,ready,trace,distance:(a,b)=>6371000*Math.acos(clamp(dot(unit(a),unit(b)),-1,1))};
})();
