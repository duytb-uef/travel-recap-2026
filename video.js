'use strict';
(() => {
 const byId=id=>document.getElementById(id);
 const canvas=byId('video-canvas'),ctx=canvas.getContext('2d');
 const result=byId('video-result'), download=byId('video-download'), status=byId('video-status'),progress=byId('video-progress');
 const preview=byId('video-preview'),exp=byId('video-export'),cancel=byId('video-cancel');
 const settings=['flight-color','flight-km','video-title','video-subtitle','video-speed','video-res','video-photos'].map(byId);
 const mode={busy:false,cancel:false};
 let data=[], landRings=[], objectURL=null, landReady;
 let satellite=null;
 const ready=Promise.resolve(window.earthLayer).then(layer=>{satellite=layer;if(!mode.busy)drawCover();});
 const palette=['#ffdc46','#fc6792','#55ffcb','#ad91ff','#73deff'];
 const fontReady=document.fonts?Promise.all([document.fonts.load("400 30px RecapSans"),document.fonts.load("700 30px RecapSans"),document.fonts.load("400 40px RecapSerif")]).catch(()=>{}):Promise.resolve();
 const C={ink:'#183e38',deep:'#112d2b',paper:'#f8f5ed',land:'#cfdbbe',sea:'#204a50',warm:'#f18a5a',muted:'#b9c8be',white:'#fffdf5'};
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const ease=x=>x*x*(3-2*x);
 const fmt=new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
 const entries=()=>[...data].sort((a,b)=>a.date.localeCompare(b.date));
 const validCoord=t=>t.lat!==null&&t.lng!==null&&Number.isFinite(t.lat)&&Number.isFinite(t.lng);
 const demo=[
  ['TP.HCM',10.78,106.7],['Hà Nội',21.03,105.85],['Tokyo',35.68,139.69],['Sydney',-33.87,151.21]
 ].map(([place,lat,lng],i)=>({place,province:['Hồ Chí Minh','Hà Nội','Tokyo','New South Wales'][i],lat,lng,date:'2026-0'+(i+1)+'-15',photos:[],sample:true}));
 function decodeLand(t){
  const arcs=t.arcs.map(arc=>{let x=0,y=0;return arc.map(([dx,dy])=>{x+=dx;y+=dy;return [x*t.transform.scale[0]+t.transform.translate[0],y*t.transform.scale[1]+t.transform.translate[1]];});});
  function ring(ids){let out=[];for(const i of ids){let a=i<0?[...arcs[~i]].reverse():arcs[i];out.push(...(out.length?a.slice(1):a));}return out;}
  const polys=[];function geom(g){if(g.type==='GeometryCollection')g.geometries.forEach(geom);else if(g.type==='Polygon')polys.push(g.arcs.map(ring));else if(g.type==='MultiPolygon')g.arcs.forEach(p=>polys.push(p.map(ring)));}
  geom(t.objects.land);return polys;
 }
 landReady=fetch('./land-110m.json').then(r=>{if(!r.ok)throw Error('Map unavailable');return r.json();}).then(t=>{landRings=decodeLand(t).map(poly=>poly.map(ring=>ring.map(([x,y])=>unit(x,y))));if(!mode.busy)drawCover();}).catch(()=>{});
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
  const stops=[];
  rows.forEach((p,i)=>{
   if(!validCoord(p))return;
   const v=unit(p.lng,p.lat),prev=stops.at(-1);
   const angle=prev?Math.acos(clamp(dot(prev.v,v),-1,1)):0;
   stops.push({v,i,p,prev,km:6371*angle,color:byId('flight-color').value||palette[(stops.length+4)%5],path:prev?leg(prev.v,v):null});
  });
  return stops;
 }
 function disk(x,y,r,color){
  ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=color;ctx.fill();
 }
 function drawMap(rows,stops,active=-1,t=1,spin=0,zoom=0){
  const visible=stops.filter(p=>p.i<=active),last=visible.at(-1);
  const current=last?.i===active?last:null;
  const moving=current?.path && dot(current.v,current.prev.v)<1-1e-12;
  const focus=moving?current.path(t):last?.v||stops[0]?.v||unit(106,16);
  const lon=Math.atan2(focus[0],focus[2])+spin,lat=Math.asin(clamp(focus[1],-1,1))-.06*(1-zoom);
  const right=[Math.cos(lon),0,-Math.sin(lon)];
  const north=[-Math.sin(lon)*Math.sin(lat),Math.cos(lat),-Math.cos(lon)*Math.sin(lat)];
  const front=unit(lon/rad,lat/rad),cy=448+172*zoom;
  const R=288+33*zoom;
  ctx.save();ctx.translate(360,cy);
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
  const project=(stop,u)=>{
   const v=stop.path(u),a=stop.prev.v,b=stop.v;
   const dx=dot(b,right)-dot(a,right),dy=dot(a,north)-dot(b,north);
   const d=Math.hypot(dx,dy),bend=Math.sin(Math.PI*u)*Math.min(66,Math.max(zoom*48,R*d*.17))/(d||1);
   return [R*dot(v,right)-dy*bend,-R*dot(v,north)+dx*bend,dot(v,front)];
  };
  ctx.lineCap='round';
  for(const stop of visible){
   if(!stop.path)continue;
   const end=stop===current?t:1;
   ctx.beginPath();let pen=false;
   for(let j=0;j<=64;j++){
    const [x,y,z]=project(stop,end*j/64);
    if(z<0){pen=false;continue;}
    if(pen)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    pen=true;
   }
   ctx.lineWidth=10;ctx.strokeStyle='#04112485';ctx.stroke();
   ctx.lineWidth=6;ctx.strokeStyle=stop.color;ctx.stroke();
  }
  for(const stop of visible){
   if(dot(stop.v,front)<0)continue;
   const x=R*dot(stop.v,right),y=-R*dot(stop.v,north);
   disk(x,y,7,C.white);disk(x,y,5,'#ed6226');
  }
  if(moving && t<1){
   const [x,y]=project(current,t),a=project(current,t-.001),b=project(current,t+.001);
   ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]));
   ctx.shadowColor='#00142a';ctx.shadowBlur=10;ctx.shadowOffsetY=4;
   ctx.fillStyle='white';
   ctx.fill(new Path2D('M44 0 Q42 -6 30 -6 L11 -7 -10 -39 -17 -39 -9 -6 -30 -4 -39 -15 -43 -15 -39 0 -43 15 -39 15 -30 4 -9 6 -17 39 -10 39 11 7 30 6 Q42 6 44 0'));
   ctx.restore();
  }
  ctx.restore();
  if(zoom>0){
   ctx.save();ctx.globalAlpha=zoom;
   const fade=ctx.createLinearGradient(0,0,0,1280);
   for(const [at,c] of [[0,'#02152cec'],[.24,'#02152c00'],[.55,'#02152c00'],[.86,'#02152cdf'],[1,'#02152cff']])fade.addColorStop(at,c);
   ctx.fillStyle=fade;ctx.fillRect(0,0,720,1280);
   ctx.shadowColor='#031220';ctx.shadowBlur=6;
   txt(moving?current.prev.p.place+'  →  '+current.p.place:rows[active].place,38,104,32,C.white,700,false,642);
   if(moving && byId('flight-km').checked){
    const distance=current.km*t;
    txt('+ '+(distance<1?Math.round(distance*1000)+' m':Math.round(distance).toLocaleString('vi-VN')+' km'),38,180,56,'#ffdc46',700);
   }
   if(current){
    const x=R*dot(current.v,right),y=-R*dot(current.v,north);
    if(dot(current.v,front)>0 && Math.abs(x)<334 && y>-330 && y<262){
     font(23,700);
     const width=Math.min(330,ctx.measureText(current.p.place).width+38);
     const left=clamp(360+x-width/2,15,705-width);
     ctx.fillStyle='#071b32db';roundRect(left,cy+y+42,width,46,12);ctx.fill();
     txt(current.p.place,left+19,cy+y+73,23,C.white,700,false,width-38);
    }
   }
   ctx.restore();
  }
  if(rows[0]?.sample)txt('BẢN MẪU',555,48,19,C.warm,700,false,140);
  txt(textured?'NASA Blue Marble':'Natural Earth',520,1220,16,C.muted,400,false,170);
 }
 function coverImage(img,x,y,w,h){if(!img)return;const s=Math.max(w/img.naturalWidth,h/img.naturalHeight);const sw=w/s,sh=h/s;
  ctx.save();roundRect(x,y,w,h,22);ctx.clip();ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,x,y,w,h);ctx.restore();
 }
 function startScaled(){ctx.setTransform(canvas.width/720,0,0,canvas.height/1280,0,0);bg();}
 function drawCover(){
  if(mode.busy)return;const rows=data.length?entries():demo;startScaled();
  txt('•   DUY. / TRAVEL JOURNAL',38,66,22,C.muted,800);
  txt('2 0 2 6',42,152,75,C.paper,500,true);
  const f=pointFrame(rows);drawMap(rows,f,rows.length-1);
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
   drawMap(rows,f,0,1,-1.4*(1-ease(elapsed/intro)));txt('2026',35,167,77,C.paper,500,true);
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
   const zoom=ease(clamp(Math.min(elapsed-intro,total-outro-elapsed)/.85,0,1));
   drawMap(rows,f,index,ease(clamp(t/.82,0,1)),0,zoom);
   const detail=p.place===p.province?'Chặng '+(index+1)+' / '+rows.length:p.province;
   if(images[index]){
    coverImage(images[index],36,911,230,230);
    wrap(p.place,300,955,365,39,3,C.paper,600,true);wrap(detail,300,1110,360,25,2,C.muted,650);
   } else{
    wrap(p.place,38,980,645,52,2,C.paper,500,true);wrap(detail,40,1110,640,28,2,C.muted,650);
   }
   txt(fmt.format(new Date(p.date+'T00:00:00Z')),39,1180,29,C.warm,750);
   txt('TRAVEL DIARY   •   DUY.',39,1222,17,C.muted,700);
  }
  ctx.fillStyle='#ffffff20';ctx.fillRect(38,1248,644,5);ctx.fillStyle=C.warm;ctx.fillRect(38,1248,644*clamp(elapsed/total,0,1),5);
 }
 function lock(busy){mode.busy=busy;preview.disabled=busy;exp.disabled=busy||!data.length;settings.forEach(x=>x.disabled=busy);cancel.hidden=!busy;cancel.disabled=false;}
 function chooseMime(){if(!globalThis.MediaRecorder||!canvas.captureStream)return null;return ['video/mp4;codecs=avc1.42001f','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))??'';}
 function clearResult(){if(objectURL){result.pause();result.removeAttribute('src');result.load();URL.revokeObjectURL(objectURL);objectURL=null;}result.hidden=true;download.hidden=true;canvas.hidden=false;}
 function stopTracks(stream){stream?.getTracks().forEach(t=>t.stop());}
 async function run(record){
  if(mode.busy)return;const rows=!record&&!data.length?demo:entries();if(!rows.length){status.textContent='Chưa có địa điểm. Thêm địa điểm rồi thử lại.';return;}
  const mime=record?chooseMime():null;if(record&&mime===null){status.textContent='Trình duyệt này chưa hỗ trợ quay Canvas. Hãy thử Safari hoặc Chrome phiên bản mới trên máy tính.';return;}
  let stream=null,rec=null,chunks=[],recDone=null;
  const dialog=byId('screen');
  if(!dialog.open)dialog.showModal();
  byId('play-actions').append(cancel,progress,status,download);
  const res=Number(byId('video-res').value)||720;
  canvas.width=res;canvas.height=Math.round(res*16/9);
  const duration=Number(byId('video-speed').value)||2.6;
  const opt={title:byId('video-title').value||'2026 đi đâu rồi?',subtitle:byId('video-subtitle').value};
  const total=1.8+rows.length*duration+2;
  mode.cancel=false;lock(true);clearResult();progress.value=0;status.textContent='Đang chuẩn bị bản đồ và ảnh…';
  try{
   const [images]=await Promise.all([loadImages(rows),Promise.race([ready,sleep(4500)]),Promise.race([landReady,sleep(4000)]),Promise.race([fontReady,sleep(4000)])]);if(mode.cancel)return;
   const f=pointFrame(rows);frameAt(rows,images,f,0,duration,opt);
   if(record){
    stream=canvas.captureStream(30);
    rec=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:res===1080?6000000:3500000});
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    recDone=new Promise((resolve,reject)=>{rec.onstop=resolve;rec.onerror=e=>reject(e.error||Error('Không ghi được video'));});
    rec.start();
   }
   status.textContent=record?'Đang tạo video. Giữ trang mở và màn hình sáng.':'Đang xem thử…';
   const started=performance.now();
   await new Promise((resolve,reject)=>{
    function animate(now){const elapsed=Math.min(total,(now-started)/1000);if(mode.cancel){resolve();return;}try{frameAt(rows,images,f,elapsed,duration,opt);}catch(e){reject(e);return;}progress.value=elapsed/total;if(elapsed<total) requestAnimationFrame(animate);else resolve();}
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
   }else status.textContent=rows[0].sample?'Đã xem hành trình mẫu. Thêm điểm của bạn trên địa cầu.':'Xem thử xong. Bạn có thể bấm Tạo video.';
  }catch(e){status.textContent='Chưa tạo được video: '+(e.message||'Lỗi ghi hình')+'. Thử độ phân giải 720p hoặc trình duyệt khác.';}
  finally{if(rec&&rec.state!=='inactive')rec.stop();stopTracks(stream);lock(false);if(mode.cancel)drawCover();}
 }
 const screenDialog=byId('screen');
 byId('close-screen').onclick=()=>screenDialog.close();
 screenDialog.onclose=()=>{
  if(mode.busy)cancel.click();
  result.pause();
  document.querySelector('.video-buttons').append(cancel);
  byId('video-section').append(progress,status,download);
 };
 preview.onclick=()=>run(false);exp.onclick=()=>run(true);cancel.onclick=()=>{mode.cancel=true;cancel.disabled=true;status.textContent='Đang dừng…';};
 for(const input of settings)input.addEventListener('input',()=>{if(!mode.busy){clearResult();drawCover();}});
 window.addEventListener('travel:changed',e=>{data=Array.isArray(e.detail)?e.detail:[];if(!mode.busy){clearResult();drawCover();progress.value=0;preview.textContent=data.length?'Xem thử ▶':'Xem thử mẫu ▶';exp.disabled=!data.length;status.textContent=!data.length?'Xem thử hành trình mẫu hoặc thêm địa điểm để tạo video riêng.':new Set(data.filter(validCoord).map(p=>[p.lat,p.lng].join(','))).size<2?'Cần hai vị trí khác nhau trên bản đồ để vẽ đường đi.':'Sẵn sàng tạo clip từ '+data.length+' địa điểm.';}});
 data=window.getTravelEntries?.()||[];drawCover();fontReady.then(()=>{if(!mode.busy)drawCover();});
})();
