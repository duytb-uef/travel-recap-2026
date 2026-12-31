'use strict';
(() => {
 const byId=id=>document.getElementById(id);
 const canvas=byId('video-canvas'),ctx=canvas.getContext('2d');
 const result=byId('video-result'), download=byId('video-download'), status=byId('video-status'),progress=byId('video-progress');
 const preview=byId('video-preview'),exp=byId('video-export'),cancel=byId('video-cancel');
 const settings=['video-title','video-subtitle','video-speed','video-res','video-photos'].map(byId);
 const mode={busy:false,cancel:false};
 let data=[], landRings=[], objectURL=null, landReady;
 const fontReady=document.fonts?Promise.all([document.fonts.load("400 30px RecapSans"),document.fonts.load("700 30px RecapSans"),document.fonts.load("400 40px RecapSerif")]).catch(()=>{}):Promise.resolve();
 const C={ink:'#183e38',deep:'#112d2b',paper:'#f8f5ed',land:'#cfdbbe',sea:'#204a50',warm:'#f18a5a',muted:'#b9c8be',white:'#fffdf5'};
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const ease=x=>x*x*(3-2*x);
 const fmt=new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
 const entries=()=>[...data].sort((a,b)=>a.date.localeCompare(b.date));
 const validCoord=t=>t.lat!==null&&t.lng!==null&&Number.isFinite(t.lat)&&Number.isFinite(t.lng);
 const mercLat=lat=>Math.log(Math.tan(Math.PI/4+clamp(lat,-85,85)*Math.PI/360))*180/Math.PI;
 const mapRect={x:30,y:205,w:660,h:585};
 function decodeLand(t){
  const arcs=t.arcs.map(arc=>{let x=0,y=0;return arc.map(([dx,dy])=>{x+=dx;y+=dy;return [x*t.transform.scale[0]+t.transform.translate[0],y*t.transform.scale[1]+t.transform.translate[1]];});});
  function ring(ids){let out=[];for(const i of ids){let a=i<0?[...arcs[~i]].reverse():arcs[i];out.push(...(out.length?a.slice(1):a));}return out;}
  const polys=[];function geom(g){if(g.type==='GeometryCollection')g.geometries.forEach(geom);else if(g.type==='Polygon')polys.push(g.arcs.map(ring));else if(g.type==='MultiPolygon')g.arcs.forEach(p=>polys.push(p.map(ring)));}
  geom(t.objects.land);return polys;
 }
 landReady=fetch('./land-110m.json').then(r=>{if(!r.ok)throw Error('Map unavailable');return r.json();}).then(t=>{landRings=decodeLand(t);if(!mode.busy)drawCover();}).catch(()=>{});
 function roundRect(x,y,w,h,r=18){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
 function font(px,weight=600,serif=false){ctx.font=(serif?400:weight>=650?700:400)+' '+px+'px '+(serif?'RecapSerif':'RecapSans');}
 function txt(str,x,y,px,color=C.white,weight=600,serif=false,max=660){font(px,weight,serif);ctx.fillStyle=color;ctx.textAlign='left';ctx.textBaseline='alphabetic';let s=String(str??'');if(ctx.measureText(s).width>max){while(s.length>1&&ctx.measureText(s+'…').width>max)s=s.slice(0,-1);s+='…';}ctx.fillText(s,x,y);}
 function wrap(str,x,y,width,px,lines=2,color=C.white,weight=700,serif=false){
  font(px,weight,serif);const words=String(str||'').trim().split(/\s+/);let line='',rows=[];
  for(const w of words){const next=line?line+' '+w:w;if(ctx.measureText(next).width>width&&line){rows.push(line);line=w;}else line=next;}
  if(line)rows.push(line);if(rows.length>lines){rows=rows.slice(0,lines);rows[lines-1]+='…';}
  rows.forEach((r,i)=>txt(r,x,y+i*px*1.13,px,color,weight,serif,width));return rows.length;
 }
 function bg(){const g=ctx.createLinearGradient(0,0,720,1280);g.addColorStop(0,C.ink);g.addColorStop(1,C.deep);ctx.fillStyle=g;ctx.fillRect(0,0,720,1280);}
 function pointFrame(points){
  const lons=points.map(t=>t.lng),ys=points.map(t=>mercLat(t.lat));
  let minX=lons.length?Math.min(...lons):101,maxX=lons.length?Math.max(...lons):113;
  let minY=ys.length?Math.min(...ys):mercLat(7),maxY=ys.length?Math.max(...ys):mercLat(24);
  const spreadX=Math.max(maxX-minX,2),spreadY=Math.max(maxY-minY,2);
  const fit=Math.min((mapRect.w-110)/spreadX,(mapRect.h-105)/spreadY);
  return {cx:(minX+maxX)/2,cy:(minY+maxY)/2,s:fit};
 }
 function project(lon,lat,f){return [mapRect.x+mapRect.w/2+(lon-f.cx)*f.s, mapRect.y+mapRect.h/2-(mercLat(lat)-f.cy)*f.s];}
 function drawMap(rows,frame,active=-1,t=1){
  ctx.save();roundRect(mapRect.x,mapRect.y,mapRect.w,mapRect.h,28);ctx.clip();ctx.fillStyle=C.sea;ctx.fillRect(mapRect.x,mapRect.y,mapRect.w,mapRect.h);
  ctx.lineWidth=1;ctx.strokeStyle='#b2d3c322';const stride=frame.s>65?1:frame.s>20?5:15;
  for(let lon=-180;lon<=180;lon+=stride){let [x]=project(lon,0,frame);if(x>mapRect.x&&x<mapRect.x+mapRect.w){ctx.beginPath();ctx.moveTo(x,mapRect.y);ctx.lineTo(x,mapRect.y+mapRect.h);ctx.stroke();}}
  for(let lat=-80;lat<=80;lat+=stride){let [,y]=project(0,lat,frame);if(y>mapRect.y&&y<mapRect.y+mapRect.h){ctx.beginPath();ctx.moveTo(mapRect.x,y);ctx.lineTo(mapRect.x+mapRect.w,y);ctx.stroke();}}
  // Public-domain Natural Earth land polygons. No political borders.
  ctx.fillStyle=C.land;ctx.strokeStyle='#a4b49f';ctx.lineWidth=.8;
  for(const poly of landRings){ctx.beginPath();for(const ring of poly){let first=true;for(const [lon,lat] of ring){const [x,y]=project(lon,lat,frame);if(first){ctx.moveTo(x,y);first=false;}else ctx.lineTo(x,y);}ctx.closePath();}ctx.fill('evenodd');ctx.stroke();}
  const known=rows.map((p,i)=>({p,i})).filter(o=>validCoord(o.p));
  ctx.lineWidth=4;ctx.strokeStyle=C.warm;ctx.lineCap='round';ctx.lineJoin='round';
  for(let k=1;k<known.length;k++){
   const a=known[k-1],b=known[k];if(b.i>active)break;const q=b.i===active?ease(clamp(t,0,1)):1;
   const [ax,ay]=project(a.p.lng,a.p.lat,frame),[bx,by]=project(b.p.lng,b.p.lat,frame);ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(ax+(bx-ax)*q,ay+(by-ay)*q);ctx.stroke();
  }
  for(const o of known){if(o.i>active)continue;let [x,y]=project(o.p.lng,o.p.lat,frame);
   if(o.i===active){const pulse=15+7*Math.sin(t*Math.PI);ctx.beginPath();ctx.arc(x,y,pulse,0,Math.PI*2);ctx.fillStyle='#f18a5a55';ctx.fill();}
   ctx.beginPath();ctx.arc(x,y,o.i===active?8:5,0,Math.PI*2);ctx.fillStyle=C.warm;ctx.fill();ctx.strokeStyle=C.white;ctx.lineWidth=2;ctx.stroke();
   if(o.i===active){
    font(17,700);const labelW=Math.min(235,ctx.measureText(o.p.place).width+24);
    const lx=clamp(x+14,mapRect.x+10,mapRect.x+mapRect.w-labelW-10);
    const ly=clamp(y-35,mapRect.y+12,mapRect.y+mapRect.h-64);
    ctx.fillStyle=C.ink;roundRect(lx,ly,labelW,30,9);ctx.fill();txt(o.p.place,lx+12,ly+21,16,C.white,700,false,labelW-24);
   }
  }
  if(!landRings.length)txt('SƠ ĐỒ TỌA ĐỘ',mapRect.x+20,mapRect.y+35,15,'#e5ecd9',700,false,250);
  txt('N',mapRect.x+mapRect.w-49,mapRect.y+35,19,C.white,800,false,34);
  ctx.strokeStyle=C.white;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(mapRect.x+mapRect.w-29,mapRect.y+48);ctx.lineTo(mapRect.x+mapRect.w-29,mapRect.y+25);ctx.lineTo(mapRect.x+mapRect.w-35,mapRect.y+31);ctx.moveTo(mapRect.x+mapRect.w-29,mapRect.y+25);ctx.lineTo(mapRect.x+mapRect.w-23,mapRect.y+31);ctx.stroke();
  ctx.fillStyle='#183e38d9';roundRect(mapRect.x+12,mapRect.y+mapRect.h-37,280,27,10);ctx.fill();txt('Đường nối ước lệ · Natural Earth',mapRect.x+23,mapRect.y+mapRect.h-18,13,C.white,650,false,256);
  ctx.restore();
 }
 function coverImage(img,x,y,w,h){if(!img)return;const s=Math.max(w/img.naturalWidth,h/img.naturalHeight);const sw=w/s,sh=h/s;
  ctx.save();roundRect(x,y,w,h,22);ctx.clip();ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,x,y,w,h);ctx.restore();
 }
 function startScaled(){ctx.setTransform(canvas.width/720,0,0,canvas.height/1280,0,0);bg();}
 function drawCover(){
  if(mode.busy)return;const rows=entries();startScaled();
  txt('•   DUY. / TRAVEL JOURNAL',38,66,22,C.muted,800);
  txt('2 0 2 6',42,152,75,C.paper,500,true);
  const f=pointFrame(rows.filter(validCoord));drawMap(rows,f,rows.length-1);
  wrap(byId('video-title').value||'2026 đi đâu rồi?',39,866,640,57,2,C.paper,500,true);
  wrap(byId('video-subtitle').value,40,1003,640,25,2,C.muted,500);
  txt(rows.length+' ĐỊA ĐIỂM   /   '+new Set(rows.map(t=>t.province.trim().toLowerCase())).size+' TỈNH THÀNH',40,1179,23,C.warm,800,false);
 }
 async function loadImages(rows){
  if(!byId('video-photos').checked)return rows.map(()=>null);
  return Promise.all(rows.map(t=>new Promise(resolve=>{if(!t.photos?.[0])return resolve(null);const img=new Image();let ended=false;const done=v=>{if(ended)return;ended=true;clearTimeout(timer);resolve(v);};const timer=setTimeout(()=>done(null),6000);img.onload=()=>done(img);img.onerror=()=>done(null);img.src=t.photos[0];})));
 }
 function frameAt(rows,images,f,elapsed,duration,opt){
  startScaled();const intro=1.8, outro=2;const total=intro+rows.length*duration+outro;
  txt('•   2026 / NHỮNG NƠI TÔI ĐÃ ĐI',35,59,19,C.muted,800);
  if(elapsed<intro){
   drawMap(rows,f,rows.length-1,1);txt('2026',35,167,77,C.paper,500,true);
   wrap(opt.title,37,876,650,58,2,C.paper,500,true);
   wrap(opt.subtitle,40,1028,640,23,2,C.muted,500);
   txt('01 — 12 · TRAVEL RECAP',40,1195,21,C.warm,800);
  }else if(elapsed>=total-outro){
   drawMap(rows,f,rows.length-1,1);
   const provinces=new Set(rows.map(t=>t.province.trim().toLowerCase())).size;
   txt('Đã đi qua.',38,870,58,C.paper,500,true);
   txt(String(rows.length),38,986,77,C.warm,600,true);txt('địa điểm',175,975,27,C.muted,650);
   txt(String(provinces),38,1090,77,C.warm,600,true);txt('tỉnh / thành',175,1080,27,C.muted,650);
   wrap('Cảm ơn 2026, vì những ký ức.',38,1195,640,27,2,C.paper,650);
  }else{
   const index=Math.min(rows.length-1,Math.floor((elapsed-intro)/duration));
   const p=rows[index],t=((elapsed-intro)%duration)/duration;
   txt(String(index+1).padStart(2,'0')+' / '+String(rows.length).padStart(2,'0'),38,143,44,C.warm,800);
   drawMap(rows,f,index,Math.min(1,t*2.8));
   if(images[index]){
    coverImage(images[index],36,815,258,259);
    wrap(p.place,316,866,365,39,3,C.paper,600,true);wrap(p.province,318,1013,360,25,2,C.muted,650);
   } else{
    wrap(p.place,38,880,645,52,2,C.paper,500,true);wrap(p.province,40,1020,640,28,2,C.muted,650);
   }
   txt(fmt.format(new Date(p.date+'T00:00:00Z')),39,1165,29,C.warm,750);
   txt('TRAVEL DIARY   •   DUY.',39,1222,17,C.muted,700);
  }
  ctx.fillStyle='#ffffff20';ctx.fillRect(38,1248,644,5);ctx.fillStyle=C.warm;ctx.fillRect(38,1248,644*clamp(elapsed/total,0,1),5);
 }
 function lock(busy){mode.busy=busy;preview.disabled=exp.disabled=busy;settings.forEach(x=>x.disabled=busy);cancel.hidden=!busy;cancel.disabled=false;}
 function chooseMime(){if(!globalThis.MediaRecorder||!canvas.captureStream)return null;return ['video/mp4;codecs=avc1.42001f','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))??'';}
 function clearResult(){if(objectURL){result.pause();result.removeAttribute('src');result.load();URL.revokeObjectURL(objectURL);objectURL=null;}result.hidden=true;download.hidden=true;canvas.hidden=false;}
 function stopTracks(stream){stream?.getTracks().forEach(t=>t.stop());}
 async function run(record){
  if(mode.busy)return;const rows=entries();if(!rows.length){status.textContent='Chưa có địa điểm. Vào Quản lý để thêm rồi thử lại.';return;}
  const mime=record?chooseMime():null;if(record&&mime===null){status.textContent='Trình duyệt này chưa hỗ trợ quay Canvas. Hãy thử Safari hoặc Chrome phiên bản mới trên máy tính.';return;}
  let stream=null,rec=null,chunks=[],recDone=null;
  const res=Number(byId('video-res').value)||720;
  canvas.width=res;canvas.height=Math.round(res*16/9);
  const duration=Number(byId('video-speed').value)||2.6;
  const opt={title:byId('video-title').value||'2026 đi đâu rồi?',subtitle:byId('video-subtitle').value};
  const total=1.8+rows.length*duration+2;
  mode.cancel=false;lock(true);clearResult();progress.value=0;status.textContent='Đang chuẩn bị bản đồ và ảnh…';
  try{
   const [images]=await Promise.all([loadImages(rows),Promise.race([landReady,sleep(4000)]),Promise.race([fontReady,sleep(4000)])]);if(mode.cancel)return;
   const f=pointFrame(rows.filter(validCoord));frameAt(rows,images,f,0,duration,opt);
   if(record){
    stream=canvas.captureStream(30);
    rec=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:res===1080?6000000:3500000});
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    recDone=new Promise((resolve,reject)=>{rec.onstop=resolve;rec.onerror=e=>reject(e.error||Error('Không ghi được video'));});
    rec.start();
   }
   status.textContent=record?'Đang tạo video. Giữ trang mở và màn hình sáng.':'Đang xem thử…';
   const started=performance.now();
   await new Promise(resolve=>{
    function animate(now){const elapsed=Math.min(total,(now-started)/1000);if(mode.cancel){resolve();return;}frameAt(rows,images,f,elapsed,duration,opt);progress.value=elapsed/total;if(elapsed<total) requestAnimationFrame(animate);else resolve();}
    requestAnimationFrame(animate);
   });
   if(record&&rec){if(!mode.cancel)await sleep(120);if(rec.state!=='inactive')rec.stop();await recDone;}
   if(mode.cancel){status.textContent='Đã dừng.';progress.value=0;return;}
   if(record){
    if(!chunks.length)throw Error('Trình duyệt không trả về dữ liệu video.');
    const type=(rec.mimeType||mime||'video/webm').split(';')[0];
    const blob=new Blob(chunks,{type});
    objectURL=URL.createObjectURL(blob);result.src=objectURL;result.hidden=false;canvas.hidden=true;
    download.href=objectURL;download.download='duy-travel-2026.'+(type.includes('mp4')?'mp4':'webm');download.hidden=false;
    status.textContent='Video đã tạo xong ('+(type.includes('mp4')?'MP4':'WebM')+'). Xem lại và bấm Lưu video. Video không có nhạc.';
   }else status.textContent='Xem thử xong. Anh có thể bấm Tạo video.';
  }catch(e){status.textContent='Chưa tạo được video: '+(e.message||'Lỗi ghi hình')+'. Thử độ phân giải 720p hoặc trình duyệt khác.';}
  finally{if(rec&&rec.state!=='inactive')rec.stop();stopTracks(stream);lock(false);if(mode.cancel)drawCover();}
 }
 preview.onclick=()=>run(false);exp.onclick=()=>run(true);cancel.onclick=()=>{mode.cancel=true;cancel.disabled=true;status.textContent='Đang dừng…';};
 for(const input of settings)input.addEventListener('input',()=>{if(!mode.busy){clearResult();drawCover();}});
 window.addEventListener('travel:changed',e=>{data=Array.isArray(e.detail)?e.detail:[];if(!mode.busy){clearResult();drawCover();progress.value=0;status.textContent=data.length?'Sẵn sàng tạo clip từ '+data.length+' địa điểm.':'Thêm địa điểm để bắt đầu tạo video.';}});
 data=window.getTravelEntries?.()||[];drawCover();fontReady.then(()=>{if(!mode.busy)drawCover();});
})();
