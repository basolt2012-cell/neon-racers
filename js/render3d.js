/* Neon Racers: Three.js 3D renderer. Physics and multiplayer remain in the existing simulation. */
(function(){
  const fallback=window.draw, canvas=document.getElementById("game3d"), miniMap=document.getElementById("miniMap");
  if(!window.THREE||!canvas){if(canvas)canvas.hidden=true;return;}
  const T=THREE;
  let renderer,scene,camera,world,built=null,last=performance.now(),cameraReady=false;
  const models=new Map(),coins=[];
  const miniCtx=miniMap?miniMap.getContext("2d"):null;
  const V=(p,h=0)=>new T.Vector3(p.x-WORLD_WIDTH/2,h,p.y-WORLD_HEIGHT/2);
  const material=(color,roughness=.8,metalness=0,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness,...extra});
  const add=(parent,geo,mat,x=0,y=0,z=0)=>{
    const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=false;m.receiveShadow=false;parent.add(m);return m;
  };
  try{
    renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:"high-performance"});
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.1));
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.1;
    // Avoid a costly shadow pass across the many cave and roadside meshes.\n    renderer.shadowMap.enabled=false;
    scene=new T.Scene();
    camera=new T.PerspectiveCamera(67,1000/650,.1,7000);
    scene.add(new T.HemisphereLight(0xd7edff,0x34402c,2));
    const sun=new T.DirectionalLight(0xfff0d4,2.2);sun.position.set(-350,650,-280);sun.castShadow=false;scene.add(sun);
    world=new T.Group();scene.add(world);
  }catch(e){console.warn("3D graphics unavailable; falling back to 2D.",e);canvas.hidden=true;return;}
  function ribbon(samples,width,height,mat,parent,closed=false,gaps=[]){
    if(!samples||samples.length<2)return;
    const pos=[],idx=[];
    for(let i=0;i<samples.length;i++){
      const a=samples[Math.max(0,i-1)],b=samples[Math.min(samples.length-1,i+1)],p=samples[i];
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
      const h=typeof height==="function"?height(i,samples.length):height;
      const w=typeof width==="function"?width(i,samples.length):width;
      pos.push(p.x-WORLD_WIDTH/2+nx*w/2,h,p.y-WORLD_HEIGHT/2+ny*w/2);
      pos.push(p.x-WORLD_WIDTH/2-nx*w/2,h,p.y-WORLD_HEIGHT/2-ny*w/2);
      if(i){const omitted=(gaps||[]).some(g=>i-1>=g.startIndex&&i<=g.endIndex);if(!omitted){const q=(i-1)*2,r=i*2;idx.push(q,r,q+1,q+1,r,r+1);}}
    }
    if(closed){const q=(samples.length-1)*2;const omit=(gaps||[]).some(g=>g.startIndex===0||g.endIndex===samples.length-1);if(!omit)idx.push(q,0,q+1,q+1,0,1);}
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();add(parent,g,mat);
  }
  function tube(points,radius,mat,parent,height=8){
    if(!points||points.length<2)return;
    const curve=new T.CatmullRomCurve3(points.map((p,i)=>V(p,typeof height==="function"?height(i,points.length):height)));
    add(parent,new T.TubeGeometry(curve,Math.max(12,points.length),radius,6,false),mat);
  }
  let treeInstances=null;
  function tree(x,z,size,kind){
    if(!treeInstances)treeInstances={kind,items:[]};
    const y=world.userData.trackElevation||0;
    const matrix=(py)=>new T.Matrix4().compose(
      new T.Vector3(x,py,z),new T.Quaternion(),new T.Vector3(size,size,size)
    );
    treeInstances.items.push({trunk:matrix(y+9*size),low:matrix(y+27*size),high:matrix(y+41*size)});
  }
  function flushTreeInstances(){
    if(!treeInstances?.items.length){treeInstances=null;return;}
    const kind=treeInstances.kind,items=treeInstances.items;
    const leaf=material(kind==="snow"?"#cce8ee":kind==="desert"?"#68894d":"#176849");
    const batches=[
      [new T.CylinderGeometry(2,3,18,7),material("#62452f"),"trunk"],
      [new T.ConeGeometry(13,25,7),leaf,"low"],
      [new T.ConeGeometry(9,19,7),leaf,"high"]
    ];
    for(const [geometry,mat,key] of batches){
      const mesh=new T.InstancedMesh(geometry,mat,items.length);
      items.forEach((item,i)=>mesh.setMatrixAt(i,item[key]));
      mesh.instanceMatrix.needsUpdate=true;mesh.frustumCulled=true;world.add(mesh);
    }
    treeInstances=null;
  }
  function carModel(car){
    const g=new T.Group(),paint=material(car.color||"#00eaff",.34,.3,{emissive:car.color||"#00eaff",emissiveIntensity:.2});
    const glass=material("#70cce9",.22,.35),black=material("#090e16",.65,.2);
    add(g,new T.BoxGeometry(21,7,38),paint,0,6,0);
    add(g,new T.BoxGeometry(14,7,18),glass,0,12,-1);
    for(const x of [-11,11])for(const z of [-12,12])add(g,new T.BoxGeometry(4,7,9),black,x,3,z);
    const lamp=material("#fff1b5",.25,.1,{emissive:"#ffe7a0",emissiveIntensity:1.4});
    const tail=material("#f32c55",.3,.1,{emissive:"#e10d35",emissiveIntensity:1.2});
    for(const x of [-7,7]){add(g,new T.BoxGeometry(4,1.5,2),lamp,x,7,-19);add(g,new T.BoxGeometry(4,1.5,2),tail,x,7,19);}
    g.userData.flames=[];
    for(const x of [-5,5]){const f=add(g,new T.ConeGeometry(2.5,13,7),material("#20dfff",.2,.1,{emissive:"#00cfff",emissiveIntensity:2}),x,5,26);f.rotation.x=-Math.PI/2;f.visible=false;g.userData.flames.push(f);}
    world.add(g);return g;
  }
  function gateMarker(parent,gate,roadWidth,label,color,kind="bar"){
    if(!gate)return;
    const g=new T.Group();g.position.copy(V(gate,0));g.rotation.y=Math.atan2(gate.tx,gate.ty);parent.add(g);
    const glow=material(color,.3,.2,{emissive:color,emissiveIntensity:1.6});
    const dark=material("#101a29",.5,.35);
    const half=roadWidth*.52;
    if(kind==="arch"){
      add(g,new T.BoxGeometry(7,48,7),glow,-half,24,0);
      add(g,new T.BoxGeometry(7,48,7),glow,half,24,0);
      add(g,new T.BoxGeometry(roadWidth+18,7,8),dark,0,49,0);
      add(g,new T.BoxGeometry(roadWidth+10,2,9),glow,0,51,0);
    }else if(kind==="boost"){
      const padWidth=roadWidth*.82;
      const padMat=material("#102a35",.32,.55,{emissive:"#063b49",emissiveIntensity:.8});
      const hot=material("#54ffbd",.24,.3,{emissive:"#00ffae",emissiveIntensity:2.4});
      const edge=material("#16cfff",.22,.35,{emissive:"#00aaff",emissiveIntensity:2});
      add(g,new T.BoxGeometry(padWidth,2.4,32),padMat,0,2.1,0);
      for(const x of [-padWidth*.47,padWidth*.47]){
        add(g,new T.BoxGeometry(3,2,34),edge,x,3.2,0);
        for(const z of [-12,0,12])add(g,new T.BoxGeometry(5,2,3),hot,x,3.3,z);
      }
      // Three large forward-pointing neon chevrons make the pad read as a
      // speed booster rather than a plain dark strip.
      for(const z of [-10,0,10]){
        for(const side of [-1,1]){
          const arrow=add(g,new T.BoxGeometry(roadWidth*.19,2.2,4),hot,side*roadWidth*.105,3.6,z);
          arrow.rotation.y=side*.62;
        }
      }
      add(g,new T.BoxGeometry(padWidth*.48,1.6,3),edge,0,3.2,17);
    }else{
      for(const z of [-roadWidth*.34,0,roadWidth*.34]){
        const stripe=add(g,new T.BoxGeometry(5,1.2,roadWidth*.23),glow,0,1.8,z);
        stripe.rotation.y=0;
      }
      add(g,new T.BoxGeometry(roadWidth*.94,1.1,4),dark,0,1.1,0);
      if(kind==="ramp"){
        const ramp=add(g,new T.BoxGeometry(roadWidth*.76,5,27),dark,0,3,-4);
        ramp.rotation.x=-.17;
        for(const x of [-roadWidth*.25,roadWidth*.25])add(g,new T.BoxGeometry(4,1,23),glow,x,6,-4);
        add(g,new T.ConeGeometry(4,11,6),glow,0,10,-15);
      }
    }
    return g;
  }
  function build(track){
    while(world.children.length){const o=world.children[0];world.remove(o);o.traverse?.(m=>{m.geometry?.dispose();});}
    cameraReady=false;models.clear();coins.length=0;built=track;treeInstances=null;
    const ground=add(world,new T.PlaneGeometry(WORLD_WIDTH*1.8,WORLD_HEIGHT*1.8),material(track.grass||"#254333"),0,-3,0);ground.rotation.x=-Math.PI/2;
    const width=(track.roadWidth||110)*WORLD_SCALE;
    const roadHeight=Number(track.elevation)||0;
    world.userData.trackElevation=roadHeight;
    // Leave a real opening in both road layers so the jump is visible in 3D.
    const roadGaps=track.gaps||[];
    const roadLevel=i=>(track.elevationProfile?.[i]??roadHeight);
    const roadWidthAt=i=>(track.roadWidthProfile?.[i]??(track.roadWidth||110))*WORLD_SCALE;
    ribbon(track.samples,(i)=>roadWidthAt(i)+28,(i)=>roadLevel(i),material(track.border||"#aab9c7"),world,true,roadGaps);
    ribbon(track.samples,(i)=>roadWidthAt(i),(i)=>roadLevel(i)+.9,material(track.road||"#394353"),world,true,roadGaps);
    const center=track.samples.filter((p,i)=>i%12===0&&!roadGaps.some(g=>i>=g.startIndex-2&&i<=g.endIndex+2));
    tube(center,1.2,material(track.accent||"#00eaff",.4,.2,{emissive:track.accent||"#00eaff",emissiveIntensity:.5}),world,roadHeight+2);
    const dark=material("#111a27",.65,.25),metal=material("#b4c3ce",.42,.45);
    for(const rail of track.railings||[]){const pts=[];for(const s of rail.segments||[])pts.push(s.a,s.b);if(pts.length>1){tube(pts,3,dark,world,roadHeight+8);tube(pts,1.2,metal,world,roadHeight+14);}}
    for(const wall of track.placedWalls||[]){tube([wall.a,wall.b],3,dark,world,roadHeight+8);tube([wall.a,wall.b],1.3,metal,world,roadHeight+13);}
    for(const d of track.decorations||[]){
      const x=d.x-WORLD_WIDTH/2,z=d.y-WORLD_HEIGHT/2,seed=Math.abs(Math.sin(d.x*12.7+d.y*4.3));
      if(["city","industrial","harbor"].includes(track.kind)){
        const h=24+seed*65,w=12+seed*16;
        add(world,new T.BoxGeometry(w,h,w),material("#34445a",.75,.2),x,(world.userData.trackElevation||0)+h/2,z);
        add(world,new T.BoxGeometry(w*.7,1,1),material(track.accent||"#00eaff",.35,.1,{emissive:track.accent||"#00eaff",emissiveIntensity:1}),x,(world.userData.trackElevation||0)+h*.65,z+w*.5);
      }else if(track.kind==="volcano"){
        add(world,new T.DodecahedronGeometry(10+seed*12),material("#42383b"),x,(world.userData.trackElevation||0)+8,z);
      }else tree(x,z,d.size*(track.kind==="snow"?1.25:1.15),track.kind);
    }
    for(const d of track.placedDecorations||[]){const x=d.x-WORLD_WIDTH/2,z=d.y-WORLD_HEIGHT/2;if(d.type==="tree")tree(x,z,(d.size||28)/28,track.kind);else add(world,new T.DodecahedronGeometry((d.size||20)*.55),material("#74818c"),x,7,z);}
    flushTreeInstances();
    for(const c of track.coins||[]){const g=new T.Group();add(g,new T.TorusGeometry(6,1.8,8,18),material("#ffe36b",.25,.45,{emissive:"#8c5c10",emissiveIntensity:.6}));g.position.copy(V(c,(world.userData.trackElevation||0)+13));world.add(g);coins.push({src:c,mesh:g});}
    for(const o of track.obstacles||[]){const x=o.x-WORLD_WIDTH/2,z=o.y-WORLD_HEIGHT/2;if(o.type==="cone")add(world,new T.ConeGeometry(7,17,7),material("#ff8738"),x,(world.userData.trackElevation||0)+9,z);else add(world,new T.BoxGeometry(16,14,16),material(o.type==="crate"?"#91643d":"#d7e1eb"),x,(world.userData.trackElevation||0)+8,z);}
    // Roadside gameplay markers that were present in the 2D renderer.
    const markers=new T.Group();markers.position.y=roadHeight;world.add(markers);
    gateMarker(markers,track.finishGate,width,"FINISH","#ffe44d","arch");
    for(const gate of track.checkpointGates||[])gateMarker(markers,gate,width,"CHECKPOINT","#00dfff","arch");
    for(const gate of track.boostPads||[])gateMarker(markers,gate,width,"BOOST",track.accent||"#00eaff","bar");
    for(const ramp of track.ramps||[])if(ramp.active!==false)gateMarker(markers,ramp,width,"RAMP","#ffb347","ramp");
    if(track.underground?.samples){
      const tunnel=track.underground;
      // Draw the generated Y-branch on the surface and give its mouth a clear portal.
      if(tunnel.entrancePath?.length>1){
        const mouth=new T.Group();world.add(mouth);
        ribbon(tunnel.entrancePath,tunnel.entranceWidth*WORLD_SCALE+18,.45,material("#9aa9b9"),mouth);
        ribbon(tunnel.entrancePath,tunnel.entranceWidth*WORLD_SCALE,1.2,material(track.road||"#394353"),mouth);
        const end=tunnel.entrancePath[tunnel.entrancePath.length-1];
        const tangent=tunnel.entranceTangent||{x:0,y:1};
        const portal=new T.Group();
        portal.position.set(end.x-WORLD_WIDTH/2,0,end.y-WORLD_HEIGHT/2);
        portal.rotation.y=Math.atan2(tangent.x,tangent.y);
        mouth.add(portal);
        const portalWidth=tunnel.width+28,portalHeight=78;
        const stone=material("#263448",.72,.18),glow=material(track.accent||"#00eaff",.28,.25,{emissive:track.accent||"#00eaff",emissiveIntensity:1.35});
        add(portal,new T.BoxGeometry(10,portalHeight,12),stone,-portalWidth/2,portalHeight/2,0);
        add(portal,new T.BoxGeometry(10,portalHeight,12),stone,portalWidth/2,portalHeight/2,0);
        add(portal,new T.BoxGeometry(portalWidth+10,12,14),stone,0,portalHeight,0);
        add(portal,new T.BoxGeometry(portalWidth-8,2.5,16),glow,0,portalHeight+1,0);
        add(portal,new T.BoxGeometry(5,portalHeight-12,3),glow,-portalWidth/2,portalHeight/2,7);
        add(portal,new T.BoxGeometry(5,portalHeight-12,3),glow,portalWidth/2,portalHeight/2,7);
      }
      const cave=new T.Group();world.add(cave);
      const rampStart=Math.floor(tunnel.samples.length*.76);
      const baseHeight=(i,total)=>-52+52*Math.max(0,Math.min(1,(i-rampStart)/Math.max(1,total-1-rampStart)));
      // Separate the over/under crossings vertically so the road never visually merges.
      // Precompute crossing offsets once. The cave mesh builders reuse these
      // values many times, so avoid scanning every crossing for every vertex.
      const crossingOffsets=new Float32Array(tunnel.samples.length);
      for(const crossing of tunnel.crossings||[]){
        const apply=(range,amount)=>{
          if(!range)return;
          const start=Math.max(0,range[0]),end=Math.min(tunnel.samples.length-1,range[1]);
          for(let i=start;i<=end;i++){
            const t=(i-range[0])/Math.max(1,range[1]-range[0]);
            crossingOffsets[i]+=amount*Math.sin(Math.PI*t);
          }
        };
        apply(crossing.upperRange,25);
        apply(crossing.lowerRange,-5);
      }
      const caveHeight=(i,total)=>baseHeight(i,total)+(crossingOffsets[Math.max(0,Math.min(crossingOffsets.length-1,i))]||0);
      cave.userData.heightAt=(progress)=>caveHeight(Math.max(0,Math.min(tunnel.samples.length-1,progress)),tunnel.samples.length);
      ribbon(tunnel.samples,tunnel.width+22,(i,n)=>caveHeight(i,n)-.4,dark,cave);
      ribbon(tunnel.samples,tunnel.width,(i,n)=>caveHeight(i,n)+.8,material(track.kind==="snow"?"#405d80":"#35483b"),cave);
      // A continuous luminous centre guide makes the route readable through bends and crossings.
      const guidePoints=[];
      for(let i=0;i<tunnel.samples.length;i+=3){
        guidePoints.push(V(tunnel.samples[i],caveHeight(i,tunnel.samples.length)+2.2));
      }
      if(guidePoints.length>1)add(cave,new T.TubeGeometry(new T.CatmullRomCurve3(guidePoints),guidePoints.length*2,1.15,5,false),material("#b8f5ff",.25,.1,{emissive:"#56dfff",emissiveIntensity:1.3}));
      for(const rail of tunnel.rails||[])tube(rail.points,2,metal,cave,(i,n)=>caveHeight(i,n)+9);
      for(const rock of tunnel.rocks||[]){
        const near=tunnel.samples.reduce((best,p,i)=>{const d=(p.x-rock.x)**2+(p.y-rock.y)**2;return d<best.d?{d,i}:{d:best.d,i:best.i};},{d:Infinity,i:0});
        add(cave,new T.DodecahedronGeometry(rock.size||12),material(track.kind==="snow"?"#708eae":"#4b5547"),rock.x-WORLD_WIDTH/2,caveHeight(near.i,tunnel.samples.length)-4,rock.y-WORLD_HEIGHT/2);
      }
      // Lightweight cave shell. Open the shell around over/under crossings so
      // one tunnel's walls cannot block the other tunnel's driving surface.
      const crossingMask=new Uint8Array(tunnel.samples.length);
      for(const crossing of tunnel.crossings||[]){
        for(const range of [crossing.lowerRange,crossing.upperRange])if(range){
          const start=Math.max(0,range[0]-1),end=Math.min(tunnel.samples.length-1,range[1]+1);
          for(let i=start;i<=end;i++)crossingMask[i]=1;
        }
      }
      const inCrossing=i=>!!crossingMask[i];
      // Where two non-adjacent tunnel sections run close together, omit the
      // intervening shell. This prevents one branch's side wall/roof from
      // cutting across the neighboring road.
      const nearOtherRoad=new Uint8Array(tunnel.samples.length);
      // Spatial buckets avoid the previous all-pairs O(n²) scan on long caves.
      const bucketSize=Math.max(24,tunnel.width*1.18),buckets=new Map();
      for(let k=0;k<tunnel.samples.length;k++){
        const p=tunnel.samples[k],bx=Math.floor(p.x/bucketSize),by=Math.floor(p.y/bucketSize),key=bx+","+by;
        if(!buckets.has(key))buckets.set(key,[]);
        buckets.get(key).push(k);
      }
      const neighborRadius=tunnel.width*1.18,neighborRadiusSq=neighborRadius*neighborRadius;
      for(let i=0;i<tunnel.samples.length;i++){
        const p=tunnel.samples[i],bx=Math.floor(p.x/bucketSize),by=Math.floor(p.y/bucketSize);
        for(let ox=-1;ox<=1&&!nearOtherRoad[i];ox++)for(let oy=-1;oy<=1&&!nearOtherRoad[i];oy++){
          const candidates=buckets.get((bx+ox)+","+(by+oy))||[];
          for(const k of candidates){
            if(Math.abs(i-k)<13)continue;
            const q=tunnel.samples[k];
            if((p.x-q.x)**2+(p.y-q.y)**2<neighborRadiusSq){nearOtherRoad[i]=1;break;}
          }
        }
      }
      // Keep the roof continuous. When another road runs close beside this
      // tunnel, omit only the lower side-wall strips facing that road rather
      // than deleting complete cross-sections (which created giant gaps).
      const shellPositions=[],shellIndices=[],shellSteps=10,roofHeight=108;
      for(let i=0;i<tunnel.samples.length;i++){
        const p=tunnel.samples[i],before=tunnel.samples[Math.max(0,i-1)],after=tunnel.samples[Math.min(tunnel.samples.length-1,i+1)];
        const dx=after.x-before.x,dy=after.y-before.y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
        const h=caveHeight(i,tunnel.samples.length),half=tunnel.width*.59;
        for(let j=0;j<=shellSteps;j++){
          const a=Math.PI*j/shellSteps,side=Math.cos(a)*half,up=Math.sin(a)*roofHeight;
          shellPositions.push(p.x-WORLD_WIDTH/2+nx*side,h+up,p.y-WORLD_HEIGHT/2+ny*side);
          if(i&&j<shellSteps){
            // Keep every shell segment connected. Skipping side-wall
            // strips at crossings made visible holes along the cave walls.
            const q=(i-1)*(shellSteps+1)+j,r=q+shellSteps+1;
            shellIndices.push(q,r,q+1,q+1,r,r+1);
          }
        }
      }
      const shellGeo=new T.BufferGeometry();
      shellGeo.setAttribute("position",new T.Float32BufferAttribute(shellPositions,3));
      shellGeo.setIndex(shellIndices);shellGeo.computeVertexNormals();
      add(cave,shellGeo,material("#303b43",.98,0,{side:T.DoubleSide}));
      // A few low-poly rock outcrops add texture without hundreds of draw calls.
      const caveRock=material("#465057",1,0),deepRock=material("#222d35",1,0);
      for(let i=9;i<tunnel.samples.length-9;i+=22){
        if(inCrossing(i))continue;
        const p=tunnel.samples[i],before=tunnel.samples[i-1],after=tunnel.samples[i+1];
        const dx=after.x-before.x,dy=after.y-before.y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
        const h=caveHeight(i,tunnel.samples.length),side=tunnel.width*.49;
        for(const sign of [-1,1]){
          const seed=Math.abs(Math.sin(i*12.73+sign*5.1)),size=7+seed*10;
          const rock=add(cave,new T.DodecahedronGeometry(size,0),seed>.55?deepRock:caveRock,
            p.x-WORLD_WIDTH/2+nx*side*sign,h+size*.2,p.y-WORLD_HEIGHT/2+ny*side*sign);
          rock.scale.set(1,1.25,.9);
        }
      }
      // Emissive crystal clusters provide the glow; avoid expensive per-gem lights.
      const gemMats=[
        material("#36e8ff",.25,.25,{emissive:"#13bfe8",emissiveIntensity:1.8}),
        material("#b76bff",.25,.2,{emissive:"#852cff",emissiveIntensity:1.6}),
        material("#67ffcf",.25,.2,{emissive:"#20d99a",emissiveIntensity:1.5})
      ];
      for(let i=13;i<tunnel.samples.length-10;i+=34){
        if(inCrossing(i))continue;
        const p=tunnel.samples[i],before=tunnel.samples[i-1],after=tunnel.samples[i+1];
        const dx=after.x-before.x,dy=after.y-before.y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
        const h=caveHeight(i,tunnel.samples.length),side=tunnel.width*.53,seed=Math.abs(Math.sin(i*4.91));
        for(const sign of [-1,1]){
          const gem=add(cave,new T.OctahedronGeometry(4+seed*3,0),gemMats[Math.floor(seed*gemMats.length)],
            p.x-WORLD_WIDTH/2+nx*side*sign,h+19+seed*22,p.y-WORLD_HEIGHT/2+ny*side*sign);
          gem.rotation.set(seed*1.7,seed*4,sign*.3);
        }
        if(i%68===13){
          const gem=add(cave,new T.OctahedronGeometry(6,0),gemMats[1],
            p.x-WORLD_WIDTH/2+nx*10,h+roofHeight-10,p.y-WORLD_HEIGHT/2+ny*10);
          gem.rotation.set(.5,seed*3,.8);
        }
      }
      cave.add(new T.HemisphereLight(0x9bdfff,0x111820,.85));
      const caveGlow=new T.PointLight(0x4abfff,1.1,300,2);
      caveGlow.position.set(0,12,0);cave.add(caveGlow);
      cave.visible=false;world.userData.cave=cave;
    }else world.userData.cave=null;
  }
  function resize(){const r=canvas.getBoundingClientRect(),w=Math.max(1,r.width||1000),h=Math.max(1,r.height||650);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
  addEventListener("resize",resize);if(window.ResizeObserver)new ResizeObserver(resize).observe(canvas);
  const camPos=new T.Vector3(),camGoal=new T.Vector3(),look=new T.Vector3(),lookGoal=new T.Vector3(),fwd=new T.Vector3();
  let miniCache=null,miniFrame=0;
  function drawMiniMap3D(player,inCave){
    if(!miniCtx||!miniMap||!activeTrack||(++miniFrame%3)!==0)return;
    const c=miniCtx,w=miniMap.width,h=miniMap.height,pad=9;
    const points=inCave&&activeTrack.underground?activeTrack.underground.samples:activeTrack.samples;
    if(!miniCache||miniCache.track!==activeTrack||miniCache.inCave!==inCave){
      const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
      const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
      const scale=Math.min((w-pad*2)/Math.max(1,maxX-minX),(h-pad*2)/Math.max(1,maxY-minY));
      const ox=(w-(maxX-minX)*scale)/2-minX*scale,oy=(h-(maxY-minY)*scale)/2-minY*scale;
      miniCache={track:activeTrack,inCave,coords:points.map(p=>({x:ox+p.x*scale,y:oy+p.y*scale})),ox,oy,scale};
    }
    const {coords,ox,oy,scale}=miniCache;
    c.clearRect(0,0,w,h);c.fillStyle="rgba(5,12,25,.92)";c.fillRect(0,0,w,h);
    c.strokeStyle=activeTrack.accent||"#00eaff";c.lineWidth=1.5;c.strokeRect(.75,.75,w-1.5,h-1.5);
    c.beginPath();coords.forEach((p,i)=>{if(i)c.lineTo(p.x,p.y);else c.moveTo(p.x,p.y);});
    if(!inCave)c.closePath();c.strokeStyle=inCave?(activeTrack.accent||"#00eaff"):"#9baabb";c.lineWidth=5;c.lineJoin="round";c.lineCap="round";c.stroke();
    c.strokeStyle=inCave?"#e3ebff":"#38495c";c.lineWidth=2.5;c.stroke();
    for(const id of Object.keys(cars)){const car=cars[id];if(((car.layer==="underground")!==inCave))continue;
      c.beginPath();c.arc(ox+car.x*scale,oy+car.y*scale,id===myId?4:3,0,Math.PI*2);c.fillStyle=car.color||"#fff";c.fill();
      if(id===myId){c.strokeStyle="#fff";c.lineWidth=1.2;c.stroke();}
    }
    c.fillStyle="#eaf7ff";c.font="bold 9px Arial";c.fillText(inCave?"CAVE":"TRACK",7,11);
  }
  function draw3D(){
    if(!activeTrack||!renderer){fallback?.();return;}
    if(built!==activeTrack)build(activeTrack);
    const player=cars[myId]||Object.values(cars)[0],now=performance.now(),dt=Math.min(.06,(now-last)/1000);last=now;
    const inCave=!!(player&&player.layer==="underground"&&activeTrack.underground);
    for(const child of world.children)if(child!==world.userData.cave)child.visible=!inCave;
    if(world.userData.cave)world.userData.cave.visible=inCave;
    for(const id of Object.keys(cars)){
      const c=cars[id];let m=models.get(id);if(!m){m=carModel(c);models.set(id,m);}
      const cave=c.layer==="underground"&&!!activeTrack.underground;
      const tunnel=activeTrack.underground;
      let caveProgress=Number(c.tunnelProgress);
      if(cave&&(!Number.isFinite(caveProgress)||caveProgress<0||caveProgress>=tunnel.samples.length)){
        let nearest=0,best=Infinity;
        for(let i=0;i<tunnel.samples.length;i++){const p=tunnel.samples[i],d=(p.x-c.x)**2+(p.y-c.y)**2;if(d<best){best=d;nearest=i;}}
        caveProgress=nearest;
      }
      const caveY=cave&&world.userData.cave?.userData.heightAt?world.userData.cave.userData.heightAt(caveProgress||0):0;
      const surfaceIndex=cave?0:nearestTrackIndex(c.x,c.y);
      const surfaceLevel=activeTrack.elevationProfile?.[surfaceIndex]??(Number(activeTrack.elevation)||0);
      m.position.set(c.x-WORLD_WIDTH/2,(cave?caveY:surfaceLevel)+(c.airHeight||0),c.y-WORLD_HEIGHT/2);
      m.rotation.y=-c.a;m.userData.flames.forEach(f=>f.visible=c.nitroTimer>0);
      m.visible=id===myId||((c.layer==="underground")===inCave);
    }
    for(const [id,m] of models)if(!cars[id]){world.remove(m);models.delete(id);}
    for(const item of coins){item.mesh.visible=!inCave&&item.src.active;item.mesh.rotation.y+=dt*1.8;}
    if(player){
      fwd.set(Math.sin(player.a),0,-Math.cos(player.a)).normalize();
      const playerIndex=inCave?0:nearestTrackIndex(player.x,player.y);
      const level=inCave&&world.userData.cave?.userData.heightAt?world.userData.cave.userData.heightAt(player.tunnelProgress||0):(activeTrack.elevationProfile?.[playerIndex]??(Number(activeTrack.elevation)||0));
      if(inCave){
        // Follow the tunnel's local direction rather than the car's smoothed
        // heading, which can point the chase camera through a nearby wall.
        const tunnel=activeTrack.underground.samples;
        const pi=Math.max(0,Math.min(tunnel.length-1,Math.round(Number(player.tunnelProgress)||0)));
        const a=tunnel[Math.max(0,pi-2)],b=tunnel[Math.min(tunnel.length-1,pi+2)];
        let tx=b.x-a.x,ty=b.y-a.y,tl=Math.hypot(tx,ty)||1;tx/=tl;ty/=tl;
        // Tunnel samples are stored in driving order. Keep that direction
        // fixed: flipping it against the car's instantaneous heading can
        // swap the chase camera to the front during turns or heading jitter.
        // A little more headroom and a wider chase distance reduce the
        // cramped, zoomed-in feeling beneath the taller cave roof.
        const back=58,forward=34;
        camGoal.set(player.x-WORLD_WIDTH/2-tx*back,level+36,player.y-WORLD_HEIGHT/2-ty*back);
        lookGoal.set(player.x-WORLD_WIDTH/2+tx*forward,level+8,player.y-WORLD_HEIGHT/2+ty*forward);
      }else{
        const cameraLift=76,followDistance=122;
        camGoal.set(player.x-WORLD_WIDTH/2,level+cameraLift,player.y-WORLD_HEIGHT/2).addScaledVector(fwd,-followDistance);
        lookGoal.set(player.x-WORLD_WIDTH/2,level+6,player.y-WORLD_HEIGHT/2).addScaledVector(fwd,48);
      }
      if(!cameraReady){camPos.copy(camGoal);look.copy(lookGoal);cameraReady=true;}
      else {
        // A slower exponential follow removes the abrupt chase-camera snap.
        camPos.lerp(camGoal,1-Math.exp(-dt*14));
        look.lerp(lookGoal,1-Math.exp(-dt*18));
      }
      camera.position.copy(camPos);camera.lookAt(look);
    }
    drawMiniMap3D(player,inCave);
    if(typeof updateFinishPanel==="function")updateFinishPanel();
    renderer.render(scene,camera);
  }
  window.draw=draw3D;resize();
  console.info("Neon Racers 3D renderer initialized");
})();