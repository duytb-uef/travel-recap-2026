'use strict';
const $ = s => document.querySelector(s);
const editMode = !new URLSearchParams(location.search).has('public');
const form = $('#trip-form');
const fields = form.elements;
const categories = ['Khám phá','Đi chơi','Ăn uống','Công việc','Kỷ niệm','Khác'];
const text = (tag, value, cls) => {const el = document.createElement(tag); if(cls) el.className=cls; el.textContent=value; return el;};
const uid = () => globalThis.crypto?.randomUUID?.() || 'trip-'+Date.now()+'-'+Math.random().toString(16).slice(2);
let trips=[], photos=[], map, pendingPin, dbPromise;
window.getTravelEntries=()=>route.map(t=>({...t,photos:[...t.photos]}));
let places=[],route=[];
const roundTrip=$('#round-trip');
const routeKey='round-trip:'+location.pathname+(editMode?'':'public');
try{roundTrip.checked=localStorage.getItem(routeKey)!=='off';}catch{}
roundTrip.onchange=()=>{
 try{localStorage.setItem(routeKey,roundTrip.checked?'on':'off');}catch{}
 render();
};
let publishedReadFailed = false;
const status = message => { $('#editor-status').textContent = message; };
const normalize = value => value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').trim();
function dateValid(s){ if(typeof s !== 'string' || !/^2026-\d{2}-\d{2}$/.test(s)) return false; const d = new Date(s+'T00:00:00Z'); return Number.isFinite(+d) && d.toISOString().slice(0,10)===s; }
function photoValid(s){return typeof s==='string' && (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) || /^\.?(?:\/)?images\/[A-Za-z0-9._/-]+\.(?:jpe?g|png|webp)$/i.test(s) && !s.includes('..'));}
const addressLabel=t=>[t.ward,t.province].filter(Boolean).join(', ');
function showWard(p){
 const label=$('#vn-ward');
 label.hidden=!p?.ward;
 label.textContent=p?.ward?'Theo vị trí ghim · '+addressLabel(p):'';
 fields.province.readOnly=!!p?.ward;
}
function cleanTrip(t){
 if(!t || typeof t !== 'object' || typeof t.place!=='string'||!t.place.trim()||typeof t.province!=='string'||!t.province.trim()||(t.date!=null&&!dateValid(t.date))) throw new Error('Dữ liệu địa điểm hoặc ngày không hợp lệ.');
 const lat=t.lat===null||t.lat===''||t.lat===undefined?null:Number(t.lat);
 const lng=t.lng===null||t.lng===''||t.lng===undefined?null:Number(t.lng);
 if((lat===null)!==(lng===null) || (lat!==null&&(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180))) throw new Error('Tọa độ phải gồm cả vĩ độ và kinh độ hợp lệ.');
 const p = Array.isArray(t.photos)?t.photos:[];
 if(p.length>4 || p.some(v=>!photoValid(v))) throw new Error('Ảnh không hợp lệ hoặc quá 4 ảnh.');
 const country=String(t.country||'').toUpperCase();
 const scenery=['beach','mountain','city','home','airport'].includes(t.scenery)?t.scenery:'';
 return {...(scenery?{scenery}:{}),...(lat!==null&&/^[A-Z]{2}$/.test(country)?{country}:{}),...(lat===null&&t.nameOnly===true?{nameOnly:true}:{}),id:typeof t.id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(t.id)?t.id:uid(),place:t.place.trim().slice(0,100),province:t.province.trim().slice(0,80),...VnAddress.resolve({lat,lng,country,province:t.province,nameOnly:lat===null&&t.nameOnly}),date:t.date,visits:visitCount(t.visits),category:categories.includes(t.category)?t.category:'Khác',lat,lng,note:typeof t.note==='string'?t.note.slice(0,1200):'',photos:p};
}
function validateData(data){
 if(!Array.isArray(data)) throw new Error('File JSON phải chứa danh sách địa điểm.');
 const clean=data.map(cleanTrip); const ids=new Set();
 for(const t of clean){if(ids.has(t.id))t.id=uid();ids.add(t.id);}
 // The saved array is the itinerary, including when every entry has a date.
 return clean;
}
function openDB(){
 if(!dbPromise) dbPromise=new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){reject(new Error('Không có IndexedDB'));return;}
  const request=indexedDB.open('duy-travel-recap-2026-'+location.pathname,1);
  request.onupgradeneeded=()=>request.result.createObjectStore('drafts');
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
 });
 return dbPromise;
}
async function getDraft(){const db=await openDB();return new Promise((res,rej)=>{const r=db.transaction('drafts','readonly').objectStore('drafts').get('trips');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
async function saveDraft(){try{const db=await openDB();await new Promise((res,rej)=>{const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put(trips,'trips');tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error);});status('Đã lưu trên trình duyệt.');return true;}catch(e){status('Không thể lưu bản nháp trên thiết bị. Xuất JSON ngay để giữ dữ liệu.');return false;}}
const hasCoord=t=>t.lat!==null&&t.lng!==null;
function initMap(){
 map=Orb.mount($('#map'),editMode?p=>{
  $('#single-tab').click();lookup?.abort();lookup=null;$('#matches').replaceChildren();selectedName=null;fields.country.value='';fields.lat.value=p[0].toFixed(6);fields.lng.value=p[1].toFixed(6);
  const admin=VnAddress.at(...p);
  fields.province.value=admin?.province||'';fields.country.value=admin?.country||'';showWard(admin);
  pendingPin=p;showPins();$('#hint').textContent='Đã ghim '+fields.lat.value+', '+fields.lng.value;status('Đã ghim trên địa cầu. Điền tên và lưu địa điểm.');
 }:null,i=>{
  const t=places[i];if(!t)return;
  $('#map-help').textContent=t.place+' · '+addressLabel(t);
  map.set([t.lat,t.lng],2);
 });
 if(editMode)$('#map-help').textContent='Chọn kết quả để ghim · Kéo để xoay · ◎ Toàn cầu';
}
function showPins(){
 const pts=places.map(t=>({p:[t.lat,t.lng],label:String(route.indexOf(t)+1)}));
 const path=route.map(t=>hasCoord(t)?[t.lat,t.lng]:null);
 if(pendingPin){pts.push({p:pendingPin,label:'+'});path.push(pendingPin);}
 map.update(pts,path,pendingPin?pts.length-1:-1);
}
function getFiltered(){
 const q=normalize($('#search').value),category=$('#category-filter').value;
 return [...trips].filter(t=>(!q||normalize(t.place+' '+addressLabel(t)+' '+t.note).includes(q))&&(!category||t.category===category));
}
function button(label, click){const b=text('button',label,'outline');b.type='button';b.addEventListener('click',click);return b;}
function openPhoto(src){
 const dialog=document.createElement('dialog');dialog.className='lightbox';
 const img=document.createElement('img');img.src=src;img.alt='Ảnh kỷ niệm';
 const close=text('button','×');close.type='button';close.setAttribute('aria-label','Đóng ảnh');close.onclick=()=>dialog.close();
 dialog.append(img,close);document.body.append(dialog);dialog.onclick=e=>{if(e.target===dialog)dialog.close();};dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
function createCard(t){
 const card=document.createElement('article');card.className='card';card.id='trip-'+t.id;
 if(t.photos[0]){const img=document.createElement('img');img.className='card-cover';img.src=t.photos[0];img.alt=t.place;img.loading='lazy';img.onclick=()=>openPhoto(img.src);img.tabIndex=0;img.addEventListener('keydown',e=>{if(e.key==='Enter')openPhoto(img.src);});card.append(img);}
 else{const cover=text('div','✳','card-cover no-photo');cover.setAttribute('aria-hidden','true');card.append(cover);}
 const body=document.createElement('div');body.className='card-body';
 const top=document.createElement('div');top.className='card-top';top.append(text('span','Điểm '+(trips.indexOf(t)+1)+(t!==trips[0]&&t.visits>1?' · '+t.visits+' lần':'')),text('span',t.category,'tag'));
 body.append(top,text('h3',t.place),text('p',addressLabel(t),'province'));if(t.note)body.append(text('p',t.note,'note'));card.append(body);
 if(t.photos.length>1){const gallery=document.createElement('div');gallery.className='gallery';for(const [i,src] of t.photos.entries()){const img=document.createElement('img');img.src=src;img.alt='Ảnh '+(i+1)+' - '+t.place;img.loading='lazy';img.tabIndex=0;img.onclick=()=>openPhoto(src);img.addEventListener('keydown',e=>{if(e.key==='Enter')openPhoto(src);});gallery.append(img);}card.append(gallery);}
 const actions=document.createElement('div');actions.className='card-actions';
 if(hasCoord(t)&&map)actions.append(button('Xem bản đồ ↗',()=>{location.hash='map-section';map.set([t.lat,t.lng],2);$('#map-help').textContent=t.place;}));
 if(editMode){actions.append(button('Sửa',()=>editTrip(t)),button('Xóa',async()=>{if(!confirm('Xóa địa điểm "'+t.place+'" khỏi bản nháp?'))return;trips=trips.filter(p=>p.id!==t.id);if(fields.id.value===t.id)resetForm();render();await saveDraft();}));}
 if(actions.children.length)card.append(actions);
 return card;
}
function renderMap(filtered){
 places=filtered.filter(t=>hasCoord(t)&&!t.returning&&(!t.visit||t.visit===1));showPins();
 if(places.length)map.fit(places.map(t=>[t.lat,t.lng]));else map.set([14,106],0);
 $('#map-help').textContent=route.some(t=>!hasCoord(t))?'Chặng chỉ có tên sẽ hiện trong video minh họa.':'Kéo để xoay · Cuộn để phóng gần · ◎ Toàn cầu';
 renderOrder();
 if(!fields.id.value)$('#step-title').textContent=trips.length?'Điểm đến tiếp theo':'Điểm xuất phát';
}
const sortTrips=$('#sort-trips');
let sorting=false;
sortTrips.onclick=()=>{sorting=!sorting;renderOrder();};
function renderOrder(){
 const list=$('#route-list');list.replaceChildren();
 sortTrips.hidden=!editMode||trips.length<2;
 if(sortTrips.hidden)sorting=false;
 sortTrips.textContent=sorting?'Xong':'Sắp xếp';
 sortTrips.setAttribute('aria-pressed',String(sorting));
 $('#sort-help').hidden=!sorting;
 $('#sort-status').textContent='';
 list.classList.toggle('sorting',sorting);
 if(sorting){
  trips.forEach((trip,i)=>{
   const row=text('div','','sort-stop');
   const grip=text('span','⠿','sort-grip');
   grip.setAttribute('aria-hidden','true');
   grip.onpointerdown=e=>dragStop(e,list,row,trip);
   const name=text('span',(i+1)+'. '+trip.place);
   if(!i)name.append(text('small','Xuất phát'));
   row.append(grip,name);
   for(const step of [-1,1]){
    const b=button(step<0?'↑':'↓',()=>moveStop(trip,i+step,step));
    b.setAttribute('aria-label','Đưa '+trip.place+(step<0?' lên':' xuống'));
    b.disabled=i+step<0||i+step>=trips.length;
    row.append(b);
   }
   list.append(row);
  });
  return;
 }
 if(!trips.length)list.textContent='Thêm hai địa điểm để nối đường bay.';
 for(const [i,t] of route.entries()){
  const b=button((i+1)+'. '+(t.returning?'↩ ':'')+t.place+(t.visit?' · lần '+t.visit+'/'+t.visits:'')+(hasCoord(t)?'':' · chỉ tên'),()=>{
   if(editMode)editTrip(trips.find(p=>p.id===t.id));if(hasCoord(t))map.set([t.lat,t.lng],1);
  });
  if(t.returning)b.className='return-stop';
  list.append(b);
 }
}
async function moveStop(trip,to,step){
 const from=trips.indexOf(trip);
 if(!editMode||!sorting||from<0||to<0||to>=trips.length||from===to)return;
 trips.splice(from,1);
 trips.splice(to,0,trip);
 render();
 const row=$('#route-list').children[to];
 const controls=row.querySelectorAll('button');
 const preferred=controls[step===1?1:0];
 (preferred.disabled?row.querySelector('button:enabled'):preferred).focus({preventScroll:true});
 row.scrollIntoView({block:'nearest'});
 const saved=await saveDraft();
 if(row.isConnected)$('#sort-status').textContent=saved
  ?'Đã lưu '+trip.place+' ở vị trí '+(to+1)+'.'
  :'Chưa lưu được thứ tự. Hãy xuất JSON để giữ thay đổi.';
}
function dragStop(e,list,row,trip){
 if(!e.isPrimary||e.button!==0)return;
 const grip=e.currentTarget,from=trips.indexOf(trip);
 grip.setPointerCapture(e.pointerId);
 row.classList.add('dragging');
 let y=e.clientY,to=from,frame;
 function targetIndex(){
  const bounds=list.getBoundingClientRect();
  const hit=document.elementFromPoint(bounds.left+20,Math.max(bounds.top+2,Math.min(y,bounds.bottom-2)))?.closest('.sort-stop');
  return hit?.parentElement===list?Array.prototype.indexOf.call(list.children,hit):to;
 }
 function preview(){
  if(!row.isConnected)return;
  const bounds=list.getBoundingClientRect();
  if(y<bounds.top+20)list.scrollTop-=7;
  if(y>bounds.bottom-20)list.scrollTop+=7;
  const next=targetIndex();
  if(next!==to){
   list.children[to].classList.remove('insert-before','insert-after');
   to=next;
   if(to!==from)list.children[to].classList.add(to<from?'insert-before':'insert-after');
  }
  frame=requestAnimationFrame(preview);
 }
 grip.onpointermove=event=>{if(event.pointerId===e.pointerId)y=event.clientY;};
 grip.onlostpointercapture=grip.onpointerup=event=>{
  if(event.pointerId!==e.pointerId)return;
  cancelAnimationFrame(frame);
  grip.onpointermove=grip.onlostpointercapture=grip.onpointerup=null;
  row.classList.remove('dragging');
  if(!row.isConnected)return;
  list.children[to].classList.remove('insert-before','insert-after');
  if(event.type==='pointerup'){
   y=event.clientY;
   moveStop(trip,targetIndex());
  }
 };
 preview();
}
function updateVisitField(){
 const origin=!trips.length||fields.id.value===trips[0].id;
 $('#visit-label').hidden=origin;fields.visits.disabled=origin;
}
function render(){
 updateVisitField();
 route=buildRoute(trips,roundTrip.checked);
 $('#count-trips').textContent=trips.length;
 $('#count-provinces').textContent=new Set(trips.filter(hasCoord).map(t=>normalize(t.province))).size;
 $('#count-legs').textContent=route.filter((t,i)=>i&&hasCoord(t)&&hasCoord(route[i-1])).length;
 $('#count-photos').textContent=trips.reduce((n,t)=>n+t.photos.length,0);
 const filtered=getFiltered();const list=$('#trip-list');list.replaceChildren();
 const empty=$('#empty');empty.hidden=filtered.length>0;
 if(!filtered.length){empty.querySelector('h3').textContent=trips.length?'Không tìm thấy địa điểm.':publishedReadFailed&&!editMode?'Chưa tải được dữ liệu.':'Chuyến đi đầu tiên đang chờ được kể.';empty.querySelector('p').textContent=trips.length?'Thử từ khóa hoặc bộ lọc khác.':publishedReadFailed&&!editMode?'Hãy tải lại trang khi có mạng.':'Nhật ký năm 2026 chưa có nội dung. Hãy bắt đầu bằng một địa điểm đáng nhớ.';}
 const cards=document.createElement('div');cards.className='cards';list.append(cards);
 for(const t of filtered)cards.append(createCard(t));
 renderMap(route);
 window.dispatchEvent(new CustomEvent("travel:changed",{detail:route}));
}
function previewPhotos(){const el=$('#photo-preview');el.replaceChildren();for(const [i,src] of photos.entries()){const fig=document.createElement('figure');const img=document.createElement('img');img.src=src;img.alt='Ảnh '+(i+1);const remove=text('button','×');remove.type='button';remove.setAttribute('aria-label','Bỏ ảnh '+(i+1));remove.onclick=()=>{photos.splice(i,1);previewPhotos();};fig.append(img,remove);el.append(fig);}}
let lookup,selectedName;
const hint=$('#hint').innerHTML;
function resetForm(){showWard();selectedName=null;lookup?.abort();lookup=null;$('#matches').replaceChildren();$('#hint').innerHTML=hint;$('#add-trip').textContent='Thêm vào hành trình ＋';$('#step-title').textContent=trips.length?'Điểm đến tiếp theo':'Điểm xuất phát';form.reset();fields.id.value='';updateVisitField();photos=[];previewPhotos();if(pendingPin&&map){pendingPin=null;showPins();}}
function editTrip(t){$('#single-tab').click();resetForm();selectedName=t.place;showWard(t);$('#step-title').textContent='Sửa địa điểm';$('#add-trip').textContent='Lưu thay đổi';for(const key of ['id','place','province','visits','category','scenery','lat','lng','country','note'])fields[key].value=t[key]??'';if(!hasCoord(t))fields.province.value='';updateVisitField();photos=[...t.photos];previewPhotos();$('#editor').scrollIntoView({behavior:'smooth'});status('Đang chỉnh sửa '+t.place);}
async function compressPhoto(file){
 if(!file.type.startsWith('image/'))throw new Error('Chỉ chọn tệp ảnh.');
 const url=URL.createObjectURL(file);
 try{const img=new Image();img.src=url;await img.decode();const ratio=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',.78);}finally{URL.revokeObjectURL(url);}
}
if(editMode){
 $('#editor').hidden=false;
 for(const name of VnAddress.regions)$('#vn-regions').append(new Option(name,name));
 const results=$('#matches');
 const scope=$('#place-scope');
 function addMatch(p){
  const title=[p.name,p.address].filter(Boolean).join(' · ');
  const match=button('',()=>{
   lookup?.abort();lookup=null;
   fields.place.value=p.name.slice(0,100);selectedName=fields.place.value;
   showWard(p);fields.province.value=(p.province||'').slice(0,80);
   fields.country.value=p.country||'';fields.lat.value=p.lat;fields.lng.value=p.lng;pendingPin=[p.lat,p.lng];
   results.replaceChildren();$('#hint').textContent='✓ '+title;showPins();
   map.fit([...places.map(t=>[t.lat,t.lng]),pendingPin]);
   status('Đã ghim '+p.name+'. Bấm '+$('#add-trip').textContent+' để lưu.');
  });
  match.append(text('strong',p.name));
  if(p.address)match.append(text('small',p.address));
  const option=text('div','','place-option');
  const link=text('a','Bản đồ ↗');
  link.href='https://www.openstreetmap.org/?mlat='+p.lat+'&mlon='+p.lng+'#map=17/'+p.lat+'/'+p.lng;
  link.target='_blank';link.rel='noopener noreferrer';
  link.setAttribute('aria-label','Xem bản đồ '+title);
  option.append(match,link);results.append(option);
 }
 function feedback(message){
  const el=text('p',message,'lookup-note');results.replaceChildren(el);
 }
 async function findPlace(){
  const query=fields.place.value.trim();
  lookup?.abort();lookup=null;results.replaceChildren();status('');
  if(query.length<2){feedback('Nhập ít nhất hai ký tự.');fields.place.focus();return;}
  const point=PlaceSearch.fromLink(query);
  if(point!==null){
   if(point)addMatch(point);
   else feedback('Liên kết chưa có ghim cụ thể. Mở địa điểm trong Google Maps rồi sao chép đường dẫn đầy đủ trên thanh địa chỉ hoặc tìm theo tên.');
   return;
  }
  const task=lookup=new AbortController();
  feedback('Đang tìm địa điểm…');
  const timer=setTimeout(()=>task.abort(),9000);
  try{
   const {hits,partial}=await PlaceSearch.find(query,scope.value,task.signal);
   if(lookup!==task||query!==fields.place.value.trim())return;
   results.replaceChildren();
   if(hits.length){
    hits.forEach(addMatch);
    status('Chọn đúng địa chỉ trong danh sách để ghim.');
   }else feedback(partial?'Dịch vụ bản đồ đang gián đoạn. Thử lại hoặc dán liên kết đầy đủ của địa điểm trên Google Maps.':'Chưa có kết quả phù hợp. Thử thêm tên phường, xã hoặc tỉnh, thành phố, thay đổi phạm vi, hoặc dán liên kết đầy đủ từ Google Maps.');
  }catch{if(lookup===task)feedback('Không tải được kết quả. Hãy thử lại.');}
  finally{clearTimeout(timer);}
 }
 scope.onchange=()=>{lookup?.abort();lookup=null;results.replaceChildren();if(fields.place.value.trim()&&!selectedName)findPlace();};
 $('#find-place').onclick=findPlace;
 fields.place.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();findPlace();}};
 fields.place.oninput=()=>{if(selectedName||/^https?:/.test(fields.place.value)){selectedName=null;showWard();fields.country.value=fields.lat.value=fields.lng.value=fields.province.value='';pendingPin=null;showPins();$('#hint').innerHTML=hint;}lookup?.abort();lookup=null;results.replaceChildren();status('');};
 $('#new-entry').onclick=()=>{resetForm();status('Sẵn sàng thêm địa điểm mới.');fields.place.focus();};
 $('#photo-input').onchange=async e=>{const files=[...e.target.files];e.target.value='';if(photos.length+files.length>4){status('Mỗi địa điểm chỉ được tối đa 4 ảnh.');return;}try{status('Đang xử lý ảnh...');const converted=[];for(const f of files)converted.push(await compressPhoto(f));photos.push(...converted);previewPhotos();status('Ảnh đã được nén; lưu địa điểm để giữ lại.');}catch(err){status('Không thể đọc ảnh: hãy thử JPEG, PNG hoặc WebP.');}};
 form.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(form));
 const nameOnly=e.submitter===$('#save-name')||(!f.lat&&!f.lng&&selectedName===f.place);
 if(!f.place.trim()||/^https?:/i.test(f.place)){findPlace();return;}
 if(nameOnly){f.nameOnly=true;f.lat=f.lng='';f.province='Chỉ tên';}
 else if(!f.lat&&!f.lng){findPlace();return;}
 f.province=f.province.trim()||(nameOnly?'Chỉ tên':f.place);
 if(f.id){
  const original=trips.find(t=>t.id===f.id);
  f.date=original?.date;
  if(fields.visits.disabled)f.visits=original?.visits;
 }
 try{const t=cleanTrip({...f,id:f.id||uid(),photos:[...photos]});const i=trips.findIndex(x=>x.id===t.id);if(i>=0)trips[i]=t;else trips.push(t);resetForm();$('#search').value='';$('#category-filter').value='';render();await saveDraft();}catch(err){status(err.message);}};
 $('#export-data').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(trips,null,2)+'\n'],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='trips.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Đã xuất JSON. Thay file trips.json trên GitHub để cập nhật bản công khai.');};
 $('#import-data').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;try{const data=validateData(JSON.parse(await file.text()));if(trips.length&&!confirm('Thay toàn bộ bản nháp hiện tại bằng file JSON này? Hãy xuất bản sao trước nếu cần.'))return;trips=data;resetForm();render();await saveDraft();}catch(err){status('Không thể nhập: '+err.message);}};
}
for(const c of categories){const opt=text('option',c);opt.value=c;$('#category-filter').append(opt);}
for(const id of ['search','category-filter'])$( '#'+id).addEventListener(id==='search'?'input':'change',render);
$('#back-top').onclick=e=>{e.preventDefault();window.scrollTo({top:0,behavior:'smooth'});};
async function start(){
 form.inert=true;initMap();
 if(!editMode){$('nav a').href='#studio';$('#edit-link').href='./';$('#edit-link').textContent='Tạo hành trình';$('#backup').hidden=true;$('#empty a').href='./#editor';}
 try{const r=await fetch('./trips.json',{cache:'no-cache'});if(!r.ok)throw new Error('Không tải được dữ liệu');trips=validateData(await r.json());}catch(e){publishedReadFailed=true;}
 if(editMode){try{const draft=await getDraft();if(draft!==undefined)trips=validateData(draft);else if(publishedReadFailed)status('Chưa tải được dữ liệu công khai. Nếu mở từ file, hãy chạy máy chủ HTTP hoặc nhập JSON.');}catch(e){status('Không thể đọc bản nháp. Hãy xuất JSON để sao lưu khi nhập.');}}
 render();if(editMode)resetForm();form.inert=false;window.dispatchEvent(new Event('draft-ready'));
}
start();
