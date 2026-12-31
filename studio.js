'use strict';
(()=>{
 const el=id=>document.getElementById(id),msg=s=>el('city-msg').textContent=s;
 if(!window.L){msg('Không tải được Leaflet. Hãy kiểm tra mạng và tải lại trang.');return;}
 const map=L.map('city-map',{scrollWheelZoom:false,zoomControl:false}).setView([10.777,106.696],14);
 L.control.zoom({position:'topright'}).addTo(map);
 const tiles=new Map();
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,crossOrigin:'anonymous',attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'})
 .on('tileload',e=>tiles.set(e.tile,e.coords)).on('tileunload',e=>tiles.delete(e.tile)).addTo(map);
 const pins=L.layerGroup().addTo(map),key='duy-city-v1';
 const modes={car:'Ô tô',bike:'Xe đạp',foot:'Đi bộ',moto:'Xe máy'};
 const blank=()=>[{name:'Nhà'},{name:'Chỗ làm'}];
 const sample=()=>[{name:'Chợ Bến Thành',p:[10.7725,106.6981]},{name:'Nhà thờ Đức Bà',p:[10.7798,106.699]},{name:'Thảo Cầm Viên',p:[10.787,106.7059]}];
 let stops=blank(),active=0,kind='car',route=null,demo=false,pending=null,lastRequest=0;
 const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=85&&Math.abs(p[1])<=180;
 const letter=i=>String.fromCharCode(i+65);
 const label=i=>stops[i].name.trim()||'Điểm '+letter(i);
 const km=m=>m<1000?Math.round(m)+' m':(m/1000).toLocaleString('vi-VN',{maximumFractionDigits:2})+' km';
 const complete=()=>stops.every(s=>valid(s.p));
 const path=()=>route?.path||stops.filter(s=>s.p).map(s=>s.p);
 const length=()=>route?.meters??path().reduce((n,p,i,arr)=>i?n+map.distance(p,arr[i-1]):0,0);
 function save(){
  if(demo)return;
  try{localStorage.setItem(key,JSON.stringify({stops,kind,route}));}catch{msg('Trình duyệt chưa lưu được tuyến. Hãy xuất video trước khi rời trang.');}
 }
 function restore(){
  stops=blank();kind='car';route=null;
  try{
   const state=JSON.parse(localStorage.getItem(key));
   if(state?.stops?.length>=2 && state.stops.every(s=>typeof s.name==='string'&&(!s.p||valid(s.p)))&&Object.hasOwn(modes,state.kind)){
    stops=state.stops;kind=state.kind;if(state.route?.path?.every(valid))route=state.route;
   }
  }catch{}
 }
 function cancel(){pending?.abort();pending=null;el('route-go').disabled=el('city-play').disabled=false;}
 function change(){cancel();route=null;save();draw();msg(complete()?(kind==='moto'?'Đã nối các ghim. Thêm điểm rẽ hoặc xem phim.':'Đã nối các ghim. Xem phim ngay hoặc tìm đường theo phố.'):'Chọn điểm '+letter(active)+' trên bản đồ.');}
 function fit(){
  const pts=path();if(!pts.length)return;
  if(pts.length===1)map.setView(pts[0],15,{animate:false});
  else map.fitBounds(pts,{padding:[60,93],maxZoom:18,animate:false});
 }
 function fields(){
  const list=el('stops');list.replaceChildren();
  stops.forEach((s,i)=>{
   const row=document.createElement('div');row.className='way'+(i===active?' active':'');
   row.innerHTML='<button></button><div><input maxlength="45"><input placeholder="Chạm bản đồ hoặc dán tọa độ"></div><button>×</button>';
   const [choose,remove]=row.querySelectorAll('button'),[name,coord]=row.querySelectorAll('input');
   function select(){active=i;[...list.children].forEach((r,k)=>r.classList.toggle('active',k===i));draw();msg('Chạm bản đồ để ghim '+label(i)+'.');}
   choose.textContent=letter(i);choose.onclick=select;choose.title='Chọn '+letter(i);
   name.value=s.name;name.placeholder='Tên điểm '+letter(i);name.setAttribute('aria-label','Tên điểm '+letter(i));
   coord.value=s.p?.join(', ')||'';coord.setAttribute('aria-label','Tọa độ '+letter(i));
   name.onfocus=coord.onfocus=select;
   name.oninput=()=>{s.name=name.value;save();};
   coord.onchange=()=>{
    const p=coord.value.trim().split(/[,;\s]+/).map(Number);
    if(coord.value&&!valid(p)){coord.value=s.p?.join(', ')||'';msg('Dán vĩ độ, kinh độ. Ví dụ 10.7725, 106.6981');return;}
    s.p=coord.value?p:null;change();fit();
   };
   remove.title='Bỏ '+letter(i);remove.setAttribute('aria-label',remove.title);
   remove.onclick=()=>{if(stops.length>2)stops.splice(i,1);else s.p=null;active=Math.min(i,stops.length-1);fields();change();};
   list.append(row);
  });
  el('demo-city').textContent=demo?'Về tuyến của tôi':'Xem mẫu Sài Gòn';
  el('new-city').disabled=demo;
  el('route-go').hidden=kind==='moto';
  el('privacy').textContent=kind==='moto'?'Xe máy dùng đường tự vẽ. Thêm ghim tại các chỗ rẽ để mô phỏng lộ trình.':'Bấm Tìm đường để gửi tọa độ tới routing.openstreetmap.de. Có thể ghim gần nhà để giữ riêng tư.';
  for(const b of document.querySelectorAll('#modes button'))b.setAttribute('aria-pressed',String(b.dataset.kind===kind));
 }
 function draw(){
  pins.clearLayers();
  const pts=path();
  if(pts.length>1){
   L.polyline(pts,{color:'#fff',weight:9,interactive:false}).addTo(pins);
   L.polyline(pts,{color:route?'#007968':'#d85d24',weight:5,dashArray:route?null:'7 9',interactive:false}).addTo(pins);
  }
  stops.forEach((s,i)=>{
   if(!s.p)return;
   const icon=L.divIcon({className:'citypin'+(active===i?' selected':''),html:letter(i),iconSize:[32,32]});
   const pin=L.marker(s.p,{icon,draggable:true,title:label(i)}).addTo(pins);
   pin.on('dragend',()=>place(pin.getLatLng(),i));pin.on('click',()=>{active=i;fields();draw();});
  });
  el('city-state').textContent=(demo?'Mẫu · ':'')+(route?'Theo phố · '+Math.ceil(route.seconds/60)+' phút':complete()?'Nối ghim · '+modes[kind]:'Chọn '+letter(active)+' trên bản đồ');
  el('city-distance').textContent=complete()?km(length()):'';
 }
 function place(pos,i){
  if(Math.abs(pos.lat)>85)return;
  stops[i].p=[+pos.lat.toFixed(6),+pos.wrap().lng.toFixed(6)];
  active=stops.findIndex(s=>!s.p);if(active<0)active=i;
  fields();change();
 }
 map.on('click',e=>place(e.latlng,active));
 el('fit-city').onclick=fit;
 el('reverse').onclick=()=>{stops.reverse();active=0;fields();change();};
 function insert(home){
  if(stops.length>=12)return msg('Mỗi phim có tối đa 12 điểm.');
  if(home&&!stops[0].p)return msg('Ghim điểm đầu trước khi thêm lượt về.');
  active=home?stops.length:stops.length-1;
  stops.splice(active,0,home?{...stops[0]}:{name:''});fields();change();
  el('stops').children[active].scrollIntoView({block:'nearest'});
 }
 el('add-stop').onclick=()=>insert(false);el('homeward').onclick=()=>insert(true);
 el('modes').onclick=e=>{const k=e.target.dataset.kind;if(k&&kind!==k){kind=k;fields();change();}};
 el('new-city').onclick=()=>{if(stops.some(s=>s.p)&&!confirm('Xóa tuyến đang lưu trên trình duyệt để tạo tuyến mới?'))return;stops=blank();active=0;fields();change();};
 el('demo-city').onclick=()=>{
  cancel();demo=!demo;active=0;
  if(demo){stops=sample();kind='car';route=null;}else restore();
  fields();draw();fit();msg(demo?'Bản mẫu tạm thời. Thử Tìm đường rồi bấm Xem phim.':'Đã trở về tuyến riêng trên máy.');
 };
 function check(){
  if(!complete()){active=stops.findIndex(s=>!s.p);fields();draw();msg('Bạn cần ghim '+label(active)+' trên bản đồ.');return false;}
  if(length()<1){msg('Hãy chọn ít nhất hai vị trí khác nhau.');return false;}
  return true;
 }
 el('route-go').onclick=async()=>{
  if(!check()||pending)return;
  if(Date.now()-lastRequest<1200)return msg('Vui lòng đợi một giây rồi thử lại.');
  const req=pending=new AbortController();lastRequest=Date.now();
  el('route-go').disabled=el('city-play').disabled=true;msg('Đang tìm đường '+modes[kind].toLowerCase()+'…');
  const timer=setTimeout(()=>req.abort(),15000);
  try{
   const coords=stops.map(({p})=>p[1]+','+p[0]).join(';');
   const r=await fetch('https://routing.openstreetmap.de/routed-'+kind+'/route/v1/driving/'+coords+'?overview=full&geometries=geojson',{signal:req.signal,credentials:'omit'});
   const result=await r.json(),best=result.routes?.[0];
   if(!r.ok||!best||!best.distance||result.waypoints.some(w=>w.distance>500))throw Error();
   let total=0;
   const ends=best.legs.map(l=>(total+=l.distance)/best.distance);
   const points=best.geometry.coordinates.map(([x,y])=>[y,x]);
   if(!points.every(valid)||pending!==req)return;
   route={path:points,ends,meters:best.distance,seconds:best.duration};
   save();draw();fit();msg('Đã tìm được tuyến. Bấm Xem phim để xem và tải video.');
  }catch{if(pending===req)msg('Chưa tìm được đường. Thử kéo ghim gần đường hơn hoặc xem phim nối ghim.');}
  finally{clearTimeout(timer);if(pending===req)cancel();}
 };
 restore();fields();draw();fit();msg(complete()?'Đã mở tuyến riêng trên máy.':'Chọn A rồi chạm bản đồ để đặt điểm đầu. Hoặc thử mẫu Sài Gòn.');
 new ResizeObserver(()=>{map.invalidateSize();fit();}).observe(el('city-map'));
 if(new URLSearchParams(location.search).has('demo'))el('demo-city').click();
 const dialog=el('cinema'),canvas=el('city-screen'),c=canvas.getContext('2d'),slider=el('seek-city'),pause=el('pause-city'),record=el('record-city'),download=el('save-city'),video=el('city-result'),note=el('film-msg');
 let frame,raf,playing=false,time=0,duration,rec,url,stream;
 function movie(){
  const zoom=map.getZoom(),project=p=>map.project(p,zoom),pts=path().map(project),bounds=L.bounds(pts),center=bounds.getCenter(),size=bounds.getSize();
  const scale=Math.min(538/Math.max(1,size.x),620/Math.max(1,size.y),5);
  const pos=p=>[(p.x-center.x)*scale+360,(p.y-center.y)*scale+614];
  const xy=pts.map(pos),dist=[0];
  for(let i=1;i<pts.length;i++)dist.push(dist.at(-1)+pts[i].distanceTo(pts[i-1]));
  const total=dist.at(-1)||1,meters=length(),ends=route?.ends||dist.slice(1).map(d=>d/total);
  const skin=el('skin').value,accent=skin==='night'?'#83ffe2':skin==='print'?'#ffce64':'#ff8555';
  const base=document.createElement('canvas');base.width=720;base.height=1280;
  const g=base.getContext('2d');g.fillStyle='#183e38';g.fillRect(0,0,720,1280);
  g.filter=skin==='night'?'grayscale(1) invert(1) contrast(1.4) brightness(.82)':skin==='print'?'grayscale(1) sepia(.7)':'none';
  let count=0;
  for(const [img,tile] of tiles){
   if(tile.z!==zoom||!img.naturalWidth)continue;
   const [x,y]=pos(L.point(tile.x*256,tile.y*256));
   g.drawImage(img,x,y,256*scale+1,256*scale+1);count++;
  }
  g.filter='none';
  g.fillStyle=skin==='night'?'#133e4680':'#172f3620';g.fillRect(0,0,720,1280);
  const shade=c.createLinearGradient(0,0,0,1280);
  for(const [at,color] of [[0,'#071e24'],[.16,'#071e24ec'],[.27,'#071e2400'],[.69,'#071e2400'],[.82,'#071e24f7'],[1,'#071e24']])shade.addColorStop(at,color);
  note.textContent=count?'':'Không tải được nền phố. Video dùng sơ đồ tuyến.';
  const drawText=(str,x,y,size,color='#fff',max=630)=>{c.font='bold '+size+'px system-ui';c.fillStyle=color;c.fillText(str,x,y,max);};
  function line(points,color,width){
   c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
   c.lineJoin=c.lineCap='round';c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  function dot(x,y,r,fill){c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();}
  return fraction=>{
   const t=Math.min(1,Math.max(0,(fraction-.06)/.84)),distance=t*total;
   let i=1;while(i<dist.length-1&&dist[i]<distance)i++;
   const ratio=(distance-dist[i-1])/(dist[i]-dist[i-1]||1),[a,b]=xy[i-1],[u,v]=xy[i],x=a+(u-a)*ratio,y=b+(v-b)*ratio;
   const leg=Math.max(0,ends.findIndex((p,i)=>t<=p||i===ends.length-1));
   const follow=el('follow-city').checked?Math.sin(Math.PI*Math.min(1,fraction/.98))**2:0;
   const z=1+.65*follow;
   c.save();c.translate((1-z)*x,(1-z)*y);c.scale(z,z);
   c.drawImage(base,0,0);
   line(xy,'#0a263bbb',16);line(xy,'#ffffffaa',7);
   const passed=xy.slice(0,i);passed.push([x,y]);
   c.shadowColor=accent;c.shadowBlur=16;line(passed,accent,10);c.shadowBlur=0;
   stops.forEach((s,j)=>{
    const [px,py]=pos(project(s.p));
    dot(px,py,21,'#fff');dot(px,py,18,'#092d34');
    c.textAlign='center';drawText(letter(j),px,py+8,22);c.textAlign='left';
   });
   c.restore();c.fillStyle=shade;c.fillRect(0,0,720,1280);
   dot(x,y,37+5*Math.sin(t*45),accent+'66');dot(x,y,29,accent);dot(x,y,25,'#0c2930');
   c.save();c.translate(x,y);c.rotate(Math.atan2(v-b,u-a));
   c.fillStyle='white';c.fill(new Path2D('M18 0 L-13 -13 -6 0 -13 13 Z'));c.restore();
   drawText((demo?'MẪU   /   ':'')+'DUY.   2026     •     '+modes[kind].toUpperCase(),42,73,22,accent);
   drawText(label(leg)+'  →  '+label(leg+1),42,151,43);
   drawText(route?'THEO ĐƯỜNG PHỐ':'NỐI GHIM  /  MÔ PHỎNG',42,211,20,'#c0d5d6');
   drawText(t===1?'ĐÃ ĐẾN  ·  '+label(stops.length-1):'CHẶNG '+(leg+1)+' / '+(stops.length-1),42,1030,26,accent);
   drawText(km(meters*t),42,1120,76,'white',400);
   if(route)drawText('≈ '+Math.ceil(route.seconds/60)+' phút',465,1115,29,'#fff',210);
   line([[44,1170],[676,1170]],'#ffffff44',7);line([[44,1170],[44+t*632,1170]],accent,7);
   drawText('© OpenStreetMap contributors  ·  openstreetmap.org/copyright',42,1240,18,'#dee8e5');
  };
 }
 function freeze(){cancelAnimationFrame(raf);playing=false;pause.textContent=time>=1?'Phát lại':'Tiếp tục';}
 function play(){
  freeze();if(time>=1)time=0;const start=performance.now()-time*duration;
  playing=true;pause.textContent='Tạm dừng';
  function tick(now){
   time=Math.min(1,Math.max(0,(now-start)/duration));frame(time);slider.value=Math.round(time*1000);
   if(time<1)raf=requestAnimationFrame(tick);
   else{freeze();if(rec?.state==='recording')rec.stop();}
  }
  raf=requestAnimationFrame(tick);
 }
 function resetOutput(){
  video.pause();video.hidden=true;canvas.hidden=false;download.hidden=true;
  video.removeAttribute('src');if(url)URL.revokeObjectURL(url);url=null;
 }
 el('city-play').onclick=async()=>{
  if(!check())return;
  fit();el('city-play').disabled=true;
  const until=performance.now()+3000;
  while(performance.now()<until&&(!tiles.size||[...map.getContainer().querySelectorAll('img.leaflet-tile')].some(im=>!im.complete)))await new Promise(r=>setTimeout(r,100));
  if(pending)return;
  el('city-play').disabled=false;if(!check())return;
  duration=parseInt(el('duration').value,10)*1000;time=0;frame=movie();dialog.showModal();play();
 };
 pause.onclick=()=>{if(playing)freeze();else{resetOutput();play();}};
 slider.oninput=()=>{resetOutput();time=+slider.value/1000;freeze();frame(time);};
 function unlock(){stream?.getTracks().forEach(t=>t.stop());stream=null;rec=null;record.disabled=pause.disabled=slider.disabled=false;record.textContent='Xuất video ↓';}
 record.onclick=()=>{
  if(!window.MediaRecorder||!canvas.captureStream){note.textContent='Hãy thử Chrome hoặc Safari mới để xuất phim.';return;}
  try{
   resetOutput();freeze();const chunks=[];
   const mime=['video/mp4;codecs=avc1.42001f','video/mp4','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
   stream=canvas.captureStream(30);
   const writer=rec=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:4500000});
   writer.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
   writer.onerror=()=>{note.textContent='Không ghi được phim trên trình duyệt này.';unlock();};
   writer.onstop=()=>{
    if(rec!==writer)return;unlock();
    if(!chunks.length){note.textContent='Không ghi được hình. Hãy thử trình duyệt khác.';return;}
    const type=writer.mimeType.split(';')[0]||chunks[0].type;
    url=URL.createObjectURL(new Blob(chunks,{type}));download.href=url;download.download='duy-city.'+(type.includes('mp4')?'mp4':'webm');
    video.src=url;video.hidden=download.hidden=false;canvas.hidden=true;note.textContent='Phim đã sẵn sàng. Bấm Lưu video để tải về.';
   };
   time=0;frame(0);canvas.toDataURL('image/jpeg',.1);writer.start();
   record.disabled=pause.disabled=slider.disabled=true;record.textContent='Đang xuất…';note.textContent='Giữ tab này mở cho tới khi hoàn tất.';play();
  }catch{unlock();note.textContent='Không thể xuất phim. Hãy thử lại trên Chrome.';}
 };
 el('exit-film').onclick=()=>dialog.close();
 dialog.onclose=()=>{freeze();if(rec?.state==='recording')rec.stop();unlock();resetOutput();};
})();
