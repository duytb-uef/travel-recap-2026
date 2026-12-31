'use strict';
const $ = s => document.querySelector(s);
const editMode = !new URLSearchParams(location.search).has('public');
const form = $('#trip-form');
const fields = form.elements;
const categories = ['Khám phá','Ăn uống','Công việc','Kỷ niệm','Khác'];
const dateFmt = new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
const text = (tag, value, cls) => {const el = document.createElement(tag); if(cls) el.className=cls; el.textContent=value; return el;};
const uid = () => globalThis.crypto?.randomUUID?.() || 'trip-'+Date.now()+'-'+Math.random().toString(16).slice(2);
let trips=[], photos=[], map, pendingPin, dbPromise;
window.getTravelEntries=()=>trips.map(t=>({...t,photos:[...t.photos]}));
let places=[];
let publishedReadFailed = false;
const status = message => { $('#editor-status').textContent = message; };
const normalize = value => value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').trim();
function dateValid(s){ if(typeof s !== 'string' || !/^2026-\d{2}-\d{2}$/.test(s)) return false; const d = new Date(s+'T00:00:00Z'); return Number.isFinite(+d) && d.toISOString().slice(0,10)===s; }
function photoValid(s){return typeof s==='string' && (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) || /^\.?(?:\/)?images\/[A-Za-z0-9._/-]+\.(?:jpe?g|png|webp)$/i.test(s) && !s.includes('..'));}
function cleanTrip(t){
 if(!t || typeof t !== 'object' || typeof t.place!=='string'||!t.place.trim()||typeof t.province!=='string'||!t.province.trim()||!dateValid(t.date)) throw new Error('Dữ liệu địa điểm hoặc ngày không hợp lệ.');
 const lat=t.lat===null||t.lat===''||t.lat===undefined?null:Number(t.lat);
 const lng=t.lng===null||t.lng===''||t.lng===undefined?null:Number(t.lng);
 if((lat===null)!==(lng===null) || (lat!==null&&(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180))) throw new Error('Tọa độ phải gồm cả vĩ độ và kinh độ hợp lệ.');
 const p = Array.isArray(t.photos)?t.photos:[];
 if(p.length>4 || p.some(v=>!photoValid(v))) throw new Error('Ảnh không hợp lệ hoặc quá 4 ảnh.');
 return {id:typeof t.id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(t.id)?t.id:uid(),place:t.place.trim().slice(0,100),province:t.province.trim().slice(0,80),date:t.date,category:categories.includes(t.category)?t.category:'Khác',lat,lng,note:typeof t.note==='string'?t.note.slice(0,1200):'',photos:p};
}
function validateData(data){
 if(!Array.isArray(data)) throw new Error('File JSON phải chứa danh sách địa điểm.');
 const clean=data.map(cleanTrip); const ids=new Set();
 for(const t of clean){if(ids.has(t.id))t.id=uid();ids.add(t.id);}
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
function dateLabel(s){return dateFmt.format(new Date(s+'T00:00:00Z'));}
function initMap(){
 map=Orb.mount($('#map'),editMode?p=>{
  lookup?.abort();lookup=null;$('#matches').replaceChildren();selectedName=null;fields.lat.value=p[0].toFixed(6);fields.lng.value=p[1].toFixed(6);
  pendingPin=p;showPins();$('#hint').textContent='Đã ghim '+fields.lat.value+', '+fields.lng.value;status('Đã ghim trên địa cầu. Điền tên và lưu địa điểm.');
 }:null,i=>{
  const t=places[i];if(!t)return;
  $('#map-help').textContent=t.place+' · '+t.province+' · '+dateLabel(t.date);
  map.set([t.lat,t.lng],2);
 });
 if(editMode)$('#map-help').textContent='Kéo để xoay · Chạm để ghim · ◎ Toàn cầu';
}
function showPins(){
 const pts=places.map((t,i)=>({p:[t.lat,t.lng],label:String(i+1)}));
 const path=pts.map(p=>p.p);
 if(pendingPin){pts.push({p:pendingPin,label:'+'});path.push(pendingPin);}
 map.update(pts,path,pendingPin?pts.length-1:-1);
}
function getFiltered(){
 const q=normalize($('#search').value),month=$('#month-filter').value,category=$('#category-filter').value;
 return [...trips].filter(t=>(!q||normalize(t.place+' '+t.province+' '+t.note).includes(q))&&(!month||t.date.slice(5,7)===month)&&(!category||t.category===category)).sort((a,b)=>b.date.localeCompare(a.date)||a.place.localeCompare(b.place,'vi'));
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
 const top=document.createElement('div');top.className='card-top';top.append(text('span',dateLabel(t.date)),text('span',t.category,'tag'));
 body.append(top,text('h3',t.place),text('p',t.province,'province'));if(t.note)body.append(text('p',t.note,'note'));card.append(body);
 if(t.photos.length>1){const gallery=document.createElement('div');gallery.className='gallery';for(const [i,src] of t.photos.entries()){const img=document.createElement('img');img.src=src;img.alt='Ảnh '+(i+1)+' - '+t.place;img.loading='lazy';img.tabIndex=0;img.onclick=()=>openPhoto(src);img.addEventListener('keydown',e=>{if(e.key==='Enter')openPhoto(src);});gallery.append(img);}card.append(gallery);}
 const actions=document.createElement('div');actions.className='card-actions';
 if(hasCoord(t)&&map)actions.append(button('Xem bản đồ ↗',()=>{location.hash='map-section';map.set([t.lat,t.lng],2);$('#map-help').textContent=t.place+' · '+dateLabel(t.date);}));
 if(editMode){actions.append(button('Sửa',()=>editTrip(t)),button('Xóa',async()=>{if(!confirm('Xóa địa điểm "'+t.place+'" khỏi bản nháp?'))return;trips=trips.filter(p=>p.id!==t.id);if(fields.id.value===t.id)resetForm();render();await saveDraft();}));}
 if(actions.children.length)card.append(actions);
 return card;
}
function renderMap(filtered){
 places=filtered.filter(hasCoord).sort((a,b)=>a.date.localeCompare(b.date));showPins();
 if(places.length)map.fit(places.map(t=>[t.lat,t.lng]));else map.set([14,106],0);
 const list=$('#route-list');list.replaceChildren();
 if(!trips.length)list.textContent='Thêm hai địa điểm để nối đường bay.';
 for(const [i,t] of [...trips].sort((a,b)=>a.date.localeCompare(b.date)).entries()){
  const b=button((i+1)+'. '+t.place+(hasCoord(t)?'':' · thiếu tọa độ'),()=>{
   if(editMode)editTrip(t);if(hasCoord(t))map.set([t.lat,t.lng],1);
  });
  list.append(b);
 }
 if(!fields.id.value)$('#step-title').textContent=trips.length?'Điểm đến tiếp theo':'Điểm xuất phát';
}
function render(){
 $('#count-trips').textContent=trips.length;
 $('#count-provinces').textContent=new Set(trips.map(t=>normalize(t.province))).size;
 $('#count-months').textContent=new Set(trips.map(t=>t.date.slice(5,7))).size;
 $('#count-photos').textContent=trips.reduce((n,t)=>n+t.photos.length,0);
 const filtered=getFiltered();const list=$('#trip-list');list.replaceChildren();
 const empty=$('#empty');empty.hidden=filtered.length>0;
 if(!filtered.length){empty.querySelector('h3').textContent=trips.length?'Không tìm thấy địa điểm.':publishedReadFailed&&!editMode?'Chưa tải được dữ liệu.':'Chuyến đi đầu tiên đang chờ được kể.';empty.querySelector('p').textContent=trips.length?'Thử từ khóa hoặc bộ lọc khác.':publishedReadFailed&&!editMode?'Hãy tải lại trang khi có mạng.':'Nhật ký năm 2026 chưa có nội dung. Hãy bắt đầu bằng một địa điểm đáng nhớ.';}
 let lastMonth='',cards;
 for(const t of filtered){const month=t.date.slice(5,7);if(month!==lastMonth){const group=document.createElement('section');group.className='month-group';group.append(text('h3','Tháng '+Number(month)+' / 2026','month-heading'));cards=document.createElement('div');cards.className='cards';group.append(cards);list.append(group);lastMonth=month;}cards.append(createCard(t));}
 renderMap(trips);
 window.dispatchEvent(new CustomEvent("travel:changed",{detail:trips}));
}
function previewPhotos(){const el=$('#photo-preview');el.replaceChildren();for(const [i,src] of photos.entries()){const fig=document.createElement('figure');const img=document.createElement('img');img.src=src;img.alt='Ảnh '+(i+1);const remove=text('button','×');remove.type='button';remove.setAttribute('aria-label','Bỏ ảnh '+(i+1));remove.onclick=()=>{photos.splice(i,1);previewPhotos();};fig.append(img,remove);el.append(fig);}}
let lookup,selectedName;
const hint=$('#hint').innerHTML;
function resetForm(){selectedName=null;lookup?.abort();lookup=null;$('#matches').replaceChildren();$('#hint').innerHTML=hint;$('#add-trip').textContent='Thêm vào hành trình ＋';$('#step-title').textContent=trips.length?'Điểm đến tiếp theo':'Điểm xuất phát';form.reset();fields.date.value=trips.map(t=>t.date).sort().at(-1)||'2026-01-01';fields.id.value='';photos=[];previewPhotos();if(pendingPin&&map){pendingPin=null;showPins();}}
function editTrip(t){resetForm();$('#step-title').textContent='Sửa địa điểm';$('#add-trip').textContent='Lưu thay đổi';for(const key of ['id','place','province','date','category','lat','lng','note'])fields[key].value=t[key]??'';photos=[...t.photos];previewPhotos();$('#editor').scrollIntoView({behavior:'smooth'});status('Đang chỉnh sửa '+t.place);}
async function compressPhoto(file){
 if(!file.type.startsWith('image/'))throw new Error('Chỉ chọn tệp ảnh.');
 const url=URL.createObjectURL(file);
 try{const img=new Image();img.src=url;await img.decode();const ratio=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',.78);}finally{URL.revokeObjectURL(url);}
}
if(editMode){
 $('#editor').hidden=false;
 const results=$('#matches');

 const keyOf=s=>normalize(s).replace(/[^a-z0-9]+/g,' ').trim();
 const uef={
  name:'Trường Đại học Kinh tế – Tài chính TP.HCM (UEF)',
  address:'141–145 Điện Biên Phủ, Gia Định, TP.HCM',
  province:'TP.HCM',lat:10.797293,lng:106.703376
 };
 const compact=items=>[...new Map(items.filter(Boolean).map(s=>[keyOf(s),s])).values()].join(', ');
 const cache=new Map();
 function addMatch(p){
  const title=p.address?p.name+' · '+p.address:p.name;
  results.append(button(title,()=>{
   lookup?.abort();lookup=null;
   selectedName=p.name;fields.place.value=p.name.slice(0,100);fields.province.value=(p.province||p.name).slice(0,80);
   fields.lat.value=p.lat;fields.lng.value=p.lng;pendingPin=[p.lat,p.lng];
   results.replaceChildren();$('#hint').textContent='✓ '+title;showPins();
   map.fit([...places.map(t=>[t.lat,t.lng]),pendingPin]);
   status('Đã ghim '+p.name+'. Bấm '+$('#add-trip').textContent+' để lưu.');
  }));
 }
 async function findPlace(){
  const query=fields.place.value.trim();
  lookup?.abort();lookup=null;results.replaceChildren();
  if(query.length<2){status('Nhập ít nhất hai ký tự.');fields.place.focus();return;}
  const key=keyOf(query)||query.toLowerCase();
  // The main campus pin comes from https://www.uef.edu.vn/lien-he.
  if(/^(?:truong |dh |dai hoc )?uef(?: hcm| tp hcm| tphcm)?$/.test(key)||
     /^(?:truong )?(?:dai hoc |dh )?kinh te (?:va )?tai chinh(?: tp hcm| tphcm| hcm| thanh pho ho chi minh)?(?: uef)?$/.test(key)){
   addMatch(uef);status('Chọn trụ sở UEF bên dưới để đặt ghim.');return;
  }
  if(cache.has(key)){cache.get(key).forEach(addMatch);status('Chọn đúng địa điểm trong kết quả.');return;}
  const task=lookup=new AbortController();
  status('Đang tìm '+query+'…');
  const timer=setTimeout(()=>task.abort(),8500);
  const alias={'tp hcm':'Ho Chi Minh City','tphcm':'Ho Chi Minh City','sai gon':'Ho Chi Minh City','hcm':'Ho Chi Minh City'};
  const term=encodeURIComponent(Object.hasOwn(alias,key)?alias[key]:query);
  const get=async url=>{
   const r=await fetch(url,{signal:task.signal,credentials:'omit',referrerPolicy:'no-referrer'});
   if(!r.ok)throw Error();
   return r.json();
  };
  const photon=get('https://photon.komoot.io/api/?limit=8&lat=10.78&lon=106.7&q='+term).then(d=>d.features.map(f=>{
   const p=f.properties,[lng,lat]=f.geometry.coordinates;
   const street=[p.housenumber,p.street].filter(Boolean).join(' ');
   const name=p.name||street||p.city;
   return {name,lat,lng,province:p.city||p.state||p.county||p.country,
    address:compact([street,p.district,p.city,p.state,p.country].filter(s=>s&&s!==name)),vn:p.countrycode==='VN'};
  }));
  const cities=get('https://geocoding-api.open-meteo.com/v1/search?count=5&language=vi&name='+term).then(d=>(d.results||[]).map(p=>({
   name:p.name,lat:p.latitude,lng:p.longitude,province:p.admin1||p.name,
   address:compact([p.admin1,p.country].filter(s=>s!==p.name)),vn:p.country_code==='VN'
  })));
  const found=[],tokens=key.split(' ');
  function score(p){
   const n=keyOf(p.name),all=n+' '+keyOf(p.address);
   return (n===key?100:n.startsWith(key)?40:0)+(p.vn?5:0)+tokens.filter(t=>all.includes(t)).length*10;
  }
  function merge(batch){
   if(lookup!==task||fields.place.value.trim()!==query)return;
   for(const p of batch){
    if(!p.name||!Number.isFinite(p.lat)||!Number.isFinite(p.lng))continue;
    if(found.some(other=>keyOf(other.name)===keyOf(p.name)&&Orb.distance([other.lat,other.lng],[p.lat,p.lng])<1000))continue;
    found.push(p);
   }
   const best=found.sort((a,b)=>score(b)-score(a)).slice(0,8);
   if(!best.length)return;
   cache.set(key,best);results.replaceChildren();best.forEach(addMatch);
   status('Chọn đúng địa điểm trong kết quả.');
  }
  const done=await Promise.allSettled([photon.then(merge),cities.then(merge)]);
  clearTimeout(timer);
  if(lookup!==task||found.length)return;
  status(done.some(r=>r.status==='rejected')?'Dịch vụ tìm kiếm chưa phản hồi đầy đủ. Thử lại hoặc ghim trên địa cầu.':'Chưa tìm thấy. Thêm tên quận hoặc thành phố, hoặc chạm địa cầu để ghim.');
 }
 $('#find-place').onclick=findPlace;
 fields.place.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();findPlace();}};
 fields.place.oninput=()=>{if(selectedName){selectedName=null;fields.lat.value=fields.lng.value=fields.province.value='';pendingPin=null;showPins();$('#hint').innerHTML=hint;}lookup?.abort();lookup=null;results.replaceChildren();status('');};

 $('#new-entry').onclick=()=>{resetForm();status('Sẵn sàng thêm địa điểm mới.');fields.place.focus();};
 $('#photo-input').onchange=async e=>{const files=[...e.target.files];e.target.value='';if(photos.length+files.length>4){status('Mỗi địa điểm chỉ được tối đa 4 ảnh.');return;}try{status('Đang xử lý ảnh...');const converted=[];for(const f of files)converted.push(await compressPhoto(f));photos.push(...converted);previewPhotos();status('Ảnh đã được nén; lưu địa điểm để giữ lại.');}catch(err){status('Không thể đọc ảnh: hãy thử JPEG, PNG hoặc WebP.');}};
 form.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(form));
 if(!f.lat&&!f.lng){findPlace();return;}
 f.province=f.province.trim()||f.place;
 f.date=f.date||trips.map(t=>t.date).sort().at(-1)||'2026-01-01';
 try{const t=cleanTrip({...f,id:f.id||uid(),photos:[...photos]});const i=trips.findIndex(x=>x.id===t.id);if(i>=0)trips[i]=t;else trips.push(t);resetForm();$('#search').value='';$('#month-filter').value='';$('#category-filter').value='';render();await saveDraft();}catch(err){status(err.message);}};
 $('#export-data').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(trips,null,2)+'\n'],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='trips.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Đã xuất JSON. Thay file trips.json trên GitHub để cập nhật bản công khai.');};
 $('#import-data').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;try{const data=validateData(JSON.parse(await file.text()));if(trips.length&&!confirm('Thay toàn bộ bản nháp hiện tại bằng file JSON này? Hãy xuất bản sao trước nếu cần.'))return;trips=data;resetForm();render();await saveDraft();}catch(err){status('Không thể nhập: '+err.message);}};
}
for(let i=1;i<=12;i++){const opt=text('option','Tháng '+i);opt.value=String(i).padStart(2,'0');$('#month-filter').append(opt);}
for(const c of categories){const opt=text('option',c);opt.value=c;$('#category-filter').append(opt);}
for(const id of ['search','month-filter','category-filter'])$( '#'+id).addEventListener(id==='search'?'input':'change',render);
$('#back-top').onclick=e=>{e.preventDefault();window.scrollTo({top:0,behavior:'smooth'});};
async function start(){
 form.inert=true;initMap();
 if(!editMode){$('nav a').href='#studio';$('#edit-link').href='./';$('#edit-link').textContent='Tạo hành trình';$('#backup').hidden=true;$('#empty a').href='./#editor';}
 try{const r=await fetch('./trips.json',{cache:'no-cache'});if(!r.ok)throw new Error('Không tải được dữ liệu');trips=validateData(await r.json());}catch(e){publishedReadFailed=true;}
 if(editMode){try{const draft=await getDraft();if(draft!==undefined)trips=validateData(draft);else if(publishedReadFailed)status('Chưa tải được dữ liệu công khai. Nếu mở từ file, hãy chạy máy chủ HTTP hoặc nhập JSON.');}catch(e){status('Không thể đọc bản nháp. Hãy xuất JSON để sao lưu khi nhập.');}}
 render();if(editMode)resetForm();form.inert=false;
}
start();
