'use strict';
// Generate return stops for playback without duplicating the stored journal.
function buildRoute(points, roundTrips) {
 const home = points[0];
 if (!roundTrips || points.length < 2 || home.lat == null || home.lng == null) return points;
 const atHome = p => p?.lat === home.lat && p?.lng === home.lng;
 const route = [home];
 for (let i = 1; i < points.length; i++) {
  const point = points[i];
  if (atHome(point) && atHome(route.at(-1))) continue;
  route.push(point);
  if (!atHome(point) && !atHome(points[i+1]) && point.lat != null && point.lng != null) {
   route.push({...home, returning:true, photos:[], note:''});
  }
 }
 return route;
}
if (typeof module !== 'undefined') module.exports = buildRoute;
