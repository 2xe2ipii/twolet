const path = require("path");
const { createGameServer } = require("./gameServer");

const PORT = process.env.PORT || 3001;
const CLIENT_DIR =
  process.env.CLIENT_DIR || path.join(__dirname, "../../client/dist");

const { server } = createGameServer({ clientDir: CLIENT_DIR });

server.listen(PORT, () => {
  console.log(`SERVER RUNNING ON PORT ${PORT}`);
});
