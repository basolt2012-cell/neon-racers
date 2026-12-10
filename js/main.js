/* ======================================================
   30. MAP DESCRIPTIONS
====================================================== */

const mapDescriptions=[
  "A long coastal route with sweeping turns and forest scenery.",
  "A winding desert route with long straights and sharp bends.",
  "A long city circuit with tight corners and buildings.",
  "A winding mountain route with snowy scenery.",
  "A long harbor circuit with sweeping corners and cargo yards.",
  "A sun-baked speedway with long bends and orange desert scenery.",
  "A twisting forest course surrounded by dense twilight trees.",
  "A volcanic circuit with dark rock formations and glowing lava colours.",
  "A futuristic industrial course with tight turns and glowing structures.",
  "A larger industrial course with magnetic bends and a launch ramp.",
  "A wide volcanic route with moving hazards and a jump over the lava.",
  "A sprawling neon city with rooftop routes, a patrol drone and a ramp.",
  "Ancient ruins with branching underground passages.",
  "Crystal caverns with low-gravity corners and hidden tunnels.",
  "A broad jungle course with roaming drones, moving hazards and a jump.",
  "A wide low-gravity circuit with magnetic bends and three route choices."
];


let editorPoints=[];
let editorObjects=[];
let selectedEditorObject=-1;
let selectedEditorPoint=-1;
let editorPointElevations=[];
let editorPointWidths=[];
let editorWallStart=null;
let editorWallSections=[];
let editorTool="road";
let editorSavedIndex=-1;
const editorThemes={
  forest:{grass:"#123b35",road:"#343b49",border:"#b9dce8",accent:"#00eaff"},
  desert:{grass:"#96734a",road:"#514b47",border:"#f6d69a",accent:"#ffc46b"},
  city:{grass:"#263142",road:"#3d4654",border:"#d1d8e0",accent:"#ff4f8b"},
  snow:{grass:"#8da7a9",road:"#53616b",border:"#eafaff",accent:"#b6f5ff"},
  harbor:{grass:"#24506b",road:"#344651",border:"#d6e5ec",accent:"#5df2ff"},
  jungle:{grass:"#102f2d",road:"#35454a",border:"#a4d6a8",accent:"#9cff83"},
  volcano:{grass:"#39272b",road:"#454047",border:"#ff9b59",accent:"#ff623d"},
  industrial:{grass:"#343c50",road:"#414956",border:"#c4d2e8",accent:"#bc8cff"}
};

function openMapEditor() {
  document.getElementById("multiplayerLobby").style.display="none";
  document.getElementById("mapEditor").style.display="block";
  const saved=trackDefinitions.find(t=>t.isCustom);
  if(saved) {
    editorPoints=saved.points.map(p=>[p[0],p[1]]);
    editorPointElevations=Array.isArray(saved.pointElevations)?saved.pointElevations.slice():editorPoints.map(()=>Number(saved.elevation)||0);
    editorPointWidths=Array.isArray(saved.pointRoadWidths)?saved.pointRoadWidths.slice():editorPoints.map(()=>Number(saved.roadWidth)||116);
    editorObjects=Array.isArray(saved.editorObjects)?saved.editorObjects.map(o=>({...o})).filter(o=>o.type!=="wall"):[];
    editorWallSections=Array.isArray(saved.editorWallSections)?saved.editorWallSections.map(w=>({...w})):[];
    document.getElementById("editorName").value=saved.name;
    document.getElementById("editorTheme").value=saved.kind;
    document.getElementById("editorRoadWidth").value=saved.roadWidth;
    document.getElementById("editorElevation").value=saved.elevation||0;
    editorSavedIndex=trackDefinitions.indexOf(saved);
  } else {
    editorPoints=[];
    editorPointElevations=[];
    editorPointWidths=[];
    editorObjects=[];
    editorWallSections=[];
    document.getElementById("editorElevation").value=0;
    editorSavedIndex=-1;
  }
  drawEditorPreview();
}
function closeMapEditor(){document.getElementById("mapEditor").style.display="none";}

function drawEditorPreview() {
  const canvas=document.getElementById("editorCanvas");
  if(!canvas)return;
  const c=canvas.getContext("2d");
  const theme=editorThemes[document.getElementById("editorTheme").value]||editorThemes.forest;
  const width=Number(document.getElementById("editorRoadWidth").value);
  c.fillStyle=theme.grass;c.fillRect(0,0,canvas.width,canvas.height);
  c.save();c.scale(canvas.width/1000,canvas.height/650);
  if(editorPoints.length>1) {
    c.lineCap="round";c.lineJoin="round";
    for(let i=0;i<editorPoints.length;i++){
      const a=editorPoints[i],b=editorPoints[(i+1)%editorPoints.length];if(!b)continue;
      const w=((editorPointWidths[i]||width)+(editorPointWidths[(i+1)%editorPoints.length]||width))/2;
      c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.strokeStyle="#111923";c.lineWidth=w+15;c.stroke();
      c.strokeStyle=theme.border;c.lineWidth=w+6;c.stroke();c.strokeStyle=theme.road;c.lineWidth=w;c.stroke();
    }
    c.strokeStyle=theme.accent;c.lineWidth=2;c.setLineDash([12,12]);c.stroke();c.setLineDash([]);
  }
  editorObjects.filter(o=>!["checkpoint","gap"].includes(o.type)).forEach(o=>drawEditorObject(c,o));
  editorObjects.filter(o=>o.type==="gap").forEach(o=>{const half=Math.max(2,Math.min(12,Math.round(Number(o.size)>20?Number(o.size)/55:Number(o.size)||6)));const span=28+half*9;c.save();c.strokeStyle="#ff6b4a";c.lineWidth=22;c.setLineDash([12,8]);c.beginPath();c.moveTo(o.x-span,o.y);c.lineTo(o.x+span,o.y);c.stroke();c.setLineDash([]);c.fillStyle="#fff";c.font="bold 13px Arial";c.textAlign="center";c.fillText("JUMP GAP · "+half,o.x,o.y-17);c.restore();});
  editorObjects.filter(o=>o.type==="checkpoint").forEach((o,i)=>{c.save();c.strokeStyle="#00eaff";c.lineWidth=5;c.beginPath();c.arc(o.x,o.y,15,0,Math.PI*2);c.stroke();c.fillStyle="#fff";c.font="bold 12px Arial";c.textAlign="center";c.fillText("CP"+(i+1),o.x,o.y+4);c.restore();});
  drawEditorWallSections(c);
  if(editorTool==="roadWall"&&editorPoints.length>1){c.save();c.fillStyle="rgba(0,234,255,.16)";for(const w of editorWallSections){const p=editorPoints[w.segment],q=editorPoints[(w.segment+1)%editorPoints.length];if(p&&q){c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(q[0],q[1]);c.lineWidth=Number(document.getElementById("editorRoadWidth").value)+20;c.strokeStyle="#00eaff";c.stroke();}}c.restore();}
  if(editorWallStart){c.strokeStyle="#ffe44d";c.lineWidth=5;c.beginPath();c.arc(editorWallStart[0],editorWallStart[1],10,0,Math.PI*2);c.stroke();}
  editorPoints.forEach((p,i)=>{
    c.beginPath();c.arc(p[0],p[1],i===0?9:6,0,Math.PI*2);
    c.fillStyle=i===0?"#ffe44d":"#ffffff";c.fill();
    c.fillStyle="#101b2c";c.font="bold 12px Arial";c.textAlign="center";c.fillText(String(i+1),p[0],p[1]+4);
  });
  if(selectedEditorObject>=0&&editorObjects[selectedEditorObject]){const o=editorObjects[selectedEditorObject];c.save();c.strokeStyle="#ffe44d";c.lineWidth=4;c.beginPath();c.arc(o.x,o.y,Math.max(20,(o.size||22)*.85),0,Math.PI*2);c.stroke();c.restore();}
  if(selectedEditorPoint>=0&&editorPoints[selectedEditorPoint]){const p=editorPoints[selectedEditorPoint];c.save();c.strokeStyle="#ffe44d";c.lineWidth=4;c.beginPath();c.arc(p[0],p[1],15,0,Math.PI*2);c.stroke();c.restore();}
  document.getElementById("editorPointCount").textContent=editorPoints.length+" points";
  document.getElementById("editorObjectCount").textContent=editorObjects.length+" placed items";
  c.restore();
}
function drawEditorWallSections(c) {
  const width=Number(document.getElementById("editorRoadWidth").value);
  c.save();c.lineCap="round";
  for(const w of editorWallSections){const a=editorPoints[w.segment],b=editorPoints[(w.segment+1)%editorPoints.length];if(!a||!b)continue;
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
    for(const side of (w.side==="both"?[-1,1]:[w.side==="left"?-1:1])){
      const off=width/2+10;c.strokeStyle="#111923";c.lineWidth=13;c.beginPath();c.moveTo(a[0]+nx*side*off,a[1]+ny*side*off);c.lineTo(b[0]+nx*side*off,b[1]+ny*side*off);c.stroke();
      c.strokeStyle="#dce6f0";c.lineWidth=7;c.beginPath();c.moveTo(a[0]+nx*side*off,a[1]+ny*side*off);c.lineTo(b[0]+nx*side*off,b[1]+ny*side*off);c.stroke();
    }
  }c.restore();
}
function setEditorEditVisibility(){
  const object=editorObjects[selectedEditorObject];
  const point=editorPoints[selectedEditorPoint];
  const show=(id,yes)=>{const el=document.getElementById(id);if(el)el.hidden=!yes;};
  const type=object?.type;
  show("editorObjectCommon",!!object&&["cone","barrier","crate","tree","rock","lamp","boostPad","ramp"].includes(type));
  show("editorBoostSettings",type==="boostPad");
  show("editorRampSettings",type==="ramp"||type==="gap");
  show("editorGapSettings",type==="gap");
  show("editorPointSettings",!!point);
  show("editorWallSettings",editorTool==="roadWall");
  show("editorGapPlacementSettings",editorTool==="gap");
}
function selectEditorTool(tool){
  editorTool=tool;editorWallStart=null;
  if(tool!=="select"){selectedEditorObject=-1;selectedEditorPoint=-1;}
  setEditorEditVisibility();
  document.querySelectorAll(".editorItem").forEach(b=>b.classList.toggle("active",b.dataset.tool===tool));
  document.getElementById("editorHelp").textContent=tool==="select"?"Select a placed object or road point to move and edit it.":tool==="road"?"Tap the map to add road control points in order.":tool==="erase"?"Tap an object, wall section or road point to delete it.":"Selected: "+tool+". "+(tool==="roadWall"?"Tap a road section to toggle its guardrails.":tool==="checkpoint"?"Tap the road where this checkpoint should go.":tool==="gap"?"Place the gap across a straight section; a launch ramp will be added before it.":"Tap the map to place this item.");
  drawEditorPreview();
}
function nearestEditorSegment(point){
  let best={index:-1,distance:Infinity};
  for(let i=0;i<editorPoints.length;i++){
    const a=editorPoints[i],b=editorPoints[(i+1)%editorPoints.length];
    const d=pointSegmentDistance(point[0],point[1],a[0],a[1],b[0],b[1]);
    if(d<best.distance)best={index:i,distance:d};
  }
  return best;
}
function toggleEditorWall(point){
  if(editorPoints.length<3){document.getElementById("editorHelp").textContent="Draw at least 3 road points before adding road walls.";return;}
  const hit=nearestEditorSegment(point);
  if(hit.index<0||hit.distance>Number(document.getElementById("editorRoadWidth").value)/2+45){document.getElementById("editorHelp").textContent="Tap closer to a road section to add its walls.";return;}
  const side=document.getElementById("editorWallSide").value;
  const existing=editorWallSections.findIndex(w=>w.segment===hit.index&&w.side===side);
  if(existing>=0)editorWallSections.splice(existing,1);
  else editorWallSections.push({segment:hit.index,side});
  document.getElementById("editorHelp").textContent="Road section "+(hit.index+1)+" wall setting updated.";
}
function editorCanvasPoint(event) {
  const canvas=document.getElementById("editorCanvas");
  const rect=canvas.getBoundingClientRect();
  return [
    Math.max(35,Math.min(965,(event.clientX-rect.left)*1000/rect.width)),
    Math.max(35,Math.min(615,(event.clientY-rect.top)*650/rect.height))
  ];
}
function drawEditorObject(c,o) {
  c.save();c.translate(o.x,o.y);c.rotate(o.angle||0);
  if(o.type==="cone"){
    c.fillStyle="#a94b1c";c.beginPath();c.ellipse(0,8,o.size*.48,o.size*.2,0,0,Math.PI*2);c.fill();
    c.fillStyle="#ff8738";c.beginPath();c.moveTo(0,-o.size*.55);c.lineTo(-o.size*.38,o.size*.35);c.lineTo(o.size*.38,o.size*.35);c.closePath();c.fill();
    c.fillStyle="#fff0d6";c.fillRect(-o.size*.22,0,o.size*.44,4);
  } else if(o.type==="boostPad"){
    c.shadowColor="#00eaff";c.shadowBlur=15;c.strokeStyle="#00eaff";c.lineWidth=9;c.lineCap="round";c.beginPath();c.moveTo(-o.size*.65,0);c.lineTo(o.size*.65,0);c.stroke();c.shadowBlur=0;c.fillStyle="#eaffff";c.font="bold 18px Arial";c.textAlign="center";c.fillText("⚡",0,-o.size*.45);
  } else if(o.type==="barrier"){
    c.fillStyle="#28384a";c.fillRect(-o.size*.55,-o.size*.25,o.size*1.1,o.size*.5);
    c.fillStyle="#f1f3f5";c.fillRect(-o.size*.5,-o.size*.3,o.size,.55*o.size);
    c.save();c.beginPath();c.rect(-o.size*.5,-o.size*.3,o.size,.55*o.size);c.clip();c.strokeStyle="#e84752";c.lineWidth=7;for(let x=-o.size;x<o.size*2;x+=14){c.beginPath();c.moveTo(x,o.size*.3);c.lineTo(x+o.size*.35,-o.size*.3);c.stroke();}c.restore();
    c.fillStyle="#172538";c.fillRect(-o.size*.48,o.size*.2,7,9);c.fillRect(o.size*.3,o.size*.2,7,9);
  } else if(o.type==="crate"){
    c.fillStyle="#68452d";c.fillRect(-o.size/2,-o.size/2,o.size,o.size);
    c.fillStyle="#a8784c";c.fillRect(-o.size*.4,-o.size*.4,o.size*.8,o.size*.8);
    c.strokeStyle="#e0b98b";c.lineWidth=3;c.strokeRect(-o.size*.4,-o.size*.4,o.size*.8,o.size*.8);
    c.beginPath();c.moveTo(-o.size*.35,-o.size*.35);c.lineTo(o.size*.35,o.size*.35);c.moveTo(o.size*.35,-o.size*.35);c.lineTo(-o.size*.35,o.size*.35);c.stroke();
  } else if(o.type==="tree"){
    c.fillStyle="#65452e";c.fillRect(-o.size*.1,0,o.size*.2,o.size*.45);
    c.fillStyle="#0c573b";c.beginPath();c.arc(0,-o.size*.1,o.size*.48,0,Math.PI*2);c.fill();
    c.fillStyle="#218b54";c.beginPath();c.arc(-o.size*.13,-o.size*.2,o.size*.29,0,Math.PI*2);c.fill();
    c.fillStyle="#52b96b";c.beginPath();c.arc(o.size*.14,-o.size*.12,o.size*.2,0,Math.PI*2);c.fill();
  } else if(o.type==="rock"){
    c.fillStyle="#566474";c.beginPath();c.moveTo(-o.size*.5,o.size*.25);c.lineTo(-o.size*.36,-o.size*.22);c.lineTo(-o.size*.08,-o.size*.5);c.lineTo(o.size*.38,-o.size*.28);c.lineTo(o.size*.5,o.size*.28);c.closePath();c.fill();
    c.fillStyle="#aab6c2";c.beginPath();c.moveTo(-o.size*.3,-o.size*.2);c.lineTo(-o.size*.08,-o.size*.5);c.lineTo(o.size*.18,-o.size*.32);c.closePath();c.fill();
  } else if(o.type==="ramp"){
    c.fillStyle="#26384b";c.beginPath();c.moveTo(-o.size*.65,o.size*.35);c.lineTo(o.size*.65,o.size*.35);c.lineTo(o.size*.3,-o.size*.5);c.lineTo(-o.size*.3,-o.size*.5);c.closePath();c.fill();c.strokeStyle="#ffb347";c.lineWidth=4;c.stroke();
  } else if(o.type==="lamp"){
    c.strokeStyle="#35465b";c.lineWidth=5;c.beginPath();c.moveTo(0,o.size*.35);c.lineTo(0,-o.size*.42);c.lineTo(o.size*.3,-o.size*.42);c.stroke();
    c.fillStyle="#fff1a8";c.shadowColor="#ffe44d";c.shadowBlur=12;c.beginPath();c.arc(o.size*.3,-o.size*.42,5,0,Math.PI*2);c.fill();c.shadowBlur=0;
  }
  c.restore();
}
function eraseEditorAt(point) {
  let best={kind:null,index:-1,distance:Infinity};
  editorObjects.forEach((o,i)=>{const d=Math.hypot(point[0]-o.x,point[1]-o.y);if(d<best.distance)best={kind:"object",index:i,distance:d};});
  editorWallSections.forEach((w,i)=>{const a=editorPoints[w.segment],b=editorPoints[(w.segment+1)%editorPoints.length];if(!a||!b)return;const d=pointSegmentDistance(point[0],point[1],{x:a[0],y:a[1]},{x:b[0],y:b[1]});if(d<best.distance)best={kind:"wall",index:i,distance:d};});
  editorPoints.forEach((p,i)=>{const d=Math.hypot(point[0]-p[0],point[1]-p[1]);if(d<best.distance)best={kind:"point",index:i,distance:d};});
  if(best.distance>42){document.getElementById("editorHelp").textContent="Nothing close enough to delete. Tap directly on an item.";return;}
  if(best.kind==="object")editorObjects.splice(best.index,1);
  else if(best.kind==="wall")editorWallSections.splice(best.index,1);
  else {
    editorPoints.splice(best.index,1);
    editorPointElevations.splice(best.index,1);editorPointWidths.splice(best.index,1);
    editorWallSections=editorWallSections.filter(w=>w.segment!==best.index).map(w=>({...w,segment:w.segment>best.index?w.segment-1:w.segment}));
  }
  document.getElementById("editorHelp").textContent="Deleted "+(best.kind==="object"?"item":best.kind==="wall"?"road wall section":"road point")+".";
}
function addEditorPoint(event) {
  const point=editorCanvasPoint(event),tool=editorTool;
  if(tool==="select"){
    let best={kind:null,index:-1,distance:Infinity};
    editorObjects.forEach((o,i)=>{const d=Math.hypot(point[0]-o.x,point[1]-o.y);if(d<best.distance)best={kind:"object",index:i,distance:d};});
    editorPoints.forEach((p,i)=>{const d=Math.hypot(point[0]-p[0],point[1]-p[1]);if(d<best.distance)best={kind:"point",index:i,distance:d};});
    selectedEditorObject=best.distance<55&&best.kind==="object"?best.index:-1;
    selectedEditorPoint=best.distance<55&&best.kind==="point"?best.index:-1;
    if(selectedEditorObject>=0){const o=editorObjects[selectedEditorObject];["editorObjectSize","editorObjectAngle","editorBoostPower","editorRampHeight","editorGapSize"].forEach((id,i)=>document.getElementById(id).value=[o.size||22,Math.round((o.angle||0)*180/Math.PI),o.power||3,o.height||38,o.size>20?Math.round(o.size/55):o.size||6][i]);document.getElementById("editorHelp").textContent="Selected "+o.type+". Drag it to move; edit its available settings below.";}
    else if(selectedEditorPoint>=0){document.getElementById("editorPointElevation").value=editorPointElevations[selectedEditorPoint]||0;document.getElementById("editorPointWidth").value=editorPointWidths[selectedEditorPoint]||116;document.getElementById("editorHelp").textContent="Selected road point "+(selectedEditorPoint+1)+". Drag it to reshape this section; change its height below.";}
    setEditorEditVisibility();
  }else if(tool==="road") {if(editorPoints.length<40){editorPoints.push(point);editorPointElevations.push(0);editorPointWidths.push(Number(document.getElementById("editorRoadWidth").value)||116);}}
  else if(tool==="roadWall") toggleEditorWall(point);
  else if(tool==="erase") eraseEditorAt(point);
  else editorObjects.push({type:tool,x:point[0],y:point[1],size:tool==="gap"?Number(document.getElementById("editorGapPlacementSize").value):tool==="barrier"?38:tool==="tree"?34:tool==="rock"?26:tool==="lamp"?24:tool==="boostPad"?42:22,angle:0,power:3,height:38});
  drawEditorPreview();
}
function undoEditorPoint(){
  if(editorTool==="road"){editorPoints.pop();editorPointElevations.pop();editorPointWidths.pop();}
  else if(editorTool==="roadWall")editorWallSections.pop();
  else editorObjects.pop();
  drawEditorPreview();
}
function clearEditorPoints(){editorPoints=[];editorPointElevations=[];editorPointWidths=[];editorObjects=[];editorWallSections=[];editorWallStart=null;drawEditorPreview();}
function loadEditorExample(){
  editorPoints=[[500,75],[700,95],[860,220],[865,410],[700,550],[430,570],[180,470],[110,270],[260,110]];editorPointElevations=editorPoints.map(()=>0);editorPointWidths=editorPoints.map(()=>Number(document.getElementById("editorRoadWidth").value)||116);
  editorObjects=[];editorWallSections=[];editorWallStart=null;drawEditorPreview();
}
function makeCustomTrackDefinition() {
  const name=document.getElementById("editorName").value.trim().slice(0,24)||"My Custom Track";
  const kind=document.getElementById("editorTheme").value;
  return {name,kind,roadWidth:Number(document.getElementById("editorRoadWidth").value),elevation:Number(document.getElementById("editorElevation").value),pointElevations:editorPointElevations.map(v=>Number(v)||0),pointRoadWidths:editorPointWidths.map(v=>Number(v)||Number(document.getElementById("editorRoadWidth").value)),...editorThemes[kind],points:editorPoints.map(p=>[Math.round(p[0]),Math.round(p[1])]),editorObjects:editorObjects.map(o=>({...o})),editorWallSections:editorWallSections.map(w=>({...w})),isCustom:true};
}
function installRemoteTrack(index,definition) {
  if(!Number.isInteger(index)||index<9||!definition||!Array.isArray(definition.points)||definition.points.length<6)return;
  trackDefinitions[index]=definition;
  populateTrackOptions();
}
function saveCustomMap() {
  if(editorPoints.length<6) {
    document.getElementById("editorHelp").textContent="Add at least 6 points before saving your map.";
    return false;
  }
  const definition=makeCustomTrackDefinition();
  if(editorSavedIndex>=9)trackDefinitions[editorSavedIndex]=definition;
  else {editorSavedIndex=trackDefinitions.length;trackDefinitions.push(definition);}
  try {localStorage.setItem("neonRacersCustomTrack",JSON.stringify(definition));}
  catch(error) {document.getElementById("editorHelp").textContent="Map updated for this session, but browser storage is unavailable.";}
  populateTrackOptions();
  document.getElementById("trackSelect").value=String(editorSavedIndex);
  document.getElementById("nextTrackSelect").value=String(editorSavedIndex);
  document.getElementById("mapInfo").textContent="Custom map saved! Choose Solo Race to test it.";
  document.getElementById("editorHelp").textContent="Saved! Your custom map is now in the track list.";
  return true;
}
function testCustomMap() {
  if(!saveCustomMap())return;
  const index=editorSavedIndex;
  document.getElementById("mapEditor").style.display="none";
  document.getElementById("trackSelect").value=String(index);
  setTrack(index);
  soloGame();
}
let editorDragging=false;
const editorCanvas=document.getElementById("editorCanvas");
editorCanvas.addEventListener("pointerdown",event=>{addEditorPoint(event);editorDragging=editorTool==="select"&&(selectedEditorObject>=0||selectedEditorPoint>=0);if(editorDragging)editorCanvas.setPointerCapture(event.pointerId);});
editorCanvas.addEventListener("pointermove",event=>{if(!editorDragging)return;const p=editorCanvasPoint(event);if(selectedEditorObject>=0&&editorObjects[selectedEditorObject]){editorObjects[selectedEditorObject].x=p[0];editorObjects[selectedEditorObject].y=p[1];}else if(selectedEditorPoint>=0&&editorPoints[selectedEditorPoint])editorPoints[selectedEditorPoint]=p;drawEditorPreview();});
editorCanvas.addEventListener("pointerup",()=>editorDragging=false);
editorCanvas.addEventListener("pointercancel",()=>editorDragging=false);
document.querySelectorAll(".editorItem").forEach(b=>b.addEventListener("click",()=>selectEditorTool(b.dataset.tool)));
selectEditorTool("road");
document.getElementById("editorTheme").addEventListener("change",drawEditorPreview);
document.getElementById("editorRoadWidth").addEventListener("input",drawEditorPreview);
document.getElementById("editorElevation").addEventListener("input",drawEditorPreview);
document.getElementById("editorGapPlacementSize").addEventListener("input",()=>{document.getElementById("editorGapPlacementSizeValue").textContent=document.getElementById("editorGapPlacementSize").value;});
function updateSelectedEditorObject(field){const o=editorObjects[selectedEditorObject];if(!o)return;if(field==="size")o.size=Number(document.getElementById("editorObjectSize").value);if(field==="angle")o.angle=Number(document.getElementById("editorObjectAngle").value)*Math.PI/180;if(field==="power")o.power=Number(document.getElementById("editorBoostPower").value);if(field==="height")o.height=Number(document.getElementById("editorRampHeight").value);if(field==="gap")o.size=Number(document.getElementById("editorGapSize").value);drawEditorPreview();}
[["editorObjectSize","size"],["editorObjectAngle","angle"],["editorBoostPower","power"],["editorRampHeight","height"],["editorGapSize","gap"]].forEach(([id,field])=>document.getElementById(id).addEventListener("input",()=>updateSelectedEditorObject(field)));
document.getElementById("editorPointElevation").addEventListener("input",()=>{if(selectedEditorPoint>=0){editorPointElevations[selectedEditorPoint]=Number(document.getElementById("editorPointElevation").value);drawEditorPreview();}});
document.getElementById("editorPointWidth").addEventListener("input",()=>{if(selectedEditorPoint>=0){editorPointWidths[selectedEditorPoint]=Number(document.getElementById("editorPointWidth").value);drawEditorPreview();}});
setEditorEditVisibility();

function populateTrackOptions() {
  const select=document.getElementById("trackSelect");
  const chosen=select.value;
  select.innerHTML="";
  trackDefinitions.forEach((track,index)=>{
    const option=document.createElement("option");
    option.value=String(index);
    option.textContent=track.name+(track.isCustom?" ★":"");
    select.appendChild(option);
  });
  if([...select.options].some(o=>o.value===chosen))select.value=chosen;
  populateNextTrackSelect();
  renderTrackGallery();
}

function renderTrackGallery() {
  const gallery=document.getElementById("trackGallery");
  if(!gallery)return;
  gallery.innerHTML="";
  trackDefinitions.forEach((track,index)=>{
    const card=document.createElement("button");
    card.type="button";
    card.className="trackCard";
    card.dataset.track=String(index);
    card.style.setProperty("--track-accent",track.accent||"#00eaff");
    const canvas=document.createElement("canvas");
    canvas.className="trackPreview";
    canvas.width=320;canvas.height=150;
    canvas.setAttribute("aria-hidden","true");
    const ctx=canvas.getContext("2d");
    ctx.fillStyle=track.grass||"#123b35";ctx.fillRect(0,0,320,150);
    const points=track.points||[];
    if(points.length>1){
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
      const scale=Math.min(270/Math.max(1,maxX-minX),112/Math.max(1,maxY-minY));
      const ox=(320-(maxX-minX)*scale)/2-minX*scale;
      const oy=(150-(maxY-minY)*scale)/2-minY*scale;
      ctx.beginPath();
      points.forEach((p,i)=>{const x=ox+p[0]*scale,y=oy+p[1]*scale;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
      if(!track.isCustom)ctx.closePath();
      ctx.lineCap="round";ctx.lineJoin="round";
      ctx.strokeStyle=track.border||"#cbd5e1";ctx.lineWidth=17;ctx.stroke();
      ctx.strokeStyle=track.road||"#343b49";ctx.lineWidth=12;ctx.stroke();
      ctx.setLineDash([5,7]);ctx.strokeStyle="rgba(255,255,255,.55)";ctx.lineWidth=1.5;ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle=track.accent||"#00eaff";ctx.beginPath();ctx.arc(ox+points[0][0]*scale,oy+points[0][1]*scale,4,0,Math.PI*2);ctx.fill();
    }
    const details=mapDescriptions[index]||(track.isCustom?"Your own custom-built circuit.":"A unique arcade racing circuit.");
    const tags=[];
    if(track.secretTunnel)tags.push("TUNNELS");
    if(track.multiRoute)tags.push("ALT ROUTES");
    if(track.gapFractions?.length)tags.push("JUMPS");
    if(track.magnetic)tags.push("MAGNETIC");
    if(track.movingHazards)tags.push("MOVING HAZARDS");
    if(track.lowGravity)tags.push("LOW GRAVITY");
    if(track.isCustom)tags.push("CUSTOM");
    if(!tags.length)tags.push(track.kind==="city"?"CITY CIRCUIT":track.kind==="snow"?"MOUNTAIN":track.kind==="desert"?"DESERT":"ARCADE CIRCUIT");
    const info=document.createElement("span");info.className="trackCardInfo";
    const title=document.createElement("strong");title.textContent=track.name+(track.isCustom?" ★":"");
    const description=document.createElement("span");description.className="trackDescription";description.textContent=details;
    const tagRow=document.createElement("span");tagRow.className="trackTags";
    tags.slice(0,3).forEach(tag=>{const pill=document.createElement("span");pill.textContent=tag;tagRow.appendChild(pill);});
    info.append(title,description,tagRow);
    card.append(canvas,info);
    card.addEventListener("click",()=>{
      document.getElementById("trackSelect").value=String(index);
      document.getElementById("mapInfo").textContent=details;
      updateTrackGallerySelection();
    });
    gallery.appendChild(card);
  });
  const selected=Number(document.getElementById("trackSelect").value)||0;
  document.getElementById("mapInfo").textContent=mapDescriptions[selected]||(trackDefinitions[selected]?.isCustom?"Your own custom-built circuit.":"Select a map and start racing!");
  updateTrackGallerySelection();
}

function updateTrackGallerySelection(){
  const selected=document.getElementById("trackSelect").value;
  document.querySelectorAll(".trackCard").forEach(card=>{
    const active=card.dataset.track===selected;
    card.classList.toggle("selected",active);
    card.setAttribute("aria-pressed",String(active));
  });
}

function populateNextTrackSelect() {
  const select=document.getElementById("nextTrackSelect");
  select.innerHTML="";
  trackDefinitions.forEach((track,index)=>{
    const option=document.createElement("option");
    option.value=String(index);
    option.textContent=track.name;
    select.appendChild(option);
  });
}
populateTrackOptions();

document.getElementById("trackSelect").addEventListener("change",e=>{
  const index=Number(e.target.value);
  document.getElementById("mapInfo").textContent=mapDescriptions[index]||(trackDefinitions[index]?.isCustom?"Your own custom-built circuit.":"Select a map and start racing.");
  updateTrackGallerySelection();
});

