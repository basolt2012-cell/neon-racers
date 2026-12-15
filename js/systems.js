/* ======================================================
   7. MENU AND MULTIPLAYER
====================================================== */

function setStatus(text) {
  document.getElementById("status").textContent=text;
}

function createPeerConnection(id) {
  const options=window.NEON_PEER_SERVER||{};
  const configured=!!(options.host&&options.host!=="YOUR-SERVICE.onrender.com");
  const peerOptions=configured?options:{};
  return id?new Peer(id,peerOptions):new Peer(peerOptions);
}

async function stopRoomDiscovery() {
  roomDiscoveryRun++;
  if(directoryPeer) {
    try { directoryPeer.destroy(); } catch(error) {}
    directoryPeer=null;
  }
}

function openSoloTrackPicker() {
  closeMultiplayerLobby();
  document.getElementById("soloTrackPicker").style.display="block";
  document.getElementById("mapEditor").style.display="none";
  document.getElementById("soloModeButton").style.display="none";
  document.getElementById("multiplayerModeButton").style.display="none";
  document.getElementById("mapInfo").textContent="Choose a circuit, then start your solo race.";
}

function openMultiplayerLobby() {
  document.getElementById("soloTrackPicker").style.display="none";
  document.getElementById("soloModeButton").style.display="inline-block";
  document.getElementById("multiplayerModeButton").style.display="inline-block";
  document.getElementById("multiplayerLobby").style.display="block";
  refreshRoomList();
  if(roomRefreshTimer) clearInterval(roomRefreshTimer);
  roomRefreshTimer=setInterval(()=>{
    if(document.getElementById("multiplayerLobby").style.display!=="none") refreshRoomList();
  },15000);
}

function closeMultiplayerLobby() {
  document.getElementById("multiplayerLobby").style.display="none";
  if(roomRefreshTimer) {
    clearInterval(roomRefreshTimer);
    roomRefreshTimer=null;
  }
  stopRoomDiscovery();
}

function showRoomDiscoveryUnavailable(error) {
  const status=document.getElementById("roomBrowserStatus");
  const list=document.getElementById("publicRoomList");
  status.textContent="The PeerJS room-list feature is not enabled for this Cloud server yet. You can still create rooms and join using a six-digit code.";
  list.textContent="";
  const note=document.createElement("p");
  note.className="small";
  note.textContent="No Firebase account is needed. PeerJS must enable peer listing for the Cloud key before public rooms can be discovered.";
  list.appendChild(note);
  if(error) console.warn("PeerJS public room discovery:",error);
}

function refreshRoomList() {
  const status=document.getElementById("roomBrowserStatus");
  const list=document.getElementById("publicRoomList");
  status.textContent="Searching for active public rooms...";
  list.innerHTML='<p class="small">Checking the PeerJS room directory...</p>';

  stopRoomDiscovery();
  const run=roomDiscoveryRun;
  directoryPeer=createPeerConnection();

  directoryPeer.on("open",()=>{
    if(run!==roomDiscoveryRun) return;
    if(typeof directoryPeer.listAllPeers!=="function") {
      showRoomDiscoveryUnavailable("listAllPeers is not available in this PeerJS version.");
      return;
    }

    try {
      directoryPeer.listAllPeers(peerIds=>{
        if(run!==roomDiscoveryRun) return;
        const codes=[...new Set((peerIds||[]).filter(id=>/^\d{6}$/.test(String(id))))];

        if(!codes.length) {
          status.textContent="No public rooms are active right now.";
          list.innerHTML='<p class="small">Create a public room, or join a room with its six-digit code.</p>';
          return;
        }

        const found=new Map();
        let pending=codes.length;
        let finished=false;

        const renderResults=()=>{
          if(finished) return;
          finished=true;
          const rooms=[...found.values()]
            .filter(room=>room.visibility==="public"&&Number(room.players)>0&&Number(room.players)<6)
            .sort((a,b)=>Number(b.players)-Number(a.players));
          renderPublicRooms(rooms);
          status.textContent=rooms.length
            ?"Active public rooms · refreshes automatically"
            :"No public rooms are active right now.";
        };

        const finishOne=()=>{
          pending--;
          if(pending<=0) renderResults();
        };

        const timeout=setTimeout(renderResults,6500);

        codes.forEach(code=>{
          let probe;
          try {
            probe=directoryPeer.connect(code,{reliable:true});
          } catch(error) {
            finishOne();
            return;
          }

          let answered=false;
          const done=()=>{
            if(answered) return;
            answered=true;
            finishOne();
          };

          probe.on("open",()=>{
            probe.send({type:"roomInfoRequest"});
          });

          probe.on("data",data=>{
            if(data&&data.type==="roomInfo"&&data.visibility==="public") {
              found.set(code,{
                code,
                visibility:data.visibility,
                players:Number(data.players)||1,
                track:Number(data.track)||0
              });
            }
            done();
            try { probe.close(); } catch(error) {}
          });

          probe.on("error",done);
          probe.on("close",done);
        });

        if(!codes.length) clearTimeout(timeout);
      });
    } catch(error) {
      showRoomDiscoveryUnavailable(error);
    }
  });

  directoryPeer.on("error",error=>{
    if(run!==roomDiscoveryRun) return;
    showRoomDiscoveryUnavailable(error);
  });
}

function renderPublicRooms(rooms) {
  const list=document.getElementById("publicRoomList");
  list.textContent="";

  if(!rooms.length) {
    const empty=document.createElement("p");
    empty.className="small";
    empty.textContent="No public rooms found. Create one or join with a code.";
    list.appendChild(empty);
    return;
  }

  for(const room of rooms) {
    const row=document.createElement("div");
    row.className="roomRow";

    const label=document.createElement("span");
    const mapName=trackDefinitions[room.track]?.name||"Unknown map";
    label.textContent=room.code+" · "+room.players+"/6 players · "+mapName;

    const join=document.createElement("button");
    join.textContent="Join";
    join.onclick=()=>{
      document.getElementById("roomInput").value=room.code;
      joinGame(room.code);
    };

    row.appendChild(label);
    row.appendChild(join);
    list.appendChild(row);
  }
}

let multiplayerVotes={};
let rouletteActive=false;

function renderMultiplayerMapChoices() {
  const root=document.getElementById("multiplayerMapChoices");
  if(!root)return;
  root.innerHTML="";
  trackDefinitions.forEach((track,index)=>{
    const choice=document.createElement("button");
    choice.type="button";
    choice.className="multiplayerMapChoice"+(multiplayerVotes[myId]===index?" selected":"");
    choice.innerHTML="<strong></strong><small></small>";
    choice.querySelector("strong").textContent=track.name+(track.isCustom?" ★":"");
    choice.querySelector("small").textContent=mapDescriptions[index]||(track.isCustom?"Custom circuit":"Arcade circuit");
    choice.disabled=rouletteActive||raceStarted;
    choice.addEventListener("click",()=>chooseMultiplayerMap(index));
    root.appendChild(choice);
  });
  updateMapVoteStatus();
}

function updateMapVoteStatus() {
  const status=document.getElementById("mapVoteStatus");
  if(!status)return;
  const total=Object.keys(cars).length;
  const voted=Object.keys(multiplayerVotes).filter(id=>cars[id]).length;
  status.textContent=(multiplayerVotes[myId]!==undefined?"Your choice: "+(trackDefinitions[multiplayerVotes[myId]]?.name||"Map")+". ":"Choose your map. ")+voted+"/"+total+" players have voted.";
  const start=document.getElementById("startRaceButton");
  if(start&&hostMode)start.disabled=rouletteActive||voted<total||total<1;
}

function chooseMultiplayerMap(index) {
  if(!Number.isInteger(index)||!trackDefinitions[index]||rouletteActive||raceStarted)return;
  multiplayerVotes[myId]=index;
  renderMultiplayerMapChoices();
  if(hostMode){
    for(const id in connections)if(connections[id]?.open)connections[id].send({type:"mapVotes",votes:multiplayerVotes});
  } else if(myConnection?.open) {
    myConnection.send({type:"mapVote",track:index});
  }
}

function runMapRoulette(finalTrack) {
  rouletteActive=true;
  const display=document.getElementById("mapRouletteDisplay");
  const choices=document.getElementById("multiplayerMapChoices");
  const start=document.getElementById("startRaceButton");
  if(start)start.disabled=true;
  if(choices)choices.querySelectorAll("button").forEach(button=>button.disabled=true);
  document.getElementById("preRaceTitle").textContent="MAP ROULETTE";
  const valid=Object.keys(multiplayerVotes).map(id=>multiplayerVotes[id]).filter(index=>Number.isInteger(index)&&trackDefinitions[index]);
  if(!valid.length)valid.push(finalTrack);
  let tick=0;
  const spin=setInterval(()=>{
    const index=valid[tick%valid.length];
    display.textContent="🎲 "+trackDefinitions[index].name+"...";
    tick++;
  },110);
  setTimeout(()=>{
    clearInterval(spin);
    display.textContent="🏁 SELECTED MAP: "+trackDefinitions[finalTrack].name;
    setTrack(finalTrack);
    for(const id in connections)if(connections[id]?.open)connections[id].send({type:"raceStarting"});
    beginRaceCountdown();
  },3000);
}

let roomCreationStartedAt=0;
let roomCreationTimer=null;

function showRoomCreationProgress() {
  const panel=document.getElementById("roomCreationProgress");
  const button=document.getElementById("createRoomButton");
  const title=document.getElementById("roomCreationTitle");
  const estimate=document.getElementById("roomCreationEstimate");
  const elapsedLabel=document.getElementById("roomCreationElapsed");
  const bar=document.getElementById("roomProgressBar");
  if(!panel)return;
  if(roomCreationTimer)clearInterval(roomCreationTimer);
  roomCreationStartedAt=Date.now();
  panel.hidden=false;
  if(button)button.disabled=true;
  title.textContent="Starting multiplayer server...";
  estimate.textContent="Estimated wait: about 30–60 seconds.";
  elapsedLabel.textContent="Waking the Render server and connecting...";
  bar.style.width="0%";
  roomCreationTimer=setInterval(()=>{
    const elapsed=Math.floor((Date.now()-roomCreationStartedAt)/1000);
    const remaining=Math.max(0,60-elapsed);
    bar.style.width=Math.min(96,(elapsed/60)*96)+"%";
    if(elapsed<60) {
      estimate.textContent="Estimated time remaining: about "+remaining+" seconds.";
      elapsedLabel.textContent="Still starting... ("+elapsed+" seconds elapsed)";
    } else {
      estimate.textContent="The server is taking longer than the usual 30–60 seconds.";
      elapsedLabel.textContent="Please keep this window open while the connection finishes.";
    }
  },1000);
}

function finishRoomCreationProgress() {
  if(roomCreationTimer) {
    clearInterval(roomCreationTimer);
    roomCreationTimer=null;
  }
  const panel=document.getElementById("roomCreationProgress");
  const button=document.getElementById("createRoomButton");
  if(panel)panel.hidden=true;
  if(button)button.disabled=false;
}

function hostGame() {
  showRoomCreationProgress();
  setTrack(0);
  multiplayerVotes={host:0};
  hostMode=true;
  soloMode=false;
  currentRoomVisibility=document.getElementById("roomVisibility").value;
  setStatus("Creating room...");

  const roomCode=String(Math.floor(100000+Math.random()*900000));
  currentRoomCode=roomCode;
  peer=createPeerConnection(roomCode);

  peer.on("open",id=>{
    finishRoomCreationProgress();
    myId="host";
    createInitialCar();
    document.getElementById("roomCode").textContent="ROOM CODE: "+id;
    closeMultiplayerLobby();
    startGame();
    setStatus(currentRoomVisibility==="public"
      ?"Public room created! Share the six-digit code. It can be listed when PeerJS Cloud discovery is enabled."
      :"Private room created! Share the six-digit code.");
  });

  peer.on("connection",conn=>{
    let joined=false;

    conn.on("data",data=>{
      if(data.type==="roomInfoRequest") {
        conn.send({
          type:"roomInfo",
          visibility:currentRoomVisibility,
          players:Object.keys(connections).length+1,
          track:selectedTrack
        });
        return;
      }

      if(data.type==="joinRequest") {
        if(joined) return;
        if(Object.keys(connections).length>=5) {
          conn.send({type:"roomFull"});
          conn.close();
          return;
        }

        joined=true;
        connections[conn.peer]=conn;
        const id=conn.peer;

        if(!cars[id]) {
          const slot=Object.keys(cars).length;
          cars[id]=makeCar(id,slot,COLORS[slot%COLORS.length]);
        }

        updatePreRacePanel();
        updateMapVoteStatus();
        conn.send({
          type:"welcome",
          id,
          track:selectedTrack,
          votes:multiplayerVotes,
          trackDefinition:selectedTrack>=9?trackDefinitions[selectedTrack]:null,
          roomCode:currentRoomCode,
          raceStarted
        });
        if(raceStarted) conn.send({type:"raceAlreadyStarted"});
        return;
      }

      if(data.type==="mapVote"&&Number.isInteger(data.track)&&trackDefinitions[data.track]) {
        multiplayerVotes[conn.peer]=data.track;
        for(const playerId in connections)if(connections[playerId]?.open)connections[playerId].send({type:"mapVotes",votes:multiplayerVotes});
        updateMapVoteStatus();
        renderMultiplayerMapChoices();
      }

      if(data.type==="input"&&cars[data.id]) {
        cars[data.id].input=data.input;
      }

      if(data.type==="raceStarting") {
        beginRaceCountdown();
      }
    });

    conn.on("close",()=>{
      if(joined) {
        delete cars[conn.peer];
        delete connections[conn.peer];
        delete multiplayerVotes[conn.peer];
        updatePreRacePanel();
        updateMapVoteStatus();
        renderMultiplayerMapChoices();
      }
    });
  });

  peer.on("error",err=>{
    finishRoomCreationProgress();
    if(err.type==="unavailable-id") {
      setStatus("That six-digit code is already in use. Try creating the room again.");
    } else {
      setStatus("Connection error: "+err.type);
    }
  });
}

function joinGame(codeOverride) {
  const code=(codeOverride||document.getElementById("roomInput").value).trim();
  if(!/^\d{6}$/.test(code)) {
    setStatus("Enter a valid six-digit room code.");
    return;
  }

  hostMode=false;
  soloMode=false;
  currentRoomCode=code;
  setStatus("Connecting...");
  peer=createPeerConnection();

  peer.on("open",()=>{
    myConnection=peer.connect(code,{reliable:true});

    myConnection.on("open",()=>{
      myConnection.send({type:"joinRequest"});
      setStatus("Connected to room. Joining race...");
    });

    myConnection.on("data",data=>{
      if(data.type==="welcome") {
        myId=data.id;
        multiplayerVotes=data.votes||{};
        if(data.trackDefinition) installRemoteTrack(data.track,data.trackDefinition);
        remoteTargets={};
        lastRemoteFrameTime=performance.now();
        setTrack(data.track);
        document.getElementById("roomCode").textContent="ROOM CODE: "+(data.roomCode||code);
        closeMultiplayerLobby();
        startGame();
        document.getElementById("multiplayerMapVoting").style.display="block";
        renderMultiplayerMapChoices();
        setStatus("Connected!");
        if(data.raceStarted) {
          raceStarted=true;
          document.getElementById("preRacePanel").style.display="none";
        }
      }

      if(data.type==="roomFull") {
        setStatus("That room is full (maximum 6 players).");
        myConnection.close();
      }

      if(data.type==="mapVotes") {
        multiplayerVotes=data.votes||{};
        renderMultiplayerMapChoices();
      }

      if(data.type==="rouletteStart") {
        multiplayerVotes=data.votes||multiplayerVotes;
        runMapRoulette(data.track);
      }

      if(data.type==="raceStarting") {
        beginRaceCountdown();
      }

      if(data.type==="raceAlreadyStarted") {
        raceStarted=true;
        countdownActive=false;
        document.getElementById("preRacePanel").style.display="none";
      }

      if(data.type==="trackChange") {
        cars={}; remoteTargets={};
        if(data.trackDefinition) installRemoteTrack(data.track,data.trackDefinition);
        setTrack(data.track);
        raceStarted=false;
        countdownActive=false;
        document.getElementById("finishPanel").style.display="none";
        document.getElementById("preRacePanel").style.display="block";
        document.getElementById("preRaceTitle").textContent="WAITING FOR HOST";
        document.getElementById("countdownDisplay").textContent="";
        updatePreRacePanel();
      }

      if(data.type==="state") {
        if(typeof data.track==="number"&&data.track!==selectedTrack) {
          cars={}; remoteTargets={};
          setTrack(data.track);
          document.getElementById("finishPanel").style.display="none";
        }
        receiveRemoteState(data.cars);
        if(data.coins&&activeTrack) activeTrack.coins=data.coins;
      }
    });

    myConnection.on("error",()=>{
      setStatus("Connection failed. Check the code and try again.");
    });

    myConnection.on("close",()=>{
      setStatus("Disconnected from the room.");
    });
  });

  peer.on("error",err=>{
    setStatus("Connection error: "+err.type);
  });
}

function soloGame() {
  setTrack(
    Number(document.getElementById("trackSelect").value)
  );

  cpuDifficulty=document.getElementById("cpuDifficulty").value;
  hostMode=false;
  soloMode=true;
  myId="player";

  createInitialCar();
  addSoloBots();

  startGame();
  beginRaceCountdown();
}

/* ======================================================
   8. START, PAUSE AND FULLSCREEN
====================================================== */

function startGame() {
  document.getElementById("menu").style.display="none";
  document.getElementById("soloTrackPicker").style.display="none";
  document.getElementById("gameArea").style.display="block";
  document.getElementById("preRacePanel").style.display="block";
  document.getElementById("startRaceButton").style.display=hostMode?"inline-block":"none";
  document.getElementById("multiplayerMapVoting").style.display=hostMode?"block":"none";
  document.getElementById("preRaceTitle").textContent=hostMode?"RACE LOBBY":soloMode?"GET READY!":"WAITING FOR HOST";
  paused=false;
  raceStarted=false;
  countdownActive=false;
  gameRunning=true;
  if(hostMode)renderMultiplayerMapChoices();
  updatePreRacePanel();
  requestAnimationFrame(gameLoop);
}

function updatePreRacePanel() {
  const panel=document.getElementById("preRacePanel");
  if(!panel||!gameRunning||raceStarted) return;
  const players=Object.keys(cars).length;
  const status=document.getElementById("preRaceStatus");
  const voting=document.getElementById("multiplayerMapVoting");
  if(hostMode||(!soloMode&&myId!=="player")) {
    if(voting)voting.style.display="block";
    status.textContent="Everyone chooses a map. Once all players have voted, the host spins the roulette.";
    updateMapVoteStatus();
  } else if(soloMode) {
    if(voting)voting.style.display="none";
    status.textContent="Get ready! The race starts in 5 seconds.";
  } else {
    if(voting)voting.style.display="none";
    status.textContent=countdownActive?"Race starting soon...":"Waiting for the host to start. Players in room: "+players+".";
  }
}

function beginRaceCountdown() {
  if(countdownActive||raceStarted) return;
  countdownActive=true;
  countdownUntil=performance.now()+5000;
  document.getElementById("preRaceTitle").textContent="GET READY!";
  document.getElementById("preRaceStatus").textContent="Race starts in 5 seconds...";
  document.getElementById("countdownDisplay").textContent="5";
}

function hostStartRace() {
  if(!hostMode||!gameRunning||raceStarted||countdownActive||rouletteActive)return;
  const playerIds=Object.keys(cars);
  const missing=playerIds.filter(id=>!Number.isInteger(multiplayerVotes[id]));
  if(missing.length) {
    document.getElementById("mapVoteStatus").textContent="Waiting for "+missing.length+" player"+(missing.length===1?"":"s")+" to choose a map.";
    return;
  }
  const votedMaps=playerIds.map(id=>multiplayerVotes[id]).filter(index=>Number.isInteger(index)&&trackDefinitions[index]);
  if(!votedMaps.length)return;
  const finalTrack=votedMaps[Math.floor(Math.random()*votedMaps.length)];
  rouletteActive=true;
  for(const id in connections)if(connections[id]?.open)connections[id].send({type:"rouletteStart",track:finalTrack,votes:multiplayerVotes});
  runMapRoulette(finalTrack);
}

function finishRaceCountdown() {
  if(raceStarted) return;
  raceStarted=true;
  countdownActive=false;
  const startedAt=performance.now();
  for(const id in cars) {
    cars[id].raceStartTime=startedAt;
    cars[id].lapStartTime=startedAt;
  }
  document.getElementById("preRacePanel").style.display="none";
  document.getElementById("countdownDisplay").textContent="";
  document.getElementById("startRaceButton").disabled=false;
}

function togglePause() {
  if(!gameRunning) return;
  paused=!paused;
}

async function toggleFullscreen() {
  const gameArea=document.getElementById("gameArea");

  try {
    if(!document.fullscreenElement) {
      if(gameArea.requestFullscreen) {
        await gameArea.requestFullscreen();
      } else {
        setStatus("Fullscreen is not supported.");
      }
    } else {
      await document.exitFullscreen();
    }
  } catch(error) {
    setStatus("Fullscreen could not be opened.");
  }
}

document.addEventListener("fullscreenchange",()=>{
  document.getElementById("fullscreenButton").textContent=
    document.fullscreenElement
      ?"Exit Fullscreen"
      :"Fullscreen";
});

function backToMenu() {
  gameRunning=false;
  closeMultiplayerLobby();

  if(document.fullscreenElement) {
    document.exitFullscreen().catch(()=>{});
  }

  if(peer) peer.destroy();

  peer=null;
  myConnection=null;
  connections={};
  cars={};
  currentRoomCode="";
  currentRoomVisibility="private";
  remoteTargets={};
  lastInputSend=0;
  lastRemoteFrameTime=performance.now();

  smoke=[];
  skidMarks=[];
  particles=[];
  keys={};

  document.getElementById("gameArea").style.display="none";
  document.getElementById("menu").style.display="block";
  document.getElementById("soloTrackPicker").style.display="none";
  document.getElementById("soloModeButton").style.display="inline-block";
  document.getElementById("multiplayerModeButton").style.display="inline-block";
  document.getElementById("roomCode").textContent="";
  document.getElementById("preRacePanel").style.display="none";
  raceStarted=false;
  countdownActive=false;

  setStatus("Ready to race!");
}

/* ======================================================
   9. CONTROLS
====================================================== */

const defaultControlBindings={
  up:"w",down:"s",left:"a",right:"d",
  drift:" ",nitro:"shift",reset:"r"
};
let controlBindings={...defaultControlBindings};
try {
  const savedBindings=JSON.parse(localStorage.getItem("neonRacersControls")||"null");
  if(savedBindings) {
    for(const action of Object.keys(defaultControlBindings)) {
      if(typeof savedBindings[action]==="string"&&savedBindings[action]) {
        controlBindings[action]=savedBindings[action];
      }
    }
  }
} catch(error) {}

const controlLabels={
  up:"Accelerate",down:"Brake / Reverse",left:"Turn left",right:"Turn right",
  drift:"Drift",nitro:"Nitro",reset:"Reset car"
};
let waitingForBinding=null;
function keyName(key) {
  const k=String(key).toLowerCase();
  if(k===" ") return "Space";
  if(k==="arrowup") return "↑";
  if(k==="arrowdown") return "↓";
  if(k==="arrowleft") return "←";
  if(k==="arrowright") return "→";
  return k.length===1?k.toUpperCase():k.replace("shift","Shift").replace("control","Ctrl").replace("alt","Alt");
}
function refreshBindingButtons() {
  document.querySelectorAll("[data-bind]").forEach(button=>{
    const action=button.dataset.bind;
    button.textContent=waitingForBinding===action
      ?"Press a key…":keyName(controlBindings[action]);
  });
}
document.querySelectorAll("[data-bind]").forEach(button=>{
  button.addEventListener("click",()=>{
    waitingForBinding=button.dataset.bind;
    document.getElementById("bindingStatus").textContent=
      "Press a key for "+controlLabels[waitingForBinding]+". Press Escape to cancel.";
    refreshBindingButtons();
  });
});
document.addEventListener("keydown",e=>{
  const k=e.key.toLowerCase();
  if(waitingForBinding) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if(k==="escape") {
      waitingForBinding=null;
      document.getElementById("bindingStatus").textContent="Rebinding cancelled.";
    } else {
      controlBindings[waitingForBinding]=k;
      try { localStorage.setItem("neonRacersControls",JSON.stringify(controlBindings)); } catch(error) {}
      document.getElementById("bindingStatus").textContent=
        controlLabels[waitingForBinding]+" is now "+keyName(k)+".";
      waitingForBinding=null;
    }
    refreshBindingButtons();
    return;
  }
  if(["arrowup","arrowdown","arrowleft","arrowright"," "].includes(k)) e.preventDefault();
  if(k==="p"&&!e.repeat&&gameRunning) togglePause();
  if(k==="f"&&!e.repeat) { e.preventDefault(); toggleFullscreen(); return; }
  keys[k]=true;
});
document.addEventListener("keyup",e=>{
  keys[e.key.toLowerCase()]=false;
});
document.querySelectorAll("[data-action]").forEach(button=>{
  const action=button.dataset.action;
  const setPressed=pressed=>{keys[controlBindings[action]]=pressed;};
  button.addEventListener("pointerdown",e=>{
    e.preventDefault();setPressed(true);button.setPointerCapture(e.pointerId);
  });
  button.addEventListener("pointerup",()=>setPressed(false));
  button.addEventListener("pointercancel",()=>setPressed(false));
  button.addEventListener("lostpointercapture",()=>setPressed(false));
});
refreshBindingButtons();

function getInput(id) {
  if(id===myId) {
    const down=action=>!!keys[controlBindings[action]];
    return {
      up:down("up"),down:down("down"),left:down("left"),
      right:down("right"),drift:down("drift"),
      nitro:down("nitro"),reset:down("reset")
    };
  }
  return cars[id]?.input||{};
}

/* ======================================================
   10. ROAD DETECTION
====================================================== */

function isOnRoad(x,y,layer="surface") {
  if(layer==="underground") {
    return !!activeTrack.underground&&distanceToOpenPath(x,y,activeTrack.underground.samples)<=activeTrack.underground.width/2+7;
  }
  if(activeTrack.underground&&activeTrack.underground.entrancePath?.length>1&&distanceToOpenPath(x,y,activeTrack.underground.entrancePath)<=activeTrack.underground.entranceWidth/2+7) return true;
  const roadIndex=nearestTrackIndex(x,y);
  const localRoadWidth=(activeTrack.roadWidthProfile?.[roadIndex]??activeTrack.roadWidth)*WORLD_SCALE;
  if(distanceToSamples(x,y,activeTrack.samples)<=localRoadWidth/2+7) return true;
  for(const shortcut of activeTrack.shortcuts||[]) {
    if(shortcut.active===false) continue;
    if(distanceToOpenPath(x,y,shortcut.points)<=shortcut.width/2+7) return true;
  }
  return false;
}

function checkCarRoad(car) {
  const fx=Math.sin(car.a),fy=-Math.cos(car.a);
  const sx=Math.cos(car.a),sy=Math.sin(car.a);
  // Match the visible 3D body (about 22 x 38 world units), not the
  // smaller legacy 2D collision box.
  const front=18,side=9.5;
  const points=[
    [car.x,car.y],
    [car.x+fx*front+sx*side,car.y+fy*front+sy*side],
    [car.x+fx*front-sx*side,car.y+fy*front-sy*side],
    [car.x-fx*front+sx*side,car.y-fy*front+sy*side],
    [car.x-fx*front-sx*side,car.y-fy*front-sy*side],
    [car.x+fx*front,car.y+fy*front],
    [car.x-fx*front,car.y-fy*front],
    [car.x+sx*side,car.y+sy*side],
    [car.x-sx*side,car.y-sy*side]
  ];
  let onRoad=0;
  for(const point of points) if(isOnRoad(point[0],point[1],car.layer||"surface")) onRoad++;
  // Require most of the car footprint to overlap the road; checking only
  // the corners made narrow bends and road edges behave inconsistently.
  return onRoad>=4 || isOnRoad(car.x,car.y,car.layer||"surface");
}

function nearestTrackIndex(x,y,samples=activeTrack.samples) {

  let best=Infinity;
  let index=0;

  for(let i=0;i<samples.length;i++) {
    const dx=samples[i].x-x;
    const dy=samples[i].y-y;
    const d=dx*dx+dy*dy;

    if(d<best) {
      best=d;
      index=i;
    }
  }

  return index;
}

// Keep the cave's sample lookup close to the car's known progress. At an
// over/under crossing, a global nearest-point search can jump to the other
// deck because both levels occupy almost the same screen coordinates.
function nearestTrackIndexNear(x,y,samples,expectedIndex=0,windowSize=48) {
  const start=Math.max(0,Math.floor(expectedIndex)-windowSize);
  const end=Math.min(samples.length-1,Math.floor(expectedIndex)+windowSize);
  let best=Infinity,index=start;
  for(let i=start;i<=end;i++) {
    const dx=samples[i].x-x,dy=samples[i].y-y;
    const distance=dx*dx+dy*dy;
    if(distance<best) {
      best=distance;
      index=i;
    }
  }
  return index;
}

/* ======================================================
   11. CHECKPOINT SYSTEM
====================================================== */

function crossedGate(gate,x0,y0,x1,y1) {
  const d0=
    (x0-gate.x)*gate.tx+
    (y0-gate.y)*gate.ty;

  const d1=
    (x1-gate.x)*gate.tx+
    (y1-gate.y)*gate.ty;

  if(!(d0<0&&d1>=0)) return false;

  const denominator=d1-d0;

  if(Math.abs(denominator)<0.0001) {
    return false;
  }

  const t=-d0/denominator;

  const crossX=x0+(x1-x0)*t;
  const crossY=y0+(y1-y0)*t;

  const lateral=
    (crossX-gate.x)*gate.nx+
    (crossY-gate.y)*gate.ny;

  return Math.abs(lateral)<=
    activeTrack.roadWidth/2+42;
}

function updateRaceGates(car,x0,y0,x1,y1) {
  const total=activeTrack.checkpointGates.length;

  if(car.nextCheckpoint<total) {
    const gate=
      activeTrack.checkpointGates[
        car.nextCheckpoint
      ];

    if(crossedGate(gate,x0,y0,x1,y1)) {
      car.nextCheckpoint++;
      car.lastCheckpointIndex=gate.index;

      addBurst(
        gate.x,gate.y,activeTrack.accent,9
      );
    }

    return;
  }

  if(
    car.nextCheckpoint===total&&
    crossedGate(activeTrack.finishGate,x0,y0,x1,y1)
  ) {
    completeLap(car);
  }
}

function updateUndergroundRaceGates(car,x0,y0,x1,y1) {
  const tunnel=activeTrack.underground;
  if(!tunnel)return;
  const gate=(tunnel.checkpointGates||[]).find(candidate=>candidate.checkpointIndex===car.nextCheckpoint);
  if(gate&&crossedGate(gate,x0,y0,x1,y1)) {
    car.nextCheckpoint++;
    car.lastCheckpointIndex=Math.min(activeTrack.samples.length-1,tunnel.exitIndex+3);
    addBurst(gate.x,gate.y,activeTrack.accent,12);
  }
}
function hitUndergroundRailing(car,oldX,oldY) {
  const tunnel=activeTrack.underground;
  if(!tunnel||!Array.isArray(tunnel.rails))return false;
  const radius=CAR_WIDTH/2+4;
  let nearest=null,nearestDistance=Infinity;

  const closestOnSegment=(x,y,a,b)=>{
    const dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy||1;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/len2));
    return {x:a.x+t*dx,y:a.y+t*dy};
  };

  const samples=tunnel.samples;
  // tunnelProgress is updated during movement immediately before collision.
  // Restrict checks to nearby segments; scanning the entire cave twice per
  // frame was needlessly expensive on lower-powered devices.
  const currentIndex=Math.max(0,Math.min(samples.length-2,Math.floor(car.tunnelProgress||0)));
  // The car advances only a small fraction of a sample per frame.
  // A tight local window prevents nearby switchbacks near the exit ramp
  // from being mistaken for the wall beside the car's current road segment.
  const first=Math.max(0,currentIndex-4);
  const last=Math.min(samples.length-2,currentIndex+4);
  const travelX=car.dx*(car.v<0?-1:1),travelY=car.dy*(car.v<0?-1:1);
  for(const rail of tunnel.rails) {
    for(let i=first;i<=last;i++) {
      const a=rail.points[i],b=rail.points[i+1];
      const centerA=samples[i],centerB=samples[i+1];
      if(!centerA||!centerB)continue;
      // At a stacked crossing, walls from the other deck are non-solid.
      let otherDeck=false;
      for(const c of tunnel.crossings||[]) {
        if(currentIndex>=c.lowerRange[0]&&currentIndex<=c.lowerRange[1]) {
          if(i>=c.upperRange[0]&&i<=c.upperRange[1])otherDeck=true;
        } else if(currentIndex>=c.upperRange[0]&&currentIndex<=c.upperRange[1]) {
          if(i>=c.lowerRange[0]&&i<=c.lowerRange[1])otherDeck=true;
        }
        if(otherDeck)break;
      }
      if(otherDeck)continue;
      // A wall is solid only beside the same local stretch of road. At a
      // self-crossing, ignore walls belonging to a different direction of track.
      const centerPoint=closestOnSegment(car.x,car.y,centerA,centerB);
      const centerDistance=Math.hypot(car.x-centerPoint.x,car.y-centerPoint.y);
      if(centerDistance>tunnel.width/2+CAR_WIDTH+3)continue;
      const tx=centerB.x-centerA.x,ty=centerB.y-centerA.y,tlen=Math.hypot(tx,ty)||1;
      const alignment=Math.abs((travelX*tx+travelY*ty)/tlen);
      if(alignment<0.52)continue;
      const point=closestOnSegment(car.x,car.y,a,b);
      const distance=Math.hypot(car.x-point.x,car.y-point.y);
      if(distance<nearestDistance)nearestDistance=distance,nearest={a,b,point,side:rail.side};
    }
  }

  if(!nearest||nearestDistance>=radius)return false;

  // The old position is normally still on the road side of the barrier.
  const oldClosest=closestOnSegment(oldX,oldY,nearest.a,nearest.b);
  let nx=oldX-oldClosest.x,ny=oldY-oldClosest.y;
  let normalLength=Math.hypot(nx,ny);
  if(normalLength<0.001) {
    const tx=nearest.b.x-nearest.a.x,ty=nearest.b.y-nearest.a.y;
    const length=Math.hypot(tx,ty)||1;
    nx=ty/length*nearest.side;
    ny=-tx/length*nearest.side;
    normalLength=1;
  }
  nx/=normalLength;ny/=normalLength;

  // Push the car back inside the rail and remove only its outward motion.
  car.x=nearest.point.x+nx*(radius+0.75);
  car.y=nearest.point.y+ny*(radius+0.75);
  const reverseSign=car.v<0?-1:1;
  const moveX=car.dx*reverseSign,moveY=car.dy*reverseSign;
  const intoRail=moveX*nx+moveY*ny;
  if(intoRail<0) {
    const vx=moveX-intoRail*nx,vy=moveY-intoRail*ny;
    const length=Math.hypot(vx,vy)||1;
    car.dx=vx/length*reverseSign;
    car.dy=vy/length*reverseSign;
  }
  return true;
}


function completeLap(car) {
  const now=performance.now();

  car.laps++;

  const lapTime=
    (now-car.lapStartTime)/1000;

  car.lastLapTime=lapTime;

  if(
    car.bestLapTime===0||
    lapTime<car.bestLapTime
  ) {
    car.bestLapTime=lapTime;
  }

  car.lapStartTime=now;
  car.nextCheckpoint=0;
  car.lastCheckpointIndex=3;

  addBurst(
    activeTrack.finishGate.x,
    activeTrack.finishGate.y,
    "#ffe44d",
    18
  );

  if(car.laps>=TOTAL_LAPS) {
    car.finished=true;
    car.finishedAt=now;

    car.totalTime=
      (now-car.raceStartTime)/1000;

    car.v=0;
  }
}

/* ======================================================
   12. AI OPPONENTS
====================================================== */

const BOT_DIFFICULTY_SETTINGS={
  easy:{maxSpeed:4.45,lookAhead:17,laneOffset:25,laneWobble:16,steerDeadZone:0.22,brakeAngle:0.92,brakeSpeed:3.9,driftAngle:0.72},
  normal:{maxSpeed:5.55,lookAhead:13,laneOffset:16,laneWobble:9,steerDeadZone:0.16,brakeAngle:0.98,brakeSpeed:4.8,driftAngle:0.55},
  hard:{maxSpeed:6.65,lookAhead:10,laneOffset:8,laneWobble:4,steerDeadZone:0.11,brakeAngle:1.04,brakeSpeed:5.6,driftAngle:0.42}
};

function getBotInput(car) {
  const track=activeTrack,samples=track.samples,count=samples.length;
  const settings=BOT_DIFFICULTY_SETTINGS[cpuDifficulty]||BOT_DIFFICULTY_SETTINGS.easy;
  const botNumber=Number((car.id.match(/\\d+/)||["1"])[0])||1;
  const lookAhead=Math.max(12,Math.floor(settings.lookAhead+Math.min(Math.max(car.v,0),5)));
  let targetBase=null,targetTangent=null,routeIndex=0;

  // Once inside the cave, follow its own ordered centerline. A global
  // surface-track lookup would pull the bot toward overlapping surface bends.
  if(car.layer==="underground"&&track.underground) {
    const cave=track.underground,cs=cave.samples;
    routeIndex=Math.max(0,Math.min(cs.length-1,Math.floor(car.tunnelProgress||0)));
    const targetIndex=Math.min(cs.length-1,routeIndex+lookAhead);
    targetBase=cs[targetIndex];
    const before=cs[Math.max(0,targetIndex-3)],after=cs[Math.min(cs.length-1,targetIndex+3)];
    targetTangent={x:after.x-before.x,y:after.y-before.y};
  } else {
    let index=Number.isInteger(car.botProgressIndex)?car.botProgressIndex:nearestTrackIndex(car.x,car.y);
    let best=index,bestDistance=Infinity;
    for(let offset=-16;offset<=Math.max(90,Math.floor(count*.2));offset++) {
      const i=(index+offset+count)%count,p=samples[i],d=(p.x-car.x)**2+(p.y-car.y)**2;
      if(d<bestDistance){bestDistance=d;best=i;}
    }
    if(bestDistance>(track.roadWidth*2.8)**2)best=nearestTrackIndex(car.x,car.y);
    car.botProgressIndex=best;
    routeIndex=best;

    // Follow the Y-branch into the cave when the entrance is nearby.
    const tunnel=track.underground;
    if(tunnel?.entrancePath?.length>1) {
      const first=tunnel.entrancePath[0];
      const pathDistance=distanceToOpenPath(car.x,car.y,tunnel.entrancePath);
      const startDistance=Math.hypot(car.x-first.x,car.y-first.y);
      if(pathDistance<track.roadWidth*1.75||startDistance<track.roadWidth*2.1) {
        let pi=0,pd=Infinity;
        for(let i=0;i<tunnel.entrancePath.length;i++){
          const p=tunnel.entrancePath[i],d=(p.x-car.x)**2+(p.y-car.y)**2;
          if(d<pd){pd=d;pi=i;}
        }
        const ti=Math.min(tunnel.entrancePath.length-1,pi+Math.max(5,Math.floor(lookAhead*.65)));
        targetBase=tunnel.entrancePath[ti];
        const before=tunnel.entrancePath[Math.max(0,ti-3)],after=tunnel.entrancePath[Math.min(tunnel.entrancePath.length-1,ti+3)];
        targetTangent={x:after.x-before.x,y:after.y-before.y};
      }
    }

    if(!targetBase) {
      // Reduce lane wandering so the full car stays clear of barriers and
      // obstacles, especially on narrow sections and at sharp corners.
      const before=samples[(best+lookAhead-3+count)%count];
      const targetIndex=(best+lookAhead)%count,target=samples[targetIndex];
      const after=samples[(targetIndex+3)%count];
      let tx=after.x-before.x,ty=after.y-before.y;
      const len=Math.hypot(tx,ty)||1;tx/=len;ty/=len;
      const lane=(botNumber%3-1)*Math.min(settings.laneOffset*.28,track.roadWidth*.055)
        +Math.sin(performance.now()/1700+botNumber*1.9)*Math.min(settings.laneWobble*.18,track.roadWidth*.025);
      targetBase={x:target.x-ty*lane,y:target.y+tx*lane};
      targetTangent={x:tx,y:ty};
    }
  }

  // Aim slightly away from an obstacle if it lies directly ahead on the
  // bot's projected line. Generated hazards sit near the road edge.
  if(car.layer!=="underground") {
    const tx=targetTangent.x,ty=targetTangent.y,nx=-ty,ny=tx;
    for(const obstacle of track.obstacles||[]) {
      const ahead=(obstacle.x-car.x)*tx+(obstacle.y-car.y)*ty;
      const side=(obstacle.x-car.x)*nx+(obstacle.y-car.y)*ny;
      if(ahead>0&&ahead<95&&Math.abs(side)<track.roadWidth*.42) {
        const evade=side>=0?-1:1;
        targetBase={x:targetBase.x+nx*evade*26,y:targetBase.y+ny*evade*26};
      }
    }
  }

  // Line up with the next jump ramp and hold enough speed to activate it.
  let approachingRamp=false;
  if(car.layer!=="underground") {
    let nearestRamp=null,nearestAhead=Infinity;
    for(const ramp of track.ramps||[]) {
      if(ramp.active===false)continue;
      const ahead=((ramp.index-routeIndex+count)%count);
      if(ahead<nearestAhead&&ahead<Math.max(lookAhead+34,58)){nearestAhead=ahead;nearestRamp=ramp;}
    }
    if(nearestRamp) {
      const d=Math.hypot(nearestRamp.x-car.x,nearestRamp.y-car.y);
      if(d<145) {
        approachingRamp=true;
        const blend=Math.max(0,Math.min(.82,(145-d)/100));
        targetBase={x:targetBase.x*(1-blend)+nearestRamp.x*blend,y:targetBase.y*(1-blend)+nearestRamp.y*blend};
      }
    }
  }

  const desired=Math.atan2(targetBase.x-car.x,-(targetBase.y-car.y));
  const error=normalizeAngle(desired-car.a),corner=Math.abs(error);
  const speedLimit=approachingRamp?Math.max(settings.maxSpeed,5.9):settings.maxSpeed;
  car.botStuckFrames=car.v<0.45?(car.botStuckFrames||0)+1:0;
  if(car.botStuckFrames>105){resetCarAtNearestPoint(car,car.botProgressIndex);car.botStuckFrames=0;}
  return {
    up:(corner<1.25&&car.v<speedLimit)||car.v<2.8||approachingRamp&&corner<.65&&car.v<5.9,
    down:corner>settings.brakeAngle&&car.v>settings.brakeSpeed,
    left:error<-.12,
    right:error>.12,
    drift:corner>settings.driftAngle+.18&&car.v>3.3&&car.onRoad,
    nitro:corner<.16&&car.v>3.5&&car.nitroCooldown<=0&&car.v<speedLimit&&!approachingRamp,
    reset:false
  };
}

/* ======================================================
   13. RESET CAR
====================================================== */

function resetCarAtCheckpoint(car) {
  const index=Number.isInteger(car.lastCheckpointIndex)?car.lastCheckpointIndex:3;
  resetCarAtNearestPoint(car,index);
}
function resetCarAtNearestPoint(car,preferredIndex=null) {
  const wasUnderground=car.layer==="underground";
  car.layer="surface";car.tunnelProgress=0;
  const samples=activeTrack.samples;
  const count=samples.length;
  const tunnelReturnIndex=wasUnderground&&activeTrack.underground
    ?Math.min(count-1,activeTrack.underground.exitIndex+3)
    :null;

  const index=Number.isInteger(preferredIndex)
    ?((preferredIndex%count)+count)%count
    :Number.isInteger(tunnelReturnIndex)
    ?tunnelReturnIndex
    :nearestTrackIndex(car.x,car.y);
  const p=samples[index];

  const before=samples[
    (index-2+count)%count
  ];

  const after=samples[
    (index+2)%count
  ];

  let tx=after.x-before.x;
  let ty=after.y-before.y;

  const len=Math.hypot(tx,ty)||1;

  tx/=len;
  ty/=len;

  car.x=p.x;
  car.y=p.y;

  car.a=Math.atan2(tx,-ty);

  car.dx=tx;
  car.dy=ty;

  car.v=0;
  car.airTimer=0;car.airHeight=0;car.rampCooldown=90;
  car.grassPenaltyTimer=0;
  car.onRoad=true;
}

/* ======================================================
   14. PICKUPS AND PARTICLES
====================================================== */

function addBurst(x,y,color,count) {
  for(let i=0;i<count;i++) {
    const angle=Math.random()*Math.PI*2;
    const speed=1+Math.random()*3;

    particles.push({
      x,y,
      vx:Math.cos(angle)*speed,
      vy:Math.sin(angle)*speed,
      life:25+Math.random()*15,
      color
    });
  }
}

function checkPickups(car) {
  for(const coin of activeTrack.coins) {
    if(!coin.active) continue;

    const d=Math.hypot(
      car.x-coin.x,
      car.y-coin.y
    );

    if(d<17) {
      coin.active=false;
      coin.timer=600;
      car.coins++;

      addBurst(
        coin.x,coin.y,"#ffe44d",8
      );
    }
  }

  // Each car tracks each pad independently. This is deliberately separate
  // from nitroCooldown, so manual nitro can be recharging without disabling pads.
  car.boostPadCooldowns=car.boostPadCooldowns||[];
  for(let i=0;i<activeTrack.boostPads.length;i++) {
    const pad=activeTrack.boostPads[i];
    if(car.boostPadCooldowns[i]>0) {
      car.boostPadCooldowns[i]--;
      continue;
    }
    const d=Math.hypot(car.x-pad.x,car.y-pad.y);
    if(d<Math.max(30,(Number(pad.width)||0)*.5)) {
      const power=Math.max(1,Math.min(10,Number(pad.power)||3));
      car.v=Math.min(NORMAL_TOP_SPEED+power,car.v+power*.7);
      car.padBoostTimer=Math.max(car.padBoostTimer||0,Math.round(35+power*12));
      car.boostPadCooldowns[i]=100;
      car.boostPadNotice=90;
      addBurst(car.x,car.y,"#54ffbd",24);
    }
  }
}

function updatePickups() {
  for(const coin of activeTrack.coins) {
    if(!coin.active) {
      coin.timer--;

      if(coin.timer<=0) {
        coin.active=true;
      }
    }
  }
}

/* ======================================================
   15. RESPONSIVE CAR PHYSICS

   Normal steering: faster response.
   Drift: stronger turning and sideways sliding.
====================================================== */

function updateCar(car,input) {
  if(!input) input={};

  if(car.finished) {
    car.v=0;
    return;
  }

  if(car.rampCooldown>0) car.rampCooldown--;
  if(car.enemyCooldown>0) car.enemyCooldown--;
  if(car.airTimer>0) {
    car.airTimer--;
    car.airHeight=Math.sin((1-car.airTimer/60)*Math.PI)*(Number(car.launchHeight)||38);
  } else {
    car.airHeight=0;
  }

  if(input.reset&&!car.resetWasDown) {
    resetCarAtCheckpoint(car);
  }

  car.resetWasDown=!!input.reset;

  const oldX=car.x;
  const oldY=car.y;
  const layerAtStart=car.layer||"surface";

  const wasOnRoad=car.onRoad;
  car.onRoad=car.airTimer>0?true:checkCarRoad(car);

  if(wasOnRoad&&!car.onRoad) {
    car.grassPenaltyTimer=150;
  }

  if(car.grassPenaltyTimer>0) {
    car.grassPenaltyTimer--;
  }

  // Nitro activation.
  if(
    input.nitro&&
    !car.nitroWasDown&&
    car.nitroCooldown<=0
  ) {
    car.nitroTimer=60;
    car.nitroCooldown=300;
  }

  car.nitroWasDown=!!input.nitro;

  // Slower normal acceleration.
  if(input.up&&car.v<NORMAL_TOP_SPEED) {
    const currentSpeed=Math.max(0,car.v);

    let acceleration=
      NORMAL_ACCELERATION/
      (
        1+
        Math.pow(currentSpeed/5.5,2)*0.75
      );

    if(!car.onRoad) {
      acceleration*=0.58;
    }

    if(car.grassPenaltyTimer>0) {
      acceleration*=0.72;
    }

    acceleration=Math.min(
      acceleration,
      NORMAL_TOP_SPEED-car.v
    );

    car.v+=acceleration;
  }

  // Braking.
  if(input.down) {
    if(car.v>0) {
      car.v=Math.max(0,car.v-0.16);
    } else {
      car.v=Math.max(-2.2,car.v-0.06);
    }
  }

  // Coasting.
  else if(!input.up) {
    car.v*=car.onRoad?0.998:0.992;
  }

  // Gradual nitro push towards target speed.
  if(car.nitroTimer>0&&car.v>=0) {
    const speedGap=NITRO_TARGET_SPEED-car.v;
    if(speedGap>0) car.v+=Math.min(NITRO_MAX_PUSH,speedGap*NITRO_RESPONSE);
  }
  // Booster pads have their own stronger acceleration curve, unaffected by
  // the manual nitro timer or cooldown.
  if(car.padBoostTimer>0&&car.v>=0) {
    const padSpeedGap=(NORMAL_TOP_SPEED+2.5)-car.v;
    if(padSpeedGap>0) car.v+=Math.min(.11,padSpeedGap*.055);
  }

  // Holding the accelerator on grass gradually bleeds speed.
  // Coasting off-road keeps its normal gentle grass drag.
  if(!car.onRoad&&input.up&&car.v>0) {
    car.v*=0.985;
    car.v=Math.min(car.v,6.0);
  }

  car.v=Math.max(-2.2,car.v);

  // Check whether Space is held.
  const drifting=
    input.drift&&Math.abs(car.v)>1;

  const steer=
    (input.left?-1:0)+
    (input.right?1:0);

  /*
    Smooth speed-dependent steering:
    the car remains steerable at low speeds
    and responds a little more at racing speeds.
  */

  const steeringPower=
    0.62+Math.min(Math.abs(car.v)/10,0.42);

  const turnSpeed=drifting
    ?DRIFT_TURN_SPEED
    :NORMAL_TURN_SPEED;

  car.a+=
    steer*
    turnSpeed*
    steeringPower*
    (car.v<0?-1:1);

  const forwardX=Math.sin(car.a);
  const forwardY=-Math.cos(car.a);

  let targetX=forwardX;
  let targetY=forwardY;

  // Drift slide angle stays strong for sharp corners.
  if(drifting&&steer!==0&&Math.abs(car.v)>2) {
    const slideAngle=car.a+steer*DRIFT_ANGLE;

    targetX=Math.sin(slideAngle);
    targetY=-Math.cos(slideAngle);
  }

  // Keep the original low drift grip.
  // Steering and drift grip stay exactly the same on road and grass.
  const grip=(drifting?DRIFT_GRIP:NORMAL_GRIP)*(activeTrack.lowGravity?0.9:1);

  car.dx+=(targetX-car.dx)*grip;
  car.dy+=(targetY-car.dy)*grip;

  const vectorLength=
    Math.hypot(car.dx,car.dy)||1;

  car.dx/=vectorLength;
  car.dy/=vectorLength;

  // Magnetic sections gently tug the car sideways; low-gravity tracks feel floatier.
  if(activeTrack.magnetic&&car.onRoad){
    const idx=nearestTrackIndex(car.x,car.y),samples=activeTrack.samples;
    const before=samples[(idx-2+samples.length)%samples.length],after=samples[(idx+2)%samples.length];
    const len=Math.hypot(after.x-before.x,after.y-before.y)||1;
    const polarity=Math.sin((idx/samples.length)*Math.PI*6)>=0?1:-1;
    car.dx+=-(after.y-before.y)/len*0.025*polarity;
    car.dy+=(after.x-before.x)/len*0.025*polarity;
    const dl=Math.hypot(car.dx,car.dy)||1;car.dx/=dl;car.dy/=dl;
  }

  // Movement: nitro does not multiply speed.
  car.x+=car.dx*car.v;
  car.y+=car.dy*car.v;

  car.x=Math.max(12,Math.min(WORLD_WIDTH-12,car.x));
  car.y=Math.max(12,Math.min(WORLD_HEIGHT-12,car.y));

  let layerChanged=false;
  const tunnel=activeTrack.underground;

  // Portal entry is based on actually reaching the cave opening, not on
  // the car's exact heading or a fragile nearest-path index. Check the
  // whole movement segment too, so fast cars cannot pass through between
  // frames without being detected.
  if(layerAtStart==="surface"&&tunnel) {
    const mouth=tunnel.entrancePath[tunnel.entrancePath.length-1];
    const portalRadius=tunnel.entranceWidth*0.76;
    const atPortal=Math.hypot(car.x-mouth.x,car.y-mouth.y)<=portalRadius;
    const crossedPortal=pointSegmentDistance(
      mouth.x,mouth.y,oldX,oldY,car.x,car.y
    )<=portalRadius;
    if((atPortal||crossedPortal)&&Math.abs(car.v)>0.25) {
      // The fork sits after the CP2 section; preserve normal ordering even
      // if the surface gate was narrowly missed on the way into the branch.
      car.nextCheckpoint=Math.max(car.nextCheckpoint,2);
      car.layer="underground";
      car.tunnelProgress=0;
      const first=tunnel.samples[0],next=tunnel.samples[3];
      const len=Math.hypot(next.x-first.x,next.y-first.y)||1;
      car.x=first.x;car.y=first.y;
      car.dx=(next.x-first.x)/len;car.dy=(next.y-first.y)/len;
      car.a=Math.atan2(car.dx,-car.dy);
      car.v=Math.max(Math.abs(car.v),2.0);
      layerChanged=true;
      addBurst(car.x,car.y,activeTrack.accent,26);
    }
  }

  // Rejoin the normal map near the end, just before its finish line.
  if(layerAtStart==="underground"&&tunnel&&car.layer==="underground") {
    const index=nearestTrackIndexNear(car.x,car.y,tunnel.samples,car.tunnelProgress||0,48);
    car.tunnelProgress=Math.max(car.tunnelProgress||0,index);
    const last=tunnel.samples.length-1,end=tunnel.samples[last];
    if(car.tunnelProgress>=last-4&&Math.hypot(car.x-end.x,car.y-end.y)<tunnel.width/2+34) {
      const before=activeTrack.samples[Math.max(0,tunnel.exitIndex+1)];
      const after=activeTrack.samples[Math.min(activeTrack.samples.length-1,tunnel.exitIndex+5)];
      const len=Math.hypot(after.x-before.x,after.y-before.y)||1;
      // The connector already brings the car onto the surface road. Change
      // its collision layer without moving its position, so there is no snap.
      car.layer="surface";car.tunnelProgress=0;
      car.dx=(after.x-before.x)/len;car.dy=(after.y-before.y)/len;
      car.a=Math.atan2(car.dx,-car.dy);
      car.v=Math.max(car.v,2.0);
      layerChanged=true;
      addBurst(car.x,car.y,activeTrack.accent,20);
    }
  }

  // Detect ramps across the whole movement step so fast cars cannot skip
  // the small trigger zone between frames. The ramp must be approached forward.
  if(car.airTimer<=0&&car.rampCooldown<=0&&car.onRoad&&car.v>2.0) {
    for(const ramp of activeTrack.ramps||[]) {
      if(ramp.active===false)continue;
      const moveDistance=pointSegmentDistance(ramp.x,ramp.y,oldX,oldY,car.x,car.y);
      const alignment=car.dx*ramp.tx+car.dy*ramp.ty;
      const rampIndex=nearestTrackIndex(ramp.x,ramp.y);
      const halfRoad=(activeTrack.roadWidthProfile?.[rampIndex]??activeTrack.roadWidth??116)*WORLD_SCALE*.48;
      const fromRamp=(oldX-ramp.x)*ramp.tx+(oldY-ramp.y)*ramp.ty;
      const toRamp=(car.x-ramp.x)*ramp.tx+(car.y-ramp.y)*ramp.ty;
      const crossedGate=fromRamp<=0&&toRamp>=0;
      const crossingT=Math.abs(toRamp-fromRamp)>0.0001?Math.max(0,Math.min(1,-fromRamp/(toRamp-fromRamp))):1;
      const crossingX=oldX+(car.x-oldX)*crossingT;
      const crossingY=oldY+(car.y-oldY)*crossingT;
      const lateral=Math.abs((crossingX-ramp.x)*ramp.nx+(crossingY-ramp.y)*ramp.ny);
      const nearGate=moveDistance<Math.max(48,halfRoad*.72)&&Math.abs(toRamp)<Math.max(18,car.v*1.5);
      if((crossedGate||nearGate)&&alignment>-0.15&&lateral<halfRoad+12) {
        car.airTimer=60;
        car.airHeight=0;
        car.launchHeight=Math.max(12,Math.min(120,Number(ramp.height)||38));
        car.rampCooldown=150;
        car.v=Math.min(NORMAL_TOP_SPEED+1.5,car.v+1.0);
        addBurst(car.x,car.y,activeTrack.accent,14);
        break;
      }
    }
  }

  // A gap is a real break in the road: only a launched car can cross it.
  if(car.layer!=="underground"&&(activeTrack.gaps||[]).length){
    const progressIndex=nearestTrackIndex(car.x,car.y);
    const gap=(activeTrack.gaps||[]).find(item=>progressIndex>=item.startIndex&&progressIndex<=item.endIndex);
    if(gap&&car.airTimer<=0){
      const fallX=car.x,fallY=car.y;
      resetCarAtCheckpoint(car);
      addBurst(fallX,fallY,"#ff9b54",18);
      return;
    }
  }

  if(car.obstacleCooldown>0) car.obstacleCooldown--;
  const airborne=car.airTimer>0;
  if(!layerChanged&&!airborne) {
    if(car.layer==="underground") {
      hitUndergroundRailing(car,oldX,oldY);
    } else if(!hitCornerRailing(car,oldX,oldY)&&!hitPlacedWall(car,oldX,oldY)&&(hitObstacle(car)||hitTrackEnemy(car))) {
      car.x=oldX;
      car.y=oldY;
    }
  }

  car.onRoad=airborne?true:checkCarRoad(car);

  if(!layerChanged) {
    if(car.layer==="underground") {
      updateUndergroundRaceGates(car,oldX,oldY,car.x,car.y);
    } else {
      updateRaceGates(car,oldX,oldY,car.x,car.y);
    }
    // Pickups and boost pads are checked on both surface and cave sections.
    checkPickups(car);
  }

  // Drift score and smoke.
  if(
    drifting&&
    car.onRoad&&
    Math.abs(car.v)>2.5
  ) {
    car.score+=Math.abs(car.v)*0.025;

    const rearX=car.x-Math.sin(car.a)*9;
    const rearY=car.y+Math.cos(car.a)*9;

    if(Math.random()<0.45) {
      smoke.push({
        x:rearX,
        y:rearY,
        life:24,
        size:4+Math.random()*4
      });
    }

    if(Math.random()<0.65) {
      skidMarks.push({
        x:rearX-Math.cos(car.a)*5,
        y:rearY-Math.sin(car.a)*5,
        life:90
      });

      skidMarks.push({
        x:rearX+Math.cos(car.a)*5,
        y:rearY+Math.sin(car.a)*5,
        life:90
      });
    }
  }

  // Grass dust.
  if(!car.onRoad&&Math.random()<0.2) {
    particles.push({
      x:car.x,
      y:car.y,
      vx:(Math.random()-0.5)*1.5,
      vy:(Math.random()-0.5)*1.5,
      life:22,
      color:"#c2a16a"
    });
  }

  if(car.nitroTimer>0) car.nitroTimer--;
  if(car.padBoostTimer>0) car.padBoostTimer--;
  if(car.boostPadNotice>0) car.boostPadNotice--;
  if(car.nitroCooldown>0) car.nitroCooldown--;
}

/* ======================================================
   16. CAR COLLISIONS
====================================================== */

function resolveCarCollisions() {
  const list=Object.values(cars);

  for(let i=0;i<list.length;i++) {
    for(let j=i+1;j<list.length;j++) {
      const a=list[i];
      const b=list[j];

      if(a.finished&&b.finished) continue;

      let dx=b.x-a.x;
      let dy=b.y-a.y;

      let distance=Math.hypot(dx,dy);

      const minimum=22;

      if(distance>=minimum) continue;

      if(distance<0.001) {
        dx=1;
        dy=0;
        distance=1;
      }

      const nx=dx/distance;
      const ny=dy/distance;

      const overlap=minimum-distance;
      const push=overlap*0.52;

      a.x-=nx*push;
      a.y-=ny*push;

      b.x+=nx*push;
      b.y+=ny*push;

      a.v*=0.985;
      b.v*=0.985;

      a.a-=0.012;
      b.a+=0.012;
    }
  }
}

/* ======================================================
   17. RACE ORDER
====================================================== */

function raceProgress(car) {
  return (
    car.laps*
    (activeTrack.checkpointGates.length+1)+
    car.nextCheckpoint
  );
}

function getLeaderboard() {
  return Object.values(cars).sort((a,b)=>{
    if(a.finished&&b.finished) {
      return a.finishedAt-b.finishedAt;
    }

    if(a.finished) return -1;
    if(b.finished) return 1;

    return raceProgress(b)-raceProgress(a);
  });
}

function updateLeaderboard() {
  const list=getLeaderboard();

  const rows=list.map((car,index)=>{
    const name=car.id===myId
      ?"YOU"
      :car.isBot
      ?"CPU "+car.id.slice(-1)
      :"RACER";

    const lap=Math.min(car.laps+1,TOTAL_LAPS);

    const status=car.finished
      ?"FINISHED"
      :`Lap ${lap}/${TOTAL_LAPS}`;

    return `
      <div>
        ${index+1}.
        <span style="color:${car.color}">
          ${name}
        </span>
        - ${status}
        - ${car.coins} coins
      </div>
    `;
  });

  document.getElementById("leaderRows").innerHTML=
    rows.join("");
}

/* ======================================================
   18. PARTICLES
====================================================== */

function updateParticles() {
  for(const p of particles) {
    p.x+=p.vx;
    p.y+=p.vy;

    p.vx*=0.96;
    p.vy*=0.96;

    p.life--;
  }

  particles=particles.filter(p=>p.life>0);

  for(const s of smoke) s.life--;
  smoke=smoke.filter(s=>s.life>0);

  for(const s of skidMarks) s.life--;
  skidMarks=skidMarks.filter(s=>s.life>0);
}

/* ======================================================
   19. MAIN UPDATE
====================================================== */

function receiveRemoteState(state) {
  const incoming=state||{};
  const present=new Set(Object.keys(incoming));
  for(const id of Object.keys(incoming)) {
    const snapshot=incoming[id];
    let car=cars[id];
    if(!car) {car={...snapshot};cars[id]=car;}
    else {
      for(const key of Object.keys(snapshot)) {
        if(["x","y","a","dx","dy","v"].includes(key)) continue;
        car[key]=snapshot[key];
      }
    }
    remoteTargets[id]={
      x:Number(snapshot.x)||0,y:Number(snapshot.y)||0,a:Number(snapshot.a)||0,
      dx:Number(snapshot.dx)||0,dy:Number(snapshot.dy)||0,v:Number(snapshot.v)||0
    };
  }
  for(const id of Object.keys(cars)) if(!present.has(id)) {
    delete cars[id]; delete remoteTargets[id];
  }
}

function interpolateRemoteCars() {
  const now=performance.now();
  const elapsed=Math.max(0,Math.min(80,now-lastRemoteFrameTime));
  lastRemoteFrameTime=now;
  const blend=1-Math.exp(-elapsed/48);
  for(const id in remoteTargets) {
    const car=cars[id], target=remoteTargets[id];
    if(!car||!target) continue;
    car.x+=(target.x-car.x)*blend;
    car.y+=(target.y-car.y)*blend;
    car.a+=normalizeAngle(target.a-car.a)*blend;
    car.dx+=(target.dx-car.dx)*blend;
    car.dy+=(target.dy-car.dy)*blend;
    car.v+=(target.v-car.v)*blend;
  }
}

function update() {
  if(!raceStarted) return;
  activeTrack.hazardTick=(activeTrack.hazardTick||0)+1;
  activeTrack.bridgePhase=(activeTrack.bridgePhase||0)+0.04;
  for(const obstacle of activeTrack.obstacles||[]){
    if(obstacle.moving){
      const t=activeTrack.hazardTick/42+obstacle.movePhase;
      obstacle.x=obstacle.homeX+Math.cos(t)*obstacle.moveRange;
      obstacle.y=obstacle.homeY+Math.sin(t*0.72)*obstacle.moveRange*0.35;
    }
  }
  for(const enemy of activeTrack.enemies||[]) {
    const t=activeTrack.hazardTick/48+enemy.phase;
    const drift=Math.sin(t)*enemy.range;
    enemy.x=enemy.homeX+enemy.nx*drift;
    enemy.y=enemy.homeY+enemy.ny*drift;
  }
  if(activeTrack.dynamicRouteTimer===undefined) activeTrack.dynamicRouteTimer=0;
  activeTrack.dynamicRouteTimer++;
  if(activeTrack.dynamicRouteTimer%720===0){
    const routes=(activeTrack.shortcuts||[]).filter(route=>route.split);
    if(routes.length>1){
      activeTrack.dynamicRouteIndex=(activeTrack.dynamicRouteIndex+1)%routes.length;
      routes.forEach((route,i)=>route.active=i===activeTrack.dynamicRouteIndex);
    }
  }
  if(hostMode||soloMode) {
    for(const id in cars) {
      const car=cars[id];

      const input=car.isBot
        ?getBotInput(car)
        :getInput(id);

      updateCar(car,input);
    }

    // Cars intentionally pass through one another.
    updatePickups();

  } else if(myConnection&&myConnection.open) {
    const inputNow=performance.now();
    if(inputNow-lastInputSend>=33) {
      myConnection.send({type:"input",id:myId,input:getInput(myId)});
      lastInputSend=inputNow;
    }
    interpolateRemoteCars();
  }

  if(hostMode) {
    const now=performance.now();

    if(now-lastBroadcast>=33) {
      const state={};
      for(const id in cars) {
        const car=cars[id];
        state[id]={
          id:car.id,x:car.x,y:car.y,a:car.a,dx:car.dx,dy:car.dy,v:car.v,
          color:car.color,isBot:car.isBot,score:car.score,coins:car.coins,
          laps:car.laps,nextCheckpoint:car.nextCheckpoint,
          lastLapTime:car.lastLapTime,bestLapTime:car.bestLapTime,
          totalTime:car.totalTime,finished:car.finished,finishedAt:car.finishedAt,
          nitroTimer:car.nitroTimer,nitroCooldown:car.nitroCooldown,
          padBoostTimer:car.padBoostTimer,boostPadNotice:car.boostPadNotice,
           airTimer:car.airTimer,airHeight:car.airHeight,
           layer:car.layer||"surface",tunnelProgress:car.tunnelProgress||0,
          raceStartTime:car.raceStartTime
        };
      }

      for(const id in connections) {
        if(connections[id]?.open) {
          connections[id].send({
            type:"state",
            cars:state,
            coins:activeTrack.coins,
            track:selectedTrack
          });
        }
      }

      lastBroadcast=now;
    }
  }

  updateParticles();
  updateHUD();
}

/* ======================================================
   20. HUD
====================================================== */

function formatTime(seconds) {
  const minutes=Math.floor(seconds/60);
  const rest=seconds-minutes*60;

  return (
    minutes+":"+
    rest.toFixed(2).padStart(5,"0")
  );
}

function updateHUD() {
  const car=cars[myId];

  if(!car) return;

  document.getElementById("speed").textContent=
    String(Math.round(Math.abs(car.v)*20));

  document.getElementById("lap").textContent=
    "Lap: "+Math.min(car.laps+1,TOTAL_LAPS)+"/"+TOTAL_LAPS;

  const total=activeTrack.checkpointGates.length;

  document.getElementById("checkpoint").textContent=
    car.nextCheckpoint<total
      ?"Checkpoint: "+(car.nextCheckpoint+1)+"/"+total
      :"Checkpoint: FINISH!";

  document.getElementById("score").textContent=
    "Drift: "+Math.floor(car.score);

  document.getElementById("coins").textContent=
    "Coins: "+car.coins;

  document.getElementById("nitro").textContent=
    car.boostPadNotice>0
      ?"BOOST PAD! + SPEED"
      :car.nitroTimer>0
      ?"NITRO ACTIVE"
      :car.nitroCooldown>0
      ?"Nitro: "+Math.ceil(car.nitroCooldown/60)+"s"
      :"Nitro: READY";

  const list=getLeaderboard();

  const rank=list.findIndex(c=>c.id===myId)+1;

  document.getElementById("position").textContent=
    String(rank);

  const elapsed=car.finished
    ?car.totalTime
    :(performance.now()-car.raceStartTime)/1000;

  document.getElementById("timer").textContent=
    "Time: "+formatTime(elapsed);

  updateLeaderboard();
  updateFinishPanel();
}

/* ======================================================
   21. TRACK DRAWING
====================================================== */

function drawTrackPath() {
  const samples=activeTrack.samples;

  ctx.beginPath();
  ctx.moveTo(samples[0].x,samples[0].y);

  for(let i=1;i<samples.length;i++) {
    ctx.lineTo(samples[i].x,samples[i].y);
  }

  ctx.closePath();
}

function drawTrack() {
  ctx.fillStyle=activeTrack.grass;
  ctx.fillRect(0,0,WORLD_WIDTH,WORLD_HEIGHT);

  drawDecorations();

  ctx.lineCap="round";
  ctx.lineJoin="round";

  drawTrackPath();
  ctx.strokeStyle="#111923";
  ctx.lineWidth=activeTrack.roadWidth+15;
  ctx.stroke();

  drawTrackPath();
  ctx.strokeStyle=activeTrack.border;
  ctx.lineWidth=activeTrack.roadWidth+6;
  ctx.stroke();

  drawTrackPath();
  ctx.strokeStyle=activeTrack.road;
  ctx.lineWidth=activeTrack.roadWidth;
  ctx.stroke();

  drawCornerRailings();
  drawSecretShortcuts();

  drawTrackPath();
  ctx.strokeStyle="#f1d56d";
  ctx.lineWidth=2;
  ctx.setLineDash([18,16]);
  ctx.stroke();
  ctx.setLineDash([]);

  drawPlacedDecorations();
  drawPlacedWalls();
  drawObstacles();
  drawRamps();
  drawTrackEnemies();
  drawFinishLine();
  drawBoostPads();
  drawCoins();


}

