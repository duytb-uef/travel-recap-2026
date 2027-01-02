'use strict';
window.VnAddress=(()=>{
 const regions=window.vnRegions||[],shapes=window.vnShapes||[];
 const fold=s=>String(s||'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d').replace(/[^a-z0-9]+/g,' ').trim();
 const regionKey=s=>fold(s).replace(/^(tinh|thanh pho|tp|province of) /,'').replace(/ (province|city)$/,'');
 const aliases=new Map(regions.map(p=>[regionKey(p),p]));
 for(const [current,old] of Object.entries({
  'tuyen quang':['ha giang'],'lao cai':['yen bai'],'thai nguyen':['bac kan'],'phu tho':['vinh phuc','hoa binh'],
  'bac ninh':['bac giang'],'hung yen':['thai binh'],'hai phong':['hai duong'],'ninh binh':['ha nam','nam dinh'],
  'quang tri':['quang binh'],'hue':['thua thien hue'],'da nang':['quang nam'],'quang ngai':['kon tum'],
  'gia lai':['binh dinh'],'khanh hoa':['ninh thuan'],'dak lak':['phu yen'],'lam dong':['binh thuan','dak nong'],
  'ho chi minh':['binh duong','ba ria vung tau','hcm','hcmc','sai gon','tphcm'],'dong nai':['binh phuoc'],
  'tay ninh':['long an'],'dong thap':['tien giang'],'vinh long':['ben tre','tra vinh'],'ca mau':['bac lieu'],
  'can tho':['hau giang','soc trang'],'an giang':['kien giang']
 }))for(const name of old)aliases.set(name,aliases.get(current));
 const province=s=>aliases.get(regionKey(s));
 // Decode only the polygons whose bounding boxes contain the pin.
 const decoded=new WeakMap();
 function rings(shape){
  if(decoded.has(shape))return decoded.get(shape);
  const result=shape[6].map(str=>{
   let i=0,x=0,y=0;
   function next(){
    let n=0,shift=0,b;
    do{b=str.charCodeAt(i++)-63;n|=(b&31)<<shift;shift+=5;}while(b>=32);
    return n&1?~(n>>>1):n>>>1;
   }
   const points=[];
   while(i<str.length)points.push([(x+=next())/1e5,(y+=next())/1e5]);
   return points;
  });
  decoded.set(shape,result);return result;
 }
 function crossings(shape,lat){
  const xs=[];
  for(const ring of rings(shape)){
   let [x,y]=ring.at(-1);
   for(const [u,v] of ring){
    if((y>lat)!==(v>lat))xs.push(x+(u-x)*(lat-y)/(v-y));
    x=u;y=v;
   }
  }
  return xs;
 }
 function at(lat,lng){
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<6||lat>24||lng<102||lng>118)return;
  for(const shape of shapes){
   if(lng<shape[2]||lat<shape[3]||lng>shape[4]||lat>shape[5])continue;
   if(crossings(shape,lat).filter(x=>x>lng).length%2)return {ward:shape[1],province:regions[shape[0]],country:'VN'};
  }
 }
 function resolve(p){
  if(p.nameOnly||(p.country&&p.country.toUpperCase()!=='VN'))return {};
  const hit=at(p.lat,p.lng);
  if(hit)return hit;
  const name=province(p.province);
  return name?{province:name}:{};
 }
 const units=new Map();
 for(const shape of shapes){
  const key=shape[0]+'|'+shape[1],previous=units.get(key);
  const area=s=>(s[4]-s[2])*(s[5]-s[3]);
  if(!previous||area(shape)>area(previous))units.set(key,shape);
 }
 const byName=new Map();
 for(const shape of units.values()){
  const name=fold(shape[1]);
  if(!byName.has(name))byName.set(name,[]);
  byName.get(name).push(shape);
 }
 // Pick a point inside the widest interval on the middle scanline, excluding holes.
 function search(query){
  const key=fold(query).replace(/^p /,'phuong ').replace(/^x /,'xa ');
  if(!/^(phuong|xa|dac khu) /.test(key))return [];
  const hits=[];
  const words=key.split(' ');
  for(let n=words.length;n>1;n--){
   const ward=words.slice(0,n).join(' ');
   for(const shape of byName.get(ward)||[]){
    const [i,name,,south,,north]=shape;
    if(key!==ward&&province(words.slice(n).join(' '))!==regions[i])continue;
    const lat=(south+north)/2,xs=crossings(shape,lat).sort((a,b)=>a-b);
    let lng,width=0;
    for(let j=0;j+1<xs.length;j+=2){
     if(xs[j+1]-xs[j]>width){width=xs[j+1]-xs[j];lng=(xs[j]+xs[j+1])/2;}
    }
    if(width)hits.push({lat,lng,name,ward:name,province:regions[i],country:'VN',exact:true,score:150,
     address:regions[i]+' · Việt Nam · Ghim đại diện'});
   }
   if(hits.length)break;
  }
  return hits;
 }
 return {at,resolve,search,province,regions};
})();
