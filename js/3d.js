/* Neon Racers 3D renderer.
   The original 2D simulation remains the source of truth for physics,
   checkpoints and multiplayer. This layer turns its track coordinates into
   a lightweight Three.js world. */
(function(){
  "use strict";
  let renderer=null,scene=null,camera=null,worldRoot=null,carMeshes=new Map();
  let builtTrack=null,builtLayer=null,lastWidth=0,lastHeight=0;
  let canvas=null,failed=false;

  const color=value=>new THREE.Color(value||"#334155");
  function makeMaterial(value,roughness=0.88,emissive=null){
    return new THREE.MeshStandardMaterial({
      color:color(value),roughness,
      emissive:emissive||"#000000",
      emissiveIntensity:emissive?0.35:0
    });
  }
  function ensureRenderer(){
    if(renderer||failed)return !!renderer;
    canvas=document.getElementById("game3d");
    if(!canvas||!window.THREE){failed=true;return false;}
    try{
      renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"high-performance"});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
      renderer.setSize(1000,650,false);
      renderer.shadowMap.enabled=false;
      renderer.outputColorSpace=THREE.SRGBColorSpace;
      scene=new THREE.Scene();
      scene.background=new THREE.Color("#101b2c");
      scene.fog=new THREE.Fog("#101b2c",450,1900);
      camera=new THREE.PerspectiveCamera(67,1000/650,0.5,2600);
      scene.add(new THREE.HemisphereLight("#d9efff","#263344",2.0));
      const sun=new THREE.DirectionalLight("#ffffff",2.1);
      sun.position.set(-180,300,120);scene.add(sun);
      worldRoot=new THREE.Group();scene.add(worldRoot);
      return true;
    }catch(error){
      console.warn("3D renderer unavailable; using classic view.",error);
      failed=true;
      if(canvas)canvas.style.display="none";
      const old=document.getElementById("game");if(old)old.style.display="block";
      return false;
    }
  }
  function addRoad(samples,width,roadColor,borderColor,accent,baseY,levels){
    if(!samples||samples.length<2)return;
    const positions=[],indices=[],uv=[];
    const count=samples.length;
    for(let i=0;i<count;i++){
      const p=samples[i],before=samples[(i-1+count)%count],after=samples[(i+1)%count];
      let tx=after.x-before.x,tz=after.y-before.y,len=Math.hypot(tx,tz)||1;
      tx/=len;tz/=len;
      const nx=-tz,nz=tx;
      const y=baseY+(levels?levels[i]||0:0);
      const half=width/2;
      positions.push(p.x+nx*half,y,p.y+nz*half,p.x-nx*half,y,p.y-nz*half);
      uv.push(i/count,0,i/count,1);
      if(i<count-1){
        const a=i*2,b=a+1,c=a+2,d=a+3;
        indices.push(a,b,c,b,d,c);
      }else if(samples.length>2){
        const a=i*2,b=a+1;
        indices.push(a,b,0,b,1,0);
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const road=new THREE.Mesh(geometry,makeMaterial(roadColor,0.96));
    road.position.y=0.08;worldRoot.add(road);
    // Raised edge strips make the road read clearly in perspective.
    const edgeMat=makeMaterial(borderColor,0.72,accent);
    for(const side of [-1,1]){
      const points=[];
      for(let i=0;i<count;i++){
        const p=samples[i],before=samples[(i-1+count)%count],after=samples[(i+1)%count];
        let tx=after.x-before.x,tz=after.y-before.y,len=Math.hypot(tx,tz)||1;tx/=len;tz/=len;
        const nx=-tz,nz=tx,level=baseY+(levels?levels[i]||0:0);
        points.push(new THREE.Vector3(p.x+nx*(width/2)*side,level+0.9,p.y+nz*(width/2)*side));
      }
      const rail=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),Math.max(24,points.length),1.25,5,false),edgeMat);
      worldRoot.add(rail);
    }
    // Dashed centre markings.
    const dashMat=new THREE.MeshBasicMaterial({color:color(accent),transparent:true,opacity:0.72});
    for(let i=0;i<count;i+=12){
      const p=samples[i],q=samples[Math.min(count-1,i+5)];
      const dx=q.x-p.x,dz=q.y-p.y;
      const dash=new THREE.Mesh(new THREE.BoxGeometry(1.2,0.12,Math.max(4,Math.hypot(dx,dz))),dashMat);
      dash.position.set((p.x+q.x)/2,baseY+0.35,(p.y+q.y)/2);
      dash.rotation.y=-Math.atan2(dx,dz);worldRoot.add(dash);
    }
  }
  function makeCarMesh(car){
    const group=new THREE.Group();
    const bodyMat=makeMaterial(car.color,0.34);
    const dark=makeMaterial("#101722",0.7);
    const glass=makeMaterial("#a9eaff",0.22);
    const body=new THREE.Mesh(new THREE.BoxGeometry(13,3.2,23),bodyMat);
    body.position.y=3.1;group.add(body);
    const hood=new THREE.Mesh(new THREE.BoxGeometry(11.5,1.25,7),bodyMat);
    hood.position.set(0,4.25,-6.8);group.add(hood);
    const cabin=new THREE.Mesh(new THREE.BoxGeometry(9.2,3.1,9.2),glass);
    cabin.position.set(0,5.25,2);group.add(cabin);
    const roof=new THREE.Mesh(new THREE.BoxGeometry(9.5,0.7,7),bodyMat);
    roof.position.set(0,7,2);group.add(roof);
    for(const x of [-6.9,6.9])for(const z of [-7,7]){
      const wheel=new THREE.Mesh(new THREE.CylinderGeometry(2.4,2.4,2.1,10),dark);
      wheel.rotation.z=Math.PI/2;wheel.position.set(x,2.1,z);group.add(wheel);
    }
    const glow=new THREE.PointLight(car.color,1.5,42);glow.position.set(0,4,0);group.add(glow);
    group.userData.carId=car.id;worldRoot.add(group);return group;
  }
  function addScenery(track,samples){
    const grass=makeMaterial(track.grass||"#263b35",1);
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(3600,3600),grass);
    ground.rotation.x=-Math.PI/2;ground.position.y=-1.1;worldRoot.add(ground);
    const decoration=track.decorations||[];
    const trunkMat=makeMaterial(track.kind==="snow"?"#66594d":"#59432f");
    const leafMat=makeMaterial(track.kind==="snow"?"#d5efff":track.kind==="volcano"?"#30242b":"#176b4d");
    for(let i=0;i<decoration.length;i++){
      const d=decoration[i],height=Math.max(9,(d.size||1)*17);
      const trunk=new THREE.Mesh(new THREE.CylinderGeometry(1.5,2.4,height*.52,6),trunkMat);
      trunk.position.set(d.x,height*.26,d.y);worldRoot.add(trunk);
      const crown=new THREE.Mesh(new THREE.ConeGeometry(height*.34,height*.72,7),leafMat);
      crown.position.set(d.x,height*.78,d.y);worldRoot.add(crown);
    }
    const obstacleMat=makeMaterial("#f08a3c");
    for(const o of track.obstacles||[]){
      const mesh=new THREE.Mesh(o.type==="barrier"?new THREE.BoxGeometry(24,9,7):new THREE.ConeGeometry(5,13,7),o.type==="barrier"?makeMaterial("#e9e9ee"):obstacleMat);
      mesh.position.set(o.x,6.5,o.y);worldRoot.add(mesh);
    }
  }
  function buildWorld(){
    if(!activeTrack||!ensureRenderer())return;
    while(worldRoot.children.length){
      const child=worldRoot.children.pop();worldRoot.remove(child);
      child.geometry?.dispose();
      if(Array.isArray(child.material))child.material.forEach(m=>m.dispose());else child.material?.dispose();
    }
    carMeshes.clear();
    const player=cars[myId],inTunnel=player?.layer==="underground"&&activeTrack.underground;
    const tunnel=inTunnel?activeTrack.underground:null;
    const samples=tunnel?tunnel.samples:activeTrack.samples;
    const levels=[];
    if(tunnel){
      for(let i=0;i<samples.length;i++){
        let elevation=-5;
        for(const crossing of tunnel.crossings||[]){
          if(i>=crossing.lowerRange[0]&&i<=crossing.lowerRange[1])elevation=-7;
          if(i>=crossing.upperRange[0]&&i<=crossing.upperRange[1])elevation=-1;
        }
        levels.push(elevation);
      }
    }
    const bg=tunnel?(tunnel.kind==="snow"?"#14243a":"#17231c"):(activeTrack.grass||"#233b34");
    scene.background=new THREE.Color(bg);
    scene.fog.color=new THREE.Color(bg);
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(3600,3600),makeMaterial(bg,1));
    ground.rotation.x=-Math.PI/2;ground.position.y=-9;worldRoot.add(ground);
    addRoad(samples,tunnel?tunnel.width:activeTrack.roadWidth,activeTrack.road,activeTrack.border,activeTrack.accent,tunnel?-5:0,levels);
    if(!tunnel)addScenery(activeTrack,samples);
    builtTrack=activeTrack;builtLayer=tunnel?"underground":"surface";
  }
  function resize(){
    if(!renderer||!canvas)return;
    const rect=canvas.getBoundingClientRect();
    const w=Math.max(1,Math.round(rect.width||1000)),h=Math.max(1,Math.round(w*0.65));
    if(w!==lastWidth||h!==lastHeight){
      lastWidth=w;lastHeight=h;renderer.setSize(w,h,false);
      camera.aspect=w/h;camera.updateProjectionMatrix();
    }
  }
  function render(){
    if(!ensureRenderer())return;
    const player=cars[myId];if(!player||!activeTrack)return;
    const layer=player.layer==="underground"&&activeTrack.underground?"underground":"surface";
    if(builtTrack!==activeTrack||builtLayer!==layer)buildWorld();
    resize();
    const angle=player.a||0;
    const forwardX=Math.sin(angle),forwardZ=-Math.cos(angle);
    const carY=layer==="underground"?-5:0;
    const cameraDistance=layer==="underground"?78:92;
    const target=new THREE.Vector3(player.x+forwardX*28,carY+9,player.y+forwardZ*28);
    camera.position.set(player.x-forwardX*cameraDistance,carY+42,player.y-forwardZ*cameraDistance);
    camera.lookAt(target);
    camera.fov=64+Math.min(8,Math.abs(player.v||0)*0.7);camera.updateProjectionMatrix();
    for(const id of Object.keys(cars)){
      const car=cars[id];
      if((car.layer==="underground")!==(layer==="underground"))continue;
      let mesh=carMeshes.get(id);
      if(!mesh){mesh=makeCarMesh(car);carMeshes.set(id,mesh);}
      mesh.visible=true;mesh.position.set(car.x,carY+(car.airHeight||0),car.y);
      mesh.rotation.y=-(car.a||0);
      mesh.scale.setScalar(id===myId?1:0.94);
    }
    for(const [id,mesh] of carMeshes)if(!cars[id]||(cars[id].layer==="underground")!==(layer==="underground"))mesh.visible=false;
    renderer.render(scene,camera);
  }
  window.render3DFrame=render;
})();
