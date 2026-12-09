const { PeerServer } = require("peer");

const port = Number(process.env.PORT) || 9000;

const server = PeerServer({
  port,
  path: "/peerjs",
  allow_discovery: true
});

server.on("connection", client => {
  console.log("Peer connected:", client.getId());
});

server.on("disconnect", client => {
  console.log("Peer disconnected:", client.getId());
});

console.log(`Neon Racers PeerServer listening on port ${port} with discovery enabled.`);
