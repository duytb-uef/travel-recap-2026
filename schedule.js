'use strict';
(()=>{
 if(!editMode)return;
 const bulk=$('#bulk'),paste=$('#schedule'),split=$('#split-style'),info=$('#bulk-info'),review=$('#review');
 const namesOnly=$('#names-only');
 const make=$('#make-route'),cancel=$('#cancel-route'),undo=$('#undo-route'),example=$('#example');
 let rows=[],controller=null,ready=!form.inert,undoIds=[],lastInput='',lastRows=[],saving=false;
 const compact=s=>normalize(s).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const show=s=>{info.textContent=s;};
 function mode(isBulk){
  if(isBulk&&pendingPin){pendingPin=null;showPins();}
  bulk.hidden=!isBulk;form.hidden=isBulk;
  $('#single-tab').setAttribute('aria-pressed',String(!isBulk));
  $('#bulk-tab').setAttribute('aria-pressed',String(isBulk));
  if(!isBulk&&controller)controller.abort();
 }
 $('#single-tab').onclick=()=>mode(false);
 $('#bulk-tab').onclick=()=>mode(true);
 function suggested(q,hits){
  const best=hits[0];
  if(!best)return -1;
  if(best.address==='Vị trí trong liên kết'||/^https?:/i.test(q))return 0;
  const key=compact(q),name=compact(best.name);
  const words=key.split(' '),address=compact(best.name+' '+best.address);
  if(!words.every(w=>(' '+address+' ').includes(' '+w+' '))&&name!==key&&!best.exact)return -1;
  const rival=hits.slice(1).some(p=>best.score-p.score<7&&Orb.distance([best.lat,best.lng],[p.lat,p.lng])>2000);
  return rival?-1:0;
 }
 const privateLabel=q=>/^(nhà|nhà tôi|chỗ làm|công ty|trường|home|work)$/iu.test(q.trim());
 const unsafeQuery=q=>/https?:|www\.|@|\d{8,}/i.test(q);
 const attempted=new WeakSet(),stopped=new WeakSet();
 const panel=$('#retry-places');
 const notice=text('small','');
 notice.setAttribute('role','status');
 notice.style.display='block';
 let batch=null;
 const canRetry=t=>!hasCoord(t)&&!t.nameOnly&&!privateLabel(t.place)&&!unsafeQuery(t.place);
 const autoRetry=t=>canRetry(t)&&t.province!=='Chỉ tên'&&!attempted.has(t);
 function assignPin(trip,hit){
  Object.assign(trip,{lat:hit.lat,lng:hit.lng,province:hit.province||hit.name});
  Object.assign(trip,VnAddress.resolve(hit));
  if(hit.country)trip.country=hit.country.toUpperCase();
  delete trip.nameOnly;
 }
 function startBatch(items){
  if(batch||!items.length)return;
  const run=batch=new AbortController();
  window.pendingLocations=resolveBatch(items,run).finally(()=>{
   batch=null;window.pendingLocations=null;
   retryPlaces();
  });
 }
 async function resolveBatch(items,run){
  const groups=new Map();
  for(const t of items){
   attempted.add(t);
   const key=t.place.trim().toLowerCase();
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(t);
  }
  panel.replaceChildren(notice,button('Dừng tìm',()=>{
   items.forEach(t=>stopped.add(t));
   run.abort();
  }));
  let count=0,found=0,next=0;
  for(const group of groups.values()){
   if(next>Date.now())await new Promise(r=>setTimeout(r,next-Date.now()));
   if(run.signal.aborted)break;
   const active=t=>trips.includes(t)&&canRetry(t)&&fields.id.value!==t.id;
   const first=group.find(active);
   if(!first)continue;
   notice.textContent='Đang tra qua Photon và Open-Meteo · '+(++count)+' / '+groups.size+' · '+first.place;
   next=Date.now()+1150;
   const task=new AbortController(),stop=()=>task.abort();
   run.signal.addEventListener('abort',stop,{once:true});
   const timer=setTimeout(stop,9000);
   try{
    const {hits}=await PlaceSearch.find(first.place,'auto',task.signal);
    const hit=hits[suggested(first.place,hits)];
    if(!hit||task.signal.aborted)continue;
    for(const t of group)if(active(t)){assignPin(t,hit);found++;}
   }catch{/* Keep unmatched places available for manual selection. */}
   finally{clearTimeout(timer);run.signal.removeEventListener('abort',stop);}
  }
  let saved=true;
  if(found){render();saved=await saveDraft();}
  notice.textContent=(run.signal.aborted?'Đã dừng. ':'')+'Đã bổ sung '+found+' / '+items.length+' vị trí.'+(saved?'':' Chưa lưu được bản nháp.');
 }
 function retryPlaces(){
  if(batch)return;
  const pending=trips.filter(autoRetry);
  if(pending.length){startBatch(pending);return;}
  const missing=new Set(trips.filter(t=>!hasCoord(t)).map(t=>t.place));
  panel.replaceChildren();
  if(notice.textContent)panel.append(notice);
  if(!missing.size)return;
  panel.append(text('small','Chặng thiếu vị trí sẽ không vẽ đường hoặc tính km. Tra cứu gửi tên tới Photon và Open-Meteo.'));
  const eligible=trips.filter(canRetry);
  if(eligible.length){
   const all=button('Tìm lại tất cả ('+eligible.length+')',()=>startBatch(trips.filter(canRetry)));
   all.id='retry-all';panel.append(all);
  }
  for(const name of missing){
   const retry=button('Tìm lại · '+name,async()=>{
    if(unsafeQuery(name))return;
    retry.disabled=true;retry.textContent='Đang tìm '+name+'…';
    const task=new AbortController(),timer=setTimeout(()=>task.abort(),10000);
    try{
     const {hits}=await PlaceSearch.find(name,'auto',task.signal);
     const hit=hits[suggested(name,hits)];
     if(!retry.isConnected)return;
     if(!hit){
      const trip=trips.find(t=>!hasCoord(t)&&t.place===name);
      if(trip){editTrip(trip);$('#find-place').click();}
      return;
     }
     for(const trip of trips)if(!hasCoord(trip)&&trip.place===name){
      assignPin(trip,hit);
      if(fields.id.value===trip.id)resetForm();
     }
     render();await saveDraft();
    }catch{panel.append(text('small','Chưa tra được vị trí. Hãy thử lại.'));}
    finally{clearTimeout(timer);retry.disabled=false;retry.textContent='Tìm lại · '+name;}
   });
   if(!unsafeQuery(name))panel.append(retry);
  }
 }
 window.addEventListener('travel:changed',retryPlaces);
 window.addEventListener('online',()=>{
  if(!batch)startBatch(trips.filter(t=>canRetry(t)&&t.province!=='Chỉ tên'&&!stopped.has(t)));
 });
 if(ready)retryPlaces();
 function summary(){
  const missing=rows.filter(row=>row.index<0).length;
  const urls=rows.filter(row=>/https?:/i.test(row.q)&&!PlaceSearch.fromLink(row.q)).length;
  const count=rows.length;
  let message=count+' điểm';
  if(urls)message+=' · '+urls+' link cần thay bằng tên hoặc link đầy đủ.';
  else if(missing)message+=' · Chọn vị trí cho '+missing+' điểm bên dưới để vẽ đường, hoặc chọn chỉ tên.';
  else if(count)message+=roundTrip.checked?' · Quay lại điểm xuất phát sau mỗi điểm đến.':' · Nối theo thứ tự bên dưới.';
  show(message);
  make.textContent=rows.some(r=>r.hits&&!r.hits.length)?'Thử tìm lại →':rows.some(r=>r.hits)?'Thêm '+count+' điểm →':'Tạo hành trình →';
  make.disabled=!ready||!count||!!controller||saving;
 }
 roundTrip.addEventListener('change',()=>{if(rows.length&&!controller)summary();});
 function list(){
  review.replaceChildren();
  rows.forEach((row,i)=>{
   const div=text('div','','stop-check');
   div.append(text('span',String(i+1).padStart(2,'0')));
   const inner=document.createElement('div');
   const title=/^https?:/i.test(row.q)?'Ghim từ liên kết':row.q;
   inner.append(text('b',title));
   if(row.hits?.length){
    const select=document.createElement('select');
    select.setAttribute('aria-label','Vị trí '+(i+1)+' · '+title);
    select.add(new Option('Chọn đúng địa điểm…','-1'));
    row.hits.forEach((p,k)=>select.add(new Option([p.name,p.address].filter(Boolean).join(' · '),String(k))));
    select.value=String(row.index);
    select.onchange=()=>{row.index=+select.value;div.classList.toggle('issue',row.index<0);summary();};
    inner.append(select);
   }else if(row.hits){
    inner.append(text('small',row.problem||'Chưa tìm thấy. Sửa tên ở trên hoặc bỏ điểm này.'));
   }
   if(row.index<0)div.classList.add('issue');
   div.append(inner);
   if(i||trips.length){
    const label=text('label','Số lần đi','visit-count');
    const input=document.createElement('input');
    Object.assign(input,{type:'number',min:'1',max:'999',step:'1',inputMode:'numeric',placeholder:'1',value:row.visits??1});
    input.setAttribute('aria-label','Số lần đi · '+title);
    input.oninput=()=>{row.visits=input.value;};
    input.onblur=()=>{if(input.value===''&&!input.validity.badInput)input.value='1';};
    label.append(input);div.append(label);
   }else div.append(text('span','Xuất phát'));
   if(row.hits){
    const remove=button('×',()=>{
     rows.splice(i,1);list();summary();
    });
    remove.setAttribute('aria-label','Bỏ điểm '+(i+1));div.append(remove);
   }
   review.append(div);
  });
 }
 function parse(){
  if(controller||saving)return;
  const previous=rows.slice();
  review.replaceChildren();rows=[];make.disabled=true;
  make.textContent='Tạo hành trình →';
  if(!paste.value.trim()){show('');return;}
  try{
   rows=parseSchedule(paste.value,split.value==='comma');
   for(const row of rows){
    const index=previous.findIndex(p=>p.q===row.q&&p.suffix===row.visits);
    row.suffix=row.visits;
    if(index>=0)row.visits=previous.splice(index,1)[0].visits;
   }
   if(!rows.length)throw Error('Chưa có tên địa điểm.');
   list();summary();
  }catch(e){rows=[];show(e.message);}
 }
 function boot(){
  ready=true;
  parse();
 }
 if(ready)boot();else window.addEventListener('draft-ready',boot,{once:true});
 for(const input of [paste,split,namesOnly])input.addEventListener('input',parse);
 example.onclick=()=>{
  if(paste.value.trim()&&!confirm('Thay phần chữ đang dán bằng lịch trình mẫu?'))return;
  paste.value='Hà Nội → Đà Nẵng → Hội An → Huế';parse();
 };
 function busy(value){
  for(const item of [paste,split,namesOnly,example,make,undo])item.disabled=value;
  review.inert=value;cancel.hidden=!value||saving;cancel.disabled=false;
 }
 cancel.onclick=()=>{controller?.abort();cancel.disabled=true;};
 async function locate(signal){
  const memo=new Map();
  let next=0;
  for(const [i,row] of rows.entries()){
   if(signal.aborted)return;
   show('Đang tìm điểm '+(i+1)+' / '+rows.length+'…');
   if(row.hits?.length)continue;
   const link=PlaceSearch.fromLink(row.q);
   if(link!==null){
    row.hits=link?[link]:[];
    row.problem='Dùng tên địa điểm hoặc liên kết có ghim đầy đủ.';
   }else if(unsafeQuery(row.q)){
    row.hits=[];row.problem='Hãy giữ lại tên địa điểm và bỏ thông tin khác.';
   }else if(namesOnly.checked||privateLabel(row.q)){
    row.hits=[];
   }else{
    if(!memo.has(row.q))for(let attempt=0;attempt<2;attempt++){
     if(attempt)show('Đang tìm lại · '+row.q);
     if(next>Date.now())await new Promise(res=>setTimeout(res,next-Date.now()));
     if(signal.aborted)return;
     next=Date.now()+1150;
     const task=new AbortController(),stop=()=>task.abort();
     signal.addEventListener('abort',stop,{once:true});
     const timer=setTimeout(stop,9000);
     try{
      const response=await PlaceSearch.find(row.q,'auto',task.signal);
      if(signal.aborted)return;
      memo.set(row.q,response);if(response.hits.length)break;
     }catch{if(signal.aborted)return;memo.set(row.q,{hits:[]});}
     finally{clearTimeout(timer);signal.removeEventListener('abort',stop);}
    }
    const found=memo.get(row.q);row.hits=[...found.hits];

   }
   row.index=suggested(row.q,row.hits);
   if(row.index<0&&!unsafeQuery(row.q)){
    const needsReview=row.hits.length>0||memo.has(row.q);
    if(needsReview&&!row.hits.length){
     row.hits.push({name:row.q,province:'Chưa xác định',lat:null,lng:null,address:'Tự tìm lại khi có mạng',deferred:true});
    }
    row.hits.push({name:row.q,province:'Chỉ tên',lat:null,lng:null,address:'Chỉ tên, không vẽ đường'});
    // Let the user disambiguate instead of silently discarding coordinates.
    row.index=needsReview?-1:0;
   }
  }
 }
 make.onclick=async()=>{
  if(!rows.length||controller||saving||!ready)return;
  for(const input of review.querySelectorAll('input'))if(!input.reportValidity())return;
  controller=new AbortController();busy(true);
  try{
   const signal=controller.signal;
   await locate(signal);
   if(signal.aborted){show('Đã hủy. Hành trình cũ được giữ nguyên.');return;}
   if(rows.some(r=>!r.hits?.[r.index])){
    list();summary();review.querySelector('.issue')?.scrollIntoView({block:'nearest'});return;
   }
   const added=rows.map((row,i)=>{
    const p=row.hits[row.index];
    const trip=cleanTrip({nameOnly:p.lat===null&&!p.deferred,place:/^https?:/i.test(row.q)?p.name:row.q,province:p.province||p.name,lat:p.lat,lng:p.lng,country:p.country,visits:i||trips.length?row.visits:1});
    if(p.deferred)attempted.add(trip);
    return trip;
   });
   saving=true;cancel.hidden=true;
   trips=trips.concat(added);undoIds=added.map(t=>t.id);lastInput=paste.value;lastRows=rows;
   $('#search').value=$('#category-filter').value='';
   render();
   const saved=await saveDraft();
   const unpinned=added.filter(t=>!hasCoord(t)).length;
   show('Đã thêm '+added.length+' điểm. '+(unpinned?unpinned+' điểm chỉ có tên. ':'')+(saved?'Bấm Xem thử để xem phim.':'Chưa lưu được trên máy. Hãy xuất JSON.'));
   undo.hidden=false;review.replaceChildren();paste.value='';rows=[];
   make.textContent='Tạo hành trình →';
   $('#route-list').scrollIntoView({behavior:'smooth',block:'nearest'});
  }catch(e){show('Chưa thể tạo hành trình. '+e.message);}
  finally{controller=null;saving=false;busy(false);make.disabled=!rows.length;}
 };
 undo.onclick=async()=>{
  if(!undoIds.length||saving||controller)return;
  saving=true;busy(true);
  try{
   if(undoIds.includes(fields.id.value))resetForm();
   trips=trips.filter(t=>!undoIds.includes(t.id));undoIds=[];undo.hidden=true;
   render();const saved=await saveDraft();if(!paste.value){paste.value=lastInput;rows=lastRows;}
   saving=false;busy(false);parse();
   show(saved?'Đã hoàn tác lần thêm vừa rồi.':'Chưa thể lưu thay đổi. Hãy sao lưu JSON.');
  }finally{saving=false;busy(false);}
 };
 // A multiline paste in the single-place field should not lose line breaks.
 fields.place.addEventListener('paste',e=>{
  const value=e.clipboardData?.getData('text/plain')||'';
  if(!/\n\s*\S|→|->|➜/.test(value)||fields.id.value||paste.value.trim())return;
  e.preventDefault();mode(true);paste.value=value;parse();paste.focus();
 });
})();
