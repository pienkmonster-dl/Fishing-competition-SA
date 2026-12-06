const $=id=>document.getElementById(id);
const read=(k)=>JSON.parse(localStorage.getItem(k)||"[]");
const write=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
let locations=read("fcs_locations"), catches=read("fcs_catches"), picked=null, map=null, markers=[], densityLayers=[];
const statusColor={catch:"#20865a",potential:"#d99a25",unverified:"#87928d"};
function escapeHtml(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function initMap(){
 if(!window.L){$("mapView").innerHTML="<p style='padding:16px'>The map could not load. Please check your internet connection.</p>";return;}
 map=L.map("mapView").setView([-26.15,28.01],10);
 L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
 map.on("click",e=>{picked={lat:e.latlng.lat,lng:e.latlng.lng};$("pickedCoords").textContent=`Selected: ${picked.lat.toFixed(5)}, ${picked.lng.toFixed(5)}`;});
 renderMarkers();
}
function renderMarkers(){
 if(!map)return;
 markers.forEach(m=>m.remove());markers=[];
 densityLayers.forEach(m=>m.remove());densityLayers=[];
 const type=$("waterFilter").value, sp=$("speciesFilter").value;
 locations.filter(x=>(type==="all"||x.type===type)&&(sp==="all"||x.species===sp)).forEach(x=>{
  if(typeof x.lat!=="number"||typeof x.lng!=="number")return;
  const marker=L.circleMarker([x.lat,x.lng],{radius:9,color:statusColor[x.status]||"#87928d",fillColor:statusColor[x.status]||"#87928d",fillOpacity:.9,weight:2}).addTo(map);
  marker.bindPopup(`<b>${escapeHtml(x.name)}</b><br>${escapeHtml(x.type)} · ${escapeHtml(x.species)}<br>${escapeHtml(x.notes||"No notes yet")}`);
  markers.push(marker);
 });
 renderCatchDensity(sp);
}
function renderCatchDensity(speciesFilter){
 // Only confirmed catches with saved GPS coordinates contribute to density.
 const gpsCatches=catches.filter(c=>c.result==="Caught fish"&&Number.isFinite(c.lat)&&Number.isFinite(c.lng)&&(speciesFilter==="all"||c.species===speciesFilter));
 const clusters=[];
 gpsCatches.forEach(c=>{
  let cluster=clusters.find(g=>map.distance([g.lat,g.lng],[c.lat,c.lng])<=120);
  if(cluster){cluster.items.push(c);cluster.lat=cluster.items.reduce((a,x)=>a+x.lat,0)/cluster.items.length;cluster.lng=cluster.items.reduce((a,x)=>a+x.lng,0)/cluster.items.length;}
  else clusters.push({lat:c.lat,lng:c.lng,items:[c]});
 });
 clusters.forEach(g=>{
  const n=g.items.length, color=n>=4?"#d94b43":n>=2?"#e59b28":"#278b69";
  const circle=L.circle([g.lat,g.lng],{radius:Math.min(55+20*n,130),color,weight:2,fillColor:color,fillOpacity:.22}).addTo(map);
  const species=[...new Set(g.items.map(x=>x.species))].join(", ");
  circle.bindPopup(`<b>${n} GPS-tagged catch${n===1?"":"es"}</b><br>${escapeHtml(species)}<br><small>Recorded catches only; not a fish-population estimate.</small>`);
  densityLayers.push(circle);
 });
}
function renderLocations(){
 $("locationList").innerHTML=locations.length?locations.map((x,i)=>`<article class="item"><h3>${escapeHtml(x.name)}</h3><p>${escapeHtml(x.type)} · ${escapeHtml(x.species)} · ${escapeHtml(x.status)}</p><p>${escapeHtml(x.notes||"No notes")}</p><div class="item-actions"><button class="small-btn" data-center="${i}">Show on map</button><button class="small-btn" data-delete-loc="${i}">Delete</button></div></article>`).join(""):'<div class="card"><p>No saved locations yet. Add one from the map.</p></div>';
 document.querySelectorAll("[data-center]").forEach(b=>b.onclick=()=>{const x=locations[+b.dataset.center];document.querySelector('[data-tab="map"]').click();if(map&&typeof x.lat==="number")map.setView([x.lat,x.lng],15);});
 document.querySelectorAll("[data-delete-loc]").forEach(b=>b.onclick=()=>{if(confirm("Delete this saved location?")){locations.splice(+b.dataset.deleteLoc,1);write("fcs_locations",locations);renderLocations();renderMarkers();}});
}
function renderCatches(){
 $("catchList").innerHTML=catches.length?catches.slice().reverse().map((x,i)=>`<article class="item"><h3>${escapeHtml(x.species)} · ${escapeHtml(x.result)}</h3><p>${escapeHtml(x.place)} · ${escapeHtml(x.time||"Time not recorded")}</p><p>Bait: ${escapeHtml(x.bait)}${x.weight?` · ${escapeHtml(x.weight)} kg`:""}${x.length?` · ${escapeHtml(x.length)} cm`:""}</p><p>${escapeHtml(x.notes||"No notes")}</p><p>${Number.isFinite(x.lat)&&Number.isFinite(x.lng)?"GPS tagged":"No GPS position saved"}</p><div class="item-actions"><button class="small-btn" data-delete-catch="${catches.length-1-i}">Delete</button></div></article>`).join(""):'<div class="card"><p>No catches recorded yet. Your first trip starts the diary.</p></div>';
 document.querySelectorAll("[data-delete-catch]").forEach(b=>b.onclick=()=>{if(confirm("Delete this catch record?")){catches.splice(+b.dataset.deleteCatch,1);write("fcs_catches",catches);renderCatches();renderMarkers();}});
}
function getGps(successMessage){
 if(!navigator.geolocation){alert("Location is not available in this browser.");return;}
 $("catchGpsStatus").textContent="Getting GPS position…";
 navigator.geolocation.getCurrentPosition(p=>{
  window.catchGps={lat:p.coords.latitude,lng:p.coords.longitude};
  $("catchGpsStatus").textContent=`GPS attached: ${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}.`;
  if(successMessage)alert(successMessage);
 },()=>{$("catchGpsStatus").textContent="GPS unavailable. Check phone location permission and try again.";alert("Could not get your location. Check phone location permission.");},{enableHighAccuracy:true,timeout:15000,maximumAge:30000});
}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".tab,.panel").forEach(x=>x.classList.remove("active"));b.classList.add("active");$(b.dataset.tab).classList.add("active");if(b.dataset.tab==="map"&&map)setTimeout(()=>map.invalidateSize(),80);}));
$("locationForm").addEventListener("submit",e=>{e.preventDefault();if(!picked){alert("Tap the map first to choose the spot's position.");return;}locations.push({name:$("locName").value.trim(),type:$("locType").value,species:$("locSpecies").value,status:$("locStatus").value,notes:$("locNotes").value.trim(),lat:picked.lat,lng:picked.lng});write("fcs_locations",locations);e.target.reset();picked=null;$("pickedCoords").textContent="Tap the map to choose another position.";renderLocations();renderMarkers();});
$("catchGpsBtn").addEventListener("click",()=>getGps(false));
$("catchForm").addEventListener("submit",e=>{e.preventDefault();const gps=window.catchGps||{};catches.push({place:$("catchPlace").value.trim(),species:$("catchSpecies").value,bait:$("catchBait").value.trim(),time:$("catchTime").value,weight:$("catchWeight").value,length:$("catchLength").value,result:$("catchResult").value,notes:$("catchNotes").value.trim(),lat:gps.lat,lng:gps.lng,date:new Date().toISOString()});write("fcs_catches",catches);e.target.reset();window.catchGps=null;$("catchGpsStatus").textContent="GPS not added. You can still save a catch, but it will not appear in catch-density mapping.";renderCatches();renderMarkers();alert("Catch record saved on this device.");});
$("waterFilter").addEventListener("change",renderMarkers);$("speciesFilter").addEventListener("change",renderMarkers);
$("locateBtn").onclick=()=>{if(!navigator.geolocation){alert("Location is not available in this browser.");return;}navigator.geolocation.getCurrentPosition(p=>{if(map)map.setView([p.coords.latitude,p.coords.longitude],14);},()=>alert("Could not get your location. Check phone location permission."));};
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
renderLocations();renderCatches();initMap();
