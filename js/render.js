/* ======================================================
   22. CHECKPOINT VISUALS
====================================================== */

function drawOneGate(gate,color,label,alpha=1) {
  const half=activeTrack.roadWidth/2-5;

  ctx.save();

  ctx.globalAlpha=alpha;

  ctx.strokeStyle=color;
  ctx.lineWidth=6;
  ctx.shadowColor=color;
  ctx.shadowBlur=12;
  ctx.lineCap="round";

  ctx.beginPath();

  ctx.moveTo(
    gate.x-gate.nx*half,
    gate.y-gate.ny*half
  );

  ctx.lineTo(
    gate.x+gate.nx*half,
    gate.y+gate.ny*half
  );

  ctx.stroke();

  ctx.shadowBlur=0;

  ctx.fillStyle="white";
  ctx.font="bold 11px Arial";
  ctx.textAlign="center";

  ctx.fillText(
    label,
    gate.x+gate.nx*(half-12),
    gate.y+gate.ny*(half-12)-8
  );

  ctx.restore();
}

function drawCornerRailings() {
  const rails=activeTrack.railings||[];
  if(!rails.length)return;
  ctx.save();
  ctx.lineCap="round";
  ctx.lineJoin="round";
  for(const rail of rails) {
    const drawConnectedPath=()=>{
      ctx.beginPath();
      let previous=null;
      for(const segment of rail.segments||[]) {
        if(previous&&Math.hypot(previous.x-segment.a.x,previous.y-segment.a.y)<2.5) {
          ctx.lineTo(segment.b.x,segment.b.y);
        } else {
          ctx.moveTo(segment.a.x,segment.a.y);
          ctx.lineTo(segment.b.x,segment.b.y);
        }
        previous=segment.b;
      }
    };
    drawConnectedPath();ctx.strokeStyle="#121a27";ctx.lineWidth=14;ctx.stroke();
    drawConnectedPath();ctx.strokeStyle="#52677b";ctx.lineWidth=9;ctx.stroke();
    drawConnectedPath();ctx.strokeStyle="#d9e3ed";ctx.lineWidth=5;ctx.stroke();
    drawConnectedPath();ctx.strokeStyle=activeTrack.accent;ctx.lineWidth=1.6;ctx.globalAlpha=0.82;ctx.stroke();ctx.globalAlpha=1;
  }
  ctx.restore();
}

function drawUndergroundTrack(tunnel,player) {
  ctx.save();
  const crystal=tunnel.kind==="snow";
  // When the racer is underground, the surface world is not rendered at all.
  ctx.fillStyle=crystal?"#101a2b":"#172018";
  ctx.fillRect(0,0,WORLD_WIDTH,WORLD_HEIGHT);
  for(const rock of tunnel.rocks||[]) {
    ctx.fillStyle=crystal?"#283b52":"#303a2e";
    ctx.beginPath();ctx.arc(rock.x,rock.y,rock.size,0,Math.PI*2);ctx.fill();
  }
  // Use the car's continuous route progress, not a global nearest-point
  // search: the latter can select the opposite deck at the exact crossing.
  const currentIndex=player?Math.max(0,Math.min(tunnel.samples.length-1,Math.floor(player.tunnelProgress||0))):-1;
  const hidden=[];
  for(const crossing of tunnel.crossings||[]) {
    const onLower=currentIndex>=crossing.lowerRange[0]&&currentIndex<=crossing.lowerRange[1];
    const onUpper=currentIndex>=crossing.upperRange[0]&&currentIndex<=crossing.upperRange[1];
    if(onLower)hidden.push(crossing.upperRange);
    else if(onUpper)hidden.push(crossing.lowerRange);
  }
  const visible=(index)=>{
    for(let i=0;i<hidden.length;i++)if(index>=hidden[i][0]&&index<=hidden[i][1])return false;
    return true;
  };
  // Reuse original sample objects instead of allocating hundreds of clones
  // on every animation frame.
  const strokeRoute=(drawSegment)=>{
    let run=[],first=-1,last=-1;
    const flush=()=>{if(last-first>0)drawSegment(first,last);first=-1;last=-1;};
    for(let i=0;i<tunnel.samples.length;i++){
      if(!visible(i)){flush();continue;}
      if(first<0)first=i;
      last=i;
    }
    flush();
  };
  const path=(points)=>{ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);};
  ctx.lineCap="round";ctx.lineJoin="round";
  // Render only the cave level. When the racer is at an over/under
  // crossing, omit the other deck so it cannot appear through this level.
  const pathRange=(first,last)=>{
    ctx.beginPath();ctx.moveTo(tunnel.samples[first].x,tunnel.samples[first].y);
    for(let i=first+1;i<=last;i++)ctx.lineTo(tunnel.samples[i].x,tunnel.samples[i].y);
  };
  strokeRoute((first,last)=>{pathRange(first,last);ctx.strokeStyle="#060b14";ctx.lineWidth=tunnel.width+30;ctx.stroke();});
  strokeRoute((first,last)=>{pathRange(first,last);ctx.strokeStyle=crystal?"#496b9d":"#53604c";ctx.lineWidth=tunnel.width+16;ctx.stroke();});
  strokeRoute((first,last)=>{pathRange(first,last);ctx.strokeStyle=crystal?"#283b59":"#303b34";ctx.lineWidth=tunnel.width;ctx.stroke();});
  strokeRoute((first,last)=>{pathRange(first,last);ctx.strokeStyle=crystal?"#83cfff":"#b9bd7a";ctx.lineWidth=2;ctx.setLineDash([12,17]);ctx.stroke();ctx.setLineDash([]);});

  // Alternate checkpoint for the surface CP3. Either gate advances the
  // same race checkpoint index, so racers never need to collect both.
  for(const gate of tunnel.checkpointGates||[]) {
    const half=tunnel.width*0.48;
    ctx.save();ctx.shadowColor=activeTrack.accent;ctx.shadowBlur=18;
    ctx.strokeStyle="#ffffff";ctx.lineWidth=10;
    ctx.beginPath();
    ctx.moveTo(gate.x-gate.nx*half,gate.y-gate.ny*half);
    ctx.lineTo(gate.x+gate.nx*half,gate.y+gate.ny*half);
    ctx.stroke();
    ctx.shadowBlur=0;ctx.strokeStyle=activeTrack.accent;ctx.lineWidth=4;
    ctx.beginPath();
    ctx.moveTo(gate.x-gate.nx*half,gate.y-gate.ny*half);
    ctx.lineTo(gate.x+gate.nx*half,gate.y+gate.ny*half);
    ctx.stroke();
    ctx.fillStyle="#ffffff";ctx.font="bold 14px Arial";ctx.textAlign="center";
    ctx.fillText(gate.label||"ALT CHECKPOINT",gate.x-gate.nx*12,gate.y-gate.ny*12-18);
    ctx.restore();
  }

  for(const rail of tunnel.rails||[]) {
    const strokeRail=()=>strokeRoute((first,last)=>{
      ctx.beginPath();ctx.moveTo(rail.points[first].x,rail.points[first].y);
      for(let i=first+1;i<=last;i++)ctx.lineTo(rail.points[i].x,rail.points[i].y);
    });
    strokeRail();ctx.strokeStyle="#080d16";ctx.lineWidth=15;ctx.stroke();
    strokeRail();ctx.strokeStyle=crystal?"#9deaff":"#9fae99";ctx.lineWidth=7;ctx.stroke();
    strokeRail();ctx.strokeStyle=crystal?"#e1fbff":"#e0e6d3";ctx.lineWidth=2.5;ctx.stroke();
  }
  const exit=tunnel.samples[tunnel.samples.length-1];
  ctx.save();ctx.translate(exit.x,exit.y);
  ctx.strokeStyle=activeTrack.accent;ctx.shadowColor=activeTrack.accent;ctx.shadowBlur=22;ctx.lineWidth=8;
  ctx.beginPath();ctx.ellipse(0,0,25,48,0,0,Math.PI*2);ctx.stroke();
  ctx.shadowBlur=0;ctx.fillStyle="#f2fbff";ctx.font="bold 14px Arial";ctx.textAlign="center";ctx.fillText("SURFACE EXIT",0,-62);
  ctx.restore();ctx.restore();
}
function drawTunnelEntranceMarker() {
  const tunnel=activeTrack.underground;
  if(!tunnel)return;
  const drawPath=()=>{
    ctx.beginPath();
    ctx.moveTo(tunnel.entrancePath[0].x,tunnel.entrancePath[0].y);
    for(let i=1;i<tunnel.entrancePath.length;i++)ctx.lineTo(tunnel.entrancePath[i].x,tunnel.entrancePath[i].y);
  };
  ctx.save();
  ctx.lineCap="round";ctx.lineJoin="round";
  drawPath();ctx.strokeStyle="#101722";ctx.lineWidth=tunnel.entranceWidth+18;ctx.stroke();
  drawPath();ctx.strokeStyle=activeTrack.border;ctx.lineWidth=tunnel.entranceWidth+8;ctx.stroke();
  drawPath();ctx.strokeStyle=activeTrack.road;ctx.lineWidth=tunnel.entranceWidth;ctx.stroke();
  drawPath();ctx.strokeStyle=activeTrack.accent;ctx.globalAlpha=0.45;ctx.lineWidth=2;ctx.setLineDash([12,12]);ctx.stroke();ctx.setLineDash([]);
  // A large road-painted arrow marks the direction racers arrive from.
  // It sits on the main lane just before the Y split, pointing into the fork.
  const approach=tunnel.approachPosition;
  const direction=tunnel.approachTangent;
  if(approach&&direction) {
    const arrowLength=Math.max(32,activeTrack.roadWidth*0.48);
    ctx.save();ctx.translate(approach.x,approach.y);
    ctx.rotate(Math.atan2(direction.y,direction.x));
    ctx.lineCap="round";ctx.lineJoin="round";ctx.globalAlpha=0.8;
    ctx.strokeStyle="#141a20";ctx.lineWidth=11;
    ctx.beginPath();ctx.moveTo(-arrowLength*.48,0);ctx.lineTo(arrowLength*.38,0);
    ctx.moveTo(arrowLength*.08,-arrowLength*.24);ctx.lineTo(arrowLength*.40,0);ctx.lineTo(arrowLength*.08,arrowLength*.24);ctx.stroke();
    ctx.strokeStyle="#ffd56a";ctx.lineWidth=5;
    ctx.beginPath();ctx.moveTo(-arrowLength*.48,0);ctx.lineTo(arrowLength*.38,0);
    ctx.moveTo(arrowLength*.08,-arrowLength*.24);ctx.lineTo(arrowLength*.40,0);ctx.lineTo(arrowLength*.08,arrowLength*.24);ctx.stroke();
    ctx.restore();
  }

  // Small forward chevrons make the cave branch read clearly as a route.
  ctx.globalAlpha=0.9;ctx.strokeStyle="#ffffff";ctx.lineWidth=3;ctx.lineCap="round";
  for(const fraction of [0.38,0.62,0.82]) {
    const index=Math.floor((tunnel.entrancePath.length-1)*fraction);
    const p=tunnel.entrancePath[index],before=tunnel.entrancePath[Math.max(0,index-2)],after=tunnel.entrancePath[Math.min(tunnel.entrancePath.length-1,index+2)];
    const angle=Math.atan2(after.y-before.y,after.x-before.x);
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);
    ctx.beginPath();ctx.moveTo(-8,-7);ctx.lineTo(0,0);ctx.lineTo(-8,7);ctx.stroke();ctx.restore();
  }

  const mouth=tunnel.entrancePath[tunnel.entrancePath.length-1];
  const before=tunnel.entrancePath[tunnel.entrancePath.length-4];
  const angle=Math.atan2(mouth.y-before.y,mouth.x-before.x);
  const w=tunnel.entranceWidth;
  ctx.translate(mouth.x,mouth.y);ctx.rotate(angle);

  // A rocky cliff face with a deep, irregular arch opening. The road appears
  // to continue into the darkness rather than ending at a labelled ring.
  ctx.shadowColor="#000000";ctx.shadowBlur=24;ctx.fillStyle="#080d12";
  ctx.beginPath();
  ctx.moveTo(-w*.54,-w*.70);
  ctx.lineTo(-w*.25,-w*.88);
  ctx.lineTo(w*.14,-w*.84);
  ctx.lineTo(w*.48,-w*.62);
  ctx.lineTo(w*.57,-w*.28);
  ctx.lineTo(w*.55,w*.32);
  ctx.lineTo(w*.28,w*.78);
  ctx.lineTo(-w*.12,w*.86);
  ctx.lineTo(-w*.47,w*.63);
  ctx.lineTo(-w*.58,w*.20);
  ctx.closePath();
  ctx.fill();

  ctx.shadowColor=activeTrack.accent;ctx.shadowBlur=20;
  ctx.strokeStyle=activeTrack.border;ctx.lineWidth=5;ctx.lineJoin="round";
  ctx.beginPath();
  ctx.moveTo(-w*.48,-w*.52);
  ctx.lineTo(-w*.28,-w*.72);
  ctx.lineTo(w*.08,-w*.75);
  ctx.lineTo(w*.37,-w*.55);
  ctx.lineTo(w*.46,-w*.22);
  ctx.lineTo(w*.43,w*.34);
  ctx.lineTo(w*.18,w*.62);
  ctx.lineTo(-w*.18,w*.64);
  ctx.lineTo(-w*.43,w*.36);
  ctx.lineTo(-w*.48,-w*.08);
  ctx.closePath();
  ctx.stroke();

  ctx.shadowBlur=0;
  const inner=ctx.createRadialGradient(-w*.16,0,3,w*.03,0,w*.64);
  inner.addColorStop(0,"#020407");
  inner.addColorStop(.68,"#050911");
  inner.addColorStop(1,"#172131");
  ctx.fillStyle=inner;
  ctx.beginPath();
  ctx.moveTo(-w*.30,-w*.43);
  ctx.quadraticCurveTo(-w*.13,-w*.57,w*.12,-w*.44);
  ctx.quadraticCurveTo(w*.34,-w*.31,w*.34,0);
  ctx.quadraticCurveTo(w*.32,w*.34,w*.10,w*.45);
  ctx.quadraticCurveTo(-w*.14,w*.54,-w*.30,w*.38);
  ctx.quadraticCurveTo(-w*.42,w*.12,-w*.30,-w*.43);
  ctx.fill();

  // Hanging rock teeth and small crystals make the entrance read as a cave.
  ctx.fillStyle="#0a111b";
  for(let i=0;i<5;i++) {
    const x=-w*.27+i*w*.13;
    const height=w*(0.10+(i%2)*0.07);
    ctx.beginPath();ctx.moveTo(x,-w*.43);ctx.lineTo(x+w*.045,-w*.43+height);ctx.lineTo(x+w*.09,-w*.43);ctx.closePath();ctx.fill();
  }
  ctx.fillStyle=activeTrack.accent;ctx.shadowColor=activeTrack.accent;ctx.shadowBlur=12;
  for(const side of [-1,1]) {
    ctx.beginPath();ctx.moveTo(side*w*.39,-w*.04);ctx.lineTo(side*w*.49,-w*.15);ctx.lineTo(side*w*.45,w*.07);ctx.closePath();ctx.fill();
  }
  ctx.shadowBlur=0;
  ctx.restore();

  const exit=tunnel.exitPosition;
  const pulse=1+Math.sin(performance.now()/260)*0.08;
  ctx.save();ctx.translate(exit.x,exit.y);
  ctx.strokeStyle=activeTrack.accent;ctx.shadowColor=activeTrack.accent;ctx.shadowBlur=17;ctx.lineWidth=4;
  ctx.beginPath();ctx.ellipse(0,0,17*pulse,27*pulse,0,0,Math.PI*2);ctx.stroke();
  ctx.shadowBlur=0;ctx.fillStyle="#ffffff";ctx.font="bold 10px Arial";ctx.textAlign="center";ctx.fillText("EXIT",0,-36);
  ctx.restore();
}
function drawSecretShortcuts() {
  for(const shortcut of activeTrack.shortcuts||[]) {
    if(shortcut.active===false||shortcut.points.length<2) continue;
    const path=()=>{
      ctx.beginPath();
      ctx.moveTo(shortcut.points[0].x,shortcut.points[0].y);
      for(let i=1;i<shortcut.points.length;i++) ctx.lineTo(shortcut.points[i].x,shortcut.points[i].y);
    };
    ctx.save();ctx.lineCap="round";ctx.lineJoin="round";
    if(shortcut.tunnel) {
      path();ctx.strokeStyle="#070d18";ctx.lineWidth=shortcut.width+16;ctx.stroke();
      path();ctx.strokeStyle="#17243a";ctx.lineWidth=shortcut.width+5;ctx.stroke();
      path();ctx.strokeStyle="#080f1d";ctx.lineWidth=shortcut.width-7;ctx.stroke();
      path();ctx.strokeStyle=activeTrack.accent;ctx.globalAlpha=0.42;ctx.lineWidth=2;ctx.setLineDash([8,13]);ctx.stroke();ctx.setLineDash([]);
      for(const p of [shortcut.points[0],shortcut.points[shortcut.points.length-1]]) {
        ctx.globalAlpha=1;ctx.fillStyle="#080d18";ctx.strokeStyle=activeTrack.accent;ctx.lineWidth=4;
        ctx.beginPath();ctx.arc(p.x,p.y,shortcut.width*.34,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.strokeStyle="#d8e7f5";ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,shortcut.width*.25,Math.PI,Math.PI*2);ctx.stroke();
      }
    } else {
      path();ctx.strokeStyle="#172330";ctx.lineWidth=shortcut.width+10;ctx.stroke();
      path();ctx.strokeStyle=activeTrack.border;ctx.lineWidth=shortcut.width+3;ctx.stroke();
      path();ctx.strokeStyle="#465563";ctx.lineWidth=shortcut.width;ctx.stroke();
      path();ctx.strokeStyle=activeTrack.accent;ctx.globalAlpha=0.35;ctx.lineWidth=2;ctx.setLineDash([10,12]);ctx.stroke();ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

function drawPlacedWalls() {
  ctx.save();ctx.lineCap="round";
  for(const wall of activeTrack.placedWalls||[]) {
    ctx.strokeStyle="#101722";ctx.lineWidth=19;ctx.beginPath();ctx.moveTo(wall.a.x,wall.a.y);ctx.lineTo(wall.b.x,wall.b.y);ctx.stroke();
    ctx.strokeStyle="#66798b";ctx.lineWidth=13;ctx.beginPath();ctx.moveTo(wall.a.x,wall.a.y);ctx.lineTo(wall.b.x,wall.b.y);ctx.stroke();
    ctx.strokeStyle="#e7eef5";ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(wall.a.x,wall.a.y);ctx.lineTo(wall.b.x,wall.b.y);ctx.stroke();
    ctx.strokeStyle=activeTrack.accent;ctx.lineWidth=2;ctx.setLineDash([12,9]);ctx.beginPath();ctx.moveTo(wall.a.x,wall.a.y);ctx.lineTo(wall.b.x,wall.b.y);ctx.stroke();ctx.setLineDash([]);
  }
  ctx.restore();
}
function drawPlacedDecorations() {
  for(const item of activeTrack.placedDecorations||[]) {
    ctx.save();ctx.translate(item.x,item.y);
    if(item.type==="tree"){ctx.fillStyle="#68482f";ctx.fillRect(-4,0,8,item.size*.45);ctx.fillStyle="#16865b";ctx.beginPath();ctx.arc(0,-item.size*.12,item.size*.42,0,Math.PI*2);ctx.fill();}
    else if(item.type==="rock"){ctx.fillStyle="#7d8794";ctx.beginPath();ctx.moveTo(-item.size/2,item.size*.25);ctx.lineTo(-item.size*.3,-item.size*.3);ctx.lineTo(item.size*.18,-item.size/2);ctx.lineTo(item.size/2,item.size*.18);ctx.closePath();ctx.fill();}
    else {ctx.strokeStyle="#ffe44d";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-item.size);ctx.stroke();ctx.fillStyle="#fff3a1";ctx.beginPath();ctx.arc(0,-item.size,item.size*.2,0,Math.PI*2);ctx.fill();}
    ctx.restore();
  }
}
function drawObstacles() {
  for(const obstacle of activeTrack.obstacles) {
    ctx.save();
    ctx.translate(obstacle.x,obstacle.y);
    ctx.rotate(obstacle.angle);

    if(obstacle.type==="cone") {
      ctx.fillStyle="#ff8b38";
      ctx.beginPath(); ctx.moveTo(0,-13); ctx.lineTo(-10,10);
      ctx.lineTo(10,10); ctx.closePath(); ctx.fill();
      ctx.fillStyle="#fff2d6"; ctx.fillRect(-6,3,12,3);
    } else if(obstacle.type==="barrier") {
      ctx.fillStyle="#f2f4f7"; ctx.fillRect(-17,-6,34,12);
      ctx.fillStyle="#ef4b55";
      for(let x=-13;x<15;x+=12) {
        ctx.beginPath(); ctx.moveTo(x,-6); ctx.lineTo(x+7,-6);
        ctx.lineTo(x+1,6); ctx.lineTo(x-6,6); ctx.closePath(); ctx.fill();
      }
    } else {
      ctx.fillStyle="#9b704b"; ctx.fillRect(-10,-10,20,20);
      ctx.strokeStyle="#e0b98b"; ctx.lineWidth=2;
      ctx.strokeRect(-10,-10,20,20);
      ctx.beginPath(); ctx.moveTo(-8,-8); ctx.lineTo(8,8);
      ctx.moveTo(8,-8); ctx.lineTo(-8,8); ctx.stroke();
    }
    ctx.restore();
  }
}

function closestPointOnRail(px,py,a,b) {
  const dx=b.x-a.x;
  const dy=b.y-a.y;
  const lengthSquared=dx*dx+dy*dy||1;
  const t=Math.max(0,Math.min(1,((px-a.x)*dx+(py-a.y)*dy)/lengthSquared));
  return {x:a.x+t*dx,y:a.y+t*dy};
}

function hitCornerRailing(car,oldX,oldY) {
  // The railing is just outside the road edge, so only the car's half-width
  // is used here. The previous larger radius made the barrier block the road.
  const radius=CAR_WIDTH/2;
  let nearest=null;
  let nearestDistance=Infinity;

  for(const rail of activeTrack.railings||[]) {
    for(const segment of rail.segments||[]) {
      const a=segment.a,b=segment.b;
      const point=closestPointOnRail(car.x,car.y,a,b);
      const distance=Math.hypot(car.x-point.x,car.y-point.y);
      if(distance<nearestDistance) {
        nearestDistance=distance;
        nearest={a,b,point,side:rail.side};
      }
    }
  }

  if(!nearest||nearestDistance>=radius) return false;

  // Keep the car on the same side of the railing that it approached from.
  const oldClosest=closestPointOnRail(oldX,oldY,nearest.a,nearest.b);
  let nx=oldX-oldClosest.x;
  let ny=oldY-oldClosest.y;
  let normalLength=Math.hypot(nx,ny);

  if(normalLength<0.001) {
    nx=car.x-nearest.point.x;
    ny=car.y-nearest.point.y;
    normalLength=Math.hypot(nx,ny);
  }

  if(normalLength<0.001) {
    const tx=nearest.b.x-nearest.a.x;
    const ty=nearest.b.y-nearest.a.y;
    const tangentLength=Math.hypot(tx,ty)||1;
    nx=(ty/tangentLength)*(nearest.side||1);
    ny=(-tx/tangentLength)*(nearest.side||1);
    normalLength=1;
  }

  nx/=normalLength;
  ny/=normalLength;

  // Project the car just outside the barrier instead of restoring the old
  // position. This prevents repeated collisions from trapping the car.
  car.x=nearest.point.x+nx*(radius+0.75);
  car.y=nearest.point.y+ny*(radius+0.75);

  // Remove only the part of the movement direction that points into the rail.
  // The tangent part remains, allowing the car to slide along the barrier.
  const intoRail=car.dx*nx+car.dy*ny;
  if(intoRail<0) {
    car.dx-=intoRail*nx;
    car.dy-=intoRail*ny;
    const directionLength=Math.hypot(car.dx,car.dy)||1;
    car.dx/=directionLength;
    car.dy/=directionLength;
  }

  return true;
}

function hitPlacedWall(car,oldX,oldY) {
  const radius=CAR_WIDTH/2+3;
  for(const wall of activeTrack.placedWalls||[]) {
    const point=closestPointOnRail(car.x,car.y,wall.a,wall.b),distance=Math.hypot(car.x-point.x,car.y-point.y);
    if(distance>=radius)continue;
    let nx=oldX-point.x,ny=oldY-point.y,len=Math.hypot(nx,ny);
    if(len<0.001){nx=car.x-point.x;ny=car.y-point.y;len=Math.hypot(nx,ny);}
    if(len<0.001)continue;
    nx/=len;ny/=len;car.x=point.x+nx*(radius+1);car.y=point.y+ny*(radius+1);
    const into=car.dx*nx+car.dy*ny;if(into<0){car.dx-=into*nx;car.dy-=into*ny;}
    car.v*=0.82;return true;
  }
  return false;
}
function hitObstacle(car) {
  if(car.obstacleCooldown>0) return false;
  // These objects are hazards on the grass, not on the racing surface.
  for(const obstacle of activeTrack.obstacles) {
    if(isOnRoad(car.x,car.y)&&!obstacle.moving) continue;
    if(Math.hypot(car.x-obstacle.x,car.y-obstacle.y)<obstacle.radius+5) {
      car.obstacleCooldown=18;
      car.v*=-0.16;
      addBurst(obstacle.x,obstacle.y,activeTrack.accent,8);
      return true;
    }
  }
  return false;
}

function drawRamps() {
  for(const ramp of activeTrack.ramps||[]) {
    if(ramp.active===false)continue;
    ctx.save();ctx.translate(ramp.x,ramp.y);ctx.rotate(Math.atan2(ramp.ty,ramp.tx));
    const half=activeTrack.roadWidth*0.34;
    ctx.fillStyle="#101a29";ctx.fillRect(-15,-half-4,30,half*2+8);
    ctx.fillStyle="#53677d";ctx.fillRect(-12,-half,24,half*2);
    ctx.fillStyle=activeTrack.accent;ctx.fillRect(-9,-half+5,4,half*2-10);ctx.fillRect(5,-half+5,4,half*2-10);
    ctx.strokeStyle="#f5fbff";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-6,0);ctx.lineTo(7,0);ctx.lineTo(2,-7);ctx.moveTo(7,0);ctx.lineTo(2,7);ctx.stroke();
    ctx.restore();
  }
}

function drawTrackEnemies() {
  for(const enemy of activeTrack.enemies||[]) {
    ctx.save();ctx.translate(enemy.x,enemy.y);
    const pulse=0.75+Math.sin(activeTrack.hazardTick/8)*0.12;
    ctx.globalAlpha=0.22;ctx.fillStyle="#000000";ctx.beginPath();ctx.ellipse(0,12,17,7,0,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=1;ctx.shadowColor="#ff4f8b";ctx.shadowBlur=14;ctx.fillStyle="#26344b";
    ctx.beginPath();ctx.ellipse(0,0,14*pulse,9*pulse,0,0,Math.PI*2);ctx.fill();
    ctx.shadowBlur=0;ctx.strokeStyle="#a9c5e7";ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle="#ff4f8b";ctx.beginPath();ctx.arc(0,0,3.5,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="#dcecff";ctx.lineWidth=2;
    for(const side of [-1,1]) {
      ctx.beginPath();ctx.moveTo(side*9,0);ctx.lineTo(side*19,-5);ctx.stroke();
      ctx.beginPath();ctx.arc(side*20,-5,3,0,Math.PI*2);ctx.stroke();
    }
    ctx.restore();
  }
}

function hitTrackEnemy(car) {
  if(car.enemyCooldown>0)return false;
  for(const enemy of activeTrack.enemies||[]) {
    if(Math.hypot(car.x-enemy.x,car.y-enemy.y)<20) {
      car.enemyCooldown=75;car.v=Math.max(0,car.v*0.48);car.nitroTimer=0;
      addBurst(enemy.x,enemy.y,"#ff4f8b",10);
      return true;
    }
  }
  return false;
}

function drawFinishLine() {
  const gate=activeTrack.finishGate;
  const car=cars[myId];

  const ready=
    car&&
    car.nextCheckpoint===
      activeTrack.checkpointGates.length;

  drawOneGate(
    gate,
    ready?"#ffe44d":"#ffffff",
    "FINISH",
    ready?1:0.65
  );
}

function drawCheckpoints() {
  const car=cars[myId];
  const next=car?car.nextCheckpoint:-1;

  for(let i=0;i<activeTrack.checkpointGates.length;i++) {
    const gate=activeTrack.checkpointGates[i];

    let color="#778596";
    let alpha=0.55;

    if(i===next) {
      color="#00eaff";
      alpha=1;
    } else if(i<next) {
      color="#5cff87";
      alpha=0.55;
    }

    drawOneGate(
      gate,
      color,
      "CP"+(i+1),
      alpha
    );
  }
}

/* ======================================================
   23. BOOST PADS AND COINS
====================================================== */

function drawBoostPads() {
  for(const pad of activeTrack.boostPads) {
    const half=activeTrack.roadWidth*0.30;

    ctx.save();

    if(activeTrack.boostRings){
      ctx.strokeStyle=activeTrack.accent;ctx.shadowColor=activeTrack.accent;ctx.shadowBlur=18;ctx.lineWidth=7;
      ctx.beginPath();ctx.ellipse(pad.x,pad.y,20,half*.82,0,0,Math.PI*2);ctx.stroke();
      ctx.strokeStyle="#ffffff";ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(pad.x,pad.y,13,half*.66,0,0,Math.PI*2);ctx.stroke();
      ctx.restore();continue;
    }
    ctx.strokeStyle=activeTrack.accent;
    ctx.shadowColor=activeTrack.accent;
    ctx.shadowBlur=14;
    ctx.lineWidth=10;
    ctx.lineCap="round";

    ctx.beginPath();

    ctx.moveTo(
      pad.x-pad.nx*half,
      pad.y-pad.ny*half
    );

    ctx.lineTo(
      pad.x+pad.nx*half,
      pad.y+pad.ny*half
    );

    ctx.stroke();

    ctx.restore();
  }
}

function drawCoins() {
  for(const coin of activeTrack.coins) {
    if(!coin.active) continue;

    ctx.save();

    ctx.fillStyle="#ffe44d";
    ctx.shadowColor="#ffe44d";
    ctx.shadowBlur=14;

    ctx.beginPath();
    ctx.arc(coin.x,coin.y,7,0,Math.PI*2);
    ctx.fill();

    ctx.strokeStyle="#fff6b0";
    ctx.lineWidth=2;
    ctx.stroke();

    ctx.restore();
  }
}

/* ======================================================
   24. DRAW CARS
====================================================== */

function drawCar(car) {
  const lift=car.airHeight||0;
  const angle=car.a;
  const bodyLength=31,bodyWidth=17;
  if(lift>1) {
    ctx.save();ctx.globalAlpha=0.2;ctx.fillStyle="#000000";
    ctx.beginPath();ctx.ellipse(car.x,car.y,13+lift*.13,7+lift*.05,angle,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(car.x,car.y-lift);
  ctx.rotate(angle);
  // Layered bodywork gives the racers visible height, bevels and wheel depth.
  if(car.nitroTimer>0) {
    ctx.shadowColor="#00eaff";ctx.shadowBlur=18;ctx.fillStyle="#8ffaff";
    ctx.beginPath();ctx.moveTo(-5,bodyLength*.42);ctx.lineTo(0,bodyLength*.42+12+Math.random()*5);ctx.lineTo(5,bodyLength*.42);ctx.closePath();ctx.fill();
    ctx.shadowBlur=0;
  }
  ctx.fillStyle="#05080d";
  ctx.fillRect(-bodyWidth*.62,-bodyLength*.35,5,11);
  ctx.fillRect(bodyWidth*.32,-bodyLength*.35,5,11);
  ctx.fillRect(-bodyWidth*.62,bodyLength*.12,5,11);
  ctx.fillRect(bodyWidth*.32,bodyLength*.12,5,11);
  // Dark lower chassis and offset shadow create a raised 3D silhouette.
  ctx.fillStyle="#080d17";ctx.beginPath();
  ctx.moveTo(-bodyWidth*.52,-bodyLength*.48);ctx.lineTo(bodyWidth*.52,-bodyLength*.48);
  ctx.lineTo(bodyWidth*.62,bodyLength*.38);ctx.lineTo(-bodyWidth*.62,bodyLength*.38);ctx.closePath();ctx.fill();
  ctx.fillStyle=car.color;ctx.shadowColor=car.color;ctx.shadowBlur=12;
  ctx.beginPath();ctx.moveTo(-bodyWidth*.43,-bodyLength*.5);ctx.lineTo(bodyWidth*.43,-bodyLength*.5);
  ctx.lineTo(bodyWidth*.55,-bodyLength*.28);ctx.lineTo(bodyWidth*.5,bodyLength*.38);
  ctx.lineTo(-bodyWidth*.5,bodyLength*.38);ctx.lineTo(-bodyWidth*.55,-bodyLength*.28);ctx.closePath();ctx.fill();
  ctx.shadowBlur=0;
  // Raised cabin and windscreen.
  ctx.fillStyle="#14283c";ctx.beginPath();
  ctx.moveTo(-bodyWidth*.34,-bodyLength*.24);ctx.lineTo(bodyWidth*.34,-bodyLength*.24);
  ctx.lineTo(bodyWidth*.29,bodyLength*.13);ctx.lineTo(-bodyWidth*.29,bodyLength*.13);ctx.closePath();ctx.fill();
  ctx.fillStyle="#9deeff";ctx.globalAlpha=.78;ctx.beginPath();
  ctx.moveTo(-bodyWidth*.28,-bodyLength*.2);ctx.lineTo(bodyWidth*.28,-bodyLength*.2);
  ctx.lineTo(bodyWidth*.23,-bodyLength*.01);ctx.lineTo(-bodyWidth*.23,-bodyLength*.01);ctx.closePath();ctx.fill();
  ctx.globalAlpha=1;
  // Hood highlight, front lamps and rear lights.
  ctx.strokeStyle="rgba(255,255,255,.55)";ctx.lineWidth=1.3;
  ctx.beginPath();ctx.moveTo(-bodyWidth*.34,bodyLength*.23);ctx.lineTo(bodyWidth*.34,bodyLength*.23);ctx.stroke();
  ctx.fillStyle="#fff5c7";ctx.fillRect(-bodyWidth*.38,-bodyLength*.45,4,3);ctx.fillRect(bodyWidth*.15,-bodyLength*.45,4,3);
  ctx.fillStyle="#ff3b61";ctx.fillRect(-bodyWidth*.38,bodyLength*.3,4,3);ctx.fillRect(bodyWidth*.15,bodyLength*.3,4,3);
  ctx.restore();
  ctx.fillStyle="white";ctx.font="bold 10px Arial";ctx.textAlign="center";
  const label=car.id===myId?"YOU":car.isBot?"CPU":"RACER";
  ctx.shadowColor="#000";ctx.shadowBlur=5;ctx.fillText(label,car.x,car.y-25-lift);ctx.shadowBlur=0;ctx.textAlign="left";
}
/* ======================================================
   25. EFFECTS
====================================================== */

function drawEffects() {
  for(const s of skidMarks) {
    ctx.globalAlpha=s.life/90*0.35;
    ctx.fillStyle="#101216";

    ctx.beginPath();
    ctx.arc(s.x,s.y,2.1,0,Math.PI*2);
    ctx.fill();
  }

  ctx.globalAlpha=1;

  for(const s of smoke) {
    ctx.globalAlpha=s.life/24*0.4;
    ctx.fillStyle="#d4dce4";

    ctx.beginPath();

    ctx.arc(
      s.x,s.y,
      s.size*(1+(24-s.life)/20),
      0,Math.PI*2
    );

    ctx.fill();
  }

  ctx.globalAlpha=1;

  for(const p of particles) {
    ctx.globalAlpha=p.life/40;
    ctx.fillStyle=p.color;

    ctx.beginPath();
    ctx.arc(p.x,p.y,3,0,Math.PI*2);
    ctx.fill();
  }

  ctx.globalAlpha=1;
}

/* ======================================================
   26. MINIMAP
====================================================== */

function drawMiniMap() {
  const scale=Math.min(0.105,150/WORLD_WIDTH,98/WORLD_HEIGHT);
  const x=WIDTH-174;
  const y=20;
  const w=WORLD_WIDTH*scale;
  const h=WORLD_HEIGHT*scale;

  ctx.save();
  ctx.fillStyle="rgba(5,12,25,0.86)";
  ctx.fillRect(x-7,y-7,w+14,h+14);
  ctx.strokeStyle=activeTrack.accent;
  ctx.lineWidth=1;
  ctx.strokeRect(x-7,y-7,w+14,h+14);

  const player=cars[myId],inTunnel=player?.layer==="underground"&&activeTrack.underground;
  const mapSamples=inTunnel?activeTrack.underground.samples:activeTrack.samples;
  ctx.beginPath();
  for(let i=0;i<mapSamples.length;i++) {
    const p=mapSamples[i],px=x+p.x*scale,py=y+p.y*scale;
    if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
  }
  if(!inTunnel)ctx.closePath();
  ctx.strokeStyle=inTunnel?activeTrack.accent:"#9baabb";ctx.lineWidth=5;ctx.stroke();
  ctx.strokeStyle=inTunnel?"#e3ebff":"#38495c";ctx.lineWidth=3;ctx.stroke();

  for(const id in cars) {
    const car=cars[id];
    ctx.fillStyle=car.color;
    ctx.beginPath();
    ctx.arc(x+car.x*scale,y+car.y*scale,2.5,0,Math.PI*2);
    ctx.fill();
  }

  ctx.restore();
}

/* ======================================================
   27. PAUSE AND FINISH
====================================================== */

function drawPauseScreen() {
  ctx.fillStyle="rgba(0,0,0,0.65)";
  ctx.fillRect(0,0,WIDTH,HEIGHT);

  ctx.fillStyle="#00eaff";
  ctx.font="bold 45px Arial";
  ctx.textAlign="center";

  ctx.fillText("PAUSED",WIDTH/2,HEIGHT/2);

  ctx.fillStyle="white";
  ctx.font="17px Arial";

  ctx.fillText(
    "Press P or Pause / Resume to continue",
    WIDTH/2,
    HEIGHT/2+40
  );

  ctx.textAlign="left";
}

function drawFinishMessage() {
  const car=cars[myId];

  if(!car||!car.finished) return;

  ctx.fillStyle="rgba(0,0,0,0.72)";
  ctx.fillRect(0,0,WIDTH,HEIGHT);

  ctx.fillStyle="#ffe44d";
  ctx.font="bold 42px Arial";
  ctx.textAlign="center";

  ctx.fillText("FINISH!",WIDTH/2,HEIGHT/2-25);

  ctx.fillStyle="white";
  ctx.font="18px Arial";

  ctx.fillText(
    "Best lap: "+
    (car.bestLapTime
      ?formatTime(car.bestLapTime)
      :"--"),
    WIDTH/2,
    HEIGHT/2+15
  );

  ctx.fillText(
    "Total time: "+formatTime(car.totalTime),
    WIDTH/2,
    HEIGHT/2+45
  );

  ctx.textAlign="left";
}

/* ======================================================
   28. MAIN DRAW
====================================================== */

function updateCamera() {
  const car=cars[myId];
  if(!car) return;

  const targetX=Math.max(
    WIDTH-WORLD_WIDTH,
    Math.min(0,WIDTH/2-car.x)
  );
  const targetY=Math.max(
    HEIGHT-WORLD_HEIGHT,
    Math.min(0,HEIGHT/2-car.y)
  );

  if(!cameraReady) {
    cameraX=targetX;
    cameraY=targetY;
    cameraReady=true;
  } else {
    cameraX+=(targetX-cameraX)*0.16;
    cameraY+=(targetY-cameraY)*0.16;
  }
}

function draw() {
  updateCamera();
  const player=cars[myId];
  const inTunnel=player?.layer==="underground"&&!!activeTrack.underground;
  ctx.save();ctx.translate(cameraX,cameraY);
  if(activeTrack.underground&&inTunnel) {
    // Cave geometry is completely absent while the racer is on the surface.
    drawUndergroundTrack(activeTrack.underground,player);
    // Cave checkpoints and exit marker belong only to the cave layer.
  } else {
    drawTrack();
    if(activeTrack.underground)drawTunnelEntranceMarker();
  }
  drawEffects();
  // Racers on the other height level are hidden completely.
  for(const id in cars)if((cars[id].layer==="underground")===inTunnel)drawCar(cars[id]);
  ctx.restore();
  ctx.save();ctx.fillStyle="white";ctx.font="bold 17px Arial";ctx.shadowColor="#000000";ctx.shadowBlur=5;
  ctx.fillText(activeTrack.name,18,25);ctx.restore();
  if(!inTunnel&&player&&activeTrack.underground&&player.nextCheckpoint>=2) {
    const p=activeTrack.underground.surfaceEntry;
    if(Math.hypot(player.x-p.x,player.y-p.y)<82) {
      ctx.save();ctx.fillStyle="rgba(5,10,22,0.82)";ctx.fillRect(WIDTH/2-150,45,300,42);
      ctx.strokeStyle=activeTrack.accent;ctx.lineWidth=1.5;ctx.strokeRect(WIDTH/2-150,45,300,42);
      ctx.fillStyle="#ffffff";ctx.font="bold 16px Arial";ctx.textAlign="center";
      ctx.fillText("TURN OFF THE ROAD INTO THE CAVE",WIDTH/2,72);ctx.restore();
    }
  }
  drawMiniMap();drawFinishMessage();if(paused)drawPauseScreen();
}
/* ======================================================
   29. GAME LOOP
====================================================== */

function gameLoop() {
  if(!gameRunning) return;

  if(countdownActive) {
    const remaining=Math.max(0,Math.ceil((countdownUntil-performance.now())/1000));
    document.getElementById("countdownDisplay").textContent=String(remaining);
    if(performance.now()>=countdownUntil) finishRaceCountdown();
  }
  if(!paused&&raceStarted) {
    update();
  }

  draw();

  requestAnimationFrame(gameLoop);
}

function resetCarsForTrack() {
  const oldCars=Object.values(cars);
  const previousMyCar=cars[myId];
  cars={};
  oldCars.forEach((oldCar,slot)=>{
    cars[oldCar.id]=makeCar(oldCar.id,slot,oldCar.color||COLORS[slot%COLORS.length],!!oldCar.isBot);
  });
  if(!cars[myId]) cars[myId]=makeCar(myId,0,previousMyCar?.color||COLORS[0],false);
  smoke=[]; skidMarks=[]; particles=[];
}

function beginNextRace() {
  if(!hostMode&&!soloMode) return;
  const nextIndex=Number(document.getElementById("nextTrackSelect").value);
  if(!Number.isInteger(nextIndex)||nextIndex<0||nextIndex>=trackDefinitions.length) return;
  setTrack(nextIndex);
  resetCarsForTrack();
  paused=false;
  raceStarted=false;
  countdownActive=false;
  document.getElementById("finishPanel").style.display="none";
  document.getElementById("preRacePanel").style.display="block";
  document.getElementById("preRaceTitle").textContent=hostMode?"RACE LOBBY":"GET READY!";
  document.getElementById("countdownDisplay").textContent="";
  updatePreRacePanel();
  if(soloMode) beginRaceCountdown();
  if(hostMode) {
    for(const id in connections) {
      if(connections[id]?.open) connections[id].send({type:"trackChange",track:nextIndex,trackDefinition:nextIndex>=9?trackDefinitions[nextIndex]:null});
    }
    updateRoomListing();
  }
}

function updateFinishPanel() {
  const panel=document.getElementById("finishPanel");
  const title=document.getElementById("finishTitle");
  const message=document.getElementById("finishMessage");
  const controls=document.getElementById("nextRaceControls");
  const car=cars[myId];
  if(!gameRunning||!car||!car.finished) {panel.style.display="none";return;}
  panel.style.display="block";
  if(hostMode||soloMode) {
    title.textContent="RACE FINISHED!";
    message.textContent=hostMode
      ?"Choose the next map. Everyone in this room moves to it without reconnecting."
      :"Choose another map for your next solo race.";
    controls.style.display="block";
    if(panel.dataset.initialized!=="yes") {
      document.getElementById("nextTrackSelect").value=String(selectedTrack);
      panel.dataset.initialized="yes";
    }
  } else {
    title.textContent="YOU FINISHED!";
    message.textContent="Waiting for the room host to choose the next map...";
    controls.style.display="none";
  }
}

