'use strict';
(()=>{
 const el=id=>document.getElementById(id),msg=s=>el('city-msg').textContent=s;
 const map=Orb.mount(el('city-map'),(p,i=active)=>place(p,i),i=>{active=i;fields();draw();});
 const key='duy-city-v1';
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
 const length=()=>route?.meters??path().reduce((n,p,i,arr)=>i?n+Orb.distance(p,arr[i-1]):0,0);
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
 function change(){cancel();route=null;save();draw();msg(complete()?(kind==='moto'?'Đã nối các ghim. Thêm điểm rẽ hoặc xem phim.':'Đã nối các ghim. Xem phim ngay hoặc tìm đường theo phố.'):'Chọn điểm '+letter(active)+' trên địa cầu.');}
 function fit(){map.fit(path());}
 function fields(){
  const list=el('stops');list.replaceChildren();
  stops.forEach((s,i)=>{
   const row=document.createElement('div');row.className='way'+(i===active?' active':'');
   row.innerHTML='<button></button><div><input maxlength="45"><input placeholder="Chạm địa cầu hoặc dán tọa độ"></div><button>×</button>';
   const [choose,remove]=row.querySelectorAll('button'),[name,coord]=row.querySelectorAll('input');
   function select(){active=i;[...list.children].forEach((r,k)=>r.classList.toggle('active',k===i));draw();msg('Chạm địa cầu để ghim '+label(i)+'.');}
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
  map.update(stops.map((s,i)=>({p:s.p,label:letter(i)})),path(),active);
  el('city-state').textContent=(demo?'Mẫu · ':'')+(route?'Theo phố · '+Math.ceil(route.seconds/60)+' phút':complete()?'Nối ghim · '+modes[kind]:'Chọn '+letter(active)+' trên địa cầu');
  el('city-distance').textContent=complete()?km(length()):'';
 }
 function place(pos,i){
  if(!valid(pos))return;
  stops[i].p=pos.map(v=>+v.toFixed(6));
  active=stops.findIndex(s=>!s.p);if(active<0)active=i;
  fields();change();
 }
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
  if(!complete()){active=stops.findIndex(s=>!s.p);fields();draw();msg('Bạn cần ghim '+label(active)+' trên địa cầu.');return false;}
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
 restore();fields();draw();fit();msg(complete()?'Đã mở tuyến riêng trên máy.':'Kéo để xoay, bấm + để phóng gần. Chạm địa cầu để ghim A rồi B.');
 if(new URLSearchParams(location.search).has('demo'))el('demo-city').click();
 const dialog=el('cinema'),canvas=el('city-screen'),c=canvas.getContext('2d'),slider=el('seek-city'),pause=el('pause-city'),record=el('record-city'),download=el('save-city'),video=el('city-result'),note=el('film-msg');
 let frame,raf,playing=false,time=0,duration,rec,url,stream;
 function movie({cam,base}){
  const pts=Orb.trace(path()),xy=pts.map(cam.forward),dist=[0];
  for(let i=1;i<pts.length;i++)dist.push(dist.at(-1)+Orb.distance(pts[i],pts[i-1]));
  const total=dist.at(-1)||1,meters=length();
  let traveled=0;
  const ends=route?.ends||stops.slice(1).map((s,i)=>(traveled+=Orb.distance(stops[i].p,s.p))/meters);
  const skin=el('skin').value,accent=skin==='night'?'#83ffe2':skin==='print'?'#ffce64':'#55f7e3';
  const world=cam.local?Orb.sphere(Orb.look(cam.center,0),null,620):base;
  const bg=document.createElement('canvas');bg.width=720;bg.height=1280;
  const g=bg.getContext('2d');Orb.sky(g,720,1280);
  Orb.globe(g,base,360,615,316,cam.local?skin:'day');
  note.textContent='';
  const drawText=(str,x,y,size,color='#fff',max=630)=>{c.font='bold '+size+'px system-ui';c.fillStyle=color;c.fillText(str,x,y,max);};
  function line(points,color,width){
   c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
   c.lineJoin=c.lineCap='round';c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  function dot(x,y,r,fill){c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();}
  return fraction=>{
   const t=Math.min(1,Math.max(0,(fraction-.17)/.69)),distance=t*total;
   let i=1;while(i<dist.length-1&&dist[i]<distance)i++;
   const ratio=(distance-dist[i-1])/(dist[i]-dist[i-1]||1);
   const leg=Math.max(0,ends.findIndex((p,i)=>t<=p||i===ends.length-1));
   const [a,b]=xy[i-1],[u,v]=xy[i],x=360+316*(a+(u-a)*ratio),y=615+316*(b+(v-b)*ratio);
   const mix=Math.min(1,fraction/.16,(1-fraction)/.11);
   const follow=el('follow-city').checked ? .055*Math.sin(Math.PI*t)**2:0;
   if(mix<1){Orb.sky(c,720,1280);Orb.globe(c,world,360,615,290+mix*26);}
   c.save();c.globalAlpha=mix;
   c.translate(-follow*x,-follow*y);c.scale(1+follow,1+follow);
   c.drawImage(bg,0,0);
   const screen=xy.map(([x,y])=>[360+x*316,615+y*316]);
   line(screen,'#0a263bbb',15);line(screen,'#ffffffaa',6);
   const passed=screen.slice(0,i);passed.push([x,y]);
   c.shadowColor=accent;c.shadowBlur=16;line(passed,accent,9);c.shadowBlur=0;
   stops.forEach((s,j)=>{
    const q=cam.forward(s.p);if(!q)return;
    const px=360+316*q[0],py=615+316*q[1];
    dot(px,py,20,'#fff');dot(px,py,17,'#092d34');
    c.textAlign='center';drawText(letter(j),px,py+8,22);c.textAlign='left';
   });
   dot(x,y,37+5*Math.sin(t*45),accent+'66');dot(x,y,29,accent);dot(x,y,25,'#0c2930');
   c.save();c.translate(x,y);c.rotate(Math.atan2(v-b,u-a));
   c.fillStyle='white';c.fill(new Path2D('M18 0 L-13 -13 -6 0 -13 13 Z'));c.restore();c.restore();
   drawText((demo?'MẪU   /   ':'')+'DUY.   2026     •     '+modes[kind].toUpperCase(),42,73,22,accent);
   drawText(label(leg)+'  →  '+label(leg+1),42,151,43);
   drawText(route?'THEO ĐƯỜNG PHỐ':'NỐI GHIM  /  MÔ PHỎNG',42,211,20,'#c0d5d6');
   drawText(t===1?'ĐÃ ĐẾN  ·  '+label(stops.length-1):'CHẶNG '+(leg+1)+' / '+(stops.length-1),42,1030,26,accent);
   drawText(km(meters*t),42,1120,76,'white',400);
   if(route)drawText('≈ '+Math.ceil(route.seconds/60)+' phút',465,1115,29,'#fff',210);
   line([[44,1170],[676,1170]],'#ffffff44',7);line([[44,1170],[44+t*632,1170]],accent,7);
   drawText('NASA  ·  © OpenStreetMap contributors  ·  openstreetmap.org/copyright',42,1240,18,'#dee8e5');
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
  const view=await map.snapshot();
  if(pending)return;
  el('city-play').disabled=false;if(!check())return;
  if(!view.base||Orb.trace(path()).some(p=>!view.cam.forward(p)))return msg('Tuyến nằm ngoài bán cầu đang xem. Hãy chọn các điểm gần hơn.');
  duration=parseInt(el('duration').value,10)*1000;time=0;frame=movie(view);dialog.showModal();play();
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
