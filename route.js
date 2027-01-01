'use strict';
function visitCount(value) {
 const n = value == null || value === '' ? 1 : Number(value);
 if (!Number.isInteger(n) || n < 1 || n > 999) throw Error('Số lần đi phải là số nguyên từ 1 đến 999.');
 return n;
}
// Generate return stops for playback without duplicating the stored journal.
function buildRoute(points, roundTrips) {
 const home = points[0];
 if (points.length < 2) return points;
 const same = (a,b) => !!a && !!b && (a.lat == null || b.lat == null
  ? a.lat == null && b.lat == null && a.place.trim().toLowerCase() === b.place.trim().toLowerCase()
  : a.lat === b.lat && a.lng === b.lng);
 const atHome = p => same(p,home);
 const route = [home];
 for (let i = 1; i < points.length; i++) {
  const point = points[i];
  if (roundTrips && atHome(point) && atHome(route.at(-1))) continue;
  const start = roundTrips ? home : points[i-1];
  const count = same(point,start) ? 1 : visitCount(point.visits);
  for (let visit = 1; visit <= count; visit++) {
   route.push(count > 1 ? {...point, visit} : point);
   if (visit < count || (roundTrips && !atHome(point) && !atHome(points[i+1]))) {
    route.push({...start, returning:true, photos:[], note:''});
   }
  }
 }
 return route;
}
if (typeof module !== 'undefined') module.exports = buildRoute;
