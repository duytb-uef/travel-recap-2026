'use strict';
// A lookup starts only after the user submits a search. Never send a map link to a geocoder.
window.PlaceSearch=(()=>{
 const fold=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/đ/g,'d').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const parts=values=>[...new Map(values.filter(Boolean).map(s=>[fold(s),s])).values()].join(', ');
 const valid=p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;
 const cache=new Map();

 // Representative pins for a named group, never a polygon covering open sea.
 const archipelagos=[
  {name:'Hoàng Sa',province:'Đà Nẵng',lat:16.53333,lng:111.60194,
   anchor:'Đảo Hoàng Sa',aliases:['hoang sa','paracel','paracels','paracel islands']},
  {name:'Trường Sa',province:'Khánh Hòa',lat:8.6445,lng:111.92,
   anchor:'Đảo Trường Sa Lớn',aliases:['truong sa','truong sa lon','spratly','spratlys','spratly islands']}
 ];
 const islandKey=value=>fold(value).replace(/^(quan dao|dao|dac khu|huyen dao|huyen) /,'')
  .replace(/ (viet nam|vietnam)$/,'');
 function archipelago(value){
  const key=islandKey(value);
  return archipelagos.find(group=>group.aliases.some(alias=>key===alias||key===alias+' '+fold(group.province)));
 }
 const islandNames=new Set(['phu quoc','con dao','con son','ly son','phu quy','cat ba','co to',
  'bach long vi','cu lao cham','nam du','tho chu','tho chau','hai tac','ba lua','binh ba',
  'binh hung','cu lao xanh','con co','hon son','quan lan','ngoc vung','cai bau']);
 const offshoreNames=new Set(['phu lam','quang anh','quang hoa','duy mong','linh con',
  'song tu tay','song tu dong','son ca','sinh ton','sinh ton dong','nam yet','an bang',
  'truong sa dong','phan vinh','da lat','da tay','da dong','da nam','gac ma','co lin','len dao']);
 function vietnamIsland(p){
  const pinned=Number.isFinite(p.lat)&&Number.isFinite(p.lng);
  const group=archipelago(p.place)||archipelago(p.province);
  const offshore=p.lng>110&&p.lng<118&&p.lat>6&&p.lat<18;
  if(group&&(!pinned||offshore))return true;
  if(offshore&&offshoreNames.has(islandKey(p.place)))return true;
  if(p.country)return false;
  if(!pinned)return islandNames.has(islandKey(p.place));
  if(archipelagos.some(a=>Math.hypot(a.lat-p.lat,a.lng-p.lng)<.015))return true;
  return p.lat>8&&p.lat<22&&p.lng>103&&p.lng<110&&islandNames.has(islandKey(p.place));
 }

 function fromLink(value){
  if(!/^https?:\/\//i.test(value))return null;
  let url;
  try{url=new URL(value);}catch{return false;}
  if(!/(^|\.)(google\.(com|com\.vn|[a-z]{2})|goo\.gl|maps\.apple\.com|openstreetmap\.org)$/i.test(url.hostname))return false;
  const raw=decodeURIComponentSafe(url.href);
  const point=raw.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/)||raw.match(/[?&](?:q|query|ll|destination)=(-?[\d.]+),\s*(-?[\d.]+)/)||raw.match(/[?&]mlat=(-?[\d.]+)&mlon=(-?[\d.]+)/);
  if(!point)return false;
  const name=raw.match(/\/place\/([^/?#]+)/)?.[1]?.replaceAll('+',' ')||'Địa điểm từ bản đồ';
  const p={name,lat:Number(point[1]),lng:Number(point[2]),address:'Vị trí trong liên kết'};
  return valid(p)?currentAddress(p):false;
 }
 function currentAddress(p){
  const admin=VnAddress.resolve(p);
  if(!admin.province)return p;
  const address=parts([p.street,admin.ward,admin.province,'Việt Nam'].filter(s=>s&&fold(s)!==fold(p.name)));
  return {...p,...admin,address};
 }
 function decodeURIComponentSafe(s){try{return decodeURIComponent(s);}catch{return s;}}
 async function json(url,signal){
  const r=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error(String(r.status));
  return r.json();
 }
 async function photon(q,vn,limit,signal){
  const params=new URLSearchParams({q,limit:String(limit)});
  if(vn)params.set('countrycode','VN');
  else if(/^[\x00-\x7f]+$/.test(q))params.set('lang','en');
  const d=await json('https://photon.komoot.io/api/?'+params,signal);
  return d.features.map(({properties:p,geometry:g})=>{
   const [lng,lat]=g.coordinates;
   const street=[p.housenumber,p.street].filter(Boolean).join(' ');
   const name=p.name||street||p.city;
   return {name,lat,lng,street,province:p.state||p.city||p.county||p.country,
    address:parts([street,p.locality,p.district,p.city,p.county,p.state,p.country].filter(s=>s&&fold(s)!==fold(name))),
    region:p.type==='state'||p.osm_value==='state'||(p.osm_value==='historic'&&/^tỉnh /iu.test(name)),kind:p.osm_value,number:p.housenumber,country:p.countrycode};
  });
 }
 async function cities(q,vn,signal){
  const params=new URLSearchParams({name:q,count:'6',language:'vi'});
  if(vn)params.set('countryCode','VN');
  const d=await json('https://geocoding-api.open-meteo.com/v1/search?'+params,signal);
  return (d.results||[]).map(p=>({
   name:p.name,lat:p.latitude,lng:p.longitude,province:p.admin1||p.name,
   address:parts([p.admin2,p.admin1,p.country].filter(s=>s&&fold(s)!==fold(p.name))),
   region:p.feature_code==='ADM1',kind:'city',population:p.population,country:p.country_code
  }));
 }
 function rank(items,term,scope){
  const key=fold(term),tokens=key.split(' '),number=key.match(/^([0-9]+[a-z]?)\s/)?.[1];
  const district=/^(quan|phuong|huyen|xa) \d+$/.test(key);
  const out=[];
  for(const item of items){
   if(!valid(item)||!item.name||scope==='vn'&&item.country!=='VN')continue;
   const name=fold(item.name),all=name+' '+fold(item.address);
   const matches=tokens.filter(t=>(' '+all+' ').includes(' '+t+' ')).length;
   const regionName=s=>s.replace(/^(tinh|thanh pho|province of) /,'').replace(/ province$/,'');
   const regionMatch=item.region&&item.country==='VN'&&regionName(name)===regionName(key);
   const exact=name===key||regionMatch;
   if(district&&!exact&&!name.startsWith(key+' '))continue;
   if(number&&fold(item.number)!==number&&!name.startsWith(number+' '))continue;
   if(!exact&&!name.includes(key)&&matches<Math.ceil(tokens.length*.5))continue;
   const score=(regionMatch?(item.kind==='historic'?15:30):0)+(exact&&item.population>=30000?18:0)+(exact?100:name.startsWith(key+' ')?60:name.includes(key)?42:0)+matches*10+
    (scope==='auto'&&item.country==='VN'?8:0)+(['university','school','hospital','marketplace','city','town'].includes(item.kind)?5:0)-
    (['bus_stop','platform','subway'].includes(item.kind)?12:0);
   out.push({...item,score,exact});
  }
  const best=[];
  for(const p of out.sort((a,b)=>b.score-a.score)){
   if(best.some(b=>fold(b.name)===fold(p.name)&&Math.abs(p.lat-b.lat)<.00065&&Math.abs(p.lng-b.lng)<.00065))continue;
   best.push(p);if(best.length===10)break;
  }
  return best;
 }
 async function find(query,scope,signal){
  const group=archipelago(query);
  if(group){
   const {name,province,lat,lng,anchor}=group;
   return {hits:[{name:query.trim(),province,lat,lng,country:'VN',exact:true,score:150,
    address:'Quần đảo '+name+' · Ghim đại diện tại '+anchor+' · '+province}],partial:false};
  }
  const local=VnAddress.search(query);
  if(local.length)return {hits:local,partial:false};
  const key=scope+'|'+query;
  if(cache.has(key))return cache.get(key);
  const q=query.replace(/^tỉnh\s+/iu,'').replace(/^sài gòn$|^sai gon$|^hcm$/i,'Hồ Chí Minh').replace(/\b(tp\.?\s*hcm|hcmc)\b/gi,'Hồ Chí Minh').replace(/^ĐH\s+/i,'Đại học ').replace(/^Q\.?\s*(\d+)$/i,'Quận $1');
  const numbered=/^(quan|phuong|huyen|xa) \d+$/.test(fold(q));
  const acronym=/^[a-zA-Z]{2,7}$/.test(q);
  const vn=scope==='vn'||scope==='auto'&&(numbered||acronym&&q.toUpperCase()===q);
  const calls=[photon(q,vn,numbered?40:15,signal)];
  if(!numbered&&!/^\d/.test(q))calls.push(cities(q,scope==='vn',signal));
  const answers=await Promise.allSettled(calls);
  const items=answers.flatMap(a=>a.status==='fulfilled'?a.value:[]);
  let hits=rank(items,q,scope);
  if(!signal.aborted&&scope==='auto'&&!vn&&!acronym&&!numbered&&q.split(/\s+/).length<=4&&
     !hits.some(p=>p.region&&p.exact)&&(!hits.length||hits[0].country==='VN'&&hits[1]&&hits[0].score-hits[1].score<7)){
   try{hits=rank([...items,...await photon(q,true,20,signal)],q,scope);}catch{}
  }
  if(!hits.length&&!signal.aborted&&scope==='auto'&&acronym){
   try{hits=rank([...items,...await photon(q,!vn,18,signal)],q,scope);}catch{}
  }
  const result={hits:hits.map(currentAddress),partial:answers.some(a=>a.status==='rejected')};
  if(hits.length&&!result.partial){
   if(cache.size>=40)cache.delete(cache.keys().next().value);
   cache.set(key,result);
  }
  return result;
 }
 return {find,fromLink,vietnamIsland,archipelagos:archipelagos.map(({name,lat,lng})=>({name,lat,lng}))};
})();
