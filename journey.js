'use strict';
// One timeline. Public demo points and explicitly enabled street legs use OSRM.
window.prepareJourney=async function(stops,roads,detail,signal,report,res=720){
 const rad=Math.PI/180,merc=lat=>Math.asinh(Math.tan(lat*rad));
 const cache=window.journeyCache??=new Map();
 async function read(url,photo=false){
  if(cache.has(url))return cache.get(url);
  const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('HTTP '+response.status);
  const value=photo?await createImageBitmap(await response.blob()):await response.json();
  if(cache.size>=12)cache.delete(cache.keys().next().value);
  cache.set(url,value);return value;
 }
 const patches=[],warnings=new Set();
 // Imagery needs nearby clusters, routing needs uninterrupted car legs.
 const groups=[],carRoutes=[];
 for(const s of stops){
  if(roads&&s.prev&&s.car&&s.km>=.002){
   if(carRoutes.at(-1)?.at(-1)!==s.prev)carRoutes.push([s.prev]);
   carRoutes.at(-1).push(s);
  }
  if(!s.prev||s.km>85||s.km<.002){groups.push([s]);continue;}
  groups.at(-1).push(s);
 }
 async function routing(){
  if(!roads)return;
  let sent=0;
  const legs=new Map();
  const key=s=>[s.prev.p.lng,s.prev.p.lat,s.p.lng,s.p.lat].join(',');
  // Share road geometry, never the per-visit progress or distance counter.
  for(const chain of carRoutes)for(let start=0;start<chain.length-1;start+=48){
   const group=chain.slice(start,start+49);
   const repeat=group.slice(1).every(s=>legs.has(key(s)));
   if(repeat){
    for(const s of group.slice(1))Object.assign(s,legs.get(key(s)));
    continue;
   }
   if(signal.aborted||sent>=5){warnings.add('Một số chặng ô tô dùng tuyến minh họa.');continue;}
   const points=group.map(s=>[s.p.lng,s.p.lat].join(',')).join(';');
   const url='https://routing.openstreetmap.de/routed-car/route/v1/driving/'+points+'?steps=true&overview=false&geometries=geojson';
   try{
    if(!cache.has(url)&&sent++>0)await new Promise(r=>setTimeout(r,1100));
    const data=await read(url);
    if(!data.routes?.[0])throw Error();
    data.routes[0].legs.forEach((leg,i)=>{
     const s=group[i+1];
     if(!leg.distance||data.waypoints[i].distance>600||data.waypoints[i+1].distance>600){
      warnings.add('Có ghim xa đường ô tô, xe đi theo tuyến minh họa.');return;
     }
     const coords=leg.steps.flatMap(step=>step.geometry.coordinates);
     const trail=[],dist=[];
     let total=0,last;
     for(const [lng,lat] of coords){
      if(last){const d=Orb.distance(last,[lat,lng]);if(d<.2)continue;total+=d;}
      last=[lat,lng];const a=lng*rad,b=lat*rad;
      trail.push([Math.cos(b)*Math.sin(a),Math.sin(b),Math.cos(b)*Math.cos(a)]);
      dist.push(total);
     }
     if(!total)return;
     s.road=true;s.km=leg.distance/1000;s.trail=trail;s.steps=dist.map(d=>d/total);
     s.path=u=>{
      const t=Math.max(0,Math.min(u,1));let l=0,h=trail.length-1;
      while(h-l>1){const m=(h+l)>>1;if(s.steps[m]<t)l=m;else h=m;}
      const mix=(t-s.steps[l])/(s.steps[h]-s.steps[l]);
      return trail[l].map((v,k)=>v+(trail[h][k]-v)*mix);
     };
     legs.set(key(s),{road:true,km:s.km,trail,steps:s.steps,path:s.path});
    });
   }catch{warnings.add('Không tìm được đường ô tô, xe đi theo tuyến minh họa.');}
  }
 }
 async function imagery(){
  if(!detail||!stops.length)return;
  const areas=[];
  for(const group of groups){
   const p=group[0].p;
   if(Math.abs(p.lat)>80||Math.abs(p.lng)>176)continue;
   if(group.length===1&&areas.length)continue;
   const xx=group.map(s=>s.p.lng*rad),yy=group.map(s=>merc(s.p.lat));
   const span=Math.hypot(Math.max(...xx)-Math.min(...xx),Math.max(...yy)-Math.min(...yy));
   const half=Math.max(.0015,Math.min(.095,span*1.95));
   const x=(Math.max(...xx)+Math.min(...xx))/2,y=(Math.max(...yy)+Math.min(...yy))/2;
   if(!areas.length){
    areas.push({x,y,half:.16,size:1280});
    if(half<.01)areas.push({x,y,half:.018,size:1280});
   }
   areas.push({x,y,half,size:1536});
   if(areas.length>=5)break;
  }
  async function load(){
   while(areas.length&&!signal.aborted){
    const {x,y,half,size:baseSize}=areas.shift();
    const size=res>=1080?2048:baseSize;
    const step=half/8,cx=Math.round(x/step)*step,cy=Math.round(y/step)*step;
    const box=[cx-half,cy-half,cx+half,cy+half].map(n=>Math.round(n*6378137));
    const url='https://tiles.maps.eox.at/wms?service=WMS&request=GetMap&version=1.1.1&layers=s2cloudless_3857&styles=&format=image/jpeg&srs=EPSG:3857&bbox='+box.join(',')+'&width='+size+'&height='+size;
    try{const img=await read(url,true);patches.push({img,cx,cy,half});}
    catch{warnings.add('Ảnh chi tiết thiếu ở một số mức zoom.');}
   }
  }
  await Promise.all([load(),load()]);
 }
 report('Đang dựng hành trình…');
 await Promise.all([routing(),imagery()]);
 patches.sort((a,b)=>b.half-a.half);
 return {patches,warning:[...warnings].join(' ')};
};
