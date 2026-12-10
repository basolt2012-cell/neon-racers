
"use strict";

/* ======================================================
   1. SETTINGS
====================================================== */

const canvas=document.getElementById("game");
const ctx=canvas.getContext("2d");

const WIDTH=canvas.width;
const HEIGHT=canvas.height;

// The maps are larger than the visible screen; the camera follows the player.
const WORLD_SCALE=1.55;
const WORLD_WIDTH=Math.round(WIDTH*WORLD_SCALE*1.65);
const WORLD_HEIGHT=Math.round(HEIGHT*WORLD_SCALE*1.65);
let cameraX=0;
let cameraY=0;
let cameraReady=false;

const TOTAL_LAPS=3;
const CAR_WIDTH=14;
const CAR_LENGTH=28;

/* CAR SPEED */

const NORMAL_TOP_SPEED=7.2;
const NORMAL_ACCELERATION=0.052;

/* RESPONSIVE STEERING */

const NORMAL_TURN_SPEED=0.032;
const DRIFT_TURN_SPEED=0.028;

/* DRIFT */

const DRIFT_ANGLE=0.58;
const DRIFT_GRIP=0.04;

/* NORMAL GRIP */

const NORMAL_GRIP=0.34;

/* NITRO */

const NITRO_TARGET_SPEED=8.4;
const NITRO_MAX_PUSH=0.045;
const NITRO_RESPONSE=0.025;

const CHECKPOINT_FRACTIONS=[
  0.14,0.28,0.42,0.56,0.70,0.84
];

const COLORS=[
  "#00eaff",
  "#ff3864",
  "#ffe44d",
  "#b56bff",
  "#5cff87",
  "#ff922b"
];

let keys={};
let cars={};
let smoke=[];
let skidMarks=[];
let particles=[];

let myId="player";

let peer=null;
let myConnection=null;
let connections={};

let hostMode=false;
let soloMode=false;

let selectedTrack=0;
let activeTrack=null;

let paused=false;
let gameRunning=false;
let raceStarted=false;
let countdownActive=false;
let countdownUntil=0;

let lastBroadcast=0;
let lastInputSend=0;
let remoteTargets={};
let lastRemoteFrameTime=performance.now();
let cpuDifficulty="easy";

let currentRoomCode="";
let currentRoomVisibility="private";
let directoryPeer=null;
let roomRefreshTimer=null;
let roomDiscoveryRun=0;

/* ======================================================
   2. TRACK DEFINITIONS
====================================================== */

const trackDefinitions=[

{
  name:"Neon Bay",
  kind:"forest",
  roadWidth:116,
  grass:"#123b35",
  road:"#343b49",
  border:"#b9dce8",
  accent:"#00eaff",
  points:[
    [450,75],[565,82],[680,112],[785,170],
    [850,260],[870,350],[815,435],[745,490],
    [645,530],[540,570],[430,555],[340,510],
    [245,535],[145,490],[90,400],[100,305],
    [150,220],[215,150],[320,105],[405,80]
  ]
},

{
  name:"Desert Run",
  kind:"desert",
  roadWidth:112,
  grass:"#96734a",
  road:"#514b47",
  border:"#f6d69a",
  accent:"#ffc46b",
  points:[
    [470,65],[590,85],[715,125],[825,195],
    [885,285],[840,370],[890,475],[790,555],
    [680,565],[585,525],[490,580],[390,530],
    [290,565],[180,520],[95,445],[110,345],
    [75,250],[155,170],[255,115],[365,75]
  ]
},

{
  name:"Metro Circuit",
  kind:"city",
  roadWidth:114,
  grass:"#263142",
  road:"#3d4654",
  border:"#d1d8e0",
  accent:"#ff4f8b",
  points:[
    [205,80],[380,75],[560,85],[735,100],
    [855,165],[880,260],[815,330],[885,415],
    [830,525],[710,575],[590,535],[500,475],
    [405,565],[270,560],[145,515],[90,425],
    [145,345],[85,255],[130,155],[175,100]
  ]
},

{
  name:"Alpine Loop",
  kind:"snow",
  roadWidth:116,
  grass:"#8da7a9",
  road:"#53616b",
  border:"#eafaff",
  accent:"#b6f5ff",
  points:[
    [455,65],[565,85],[665,145],[735,225],
    [690,315],[790,385],[775,485],[700,565],
    [590,540],[515,480],[435,575],[320,550],
    [230,575],[125,510],[85,415],[145,325],
    [100,230],[170,150],[285,95],[375,70]
  ]
},

{
  name:"Harbor Rush",
  kind:"harbor",
  roadWidth:114,
  grass:"#24506b",
  road:"#344651",
  border:"#d6e5ec",
  accent:"#5df2ff",
  points:[
    [455,65],[585,80],[715,120],[825,195],
    [890,285],[835,375],[885,480],[790,555],
    [675,550],[585,505],[495,575],[390,535],
    [285,570],[170,520],[90,440],[120,345],
    [85,245],[175,165],[285,110],[380,75]
  ]
}
,
{
  name:"Solar Speedway",
  kind:"desert",
  roadWidth:112,
  grass:"#7b563d",
  road:"#443e43",
  border:"#ffd27a",
  accent:"#ff9a3d",
  points:[[455,70],[580,82],[700,130],[820,205],[865,300],[805,385],[875,480],[785,555],[665,565],[565,515],[475,575],[365,535],[260,565],[155,505],[95,410],[120,315],[80,225],[170,145],[290,95],[390,75]]
},
{
  name:"Twilight Woods",
  kind:"jungle",
  roadWidth:116,
  grass:"#102f2d",
  road:"#35454a",
  border:"#a4d6a8",
  accent:"#9cff83",
  points:[[470,70],[600,95],[710,150],[790,245],[860,330],[805,420],[730,500],[625,555],[510,525],[425,575],[315,540],[205,570],[110,490],[95,385],[145,290],[105,200],[205,125],[315,80],[400,65],[455,70]]
},
{
  name:"Volcano Run",
  kind:"volcano",
  roadWidth:112,
  grass:"#39272b",
  road:"#454047",
  border:"#ff9b59",
  accent:"#ff623d",
  points:[[460,65],[565,90],[675,135],[785,205],[865,295],[825,385],[875,485],[770,560],[655,535],[555,580],[455,530],[355,575],[245,545],[145,500],[85,405],[130,315],[85,220],[175,145],[285,95],[380,70]]
},
{
  name:"Skyport Express",
  kind:"industrial",
  roadWidth:116,
  grass:"#343c50",
  road:"#414956",
  border:"#c4d2e8",
  accent:"#bc8cff",
  points:[[190,75],[350,75],[520,85],[700,110],[835,175],[875,275],[810,365],[875,455],[800,555],[660,570],[555,515],[465,575],[340,550],[205,570],[100,480],[90,370],[145,290],[85,200],[120,120],[190,75]]
}
,
{
name:"Sky Spire",kind:"industrial",roadWidth:112,grass:"#182b42",road:"#414b60",border:"#d7eaff",accent:"#00eaff",magnetic:true,boostRings:true,gapFractions:[0.57],
points:[[450,65],[570,85],[700,145],[820,215],[865,320],[790,400],[850,500],[735,565],[620,525],[535,450],[430,505],[320,570],[195,520],[100,435],[125,330],[220,275],[300,180],[390,130]]
},
{
name:"Lava Falls",kind:"volcano",roadWidth:112,grass:"#482326",road:"#46404a",border:"#ff9a54",accent:"#ff5b35",movingHazards:true,breakableBridge:true,gapFractions:[0.39],
points:[[450,70],[580,75],[710,125],[820,205],[875,310],[800,390],[870,500],[745,565],[625,520],[545,430],[430,470],[310,560],[180,510],[95,410],[145,310],[90,220],[205,145],[330,90]]
},
{
name:"Neon District",kind:"city",roadWidth:114,grass:"#171b3c",road:"#3d4658",border:"#7beaff",accent:"#ff43d1",multiRoute:true,teleporters:true,patrolEnemy:true,rampFractions:[0.68],
points:[[170,100],[330,75],[490,115],[650,75],[810,145],[875,265],[800,350],[875,465],[755,560],[610,520],[500,440],[385,540],[230,570],[100,480],[90,350],[185,280],[105,200]]
},
{
name:"Temple Ruins",kind:"jungle",roadWidth:116,grass:"#34472e",road:"#4b5050",border:"#e5c27b",accent:"#ffc94f",multiRoute:true,secretTunnel:true,
points:[[455,75],[585,90],[720,145],[835,235],[870,350],[785,430],[855,520],[720,565],[590,520],[485,455],[360,535],[220,560],[100,470],[95,350],[165,255],[90,170],[230,105],[350,75]]
},
{
name:"Crystal Caverns",kind:"snow",roadWidth:110,grass:"#172b45",road:"#3c4659",border:"#9cecff",accent:"#b76cff",lowGravity:true,secretTunnel:true,
points:[[450,70],[580,95],[710,155],[835,220],[865,340],[780,420],[850,530],[715,570],[600,505],[505,430],[390,490],[265,565],[135,500],[90,380],[155,280],[100,170],[235,110],[350,75]]
},
{
name:"Jungle Run",kind:"jungle",roadWidth:116,grass:"#174b35",road:"#3d4d4a",border:"#c5e0a0",accent:"#69ffd0",movingHazards:true,boostRings:true,patrolEnemy:true,gapFractions:[0.43],
points:[[445,70],[580,85],[710,145],[830,235],[860,350],[780,430],[855,530],[720,565],[600,510],[490,440],[370,520],[230,565],[105,470],[95,350],[160,260],[90,165],[225,105],[340,75]]
},
{
name:"Zero Gravity",kind:"industrial",roadWidth:116,grass:"#101d3c",road:"#424c63",border:"#b5caff",accent:"#a68bff",lowGravity:false,magnetic:false,multiRoute:true,boostRings:true,
points:[[450,65],[600,95],[745,165],[850,270],[820,390],[700,445],[840,535],[690,570],[550,500],[435,430],[320,510],[175,560],[85,455],[130,330],[235,270],[145,170],[290,105]]
}
];

// Restore the locally saved custom track, if this browser has one.
try {
  const saved=localStorage.getItem("neonRacersCustomTrack");
  if(saved) {
    const custom=JSON.parse(saved);
    if(custom&&Array.isArray(custom.points)&&custom.points.length>=6) trackDefinitions.push(custom);
  }
} catch(error) {}

/* ======================================================
   3. GEOMETRY
====================================================== */

function pointSegmentDistance(px,py,ax,ay,bx,by) {
  const dx=bx-ax;
  const dy=by-ay;
  const len2=dx*dx+dy*dy;

  if(len2===0) {
    return Math.hypot(px-ax,py-ay);
  }

  let t=((px-ax)*dx+(py-ay)*dy)/len2;
  t=Math.max(0,Math.min(1,t));

  const x=ax+t*dx;
  const y=ay+t*dy;

  return Math.hypot(px-x,py-y);
}

function distanceToSamples(x,y,samples) {
  let best=Infinity;

  for(let i=0;i<samples.length;i++) {
    const a=samples[i];
    const b=samples[(i+1)%samples.length];

    const d=pointSegmentDistance(
      x,y,a.x,a.y,b.x,b.y
    );

    if(d<best) best=d;
  }

  return best;
}

function normalizeAngle(a) {
  while(a>Math.PI) a-=Math.PI*2;
  while(a<-Math.PI) a+=Math.PI*2;
  return a;
}

/* ======================================================
   4. TRACK GENERATION
====================================================== */

function catmullRom(p0,p1,p2,p3,t) {
  // Centripetal Catmull-Rom spaces control points by distance. Unlike the
  // uniform spline, it avoids loops and sharp cusps when points are unevenly spaced.
  const knot=(a,b)=>Math.max(0.001,Math.sqrt(Math.hypot(b.x-a.x,b.y-a.y)));
  const t0=0;
  const t1=t0+knot(p0,p1);
  const t2=t1+knot(p1,p2);
  const t3=t2+knot(p2,p3);
  const u=t1+(t2-t1)*t;
  const mix=(a,b,ta,tb)=>({
    x:((tb-u)*a.x+(u-ta)*b.x)/(tb-ta),
    y:((tb-u)*a.y+(u-ta)*b.y)/(tb-ta)
  });
  const a1=mix(p0,p1,t0,t1);
  const a2=mix(p1,p2,t1,t2);
  const a3=mix(p2,p3,t2,t3);
  const b1={
    x:((t2-u)*a1.x+(u-t0)*a2.x)/(t2-t0),
    y:((t2-u)*a1.y+(u-t0)*a2.y)/(t2-t0)
  };
  const b2={
    x:((t3-u)*a2.x+(u-t1)*a3.x)/(t3-t1),
    y:((t3-u)*a2.y+(u-t1)*a3.y)/(t3-t1)
  };
  return {
    x:((t2-u)*b1.x+(u-t1)*b2.x)/(t2-t1),
    y:((t2-u)*b1.y+(u-t1)*b2.y)/(t2-t1)
  };
}

function createGate(samples,index,label) {
  const count=samples.length;
  const p=samples[index];

  const before=samples[
    (index-2+count)%count
  ];

  const after=samples[
    (index+2)%count
  ];

  let tx=after.x-before.x;
  let ty=after.y-before.y;

  const length=Math.hypot(tx,ty)||1;

  tx/=length;
  ty/=length;

  return {
    x:p.x,
    y:p.y,
    tx,
    ty,
    nx:-ty,
    ny:tx,
    index,
    label
  };
}

function createTrackDecorations(track) {
  const result=[];

  for(let x=35;x<WORLD_WIDTH-25;x+=112) {
    for(let y=35;y<WORLD_HEIGHT-25;y+=112) {
      const seed=Math.abs(
        Math.sin(
          x*12.9898+
          y*78.233+
          track.index*19
        )
      );

      if(seed<0.44) continue;

      const d=distanceToSamples(
        x,y,track.samples
      );

      if(d<track.roadWidth/2+48) continue;

      result.push({
        x:x+seed*17,
        y:y+seed*13,
        size:0.75+seed*0.8
      });
    }
  }

  return result;
}

function createCornerRailings(samples,roadWidth,tunnels=[]) {
  const count=samples.length;
  const offset=(roadWidth/2+12)*WORLD_SCALE;
  const gapSamples=24;
  const ignoreNearby=12;
  const overlapDistance=6.5;

  const closestPoint=(p,a,b)=>{
    const dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy||1;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/len2));
    return {x:a.x+t*dx,y:a.y+t*dy};
  };
  const intersect=(a,b,c,d)=>{
    const rx=b.x-a.x,ry=b.y-a.y,sx=d.x-c.x,sy=d.y-c.y;
    const denominator=rx*sy-ry*sx;
    if(Math.abs(denominator)<1e-8)return null;
    const qx=c.x-a.x,qy=c.y-a.y;
    const t=(qx*sy-qy*sx)/denominator;
    const u=(qx*ry-qy*rx)/denominator;
    return t>=0&&t<=1&&u>=0&&u<=1
      ?{x:a.x+t*rx,y:a.y+t*ry}
      :null;
  };
  const nearestPair=(a,b,c,d)=>{
    let best={distance:Infinity,onA:null,onB:null};
    const consider=(onA,onB)=>{
      const distance=Math.hypot(onA.x-onB.x,onA.y-onB.y);
      if(distance<best.distance)best={distance,onA,onB};
    };
    for(const p of [a,b])consider(p,closestPoint(p,c,d));
    for(const p of [c,d])consider(closestPoint(p,a,b),p);
    return best;
  };

  const rails=[];
  for(const side of [1,-1]) {
    const segments=[];
    for(let i=gapSamples;i<count-gapSamples;i++) {
      const a=samples[i],b=samples[(i+1)%count];
      const dx=b.x-a.x,dy=b.y-a.y;
      const length=Math.hypot(dx,dy);
      if(length<0.01)continue;
      const nx=-dy/length*side,ny=dx/length*side;
      const tunnelOpening=tunnels.some(t=>
        (side===t.tunnelSide&&i>=t.entryRailStartIndex&&i<=t.entryRailEndIndex)||
        (i>=t.exitRailStartIndex&&i<=t.exitRailEndIndex)
      );
      if(tunnelOpening)continue;
      segments.push({
        index:i,side,
        a:{x:a.x+nx*offset,y:a.y+ny*offset},
        b:{x:b.x+nx*offset,y:b.y+ny*offset}
      });
    }

    // Loop erasure: when a later railing section crosses an earlier one,
    // remove the loop between them and reconnect at the crossing point.
    let changed=true,passes=0;
    while(changed&&passes++<count) {
      changed=false;
      outer:for(let i=0;i<segments.length;i++) {
        for(let j=i+1;j<segments.length;j++) {
          if(Math.abs(segments[j].index-segments[i].index)<=ignoreNearby)continue;
          const hit=intersect(segments[i].a,segments[i].b,segments[j].a,segments[j].b);
          const near=hit?null:nearestPair(segments[i].a,segments[i].b,segments[j].a,segments[j].b);
          if(!hit&&near.distance>=overlapDistance)continue;

          const point=hit||{
            x:(near.onA.x+near.onB.x)/2,
            y:(near.onA.y+near.onB.y)/2
          };
          const resume={
            index:segments[j].index,side,a:point,b:segments[j].b
          };
          segments[i].b=point;
          segments[i].index=segments[j].index;
          const resumeLength=Math.hypot(resume.b.x-point.x,resume.b.y-point.y);
          segments.splice(i+1,j-i,...(resumeLength>0.5?[resume]:[]));
          changed=true;
          break outer;
        }
      }
    }
    rails.push({side,segments});
  }
  return rails;
}
function createUndergroundLevel(surfaceSamples,roadWidth,kind) {
  const count=surfaceSamples.length;
  const entryIndex=Math.floor(count*0.31);
  const exitIndex=Math.floor(count*0.92);
  const surfaceEntry=createGate(surfaceSamples,entryIndex,"CAVE ENTRY");
  const surfaceExit=createGate(surfaceSamples,exitIndex,"CAVE EXIT");
  const tangentAt=index=>{
    const before=surfaceSamples[Math.max(0,index-4)];
    const after=surfaceSamples[Math.min(count-1,index+4)];
    const dx=after.x-before.x,dy=after.y-before.y,len=Math.hypot(dx,dy)||1;
    return {tx:dx/len,ty:dy/len,nx:-dy/len,ny:dx/len};
  };

  // A true Y fork: the entrance begins on the racing line, keeps moving
  // forward, then peels smoothly to one side. Its mouth points along the
  // direction of travel instead of curling back toward the surface road.
  const startIndex=Math.max(0,entryIndex-9);
  const endIndex=Math.min(count-1,entryIndex+17);
  let branch=null;
  for(const side of [-1]) {
    const startFrame=tangentAt(startIndex),endFrame=tangentAt(endIndex);
    const start=surfaceSamples[startIndex],end=surfaceSamples[endIndex];
    // Begin at the outer edge of the surface road, not its centre.
    // This makes the fork join the main road like a real Y rather than
    // drawing a second road directly over the racing line.
    const p0={
      x:start.x+startFrame.nx*side*roadWidth*0.48,
      y:start.y+startFrame.ny*side*roadWidth*0.48
    };
    const p3={
      x:end.x+endFrame.nx*side*roadWidth*2.35,
      y:end.y+endFrame.ny*side*roadWidth*2.35
    };
    const chord=Math.hypot(p3.x-p0.x,p3.y-p0.y);
    const c1={
      x:p0.x+startFrame.tx*chord*0.39+startFrame.nx*side*chord*0.025,
      y:p0.y+startFrame.ty*chord*0.39+startFrame.ny*side*chord*0.025
    };
    // Subtracting the outward normal here makes the final tangent point
    // forward and away from the main road, not back toward it.
    const c2={
      x:p3.x-endFrame.tx*chord*0.34-endFrame.nx*side*chord*0.11,
      y:p3.y-endFrame.ty*chord*0.34-endFrame.ny*side*chord*0.11
    };
    const points=[];
    for(let j=0;j<=48;j++) {
      const t=j/48,u=1-t;
      points.push({
        x:u*u*u*p0.x+3*u*u*t*c1.x+3*u*t*t*c2.x+t*t*t*p3.x,
        y:u*u*u*p0.y+3*u*u*t*c1.y+3*u*t*t*c2.y+t*t*t*p3.y
      });
    }
    const margin=points.reduce((best,p)=>Math.min(best,p.x,p.y,WORLD_WIDTH-p.x,WORLD_HEIGHT-p.y),Infinity);
    if(!branch||margin>branch.margin)branch={side,points,margin};
  }

  const entrancePath=branch.points;
  const entranceTangent=(()=>{
    const a=entrancePath[entrancePath.length-3],b=entrancePath[entrancePath.length-1];
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
    return {x:dx/len,y:dy/len};
  })();
  // Place the road arrow before the fork, facing the direction racers approach.
  const approachIndex=Math.max(0,startIndex-7);
  const approachPosition={...surfaceSamples[approachIndex]};
  const approachFrame=tangentAt(approachIndex);
  const approachTangent={x:approachFrame.tx,y:approachFrame.ty};

  // Long independent cave course with four checkpoint alternatives (CP3-CP6).
  const layout=kind==="snow"
    ?[[115,500],[185,385],[315,310],[455,355],[565,475],[690,535],[820,470],[875,350],[805,235],[675,190],[545,235],[440,330],[315,285],[200,355],[150,455],[235,550],[385,590],[535,535],[690,430],[830,380],[925,445]]
    :[[125,520],[195,405],[320,340],[455,395],[555,520],[680,560],[810,500],[875,380],[815,260],[700,205],[565,225],[450,305],[325,260],[210,325],[160,430],[245,540],[390,590],[535,545],[675,445],[820,390],[930,435]];
  const points=layout.map(p=>({x:p[0]*WORLD_SCALE*1.08,y:p[1]*WORLD_SCALE*1.08}));
  const samples=[],steps=18;
  for(let i=0;i<points.length-1;i++) {
    const p0=points[Math.max(0,i-1)],p1=points[i],p2=points[i+1],p3=points[Math.min(points.length-1,i+2)];
    for(let j=0;j<steps;j++)samples.push(catmullRom(p0,p1,p2,p3,j/steps));
  }
  samples.push({...points[points.length-1]});

  // Build a gradual exit ramp that physically meets the surface road.
  const exitPosition={...surfaceSamples[Math.min(count-1,exitIndex+3)]};
  const caveEnd=samples[samples.length-1];
  const caveBefore=samples[Math.max(0,samples.length-5)];
  const caveLen=Math.hypot(caveEnd.x-caveBefore.x,caveEnd.y-caveBefore.y)||1;
  const caveTangent={x:(caveEnd.x-caveBefore.x)/caveLen,y:(caveEnd.y-caveBefore.y)/caveLen};
  const surfaceFrame=tangentAt(Math.min(count-1,exitIndex+3));
  const connectorDistance=Math.hypot(exitPosition.x-caveEnd.x,exitPosition.y-caveEnd.y);
  const control1={x:caveEnd.x+caveTangent.x*connectorDistance*.34,y:caveEnd.y+caveTangent.y*connectorDistance*.34};
  const control2={x:exitPosition.x-surfaceFrame.tx*connectorDistance*.34,y:exitPosition.y-surfaceFrame.ty*connectorDistance*.34};
  const exitConnectorStart=samples.length-1;
  for(let j=1;j<=36;j++) {
    const t=j/36,u=1-t;
    samples.push({
      x:u*u*u*caveEnd.x+3*u*u*t*control1.x+3*u*t*t*control2.x+t*t*t*exitPosition.x,
      y:u*u*u*caveEnd.y+3*u*u*t*control1.y+3*u*t*t*control2.y+t*t*t*exitPosition.y
    });
  }

  const tunnelWidth=Math.max(88,roadWidth*0.98);
  const railOffset=tunnelWidth/2+13;
  const rails=[-1,1].map(side=>({
    side,
    points:samples.map((p,i)=>{
      const before=samples[Math.max(0,i-1)],after=samples[Math.min(samples.length-1,i+1)];
      const dx=after.x-before.x,dy=after.y-before.y,len=Math.hypot(dx,dy)||1;
      return {x:p.x-dy/len*side*railOffset,y:p.y+dx/len*side*railOffset,index:i};
    })
  }));

  const rocks=[];
  for(let x=45;x<WORLD_WIDTH-35;x+=96)for(let y=45;y<WORLD_HEIGHT-35;y+=90) {
    const seed=Math.abs(Math.sin(x*17.17+y*31.73+(kind==="snow"?91:27)));
    if(seed<0.58||distanceToOpenPath(x,y,samples)<tunnelWidth/2+52)continue;
    rocks.push({x,y,size:12+seed*22,seed});
  }

  // The cave has three true over/under crossings. Each crossing stores
  // the sample ranges for its lower and upper tunnel decks.
  // Hide only the portion of the opposite deck that physically overlaps
  // the current crossing. Use world distance rather than a fixed sample count:
  // sample spacing changes with the generated cave geometry.
  const crossingHalfLength=tunnelWidth*0.72;
  const sampleRangeByDistance=(index,halfLength)=>{
    let start=index,end=index,distance=0;
    while(start>0&&distance<halfLength){
      distance+=Math.hypot(samples[start].x-samples[start-1].x,samples[start].y-samples[start-1].y);
      start--;
    }
    distance=0;
    while(end<samples.length-1&&distance<halfLength){
      distance+=Math.hypot(samples[end+1].x-samples[end].x,samples[end+1].y-samples[end].y);
      end++;
    }
    return [start,end];
  };
  const crossings=[
    {lower:11,upper:247,x:151.5,y:430.0},
    {lower:76,upper:312,x:594.0,y:496.4},
    {lower:119,upper:347,x:867.5,y:394.9}
  ].map(crossing=>({
    ...crossing,
    lowerRange:sampleRangeByDistance(crossing.lower,crossingHalfLength),
    upperRange:sampleRangeByDistance(crossing.upper,crossingHalfLength)
  }));

  const checkpointGates=[0.17,0.39,0.62,0.84].map((fraction,i)=>({
    ...createGate(samples,Math.floor(samples.length*fraction),"CP"+(i+3)+" • UNDERGROUND"),
    checkpointIndex:i+2,
    width:tunnelWidth
  }));

  return {
    name:kind==="snow"?"Crystal Underway":"Ancient Underpass",
    kind,samples,width:tunnelWidth,rails,rocks,
    entryIndex,exitIndex,surfaceEntry,surfaceExit,
    entrancePath,entranceWidth:roadWidth*0.92,
    tunnelSide:branch.side,
    entryRailStartIndex:startIndex-2,
    entryRailEndIndex:endIndex+2,
    exitRailStartIndex:exitIndex-4,
    exitRailEndIndex:exitIndex+4,
    exitPosition,exitConnectorStart,
    checkpointGates,crossings,
    entranceTangent,
    approachPosition,approachTangent
  };
}

function distanceToOpenPath(x,y,points) {
  let best=Infinity;
  for(let i=0;i<points.length-1;i++) best=Math.min(best,pointSegmentDistance(x,y,points[i].x,points[i].y,points[i+1].x,points[i+1].y));
  return best;
}

function activeTrackRouteOffset(width){return width*1.05;}

function generateTrack(def,index) {
  const mapExpansion=def.isCustom?1:1.08;
  const points=def.points.map(p=>({
    x:p[0]*mapExpansion*WORLD_SCALE,
    y:p[1]*mapExpansion*WORLD_SCALE
  }));

  const samples=[];
  const steps=16;

  for(let i=0;i<points.length;i++) {
    const p0=points[
      (i-1+points.length)%points.length
    ];

    const p1=points[i];

    const p2=points[
      (i+1)%points.length
    ];

    const p3=points[
      (i+2)%points.length
    ];

    for(let j=0;j<steps;j++) {
      samples.push(
        catmullRom(p0,p1,p2,p3,j/steps)
      );
    }
  }

  const customCheckpointObjects=def.isCustom?(def.editorObjects||[]).filter(o=>o.type==="checkpoint"):[];
  const manualCheckpointIndices=customCheckpointObjects.map(o=>{
    const x=o.x*WORLD_SCALE,y=o.y*WORLD_SCALE;
    let best=0,bestDistance=Infinity;
    for(let i=0;i<samples.length;i++){const d=(samples[i].x-x)**2+(samples[i].y-y)**2;if(d<bestDistance){bestDistance=d;best=i;}}
    return best;
  });
  // Custom tracks get exactly the checkpoint gates the creator placed.
  // Built-in tracks keep their authored checkpoint layout.
  const checkpointIndices=def.isCustom?manualCheckpointIndices.slice():CHECKPOINT_FRACTIONS.map(f=>Math.floor(samples.length*f));
  checkpointIndices.sort((a,b)=>a-b);
  const checkpointGates=checkpointIndices.map((index,i)=>createGate(samples,index,"CP"+(i+1)));

  const finishGate=createGate(
    samples,
    0,
    "FINISH"
  );

  const boostPads=def.isCustom
    ?(def.editorObjects||[]).filter(o=>o.type==="boostPad").map(o=>{
      const x=o.x*WORLD_SCALE,y=o.y*WORLD_SCALE;
      let best=0,bestDistance=Infinity;
      for(let i=0;i<samples.length;i++){const d=Math.hypot(samples[i].x-x,samples[i].y-y);if(d<bestDistance){bestDistance=d;best=i;}}
      return {...createGate(samples,best,"BOOST"),power:Math.max(1,Math.min(10,Number(o.power)||3))};
    })
    :[0.22,0.50,0.76].map(fraction=>createGate(samples,Math.floor(samples.length*fraction),"BOOST"));

  const ramps=(def.rampFractions||[]).map((fraction,i)=>({
    ...createGate(samples,Math.floor(samples.length*fraction),"RAMP"),
    id:i,active:true,height:38
  }));
  if(def.isCustom)for(const object of (def.editorObjects||[]).filter(o=>o.type==="ramp")){
    const x=object.x*WORLD_SCALE,y=object.y*WORLD_SCALE;let best=0,bestDistance=Infinity;
    for(let i=0;i<samples.length;i++){const d=(samples[i].x-x)**2+(samples[i].y-y)**2;if(d<bestDistance){bestDistance=d;best=i;}}
    ramps.push({...createGate(samples,best,"RAMP"),id:"editor-ramp-"+ramps.length,active:true,height:Math.max(12,Math.min(120,Number(object.height)||38))});
  }
  // Keep gaps short enough for the standard jump arc to clear comfortably.
  const gaps=(def.gapFractions||[]).map((fraction,i)=>{
    const center=Math.floor(samples.length*fraction),half=3;
    const startIndex=Math.max(0,center-half),endIndex=Math.min(samples.length-1,center+half),rampIndex=Math.max(0,startIndex-3);
    ramps.push({...createGate(samples,rampIndex,"JUMP"),id:"gap-"+i,active:true});
    return {id:i,startIndex,endIndex,rampIndex,centerIndex:center};
  });
  for(const object of (def.editorObjects||[]).filter(o=>o.type==="gap")){
    const x=object.x*WORLD_SCALE,y=object.y*WORLD_SCALE;
    let center=0,bestDistance=Infinity;
    for(let i=0;i<samples.length;i++){const d=(samples[i].x-x)**2+(samples[i].y-y)**2;if(d<bestDistance){bestDistance=d;center=i;}}
    const storedSize=Number(object.size)||6;
    const half=Math.max(2,Math.min(12,Math.round(storedSize>20?storedSize/55:storedSize)));
    const startIndex=Math.max(0,center-half),endIndex=Math.min(samples.length-1,center+half),rampIndex=Math.max(0,startIndex-4);
    ramps.push({...createGate(samples,rampIndex,"JUMP"),id:"editor-gap-"+gaps.length,active:true,height:Math.max(12,Math.min(120,Number(object.height)||38))});
    gaps.push({id:"editor-gap-"+gaps.length,startIndex,endIndex,rampIndex,centerIndex:center});
  }

  const enemies=def.patrolEnemy?(()=>{
    const gate=createGate(samples,Math.floor(samples.length*0.57),"DRONE");
    return [{
      x:gate.x,y:gate.y,homeX:gate.x,homeY:gate.y,
      nx:gate.nx,ny:gate.ny,range:def.roadWidth*0.34,
      phase:0.8,type:"patrolDrone"
    }];
  })():[];

  const coins=[
    0.08,0.36,0.63,0.90
  ].map((fraction,i)=>{
    const p=samples[
      Math.floor(samples.length*fraction)
    ];

    return {
      x:p.x,
      y:p.y,
      active:true,
      timer:0,
      id:i
    };
  });

  const obstacleFractions=def.isCustom?[]:[0.075,0.205,0.355,0.495,0.645,0.785,0.915];
  const obstacles=obstacleFractions.map((fraction,i)=>{
    const sampleIndex=Math.floor(samples.length*fraction);
    const p=samples[sampleIndex];
    const before=samples[(sampleIndex-2+samples.length)%samples.length];
    const after=samples[(sampleIndex+2)%samples.length];
    let tx=after.x-before.x, ty=after.y-before.y;
    const length=Math.hypot(tx,ty)||1;
    tx/=length; ty/=length;
    const nx=-ty, ny=tx;
    const side=i%2===0?1:-1;
    const offset=def.roadWidth/2+28+(i%2)*7;
    const obstacleX=p.x+nx*side*offset;
    const obstacleY=p.y+ny*side*offset;

    // Skip objects that would sit outside the visible canvas.
    if(obstacleX<18||obstacleX>WORLD_WIDTH-18||obstacleY<18||obstacleY>WORLD_HEIGHT-18) {
      return null;
    }

    return {
      x:obstacleX,
      y:obstacleY,
      angle:Math.atan2(tx,-ty),
      type:["cone","barrier","crate"][i%3],
      radius:i%3===1?15:12
    };
  }).filter(Boolean);

  const underground=def.secretTunnel?createUndergroundLevel(samples,def.roadWidth,def.kind):null;
  const shortcuts=[];
  const railings=def.isCustom?[]:createCornerRailings(samples,def.roadWidth,underground?[underground]:[]);
  const placedWalls=(def.editorWallSections||[]).flatMap(w=>{
    const first=w.segment*16,sides=w.side==="both"?[-1,1]:[w.side==="left"?-1:1];
    return sides.map(side=>({points:Array.from({length:17},(_,j)=>{
      const sampleIndex=(first+j)%samples.length,p=samples[sampleIndex];
      const before=samples[(sampleIndex-1+samples.length)%samples.length],after=samples[(sampleIndex+1)%samples.length];
      const dx=after.x-before.x,dy=after.y-before.y,len=Math.hypot(dx,dy)||1;
      return {x:p.x-dy/len*side*(def.roadWidth/2+10)*WORLD_SCALE,y:p.y+dx/len*side*(def.roadWidth/2+10)*WORLD_SCALE};
    })}));
  });

  // Optional side routes branch away from the main circuit and rejoin it.
  const splitRoutes=(def.multiRoute&&!def.secretTunnel)?[0,1,2].map((routeIndex)=>{
    const start=Math.floor(samples.length*([0.13,0.43,0.72][routeIndex]));
    const end=Math.floor(samples.length*([0.25,0.55,0.84][routeIndex]));
    const points=[];
    for(let j=0;j<=18;j++){
      const index=(start+Math.floor((end-start)*j/18)+samples.length)%samples.length;
      const p=samples[index],before=samples[(index-2+samples.length)%samples.length],after=samples[(index+2)%samples.length];
      let tx=after.x-before.x,ty=after.y-before.y,len=Math.hypot(tx,ty)||1;tx/=len;ty/=len;
      const side=routeIndex===1?-1:1;
      const offset=Math.sin(j/18*Math.PI)*activeTrackRouteOffset(def.roadWidth)*(def.secretTunnel?1.35:0.9);
      points.push({x:p.x-ty*offset*side,y:p.y+tx*offset*side});
    }
    return {points,width:Math.max(58,def.roadWidth*.62),name:def.secretTunnel?"Secret tunnel":"Alternate route",active:true,split:true,tunnel:!!def.secretTunnel};
  }):[];
  shortcuts.push(...splitRoutes);

  const elevationProfile=samples.map((_,i)=>{
    if(!def.isCustom||!Array.isArray(def.pointElevations)||!def.pointElevations.length)return Number(def.elevation)||0;
    const segment=Math.floor(i/steps),t=(i%steps)/steps,next=(segment+1)%def.pointElevations.length;
    const a=Number(def.pointElevations[segment])||0,b=Number(def.pointElevations[next])||0;return a+(b-a)*t;
  });
  const roadWidthProfile=samples.map((_,i)=>{
    if(!def.isCustom||!Array.isArray(def.pointRoadWidths)||!def.pointRoadWidths.length)return Number(def.roadWidth)||116;
    const segment=Math.floor(i/steps),t=(i%steps)/steps,next=(segment+1)%def.pointRoadWidths.length;
    const a=Number(def.pointRoadWidths[segment])||Number(def.roadWidth)||116,b=Number(def.pointRoadWidths[next])||Number(def.roadWidth)||116;return a+(b-a)*t;
  });
  const track={
    ...def,
    index,
    samples,
    elevation:Number(def.elevation)||0,
    elevationProfile,
    roadWidthProfile,
    checkpointGates,
    finishGate,
    boostPads,
    ramps,
    gaps,
    enemies,
    underground,
    coins,
    obstacles:obstacles.map((o,i)=>({...o,moving:!!def.movingHazards&&i%3===0,homeX:o.x,homeY:o.y,movePhase:i*1.7,moveRange:40+i%2*22})),
    railings,
    shortcuts,
    dynamicRouteTimer:0,
    dynamicRouteIndex:0,
    hazardTick:0,
    bridgePhase:0,
    decorations:[],
    placedWalls:[...placedWalls.flatMap(w=>w.points.slice(1).map((p,i)=>({a:w.points[i],b:p}))),...(def.editorObjects||[]).filter(o=>o.type==="wall").map(o=>({a:{x:o.x1*WORLD_SCALE,y:o.y1*WORLD_SCALE},b:{x:o.x2*WORLD_SCALE,y:o.y2*WORLD_SCALE}}))],
    placedDecorations:(def.editorObjects||[]).filter(o=>["tree","rock","lamp"].includes(o.type)).map(o=>({...o,x:o.x*WORLD_SCALE,y:o.y*WORLD_SCALE,size:o.size*WORLD_SCALE})),
    obstacles:[...obstacles,...(def.editorObjects||[]).filter(o=>["cone","barrier","crate"].includes(o.type)).map(o=>({x:o.x*WORLD_SCALE,y:o.y*WORLD_SCALE,angle:o.angle||0,type:o.type,radius:(o.size||22)*WORLD_SCALE*0.48}))]
  };

  track.decorations=createTrackDecorations(track);

  return track;
}

function setTrack(index) {
  selectedTrack=index;
  cameraReady=false;
  activeTrack=generateTrack(trackDefinitions[index],index);
  const trackSelect=document.getElementById("trackSelect");
  if(trackSelect) trackSelect.value=String(index);
  const nextSelect=document.getElementById("nextTrackSelect");
  if(nextSelect) nextSelect.value=String(index);
}

/* ======================================================
   5. MAP DECORATIONS
====================================================== */

function drawDecorations() {
  const kind=activeTrack.kind;

  for(const item of activeTrack.decorations) {
    ctx.save();

    ctx.translate(item.x,item.y);
    ctx.scale(item.size,item.size);

    if(kind==="volcano") {
      ctx.fillStyle="#241c24";
      ctx.beginPath();
      ctx.moveTo(-17,10); ctx.lineTo(-8,-18); ctx.lineTo(1,-6);
      ctx.lineTo(10,-22); ctx.lineTo(19,10); ctx.fill();
      ctx.fillStyle="#ff623d"; ctx.fillRect(-3,-8,7,5);
    }
    else if(kind==="industrial") {
      ctx.fillStyle="#222a3c"; ctx.fillRect(-17,-15,34,30);
      ctx.fillStyle=activeTrack.accent;
      ctx.fillRect(-12,-10,5,4); ctx.fillRect(2,-10,8,4);
      ctx.fillRect(-12,3,23,3);
    }
    else if(kind==="jungle") {
      ctx.fillStyle="#503d2c"; ctx.fillRect(-3,0,6,16);
      ctx.fillStyle="#0d684d"; ctx.beginPath();
      ctx.arc(0,-5,15,0,Math.PI*2); ctx.fill();
      ctx.fillStyle="#16865b"; ctx.beginPath();
      ctx.arc(-7,-10,8,0,Math.PI*2); ctx.fill();
    }
    else if(kind==="desert") {
      ctx.fillStyle="#416b3b";
      ctx.fillRect(-5,-19,10,38);
      ctx.fillRect(-13,-7,9,6);
      ctx.fillRect(-13,-17,6,12);
      ctx.fillRect(5,-1,9,6);
      ctx.fillRect(9,-12,5,17);
    }

    else if(kind==="city") {
      ctx.fillStyle="#182234";
      ctx.fillRect(-14,-18,28,36);

      ctx.fillStyle=activeTrack.accent;

      for(let i=0;i<3;i++) {
        ctx.fillRect(-9+i*7,-12,3,3);
        ctx.fillRect(-9+i*7,-3,3,3);
        ctx.fillRect(-9+i*7,6,3,3);
      }
    }

    else if(kind==="snow") {
      ctx.fillStyle="#315b53";
      ctx.beginPath();
      ctx.moveTo(0,-22);
      ctx.lineTo(-15,8);
      ctx.lineTo(15,8);
      ctx.fill();

      ctx.fillStyle="#654f3b";
      ctx.fillRect(-3,7,6,9);
    }

    else if(kind==="harbor") {
      ctx.fillStyle="#9f774b";
      ctx.fillRect(-13,-11,26,22);

      ctx.strokeStyle="#dfbd80";
      ctx.lineWidth=2;
      ctx.strokeRect(-13,-11,26,22);
    }

    else {
      ctx.fillStyle="#624c35";
      ctx.fillRect(-3,2,6,13);

      ctx.fillStyle="#185c40";
      ctx.beginPath();
      ctx.arc(0,-4,13,0,Math.PI*2);
      ctx.fill();

      ctx.fillStyle="#267a4c";
      ctx.beginPath();
      ctx.arc(-5,-9,7,0,Math.PI*2);
      ctx.fill();
    }

    ctx.restore();
  }
}

/* ======================================================
   6. CAR CREATION
====================================================== */

function makeCar(id,slot,color,isBot=false) {
  const samples=activeTrack.samples;
  const count=samples.length;

  // Every racer starts at the exact same start-line point.
  const index=3;
  const p=samples[index];

  const before=samples[
    (index-2+count)%count
  ];

  const after=samples[
    (index+2)%count
  ];

  let tx=after.x-before.x;
  let ty=after.y-before.y;

  const length=Math.hypot(tx,ty)||1;

  tx/=length;
  ty/=length;

  const nx=-ty;
  const ny=tx;

  // Racers may overlap at the start; car-to-car collisions are disabled.
  const lane=0;

  const x=p.x+nx*lane;
  const y=p.y+ny*lane;

  const angle=Math.atan2(tx,-ty);

  return {
    id,
    x,
    y,
    a:angle,
    v:0,
    dx:tx,
    dy:ty,

    color,
    isBot,

    score:0,
    coins:0,

    laps:0,
    nextCheckpoint:0,
    lastCheckpointIndex:3,

    lastProgressIndex:0,
    botProgressIndex:index,
    botStuckFrames:0,

    lapStartTime:performance.now(),
    raceStartTime:performance.now(),

    lastLapTime:0,
    bestLapTime:0,
    totalTime:0,

    finished:false,
    finishedAt:0,

    nitroTimer:0,
    nitroCooldown:0,
    nitroWasDown:false,
    padBoostTimer:0,

    boostPadCooldown:0,
    boostPadCooldowns:[],
    grassPenaltyTimer:0,
    obstacleCooldown:0,
    airTimer:0,
    airHeight:0,
    rampCooldown:0,
    enemyCooldown:0,
    layer:"surface",
    tunnelProgress:0,
    onRoad:true,
    input:{},
    resetWasDown:false
  };
}

function createInitialCar() {
  cars={};

  cars[myId]=makeCar(
    myId,0,COLORS[0],false
  );
}

function addSoloBots() {
  for(let i=0;i<3;i++) {
    const id="bot"+(i+1);

    cars[id]=makeCar(
      id,i+1,COLORS[i+1],true
    );
  }
}

