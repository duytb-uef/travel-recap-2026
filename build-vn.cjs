'use strict';
// node build-vn.cjs vn-source.json vn-geometry.json
const fs=require('node:fs');
const [directory,geometry]=process.argv.slice(2).map(file=>JSON.parse(fs.readFileSync(file,'utf8')));
const regions=directory.map(p=>p.name);
const wards=new Map();
directory.forEach((p,i)=>p.wards.forEach(w=>wards.set(w.code,[i,w.name])));
const encoded=[];
function pack(ring){
 let out='',x=0,y=0;
 function put(n){
  let v=n<0?-2*n-1:2*n;
  while(v>=32){out+=String.fromCharCode(95+(v&31));v>>>=5;}
  out+=String.fromCharCode(63+v);
 }
 for(const [a,b] of ring){
  const u=Math.round(a*1e5),v=Math.round(b*1e5);
  put(u-x);put(v-y);x=u;y=v;
 }
 return out;
}
for(const {properties:p,geometry:g} of geometry.features){
 // The two sources assign different codes to Ba Chẽ in Quảng Ninh.
 const code=p.code==='06978'&&p.fullName==='Xã Ba Chẽ'?6970:+p.code;
 const [i,name]=wards.get(code);
 if(directory[i].code!==+p.provinceCode)throw Error(p.fullName);
 wards.delete(code);
 const polygons=g.type==='Polygon'?[g.coordinates]:g.coordinates;
 for(const poly of polygons){
  let west=180,south=90,east=-180,north=-90;
  for(const [x,y] of poly[0]){
   west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,y);north=Math.max(north,y);
  }
  encoded.push([i,name,west,south,east,north,poly.map(pack)]);
 }
}
if(wards.size||regions.length!==34)throw Error('Incomplete directory');
fs.writeFileSync('vn-data.js','// GeoVN, VietnamProvinces — see README.md and vn-license.txt\nwindow.vnRegions='+JSON.stringify(regions)+';\nwindow.vnShapes=[\n'+encoded.map(v=>JSON.stringify(v)).join(',\n')+'\n];\n');
