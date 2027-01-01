'use strict';
function parseSchedule(input,comma=false){
 const rows=[];
 for(let raw of input.split(/\r?\n/)){
  raw=raw.trim().replace(/^(?:[-*•▪]+\s*|\d+[.)]\s+|📍\s*)/u,'');
  if(!raw||/^(?:lịch trình|hành trình|địa điểm|ngày\s+địa điểm)\s*:?$/iu.test(raw))continue;
  raw=raw.replace(/^(?:(?:ngày|day)\s*\d{1,3}|\d{4}-\d\d-\d\d|\d{1,2}\/\d{1,2}\/\d{4})(?:$|[\s:–—,-]+)/iu,'');
  const chunks=raw.split(/\s*(?:→|➜|➡️?|✈️?|=>|->|;|\||\t)\s*|\s+[-–—]\s+/u);
  for(const chunk of chunks){
   for(let q of (comma&&!/https?:/i.test(chunk)?chunk.split(','):[chunk])){
    q=q.trim().replace(/^(?:buổi\s+)?(?:sáng|trưa|chiều|tối)\s*[:–—-]\s*/iu,'')
     .replace(/^\d{1,2}(?:[:hH]\d{2}|[hH])(?:\s*[-–]\s*\d{1,2}(?:[:hH]\d{2}|[hH]))?\s*[:–—-]?\s*/u,'')
     .replace(/^(?:📍|[-•*])\s*/u,'').trim();
    if(!q)continue;
    if(q.length>2048||(!/^https?:\/\//i.test(q)&&q.length>180))throw Error('Dòng quá dài. Hãy tách mỗi địa điểm thành một dòng.');
    rows.push({q});
   }
  }
 }
 return rows;
}
if(typeof module!=='undefined')module.exports=parseSchedule;
